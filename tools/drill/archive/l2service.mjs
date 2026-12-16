// LOCAL ISOLATED. Level 2 drill against the SERVICE OF AN EXTRACTED RELEASE ARCHIVE (F48): direct start save, the C04 paywall and the
// Level 1 owner price, driven over HTTPS through the archive's own router and Stripe webhook route. Webhooks are signed locally with a
// synthetic secret. No Stripe API client call is made (orders are reserved by the archive's own StripeOrders code) and no Stripe key is real.
// Usage: node tools/drill/archive/l2service.mjs EXTRACTED_ARCHIVE NEW_ROOT_DIR OUT_JSON
import { startFixture, REPO } from './lib.mjs';
import https from 'node:https';
import fs from 'node:fs';
import { randomUUID, createHmac } from 'node:crypto';
const [pkg, root, outFile] = process.argv.slice(2);
const f = await startFixture(pkg, root, true);
const agent = new https.Agent({ ca: fs.readFileSync(f.ca), keepAlive: false });
const R = { archive: pkg, checks: [], fail: 0, facts: { migrations: f.migrations } };
const check = (id, claim, ok, observed) => { R.checks.push({ id, claim, ok: !!ok, observed }); if (!ok) { R.fail++; console.log('FAIL', id, claim, JSON.stringify(observed)?.slice(0, 400)); } };
const SECRET = 'whsec_LocalFixtureForNetworkQuestOnly';
function call(method, p, headers = {}, body, auth = true) {
  return new Promise((resolve, reject) => {
    const h = { Origin: f.origin, ...(auth ? { Cookie: f.cookie, 'X-CSRF-Token': f.csrf } : {}), ...headers };
    const q = https.request(f.origin + f.base + 'api/v1' + p, { method, agent, headers: h }, r => {
      let b = ''; r.on('data', d => b += d); r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body: b, json: (() => { try { return JSON.parse(b); } catch { return null; } })() }));
    });
    q.on('error', reject); q.end(body);
  });
}
const GEN = { 'X-Save-Launch-Generation': '1' };
const read = () => call('GET', '/save', { ...GEN });
const write = (save, etag) => call('PUT', '/save', { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID(), 'X-Save-Mode': 'manual', ...GEN, 'X-Confirm-Adventure-Replacement': 'true', ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }) }, JSON.stringify(save));
const catalog = async () => (await call('GET', '/commerce/catalog')).json;
const offers = c => Object.fromEntries(c.offers.map(o => [o.sku, { offered: o.offered, unitAmount: o.unitAmount }]));
let evt = 0;
function webhook(type, object, { secret = SECRET, created = 1000 + (++evt) } = {}) {
  const payload = JSON.stringify({ id: 'evt_drill' + String(evt).padStart(4, '0') + randomUUID().replaceAll('-', ''), created, object: 'event', type, livemode: false, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  return call('POST', '/commerce/stripe/webhook', { 'Stripe-Signature': 't=' + t + ',v1=' + createHmac('sha256', secret).update(t + '.' + payload).digest('hex'), 'Content-Type': 'application/json' }, payload, false);
}
const PRICES = { 'NQ-EP01': 'price_LocalLevelOne', 'NQ-EP02': 'price_LocalLevelTwo', 'NQ-EP02-UPGRADE': 'price_LocalUpgrade', 'NQ-EP01-UPGRADE': 'price_LocalReverse', 'NQ-BUNDLE-EP01-EP02': 'price_LocalBundle' };
const AMOUNT = { 'NQ-EP01': 499, 'NQ-EP02': 699, 'NQ-EP02-UPGRADE': 579, 'NQ-EP01-UPGRADE': 379, 'NQ-BUNDLE-EP01-EP02': 1078 };
async function order(sku) { const o = await f.ask({ kind: 'order', sku, price: PRICES[sku] }); return o.order; }
const session = (sku, orderId, amount = AMOUNT[sku]) => ({ object: 'checkout.session', id: 'cs_test_' + sku.replaceAll('-', '') + orderId, mode: 'payment', payment_status: 'paid', client_reference_id: orderId,
  metadata: { app: 'network-quest', sku, order: orderId }, currency: 'usd', amount_subtotal: amount, payment_intent: 'pi_' + sku.replaceAll('-', '') + 'Drill', livemode: false });
const refund = (sku, orderId) => ({ object: 'charge', metadata: { app: 'network-quest', sku, order: orderId }, currency: 'usd', payment_intent: 'pi_' + sku.replaceAll('-', '') + 'Drill', refunded: true, amount: AMOUNT[sku], amount_refunded: AMOUNT[sku], livemode: false });
const ex = n => JSON.parse(fs.readFileSync(REPO + '/specs/002-data-link-iron-city/contracts/examples/' + n, 'utf8'));
try {
  const manifest = JSON.parse(fs.readFileSync(pkg + '/public' + f.base + 'release.json', 'utf8'));
  R.facts.release = manifest.releaseVersion; R.facts.campaignCurrent = manifest.database.campaignCurrent;
  check('L0', 'the fixture ran the archive\'s own private service with game ledger 5 (migrations 1-5) and launch generation 1', f.migrations === 5 && manifest.database.campaignCurrent === 5, { migrations: f.migrations });

  // D1 a new account sees three public offers and no owner price
  let c = await catalog();
  check('D1', 'new account: Level 1 4.99, Level 2 6.99 and the bundle 10.78 offered, owner price not offered, nothing owned', JSON.stringify(offers(c)) === JSON.stringify({ 'NQ-EP01': { offered: true, unitAmount: 499 }, 'NQ-EP02': { offered: true, unitAmount: 699 },
    'NQ-EP02-UPGRADE': { offered: false, unitAmount: 579 }, 'NQ-EP01-UPGRADE': { offered: false, unitAmount: 379 }, 'NQ-BUNDLE-EP01-EP02': { offered: true, unitAmount: 1078 } }) && !c.entitlements.episode1 && !c.entitlements.episode2 && c.supportContact === 'ptcapo@gmail.com', { offers: offers(c), entitlements: c.entitlements });

  // D2 Level 2 direct start is saveable for a free account
  const direct = ex('save-v2-minimum.json'); direct.episodeId = 'spec002'; direct.entry = 'direct';
  direct.episodes.spec002.activeRun.journal.mapRoomIds = ['spec002:C01'];
  let w = await write(direct);
  check('D2a', 'direct start (schema 2, entry direct, standing at C01) is accepted for an account that owns nothing', w.status === 201, { status: w.status, body: w.body.slice(0, 200) });
  let r = await read();
  check('D2b', 'it reads back as schema 2, episode spec002, entry direct, with an entity tag', r.status === 200 && r.json?.snapshot?.entry === 'direct' && r.json.snapshot.episodeId === 'spec002' && !!r.headers.etag, { status: r.status, etag: r.headers.etag });
  const baseline = r.body, etag1 = r.headers.etag;

  // D3 the C04 paywall: a Level 2 image deep in the city is refused until Level 2 is owned
  const deep = ex('save-v2-maximum.json'); const run = deep.episodes.spec002.activeRun;
  run.choices['IC-B2'] = null; run.roomId = 'spec002:C11'; run.safePositionId = 'spec002:C11.entry'; run.safeState = 'safe-preparation'; run.configurationRevision = 1;
  run.completedObjectiveIds = run.completedObjectiveIds.slice(0, 6);
  for (const e of run.journal.evidence) if (e.stepId === 'gateway-return') e.fields.repair = 'spare-jack';
  deep.outcomeHistory = deep.outcomeHistory.filter(e => e.runId !== run.runId);
  w = await write(deep, etag1);
  check('D3a', 'C04 paywall: the C11 image is refused 403 episode-access-required without Level 2', w.status === 403 && w.json?.code === 'episode-access-required', { status: w.status, code: w.json?.code });
  r = await read();
  check('D3b', 'the refused write changed nothing: the stored save and revision are byte for byte as before', r.body === baseline && r.headers.etag === etag1, { sameBody: r.body === baseline, etag: r.headers.etag });

  // D4 signed webhooks: bad signature, wrong secret, tampered amount
  const o1 = await order('NQ-EP01');
  let h = await webhook('checkout.session.completed', session('NQ-EP01', o1), { secret: 'whsec_WrongSecretForNetworkQuestOnly' });
  check('D4a', 'a webhook signed with another secret is rejected 400 and grants nothing', h.status === 400 && !(await catalog()).entitlements.episode1, { status: h.status });
  h = await webhook('checkout.session.completed', session('NQ-EP01', o1, 1));
  check('D4b', 'a signed event whose amount does not match the SKU is rejected 400', h.status === 400 && !(await catalog()).entitlements.episode1, { status: h.status });

  // D5 Level 1 purchase: owner price appears, still no Level 2, C04 still closed
  const ev1 = session('NQ-EP01', o1);
  h = await webhook('checkout.session.completed', ev1);
  c = await catalog();
  check('D5a', 'signed Level 1 payment: 204, Level 1 owned, Level 2 not owned', h.status === 204 && c.entitlements.episode1 && !c.entitlements.episode2, { status: h.status, entitlements: c.entitlements });
  check('D5b', 'Level 1 owner is offered Level 2 at the owner price 5.79 only (no 6.99, no bundle, no second Level 1)', JSON.stringify(Object.fromEntries(Object.entries(offers(c)).map(([k, v]) => [k, v.offered]))) === JSON.stringify({ 'NQ-EP01': false, 'NQ-EP02': false, 'NQ-EP02-UPGRADE': true, 'NQ-EP01-UPGRADE': false, 'NQ-BUNDLE-EP01-EP02': false }) && offers(c)['NQ-EP02-UPGRADE'].unitAmount === 579, offers(c));
  w = await write(deep, etag1);
  check('D5c', 'Level 1 alone does not open C04: the C11 image is still refused 403', w.status === 403 && w.json?.code === 'episode-access-required', { status: w.status });
  const p1 = await call('POST', '/commerce/episode-2/checkout');
  check('D5d', 'the full-price Level 2 checkout is refused for a Level 1 owner (price is the server\'s choice)', p1.status === 503, { status: p1.status });

  // D6 owner price purchase
  const o2 = await order('NQ-EP02-UPGRADE');
  const ev2 = session('NQ-EP02-UPGRADE', o2);
  h = await webhook('checkout.session.completed', ev2);
  c = await catalog();
  check('D6a', 'signed owner-price payment (5.79): 204, both levels owned, nothing further offered', h.status === 204 && c.entitlements.episode1 && c.entitlements.episode2 && c.offers.every(o => !o.offered), { status: h.status, entitlements: c.entitlements });
  const again = await webhook('checkout.session.completed', ev2, { created: 1000 + 5 });
  check('D6b', 'a replayed paid event is accepted and grants nothing twice', again.status === 204, { status: again.status });
  w = await write(deep, etag1);
  check('D6c', 'with Level 2 owned the C11 image is saved (the paywall is open) and Level 1 is not demanded while anchored in the city', w.status === 200 || w.status === 201, { status: w.status, body: w.body.slice(0, 200) });
  r = await read(); const deepEtag = r.headers.etag;
  check('D6d', 'it reads back at C11', r.json?.snapshot?.episodes?.spec002?.activeRun?.roomId === 'spec002:C11', { room: r.json?.snapshot?.episodes?.spec002?.activeRun?.roomId });

  // D7 refund of the owner-price order revokes Level 2 only and keeps the stored save
  h = await webhook('charge.refunded', refund('NQ-EP02-UPGRADE', o2));
  c = await catalog();
  check('D7a', 'signed full refund of the owner-price order: 204, Level 2 revoked, Level 1 kept', h.status === 204 && c.entitlements.episode1 && !c.entitlements.episode2, { status: h.status, entitlements: c.entitlements });
  r = await read();
  check('D7b', 'the stored C11 save is kept (read still works, same entity tag)', r.status === 200 && r.headers.etag === deepEtag, { status: r.status });
  w = await write(deep, deepEtag);
  check('D7c', 'a further write of the paid city state is refused again 403, and the owner price is offered again', w.status === 403 && offers(await catalog())['NQ-EP02-UPGRADE'].offered === true, { status: w.status });
} catch (e) { check('ERR', 'drill ran to completion', false, String(e?.stack ?? e).slice(0, 600)); }
finally { await f.stop(); }
R.counts = { checks: R.checks.length, failed: R.fail };
fs.writeFileSync(outFile, JSON.stringify(R, null, 1));
console.log(JSON.stringify(R.counts));
process.exit(R.fail ? 1 : 0);
