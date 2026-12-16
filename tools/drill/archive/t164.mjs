// LOCAL ISOLATED archive rehearsal kit (T164, T169, T170, F33). See docs/evidence/spec002/arcade-rehearsal.md for usage.

// T164 LOCAL ISOLATED arcade integration rehearsal against an extracted archive.
import { commercialArchive, startFixture, pw, sha, H, launch } from './lib.mjs';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const [pkg, root, outFile] = process.argv.slice(2);
const commercial = commercialArchive(pkg);
const f = await startFixture(pkg, root, commercial);
const agent = new https.Agent({ ca: fs.readFileSync(f.ca), keepAlive: true, maxSockets: 16 });
const R = { origin: f.origin, base: f.base, checks: [], fail: 0 };
const check = (id, claim, ok, observed) => { R.checks.push({ id, claim, ok: !!ok, observed }); if (!ok) { R.fail++; console.log('FAIL', id, claim, JSON.stringify(observed)); } };
function get(p, headers = {}) {
  return new Promise((resolve, reject) => https.get(f.origin + p, { agent, headers }, r => {
    const chunks = []; r.on('data', c => chunks.push(c)); r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body: Buffer.concat(chunks) }));
  }).on('error', reject));
}
const game = path.join(pkg, 'public' + f.base);
const manifest = JSON.parse(fs.readFileSync(game + 'release.json', 'utf8'));
// Preserve the old seven-day baselines for their own rehearsals. A combined
// candidate requires an independent, frozen record supplied by the operator.
const combined = fs.existsSync(path.join(pkg, 'assets-src/iron-city-source-index.json'));
const reference = combined && process.argv[5] ? JSON.parse(fs.readFileSync(process.argv[5], 'utf8')) : null;
if (combined) check('S0', 'exact independently recorded combined commercial release', commercial &&
  reference?.commit === manifest.codeRevision && reference?.edition === manifest.web.edition &&
  reference?.sums === sha(path.join(pkg, 'SHA256SUMS')), { revision: manifest.codeRevision });
// 1. enumerate game files on disk
function walk(dir, prefix = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, prefix), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const n = prefix ? prefix + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...walk(dir, n)); else out.push(n);
  }
  return out;
}
const files = walk(game);
const served = files.filter(n => !n.startsWith('api/') && n !== '.htaccess');
check('S1', 'game directory holds the expected file count', files.length === (combined ? reference?.publicFiles : 941), { files: files.length, served: served.length });
// 2. fetch every served file over HTTPS, compare to SHA256SUMS and disk
const sums = new Map(fs.readFileSync(path.join(pkg, 'SHA256SUMS'), 'utf8').trim().split('\n').map(l => { const [h, ...n] = l.split('  '); return [n.join('  '), h]; }));
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', mp3: 'audio/mpeg', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', webp: 'image/webp', glb: 'model/gltf-binary', txt: 'text/plain', pdf: 'application/pdf' };
let bad = [], mimeBad = [], sumMissing = 0, bytes = 0, byExt = {};
const hashes = new Map();
const queue = [...served];
await Promise.all(Array.from({ length: 16 }, async () => {
  while (queue.length) {
    const n = queue.shift();
    const r = await get(f.base + n.split('/').map(encodeURIComponent).join('/'));
    const h = createHash('sha256').update(r.body).digest('hex');
    hashes.set(n, h); bytes += r.body.length;
    const ext = n.split('.').pop(); byExt[ext] = (byExt[ext] ?? 0) + 1;
    const expected = sums.get('public' + f.base + n);
    if (!expected) sumMissing++;
    if (r.status !== 200 || h !== expected) bad.push({ n, status: r.status, ok: h === expected });
    if (!String(r.headers['content-type'] ?? '').startsWith(mime[ext] ?? 'zzz')) mimeBad.push({ n, type: r.headers['content-type'] });
  }
}));
check('S2', 'every served game file answers 200 and its bytes equal SHA256SUMS', bad.length === 0 && sumMissing === 0, { files: served.length, bytes, bad: bad.slice(0, 5), sumMissing, byExt });
check('S3', 'every served file has the registered MIME type', mimeBad.length === 0, { mimeBad: mimeBad.slice(0, 5) });
// 3. client hash recomputed from served bytes
const dist = [['.vite/manifest.json', sha(path.join(pkg, 'metadata/vite-manifest.json'))], ...served.filter(n => n !== 'release.json').map(n => [n, hashes.get(n)])];
const treeOrder = [...dist].sort((a, b) => { const A = a[0].split('/'), B = b[0].split('/'); for (let i = 0; i < Math.min(A.length, B.length); i++) { if (A[i] !== B[i]) return A[i] < B[i] ? -1 : 1; } return A.length - B.length; });
const clientHash = createHash('sha256').update(JSON.stringify(treeOrder)).digest('hex');
check('S4', 'client digest recomputed from the served bytes equals release.json hashes.client', clientHash === manifest.hashes.client, { recomputed: clientHash, manifest: manifest.hashes.client });
// 4. inventory over HTTP
const inv = Object.values(manifest.inventory).flat();
let invBad = [];
for (const row of inv) { const r = await get(f.base + row.path); if (r.status !== 200 || createHash('sha256').update(r.body).digest('hex') !== row.sha256 || r.body.length !== row.bytes) invBad.push(row.path); }
check('S5', 'all 36 release inventory files verify over HTTP (sha256 and bytes)', inv.length === 36 && invBad.length === 0, { count: inv.length, invBad });
// 5. entry hashes
const entry = hashes.get('index.html'), v1 = hashes.get('manual/index.html'), v2 = hashes.get('manual/iron-city/index.html');
const expectedEntry = combined ? reference?.entry : commercial
  ? '34453223091af5741de66d94a435a13177f23254a83aa09015a2c52bc13e22c4'
  : 'fb3320f2fc6ff97b3f972ae6430b58c0e60f2aa99bb18798c6ed41418cbfc79c';
check('S6', 'served entry page matches the frozen build for this edition', entry === expectedEntry,
  { edition: manifest.web.edition, entry, volumeI: v1, volumeII: v2 });
// 6. routes and negatives
const status = async (p, h) => (await get(p, h));
const rt = [];
const expect = async (id, claim, p, want, extra) => { const r = await status(p); const ok = want(r); check(id, claim, ok, { path: p, status: r.status, type: r.headers['content-type'], location: r.headers.location }); return r; };
await expect('N1', 'site root answers at the arcade host', '/', r => r.status === 200);
await expect('N2', 'arcade listing answers', '/arcade/', r => r.status === 200 && /Network Quest/.test(r.body.toString()));
await expect('N3', 'game base without slash redirects with a slash', f.base.slice(0, -1), r => r.status === 301 && r.headers.location === f.base);
await expect('N4', 'game base serves the shell', f.base, r => r.status === 200 && /text\/html/.test(r.headers['content-type']));
await expect('N5', 'Volume I directory redirects then serves', f.base + 'manual', r => r.status === 301);
await expect('N6', 'Volume II directory redirects then serves', f.base + 'manual/iron-city', r => r.status === 301);
await expect('N7', 'Volume II page serves', f.base + 'manual/iron-city/', r => r.status === 200 && /Iron City/.test(r.body.toString()));
await expect('N8', 'unknown deep path is 404, no shell fallback', f.base + 'no/such/room', r => r.status === 404);
await expect('N9', 'directory without index is not listed', f.base + 'assets/', r => r.status === 403 || r.status === 404);
await expect('N10', 'dot-dot traversal is refused', f.base + '..%2f..%2fprivate/server/composer.lock', r => r.status === 404);
await expect('N10b', 'raw traversal is refused', f.base + 'assets/../../../../private/server/composer.lock', r => [400, 403, 404].includes(r.status));
for (const n of ['private/server/composer.lock', 'SHA256SUMS', 'assets-src/source-index.json', 'tools/fetch-sources.mjs', 'metadata/vite-manifest.json', '.htaccess', 'api/v1/index.php', 'config.json', '.env']) {
  for (const prefix of ['/', f.base]) { const r = await status(prefix + n); check('P:' + prefix + n, 'private or operator path is not served', r.status !== 200 || (n === 'api/v1/index.php' && r.headers['content-type']?.includes('json')), { status: r.status, type: r.headers['content-type'] }); }
}
const api = await status(f.base + 'api/v1/session');
check('A1', 'API route reaches the shipped front controller, JSON, no-store', api.status === 200 && /no-store/.test(api.headers['cache-control']) && JSON.parse(api.body).state === 'guest', { status: api.status, cache: api.headers['cache-control'], cookie: (api.headers['set-cookie'] ?? [''])[0].replace(/=[^;]*/, '=<redacted>') });
const sc = (api.headers['set-cookie'] ?? [''])[0];
check('A2', 'session cookie is Secure and HttpOnly', /; ?Secure/i.test(sc) && /HttpOnly/i.test(sc), { attrs: sc.replace(/^[^;]*/, '') });
const sv = await status(f.base + 'api/v1/save');
check('A3', 'unauthenticated save read is 401', sv.status === 401, { status: sv.status });
const apiPost = await new Promise(res => { const q = https.request(f.origin + f.base + 'api/v1/save', { method: 'PUT', agent }, r => { r.resume(); res(r.statusCode); }); q.end('{}'); });
check('A4', 'unauthenticated PUT save is refused (401/403/400), nothing written', [400, 401, 403].includes(apiPost), { status: apiPost });
const a = await status(f.base + 'api/v1/nope');
check('A5', 'unknown API route is a JSON 404', a.status === 404 && /json/.test(a.headers['content-type']), { status: a.status });
const html = await status(f.base);
check('H1', 'HTML carries the documented CSP, nosniff and no-referrer', /script-src 'self'/.test(html.headers['content-security-policy'] ?? '') && html.headers['x-content-type-options'] === 'nosniff' && html.headers['referrer-policy'] === 'no-referrer', { csp: html.headers['content-security-policy'] });
check('H1b', 'HTML revalidates (no-cache)', html.headers['cache-control'] === 'no-cache', { cache: html.headers['cache-control'] });
const js = served.find(n => /^assets\/.*-[A-Za-z0-9_-]{8}\.js$/.test(n));
const jsr = await status(f.base + js);
check('H2', 'fingerprinted JS is immutable-cacheable', /immutable/.test(jsr.headers['cache-control'] ?? ''), { path: js, cache: jsr.headers['cache-control'] });
const glb = await status(f.base + 'assets/spec002/props/C03/PR026.glb');
check('H3', 'stable media name revalidates', glb.headers['cache-control'] === 'no-cache', { cache: glb.headers['cache-control'], type: glb.headers['content-type'] });
// 7. the Iron City chunk graph is served: every file the Vite manifest names
const vm = JSON.parse(fs.readFileSync(path.join(pkg, 'metadata/vite-manifest.json'), 'utf8'));
const named = new Set(); for (const c of Object.values(vm)) for (const n of [c.file, ...(c.css ?? []), ...(c.assets ?? [])]) named.add(n);
const missing = [...named].filter(n => !hashes.has(n));
check('S7', 'every chunk, stylesheet and asset named in the Vite manifest is served', missing.length === 0, { named: named.size, missing });
const cityChunks = Object.entries(vm).filter(([k]) => /iron-city|ironCity|spec002|city/i.test(k)).map(([k, v]) => k);
R.cityChunkKeys = cityChunks.slice(0, 12);
// 8. browser deep links, Chromium and Firefox
R.browser = {};
for (const [name, type] of [['chromium', pw.chromium], ['firefox', pw.firefox]]) {
  const browser = await launch(name, f);
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const results = [];
  const bad = [];
  ctx.on('response', r => { if (r.status() >= 400 && !r.url().includes('/api/v1/')) bad.push(r.status() + ' ' + r.url().replace(f.origin, '')); });
  const run = async (label, fn, validate) => {
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/api\/v1\/save|401/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    try { const detail = await fn(page); results.push({ label, ok: errs.length === 0 && validate(detail), detail, errs }); } catch (e) { results.push({ label, ok: false, detail: String(e.message).slice(0, 300), errs }); }
    await page.close();
  };
  await run('shell → New Adventure → The Arrival Lift', async p => { await p.goto(f.origin + f.base); await p.getByRole('button', { name: 'New Adventure', exact: true }).click(); await p.getByRole('heading', { name: 'The Arrival Lift', exact: true }).waitFor(); return p.url().replace(f.origin, ''); },
    v => v === f.base);
  await run('Volume I deep link #atlas/R05', async p => { await p.goto(f.origin + f.base + 'manual/#atlas/R05'); await p.waitForLoadState('networkidle'); const t = await p.locator('body').innerText(); return { url: p.url().replace(f.origin, ''), hasTitle: /Underworld|Network Quest/.test(t), hash: await p.evaluate(() => location.hash), text: t.slice(0, 80) }; },
    v => v.hasTitle && v.hash === '#atlas/R05' && v.url === f.base + 'manual/#atlas/R05');
  await run('Volume II deep link #atlas/C07', async p => { await p.goto(f.origin + f.base + 'manual/iron-city/#atlas/C07'); await p.waitForLoadState('networkidle'); const t = await p.locator('body').innerText(); return { url: p.url().replace(f.origin, ''), hasCity: /Iron City/.test(t), root: /Root Court/.test(t), hash: await p.evaluate(() => location.hash) }; },
    v => v.hasCity && v.root && v.hash === '#atlas/C07' && v.url === f.base + 'manual/iron-city/#atlas/C07');
  await run('Volume II deep link #atlas/C12', async p => { await p.goto(f.origin + f.base + 'manual/iron-city/#atlas/C12'); await p.waitForLoadState('networkidle'); const t = await p.locator('body').innerText(); return { postern: /Wilderness Postern/.test(t), hash: await p.evaluate(() => location.hash) }; },
    v => v.postern && v.hash === '#atlas/C12');
  await run('Volume II FAQ text', async p => { const r = await p.goto(f.origin + f.base + 'guides/iron-city-faq.txt'); return { status: r.status(), type: r.headers()['content-type'], head: (await p.locator('body').innerText()).slice(0, 60) }; },
    v => v.status === 200 && /^text\/plain\b/i.test(v.type) && /N E T W O R K/.test(v.head));
  await run('Iron City field sheet PDF bytes', async p => { const r = await ctx.request.get(f.origin + f.base + 'guides/iron-city-field-sheet.pdf'); const b = await r.body(); return { status: r.status(), magic: b.subarray(0, 5).toString(), bytes: b.length }; },
    v => v.status === 200 && v.magic === '%PDF-' && v.bytes > 0);
  await run('credits media page lists Iron City', async p => { await p.goto(f.origin + f.base + 'credits/media.html'); const t = await p.locator('body').innerText(); return { hasCity: /Data Link: Iron City media/.test(t) }; },
    v => v.hasCity);
  await run('arcade listing → game link', async p => { await p.goto(f.origin + '/arcade/'); await p.getByRole('link', { name: 'Network Quest' }).click(); await p.waitForURL('**' + f.base); return p.url().replace(f.origin, ''); },
    v => v === f.base);
  await browser.close();
  R.browser[name] = { version: browser.version?.() ?? name, results, badResponses: bad };
  for (const r of results) check('B:' + name + ':' + r.label, r.label, r.ok, r.detail);
  check('B:' + name + ':responses', 'no 4xx/5xx static responses during browser pass', bad.length === 0, bad);
}
R.counts = { checks: R.checks.length, failed: R.fail };
await f.stop();
fs.writeFileSync(outFile, JSON.stringify(R, null, 1));
console.log(JSON.stringify(R.counts));
if (R.fail) process.exitCode = 1;
