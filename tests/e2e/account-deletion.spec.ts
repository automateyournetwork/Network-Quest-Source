// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { clickButton } from './support/adventure-controls';
import { test, expect, button, dialog, contract, installCookie, type Journey } from './support/t056-journey';
import { GameApi } from '../../src/services/game-api';
import type { CampaignState, CityRunHistory } from '../../src/state/types';
import { proposeCitySignature } from '../../src/state/city-signature';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };

const statusPath = '**/api/v1/account/deletion-status';
const deletes = (j: Journey) => j.mutations.filter(m => m.method === 'DELETE');
const checks = (j: Journey) => j.mutations.filter(m => m.path.endsWith('/deletion-status'));
async function anchor(j: Journey) { contract('SAVE12'); await j.start(); await j.notes('Deletion prepared notes'); await j.firstSave(); await j.deletionReady(); }
async function privateReceipt(j: Journey) {
  const removal = deletes(j); expect(removal.length).toBe(1); const receipt = removal[0]!.headers['x-deletion-receipt']!;
  expect(/^[A-Za-z0-9_-]{43}$/.test(receipt)).toBe(true);
  for (const check of checks(j)) { expect(check.headers['x-deletion-receipt'] === receipt).toBe(true); expect(check.headers['x-csrf-token']).toBeUndefined(); expect(check.headers['origin']).toBe(j.local.origin); }
  expect(await j.page.evaluate(value => location.href.includes(value) || document.body.textContent?.includes(value), receipt)).toBe(false);
  expect(await j.page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
}

test.describe('T056 operation-specific native deletion status', () => {
  test('lost committed DELETE confirms through the actual completed receipt even after all account sessions disappear', async ({ journey: j }, _info) => {
    await anchor(j);
    await j.page.route('**/api/v1/account', async route => { expect(await j.local.commitAndLoseResponse(route.request())).toBe(204); await route.abort('failed'); });
    await clickButton(j.page, 'Delete account now'); await expect(dialog(j.page, 'Settings')).toContainText('Account deletion confirmed');
    expect(await j.local.inspectAccount()).toMatchObject({ accounts: 0, identities: 0, sessions: 0, saves: 0, preferences: 0 });
    expect(checks(j).length).toBe(1); await privateReceipt(j);
    await j.page.screenshot({ path: _info.outputPath('T056-receipt-state.png'), fullPage: true });
    await clickButton(j.page,'Close settings'); await expect(j.page.getByRole('heading', { name: 'Network Quest', exact: true })).toBeVisible();
  });

  test('prepared durable pending receipt stays unconfirmed and status reads do not reconcile or delete live rows', async ({ journey: j }, _info) => {
    await anchor(j); const original = await j.local.inspectSlot();
    const laterOperations: string[] = [];
    await j.page.route('**/api/v1/account', async route => {
      await j.local.prepareDeletion((await route.request().allHeaders())['x-deletion-receipt']!);
      j.page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (path.includes('/api/v1/')) laterOperations.push(request.method() + ' ' + path.split('/api/v1/')[1]);
      });
      // Both returning focus and rendering the unconfirmed operation can
      // otherwise start protected commerce reads before its receipt is checked.
      await j.page.evaluate(() => window.dispatchEvent(new FocusEvent('focus')));
      await route.abort('failed');
    });
    const checked = j.page.waitForResponse(response => response.url().endsWith('/account/deletion-status'));
    await clickButton(j.page, 'Delete account now'); await checked;
    expect(laterOperations).toEqual(['POST account/deletion-status']);
    await expect(dialog(j.page, 'Settings')).toContainText('Deletion is pending. It has not been confirmed complete.');
    expect(checks(j).length).toBe(1); expect(await j.local.inspectSlot()).toEqual(original); expect((await j.local.inspectAccount()).accounts).toBe(1);
    await expect(j.page.getByRole('heading', { name: 'The Arrival Lift', exact: true })).toBeVisible(); await privateReceipt(j);
    await j.page.screenshot({ path: _info.outputPath('T056-pending-receipt.png'), fullPage: true });
    await clickButton(j.page, 'Close settings');
    const operationsAtClose = [...laterOperations];
    await j.page.evaluate(async () => {
      window.dispatchEvent(new FocusEvent('focus'));
      await fetch(location.pathname, { cache: 'no-store' });
    });
    await j.expectNotes('Deletion prepared notes'); expect(deletes(j).length).toBe(1);
    expect(laterOperations).toEqual(operationsAtClose);
    expect(operationsAtClose.every(operation => operation === 'POST account/deletion-status')).toBe(true);
    expect(await j.local.inspectSlot()).toEqual(original);
    expect((await j.local.inspectAccount()).accounts).toBe(1);
  });

  for (const state of ['unknown', 'expired'] as const) test(`${state} receipt never proves deletion or triggers a second DELETE/sign-in`, async ({ journey: j }, _info) => {
    await anchor(j);
    await j.page.route('**/api/v1/account', async route => {
      if (state === 'expired') await j.local.prepareDeletion((await route.request().allHeaders())['x-deletion-receipt']!, true);
      else await j.local.expireSession((await route.request().allHeaders())['cookie']!);
      await route.abort('failed');
    });
    await clickButton(j.page, 'Delete account now'); await expect(dialog(j.page, 'Settings')).toContainText('This receipt is unknown, expired or no longer available.');
    await expect(dialog(j.page, 'Settings')).not.toContainText('Account deletion confirmed'); await expect(button(j.page, 'Check deletion status')).toBeHidden();
    await expect(j.page.getByRole('heading', { name: 'The Arrival Lift', exact: true })).toBeVisible(); expect(checks(j).length).toBe(1); await privateReceipt(j);
    expect(j.mutations.filter(m => m.path.endsWith('/auth/github/start')).length).toBe(1);
    expect((await j.local.inspectAccount()).accounts).toBe(state === 'expired' ? 0 : 1);
    // A fresh unauthenticated session is observation only, never evidence of deletion.
    const session = await j.page.evaluate(async () => (await fetch('/arcade/play/network-quest/api/v1/session', { credentials: 'same-origin' })).json() as Promise<{ state: string }>);
    expect(session.state).toBe('guest'); await expect(dialog(j.page, 'Settings')).not.toContainText('Account deletion confirmed');
    await j.page.screenshot({ path: _info.outputPath(`T056-${state}-receipt.png`), fullPage: true });
  });

  test('status network loss followed by reload loses the memory-only receipt without repeating deletion', async ({ journey: j }, _info) => {
    await anchor(j); const original = await j.local.inspectSlot();
    await j.page.route('**/api/v1/account', route => route.abort('failed'));
    await j.page.route(statusPath, route => route.abort('failed'));
    await clickButton(j.page, 'Delete account now'); await expect.poll(() => checks(j).length).toBe(1);
    await expect(dialog(j.page, 'Settings')).toContainText('Deletion is unconfirmed'); expect(await j.local.inspectSlot()).toEqual(original); await privateReceipt(j);
    await j.page.reload(); await expect(j.page.getByText('Synthetic T050 player (github)', { exact: true })).toBeVisible(); await clickButton(j.page, 'Settings');
    await expect(button(j.page, 'Check deletion status')).toBeHidden(); await expect(dialog(j.page, 'Settings')).not.toContainText('Account deletion confirmed');
    expect(checks(j).length).toBe(1); expect(deletes(j).length).toBe(1); expect(await j.local.inspectSlot()).toEqual(original);
  });

  test('late completed receipt from deleted account cannot clear a later synthetic Google account or its adventure', async ({ journey: j }, _info) => {
    await anchor(j); let release!: () => void; const held = new Promise<void>(resolve => { release = resolve; });
    let reached!: () => void; const captured = new Promise<void>(resolve => { reached = resolve; }); let delivered = false;
    await j.page.route('**/api/v1/account', async route => { expect(await j.local.commitAndLoseResponse(route.request())).toBe(204); await route.abort('failed'); });
    await j.page.route(statusPath, async route => { const result = await j.local.forwardNative(route.request()); expect(result.status).toBe(200); expect(JSON.parse(result.body).state).toBe('completed'); reached(); await held; await route.fulfill(result).catch(() => {}); delivered = true; });
    try {
      await clickButton(j.page, 'Delete account now'); await captured; await clickButton(j.page, 'Close settings');
      await clickButton(j.page, 'Save'); await expect(dialog(j.page, 'Sign in to save')).toBeVisible();
      const popup = await j.openProvider('Google'); const next = await j.local.syntheticSession('google'); await installCookie(j.context, next.cookie);
      await j.signalProvider(popup); await j.page.bringToFront();
      await expect(dialog(j.page, 'Save this adventure?')).toBeVisible(); await clickButton(j.page, 'Cancel');
      await j.start(); await j.notes('Later Google account survives'); await j.firstSave(); const current = await j.local.inspectSlot('google');
      release(); await expect.poll(() => delivered).toBe(true);
      await expect(j.page.getByText('Synthetic T056 Google player (google)', { exact: true })).toBeVisible(); await j.expectNotes('Later Google account survives');
      expect(await j.local.inspectSlot('google')).toEqual(current); expect((await j.local.inspectAccount()).accounts).toBe(1); expect(deletes(j).length).toBe(1);
      await clickButton(j.page, 'Settings'); await expect(dialog(j.page, 'Settings')).not.toContainText('Account deletion confirmed');
      await j.page.screenshot({ path: _info.outputPath('T056-later-account-survives.png'), fullPage: true });
    } finally { release(); }
  });
});

// The two synthetic owners deliberately reuse adventure, run, choice and request IDs.
// Only their account authority and private notes distinguish the two campaigns.
function beforeVerdict(provider: 'github' | 'google') {
  const example = maximum as unknown as CampaignState;
  const { activeRun, archivedRuns } = example.episodes.spec002;
  function fullJournal(run: CityRunHistory) {
    const prefix = '00000052-0000-4000-8000-' + run.runId.slice(-1);
    return { ...run.journal, hypotheses: Array.from({ length: 64 }, (_, i) => ({
      ...run.journal.hypotheses[0]!, text: '🚦'.repeat(512), id: prefix + String(i).padStart(11, '0'), assessment: null,
    })) };
  }
  const verdictId = activeRun.choices['IC-B2']!.operationId;
  const journal = fullJournal(activeRun);
  const campaign: CampaignState = {
    ...example, notebook: { ...example.notebook, personalNotes: provider + ' owner' },
    episodes: { ...example.episodes, spec002: {
      archivedRuns: archivedRuns.map(run => ({ ...run, journal: fullJournal(run) })),
      activeRun: {
        ...activeRun, safeState: 'stable-exploration', roomId: 'spec002:C11', safePositionId: 'spec002:C11.entry',
        completedObjectiveIds: activeRun.completedObjectiveIds.slice(0, 6), configurationRevision: 1,
        choices: { ...activeRun.choices, 'IC-B2': null },
        journal: { ...journal, evidence: journal.evidence.map(e => e.stepId !== 'gateway-return' ? e
          : { ...e, fields: { ...e.fields, repair: 'port-reassignment' } }) },
      },
    } },
    outcomeHistory: example.outcomeHistory.filter(e => e.episodeId !== 'spec002' || e.operationId !== verdictId),
  };
  return { campaign, verdictId };
}

async function prepareCity(j: Journey, provider: 'github' | 'google', cookie: string) {
  await installCookie(j.context, cookie);
  let interrupt = false;
  const api = new GameApi({ origin: j.local.origin, apiBase: '/arcade/play/network-quest/api/v1',
    fetch: async (url, init) => {
      if (interrupt && new Headers(init?.headers).get('X-Save-Part') === '1') throw new Error('Interrupted upload');
      const request = { method: init?.method ?? 'GET', headers: Object.fromEntries(new Headers(init?.headers)),
        body: typeof init?.body === 'string' ? init.body : null };
      const reply = await j.page.evaluate(async ({ url, request }) => {
        const response = await fetch(url, request);
        return { status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() };
      }, { url: String(url), request });
      return new Response(reply.status === 204 ? null : reply.body, { status: reply.status, headers: reply.headers });
    },
  });
  try {
    expect(await api.getSession()).toMatchObject({ ok: true, data: { state: 'authenticated', provider } });
    const { campaign, verdictId } = beforeVerdict(provider);
    const bytes = Buffer.from(JSON.stringify(campaign));
    const write = api.prepareSaveWrite({ bodyBytes: bytes, requestId: '00000052-0000-4000-8000-000000000001',
      mode: 'manual', precondition: { header: 'If-None-Match', value: '*' }, confirmAdventureReplacement: false });
    if (!write.ok) throw new Error('Expected a valid adoption');
    expect(await api.putSave(write.request)).toMatchObject({ ok: true, status: 201, data: { committedRevision: 1 } });
    const verdict = proposeCitySignature(campaign, 'IC-E1', 'port-reassignment', verdictId);
    if (!verdict) throw new Error('Expected an eligible Hall verdict');
    expect(await api.cityChoice(verdict.point, verdictId, verdict.candidate)).toMatchObject({ ok: true, status: 200 });
    interrupt = true;
    const next = Buffer.from(JSON.stringify(verdict.candidate));
    expect(await api.uploadCampaignParts(next, 1, api.capture())).toMatchObject({ ok: false, kind: 'network' });
    const owner = await j.local.inspectCityOwner(provider);
    expect(owner.counts).toMatchObject({ accounts: 1, identities: 1, saves: 1, city_runs: 2, dispatches: 2, verdicts: 2,
      write_receipts: 1, city_operations: 1, campaign_save_parts: 3, committed: 2, unfinished: 1 });
    expect(owner.counts['city_observations']).toBeGreaterThan(0);
    expect(owner.marker).toBeNull();
    return owner;
  } finally { api.dispose(); }
}

for (const state of ['completed', 'unknown', 'expired'] as const) {
  test(`T052 SAVE12 · ${state} response loss isolates both owners' signed campaigns and unfinished uploads`, async ({ journey: j }) => {
    test.setTimeout(60_000);
    contract('SAVE12');
    await j.local.enableCampaignWrites();
    const google = await j.local.syntheticSession('google');
    const untouched = await prepareCity(j, 'google', google.cookie);
    const original = await prepareCity(j, 'github', j.local.cookies[0]!);
    expect(original.digest).not.toBe(untouched.digest);
    await j.start();
    await j.deletionReady();
    const before = await j.local.inspectCityOwner('github');
    expect(before.digest).toBe(original.digest);
    expect(before.counts['delete_reauth_proofs']).toBe(1);
    await j.page.route('**/api/v1/account', async route => {
      const headers = await route.request().allHeaders();
      if (state === 'completed') expect(await j.local.commitAndLoseResponse(route.request())).toBe(204);
      else if (state === 'expired') await j.local.prepareDeletion(headers['x-deletion-receipt']!, true);
      else await j.local.expireSession(headers['cookie']!);
      await route.abort('failed');
    });
    const checked = j.page.waitForResponse(statusPath);
    await clickButton(j.page, 'Delete account now');
    const response = await checked;
    const confirmed = state === 'completed';
    expect(await response.headerValue('set-cookie')).toBeNull();
    expect(response.status()).toBe(confirmed ? 200 : 404);
    expect(await response.json()).toMatchObject(confirmed ? { state: 'completed' } : { code: 'deletion-unconfirmed' });
    await expect(dialog(j.page, 'Settings')).toContainText(confirmed
      ? 'Account deletion confirmed' : 'This receipt is unknown, expired or no longer available.');
    if (!confirmed) await expect(dialog(j.page, 'Settings')).not.toContainText('Account deletion confirmed');
    const receipt = deletes(j)[0]!.headers['x-deletion-receipt']!;
    const after = await j.local.inspectCityOwner('github', receipt);
    if (state === 'unknown') expect(after).toEqual(before);
    else {
      expect(after.counts).toEqual(Object.fromEntries(Object.keys(before.counts).map(table => [table, 0])));
      expect(after.marker).toMatchObject({ completed: true, lastSecond: 'completed', onExpiry: null });
      expect(after.marker!.age >= 86400).toBe(state === 'expired');
    }
    expect(await j.local.inspectCityOwner('google')).toEqual(untouched);
    // Send the old token again while the browser holds the other account's session.
    await installCookie(j.context, google.cookie);
    const repeated = await j.page.evaluate(async token => {
      const base = '/arcade/play/network-quest/api/v1';
      const status = await fetch(base + '/account/deletion-status', { method: 'POST', body: '',
        headers: { 'X-Deletion-Receipt': token } });
      const session = await (await fetch(base + '/session')).json();
      return { status: status.status, result: await status.json(), state: session.state, provider: session.provider };
    }, receipt);
    expect(repeated).toMatchObject({ status: response.status(), state: 'authenticated', provider: 'google',
      result: confirmed ? { state: 'completed' } : { code: 'deletion-unconfirmed' } });
    expect(await j.local.inspectCityOwner('google')).toEqual(untouched);
    expect(checks(j)).toHaveLength(2);
    expect(j.mutations.filter(m => m.path.includes('/auth/'))).toHaveLength(1);
    await privateReceipt(j);
  });
}
