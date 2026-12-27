#!/usr/bin/env python3
# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Build or verify the on-demand three-realm media credits and distribution notices."""
import argparse
import hashlib
import json
import os
import re
import runpy
import subprocess
import sys
from collections import defaultdict
from functools import cache
from html import escape
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
REPOSITORY = 'https://github.com/automateyournetwork/Network-Quest-Source'
CREDITS = json.loads((ROOT / 'assets-src/spec007/credits.json').read_bytes())
SOURCES = CREDITS['sources']
# Local production pins stay separate from the independently published source copies.
MEDIA_REVISION = '1d8dc07ca4f5c74926f32c47e0e99ad9df04720e'
# The guide and fetcher refer to the preceding immutable media snapshot.
GUIDE_REVISION = '138511d0fa0f7887149e9d2470bdb36b2259cfb8'
GUIDE = 'docs/source-retrieval.md'
CANOPY = 'assets-src/spec004/canopy.json'
DETAIL_MASTER = 'assets-src/spec004/Underworld.blend'
DETAIL_NOTICE = 'assets-src/spec004/README.md'
DETAIL_INDEX = 'assets-src/spec004/detail.json'
ART_NOTICE = 'specs/003-layer-one-monetization/checkout-art.md'
SUPPLEMENTS = {DETAIL_MASTER, DETAIL_NOTICE, DETAIL_INDEX, ART_NOTICE, CANOPY}
PUBLIC = Path('public/credits')
MEDIA = Path('assets-src/manifest.json')
CITY_REVISION = '0d69a63dd98c3831106d2b7f394b9ff1c25ba2af'
CITY_MEDIA = Path('assets-src/spec002/asset-manifest.json')
CITY_STATUS = Path('assets-src/spec002/asset-status.json')
CITY_ASSETS = 'public/assets/spec002/'
REFERENCE = 'public/assets/models/R01.glb'
# Hosted Checkout art for the web edition (specs/003-layer-one-monetization/checkout-art.md).
COMMERCE = {
    'public/assets/commerce/network-quest-logo.png': (12605, 'b155f96efcd5fb8aebeaee3693aa8e82d3eebb8e7f28f4fbe5f17ad83376ce69',
        'Hosted Checkout wordmark. The game header lettering (NETWORK QUEST in Georgia on the game base color) rendered to a PNG. Original design and text by John Capobianco / Network Quest. No generated imagery.'),
    'public/assets/commerce/physical-layer.jpg': (339637, 'f92f05bd1193cdd7d2d28688e09aac2fff4d67dc91f152dce8faa8adce6745f0',
        'Product image for the web offers. A square crop of the published field guide frontispiece, Descent to the transmission works (a 720 by 720 region of the original, resized to 640 by 640), by Network Quest / John Capobianco, generated with OpenAI ImageGen. Crop and resize only; no further artwork was generated. It is the only product image the project has: there is no separate Level 2 product image.'),
}
BROWSER_PACKAGES = {'ajv', 'ajv-formats', 'fast-deep-equal', 'three'}
INJECTED_PACKAGES = {'vite', 'rolldown'}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_json(path):
    return json.loads(Path(path).read_bytes())


@cache
def digest(path):
    with open(path, 'rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def checked_file(path, roots):
    file = Path(path)
    require(file.as_posix() == path and not file.is_absolute() and '..' not in file.parts
            and (file.parts[0] in roots or path in roots)
            and not any(p.startswith('.') for p in file.parts), f'Unexpected public path {path}')
    require(file.resolve() == ROOT / file and file.is_file(), f'Expected ordinary project file {path}')
    return file


def project_link(path, label):
    revision = SOURCES['ironCity' if path == GUIDE or path.startswith('assets-src/spec002/') else 'underworld']
    url = f'{REPOSITORY}/blob/{revision}/{quote(path)}'
    return f'<a href="{escape(url)}">{escape(label)}</a>'


def rights_record(asset, public_links):
    rights = asset['rights']
    evidence, = [v for v in asset['verification'] if v['check'] == 'rights']
    path = evidence['evidencePath']
    require(path.startswith('docs/evidence/spec001/'), path)
    record = read_json(checked_file(path, {'docs'}))
    files = [row['file'] for row in asset['sources'] + asset['exports']]
    hashes = {row['sha256'] for row in files}
    require(record['type'] == 'rights' and record['assetId'] == asset['assetId']
            and record['status'] == evidence['status'] == 'passed'
            and rights['reviewStatus'] == 'accepted'
            and set(record['hashes']) == set(evidence['hashes']) == hashes, f'Rights evidence differs: {path}')
    details = record['details']
    require(set(rights['licenseIds']) == set(details['licenseIds'])
            and all(details[key] is True for key in
                    ('permitsModification', 'permitsRedistribution', 'permitsCommercialReuse')), path)
    public_links.add(path)
    for field, key in [('noticePaths', 'noticeHashes'), ('termsSnapshotPaths', 'termsHashes'),
                       ('inputPermissionPaths', 'permissionHashes')]:
        paths = rights[field]
        actual = {reviewed_digest(checked_file(p, {'assets-src', 'LICENSE', 'LICENSE-ASSETS', 'NOTICE'})) for p in paths}
        require(actual == set(details[key]), f'Changed {field} in {path}')
        public_links.update(paths)
    return path

# Iron City (Spec002) media. The allocation register keeps freeze-time rows and the T140 ledger carries
# delivery state and the SHA-256 of each source and export. Links go to the published source edition.
CITY_KINDS = {'room-model': 'Room architecture', 'character-model': 'Character models', 'prop-model': 'Props',
              'scene-layer': 'Room layers', 'portrait': 'Portraits', 'illustration': 'Illustrations',
              'sprite-sheet': 'Sprite sheets', 'guide-derivative': 'Guide art', 'music': 'Music',
              'ambience': 'Room ambience', 'effect': 'Effects', 'voice': 'Voices'}
CITY_KIND_NOTICE = {'ambience': 'assets-src/spec002/audio/soundstage/NOTICE.md',
                    'effect': 'assets-src/spec002/audio/soundstage/NOTICE.md',
                    'music': 'assets-src/spec002/audio/score/NOTICE.md',
                    'voice': 'assets-src/spec002/audio/voices/NOTICE.md'}
CITY_DISCLOSURE = {
    'blender': 'Original Blender modeling and animation under project direction. The author field assigns credit '
               'and the retained .blend is the record. Assisting tools are described in the batch records under '
               'docs/evidence/spec002. An imported component keeps its own notice.',
    'openai': 'Image generated with OpenAI\'s image generator under project direction, with Codex assisting composition, '
              'prompting, selection, registration and verification. Prompts, returns and untouched originals are '
              'retained in the source records. No exclusivity is claimed over machine-generated material.',
    'score': 'AI-assisted original composition: Codex wrote the sequence and local synthesis produced the masters. '
             'No generative music model and no borrowed recording, sound font or sample pack is recorded.',
    'synthesis': 'Original sound design by local synthesis scripts under project direction. No borrowed recording, '
                 'sound font or sample pack is recorded.',
    'tts': 'Synthetic speech from a local text-to-speech model (Kokoro, Apache-2.0 code and model) under project '
           'direction. The model stays outside the game package and its publisher statements about training '
           'inputs apply. Individual performer consent documentation was not supplied.',
    'guide': 'Rendered or composed from the project\'s own models, layers and scripts for the printed and on-screen '
             'guides. Camera, layout and source version are recorded in the guide registers. Original build '
             'scripts are Apache-2.0.'}


@cache
def reviewed_digest(path):
    raw = Path('docs/source-derivatives.json').read_bytes()
    require(hashlib.sha256(raw).hexdigest() == 'e6a9b49dc9916b33c122bb4e53256d597d65994840dabbec47793f7f429cae20', 'Distribution register differs')
    changes = {r['path']:r for r in json.loads(raw)['files']}
    row = changes.get(str(path))
    if not row:
        return digest(path)
    require(row['distributed'] == {'sha256':digest(path), 'bytes':Path(path).stat().st_size},
            'Distribution file changed ' + str(path))
    return row['original']['sha256']


def source_agrees(path, original):
    return reviewed_digest(path) == original


def city_register():
    manifest = read_json(CITY_MEDIA)
    ledger = read_json(CITY_STATUS)
    require(manifest['episodeId'] == ledger['episodeId'] == 'spec002', 'Unexpected Iron City register')
    rows = manifest['assets'] + manifest['additionalRenditions']
    state = {row['assetId']: row for row in ledger['assets'] + ledger['renditions']}
    require(len(state) == len(rows) == len({r['assetId'] for r in rows}) and state.keys() == {r['assetId'] for r in rows},
            'Iron City ledger and allocation register list different assets')
    policy = manifest['sourcePolicy']['rights']
    require(set(CITY_DISCLOSURE) == set(policy) and {r['kind'] for r in rows} == set(CITY_KINDS), 'Review Iron City media classes')
    exports = {}
    sections = defaultdict(list)
    for row in rows:
        entry = state[row['assetId']]
        require(entry['kind'] == row['kind'] and entry['status'] == 'accepted'
                and entry['review']['state'] == 'approved', f"Iron City asset not accepted: {row['assetId']}")
        rights = policy[row['rights']]
        require(rights['license'] == 'CC-BY-4.0' and row['author'] == 'John Capobianco / Network Quest',
                f"Unexpected Iron City rights: {row['assetId']}")
        export = row['export']
        require(export.startswith(('public/assets/spec002/', 'public/guides/')) and export not in exports, export)
        file = checked_file(export, {'public'})
        require(digest(file) == entry['exportSha256'], f'Iron City export differs from the ledger: {export}')
        source = checked_file(row['source'], {'assets-src'})
        require(source_agrees(source,entry['sourceSha256']), f"Iron City source differs from the ledger: {row['source']}")
        exports[export] = row['assetId']
        notices = []
        folder = Path(row['source']).parent
        while folder.parts[:2] == ('assets-src', 'spec002') and len(folder.parts) > 2:
            if (folder / 'NOTICE.md').is_file():
                notices.append((folder / 'NOTICE.md').as_posix())
                break
            folder = folder.parent
        if not notices:
            notices.append(CITY_KIND_NOTICE.get(row['kind'], 'NOTICE'))
        notices.append('docs/evidence/spec002/source-rights.md')
        for notice in notices:
            checked_file(notice, {'assets-src', 'docs', 'NOTICE'})
        title = row['assetId'].removeprefix('spec002:ASSET-')
        if row in manifest['additionalRenditions']:
            title += ' · alternate rendition'
        sections[row['kind']].append('\n'.join([
            f'<details><summary>{escape(title)} — {escape(export.removeprefix("public/"))}</summary>',
            f'<p>{escape(row["title"])}. {escape(row["author"])}</p>',
            f'<p>{escape(CITY_DISCLOSURE[row["rights"]])}</p>',
            f'<p>Recorded license (project and inputs): {escape(rights["license"])}</p>',
            f'<p>Editable source: {project_link(row["source"], row["source"])}</p>',
            f'<p>Notices (in the project checkout): {escape(" · ".join(notices))}</p></details>']))
    public = {p.as_posix() for p in Path('public/assets/spec002').rglob('*') if p.is_file()}
    require({e for e in exports if e.startswith(CITY_ASSETS)} == public,
            'Iron City media inventory differs from the credited files; inspect additions and removals.')
    body = ['<h2 id="iron-city">Data Link: Iron City media</h2>',
            '<p>Credit John Capobianco / Network Quest and contributors for the Iron City media below, '
            'link the project and its license (CC BY 4.0 covers project-controlled creative work) and identify changes. '
            'Original scripts use Apache-2.0. Models, voices and tools named in a notice keep their own terms. '
            'Each entry names its editable source and notice as a path in the project checkout. '
            'Source links require repository access. See docs/iron-city-sources.md in the release for the city index.</p>',
            '<nav aria-label="Iron City media families">'
            + ' · '.join(f'<a href="#city-{k}">{name}</a>' for k, name in CITY_KINDS.items()) + '</nav>']
    for kind, name in CITY_KINDS.items():
        body.extend([f'<h3 id="city-{kind}">{name}</h3>', *sections[kind]])
    return '\n'.join(body), len(rows), exports


def media_register(public_links, wilderness_files):
    manifest = read_json(MEDIA)
    assets = manifest['assets'] + manifest['additionalRenditions']
    sections = defaultdict(list)
    exports = set()
    public_links.update([MEDIA.as_posix(), 'docs/source-retrieval.md'])
    for asset in assets:
        credit = asset['rights']
        evidence = rights_record(asset, public_links)
        id_ = asset['assetId'].removeprefix('spec001:ASSET-')
        title = id_
        rows = []
        for output in asset['exports']:
            file = output['file']
            path = file['path']
            require(path.startswith('public/assets/'), path)
            ordinary = checked_file(path, {'public'})
            require(ordinary.stat().st_size == file['bytes'] and digest(ordinary) == file['sha256'], path)
            exports.add(path)
            rows.append(escape(path.removeprefix('public/assets/')))
        if asset in manifest['additionalRenditions']:
            title += ' · alternate rendition'
        source_list = []
        for source in asset['sources']:
            file = source['file']
            require(file['path'].startswith(('assets-src/', 'docs/evidence/spec001/')), file['path'])
            require(source_agrees(checked_file(file['path'], {'assets-src', 'docs'}), file['sha256']), 'Changed source')
            public_links.add(file['path'])
            source_list.append(project_link(file['path'], f"{source['role']} · {Path(file['path']).name}"))
        notices = [project_link(p, p) for p in dict.fromkeys(
            credit['noticePaths'] + credit['termsSnapshotPaths'] + credit['inputPermissionPaths'])]
        for url in credit['sourceUrls']:
            parsed = urlsplit(url)
            require(parsed.scheme == 'https' and parsed.netloc in {'openai.com', 'huggingface.co', 'github.com'}
                    and not parsed.query and not parsed.fragment, 'Unexpected upstream media URL')
            notices.append(f'<a href="{escape(url)}">{escape(url)}</a>')
        notices.append(project_link(evidence, 'Verified rights, terms and input permissions'))
        sections[asset['kind']].append('\n'.join([
            f'<details><summary>{escape(title)} — {", ".join(rows)}</summary>',
            f'<p>{escape(" · ".join(credit["creators"]))}</p>',
            f'<p>{escape(credit["aiDisclosure"])}</p>',
            f'<p>Recorded licenses (project and inputs): {escape(", ".join(credit["licenseIds"]))}</p>',
            '<p>Sources: ' + ' · '.join(source_list) + '</p>',
            '<p>Notices: ' + ' · '.join(notices) + '</p></details>']))
    # The artist retained a full R01 composition beside the live architecture export.
    full_path = read_json('assets-src/rooms/R01-placements.json')['fullSceneReferenceExportPath']
    full = checked_file(full_path, {'public'})
    parity = read_json('assets-src/rooms/R01-animation-parity.json')['exportStructure'][full.name]
    require(full_path == REFERENCE and digest(full) == parity['sha256'] and full.stat().st_size == parity['bytes'],
            'Arrival Lift reference export changed')
    exports.add(full_path)
    # The checkout files and uncounted fittings have their own authorship and
    # digest records. Never add them to the accepted historical quota.
    detail = read_json(checked_file(DETAIL_INDEX, {'assets-src'}))
    require(detail['master'] == DETAIL_MASTER and detail['creator'] == 'John Capobianco'
            and detail['license'] == 'CC-BY-4.0'
            and source_agrees(checked_file(DETAIL_MASTER, {'assets-src'}), detail['masterSha256']),
            'Changed source or attribution for the lift fittings')
    checked_file(DETAIL_NOTICE, {'assets-src'})
    require(sorted(f['path'] for f in detail['exports']) == [
        'public/assets/models/detail/apprentice.glb', 'public/assets/models/detail/lift.glb'],
        'Unexpected detail export')
    for record in detail['exports']:
        model = checked_file(record['path'], {'public'})
        require(model.stat().st_size == record['bytes'] and digest(model) == record['sha256'], record['path'])
        exports.add(record['path'])
    notice = checked_file(ART_NOTICE, {'specs'}).read_text()
    for name in ('network-quest-logo.png', 'physical-layer.jpg'):
        path = 'public/assets/commerce/' + name
        art = checked_file(path, {'public'})
        require(any(name in line and digest(art) in line for line in notice.splitlines()), 'Changed Checkout art')
        exports.add(path)
    require(read_json('assets-src/source-index.json')['revision'] == SOURCES['underworld'],
            'Credit links must use the indexed media revision')
    city = read_json(checked_file(CANOPY, {'assets-src'}))
    require(city['author'] == 'John Capobianco' and city['license'] == 'CC-BY-4.0'
            and city['path'] == 'public/guides/iron-city-canopy.png'
            and digest(checked_file(city['path'], {'public'})) == city['sha256']
            and Path(city['path']).stat().st_size == city['bytes'], 'Canopy screenshot or attribution differs')
    public_links.update(SUPPLEMENTS)
    city_body, city_count, city_exports = city_register()
    for path, (size, sha, _) in COMMERCE.items():
        file = checked_file(path, {'public'})
        require(file.stat().st_size == size and digest(file) == sha, f'Checkout art differs: {path}')
    exports |= set(COMMERCE)
    require(exports | {p for p in city_exports if p.startswith(CITY_ASSETS)} | wilderness_files
            == {p.as_posix() for p in Path('public/assets').rglob('*') if p.is_file()},
            'Public media inventory differs from the credited files; inspect additions and removals.')
    public_links.update(['assets-src/rooms/T063-NOTICE.md', 'assets-src/rooms/R01.blend'])
    names = {'room-model':'Room architecture', 'character-model':'Character models', 'prop-model':'Props',
             'sprite-sheet':'Sprite sheets', 'scene-layer':'Room layers', 'portrait':'Portraits',
             'illustration':'Illustrations', 'music':'Music', 'ambience':'Room ambience',
             'effect':'Effects', 'voice':'Voices'}
    require(sections.keys() == names.keys(), 'Review changed media families')
    body = ['<!doctype html><html lang="en"><head><meta charset="utf-8">',
            '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<title>Network Quest · Media credits and editable sources</title>',
            '<style>body{font:1.05rem/1.55 system-ui,sans-serif;max-width:56rem;margin:auto;padding:1rem;'
            'overflow-wrap:anywhere;color:#182720;background:#f8f6ef}a{color:#185443}summary{cursor:pointer;'
            'padding:.45rem 0}details{border-top:1px solid #aaa}a:focus-visible,summary:focus-visible{'
            'outline:3px solid #9b4218;outline-offset:2px}</style></head><body><main>',
            '<h1>Media credits and editable sources</h1><p>Network Quest — John Capobianco and contributors. '
            'Credit each named creator, link the project and its applicable license, and identify changes. '
            'CC BY 4.0 covers project-controlled creative work. Original scripts use Apache-2.0. '
            'Production software, weights and references retain their own terms.</p>',
            '<p>' + project_link('docs/source-retrieval.md', 'Download and verify editable media')
            + ' · ' + project_link(MEDIA.as_posix(), 'Full manifest, prompts and export lineage')
            + ' · <a href="notices.txt">Full license texts</a></p>',
            '<nav aria-label="Media families">' + ' · '.join(f'<a href="#{k}">{name}</a>' for k, name in names.items()) + '</nav>']
    for kind, name in names.items():
        body.extend([f'<h2 id="{kind}">{name}</h2>', *sections[kind]])
    body.extend(['<h2>Full Arrival Lift reference model</h2><p>models/R01.glb · John Capobianco and Network Quest. '
                 'Codex-assisted Blender construction. The reference composition contains the original architecture, '
                 'characters and props. Project-controlled media use CC BY 4.0. '
                 + project_link('assets-src/rooms/R01.blend', 'Editable room') + ' · '
                 + project_link('assets-src/rooms/T063-NOTICE.md', 'Source and export notice') + '</p>',
                 '<h2>Lift fittings and apprentice costume</h2><p>John Capobianco and Network Quest contributors. '
                 'Original Codex-assisted Blender modeling and interface illustrations. CC BY 4.0 applies to the '
                 'project-controlled artwork and Apache-2.0 to its build code. The two optional files '
                 'models/detail/lift.glb and models/detail/apprentice.glb attach to the credited originals. '
                 + project_link(DETAIL_MASTER, 'Editable assembly') + ' · ' + project_link(DETAIL_NOTICE, 'Construction and credits')
                 + ' · ' + project_link(DETAIL_INDEX, 'Verified exports') + '</p>',
                 '<h2>Iron City preview</h2><p>The Spanning Tree Canopy still in the book is an unchanged capture '
                 'of the in-development rehearsal. John Capobianco and Network Quest contributors · CC BY 4.0. '
                 + project_link(CANOPY, 'Capture record') + '</p>',
                 '<h2 id="web-checkout">Web edition checkout art</h2>',
                 *[f'<details><summary>{escape(path.removeprefix("public/"))}</summary><p>{escape(note)}</p>'
                   '<p>Project-controlled creative work: CC BY 4.0. Credit John Capobianco / Network Quest and identify changes. '
                   'Provenance record: specs/003-layer-one-monetization/checkout-art.md in the project checkout.</p></details>'
                   for path, (_, _, note) in COMMERCE.items()],
                 city_body, '</main></body></html>'])
    return '\n'.join(body) + '\n', len(assets) + city_count, exports | set(city_exports) | wilderness_files


def software_register():
    inventory = read_json('licenses/dependency-inventory.json')
    php_packages = {p['name']: p for p in read_json('server/vendor/composer/installed.json')['packages']}
    chunks = ['Network Quest — software and original-work notices\n'
              'Credit John Capobianco and contributors. Describe changes and preserve the applicable notice.\n'
              f'{REPOSITORY}\n'
              'Media attribution, sources and generation methods accompany this file in media.html.\n'
              'Project-controlled works use the following licenses. Dependencies keep their terms.']
    for file in ('NOTICE', 'LICENSE', 'LICENSE-ASSETS'):
        text = Path(file).read_bytes().decode()
        if file == 'NOTICE':
            # Use the released project address without editing the historical source notice.
            text = text.replace(REPOSITORY.removesuffix('-Source') + '\n', REPOSITORY + '\n')
        chunks += [file, text]
    for ecosystem in ('npm', 'composer'):
        for package in inventory[ecosystem]:
            name = package['name']
            if package['dev'] and not (ecosystem == 'npm' and name in INJECTED_PACKAGES):
                continue
            if ecosystem == 'composer':
                scope = 'PHP service dependency'
                installed = Path('server/vendor') / name
                actual = php_packages[name]
                require(actual['version'] == package['version'] and actual['source'] == package['source'],
                        f'Installed Composer version differs: {name}')
                url = package['source']['url'] + ' @ ' + package['source']['reference']
            else:
                scope = ('Browser dependency' if name in BROWSER_PACKAGES else 'Emitted build helpers'
                         if name in INJECTED_PACKAGES else 'Production lock; contributor tooling')
                installed = Path(package['lockPath'])
                actual = read_json(installed / 'package.json')
                require(actual['name'] == name and actual['version'] == package['version']
                        and actual['license'] == package['license'], f'Installed npm package differs: {name}')
                url = package['archiveUrl']
            declared = package['license']
            chunks += [f'{name} {package["version"]} · {scope} · '
                       + (declared if isinstance(declared, str) else ', '.join(declared)), url]
            for row in package['notices']:
                source = checked_file(row['path'], {'licenses'})
                relative = Path(*source.parts[3:])
                copy = installed / relative
                require(digest(copy) == digest(source) == row['sha256'], f'Installed notice differs: {copy}')
                chunks += [relative.as_posix(), source.read_bytes().decode()]
    for source in read_json('licenses/runtime/sources.json'):
        file = checked_file(source['path'], {'licenses'})
        require(digest(file) == source['sha256'], file)
        chunks += [source['name'] + ' · ' + source['license'], source['use'], source['source'], file.read_bytes().decode()]
    require(Path('server/vendor/composer/LICENSE').read_bytes().strip()
            == Path('licenses/runtime/composer.txt').read_bytes().strip(), 'Composer autoloader notice differs')
    return '\n\n'.join(chunks) + '\n'


def public_tree(revision):
    url = f'https://api.github.com/repos/automateyournetwork/Network-Quest-Source/git/trees/{revision}?recursive=1'
    with urlopen(url, timeout=45) as response:
        tree = json.load(response)
    require(tree['sha'] == revision and not tree['truncated'], 'Incomplete public source tree')
    return {item['path']: item['sha'] for item in tree['tree']
            if item['type'] == 'blob' and item['mode'] in ('100644', '100755')}


def local_tree(revision, directory=ROOT):
    tree = subprocess.check_output(['git', '--no-replace-objects', '-C', directory, 'ls-tree', '-r', '-z', revision],
                                   env=dict(os.environ, GIT_NO_LAZY_FETCH='1', GIT_TERMINAL_PROMPT='0')).split(b'\0')
    blobs = {}
    for row in filter(None, tree):
        header, name = row.split(b'\t', 1)
        mode, typ, oid = header.split()
        if typ == b'blob' and mode in (b'100644', b'100755'):
            blobs[name.decode()] = oid.decode()
    return blobs


def published_links(html, tree):
    """Distributed sources include declared portability edits. Compare the exact public blobs."""
    links = re.findall(r'href="' + re.escape(REPOSITORY) + r'/blob/([0-9a-f]{40})/([^"]+)"', html)
    pins = dict(CREDITS['previous']['publicLinks'])
    pins['wilderness'] = {
        'references': 556, 'unique': 472,
        'sha256': 'a7f46e4e64970494166fc1ce4ed4bfb3bb5d34f697eb34c5a3c954f0ab1eb00b',
    }
    require({rev for rev, _ in links} == {SOURCES[key] for key in pins}, 'Unexpected edition link')
    for key, pin in pins.items():
        revision = SOURCES[key]
        paths = [unquote(path) for rev, path in links if rev == revision]
        require(len(paths) == pin['references'] and len(set(paths)) == pin['unique'], 'Public link totals differ')
        blobs = tree(revision)
        rows = [[path, blobs[path]] for path in sorted(set(paths))]
        require(hashlib.sha256(json.dumps(rows, separators=(',', ':')).encode()).hexdigest() == pin['sha256'],
                'Published source files differ: ' + revision)
        print(f'Verified {len(paths)} credit links to {len(rows)} files at {revision}.')


def verify_links(blobs, paths, revision, scope):
    for path in sorted(paths):
        data = Path(path).read_bytes()
        oid = hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()
        require(blobs.get(path) == oid, f'{scope} source link differs: {path}')
    print(f'Verified {len(paths)} {scope} source links at {revision}.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='update the two checked-in distribution artifacts')
    parser.add_argument('--public', action='store_true', help='check all three published media trees on GitHub')
    parser.add_argument('--earlier-source', type=Path, help='check a local copy of the published source edition offline')
    parser.add_argument('--committed', action='store_true', help='verify the three production inputs against local commits offline')
    args = parser.parse_args()
    os.chdir(ROOT)
    subprocess.run([sys.executable, 'tools/license-inventory.py'], check=True)
    wilderness = runpy.run_path(str(ROOT / 'tools/wilderness_credits.py'))
    checks, new_files, inputs = wilderness['audit'](CREDITS)
    require(checks == CREDITS['checks'], 'Review differences against the three field guides')
    original = CREDITS['previous']
    require((original['originalUnderworld'], original['originalRetrievalGuide'], original['originalIronCity'])
            == (MEDIA_REVISION, GUIDE_REVISION, CITY_REVISION), 'Original media revision differs')
    public_links = set()
    media, count, exports = media_register(public_links, set(new_files))
    notices = software_register().encode()
    require(hashlib.sha256(media.encode()).hexdigest() == original['mediaRegisterSHA256'],
            'Earlier credits differ from the independently published edition')
    require(hashlib.sha256(notices).hexdigest() == original['softwareNoticesSHA256'],
            'Software notices differ from the independently published edition')
    if args.committed:
        index = read_json('assets-src/iron-city-source-index.json')
        require(index['revision'] == '54ac99c3bbdd04642dccc01cc2d462df77c6e9da', 'Iron City source revision differs')
        verify_links(local_tree(index['revision']), {r['path'] for r in index['files']}, index['revision'], 'guide edition')
        rows = read_json(CITY_MEDIA)
        sources = {r['source'] for r in rows['assets'] + rows['additionalRenditions']}
        require(sources <= {r['path'] for r in index['files']}, 'City source absent from index')
        for paths, revision in ((public_links - {GUIDE}, SOURCES['underworld']), ({GUIDE}, SOURCES['ironCity']),
                                (sources, SOURCES['ironCity']), (inputs | set(wilderness['ADDENDA']), 'HEAD')):
            verify_links(local_tree(revision), paths, revision, 'distribution')
    # Keep a byte check of the two-realm register above. Its checkout description
    # predates the new cover used for the standalone third level.
    previous_offer = 'It is the only product image the project has: there is no separate Level 2 product image.'
    require(media.count(previous_offer) == 1, 'Check the earlier checkout credit')
    media = media.replace(previous_offer, 'Levels 1 and 2 share this picture. The Level 3 checkout uses a JPEG copy of '
                          'The Kit and the Castle, the Arcade cover by John Capobianco and Network Quest contributors '
                          'with OpenAI image generation. The Field guides section links to its artwork and credits.')
    insert = '<nav aria-label="Media families">'
    links = '<a href="#field-guides">Field guides</a> · <a href="#wilderness">Wilderness media</a> · '
    media = media.replace('</head>', wilderness['STYLE'] + '</head>')
    media = media.replace(insert, insert + links).replace('</main>', wilderness['section'](CREDITS, new_files) + '\n</main>')
    if args.committed:
        published_links(media, local_tree)
    if args.earlier_source:
        published_links(media, lambda revision: local_tree(revision, args.earlier_source))
    if args.public:
        published_links(media, public_tree)
    rendered = {'media.html': media.encode(), 'notices.txt': notices}
    sensitive = re.compile(rb'/Users/|/root/loop|\.local/operator|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|'
                           rb'gh[pousr]_[A-Za-z0-9]{22,}|GOCSPX-[A-Za-z0-9_-]{15,}|ya29\.[A-Za-z0-9_-]{20,}')
    for name, data in rendered.items():
        require(not sensitive.search(data), f'Private path or credential pattern in {name}')
    if args.write:
        PUBLIC.mkdir(exist_ok=True)
    require(PUBLIC.resolve() == ROOT / PUBLIC and all(not p.is_symlink() for p in PUBLIC.iterdir()),
            'Credits directory must contain ordinary files')
    if args.write:
        for name, data in rendered.items():
            (PUBLIC / name).write_bytes(data)
    require({p.name for p in PUBLIC.iterdir()} == set(rendered), 'Unexpected public credits file')
    for name, data in rendered.items():
        require((PUBLIC / name).read_bytes() == data, f'Stale or edited public/credits/{name}')
    print(f'Verified {count} earlier renditions, {len(new_files)} Wilderness media files, '
          f'{checks["guideFiles"]["files"]} guide files and both credit registers.')


if __name__ == '__main__':
    main()
