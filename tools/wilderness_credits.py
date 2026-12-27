# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Join delivered game and field-guide assets to their editable sources.

The normal check never refreshes a hash. For a reviewed source change, stage a
new set of checks with --describe and inspect the difference before adoption.
"""
from collections import defaultdict
from urllib.parse import quote
from functools import cache
from hashlib import file_digest, sha256
from html import escape
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = 'assets-src/spec007/credits.json'
BOOK = 'assets-src/spec007/inventory.json'
# Inline the same ink, paper and brass colors as the readers. The register
# remains one standalone, script-free document, including when printed.
STYLE = """<style id="campaign-style">
html{background:#0d282b}body{padding:clamp(.9rem,4vw,3rem);background:#f5edda;color:#243b35}
h1,h2,h3{font-family:Baskerville,Georgia,serif;line-height:1.15;text-wrap:balance}
h2{border-bottom:1px solid #b8a788;padding-block:.45em;scroll-margin-block:1rem}
h3{color:#934524}a{text-underline-offset:.2em}nav{line-height:2.6}summary{min-height:44px;box-sizing:border-box}
.book-credit{display:flow-root;padding-block:.85rem}.book-credit h3{margin-top:0;font-size:1.35em}
.book-credit img{display:block;max-width:100%;height:auto;border:1px solid #934524;box-sizing:border-box}
@media (min-width:44rem){.book-credit img{float:right;width:35%;margin:0 0 1rem 1.5rem}}
@media (max-width:43.99rem){.book-credit img{margin-bottom:1rem}}
@media print{html,body{background:white;color:black}h2,h3,summary{break-after:avoid}.book-credit{break-inside:avoid}}
</style>"""
ADDENDA = ('src/manual/reference.ts', 'src/manual/wilderness/reference.ts',
           'src/manual/edition-sources.json', 'src/ui/credits.ts',
           'public/guides/network-quest-faq.txt', 'public/guides/iron-city-faq.txt',
           'manual/wilderness/index.html')


def need(ok, why):
    if not ok:
        raise ValueError(why)


def read(name):
    return json.loads((ROOT / name).read_bytes())


@cache
def distribution():
    # Keep the reviewed production identities, accepting only the indexed copy.
    versions = {}
    for record, count, identity in (
            ('docs/source-derivatives.json', 416, 'e6a9b49dc9916b33c122bb4e53256d597d65994840dabbec47793f7f429cae20'),
            ('docs/wilderness-copies.json', 375, '5d284ea15751b39a998ef0ffedaabca8bb3255ee936051bc528ece6fad357e69')):
        raw = (ROOT / record).read_bytes()
        need(sha256(raw).hexdigest() == identity, 'Changed distribution register ' + record)
        rows = json.loads(raw)['files']
        need(len(rows) == count, 'Incomplete source register')
        for row in rows:
            need(row['path'] not in versions, 'Duplicate registered source')
            versions[row['path']] = row
    return versions


@cache
def pin(name):
    path = ROOT / name
    need(not Path(name).is_absolute() and path.resolve() == path
         and path.is_file() and path.stat().st_size > 0, 'Missing or indirect credit file: ' + name)
    with path.open('rb') as stream:
        identity = {'bytes': path.stat().st_size, 'sha256': file_digest(stream, 'sha256').hexdigest()}
    entry = distribution().get(name)
    if entry:
        need(identity == entry['distributed'], 'Changed distributed source ' + name)
        identity = entry['original']
    return {'path': name, **identity}


def digest(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def files(folder):
    return {str(p.relative_to(ROOT)) for p in (ROOT / folder).rglob('*') if p.is_file()}


def rollup(names):
    rows = [pin(p) for p in sorted(names)]
    return {'files': len(rows), 'bytes': sum(row['bytes'] for row in rows), 'sha256': digest(rows)}


def register_pins(value):
    """Read native/source and web hashes in each existing, differently shaped register."""
    if isinstance(value, list):
        for row in value:
            yield from register_pins(row)
    elif isinstance(value, dict):
        if 'path' in value and 'sha256' in value:
            path = value['path']
            actual = pin(path)
            need(value['sha256'] == actual['sha256'] and value.get('bytes', actual['bytes']) == actual['bytes'],
                 'Guide evidence differs: ' + path)
            yield path
        for row in value.values():
            yield from register_pins(row)


def plates(record):
    """The Wilderness survey uses maps of file paths to SHA-256 values."""
    rooms = record['rooms']
    need(set(rooms) == {f'W{i:02}' for i in range(1, 25)}, 'Wilderness plate coverage')
    for code, room in rooms.items():
        need(f'assets-src/spec007/rooms/{code}/room.blend' in room['source']
             and f'public/assets/spec007/rooms/{code}/room.glb' in room['source'],
             'Unregistered room model: ' + code)
        need(set(room['exports']) == {f'public/guides/wilderness/{code}-{size}.webp'
                                     for size in ('plate', 'thumbnail')}, 'Wrong plates: ' + code)
        for path, sha in (room['source'] | room['exports']).items():
            need(pin(path)['sha256'] == sha, 'Atlas image or model differs: ' + path)
            yield path


def audit_guides(credits):
    # These are the delivered render scripts, independently of T166's proposed formats.
    dependencies = set()
    for folder in ('assets-src/spec001a', 'assets-src/spec002/guides', 'assets-src/spec007/guides'):
        dependencies.update(p for p in files(folder) if p.endswith(('.py', '.js', '.mjs')))
    dependencies.update(['assets-src/spec007/guides/route-ticket.json', 'content/spec007/map.json',
                         'assets-src/spec007/images/export-volume3.mjs', 'docs/evidence/spec007/T204/stills.mjs'])
    models = set()
    actual = files('public/guides')
    for volume in credits['volumes']:
        need(('public/' + volume['picture']) in actual, 'Unknown volume illustration')
        for path in volume['records']:
            rows = read(path)
            # Playback input pins are checked by atlas-art.test.ts. This register
            # binds the rendered scene, camera, cast and plate content separately.
            if path.startswith('assets-src/spec002/guides/') and path.endswith('-plates.json'):
                rows.pop('inputs')
            if path.endswith('/city-postern.json'):
                rows.pop('reference')  # the two-realm plate register itself is above
            if path.endswith('/guides/plates.json'):
                models.update(plates(rows))
            else:
                models.update(register_pins(rows))
        models.update(volume['downloads'])
    models.add('public/guides/iron-city-canopy.png')
    models.update(register_pins(read('assets-src/spec004/canopy.json')))
    need({p for p in models if p.startswith('public/guides/')} == actual, 'Uncredited or missing guide files')
    for code in range(1, 7):
        need(f'[WS{code:02}]' in (ROOT / 'public/guides/wilderness/faq.txt').read_text(), 'Missing worksheet key')
    # Keep the edition switch out of the content signature. T208 selects the books.
    reader = (files('src/manual') | files('manual')) - {'src/manual/edition.ts'}
    reader.add('src/ui/credits.ts')
    return actual, models - actual, dependencies, reader


def media_sources(book):
    paths = defaultdict(lambda: defaultdict(list))
    for art in ('images/runes', 'images/regions/regions', 'sprites/fibber.receipt'):
        tuple(register_pins(read('assets-src/spec007/' + art + '.json')))
    drawings = {row['id']: row['source']['path']
                for row in read('assets-src/spec007/images/regions/regions.json')['cards']}
    drawings['spec007:LEGEND-dominion'] = read('assets-src/spec007/images/runes.json')['files']['source']['path']
    for row in book['assets'] + book['additional']:
        target = row.get('target', row['export'])
        if target.startswith('public/assets/spec007/'):
            source = drawings.get(row['id'], row.get('editedSource', row['source']))
            need(source.startswith('assets-src/spec007/'), source)
            paths[target][source].append(row['id'])
    need(set(paths) == files('public/assets/spec007'), 'Wilderness media differs from the credited files')
    return paths


def audit(credits):
    data = read(BOOK)
    source = credits['sources']
    original = data['credits']
    need(source == read('src/manual/edition-sources.json')
         and source['project'] == original['sourceProject']
         and source['wilderness'] == '27440cfa5fbd686257538fd740a5c617e16fbdf7'
         and source['earlierRelease'] == read('docs/evidence/spec007/T006/readback.json')['public']
         and source['underworld'] == original['sourceRevisions']['spec001']
         and source['ironCity'] == original['sourceRevisions']['spec002'], 'Check edition source identities')
    guides, inputs, scripts, reader = audit_guides(credits)
    media = media_sources(data)
    native = {path for entry in media.values() for path in entry}
    for inherited in data['shared']:
        inputs.update(register_pins([inherited['source'], inherited['export']]))
        need(inherited['revision'] in (source['underworld'], source['ironCity']), inherited['id'])
    # The final public paths and the native files are both signed. Pin the relation
    # as well, so exchanging two otherwise valid source files breaks the check.
    checks = {'guideFiles': rollup(guides), 'guideInputs': rollup(inputs),
              'rendering': rollup(scripts), 'reader': rollup(reader),
              'wildernessFiles': rollup(media), 'editableMedia': rollup(native),
              'relationships': digest(media), 'creditCorrections': [pin(p) for p in ADDENDA],
              'downloads': [pin(p) for volume in credits['volumes'] for p in volume['downloads']]}
    return checks, media, (guides | inputs | scripts | reader | native | set(media)) - set(ADDENDA)


def section(credits, media):
    checks = credits['checks']
    project = credits['sources']['project']
    media_tree = project + '/blob/' + credits['sources']['wilderness'] + '/'
    lines = ['<h2 id="field-guides">Sources for all three field guides</h2>',
             '<p>' + escape(credits['edition']) + '</p>',
             '<p>' + escape(credits['credit']) + '. ' + escape(credits['license']) + '</p>',
             '<p><a href="' + project + '">Game source for all three worlds</a> · '
             '<a href="' + media_tree + 'assets-src/wilderness-source-index.json">Wilderness source index</a> · '
             '<a href="' + media_tree + 'assets-src/arcade/README.md">The Kit and the Castle</a></p>',
             '<p>In a packaged copy, <code>codeRevision</code> in <code>release.json</code> identifies the game source. '
             'The Wilderness projects are indexed at <code>' + credits['sources']['wilderness'] + '</code>.</p>',
             '<details><summary>Check the edition</summary><p>Guide collection · SHA-256 <code>' +
             checks['guideFiles']['sha256'] + '</code></p><p>Reader texts and presentation · SHA-256 <code>' +
             checks['reader']['sha256'] + '</code></p></details>']
    for volume in credits['volumes']:
        lines.extend(['<section class="book-credit"><img src="../' + escape(volume['picture']) +
                      '" width="320" height="180" alt="" loading="lazy">',
                      '<h3>' + escape(volume['title']) + '</h3>',
                      '<p><a href="../' + volume['reader'] + '#colophon">' + escape(volume['edition']) +
                      ' · Edition &amp; credits</a></p>', '<p>' + escape(volume['design']) + '</p>',
                      '<details><summary>Downloads and source files</summary>',
                      '<p>Reader · <code>' + escape(volume['editionSource']) + '</code></p><ul>'])
        for path, label in volume['downloads'].items():
            lines.append('<li><a href="../' + escape(path.removeprefix('public/')) + '">' +
                         escape(label.split(' · ')[0]) + '</a> · ' + escape(Path(path).name) +
                         ('<br>' + escape(label.split(' · ')[1]) if ' · ' in label else '') +
                         '<br>SHA-256 <code>' + pin(path)['sha256'] + '</code></li>')
        lines.append('</ul></details></section>')
    lines.append('<h2 id="wilderness">The Endless Wilderness</h2>')
    lines.extend('<p>' + escape(line) + '</p>' for line in credits['wilderness'])
    lines.append('<p>Each group pairs the delivered file with its editable source. '
                 'Open a group to see the names in the source edition.</p>')
    groups = defaultdict(list)
    for path, refs in sorted(media.items()):
        name = path.removeprefix('public/assets/spec007/')
        groups[name.split('/')[0]].append((name, sorted(refs)))
    book = read('assets-src/spec007/images/volume3.receipt.json')
    groups['book pictures'] = [(row['export']['path'].removeprefix('public/guides/wilderness/'),
                                [row['source']['path']]) for row in book['assets']]
    for heading, pairs in sorted(groups.items()):
        lines.append(f'<details><summary>{escape(heading.capitalize())} · {len(pairs)} files</summary><dl>')
        for path, refs in pairs:
            lines.append('<dt><code>' + escape(path) + '</code></dt><dd>' +
                         '<br>'.join('<a href="' + media_tree + quote(source) + '">' + escape(source) + '</a>' for source in refs) + '</dd>')
        lines.append('</dl></details>')
    return '\n'.join(lines)


if __name__ == '__main__':
    ledger = read(MANIFEST)
    actual, _, _ = audit(ledger)
    if sys.argv[1:] == ['--describe']:
        print(json.dumps({**ledger, 'checks': actual}, indent=2, ensure_ascii=False))
    else:
        need(not sys.argv[1:], 'Only --describe is supported')
        need(ledger['checks'] == actual, 'Review differences against the three guide editions')
        print('All three guide editions match their credited inputs and exports.')
