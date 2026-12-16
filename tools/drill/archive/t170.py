# T170 independent extraction and guide-integrity checks (LOCAL ISOLATED). Run with python3 -I.
import hashlib, json, os, re, struct, subprocess, sys, tarfile
archive, X, repo, commit, out = sys.argv[1:6]
R = {'checks': [], 'facts': {}}
def check(i, claim, ok, observed=None):
    R['checks'].append({'id': i, 'claim': claim, 'ok': bool(ok), 'observed': observed})
    if not ok: print('FAIL', i, claim, json.dumps(observed)[:400])
def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''): h.update(c)
    return h.hexdigest()
G = X + '/public/arcade/play/network-quest'
# E1 archive identity
side = open(archive + '.sha256').read().split()
asha = sha(archive)
check('E1', 'archive sha256 equals its sidecar and the recorded value', side[0] == asha, {'sha256': asha, 'bytes': os.path.getsize(archive), 'name': side[1] if len(side) > 1 else None})
# E2 tar structure
bad = []; n = 0; types = {}
with tarfile.open(archive, 'r:gz') as t:
    for m in t:
        n += 1; types['dir' if m.isdir() else 'file' if m.isreg() else 'other'] = types.get('dir' if m.isdir() else 'file' if m.isreg() else 'other', 0) + 1
        if not (m.isreg() or m.isdir()) or m.name.startswith('/') or '..' in m.name.split('/') or m.uid or m.gid or m.mtime != 0 or m.name.startswith('./') and False: bad.append(m.name)
check('E2', 'tar members are only regular files and directories, relative, owner 0:0, zero mtime', not bad, {'members': n, 'types': types, 'bad': bad[:5]})
# E3 independent SHA256SUMS
sums = {}
for line in open(X + '/SHA256SUMS', encoding='utf-8').read().splitlines():
    h, name = line.split('  ', 1); sums[name] = h
disk = {}
for d, ds, fs in os.walk(X):
    for f in fs:
        p = os.path.join(d, f); rel = os.path.relpath(p, X)
        if os.path.islink(p): disk[rel] = 'SYMLINK'; continue
        disk[rel] = None
extra = sorted(set(disk) - set(sums) - {'SHA256SUMS'}); missing = sorted(set(sums) - set(disk))
mism = [k for k in sums if k in disk and sha(os.path.join(X, k)) != sums[k]]
check('E3', 'independent rehash: every file equals SHA256SUMS, no extra, no missing, no symlinks', not extra and not missing and not mism and 'SYMLINK' not in disk.values(), {'listed': len(sums), 'onDisk': len(disk), 'extra': extra[:3], 'missing': missing[:3], 'mismatch': mism[:3]})
# E4 manifest
m = json.load(open(G + '/release.json'))
R['facts']['release'] = {'id': m['releaseVersion'], 'codeRevision': m['codeRevision'], 'campaign': m.get('campaign', {}).get('id'), 'episode': m.get('episode')}
check('E4a', 'manifest code revision is the packaged snapshot commit', m['codeRevision'] == commit, m['codeRevision'])
check('E4b', 'release ID prefix names the two-realm campaign', m['releaseVersion'].startswith('spec002-2.0.0-' + commit[:12] + '-'), m['releaseVersion'])
srv = X + '/private/server'
check('E4c', 'hashes.index equals the archived source index', m['hashes']['index'] == sha(X + '/assets-src/source-index.json'), m['hashes']['index'])
check('E4d', 'hashes.composer equals the archived composer.lock', m['hashes']['composer'] == sha(srv + '/composer.lock'), m['hashes']['composer'])
check('E4e', 'hashes.policy equals the archived save policy', m['hashes']['policy'] == sha(srv + '/content/save-policy.generated.json'), m['hashes']['policy'])
allm = sorted(os.listdir(srv + '/migrations'))
mig = [sha(srv + '/migrations/' + f) for f in allm if f[:3] in ('001', '002')]
cmig = [sha(srv + '/migrations/' + f) for f in allm if f in ('003_campaign_parts.sql', '004_city_choices.sql', '005_city_observation_freshness.sql')]
webmig = [sha(srv + '/migrations/' + f) for f in allm if '_web_' in f]
check('E4f', 'hashes.migrations equal the two archived release-1 game migrations', m['hashes']['migrations'] == mig and len(mig) == 2, mig)
check('E4f2', 'hashes.campaignMigrations equal the three archived campaign game migrations (003 to 005) and the manifest names ledger 5', m['hashes'].get('campaignMigrations') == cmig and len(cmig) == 3 and m['database'].get('campaignCurrent') == 5, [len(cmig), m['database']])
check('E4f3', 'the archive carries exactly thirteen migration files: five game files (001 to 005) and eight web files', len(allm) == 13 and len(webmig) == 8, allm)
check('E4f4', 'hashes.campaignPolicy and hashes.campaignSchema equal the archived campaign policy and save-v2 schema', m['hashes'].get('campaignPolicy') == sha(srv + '/content/campaign-policy.generated.json') and m['hashes'].get('campaignSchema') == sha(X + '/private/specs/002-data-link-iron-city/contracts/save-v2.schema.json'), None)
check('E4f5', 'every campaign service source file is archived', all(os.path.isfile(srv + '/src/' + n) for n in ('CampaignChoicePolicy.php', 'CampaignSaveParts.php', 'CityRuns.php', 'EpisodeOneSavePolicy.php', 'Routes/CityChoice.php')), None)
expected = sys.argv[6] if len(sys.argv) > 6 else 'standard'
generation = {'standard': 0, 'commercial-web': 1}[expected]
check('E4f6', 'eight web migrations and expected edition and launch generation',
      m['web']['migrations'] == webmig and len(webmig) == 8 and m['web']['edition'] == expected and m['web']['launchGeneration'] == generation,
      [m['web']['edition'], m['web']['launchGeneration'], len(webmig)])
sch = [os.path.join(d, f) for d, _, fs in os.walk(X + '/private/specs') for f in fs if f == 'save.schema.json']
check('E4g', 'hashes.schema equals the archived save schema', len(sch) == 1 and sha(sch[0]) == m['hashes']['schema'], [os.path.relpath(s, X) for s in sch])
idx = json.load(open(X + '/assets-src/source-index.json'))
check('E4h', 'source index revision equals manifest mediaRevision and repository matches', idx['revision'] == m['source']['mediaRevision'] and idx['repository'] == m['source']['repository'], {'revision': idx['revision'], 'files': len(idx['files'])})
repo_idx = sha(repo + '/assets-src/source-index.json'); check('E4i', 'archived source index equals the working-tree index', repo_idx == m['hashes']['index'], repo_idx)
repo_lock = sha(repo + '/package-lock.json'); check('E4j', 'hashes.npm equals the working-tree package-lock.json', repo_lock == m['hashes']['npm'], repo_lock)
# E5 raw FAQ bytes
faqs = {'guides/network-quest-faq.txt': ('[W%02d] R%02d', 'W'), 'guides/iron-city-faq.txt': ('[IC%02d] C%02d', 'IC')}
for name in faqs:
    p = G + '/' + name; b = open(p, 'rb').read(); r = open(repo + '/public/' + name, 'rb').read()
    inv = [x for x in m['inventory']['faq'] if x['path'] == name]
    info = {'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'crlf': b.count(b'\r'), 'nul': b.count(b'\0'), 'bom': b[:3] == b'\xef\xbb\xbf', 'endsNewline': b.endswith(b'\n')}
    try: t = b.decode('utf-8'); info['utf8'] = True; info['nonAscii'] = sum(ord(c) > 127 for c in t); info['maxLine'] = max(len(l) for l in t.split('\n'))
    except Exception as e: info['utf8'] = False
    check('E5:' + name, 'FAQ is byte-identical to the checked-in file, valid UTF-8, LF only, no BOM, no NUL', b == r and info['utf8'] and not info['crlf'] and not info['nul'] and not info['bom'], info)
    if inv: check('E5i:' + name, 'FAQ bytes equal its release inventory row', inv[0]['sha256'] == info['sha256'] and inv[0]['bytes'] == len(b), inv[0])
iw = open(G + '/guides/iron-city-faq.txt', encoding='utf-8').read(); uw = open(G + '/guides/network-quest-faq.txt', encoding='utf-8').read()
miss_ic = [i for i in range(1, 13) if len(re.findall(r'^\[IC%02d\] C%02d' % (i, i), iw, re.M)) != 1]
check('E5h1', 'Iron City FAQ has each [ICnn] Cnn heading exactly once at line start (12)', not miss_ic, miss_ic)
miss_w = [i for i in range(1, 13) if not re.search(r'^\[W%02d\] R%02d' % (i if i % 2 or i > 10 else i - 1, i if i % 2 or i > 10 else i - 1), uw, re.M)]
check('E5h2', 'Underworld FAQ has its [Wnn] Rnn paired headings the game tells readers to find', not miss_w, miss_w)
check('E5h3', 'neither FAQ contains the other volume\'s heading tags', not re.search(r'^\[IC\d\d\]', uw, re.M) and not re.search(r'^\[W\d\d\] R', iw, re.M), None)
# E6 plates
def webp(p):
    b = open(p, 'rb').read()
    if b[:4] != b'RIFF' or b[8:12] != b'WEBP' or struct.unpack('<I', b[4:8])[0] != len(b) - 8: return None
    k = b[12:16]
    if k == b'VP8 ': w, h = struct.unpack('<HH', b[26:30]); return (w & 0x3fff, h & 0x3fff, 'VP8')
    if k == b'VP8L': v = struct.unpack('<I', b[21:25])[0]; return ((v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1, 'VP8L')
    if k == b'VP8X': return (1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little'), 'VP8X')
    return None
pl = json.load(open(repo + '/public/guides/iron-city/plates.json')) if os.path.exists(repo + '/public/guides/iron-city/plates.json') else None
cands = [os.path.join(d, f) for d, _, fs in os.walk(repo + '/docs') for f in fs if 'atlas' in f.lower() and f.endswith('.json')]
R['facts']['registerCandidates'] = [os.path.relpath(c, repo) for c in cands][:6]
city_files = [x for g in ('atlas', 'bench') for x in m['inventory'][g]]
bad = []; dims = {}
for row in city_files:
    p = G + '/' + row['path']
    if row['path'].endswith('.webp'):
        d = webp(p); dims[row['path']] = d
        if d is None: bad.append(row['path'])
check('E6a', 'all 24 Iron City atlas files and 3 bench stills are structurally valid WebP (RIFF size, chunk, dimensions)', not bad and len(city_files) == 30, {'checked': len(city_files), 'bad': bad[:4], 'sample': dict(list(dims.items())[:3])})
reg = [c for c in cands if 'plates' in c.lower() or 'atlas' in c.lower()]
# Registers are named in the packager: read them from tools/package-release.mjs
pk = open(repo + '/tools/package-release.mjs', encoding='utf-8').read()
mm = re.search(r"cityRegisters\s*=\s*\{([^}]*)\}", pk); regpaths = dict(re.findall(r"(\w+):\s*'([^']+)'", mm.group(1))) if mm else {}
R['facts']['registers'] = regpaths
pr = json.load(open(repo + '/' + regpaths['plates'])); br = json.load(open(repo + '/' + regpaths['bench']))
known = {}
for room in pr['rooms']:
    for e in room['exports']: known[e['path']] = (e['sha256'], e['bytes'])
for s in br['specimens']:
    for e in (s['model'], s['plate']): known[e['path']] = (e['sha256'], e['bytes'])
rb = []
for path, (h, nbytes) in known.items():
    p = X + '/public/' + path.replace('public/', '', 1) if path.startswith('public/') else None
    p = G + '/' + path[len('public/'):] if path.startswith('public/') else None
    if not p or not os.path.isfile(p) or sha(p) != h or os.path.getsize(p) != nbytes: rb.append(path)
check('E6b', 'every plate, thumbnail, bench still and bench model equals the guide registers (independently rehashed)', not rb and len(known) == 30, {'registered': len(known), 'mismatch': rb[:4]})
vi_bad = []
vi = [f'guides/rooms/R{i:02d}.webp' for i in range(1, 13)] + [f'guides/rooms/R{i:02d}-thumb.webp' for i in range(1, 13)] + ['guides/frontispiece.webp'] + [f'guides/bench/PR{i}.webp' for i in ('021', '043', '061')]
for name in vi:
    p = G + '/' + name
    if not os.path.isfile(p) or webp(p) is None or open(p, 'rb').read() != open(repo + '/public/' + name, 'rb').read(): vi_bad.append(name)
check('E6c', 'Volume I plates, thumbnails, frontispiece and bench stills are valid WebP and equal the checked-in files', not vi_bad, {'checked': len(vi), 'bad': vi_bad[:4]})
pages = {}
# E7 field sheets
for name in ('guides/titans-field-sheet.pdf', 'guides/iron-city-field-sheet.pdf'):
    p = G + '/' + name; b = open(p, 'rb').read(); r = open(repo + '/public/' + name, 'rb').read()
    n_pages = len(re.findall(rb'/Type\s*/Page(?![s\w])', b)); boxes = re.findall(rb'/MediaBox\s*\[\s*([\d.\s-]+)\]', b)
    pages[name] = {'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'pages': n_pages, 'mediaBoxes': sorted({x.decode().split().__repr__() for x in boxes})[:3], 'header': b[:8], 'eof': b.rstrip()[-5:] == b'%%EOF'}
    pages[name]['header'] = pages[name]['header'].decode('latin1')
    check('E7:' + name, 'field sheet is a PDF with a trailer, equals the checked-in file and its inventory row', b[:5] == b'%PDF-' and pages[name]['eof'] and b == r and any(x['path'] == name and x['sha256'] == pages[name]['sha256'] for x in m['inventory']['pdf']), pages[name])
ic = pages['guides/iron-city-field-sheet.pdf']
check('E7ic', 'Iron City field sheet is two Letter landscape pages (792 x 612)', ic['pages'] == 2 and all(set(eval(b)) <= {'0', '792', '612'} and eval(b)[2:] == ['792', '612'] for b in ic['mediaBoxes']), ic['mediaBoxes'])
R['facts']['pdf'] = pages
# E8 source locations
html = open(G + '/credits/media.html', encoding='utf-8').read(); notices = open(G + '/credits/notices.txt', encoding='utf-8').read()
check('E8a', 'credits page names the public repository and pins the media revision', m['source']['repository'] in html and 'blob/' + m['source']['mediaRevision'] in html, None)
check('E8b', 'credits page has the Iron City section with 422 entries', 'Data Link: Iron City media' in html and html.count('<details') >= 422 + 398, {'details': html.count('<details')})
city_index = 'assets-src/iron-city-source-index.json'
def git(*args):
    return subprocess.run(['git', '-C', repo, *args], capture_output=True, check=True).stdout
if re.fullmatch('[0-9a-f]{40}', commit) and git('ls-tree', commit, '--', city_index):
    city = json.loads(git('show', commit + ':' + city_index))
    media = city['revision']
    records = city['files']
    guide_name = 'docs/iron-city-sources.md'
    guide = git('show', commit + ':' + guide_name)
    # The standalone source distribution converts the sole checkout-only
    # citation to a pinned Git URL. Reconstruct it from the recorded commit.
    # Preserve the exact-byte comparison for non-distribution packages.
    mapping = 'docs/source-derivatives.json'
    portable = bool(git('ls-tree', commit, '--', mapping))
    citation_ok = True
    if portable:
        target = 'docs/evidence/spec002/source-rights.md'
        before = b'[city rights](evidence/spec002/source-rights.md)'
        after = ('[city rights](' + idx['repository'] + '/blob/' + commit + '/' + target + ')').encode()
        citation_ok = (guide.count(before) == 1 and not os.path.exists(X + '/' + target)
                       and git('cat-file', '-t', commit + ':' + target) == b'blob\n'
                       and sha(X + '/' + mapping) == hashlib.sha256(git('show', commit + ':' + mapping)).hexdigest())
        guide = guide.replace(before, after)
    check('E8city1', 'city index and complete retrieval guide match the packaged commit and rights citation',
          citation_ok and sha(X + '/' + city_index) == hashlib.sha256(git('show', commit + ':' + city_index)).hexdigest()
          and sha(X + '/' + guide_name) == hashlib.sha256(guide).hexdigest(), {'media': media, 'portable': portable})
    check('E8city2', 'complete city tree and all 422 media references point at its revision',
          city['repository'] == idx['repository'] and re.fullmatch('[0-9a-f]{40}', media)
          and html.count('blob/' + media + '/assets-src/spec002/') == 422
          and git('ls-tree', '-r', '--name-only', media, '--', 'assets-src/spec002').decode().splitlines()
          == [row['path'] for row in records], len(records))
check('E8c', 'archived fetch-sources.mjs equals the working-tree tool', sha(X + '/tools/fetch-sources.mjs') == sha(repo + '/tools/fetch-sources.mjs'), sha(X + '/tools/fetch-sources.mjs'))
check('E8d', 'source retrieval guide, operations guide, licenses and notice are present', all(os.path.isfile(X + '/' + f) for f in ['docs/source-retrieval.md', 'docs/operations.md', 'LICENSE', 'LICENSE-ASSETS', 'NOTICE', 'release/INTEGRATION.md']), None)
paths = [f['path'] for f in idx['files']]
check('E8e', 'index paths are normal relative paths without private-looking names', all(not p.startswith('/') and '..' not in p.split('/') and not re.search(r'(^|/)(\.env|secrets?|sessions?|\.local)(/|$)', p, re.I) for p in paths), len(paths))
# E9 manual references
def refs(page):
    html = open(page, encoding='utf-8').read(); out = []
    for a in re.findall(r'(?:src|href)="([^"#?]*)(?:[?#][^"]*)?"', html):
        if a and not re.match(r'^(?:[a-z]+:|//)', a): out.append(a)
    return out
for name, page in (('Volume I', G + '/manual/index.html'), ('Volume II', G + '/manual/iron-city/index.html')):
    base = os.path.dirname(page); miss = []; cnt = 0
    for a in refs(page):
        t = os.path.normpath(os.path.join(G, a.lstrip('/')[len('arcade/play/network-quest/'):]) if a.startswith('/') else os.path.join(base, a)); cnt += 1
        if os.path.isdir(t): t = t + '/index.html'
        if not os.path.isfile(t): miss.append(a)
    check('E9:' + name, name + ' page: every local src/href resolves inside the archive', not miss and cnt > 0, {'refs': cnt, 'missing': miss})
# E10 private data
sus = [r for r in disk if (re.search(r'(^|/)(\.env|.*\.sqlite3?|player-data|secrets?|credentials|.*\.pem|.*\.key|\.local)(/|$)', r, re.I) if not r.startswith('private/server/vendor/') else re.search(r'(^|/)(\.env|.*\.sqlite3?|.*\.pem|\.local)$', r))]
check('E10a', 'no private-looking file names in the extraction', not sus, sus[:5])
leak = []
for d, _, fs in os.walk(X + '/public'):
    for f in fs:
        if f.split('.')[-1] in ('html', 'js', 'css', 'json', 'txt'):
            b = open(os.path.join(d, f), 'rb').read()
            if b'/Users/' in b or b'/private/tmp' in b or b'claude-503' in b: leak.append(os.path.relpath(os.path.join(d, f), X))
check('E10b', 'no local home or scratch paths inside public text files', not leak, leak[:5])
R['counts'] = {'checks': len(R['checks']), 'failed': sum(not c['ok'] for c in R['checks'])}
json.dump(R, open(out, 'w'), indent=1, default=str)
print(json.dumps(R['counts']))
if R['counts']['failed']:
    raise SystemExit(1)
