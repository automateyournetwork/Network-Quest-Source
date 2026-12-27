# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Cut the five registered W24 derivatives from accepted GLB files. Run from the
repository root with python3 -IB, after bake.py. Add --check to compare only.

The discard funnel is T180's W06 model and the return witness press is T087's
W05 model. Every one of their vertices, colours and indices is copied. The press
also carries the harbor's own OK impression, copied from the T173 room file,
because the room retires that mark together with its study of the press. The
three header models are cut from this folder's bench for the Volume III page.
"""
from copy import deepcopy
from pathlib import Path
import json
import sys
import tempfile

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here.parent))
from subset import extract, header, pack, root, sha

check = '--check' in sys.argv
assert set(sys.argv[1:]) <= {'--check'}
book = json.loads((here.parent.parent/'inventory.json').read_text())
table = {r['id']: r for r in book['assets']}
rows = [r for r in book['additional'] if r['task'] == 'T185' and r['class'] == 'mesh-subset']
assert len(rows) == 5
STAGE = 'public/assets/spec007/rooms/W24/room.glb'
layout = json.loads((here.parent.parent/'rooms/W24/survey.json').read_text())
PRESS = 'spec007:PROP-return-witness-press'


def impression(data):
    """Add the room's reply mark as a child. Its cue and its streams stay as they are."""
    doc, binary = header(data)
    parent = (root/STAGE).read_bytes()
    assert sha(parent) == layout['exportSha256']
    room, stock = header(parent)
    found = [n for n in room['nodes'] if n['name'] == 'W24_reply_impression']
    assert len(found) == 1 and not found[0].get('children')
    old = found[0]
    assert old['extras'] == dict(cue='reply', value='true', effect='reveal', replaceWith=PRESS)
    anchor = layout['placements'][PRESS]['web']
    assert max(abs(a-b) for a, b in zip(old['translation'], anchor)) < 1e-5
    payload, streams = bytearray(binary), []

    def copy(index):
        accessor = deepcopy(room['accessors'][index])
        view = deepcopy(room['bufferViews'][accessor['bufferView']])
        assert 'sparse' not in accessor and not view.get('extensions')
        start = view.get('byteOffset', 0)
        part = stock[start:start+view['byteLength']]
        payload.extend(bytes(-len(payload) % 4))
        view['byteOffset'] = len(payload)
        payload.extend(part)
        accessor['bufferView'] = len(doc['bufferViews'])
        doc['bufferViews'].append(view)
        doc['accessors'].append(accessor)
        streams.append(dict(parentAccessor=index, bytes=len(part), sha256=sha(part)))
        return len(doc['accessors'])-1

    mesh = deepcopy(room['meshes'][old['mesh']])
    for p in mesh['primitives']:
        assert set(p) <= {'attributes', 'material', 'indices', 'mode'}
        assert room['materials'][p['material']]['extensions'] == {'KHR_materials_unlit': {}}
        p['material'] = 0
        p['indices'] = copy(p['indices'])
        p['attributes'] = {k: copy(i) for k, i in p['attributes'].items()}
    mesh['name'] = 'W24_press_impression'
    doc['meshes'].append(mesh)
    doc['nodes'].append(dict(name='W24_press_impression', translation=[0, 0, 0], mesh=len(doc['meshes'])-1,
                             extras=dict(cue='reply', value='true', effect='reveal')))
    doc['nodes'][0].setdefault('children', []).append(len(doc['nodes'])-1)
    return pack(doc, bytes(payload)), dict(parentExport=STAGE, parentExportSha256=sha(parent),
                                           node='W24_reply_impression', streams=streams)


receipts = []
with tempfile.TemporaryDirectory() as folder:
    for row in rows:
        original = table[row['sourceId']]
        draft = Path(folder)/'part.glb'
        fixed = {k: row.get(k) or sha((root/row[f]).read_bytes()) for k, f in
                 (('sourceSha256', 'source'), ('parentExportSha256', 'parentExport'))}
        found = extract({**row, 'export': str(draft)}, [0, 0, 0], {},
                        source_sha=fixed['sourceSha256'], parent_sha=fixed['parentExportSha256'])
        data = draft.read_bytes()
        found['export'] = row['export']
        if row['sourceId'] == PRESS:
            data, found['impression'] = impression(data)
            found.update(exportSha256=sha(data), bytes=len(data))
        found['originalTask'] = original['reference']['task'] if 'reference' in original else original['task']
        found['originalRoom'] = original['roomId']
        target = root/row['export']
        if check:
            assert target.read_bytes() == data, row['id']
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        receipts.append(found)
        print(row['export'], len(data), sha(data))
if check:
    assert json.loads((here/'reuse.json').read_text()) == receipts
else:
    (here/'reuse.json').write_text(json.dumps(receipts, ensure_ascii=False, indent=1)+'\n')
