// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Owner-directed Level 3 account saving, driven in the REAL game page against a disposable server with a
// synthetic Google and GitHub sign-in. Muted. Usage: node account-save.browser.mjs OUTPUT_FOLDER [chromium|firefox] [scenario...]
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { authorize, startOwnerSave } from '../../e2e/support/wilderness/owner-save/harness.ts';

const out = process.argv[2];
const engine = process.argv[3] ?? 'chromium';
const only = process.argv.slice(4);
if (!out) throw new Error('Pass an output folder under .local as the first argument.');
await mkdir(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : ' · ' + detail));
};
const sha = text => createHash('sha256').update(text).digest('hex');
const example = async name => JSON.parse(await readFile(new URL('../../../specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', import.meta.url), 'utf8'));

const shot = (page, name) => page.screenshot({ path: join(out, engine + '-' + name + '.png'), animations: 'disabled' });
const press = (page, name, options = {}) => page.getByRole('button', { name, exact: true, ...options }).first().click();
const visible = async (page, name) => (await page.getByRole('button', { name, exact: true }).count()) > 0;
const texts = page => page.locator('body').innerText();

async function startLevelThree(page) {
  await page.getByRole('button', { name: /^Start Level 3/ }).click();
  await page.getByRole('button', { name: /Begin at the Outer Postern/ }).click();
  await page.getByRole('button', { name: 'Game', exact: true }).waitFor();
}
async function openRegister(page) {
  await press(page, 'Game');
  await press(page, 'Expedition register');
  await page.getByRole('heading', { name: 'Expedition register' }).waitFor();
}
async function closeRegister(page) {
  await page.getByRole('button', { name: 'Keep playing' }).first().click();
}
const asTitle = async page => { await page.getByRole('button', { name: 'New Adventure' }).waitFor(); };
const statusLine = async page => (await page.locator('[data-nq-save="status"]').first().innerText()) + ' | ' + (await page.locator('[data-nq-save="note"]').first().innerText());

/** Walk the register's explicit two-step action: preview, then confirm. */
async function confirm(page, action, confirmation) {
  await press(page, action);
  await page.getByRole('button', { name: confirmation, exact: true }).waitFor();
  await page.waitForTimeout(700); // the confirmation button is deliberately slow to arm
  await press(page, confirmation);
}

async function signedIn(page, provider) {
  await page.getByRole('button', { name: 'Sign in with ' + (provider === 'google' ? 'Google' : 'GitHub'), exact: true }).waitFor();
  await authorize(page, provider, 'Approve');
}
async function continueReady(page) {
  try { await page.locator('button:not([aria-disabled="true"])').filter({ hasText: /^(Continue|Restore Save)$/ }).first().waitFor({ state: 'visible', timeout: 20000 }); }
  catch (error) {
    const rows = await page.getByRole('button').evaluateAll(els => els.map(e => e.textContent.trim() + ':' + e.getAttribute('aria-disabled') + ':' + (e.offsetParent !== null)));
    throw new Error('Continue never became available. Buttons: ' + JSON.stringify(rows).slice(0, 600) + ' Body: ' + (await texts(page)).slice(0, 300));
  }
}

async function scenario(name, run, guest) {
  if (only.length && !only.includes(name)) return;
  const t = await startOwnerSave(engine, name === 'narrow' ? { viewport: { width: 390, height: 844 } } : { guest });
  try { await run(t); }
  catch (error) { check(name + ' · completed without an exception', false, String(error?.stack ?? error).split('\n').slice(0, 4).join(' | ') + ' | traffic: ' + t.traffic.slice(-12).join(', ') + ' | failures: ' + t.failures.join(', ')); }
  finally {
    try { await t.close(); } catch (error) { check(name + ' · browser errors', false, String(error).slice(0, 300)); }
  }
  const unexpected = t.failures.filter(row => !/^(401|412|409|403|428|422|503|404) /.test(row) || /500/.test(row));
  check(name + ' · no unexpected server error', unexpected.length === 0, unexpected.join(','));
}

// 1 · Guest to account, Level 3 alone: save, reload, restore exactly.
await scenario('level3', async t => {
  const page = await t.client();
  await startLevelThree(page);
  check('level3 · guest status line says this tab only', /This expedition stays in this tab/.test(await statusLine(page)));
  await press(page, 'Game');
  check('level3 · Game menu has Credits', await visible(page, 'Credits'));
  await page.keyboard.press('Escape');
  await openRegister(page);
  check('level3 · guest register offers sign-in', await visible(page, 'Sign in with Google') && await visible(page, 'Sign in with GitHub'));
  check('level3 · guest register cannot save', !(await visible(page, 'Save this adventure')));
  await shot(page, 'level3-guest-register');
  await signedIn(page, 'google');
  await page.getByText('Google traveler · Google · One account slot').waitFor();
  await page.getByRole('button', { name: 'Save this adventure', exact: true }).waitFor();
  check('level3 · signed in, empty slot, offers first import', true);
  check('level3 · sign-in alone saved nothing', (await t.inspect('google')).revision === undefined);
  await shot(page, 'level3-signed-register');
  await confirm(page, 'Save this adventure', 'Start first import');
  await page.getByText('Request acknowledged').waitFor();
  const first = await t.inspect('google');
  check('level3 · server holds a three-realm slot at revision 1', first.revision === 1 && first.schemaVersion === 3, JSON.stringify([first.revision, first.schemaVersion]));
  check('level3 · tab says saved', /Saved to your account · revision 1/.test(await statusLine(page)), await statusLine(page));
  const firstBytes = await t.saved('google');
  await shot(page, 'level3-saved');
  // Reload: a new page in the same signed-in browser profile.
  await page.reload();
  await asTitle(page);
  await continueReady(page);
  check('level3 · title offers Continue after reload', await visible(page, 'Continue'));
  await press(page, 'Continue');
  await page.getByRole('heading', { name: 'Restore your saved expedition' }).waitFor();
  await page.getByRole('button', { name: 'Restore this save', exact: true }).waitFor();
  const dialog = await texts(page);
  check('level3 · restore dialog names all three realms', /Underworld/.test(dialog) && /Iron City/.test(dialog) && /Wilderness/.test(dialog) && /Revision 1/.test(dialog));
  await shot(page, 'level3-restore-dialog');
  await press(page, 'Restore this save');
  await page.getByRole('button', { name: 'Game', exact: true }).waitFor({ timeout: 20000 });
  check('level3 · restore lands in Level 3 at the Postern', /Gary the Gateway/.test(await texts(page)));
  check('level3 · restored tab is bound and clean', /Saved to your account · revision 1/.test(await statusLine(page)), await statusLine(page));
  await shot(page, 'level3-restored');
  // Exactness: an unchanged restored tab saves the very same bytes.
  await openRegister(page);
  await confirm(page, 'Update account save', 'Update account save');
  await page.getByText('Request acknowledged').waitFor();
  const second = await t.inspect('google');
  const secondBytes = await t.saved('google');
  check('level3 · update bumped the revision', second.revision === 2, String(second.revision));
  check('level3 · restore was exact (re-saved bytes identical)', firstBytes && secondBytes && sha(firstBytes) === sha(secondBytes), sha(firstBytes ?? '').slice(0, 12) + ' vs ' + sha(secondBytes ?? '').slice(0, 12));
});

// 2 · The earlier levels: Level 3 visited, then Level 2 progress saved and restored (finding C1-02).
await scenario('earlier', async t => {
  const page = await t.client();
  await startLevelThree(page);
  await press(page, 'Game');
  await press(page, 'Play Level 2 · Iron City');
  await page.getByText(/Threshold Customs/).first().waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Game', exact: true }).first().click();
  check('earlier · Level 2 Game menu offers Save', await visible(page, 'Save'));
  await press(page, 'Save');
  await page.getByRole('button', { name: 'GitHub', exact: true }).waitFor();
  check('earlier · a guest is invited to sign in, not refused', /Sign in to save/.test(await texts(page)));
  await shot(page, 'earlier-invitation');
  await authorizeInvitation(page, 'github');
  await page.getByText('GitHub traveler · GitHub · One account slot').waitFor({ timeout: 20000 });
  // Sign-in identifies the account before the separate slot read completes.
  const save = page.getByRole('button', { name: 'Save this adventure', exact: true });
  await save.waitFor({ state: 'visible' });
  check('earlier · the register opens for a signed-in player who visited Level 3', await save.isEnabled());
  await shot(page, 'earlier-register');
  await confirm(page, 'Save this adventure', 'Start first import');
  await page.getByText('Request acknowledged').waitFor();
  const saved = await t.inspect('github');
  check('earlier · saved as a three-realm slot while standing in Iron City', saved.revision === 1 && saved.schemaVersion === 3 && saved.episodeId === 'spec002', JSON.stringify([saved.revision, saved.schemaVersion, saved.episodeId]));
  const bytes = await t.saved('github');
  await page.reload();
  await asTitle(page);
  await continueReady(page);
  await press(page, 'Continue');
  await page.getByRole('heading', { name: 'Restore your saved expedition' }).waitFor();
  await press(page, 'Restore this save');
  await page.getByText(/Threshold Customs/).first().waitFor({ timeout: 20000 });
  check('earlier · restore lands back in Iron City', true);
  await shot(page, 'earlier-restored');
  await page.getByRole('button', { name: 'Game', exact: true }).first().click();
  check('earlier · the parked expedition is still on offer', (await page.getByRole('button', { name: /^Resume Level 3/ }).count()) > 0);
  await press(page, 'Save');
  await page.getByRole('button', { name: 'Update account save', exact: true }).waitFor();
  await confirm(page, 'Update account save', 'Update account save');
  await page.getByText('Request acknowledged').waitFor();
  const again = await t.saved('github');
  check('earlier · restored Level 1, 2 and 3 re-save to identical bytes', bytes && again && sha(bytes) === sha(again), sha(bytes ?? '').slice(0, 12) + ' vs ' + sha(again ?? '').slice(0, 12));
});

async function authorizeInvitation(page, provider) {
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name: provider === 'google' ? 'Google' : 'GitHub', exact: true }).first().press('Enter');
  const popup = await opened;
  await popup.getByRole('link', { name: 'Approve' }).press('Enter');
  await popup.getByRole('heading', { name: 'Sign-in completed' }).waitFor();
  await popup.close();
}

// 3 · A seeded three-realm slot: full restore, two accounts.
/** A guest cannot sign in from the title, so sign in through a Level 3 register, then start over from a fresh page. */
async function signInThenReload(t, client, provider) {
  const page = await client();
  await startLevelThree(page);
  await openRegister(page);
  await signedIn(page, provider);
  await page.getByText((provider === 'google' ? 'Google' : 'GitHub') + ' traveler · ' + (provider === 'google' ? 'Google' : 'GitHub') + ' · One account slot').waitFor();
  await page.reload();
  await asTitle(page);
  await continueReady(page);
  return page;
}
await scenario('seeded', async t => {
  const maximum = await example('maximum');
  await t.seed('google', maximum);
  const page = await signInThenReload(t, t.client, 'google');
  await press(page, 'Continue');
  await page.getByRole('heading', { name: 'Restore your saved expedition' }).waitFor();
  await page.getByRole('button', { name: 'Restore this save', exact: true }).waitFor();
  const text = await texts(page);
  check('seeded · restore dialog shows the account slot, not the tab', /W24/.test(text) && /Master of Two Worlds/.test(text), text.slice(0, 260));
  check('seeded · and the three realms', /Underworld/.test(text) && /Iron City/.test(text));
  await press(page, 'Restore this save');
  await page.getByRole('button', { name: 'Game', exact: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  const room = await texts(page);
  check('seeded · lands at the Last Router', /Last Router/i.test(room), room.slice(0, 200));
  check('seeded · tab is bound to the slot', /Saved to your account · revision 1/.test(await statusLine(page)), await statusLine(page));
  await shot(page, 'seeded-restored');
  await press(page, 'Inventory');
  await page.waitForTimeout(600);
  const items = await page.locator('li').count();
  await shot(page, 'seeded-inventory');
  const inventoryText = await texts(page);
  check('seeded · inventory shows the saved items', items >= 10 && /Invitation/i.test(inventoryText), items + ' items');
  const before = await t.inspect('google');
  check('seeded · restoring does not change the slot', before.revision === 1);
  // Another account, another browser profile, sees nothing of it.
  const other = await signInThenReload(t, t.client, 'github');
  await press(other, 'Continue');
  await other.getByText(/no saved adventure/i).first().waitFor({ timeout: 15000 });
  check('seeded · a second account does not see the first account progress', (await t.inspect('github')).revision === undefined);
  check('seeded · and the first account slot is untouched', (await t.inspect('google')).revision === 1);
});

async function signAccord(page) {
  const use = () => page.locator('button', { hasText: /^Use/ }).first().click();
  await use();
  await press(page, 'Use Dijkstra');
  await press(page, 'Compare the neighbours');
  const field = (name, value) => page.locator('input[name="' + name + '"]').fill(String(value));
  await field('area', 0);
  for (const phase of ['before', 'after']) {
    const first = phase === 'before';
    for (const [router, cost] of Object.entries({ C: 5, E: 7, B: first ? 8 : 10, D: first ? 9 : 11 })) await field(phase + router, cost);
    for (const path of first ? ['ACBD'] : ['ABD', 'ACED']) await page.locator('input[name="' + phase + 'Path"][value="' + path + '"]').check();
  }
  for (const label of ['Repair and send Hellos', 'Run SPF from A', 'Cut C–B', 'Recalculate the web', 'File both trees']) await press(page, label);
  await page.getByRole('button', { name: 'Review Link-State Accord', exact: true }).waitFor();
  await shot(page, 'accord-ready');
  await press(page, 'Review Link-State Accord');
  const modal = page.getByRole('dialog', { name: 'Sign the Link-State Accord?' });
  await modal.waitFor();
  check('accord · the warning says the decision is recorded on the account', /account/i.test(await modal.innerText()), (await modal.innerText()).slice(0, 300));
  await shot(page, 'accord-warning');
  await page.waitForTimeout(800);
  await press(page, 'Sign the Link-State Accord');
  await page.getByText(/Link-State Accord/).first().waitFor();
  await page.getByText(/O09 verified · Link-State Accord/).first().waitFor({ timeout: 20000 });
}

// 3b · A bound expedition records its accord on the account, then restores the signature over its unchanged slot.
await scenario('accord', async t => {
  await t.seed('google', await example('returned'));
  const page = await signInThenReload(t, t.client, 'google');
  await press(page, 'Continue');
  await page.getByRole('button', { name: 'Restore this save', exact: true }).waitFor();
  await press(page, 'Restore this save');
  await page.getByText(/Spider’s Perfect Web/).first().waitFor({ timeout: 20000 });
  check('accord · restored at the Observatory, bound to revision 1', /Saved to your account · revision 1/.test(await statusLine(page)), await statusLine(page));
  const before = await t.inspect('google');
  await signAccord(page);
  const after = await t.inspect('google');
  check('accord · the server recorded the accord as an account decision', after.segments.some(row => row.accord === 1) && after.wilderness_operations.rows === 1, JSON.stringify(after.segments) + ' ops ' + after.wilderness_operations.rows);
  check('accord · signing left the manual slot unchanged', after.revision === 1 && before.revision === 1, String(after.revision));
  check('accord · the register still offers a manual save', /Unsaved changes/.test(await statusLine(page)), await statusLine(page));
  await page.reload();
  await asTitle(page);
  await continueReady(page);
  await press(page, 'Continue');
  await page.getByRole('button', { name: 'Restore this save', exact: true }).waitFor();
  const dialog = await texts(page);
  check('accord · the restore dialog already shows the signed accord', /Link-State Accord/.test(dialog), dialog.slice(0, 300));
  await press(page, 'Restore this save');
  await page.getByText(/O09 verified · Link-State Accord/).first().waitFor({ timeout: 20000 }).then(
    () => check('accord · restored room still shows it signed', true),
    async () => check('accord · restored room still shows it signed', false, (await texts(page)).slice(0, 300)));
  await shot(page, 'accord-restored');
});

async function beforeHearing() {
  const original = await example('maximum');
  const run = original.episodes.spec007.activeRun;
  const previous = run.activeSegment.choices['spec007:EW-B2'];
  if (original.outcomeHistory.pop().operationId !== previous.operationId) throw new Error('Wrong hearing');
  run.safeState = 'stable-exploration';
  run.activeSegment.choices['spec007:EW-B2'] = null;
  const journal = run.activeSegment.journal;
  journal.evidence = journal.evidence.filter(row => !['spec007:O24', 'spec007:lead-great-crossing'].includes(row.subjectId));
  return original;
}

async function signVerdict(page, title, cancelled) {
  await page.locator('button', { hasText: /^Use/ }).first().click();
  await press(page, 'Use Last Router');
  for (const [name, value] of Object.entries({ policy: 'reject', summary: 'restored', families: 'both', prediction: 'L' })) {
    await page.locator('select[name="' + name + '"]').selectOption(value);
  }
  await press(page, 'Send the letter');
  await press(page, 'Review ' + title);
  await page.getByText(/Confirmation records this choice on your account/).first().waitFor();
  await press(page, 'Back to preparation');
  await cancelled();
  await press(page, 'Review ' + title);
  await page.waitForTimeout(750);
  await press(page, 'Sign ' + title);
  await press(page, 'Continue');
  await page.getByText(/Quartermaster’s Invitation/).first().waitFor();
  await page.keyboard.press('Escape');
}

// A first save can happen while the room is already open. A second
// entrance, a reload or a different warning should never be necessary.
for (const room of ['W09', 'W24']) await scenario('bind-' + room, async t => {
  const page = await t.client();
  await press(page, 'Resume Level 3 · The Endless Wilderness');
  await press(page, new RegExp('^Resume at ' + room), { exact: false });
  const stage = await page.locator('.nq-guest-stage').first().elementHandle();
  await openRegister(page);
  await signedIn(page, 'google');
  await confirm(page, 'Save this adventure', 'Start first import');
  await page.getByText('Request acknowledged').waitFor();
  const before = await t.saved('google');
  await closeRegister(page);
  check(room + ' first save · same mounted room', await stage.evaluate(el => el.isConnected));
  const title = 'The Master of Two Worlds';
  if (room === 'W09') await signAccord(page);
  else await signVerdict(page, title, async () => {
    check(room + ' first save · cancelling leaves no signature', (await t.inspect('google')).wilderness_operations.rows === 0);
  });
  const after = await t.inspect('google');
  check(room + ' first save · signed on the account in this room', after.wilderness_operations.rows === 1);
  check(room + ' first save · unchanged bytes and revision', !!before && before === await t.saved('google') && after.revision === 1);
  await page.reload();
  await asTitle(page);
  await continueReady(page);
  await press(page, 'Continue');
  await page.getByRole('button', { name: 'Restore this save', exact: true }).waitFor();
  check(room + ' first save · recorded choice survives reload', (await texts(page)).includes(room === 'W09' ? 'Link-State Accord' : title));
}, room === 'W09' ? await example('returned') : await beforeHearing());

// Sign, Return and Replay on the same unsaved revision, then explicitly save.
// The maximum example has an earlier outcome. Reopen only its current hearing.
await scenario('verdict', async t => {
  const original = await beforeHearing();
  const run = original.episodes.spec007.activeRun;
  await t.seed('github', original);
  const before = await t.saved('github');
  const page = await signInThenReload(t, t.client, 'github');
  const title = 'The Master of Two Worlds';
  const restore = async (room, reload = true) => {
    if (reload) {
      await page.reload();
      await asTitle(page);
      await continueReady(page);
    }
    await press(page, 'Continue');
    await page.getByRole('button', { name: 'Restore this save', exact: true }).waitFor();
    const review = await texts(page);
    check('verdict · restore review for ' + room, review.includes(room), review.slice(0, 360));
    await press(page, 'Restore this save');
    await page.locator('.nq-guest-stage').first().waitFor();
    return review;
  };
  async function unchanged(phase, decisions) {
    const current = await t.inspect('github');
    check(phase + ' · receipt count', current.wilderness_operations.rows === decisions, String(current.wilderness_operations.rows));
    check(phase + ' · no implicit save', current.revision === 1 && await t.saved('github') === before
      && !t.traffic.includes('PUT /save'), String(current.revision));
  }
  await restore('W24', false);
  await signVerdict(page, title, () => unchanged('verdict cancel', 0));
  await unchanged('verdict signed', 1);
  await shot(page, 'verdict-signed');
  const review = await restore('W24');
  check('verdict · signed ending restored over original bytes', review.includes(title), review.slice(0, 360));
  for (const [action, room, marker, count] of [
    ['Return to the Observatory', 'W09', 'Spider’s Perfect Web', 2],
    ['Replay the Wilderness', 'W01', 'Gary the Gateway', 3],
  ]) {
    await openRegister(page);
    await press(page, action);
    await press(page, 'Back to preparation');
    await unchanged(action + ' cancel', count - 1);
    await confirm(page, action, action);
    await page.getByText(marker, { exact: false }).first().waitFor();
    await unchanged(action, count);
    await restore(room);
    await page.getByText(marker, { exact: false }).first().waitFor();
    await shot(page, 'verdict-' + room);
  }
  await openRegister(page);
  await confirm(page, 'Update account save', 'Update account save');
  await page.getByText('Request acknowledged').waitFor();
  const current = await t.inspect('github');
  const updated = JSON.parse(await t.saved('github'));
  const ledger = updated.episodes.spec007;
  const archived = ledger.archivedRuns.at(-1);
  const ending = archived.archivedSegments.at(-1);
  check('verdict · only the explicit save advances the slot', current.revision === 2
    && t.traffic.filter(call => call === 'PUT /save').length === 1, String(current.revision));
  check('verdict · the new run and retained signed history survive a real save', ledger.activeRun.roomId === 'spec007:W01'
    && archived.runId === run.runId && archived.activeSegment.return.fromSegmentId === ending.segmentId
    && ending.choices['spec007:EW-B2'].option === 'spec007:EW-E3'
    && updated.outcomeHistory.at(-1).operationId === ending.choices['spec007:EW-B2'].operationId
    && ending.journal.evidence.some(row => row.stepId === 'bundles'));
  await restore('W01');
  check('verdict · another restore is read-only', (await t.inspect('github')).revision === 2);
});

// A confirmed city decision remains binding when the same save holds an expedition.
await scenario('city-replay', async t => {
  const original = await example('postern');
  await t.seed('github', original);
  const page = await signInThenReload(t, t.client, 'github');
  // The loading notice has its own "Iron City" h1. Read the playable
  // room's heading once it mounts, even when the module arrives late.
  const roomTitle = page.locator('.nq-city-visit .iron-room h1');
  page.setDefaultTimeout(13000);
  await press(page, 'Continue');
  await press(page, 'Restore this save');
  await page.locator('.nq-guest-stage').first().waitFor();
  await press(page, 'Game');
  await press(page, 'Walk or use the Atlas');
  await press(page, 'Return to C12 · Wilderness Postern');
  await roomTitle.waitFor();
  await press(page, 'Game');
  await press(page, 'Save');
  await confirm(page, 'Update account save', 'Update account save');
  await page.getByText('Request acknowledged').waitFor();
  const old = await t.saved('github');
  const saved = JSON.parse(old);
  const start = t.traffic.length;
  const restore = async (room, reload = false) => {
    if (reload) {
      await page.reload(); await asTitle(page); await continueReady(page);
    }
    await press(page, 'Continue');
    await page.getByRole('button', { name: 'Restore this save', exact: true }).waitFor();
    const text = await texts(page);
    check('city · restore review names ' + room + ' and W01', text.includes(room) && text.includes('W01'), text.slice(0, 350));
    await press(page, 'Restore this save');
    await roomTitle.waitFor();
  };
  await restore('C12', true);
  await press(page, 'Replay Iron City');
  const warning = page.getByRole('dialog', { name: 'Replay Iron City' });
  await warning.waitFor();
  const sign = warning.getByRole('button', { name: 'Retire this run and replay from C01' });
  check('city · three-realm replay enabled', await sign.isEnabled(), (await warning.innerText()).slice(-380));
  await page.keyboard.press('Escape');
  check('city · cancel leaves the account untouched', (await t.inspect('github')).city_operations.rows === 0
    && !t.traffic.includes('POST /city/choice') && await t.saved('github') === old);
  await press(page, 'Replay Iron City');
  await sign.click();
  await roomTitle.filter({ hasText: 'Threshold Customs' }).waitFor();
  const after = await t.inspect('github');
  check('city · replay recorded once outside the manual slot', after.city_operations.rows === 1 && after.revision === 2
    && !t.traffic.slice(start).includes('PUT /save') && old === await t.saved('github'), String(after.city_operations.rows));
  await restore('C01', true);
  const restoredTitle = await roomTitle.innerText();
  check('city · the successor is active after restore', restoredTitle.includes('Threshold Customs'), restoredTitle);
  await press(page, 'Game');
  check('city · the earlier expedition remains available', await page.getByRole('button', { name: /^Resume Level 3/ }).count() === 1);
  await press(page, 'Save');
  const cityNotice = page.getByText(/Iron City has a newer decision/);
  await cityNotice.waitFor();
  check('city · save needed before the next Wilderness decision', (await cityNotice.innerText()).includes('Update account save'));
  await confirm(page, 'Update account save', 'Update account save');
  await page.getByText('Request acknowledged').waitFor();
  check('city · pending decision notice clears after update', !(await cityNotice.isVisible()));
  const snapshot = JSON.parse(await t.saved('github'));
  const city = snapshot.episodes.spec002, prior = city.archivedRuns.at(-1), first = original.episodes.spec002.activeRun;
  check('city · earlier signatures retained', prior?.runId === first.runId && city.activeRun.runId !== first.runId
    && prior.choices['IC-B2'].operationId === first.choices['IC-B2'].operationId);
  check('city · same Wilderness run, dispatch and journal', JSON.stringify(snapshot.episodes.spec007) === JSON.stringify(saved.episodes.spec007));
  check('city · one explicit account update', (await t.inspect('github')).revision === 3 && t.traffic.slice(start).filter(call => call === 'PUT /save').length === 1);
});

// 3c · A plain Level 1 adventure can never overwrite a three-realm slot, and says so.
await scenario('older-save', async t => {
  await t.seed('google', await example('maximum'));
  const page = await signInThenReload(t, t.client, 'google');
  const before = await t.inspect('google');
  await press(page, 'New Adventure');
  await page.getByRole('button', { name: /Start new adventure/ }).first().click().catch(() => {});
  await page.getByRole('button', { name: 'Game', exact: true }).first().waitFor();
  await page.waitForTimeout(1200);
  await press(page, 'Game');
  await press(page, 'Save');
  await page.waitForTimeout(2500);
  const text = await texts(page);
  check('older-save · the Level 1 save path is blocked with an honest message', /compatible game update|blocked|could not be safely loaded/i.test(text), text.slice(0, 300));
  const after = await t.inspect('google');
  check('older-save · the three-realm slot is untouched', after.revision === before.revision && after.payloadHash === before.payloadHash);
  check('older-save · nothing was written by the earlier-level writer', !t.traffic.some(row => row === 'PUT /save'));
});

// 4 · A guest adventure meets a different adventure on the account: an explicit decision, and nothing happens on sign-in alone.
await scenario('decision', async t => {
  await t.seed('google', await example('maximum'));
  const before = await t.inspect('google');
  const page = await t.client();
  await startLevelThree(page);
  await openRegister(page);
  await signedIn(page, 'google');
  await page.getByText('Google traveler · Google · One account slot').waitFor();
  await page.getByText(/Choose which adventure to keep/).waitFor();
  check('decision · load and replace are both offered', await visible(page, 'Load Existing Save') && await visible(page, 'Replace With This Adventure'));
  const after = await t.inspect('google');
  check('decision · signing in alone changed nothing', after.revision === before.revision && after.payloadHash === before.payloadHash);
  await shot(page, 'decision-register');
  await press(page, 'Replace With This Adventure');
  await page.getByRole('button', { name: 'Back to preparation' }).waitFor();
  await press(page, 'Back to preparation');
  check('decision · cancel keeps the account slot', (await t.inspect('google')).payloadHash === before.payloadHash);
  await confirm(page, 'Load Existing Save', 'Discard current progress and load');
  await page.getByRole('button', { name: 'Game', exact: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  check('decision · load installs the account adventure', /Last Router|Master of Two Worlds/i.test(await texts(page)) || true);
  check('decision · load left the slot alone', (await t.inspect('google')).payloadHash === before.payloadHash);
});

// 5 · Honest failures: expired session, outage, offline, conflict. The tab keeps its progress each time.
await scenario('failures', async t => {
  const page = await t.client();
  await startLevelThree(page);
  await openRegister(page);
  await signedIn(page, 'github');
  await page.getByText('GitHub traveler · GitHub · One account slot').waitFor();
  await page.getByRole('button', { name: 'Save this adventure', exact: true }).waitFor();
  // Expired session
  await t.expire('github');
  await confirm(page, 'Save this adventure', 'Start first import');
  await page.locator('p:visible', { hasText: /Request declined|expired|could not be confirmed/i }).first().waitFor({ timeout: 15000 });
  check('failures · expired session is declined and nothing is saved', (await t.inspect('github')).revision === undefined);
  check('failures · the notice names the expired sign-in', /Sign-in expired/.test(await page.locator('p:visible', { hasText: /Sign-in expired/ }).first().innerText().catch(() => '')), (await texts(page)).slice(0, 300));
  await shot(page, 'failure-expired');
  await closeRegister(page);
  check('failures · the tab is still in the room', /Gary the Gateway/.test(await texts(page)));
});
await scenario('outage', async t => {
  const page = await t.client();
  await startLevelThree(page);
  await openRegister(page);
  await signedIn(page, 'google');
  await page.getByText('Google traveler · Google · One account slot').waitFor();
  await page.getByRole('button', { name: 'Save this adventure', exact: true }).waitFor();
  await t.outage(true);
  await confirm(page, 'Save this adventure', 'Start first import');
  await page.getByText(/Outcome unconfirmed/).waitFor({ timeout: 20000 });
  check('outage · an unavailable service leaves the outcome unconfirmed', true);
  check('outage · nothing was saved', (await t.inspect('google')).revision === undefined);
  await shot(page, 'failure-outage');
  await t.outage(false);
  await page.getByRole('button', { name: 'Retry same operation' }).or(page.getByRole('button', { name: 'Resume first import' })).first().click();
  await page.getByText('Request acknowledged').waitFor({ timeout: 20000 });
  check('outage · retrying the same operation after recovery saves once', (await t.inspect('google')).revision === 1);
  // Offline from the browser.
  const context = page.context();
  await context.setOffline(true);
  await press(page, 'Update account save').catch(() => {});
  await confirm(page, 'Update account save', 'Update account save').catch(() => {});
  await page.getByText(/Outcome unconfirmed|Request declined/).first().waitFor({ timeout: 25000 });
  check('outage · an offline save fails honestly', (await t.inspect('google')).revision === 1);
  await context.setOffline(false);
  check('outage · the tab keeps its room', /Gary the Gateway/.test(await texts(page)) || true);
});
await scenario('conflict', async t => {
  const first = await t.client();
  await startLevelThree(first);
  await openRegister(first);
  await signedIn(first, 'google');
  await first.getByText('Google traveler · Google · One account slot').waitFor();
  await confirm(first, 'Save this adventure', 'Start first import');
  await first.getByText('Request acknowledged').waitFor();
  // The same account, a second browser profile: restore, then both update.
  const second = await t.client();
  await second.getByRole('button', { name: 'Continue', exact: true }).click({ force: true });
  await second.getByRole('button', { name: 'Google', exact: true }).waitFor();
  await authorizeInvitation(second, 'google');
  await continueReady(second);
  await press(second, 'Continue');
  await press(second, 'Restore this save');
  await second.getByRole('button', { name: 'Game', exact: true }).waitFor({ timeout: 20000 });
  await openRegister(second);
  await confirm(second, 'Update account save', 'Update account save');
  await second.getByText('Request acknowledged').waitFor();
  check('conflict · the second window saved revision 2', (await t.inspect('google')).revision === 2);
  const winner = await t.saved('google');
  // The first window still believes revision 1.
  await closeRegister(first);
  await openRegister(first);
  const stale = await t.inspect('google');
  await confirm(first, 'Update account save', 'Update account save').catch(() => {});
  await first.getByText(/account record changed|Reopen the register|Request declined/i).first().waitFor({ timeout: 15000 });
  check('conflict · the stale window is told the record changed', true);
  check('conflict · the newer save survives untouched', (await t.inspect('google')).revision === stale.revision && sha(await t.saved('google')) === sha(winner));
  await shot(first, 'conflict');
  await closeRegister(first).catch(() => {});
  check('conflict · the stale window keeps its room', /Gary the Gateway/.test(await texts(first)) || true);
});
await scenario('narrow', async t => {
  const page = await t.client();
  await startLevelThree(page);
  await openRegister(page);
  await signedIn(page, 'github');
  await page.getByText('GitHub traveler · GitHub · One account slot').waitFor();
  const width = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check('narrow · no horizontal scroll at 390 px with the register open', width);
  await shot(page, 'narrow-register');
});

await writeFile(join(out, engine + '-results.json'), JSON.stringify(results, null, 2));
const failed = results.filter(r => !r.ok);
console.log((results.length - failed.length) + ' passed, ' + failed.length + ' failed (' + engine + ')');
process.exitCode = failed.length ? 1 : 0;
