# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""A compact derivative of a static Wilderness GLB subtree, with local joints.
Keep byte-identical vertex and index streams, winding, colours, metadata and
relative transforms. Support only the fixed-view, untextured room format.
"""
from copy import deepcopy
from pathlib import Path
import hashlib
import json
import struct
import sys

here = Path(__file__).resolve().parent
root = here.parents[2]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def header(data):
    magic, version, size, length, kind = struct.unpack_from('<4sIIII', data)
    assert (magic, version, size, kind) == (b'glTF', 2, len(data), 0x4E4F534A)
    doc = json.loads(data[20:20+length])
    count, kind = struct.unpack_from('<II', data, 20+length)
    binary = data[28+length:]
    assert len(binary) == count and kind == 0x004E4942
    assert len(doc['buffers']) == 1 and not doc['buffers'][0].get('uri')
    assert not any(doc.get(key) for key in ('images','textures','animations','skins'))
    return doc, binary


def pack(doc, binary):
    binary += bytes(-len(binary) % 4)
    doc['buffers'] = [{'byteLength': len(binary)}]
    meta = json.dumps(doc,separators=(',',':')).encode()
    meta += b' ' * (-len(meta) % 4)
    return (struct.pack('<4sIIII',b'glTF',2,28+len(meta)+len(binary),len(meta),0x4E4F534A)
            + meta + struct.pack('<II',len(binary),0x004E4942) + binary)


def extract(row, local, extras, *, source_sha=None, parent_sha=None, check=False):
    """Local is the translation from the mount contact to the old pivot, in glTF metres."""
    source = (root / row['source']).read_bytes()
    parent = (root / row['parentExport']).read_bytes()
    assert sha(source) == (source_sha or row['sourceSha256'])
    assert sha(parent) == (parent_sha or row['parentExportSha256'])
    doc, binary = header(parent)
    out = {key:deepcopy(doc[key]) for key in ('asset','extensionsUsed') if key in doc}
    out.update(scene=0,scenes=[{'name':row['id'],'nodes':[0]}],nodes=[],meshes=[],
               accessors=[],bufferViews=[],materials=[])
    out['asset']['generator'] = 'Network Quest · fixed-camera subset'
    payload = bytearray()
    selected = [i for i,n in enumerate(doc['nodes']) if n.get('extras',{}).get('assetId') == row['sourceId']]
    assert len(selected) == 1
    parent_node = doc['nodes'][selected[0]]
    assert parent_node['name'] == row['node']
    kept, materials, streams = [], {}, []

    def copy_stream(index):
        accessor = deepcopy(doc['accessors'][index])
        view = deepcopy(doc['bufferViews'][accessor['bufferView']])
        assert view['buffer'] == 0 and 'sparse' not in accessor and not view.get('extensions')
        start = view.get('byteOffset',0)
        data = binary[start:start+view['byteLength']]
        assert len(data) == view['byteLength']
        payload.extend(bytes(-len(payload) % 4))
        view['byteOffset'] = len(payload)
        payload.extend(data)
        accessor['bufferView'] = len(out['bufferViews'])
        out['bufferViews'].append(view)
        out['accessors'].append(accessor)
        streams.append(dict(parentAccessor=index,accessor=len(streams),bytes=len(data),sha256=sha(data)))
        return len(streams)-1

    def copy_node(index):
        node = deepcopy(doc['nodes'][index])
        assert not any(k in node for k in ('skin','camera','matrix','extensions'))
        result = len(out['nodes'])
        out['nodes'].append(node)
        kept.append(dict(name=node['name'],node=result,parentNode=index,translation=node.get('translation',[0,0,0])))
        if 'children' in node:
            node['children'] = [copy_node(i) for i in node['children']]
        if 'mesh' in node:
            mesh = deepcopy(doc['meshes'][node['mesh']])
            for p in mesh['primitives']:
                assert set(p) <= {'attributes','material','indices','mode'}
                m = p['material']
                if m not in materials:
                    materials[m] = len(out['materials'])
                    out['materials'].append(doc['materials'][m])
                p['material'] = materials[m]
                p['indices'] = copy_stream(p['indices'])
                p['attributes'] = {k:copy_stream(i) for k,i in p['attributes'].items()}
            node['mesh'] = len(out['meshes'])
            out['meshes'].append(mesh)
        return result

    copy_node(selected[0])
    entity = out['nodes'][0]
    entity['translation'] = local
    entity['extras'].update(extras)
    assert entity['extras']['assetId'] == row['sourceId']
    result = pack(out,payload)
    target = root / row['export']
    if check:
        assert target.read_bytes() == result, row['id']
    else:
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(result)
    return dict(id=row['id'],sourceId=row['sourceId'],source=row['source'],sourceSha256=sha(source),
                parentExport=row['parentExport'],parentExportSha256=sha(parent),export=row['export'],
                exportSha256=sha(result),bytes=len(result),kept=kept,streams=streams,
                rootTranslation=local,extras=entity['extras'])


if __name__ == '__main__':
    assert sys.argv[1:] in (['W01'], ['W01','--check'])
    check = '--check' in sys.argv
    book = json.loads((here.parent/'inventory.json').read_text())
    chair = next(r for r in book['additional'] if r['id'] == 'spec007:SUBSET-W01-seals-beach-chair')
    # The chair origin in the Lagoon is 23 native pixels above the reef feet.
    # Only the parent world placement changes. The hinged back is already open.
    receipt = extract(chair,[0,23/60,0],dict(cue='chair',value='true',effect='reveal'),check=check)
    placement = json.loads((here.parent/'rooms/W01/survey.json').read_text())['placements'][chair['sourceId']]
    receipt.update(mount=placement,credit='John Capobianco · CC BY 4.0 · W21 T088. W01 extraction and reveal by Codex.')
    if check:
        assert json.loads((here/'W01/chair.json').read_text()) == receipt
    else:
        (here/'W01').mkdir(exist_ok=True)
        (here/'W01/chair.json').write_text(json.dumps(receipt,indent=2,ensure_ascii=False)+'\n')
    print(receipt['bytes'],receipt['exportSha256'])
