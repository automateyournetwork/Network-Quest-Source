"""Index the entire reviewed Iron City source tree at one immutable commit."""
import json
import hashlib
from pathlib import Path
import runpy
import sys

common = runpy.run_path(str(Path(__file__).parents[1] / 'index-sources.py'))
revision = sys.argv[1]
if len(revision)!=40 or any(c not in '0123456789abcdef' for c in revision) or common['git']('cat-file','-t',revision)!=b'commit\n':
    raise ValueError('Expected a full Git commit')
files = common['tree'](revision, ['assets-src/spec002'])
hashes = common['digests'](files)
rows = [dict(path=p, sha256=hashes[oid][0], bytes=hashes[oid][1]) for p,oid in sorted(files.items())]
raw = common['git']('show', revision + ':docs/source-derivatives.json')
if hashlib.sha256(raw).hexdigest() != 'e6a9b49dc9916b33c122bb4e53256d597d65994840dabbec47793f7f429cae20':
    raise ValueError('Distribution register changed')
lookup = {item['path']:item for item in rows}
for change in json.loads(raw)['files']:
    path = change['path']
    if path.startswith('assets-src/spec002/') and lookup[path] != dict(path=path, **change['distributed']):
        raise ValueError('Changed city source: ' + path)
print(json.dumps(dict(schemaVersion=1,repository=common['REPOSITORY'],revision=revision,
                      manifest='assets-src/spec002/asset-manifest.json',files=rows),indent=2))
