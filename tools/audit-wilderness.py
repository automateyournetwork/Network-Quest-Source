# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Verify the distributed source files and game bindings for all ten media classes."""
from collections import Counter
from functools import lru_cache
from hashlib import sha256
import runpy
import json
from pathlib import Path
import struct
import subprocess
import sys

credits = runpy.run_path('tools/wilderness_credits.py')
require = credits['need']
file_record = credits['pin']
read = credits['read']


@lru_cache(maxsize=None)
def nodes(path):
    """Only nodes reachable from the default scene can furnish the room."""
    content = Path(path).read_bytes()
    require(content[:4] == b'glTF' and content[16:20] == b'JSON', path)
    model = json.loads(content[20:20+struct.unpack_from('<I', content, 12)[0]])
    pending = list(model['scenes'][model.get('scene', 0)]['nodes'])
    seen = set()
    while pending:
        index = pending.pop()
        require(index not in seen, path + ' repeated node')
        seen.add(index)
        pending.extend(model['nodes'][index].get('children', []))
    return [model['nodes'][index] for index in seen]


def check_binding(asset, rooms, chunks, layers, plates, items):
    name, kind, url = asset['id'], asset['class'], asset['runtime']
    room = asset['roomId'].split(':')[1]
    require(asset['target'] == 'public/' + url, name + ' path')
    require(file_record(asset['target'])['sha256'] == file_record(asset['export'])['sha256'], name + ' public copy')
    if kind == 'room-model':
        roots = nodes(asset['target'])
        require(any(n.get('name') == asset['camera'] and 'camera' in n for n in roots), name + ' camera')
        if room in ('W05', 'W21'):
            require(url.removeprefix('assets/') in chunks, name)
        else:
            require('assets/spec007/rooms/" + id + "/room.glb' in chunks and
                    any(n.get('extras', {}).get('assetId') == name for n in roots), name)
    elif kind in ('character-model', 'prop-model'):
        roots = [n for n in nodes(asset['target']) if n.get('extras', {}).get('assetId') == name]
        require(len(roots) == 1 and roots[0]['name'] == asset['node'], name + ' identity')
        chamber = rooms[asset.get('reference', asset)['roomId'].split(':')[1]]
        if chamber != asset['target']:
            require(f'"{name}": "{url}"' in chunks, name + ' library')
            require(sum(n.get('extras', {}).get('mountId') == name for n in nodes(chamber)) == 1,
                    name + ' placement in ' + room)
    elif kind == 'scene-layer':
        level = asset['level']
        require(url == f'assets/spec007/images/layers/{room}-{level}.webp', name)
        if room not in ('W05', 'W21'):
            require(level in layers[room] and 'assets/spec007/images/layers/" + id + "-" + level' in chunks, name)
        else:
            require('layers/" + id + "-" + level' in chunks, name)
    elif kind == 'illustration':
        stem = Path(url).stem
        require('assets/spec007/images/illustrations/' in chunks and stem in chunks, name)
        if 'itemId' in asset:
            require(asset['itemId'] == 'spec007:' + stem and asset['itemId'] in items, name)
        else:
            require(plates[stem]['case'] == asset['caseId'], name)
    else:
        require(url in chunks and name in chunks, name + ' missing from game build')


def audit():
    target = 'assets-src/wilderness-source-index.json'
    require(sha256(Path(target).read_bytes()).hexdigest() == '069937f63e419e9993fe55ad028d68bbb834e356ecf3cc6fdfcc821883f3b1ac', 'Wilderness index')
    subprocess.run([sys.argv[1], 'tools/fetch-sources.mjs', '--verify', '--index', target], check=True)
    index = read(target)['files']
    pins = {r['path'] for r in index}
    require(len(pins) == len(index) == 2252, 'incomplete or repeated distribution files')
    for root in ('assets-src/spec007', 'assets-src/arcade', 'public/assets/spec007'):
        actual = {str(p) for p in Path(root).rglob('*') if p.is_file()} - {credits['MANIFEST']}
        require(actual == {n for n in pins if n.startswith(root + '/')}, 'unindexed or missing files in ' + root)
    require(set(read(credits['MANIFEST'])['sources'].values()) >= {read(target)['revision']}, 'revision mismatch')
    for name in credits['distribution']():
        if name in pins:
            file_record(name)
    book = read(credits['BOOK'])
    require(len({r['id'] for r in book['assets']}) == len(book['assets']) == 810, 'allocation')
    counts = Counter(r['class'] for r in book['assets'])
    require(counts >= Counter(book['minimums']), 'missing class')
    require(len({r['roomId'] for r in book['assets'] if r['class'] == 'room-model'}) == 24, 'rooms')
    # Build the game entry only. A path mentioned only in the manual is insufficient.
    chunks = subprocess.check_output([sys.argv[1], '--input-type=module', '-e', """
      import {build} from 'vite';
      const result = await build({logLevel:'silent', build:{write:false,copyPublicDir:false,minify:false,
        },plugins:[{name:'game-only',configResolved(c){c.build.rolldownOptions.input='index.html'}}]});
      for(const chunk of result.output) if(chunk.type==='chunk') process.stdout.write(chunk.code+'\\n');
    """], text=True)
    require('nq-expedition' in chunks, 'missing game entry')
    layers = {k:v for p in Path('src/presentation/wilderness').glob('scene-layers-?.json')
              for k,v in read(str(p)).items()}
    ui = Path('src/ui/wilderness')
    plates = {r['id']:r for p in ui.glob('plates-?.json') for r in read(str(p))}
    items = {r for p in ui.glob('item-pictures-?.json') for r in read(str(p))}
    rooms = {a['roomId'].split(':')[1]:a['target'] for a in book['assets'] if a['class']=='room-model'}
    supplement = read('docs/evidence/spec007/T193/runtime.json')
    require(file_record('src/presentation/wilderness/sound/begin.ts')['sha256'] == supplement['begin'],
            'unreviewed sound start')
    sprite = read('assets-src/spec007/sprites/fibber.receipt.json')
    for key in ('source', 'render', 'script', 'export'):
        row = sprite[key]
        observed = file_record(row['path'])
        require(all(row[k] == observed[k] for k in ('bytes', 'sha256')), row['path'])
    require(sprite['id'] in chunks and sprite['export']['path'].removeprefix('public/') in chunks, 'sprite')
    for row in book['assets']:
        require({row[k] for k in ('source', 'export', 'target')} <= pins, row['id'])
        check_binding(row, rooms, chunks, layers, plates, items)
        if 'reference' in row:
            for key in ('source', 'export'):
                require(file_record(row[key])['sha256'] == row['reference'][key + 'Sha256'], row['id'])
    print(json.dumps({'counts': counts, 'exports': len({r['target'] for r in book['assets']}),
                      'rooms': len(rooms), 'files': len(pins)}))
    return 0


if __name__ == '__main__':
    sys.exit(audit())
