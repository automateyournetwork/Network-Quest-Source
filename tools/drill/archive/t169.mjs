// T169 LOCAL ISOLATED staged player journeys against an extracted archive. Real service, throwaway SQLite, loopback TLS, disposable CA.
import { commercialArchive, startFixture, launch, pw, REPO, sha } from './lib.mjs';
import { eligibleSave, ineligibleSave } from './eligible.mjs';
import https from 'node:https';
import fs from 'node:fs';
import { randomUUID, createHash, createHmac } from 'node:crypto';
const [pkg, rootBase, outFile] = process.argv.slice(2);
const { revealControl, closeFrame } = await import(REPO + '/tests/e2e/support/adventure-controls.ts');
const commercial = commercialArchive(pkg);
function candidate() {
  const game = pkg + '/public/arcade/play/network-quest/';
  const manifest = JSON.parse(fs.readFileSync(game + 'release.json', 'utf8'));
  return { commit: manifest.codeRevision, edition: manifest.web.edition,
    sums: sha(pkg + '/SHA256SUMS'), entry: sha(game + 'index.html'), manifest: sha(game + 'release.json') };
}
const R = { candidate: candidate(), journeys: [], fail: 0 };
let seq = 0;
function api(f, agent) {
  return (method, p, headers = {}, body) => new Promise(res => {
    const q = https.request(f.origin + f.base + 'api/v1' + p, { method, agent, headers: { Origin: f.origin, Cookie: f.cookie, 'X-CSRF-Token': f.csrf, ...headers } },
      r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: b })); });
    q.end(body);
  });
}
async function seed(f, save) {
  const call = api(f, new https.Agent({ ca: fs.readFileSync(f.ca) }));
  // Both returning-player fixtures contain paid Underworld progress. Settle a
  // synthetic order through the isolated webhook before writing their slots.
  if (commercial) {
    const sku = 'NQ-EP01';
    const { order } = await f.ask({ kind: 'order', sku, price: 'price_LocalLevelOne' });
    const object = {
      object: 'checkout.session', id: 'cs_test_NQEP01' + order, mode: 'payment', payment_status: 'paid',
      client_reference_id: order, metadata: { app: 'network-quest', sku, order },
      currency: 'usd', amount_subtotal: 499, payment_intent: 'pi_NQEP01Drill', livemode: false,
    };
    const t = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ id: 'evt_' + randomUUID().replaceAll('-', ''), created: t,
      object: 'event', type: 'checkout.session.completed', livemode: false, data: { object } });
    const signature = createHmac('sha256', 'whsec_LocalFixtureForNetworkQuestOnly').update(t + '.' + body).digest('hex');
    const result = await call('POST', '/commerce/stripe/webhook',
      { 'Stripe-Signature': 't=' + t + ',v1=' + signature, 'Content-Type': 'application/json' }, body);
    if (result.status !== 204) throw new Error('Returning-player test grant failed: ' + result.status);
  }
  const generation = commercial ? { 'X-Save-Launch-Generation': '1' } : {};
  const r = await call('PUT', '/save', { ...generation, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID(), 'X-Save-Mode': 'manual', 'If-None-Match': '*' }, JSON.stringify(save));
  if (r.status !== 201) throw new Error('seed failed ' + r.status + r.body.slice(0, 200));
  return call;
}
async function journey(name, browserName, fn, { signedIn = false, save = null } = {}) {
  const f = await startFixture(pkg, rootBase + '/' + (++seq) + '-' + browserName, commercial);
  const rec = { journey: name, browser: browserName, steps: [], ok: false };
  const step = (what, ok, observed) => { rec.steps.push({ what, ok: !!ok, observed }); if (!ok) rec.ok = false; };
  rec.ok = true;
  let browser;
  try {
    const call = save ? await seed(f, save) : null;
    const before = save ? await f.ask({ kind: 'save' }) : null;
    browser = await launch(browserName, f);
    rec.browserVersion = browser.version();
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    if (signedIn) { const [k, v] = f.cookie.split('='); await ctx.addCookies([{ name: k, value: v, url: f.origin, secure: true, httpOnly: true }]); }
    const requests = [], errors = [], bad = [];
    ctx.on('request', r => { if (r.url().includes('/api/v1/')) requests.push(r.method() + ' ' + r.url().replace(f.origin + f.base, '')); });
    ctx.on('response', r => { if (r.status() >= 400 && !r.url().includes('/api/v1/')) bad.push(r.status() + ' ' + r.url().replace(f.origin, '')); });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await fn({ f, ctx, page, step, requests, errors, call });
    const writes = requests.filter(x => !x.startsWith('GET '));
    rec.api = { requests: [...new Set(requests)], writes };
    if (save) { const after = await f.ask({ kind: 'save' }); rec.saveAudit = { before: before.saves, after: after.saves, identical: JSON.stringify(before) === JSON.stringify(after) }; step('stored save row unchanged by the whole journey (revision, schema, adventure, payload hash)', rec.saveAudit.identical, rec.saveAudit); }
    step('no uncaught page errors or console errors', errors.length === 0, errors.slice(0, 3));
    step('no 4xx/5xx static responses', bad.length === 0, bad.slice(0, 3));
  } catch (e) { step('journey ran to completion', false, String(e.message).slice(0, 400)); }
  finally { try { await browser?.close(); } catch {} await f.stop(); }
  if (!rec.ok) R.fail++;
  R.journeys.push(rec);
  console.log((rec.ok ? 'PASS ' : 'FAIL ') + name + ' [' + browserName + ']');
  for (const s of rec.steps) if (!s.ok) console.log('   x', s.what, JSON.stringify(s.observed));
}
const title = page => page.getByRole('button', { name: 'New Adventure', exact: true });
const city = page => page.locator('.nq-city-visit');
async function walkFromPlay(page) {
  // A signed-in save can briefly render the visitor controls while the
  // ownership read is in flight. Require the actual adventure toolbar.
  const walk = page.locator('.nq-game-toolbar').getByRole('button', { name: 'Walk', exact: true });
  await walk.waitFor();
  await closeFrame(page);
  await walk.click();
}
for (const b of ['chromium', 'firefox']) {
  // J1 fresh guest
  await journey('J1 fresh guest: title to the first room, nothing stored', b, async ({ f, ctx, page, step, requests }) => {
    await page.goto(f.origin + '/arcade/'); await page.getByRole('link', { name: 'Network Quest' }).click(); await page.waitForURL('**' + f.base);
    step('arcade listing link opens the game at the registered base', page.url() === f.origin + f.base, page.url().replace(f.origin, ''));
    await title(page).waitFor();
    step('guest title offers New Adventure and Continue is not account-backed', await title(page).isVisible(), (await page.locator('button:visible').allInnerTexts()).slice(0, 6));
    await page.waitForFunction(() => /Sign in to save|guest/i.test(document.body.innerText));
    step('guest sees sign-in guidance (no account)', /Sign in to save|guest/i.test(await page.locator('body').innerText()), null);
    await title(page).click();
    await page.getByRole('heading', { name: 'The Arrival Lift', exact: true }).waitFor();
    step('New Adventure lands in R01 The Arrival Lift', true, page.url().replace(f.origin, ''));
    const session = await ctx.request.get(f.origin + f.base + 'api/v1/session'); const sj = await session.json();
    step('service sees a guest session', sj.state === 'guest', sj.state);
    const saves = await f.ask({ kind: 'save' });
    step('no save row exists for the guest', saves.saves.length === 0, saves);
    step('the only API traffic was reads (no PUT/POST/DELETE)', requests.every(x => x.startsWith('GET ')), [...new Set(requests)]);
  });
  // J2 returning eligible save
  await journey('J2 returning player with an eligible Underworld save: Continue to the Threshold, Customs opens', b, async ({ f, ctx, page, step, requests }) => {
    await page.goto(f.origin + '/arcade/'); await page.getByRole('link', { name: 'Network Quest' }).click(); await page.waitForURL('**' + f.base);
    await title(page).waitFor();
    const sess = await (await ctx.request.get(f.origin + f.base + 'api/v1/session')).json();
    step('service sees the signed-in account', sess.state === 'authenticated', sess.state);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('heading', { name: 'The Iron Threshold' }).first().waitFor();
    step('Continue restores the save at R12 The Iron Threshold', true, null);
    await walkFromPlay(page);
    const gate = await revealControl(page, 'Walk to Threshold Customs');
    step('the Customs gate is offered and not aria-disabled for the E01 save', (await gate.getAttribute('aria-disabled')) === 'false', await gate.getAttribute('aria-disabled'));
    await gate.click();
    await city(page).locator('h1').filter({ hasText: 'Threshold Customs' }).waitFor({ timeout: 15000 });
    step('walk arrives at C01 Threshold Customs (Iron City realm loaded)', await city(page).isVisible(), await city(page).locator('h1').innerText());
    const back = page.getByRole('button', { name: /Threshold|Iron Threshold|Underworld/ });
    const buttons = await page.locator('button:visible').allInnerTexts();
    step('city exits are listed (return anchor control present)', buttons.some(t => /Walk to/.test(t)), buttons.filter(t => /Walk to|Exits|Threshold|Return/.test(t)));
    const status = async () => (await page.locator('body').innerText()).match(/Unsaved changes|Saved|Saving|Save failed[^\n]*/)?.[0] ?? 'none';
    step('save status shown at Customs (observation)', true, await status());
    const returnControl = page.getByRole('button', { name: 'Walk back to the Iron Threshold', exact: true });
    await returnControl.click();
    await page.getByRole('heading', { name: 'The Iron Threshold' }).first().waitFor({ timeout: 15000 });
    step('return anchor "Walk back to the Iron Threshold" leads back to R12 The Iron Threshold', !(await city(page).isVisible()), null);
    step('save status shown after returning (observation)', true, await status());
    await walkFromPlay(page);
    const again = await revealControl(page, 'Walk to Threshold Customs');
    await again.click();
    await city(page).locator('h1').filter({ hasText: 'Threshold Customs' }).waitFor({ timeout: 15000 });
    step('second crossing: Customs opens again from the same visit', true, null);
    step('no write request reached the service (archive service, game ledger 5)', requests.every(x => x.startsWith('GET ')), [...new Set(requests)]);
  }, { signedIn: true, save: eligibleSave('staged returning player') });
  // J2b control: an E03-only save must not open the gate
  await journey('J2b control: account save with only an E03 outcome does not unlock the city', b, async ({ f, page, step }) => {
    await page.goto(f.origin + f.base); await title(page).waitFor();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('heading', { name: 'The Iron Threshold' }).first().waitFor();
    await walkFromPlay(page);
    const gate = await revealControl(page, 'Walk to Threshold Customs');
    step('Customs gate is aria-disabled', (await gate.getAttribute('aria-disabled')) === 'true', await gate.getAttribute('aria-disabled'));
    await gate.press('Enter'); await page.waitForTimeout(800);
    step('no city view appeared', !(await city(page).isVisible()), null);
  }, { signedIn: true, save: ineligibleSave() });
  // J3 guide-only visitor
  await journey('J3 guide-only visitor: deep links to both volumes, FAQs and field sheets, no account traffic', b, async ({ f, ctx, page, step, requests }) => {
    await page.goto(f.origin + f.base + 'manual/iron-city/#atlas/C03'); await page.waitForLoadState('networkidle');
    const t = await page.locator('body').innerText();
    step('Volume II deep link #atlas/C03 opens at the Brass Address Exchange plate', /Brass Address Exchange/.test(t) && (await page.evaluate(() => location.hash)) === '#atlas/C03', await page.evaluate(() => location.hash));
    const faq = await ctx.request.get(f.origin + f.base + 'guides/iron-city-faq.txt'); const ft = await faq.text();
    step('Iron City FAQ is served as text and has the C03 heading the guide tells readers to find', faq.status() === 200 && ft.includes('[IC03] C03'), { status: faq.status(), bytes: ft.length });
    const faq1 = await (await ctx.request.get(f.origin + f.base + 'guides/network-quest-faq.txt')).text();
    step('the Underworld FAQ has its own [W05] R05 heading and no Iron City heading', faq1.includes('[W05] R05') && !faq1.includes('[IC05]') && !ft.includes('[W05] R05'), { underworldBytes: faq1.length });
    for (const [n, magic] of [['guides/titans-field-sheet.pdf', '%PDF-'], ['guides/iron-city-field-sheet.pdf', '%PDF-']]) {
      const r = await ctx.request.get(f.origin + f.base + n); const bb = await r.body();
      step('field sheet ' + n + ' is a PDF', r.status() === 200 && bb.subarray(0, 5).toString() === magic, { bytes: bb.length });
    }
    await page.goto(f.origin + f.base + 'manual/#atlas/R05'); await page.waitForLoadState('networkidle');
    step('Volume I deep link #atlas/R05 opens', (await page.evaluate(() => location.hash)) === '#atlas/R05', null);
    step('the guide pages and files alone made zero API requests and set no cookie', requests.length === 0 && (await ctx.cookies()).length === 0, { requests, cookies: (await ctx.cookies()).length });
    // from the game's own title, the guide links open in a new tab at the right book
    await page.goto(f.origin + f.base); await title(page).waitFor();
    const [popup] = await Promise.all([ctx.waitForEvent('page'), page.getByRole('link', { name: 'Iron City field guide' }).click()]);
    await popup.waitForLoadState('networkidle');
    step('title "Iron City field guide" link opens Volume II in a new tab', popup.url() === f.origin + f.base + 'manual/iron-city/', popup.url().replace(f.origin, ''));
    await popup.close();
    const cookies = await ctx.cookies();
    step('after opening the title the only API traffic is the shell\'s GET session; no save or account request', requests.every(x => x === 'GET api/v1/session'), [...new Set(requests)]);
    step('the only cookie is the shell\'s guest session', cookies.every(c => /nq_session/.test(c.name)), cookies.map(c => c.name));
  });
}

// Level 2 paths added at the integrated candidate (loop 206). The archive service is the full campaign service (game ledger 5).
// The browser journeys below write nothing. Direct-start saves, the C04 paywall and the owner price run against the archive's service in l2service.mjs.
for (const b of ['chromium', 'firefox']) {
  const direct = async ({ f, page, step, requests }) => {
    await page.goto(f.origin + f.base); await title(page).waitFor();
    const levelTwo = page.getByRole('button', { name: 'Start Level 2 · Iron City', exact: true });
    step('title offers Start Level 2 · Iron City beside New Adventure', await levelTwo.isVisible(), (await page.locator('button:visible').allInnerTexts()).slice(0, 8));
    await levelTwo.click();
    const recap = page.getByRole('button', { name: 'Begin at Threshold Customs', exact: true });
    await recap.waitFor();
    const text = await page.locator('body').innerText();
    step('the recap panel names that Level 1 is not required and the start clears unsaved notes', /Where the story stands/.test(text) && /clears the current adventure/.test(text), null);
    await recap.click();
    await city(page).locator('h1').filter({ hasText: 'Threshold Customs' }).waitFor({ timeout: 20000 });
    step('direct start opens C01 Threshold Customs without crossing the Underworld', await city(page).isVisible(), await city(page).locator('h1').innerText());
    const buttons = await page.locator('button:visible').allInnerTexts();
    step('city exits are offered from C01 (observation)', buttons.some(t => /Walk to/.test(t)), buttons.filter(t => /Walk to|Exits|Save|Sign/.test(t)));
    step('no write request reached the service', requests.every(x => x.startsWith('GET ')), [...new Set(requests)]);
  };
  await journey('J4 guest direct start: Start Level 2 opens Threshold Customs, nothing stored', b, direct);
  await journey('J5 signed-in account with no save: Start Level 2 opens Threshold Customs, the archive service is never written', b, direct, { signedIn: true });
}
if (JSON.stringify(candidate()) !== JSON.stringify(R.candidate)) throw Error('The extracted release changed during the journeys.');
R.counts = { journeys: R.journeys.length, failed: R.fail };
fs.writeFileSync(outFile, JSON.stringify(R, null, 1));
console.log(JSON.stringify(R.counts));
if (R.fail) process.exitCode = 1;
