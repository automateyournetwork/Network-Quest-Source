// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Page, Route } from '@playwright/test';
import fixture from '../fixtures/migrations/spec001.json' with { type: 'json' };
import { arrival, balcony, historicalBytes } from '../fixtures/migrations/spec001-cases';
import { clickButton, closeFrame, openFrame, revealControl } from './support/adventure-controls';
import { button, dialog, expect, installCookie, test, type Journey } from './support/t056-journey';
import { outcomeControls } from './support/outcome-journey';
import type { CampaignState } from '../../src/state/types';
import authored from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };

const endpoint = '**/api/v1/save';
const priorRevision = fixture.persistence.priorRevision;
const currentRevision = fixture.persistence.eligibleManualSave.storageRevision;
type RecordCase = typeof arrival | typeof balcony;

function responseFor(page: Page, method: 'GET' | 'PUT') {
  return page.waitForResponse(response => response.url().endsWith('/api/v1/save') && response.request().method() === method);
}

async function seed(j: Journey, record: RecordCase) {
  const prior = record.prior, raw = historicalBytes(prior);
  await j.local.seedMigrationSlot({ raw, revision: priorRevision, schemaVersion: prior.saveSchemaVersion,
    contentVersion: prior.contentVersion, adventureId: prior.adventureId, roomId: prior.world.roomId, outcome: prior.world.continueOutcome });
  await j.page.reload();
  await expect(button(j.page, 'Continue')).toHaveAttribute('aria-disabled', 'false');
  expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
  return raw;
}

async function expectGet(page: Page, action: 'Continue' | 'Restore Save' | 'Save', raw: string, revision = priorRevision) {
  const pending = responseFor(page, 'GET');
  await clickButton(page, action);
  const response = await pending;
  expect(response.status()).toBe(200);
  expect(await response.headerValue('etag')).toBe(`"save-${revision}"`);
  const body = await response.body();
  const { summary } = JSON.parse(body.toString());
  expect(summary.revision).toBe(revision);
  // Measure the original bytes in the envelope, including whitespace outside
  // the snapshot's braces. Parsing/re-encoding loses this and future numbers.
  const prefix = Buffer.from('{"summary":' + JSON.stringify(summary) + ',"snapshot":');
  expect(body.equals(Buffer.concat([prefix, Buffer.from(raw), Buffer.from('}')]))).toBe(true);
}

async function expectNotice(page: Page, record: RecordCase) {
  const notice = dialog(page, 'Your adventure has been updated');
  await expect(notice).toBeVisible();
  for (const sentence of record.explanation) await expect(notice).toContainText(sentence);
  await expect(notice).toContainText('Take new measurements');
  await expect(notice).toContainText('until your next safe save');
  await clickButton(page, 'Resume adventure');
}

async function enableAutosave(j: Journey) {
  await clickButton(j.page, 'Settings');
  await clickButton(j.page, 'Enable account autosave');
  await expect(dialog(j.page, 'Settings')).toContainText('Last confirmed account setting: on.');
  await clickButton(j.page, 'Close settings');
  expect((await j.local.inspectAccount()).preference?.autosave_enabled).toBe(1);
}

async function expectReceipt(page: Page, committedAt: string) {
  expect(committedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  const indicator = page.locator('.nq-save-indicator, .nq-frame-window[aria-label="Game menu"] > p[aria-live="polite"]');
  await expect(indicator.and(page.getByText(`Saved at ${committedAt}`, { exact: true }))).toBeVisible();
}

async function holdNext(page: Page, method: 'PUT' | 'GET') {
  let intercepted!: (route: Route) => void;
  const request = new Promise<Route>(resolve => { intercepted = resolve; });
  await page.route(endpoint, route => {
    if (route.request().method() !== method) return route.continue();
    intercepted(route);
  });
  return { request };
}

test.describe('SAVE11 / AC13 hypothetical migration on the actual single-slot service', () => {
  test.describe.configure({ timeout: 60_000 });

  test('Continue retains the old slot through boundary-gate inspection and commits exactly one eligible manual save', async ({ journey: j }) => {
    const raw = await seed(j, balcony);
    await expectGet(j.page, 'Continue', raw);
    await expectNotice(j.page, balcony);
    await j.expectNotes(balcony.expected.notebook.personalNotes);
    await clickButton(j.page, 'Walk');
    await expect(await revealControl(j.page, 'Walk to Threshold Customs')).toHaveAttribute('aria-disabled', 'false');
    await clickButton(j.page, 'Look');
    await clickButton(j.page, 'Iron City boundary gate');
    await openFrame(j.page, 'Evidence');
    await expect(dialog(j.page, 'Evidence and captions')).toContainText('The clerk admits a validated repair or working bypass');
    await expect(j.page.getByRole('heading', { name: 'The Iron Threshold', exact: true, includeHidden: true })).toHaveCount(1);
    expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
    expect(j.writes()).toHaveLength(0);

    const pending = responseFor(j.page, 'PUT');
    await clickButton(j.page, 'Save');
    const response = await pending, receipt = await response.json();
    expect(response.status()).toBe(200);
    expect(receipt).toMatchObject({ replayed: false, committedRevision: currentRevision, currentSummary: {
      roomId: 'spec001:R12', contentVersion: '1.0.0', revision: currentRevision, etag: '"save-8"' } });
    await expectReceipt(j.page, receipt.committedAt);
    const [write] = j.writes();
    expect(j.writes()).toHaveLength(1);
    expect(write?.headers).toMatchObject({ 'if-match': fixture.persistence.priorETag, 'x-save-mode': 'manual', 'idempotency-key': receipt.requestId });
    expect(await j.local.inspectSlot()).toEqual({ raw: write?.body, snapshot: balcony.expected, revision: currentRevision });
    expect((await j.local.inspectAccount()).saves).toBe(1);

    await j.page.reload();
    await expectGet(j.page, 'Continue', write!.body!, currentRevision);
    await j.expectNotes(balcony.expected.notebook.personalNotes);
    await expect(dialog(j.page, 'Your adventure has been updated')).toBeHidden();
    expect(j.writes()).toHaveLength(1);
  });

  test('T043 · the migrated E02 gate admits a keyboard walk into the working Customs bench', async ({ journey: j }) => {
    const raw = await seed(j, balcony);
    await expectGet(j.page, 'Continue', raw);
    await expectNotice(j.page, balcony);
    await clickButton(j.page, 'Walk');
    const gate = await revealControl(j.page, 'Walk to Threshold Customs');
    await expect(gate).toHaveAttribute('aria-disabled', 'false');
    await gate.press('Enter');
    await expect(j.page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeFocused();
    await expect(j.page.getByText(/Underworld handover · copper · E02/)).toContainText('borrowed installation');
    await j.page.keyboard.press('l');
    await clickButton(j.page, 'Look at the NQ strip');
    await expect(j.page.getByRole('status', { name: 'Investigation result' })).toContainText('4E 51');
    await clickButton(j.page, 'Walk to Frame Foundry');
    await expect(j.page.getByRole('heading', { name: 'Frame Foundry', exact: true })).toBeFocused();
    expect(j.writes()).toHaveLength(0);
    expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
  });

  test('T044 · Continue from the explored Arrival Lift and walk back to Customs with the bypass obligation', async ({ journey: j }) => {
    const raw = await seed(j, arrival);
    await expectGet(j.page, 'Continue', raw);
    await expectNotice(j.page, arrival);
    await j.expectNotes(arrival.expected.notebook.personalNotes);
    await clickButton(j.page, 'Walk');
    for (const exit of ["Walk to The Titan's Workshop", 'Walk to The Clockworks', 'Walk toward The Backhoe Rift', 'Walk to the validation balcony']) {
      await clickButton(j.page, exit);
    }
    const gate = await revealControl(j.page, 'Walk to Threshold Customs');
    await expect(gate).toHaveAttribute('aria-disabled', 'false');
    await gate.press('Enter');
    await expect(j.page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeFocused();
    await expect(j.page.getByText(/Underworld handover · copper · E02/)).toContainText('borrowed installation');
    expect(j.writes()).toHaveLength(0);
    expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
  });

  test('T045 · a missing Customs opening leaves the balcony and its return walk playable', async ({ journey: j }) => {
    let interrupted = 0;
    await j.page.route(url => url.pathname === '/arcade/play/network-quest/src/app/iron-city-exchange.ts', async route => {
      await route.abort('failed');
      interrupted++;
    });
    const raw = await seed(j, balcony);
    await expectGet(j.page, 'Continue', raw);
    await expectNotice(j.page, balcony);
    await expect.poll(() => interrupted).toBeGreaterThan(0);
    await expect(await revealControl(j.page, 'Walk to Threshold Customs')).toHaveAttribute('aria-disabled', 'true');
    await closeFrame(j.page);
    await expect(button(j.page, 'Retry loading Threshold Customs')).toBeVisible();
    await clickButton(j.page, 'Return toward preparation');
    await expect(j.page.getByRole('heading', { name: 'The Backhoe Rift', exact: true })).toBeVisible();
    await j.expectNotes(balcony.expected.notebook.personalNotes);
    expect(j.writes()).toHaveLength(0);
    expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
  });

  test('T045 · failed balcony load preserves Customs, then text return and re-entry keep the same bench', async ({ journey: j }) => {
    const raw = await seed(j, balcony);
    await expectGet(j.page, 'Continue', raw);
    await expectNotice(j.page, balcony);
    await clickButton(j.page, 'Walk');
    const gate = await revealControl(j.page, 'Walk to Threshold Customs');
    await expect(gate).toHaveAttribute('aria-disabled', 'false');
    await gate.press('Enter');
    await j.page.getByLabel('Bench connection').selectOption('fiber');
    await clickButton(j.page, 'Use selected connection');
    await clickButton(j.page, 'Walk to Frame Foundry');
    await clickButton(j.page, 'Walk to Threshold Customs');
    let failedLoads = 0;
    await j.page.route('**/models/R12-architecture.glb', route => { failedLoads++; return route.abort('failed'); });
    await button(j.page, 'Walk back to the Iron Threshold').press('Enter');
    await expect(j.page.getByRole('status').filter({ hasText: 'You are still at Customs' })).toBeVisible();
    expect(failedLoads).toBeGreaterThan(0);
    await expect(j.page.getByLabel('Bench connection')).toHaveValue('fiber');
    await button(j.page, 'Return to the Iron Threshold in text mode').press('Enter');
    await expect(j.page.locator('.nq-city-visit')).toBeHidden();
    await closeFrame(j.page);
    await expect(j.page.getByRole('heading', { name: 'The Iron Threshold', exact: true })).toBeVisible();
    await expect(j.page.locator('.nq-shell-status')).toHaveText('Returned to the Iron Threshold.');
    await j.expectNotes(balcony.expected.notebook.personalNotes);
    await clickButton(j.page, 'Return toward preparation');
    await clickButton(j.page, 'Walk to the validation balcony');
    await clickButton(j.page, 'Walk to Threshold Customs');
    await expect(j.page.getByLabel('Bench connection')).toHaveValue('fiber');
    await expect(j.page.getByText(/Underworld handover · copper · E02/)).toContainText('borrowed installation');
    expect(j.writes()).toHaveLength(0);
    expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
  });

  test('Restore cancellation keeps live notes, a retry installs the bench migration, and the next safe room triggers autosave', async ({ journey: j }) => {
    const raw = await seed(j, arrival);
    await j.start();
    await j.notes('These unsaved notes belong to the local adventure.');
    await enableAutosave(j);
    await expectGet(j.page, 'Restore Save', raw);
    await expect(dialog(j.page, 'Load the server adventure?')).toContainText(arrival.explanation[0]!);
    await clickButton(j.page, 'Cancel');
    await j.expectNotes('These unsaved notes belong to the local adventure.');
    expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
    await expectGet(j.page, 'Restore Save', raw);
    await clickButton(j.page, 'Discard current progress and load');
    await expectNotice(j.page, arrival);
    await j.expectNotes(arrival.expected.notebook.personalNotes);
    expect(j.writes()).toHaveLength(0);
    expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
    const pending = responseFor(j.page, 'PUT');
    await clickButton(j.page, 'Walk');
    await clickButton(j.page, "Walk to The Titan's Workshop");
    const response = await pending, receipt = await response.json();
    expect(response.status()).toBe(200);
    expect(receipt).toMatchObject({ replayed: false, committedRevision: currentRevision, currentSummary: { roomId: 'spec001:R02' } });
    await expectReceipt(j.page, receipt.committedAt);
    const [write] = j.writes();
    expect(j.writes()).toHaveLength(1);
    expect(write?.headers).toMatchObject({ 'if-match': fixture.persistence.priorETag, 'x-save-mode': 'automatic' });
    const stored = await j.local.inspectSlot();
    expect(stored).toMatchObject({ revision: currentRevision, raw: write?.body, snapshot: { world: { roomId: 'spec001:R02' },
      notebook: { personalNotes: arrival.expected.notebook.personalNotes, measurements: arrival.expected.notebook.measurements },
      assistance: arrival.expected.assistance, outcomeHistory: arrival.expected.outcomeHistory } });
  });

  test('a successful historical GET held across confirmed logout cannot install its candidate in a later generation', async ({ journey: j }) => {
    const raw = await seed(j, arrival);
    const pending = await holdNext(j.page, 'GET');
    await clickButton(j.page, 'Continue');
    const intercepted = await pending.request;
    const reply = await j.local.forwardNative(intercepted.request());
    expect(reply.status).toBe(200);
    expect(reply.body).toContain('"snapshot":' + raw + '}');
    await clickButton(j.page, 'Settings');
    await clickButton(j.page, 'Log out');
    await clickButton(j.page, 'Confirm logout');
    await expect(dialog(j.page, 'Settings')).toContainText('Logout confirmed');
    await clickButton(j.page, 'Close settings');
    await intercepted.fulfill(reply);
    await j.page.unroute(endpoint);
    await expect(j.page.getByRole('heading', { name: 'Network Quest', exact: true })).toBeVisible();
    await expect(dialog(j.page, 'Your adventure has been updated')).toBeHidden();
    await expect(j.page.getByRole('textbox', { name: 'Personal notes', includeHidden: true })).toHaveValue('');

    await installCookie(j.context, (await j.local.syntheticSession('google')).cookie);
    await j.page.reload();
    await expect(j.page.getByText('Synthetic T056 Google player (google)', { exact: true })).toBeVisible();
    await clickButton(j.page, 'Continue');
    await expect(j.page.getByText('This account has no saved adventure. Choose New Adventure to begin.', { exact: true })).toBeVisible();
    expect(await j.local.inspectSlot('google')).toBeNull();
    expect(await j.local.inspectSlot('github')).toMatchObject({ revision: priorRevision, raw });
    await installCookie(j.context, (await j.local.syntheticSession('github')).cookie);
    await j.page.reload();
    await expectGet(j.page, 'Continue', raw);
    await expectNotice(j.page, arrival);
    await j.expectNotes(arrival.expected.notebook.personalNotes);
    expect(j.writes()).toHaveLength(0);
  });

  test('an incomplete Restore response keeps the live adventure and the next complete read can save the entire Arrival Lift fixture', async ({ journey: j }) => {
    const raw = await seed(j, arrival);
    await j.start();
    await j.notes('Unsaved notes before an interrupted read.');
    const pending = await holdNext(j.page, 'GET');
    await clickButton(j.page, 'Restore Save');
    const intercepted = await pending.request;
    const reply = await j.local.forwardNative(intercepted.request());
    expect(reply.status).toBe(200);
    expect(reply.body).toContain('"snapshot":' + raw + '}');
    // The actual server completed GET. Deliver a body cut inside the snapshot.
    await intercepted.fulfill({ status: 200, contentType: 'application/json', headers: { ETag: fixture.persistence.priorETag },
      body: Buffer.from(reply.body).subarray(0, -32) });
    await expect(j.page.getByText(/The save could not be confirmed/).first()).toBeVisible();
    await expect(dialog(j.page, 'Load the server adventure?')).toBeHidden();
    await expect(dialog(j.page, 'Your adventure has been updated')).toBeHidden();
    await j.expectNotes('Unsaved notes before an interrupted read.');
    expect(await j.local.inspectSlot()).toMatchObject({ revision: priorRevision, raw });
    expect(j.writes()).toHaveLength(0);

    await j.page.unroute(endpoint);
    await expectGet(j.page, 'Restore Save', raw);
    await clickButton(j.page, 'Discard current progress and load');
    await expectNotice(j.page, arrival);
    await j.expectNotes(arrival.expected.notebook.personalNotes);
    const pendingSave = responseFor(j.page, 'PUT');
    await clickButton(j.page, 'Save');
    const response = await pendingSave;
    expect(response.status()).toBe(200);
    await expectReceipt(j.page, (await response.json()).committedAt);
    const committed = { revision: currentRevision, raw: response.request().postData(), snapshot: arrival.expected };
    expect(await j.local.inspectSlot()).toEqual(committed);
    await clickButton(j.page, 'Walk');
    await clickButton(j.page, "Walk to The Titan's Workshop");
    await clickButton(j.page, 'Walk to The Copper Warrens');
    await closeFrame(j.page);
    await clickButton(j.page, 'Open Maintenance record');
    const optional = dialog(j.page, 'Optional activity');
    await expect(optional).toContainText('Lost Maintenance Record');
    await expect(optional).toContainText('Choose the supplied practice card or combine your collected records when ready.');
    await expect(optional.getByRole('button', { name: 'Combine my collected records' })).toBeVisible();
    await expect(optional).not.toContainText('Completion recorded in your journal.');
    expect(await j.local.inspectSlot()).toEqual(committed);
    expect(j.writes()).toHaveLength(1);
  });

  test('two migrated tabs enforce stale If-Match and retry a lost revision-8 receipt against revision 9', async ({ journey: j }) => {
    const raw = await seed(j, balcony), first = j.page;
    await expectGet(first, 'Continue', raw);
    await expectNotice(first, balcony);
    const second = await j.context.newPage();
    await second.goto(j.local.url);
    await expectGet(second, 'Continue', raw);
    await expectNotice(second, balcony);
    await j.notes('The competing tab has different notes.', second);
    const pendingSecond = await holdNext(second, 'PUT');
    await clickButton(second, 'Save');
    const stale = await pendingSecond.request;

    const pendingFirst = await holdNext(first, 'PUT');
    await clickButton(first, 'Save');
    const lost = await pendingFirst.request;
    const committed = await j.local.forwardNative(lost.request());
    const originalReceipt = JSON.parse(committed.body);
    expect(committed.status).toBe(200);
    expect(originalReceipt).toMatchObject({ committedRevision: 8, replayed: false, currentSummary: { revision: 8 } });
    await lost.abort('failed');
    await expect(dialog(first, 'Save outcome unconfirmed')).toBeVisible();
    const winner = await j.local.inspectSlot();
    expect(winner).toEqual({ raw: lost.request().postData(), snapshot: balcony.expected, revision: 8 });
    expect(stale.request().headers()['if-match']).toBe(fixture.persistence.priorETag);
    const conflictResponse = responseFor(second, 'PUT');
    await stale.continue();
    const conflict = await conflictResponse;
    expect(conflict.status()).toBe(fixture.persistence.concurrentWinner.responseStatus);
    expect(await conflict.json()).toMatchObject({ code: 'save-conflict', currentSummary: { revision: 8, etag: '"save-8"' } });
    await expect(dialog(second, 'The server save changed')).toBeVisible();
    expect(await j.local.inspectSlot()).toEqual(winner);
    expect(j.writes()).toHaveLength(2);
    await second.unroute(endpoint);
    await clickButton(second, 'Keep Playing Without Saving');
    await j.expectNotes('The competing tab has different notes.', second);
    await clickButton(second, 'Restore Save');
    await clickButton(second, 'Discard current progress and load');
    await j.expectNotes(balcony.expected.notebook.personalNotes, second);
    await j.notes('Later confirmed revision nine.', second);
    const laterResponse = responseFor(second, 'PUT');
    await clickButton(second, 'Save');
    const later = await laterResponse;
    expect(later.status()).toBe(200);
    await expectReceipt(second, (await later.json()).committedAt);
    const newest = await j.local.inspectSlot();
    expect(newest).toMatchObject({ revision: 9, raw: later.request().postData(), snapshot: { notebook: { personalNotes: 'Later confirmed revision nine.' } } });

    await first.unroute(endpoint);
    const replayResponse = responseFor(first, 'PUT');
    await clickButton(first, 'Retry pending save');
    const replay = await replayResponse, receipt = await replay.json();
    expect(replay.status()).toBe(200);
    expect(replay.request().postDataBuffer()).toEqual(lost.request().postDataBuffer());
    for (const header of ['if-match', 'idempotency-key', 'x-save-mode']) {
      expect(replay.request().headers()[header]).toBe(lost.request().headers()[header]);
    }
    expect(receipt).toMatchObject({ replayed: true, requestId: originalReceipt.requestId, committedAt: originalReceipt.committedAt,
      committedRevision: 8, currentSummary: { revision: 9, etag: '"save-9"' } });
    await expect(dialog(first, 'The server save changed')).toBeVisible();
    expect(await j.local.inspectSlot()).toEqual(newest);
    expect(j.writes()).toHaveLength(4);
    expect((await j.local.inspectAccount()).saves).toBe(1);
  });

  for (const opaque of fixture.unknownNewer) {
    test(`${opaque.description} preserves its UTF-8 bytes and prevents replacement and automatic saving in the same adventure`, async ({ journey: j }) => {
      const raw = await seed(j, arrival);
      await expectGet(j.page, 'Continue', raw);
      await expectNotice(j.page, arrival);
      await enableAutosave(j);
      // Simulate storage written by a hypothetical later version. This client
      // is already playing this same adventure and has explicit autosave consent.
      const newer = { revision: 8, raw: opaque.rawUtf8 };
      await j.local.seedMigrationSlot({ ...newer, schemaVersion: opaque.reason === 'schema-version' ? 2 : 1,
        contentVersion: '2.0.0', adventureId: arrival.expected.adventureId, roomId: arrival.expected.world.roomId, outcome: null });
      await expectGet(j.page, 'Restore Save', opaque.rawUtf8, newer.revision);
      const preserved = dialog(j.page, 'Save preserved');
      await expect(preserved).toContainText('needs a compatible game update');
      await expect(button(j.page, 'Discard current progress and load')).toBeHidden();
      await clickButton(j.page, 'Keep Playing Without Saving');
      await j.notes('A local edit must survive the unsupported account slot.');
      await j.page.clock.install();
      await clickButton(j.page, 'Walk');
      await clickButton(j.page, "Walk to The Titan's Workshop");
      await expect(j.page.getByRole('heading', { name: "The Titan's Workshop", exact: true })).toBeVisible();
      // Advance the actual browser clock past the autosave debounce with no
      // later candidate to write. PHP and the request recorder stay live.
      await j.page.clock.runFor(1_000);
      await expectGet(j.page, 'Save', opaque.rawUtf8, newer.revision);
      await expect(preserved).toBeVisible();
      await expect(button(j.page, 'Replace With This Adventure')).toBeHidden();
      await expect(button(j.page, 'Confirm replacement')).toBeHidden();
      await clickButton(j.page, 'Keep Playing Without Saving');
      await j.expectNotes('A local edit must survive the unsupported account slot.');
      expect(j.writes()).toHaveLength(0);
      expect(await j.local.inspectSlot()).toMatchObject(newer);
      expect((await j.local.inspectAccount()).saves).toBe(1);
    });
  }
});

// G2 provides the crossing and signature controls. G3/G4 own the intervening lessons.
// Carry this player's exact adventure, run, prior readings and physical history into
// the authored O05 preparation. The ordinary service must validate this setup write.
async function prepareDispatch(page: Page, saved: CampaignState, revision: number) {
  const run = saved.episodes.spec002.activeRun;
  const source = authored.episodes.spec002.activeRun;
  const observation = source.journal.evidence.find(e => e.roomId === 'spec002:C09')!;
  const activeRun = { ...run, roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry',
    safeState: 'safe-preparation', configurationRevision: observation.configurationRevision,
    completedObjectiveIds: source.completedObjectiveIds.slice(0, 5),
    journal: { ...run.journal, mapRoomIds: source.journal.mapRoomIds.slice(0, 9),
      evidence: [...run.journal.evidence, observation] } };
  const raw = JSON.stringify({ ...saved, episodes: { ...saved.episodes, spec002: { ...saved.episodes.spec002, activeRun } } });
  const result = await page.evaluate(async ({ raw, revision }) => {
    const base = '/arcade/play/network-quest/api/v1';
    const session = await (await fetch(base + '/session')).json();
    const response = await fetch(base + '/save', {
      method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken,
        'X-Save-Mode': 'manual', 'If-Match': '"save-' + revision + '"', 'Idempotency-Key': crypto.randomUUID() },
      body: raw,
    });
    return { status: response.status, result: await response.json() };
  }, { raw, revision });
  expect(result).toMatchObject({ status: 200, result: { replayed: false, committedRevision: revision + 1 } });
  return { raw, observation, revision: revision + 1 };
}

async function confirmCampaignSave(page: Page, revision: number) {
  await clickButton(page, 'Replace With This Adventure');
  await expect(dialog(page, 'Replace the server save?')).toContainText('Revision: ' + revision + '.');
  const pending = responseFor(page, 'PUT');
  await clickButton(page, 'Confirm replacement');
  const response = await pending;
  expect(response.status()).toBe(200);
  expect(response.request().headers()).toMatchObject({ 'if-match': '"save-' + revision + '"', 'x-save-mode': 'manual' });
  const receipt = await response.json();
  expect(receipt).toMatchObject({ replayed: false, committedRevision: revision + 1 });
  await expectReceipt(page, receipt.committedAt);
  return response.request().postData()!;
}

async function expectBypass(page: Page) {
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeVisible();
  await expect(page.getByText(/Underworld handover · copper · E02/)).toContainText('borrowed installation');
}

test('T054 · a migrated player returns across the Threshold and another client resumes the later charter', async ({ journey: j }) => {
  test.setTimeout(120_000);
  const { page, local } = j;
  await local.enableCampaignWrites();
  const old = await seed(j, balcony);
  await expectGet(page, 'Continue', old);
  await expectNotice(page, balcony);
  await j.expectNotes(balcony.expected.notebook.personalNotes);
  const gate = page.locator('[data-scene-object="spec001:HOTSPOT-r12-1"] > p');
  const explanation = 'The clerk admits a validated repair or working bypass. Walk to Threshold Customs in Iron City. You can return to this balcony from Customs.';
  await clickButton(page, 'Look');
  await revealControl(page, 'Iron City boundary gate');
  await expect(gate).toContainText(explanation);
  await clickButton(page, 'Iron City boundary gate');
  await openFrame(page, 'Evidence');
  await expect(dialog(page, 'Evidence and captions')).toContainText(explanation);
  await clickButton(page, 'Walk');
  const entry = await revealControl(page, 'Walk to Threshold Customs');
  await expect(gate).toContainText(explanation);
  await entry.press('Enter');
  await expectBypass(page);
  await page.getByLabel('Bench connection').selectOption('fiber');
  await clickButton(page, 'Use selected connection');
  await clickButton(page, 'Use the bench instrument');
  await expect(page.getByRole('status', { name: 'Investigation result' })).toContainText('-12');
  await clickButton(page, 'Walk back to the Iron Threshold');
  await expect(page.locator('.nq-city-visit')).toBeHidden();
  await closeFrame(page);
  await expect(page.getByRole('heading', { name: 'The Iron Threshold', exact: true })).toBeVisible();
  await j.expectNotes(balcony.expected.notebook.personalNotes);
  await clickButton(page, 'Walk');
  await clickButton(page, 'Walk to Threshold Customs');
  await expectBypass(page);
  await expect(page.getByLabel('Bench connection')).toHaveValue('fiber');
  expect(await local.inspectSlot()).toMatchObject({ revision: priorRevision, raw: old });
  expect(j.writes()).toHaveLength(0);
  await clickButton(page, 'Save');
  const raw = await confirmCampaignSave(page, priorRevision);
  const migrated: CampaignState = JSON.parse(raw);
  const physical = balcony.expected.world;
  expect(migrated).toMatchObject({ saveSchemaVersion: 2, adventureId: balcony.expected.adventureId, episodeId: 'spec002',
    episodes: { spec001: { roomId: 'spec001:R12', position: { safePositionId: 'spec001:R12.entry' }, route: 'copper' },
      spec002: { activeRun: { roomId: 'spec002:C01', safePositionId: 'spec002:C01.entry' }, archivedRuns: [] } } });
  expect(migrated.player).toEqual({ inventory: physical.inventory, activeAllyIds: physical.activeAllyIds,
    recruits: physical.recruits, compendiumIds: physical.compendiumIds });
  expect(migrated.outcomeHistory).toEqual(balcony.expected.outcomeHistory.map(event => ({ episodeId: 'spec001', event })));
  expect(migrated.notebook.personalNotes).toBe(balcony.expected.notebook.personalNotes);
  expect(await local.inspectSlot()).toMatchObject({ revision: currentRevision, raw });

  await j.withSecondClient('github', async second => {
    const balconyModels: string[] = [];
    second.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (/\/models\/(R12-architecture|CH12)\.glb$/.test(path)) balconyModels.push(path.split('/').pop()!);
    });
    await expectGet(second, 'Continue', raw, currentRevision);
    await expectBypass(second);
    await expect(second.getByLabel('Bench connection')).toHaveValue('fiber');
    expect(balconyModels).toEqual([]);
    await clickButton(second, 'Walk back to the Iron Threshold');
    await expect(second.locator('.nq-city-visit')).toBeHidden();
    expect(balconyModels).toEqual(expect.arrayContaining(['R12-architecture.glb', 'CH12.glb']));
    await closeFrame(second);
    await j.expectNotes(balcony.expected.notebook.personalNotes, second);
    expect(j.writes()).toHaveLength(1);

    const prior = await prepareDispatch(page, migrated, currentRevision);
    await page.reload();
    await expectGet(page, 'Continue', prior.raw, prior.revision);
    await clickButton(page, 'Review Courier Escort');
    await expect(dialog(page, 'Review Courier Escort')).toContainText('The replacement job and The Quiet Crown will close.');
    await expect(button(page, 'Back to preparation')).toBeFocused();
    const pending = page.waitForResponse(response => response.url().endsWith('/api/v1/city/choice'));
    await clickButton(page, 'Confirm Courier Escort');
    const choice = await pending;
    expect(choice.status()).toBe(200);
    const receipt = await choice.json();
    const run = migrated.episodes.spec002.activeRun;
    expect(receipt).toMatchObject({ runId: run.runId, action: 'IC-B1', current: true, adventureId: migrated.adventureId });
    await expect(page.getByText('Signed charter · Courier Escort', { exact: true })).toBeVisible();
    expect(await local.inspectSlot()).toMatchObject({ revision: prior.revision, raw: prior.raw });

    balconyModels.length = 0;
    await expectGet(second, 'Restore Save', prior.raw, prior.revision);
    await expect(dialog(second, 'Load the server adventure?')).toContainText('Courier Escort');
    await clickButton(second, 'Discard current progress and load');
    await expect(dialog(second, 'Your adventure has been updated')).toContainText('Restored the current Iron City run');
    await clickButton(second, 'Resume adventure');
    await expect(second.getByText('Signed charter · Courier Escort', { exact: true })).toBeVisible();
    expect(balconyModels).toEqual([]);
    await expect(button(second, 'Review Span Works')).toHaveCount(0);
    await expect(button(second, 'Review Courier Escort')).toHaveCount(0);
    expect(j.writes()).toHaveLength(2);
    expect(await local.inspectSlot()).toMatchObject({ revision: prior.revision, raw: prior.raw });

    await clickButton(second, 'Save');
    const signed = await confirmCampaignSave(second, prior.revision);
    const installed: CampaignState = JSON.parse(signed);
    expect(installed.player).toEqual(migrated.player);
    expect(installed.notebook).toEqual(migrated.notebook);
    expect(installed.outcomeHistory).toEqual(migrated.outcomeHistory);
    expect(installed.episodes.spec001).toEqual(migrated.episodes.spec001);
    const resumed = installed.episodes.spec002.activeRun;
    expect(resumed.runId).toBe(run.runId);
    expect(resumed.choices['IC-B1']).toMatchObject({ option: 'courier-escort', operationId: receipt.operationId,
      evidenceIds: [prior.observation.id], warningVersion: '1.0.0' });
    expect(resumed.choices['IC-B2']).toBeNull();
    expect(resumed.journal.evidence).toEqual([...run.journal.evidence, prior.observation]);
    expect(await local.inspectSlot()).toMatchObject({ revision: prior.revision + 1, raw: signed });
    expect(j.writes()).toHaveLength(3);
    expect(j.mutations.filter(m => m.path.endsWith('/city/choice'))).toHaveLength(1);
    expect((await local.inspectCityOwner('github')).counts).toMatchObject({ saves: 1, city_runs: 1, dispatches: 1, verdicts: 0 });
  });
});

test('T054 · guest bypass transfers only after confirming replacement and reloads on a clean client', async ({ journey: j }) => {
  test.setTimeout(150_000);
  const { page, context, local } = j;
  await local.enableCampaignWrites();
  const old = await seed(j, arrival);
  const controls = outcomeControls(local, context, page, j.writes);
  await context.clearCookies();
  await controls.prepare('copper', false);
  await controls.choosePlan('copper', 'temporary');
  await controls.execute();
  await controls.validate('temporary');
  await dialog(page, 'The Borrowed Dawn').getByRole('button', { name: 'Continue', exact: true }).click();
  const note = 'Borrowed copper section · replace after the shift. 🧰';
  await j.notes(note);
  await clickButton(page, 'Walk');
  await clickButton(page, 'Walk to Threshold Customs');
  await expectBypass(page);
  await clickButton(page, 'Save');
  const popup = await j.openProvider('GitHub');
  await installCookie(context, (await local.syntheticSession('github')).cookie);
  const pending = responseFor(page, 'GET');
  await j.signalProvider(popup);
  await page.bringToFront();
  expect((await pending).status()).toBe(200);
  const review = dialog(page, 'Review the account save');
  await expect(review).toContainText('spec001:R01');
  await expect(review).toContainText('spec002:C01');
  await clickButton(page, 'Replace With This Adventure');
  await clickButton(page, 'Cancel');
  expect(await local.inspectSlot()).toMatchObject({ revision: priorRevision, raw: old });
  expect(j.writes()).toHaveLength(0);
  await closeFrame(page);
  await expectBypass(page);
  await clickButton(page, 'Save');
  const raw = await confirmCampaignSave(page, priorRevision);
  const saved: CampaignState = JSON.parse(raw);
  expect(saved.adventureId).not.toBe(arrival.expected.adventureId);
  expect(saved.notebook.personalNotes).toBe(note);
  expect(saved.episodes.spec001).toMatchObject({ route: 'copper', continueOutcome: 'E02' });
  expect(saved.outcomeHistory).toEqual([expect.objectContaining({ episodeId: 'spec001', event: expect.objectContaining({
    outcome: 'E02', caveatIds: ['spec001:FACT-repair-maintenance'] }) })]);
  await j.withSecondClient('github', async second => {
    await expectGet(second, 'Continue', raw, currentRevision);
    await expectBypass(second);
    await clickButton(second, 'Walk back to the Iron Threshold');
    await expect(second.locator('.nq-city-visit')).toBeHidden();
    await closeFrame(second);
    await j.expectNotes(note, second);
  });
  expect(await local.inspectSlot()).toMatchObject({ revision: currentRevision, raw });
  expect(j.writes()).toHaveLength(1);
  expect((await local.inspectAccount()).saves).toBe(1);
});

test('T071 · the restored Threshold keeps the text route and commands visible at double size', async ({ journey: j }) => {
  const { page } = j;
  await page.setViewportSize({ width: 390, height: 844 });
  await j.local.enableCampaignWrites();
  const raw = await seed(j, balcony);
  await expectGet(page, 'Continue', raw);
  await expectNotice(page, balcony);
  await openFrame(page, 'Sound and reading');
  await page.getByRole('slider', { name: 'Text size', exact: true }).press('End');
  await expect(page.locator('.nq-game')).toHaveCSS('font-size', '32px');
  await closeFrame(page);
  for (const name of ['Text scene', 'Look', 'Iron City boundary gate']) {
    await (await revealControl(page, name)).press('Enter');
  }
  await openFrame(page, 'Evidence');
  await expect(dialog(page, 'Evidence and captions')).toContainText('Walk to Threshold Customs in Iron City');
  await page.keyboard.press('Escape');
  const opener = button(page, 'Open scene description');
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 700 }]) {
    await page.setViewportSize(viewport);
    await expect(opener).toBeVisible();
    const room = await opener.evaluate(el => {
      const target = el.getBoundingClientRect();
      const stage = el.closest('.nq-game-stage')!;
      const top = stage.getBoundingClientRect().top;
      const status = stage.querySelector('.nq-shell-status')!.getBoundingClientRect();
      const header = document.querySelectorAll('.nq-game-chrome button');
      return { above: target.top - top, below: status.top - target.bottom,
        overflow: [...header, el].some(control => control.scrollWidth > control.clientWidth + 1) };
    });
    expect(room.above).toBeGreaterThan(0);
    expect(room.below).toBeGreaterThan(0);
    expect(room.overflow).toBe(false);
    await opener.press('Enter');
    await expect(dialog(page, 'Scene objects and exits')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
  }
  const last = button(page, 'Validate repair');
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press('Tab');
    const focus = page.locator('.nq-game-toolbar button:focus');
    if (!await focus.count()) continue;
    await expect(focus).toBeInViewport({ ratio: 0.99 });
    if (await last.evaluate(el => el.matches(':focus'))) break;
  }
  await expect(last).toBeFocused();
  expect(j.writes()).toHaveLength(0);
});
