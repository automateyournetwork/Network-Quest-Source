// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Locator } from '@playwright/test';
import type { CampaignState, CityRun } from '../../src/state/types';
import { readWalkthrough, replay, retirement, reviewOrder, shutdown as closed } from './support/guide-warnings';
import { closeFrame } from './support/adventure-controls';
import { dialog, expect, notesBefore, test, type Branch, type OutcomeJourney } from './support/outcome-journey';
import { cityControls, customs, hall, jobs, other, road, serveCity, type Charter, type Jack } from './support/iron-city-endings';

type Route = { charter: Charter; pin: Jack | null };
type Decision = 'IC-B1' | 'IC-B2' | 'replay';
interface Receipt {
  action: Decision;
  operationId: string;
  runId: string;
  nextRunId: string | null;
}

const stamp = 'Gateway received locally; onward route unknown.';
const endpoint = 'api/v1/city/choice';
const caveat = 'spec002:FACT-unavailable-span';
const ending = ({ charter, pin }: Route) => pin ? jobs[charter].service : closed;
const code = ({ charter, pin }: Route) => pin ? jobs[charter].verdict : 'IC-E3';
const encore: Route = { charter: 'span-works', pin: 'C3' };

// A signed service file must refer to this run's job, current Hall receipt
// and actual jack. A deliberate shutdown cannot acquire a Postern receipt.
function verifyRun(run: CityRun, route: Route, dispatch: Receipt, verdict: Receipt) {
  const { charter, pin } = route;
  const { runId, choices, journal } = run;
  expect(runId).toBe(dispatch.runId);
  expect(verdict.runId).toBe(runId);
  expect(choices['IC-B1']).toMatchObject({ option: charter, operationId: dispatch.operationId });
  expect(choices['IC-B2']).toMatchObject({ option: code(route), operationId: verdict.operationId,
    repair: pin === null ? null : pin === 'C3' ? 'port-reassignment' : 'spare-jack',
    caveatIds: code(route) === 'IC-E2' ? [caveat] : [] });
  expect(run.completedObjectiveIds).toEqual([1,2,3,4,5,6,7,8].map(n => 'spec002:O0' + n));
  expect(run.completedQuestIds).toEqual([jobs[charter].quest]);
  expect(run.issuedInventory).toEqual([{ itemId: 'spec002:ITEM-hearing-docket', quantity: 1 }]);
  const link = { runId, dispatchId: dispatch.operationId, charter };
  const jobsDone = journal.evidence.filter(row => row.fields['jobId'] === jobs[charter].quest);
  expect(jobsDone).toHaveLength(1);
  expect(jobsDone[0]!.fields).toMatchObject({ runId, dispatchId: dispatch.operationId });
  expect(journal.evidence.filter(row => row.stepId === 'bind-docket')).toMatchObject([
    { fields: { ...link, commission: jobsDone[0]!.id } },
  ]);
  const cited = journal.evidence.filter(row => choices['IC-B2']!.evidenceIds.includes(row.id));
  expect(cited).toMatchObject([{ roomId: 'spec002:C11', stale: false, attempt: run.attempt,
    configurationRevision: run.configurationRevision, fields: link }]);
  const lead = journal.evidence.filter(row => row.stepId === 'gateway-received');
  if (!pin) {
    expect(cited[0]!.fields).toMatchObject({ isolated: true });
    expect(lead).toEqual([]);
    return;
  }
  const path = charter === 'span-works' ? [pin + ' → C1', 'A2 → A3'] : [pin + ' → C2', 'B2 → B1', 'A1 → A3'];
  expect(cited[0]!.fields).toMatchObject({ receivedAt: pin, excluded: true, vid: 10, gatewayReply: true, vlan20Copies: 0 });
  expect(lead).toMatchObject([{ roomId: 'spec002:C12', result: 'local-receipt', stale: false,
    fields: { ...link, verdictId: verdict.operationId, hallReceipt: cited[0]!.id, ingress: pin, vlan: 10, route: path,
      gatewayMac: '02:00:00:00:10:01', nextHop: '192.0.2.1', remoteIp: '198.51.100.7', lastHop: 'A3',
      nextObserver: null, status: stamp } }]);
}

async function play(j: OutcomeJourney, account: boolean, branch: Branch, first: Route, repeat: boolean) {
  const { page, local } = j;
  const c = cityControls(j);
  const { button, enter, key, city, panel } = c;
  const { mutations, substituteOnce } = await serveCity(j);
  const expected: string[] = [];
  const receipts: Receipt[] = [];
  let revision = 0;
  const temporary = repeat || branch === 'radio';
  const duration = temporary ? 'temporary' : 'permanent';
  const earlier = temporary ? 'E02' : 'E01';
  await test.step('Earn the Underworld handover', async () => {
    await j.prepare(branch, account, true);
    await j.choosePlan(branch, duration);
    await j.execute();
    await j.validate(duration);
    const end = dialog(page, temporary ? 'The Borrowed Dawn' : 'The Steady Light');
    await end.getByRole('button', { name: 'Continue', exact: true }).press('Enter');
    await expect(end).toBeHidden();
  });
  const before = account ? (await j.save(true)).snapshot : null;
  if (before) {
    revision++;
    expected.push('PUT api/v1/save');
    expect(before.outcomeHistory).toMatchObject([{ outcome: earlier, route: branch,
      caveatIds: temporary ? ['spec001:FACT-repair-maintenance'] : [] }]);
  }
  const handover = 'Underworld handover · ' + branch + ' · ' + earlier + '. ' +
    (temporary ? 'The borrowed installation still needs a permanent replacement' : 'The permanent repair passed');
  await c.cross();
  await expect(city).toContainText(handover);
  const mode = account ? 'low' : 'text';
  const selectMode = () => city.getByRole('combobox', { name: 'Scene' }).selectOption(mode);
  await selectMode();

  const waitForDecision = () => page.waitForResponse(r => r.url() === local.url + endpoint && r.request().method() === 'POST');
  async function compareGuide(faq: string, action: Decision, charter: Charter, result: string | null) {
    const owner = await local.inspectCityOwner('github');
    const room = await city.locator('h1').innerText();
    await reviewOrder(page, faq, { action, charter, ending: result, account });
    expect(await local.inspectCityOwner('github')).toEqual(owner);
    expect(mutations).toEqual(expected);
    await c.view(room);
  }

  async function sign(action: Decision, label: string, accept: string, terms: string[], crossed?: 'IC-E1' | 'IC-E2') {
    const warning = dialog(page, label);
    const back = button('Back to preparation');
    const unchanged = await local.inspectSlot();
    let rejectedKey: string | undefined;
    const open = async () => {
      await enter(label);
      await expect(back).toBeFocused();
      for (const line of ['C01', account ? 'Your manual save stays where you left it.' : 'binding in this tab', ...terms]) {
        await expect(warning).toContainText(line);
      }
      await key('Tab');
      await expect(button(accept)).toBeFocused();
    };
    await open();
    await key('Escape');
    await expect(button(label)).toBeFocused();
    expect(mutations).toEqual(expected);
    await open();
    // No foreign option is offered by the UI. Also submit the opposite
    // service verdict on the disposable account with the same real proof.
    // The issued dispatch and selected jack must remain unchanged.
    if (account && crossed) {
      const owner = await local.inspectCityOwner('github');
      substituteOnce(crossed);
      const refused = waitForDecision();
      await key('Enter');
      const response = await refused;
      rejectedKey = response.request().headers()['idempotency-key'];
      expect(rejectedKey).toBeTruthy();
      expect(response.status()).toBe(422);
      expect(await response.json()).toMatchObject({ code: 'invalid-choice' });
      expected.push('POST ' + endpoint);
      await expect(warning).toContainText('This reading no longer proves the decision');
      await expect(warning).toHaveAccessibleDescription(await warning.getByRole('region').innerText());
      await expect(back).toBeFocused();
      await key('Enter');
      await expect(button(label)).toBeFocused();
      expect(await local.inspectCityOwner('github')).toEqual(owner);
      await open();
    }
    const pending = account ? waitForDecision() : null;
    await key('Enter');
    if (pending) {
      const response = await pending;
      expect(response.status()).toBe(200);
      const receipt: Receipt = await response.json();
      expect(receipt).toMatchObject({ current: true, action, adventureId: before!.adventureId,
        operationId: response.request().headers()['idempotency-key'] });
      expect(receipts.map(r => r.operationId)).not.toContain(receipt.operationId);
      expect(receipt.operationId).not.toBe(rejectedKey);
      receipts.push(receipt);
      expected.push('POST ' + endpoint);
    }
    await expect(warning).toBeHidden();
    expect(mutations).toEqual(expected);
    expect(await local.inspectSlot()).toEqual(unchanged);
  }

  async function save() {
    const pending = page.waitForResponse(r => r.url() === local.url + 'api/v1/save' && r.request().method() === 'PUT');
    await j.click('Save');
    await j.click('Replace With This Adventure');
    await j.click('Confirm replacement');
    const response = await pending;
    expect(response.status()).toBe(200);
    expected.push('PUT api/v1/save');
    expect(mutations).toEqual(expected);
    const answer = await response.json();
    expect(answer.committedRevision).toBe(++revision);
    await expect(page.getByText('Saved at ' + answer.committedAt, { exact: true }).first()).toBeAttached();
    await closeFrame(page, el => el.press('Enter'));
    const slot = (await local.inspectSlot())!;
    expect(slot.revision).toBe(revision);
    const game: CampaignState = JSON.parse(slot.raw);
    expect(game).toMatchObject({ adventureId: before!.adventureId, episodeId: 'spec002',
      notebook: { personalNotes: notesBefore }, player: { inventory: before!.world.inventory } });
    expect(game.outcomeHistory.filter(row => row.episodeId === 'spec001')).toEqual(
      before!.outcomeHistory.map(event => ({ episodeId: 'spec001', event })));
    for (const field of ['completedObjectiveIds', 'route', 'completedQuestIds', 'achievementIds'] as const) {
      expect(game.episodes.spec001[field]).toEqual(before!.world[field]);
    }
    expect(game.outcomeHistory.filter(row => row.episodeId === 'spec002')).toEqual(
      receipts.filter(row => row.action === 'IC-B2').map(({ runId, operationId }) => ({ episodeId: 'spec002', runId, operationId })));
    return game;
  }

  async function story(surface: Locator, route: Route, number: number, archived = false) {
    const paper = surface.locator('article.city-epilogue');
    await expect(paper).toHaveCount(1);
    await expect(paper).toHaveAttribute('data-charter', route.charter);
    await expect(paper).toHaveAttribute('data-verdict', code(route));
    for (const line of [(archived ? 'Retired run ' : 'City run ') + number, ending(route), jobs[route.charter].crew,
      'Underworld ' + earlier + ' · ' + branch, temporary ? 'borrowed installation' : 'permanent repair passed']) {
      await expect(paper).toContainText(line);
    }
    if (route.pin) {
      await expect(paper).toContainText('messenger at ' + route.pin);
      await expect(paper).toContainText('C5 saw zero copies');
      await expect(paper).toContainText(route.charter === 'span-works' ? 'In rehearsal' : 'remains unavailable');
    } else {
      await expect(paper).toContainText('no local service');
      await expect(paper).not.toContainText(/reassigned C3|spare jack C4/);
    }
    const runId = await paper.getAttribute('data-run-id');
    expect(runId).toBeTruthy();
    return runId!;
  }

  async function finish(route: Route, number: number) {
    const { charter, pin } = route;
    const job = jobs[charter], end = ending(route);
    await c.lessons(charter);
    await expect(city.locator('.canopy-caption')).toContainText('Review both orders before signing');
    const orders = await readWalkthrough(page, 'C09');
    await compareGuide(orders, 'IC-B1', charter, null);
    await test.step('IC-B1 · ' + job.crew, () => sign('IC-B1', 'Review ' + job.crew, 'Confirm ' + job.crew,
      [other(charter).service, 'will close']));
    await expect(city.getByText('Signed charter · ' + job.crew, { exact: true })).toBeVisible();
    await expect(button(replay)).toBeVisible();
    await compareGuide(orders, 'replay', charter, null);
    await test.step('O06 · perform the exclusive assignment and bind its docket', () => c.commission(charter));
    const hearing = await readWalkthrough(page, 'C11');
    await test.step('O07 · ' + (pin ?? 'isolate the unresolved station'), () => c.incident(charter, pin));
    await compareGuide(hearing, 'IC-B2', charter, end);
    await test.step('IC-B2 · ' + end, () => sign('IC-B2', 'Review ' + end, 'Sign ' + end,
      [job.crew, ...(pin ? [closed, charter === 'span-works' ? 'verified failover' : 'stay out of service']
        : [job.service, 'without local service'])], pin ? other(charter).verdict : undefined));
    await expect(button('Continue to the city debrief')).toBeFocused();
    await expect(city.locator('.city-sound-mark')).toContainText(/ledger shuts.*clasp/i);
    await expect(city).toContainText('Signed verdict · ' + code(route) + ' · ' + end);
    await key('Enter');
    await c.view(hall);
    await enter('Read ' + end);
    const id = await story(panel, route, number);
    await c.close();
    await expect(button('Read ' + end)).toBeFocused();
    await c.walk(road);
    await c.use('5');
    if (pin) {
      await expect(button('File the handover')).toHaveCount(0);
      await enter('Send to the gateway');
      await enter('File the handover');
      await expect(panel).toContainText(stamp);
    } else {
      await expect(button('Send to the gateway')).toHaveCount(0);
      await expect(panel).not.toContainText(stamp);
    }
    await expect(panel).toContainText(pin ? 'O08 · Handover filed' : 'O08 · Shutdown debrief');
    expect(await story(panel, route, number)).toBe(id);
    await c.close();
    await key('n');
    for (const word of pin ? [stamp, '02:00:00:00:10:01', '198.51.100.7', 'Next observer'] : ['Shutdown debrief', 'No local receipt']) {
      await expect(panel).toContainText(word);
    }
    await c.close();
    await expect(button('Field notebook')).toBeFocused();
    await c.walk(hall);
    for (const { order, service } of Object.values(jobs)) {
      await expect(button('Inspect order · ' + order)).toHaveCount(0);
      await expect(button('Review ' + service)).toHaveCount(0);
    }
    await key('6');
    expect(await story(panel, route, number)).toBe(id);
    await c.close();
    await c.walk(road);
    await expect(button(replay)).toBeEnabled();
    await compareGuide(await readWalkthrough(page, 'C12'), 'replay', charter, end);
    const game = account ? await save() : null;
    if (game) {
      const run = game.episodes.spec002.activeRun;
      expect(run.runId).toBe(id);
      verifyRun(run, route, receipts.at(-2)!, receipts.at(-1)!);
    }
    return { id, game };
  }

  const original = await finish(first, 1);
  if (repeat) {
    await test.step('Retire One Good Branch and inspect the earlier edition at C01', async () => {
      await sign('replay', replay, retirement,
        ['8 city objectives', 'O01–O08', 'Underworld', ending(first), 'current proof']);
      await c.view(customs);
      await expect(city).toContainText(handover);
      await expect(button(replay)).toHaveCount(0);
      const archive = page.getByText('Earlier Iron City runs', { exact: true });
      await archive.press('Enter');
      expect(await story(city.locator('details[open]').first(), first, 1, true)).toBe(original.id);
      await archive.press('Enter');
      if (original.game) {
        const fresh = await save();
        const { activeRun, archivedRuns } = fresh.episodes.spec002;
        expect(activeRun).toMatchObject({ runId: receipts[2]!.nextRunId, roomId: 'spec002:C01',
          completedObjectiveIds: [], completedQuestIds: [], choices: { 'IC-B1': null, 'IC-B2': null },
          issuedInventory: [], recruits: [], journal: { evidence: [] } });
        expect(activeRun.runId).not.toBe(original.id);
        expect(receipts[2]!.runId).toBe(original.id);
        expect(archivedRuns).toMatchObject([{ runId: original.id, choices: original.game.episodes.spec002.activeRun.choices }]);
        expect(fresh.episodes.spec001).toEqual(original.game.episodes.spec001);
        await page.reload();
        await expect(button('Continue')).toHaveAttribute('aria-disabled', 'false');
        await enter('Continue');
        await c.view(customs);
      }
      await selectMode();
    });
    const next = await test.step('Play every lesson again and earn The Quiet Crown', () => finish(encore, 2));
    expect(next.id).not.toBe(original.id);
    if (next.game && original.game) {
      const { activeRun, archivedRuns } = next.game.episodes.spec002;
      const earlierRun = original.game.episodes.spec002.activeRun;
      expect(next.id).toBe(receipts[2]!.nextRunId);
      expect(archivedRuns).toMatchObject([{ runId: original.id, choices: earlierRun.choices, journal: earlierRun.journal }]);
      const retired = new Set(earlierRun.journal.evidence.map(e => e.id));
      expect(activeRun.journal.evidence.some(e => retired.has(e.id))).toBe(false);
      expect(next.game.episodes.spec001).toEqual(original.game.episodes.spec001);
      await page.reload();
      await expect(button('Continue')).toHaveAttribute('aria-disabled', 'false');
      await enter('Continue');
      await c.view(road);
      await c.use('5');
      expect(await story(panel, encore, 2)).toBe(next.id);
      await c.close();
    }
  }
  expect(mutations).toEqual(expected);
  expect(j.writes.map(row => row.mode)).toEqual(Array(revision).fill('manual'));
  const owner = await local.inspectCityOwner('github');
  const runs = !account ? 0 : repeat ? 2 : 1;
  expect(owner.counts).toMatchObject({ saves: account ? 1 : 0, dispatches: runs, verdicts: runs,
    city_runs: runs, city_operations: receipts.length });
}

test.setTimeout(180_000);
for (const account of [false, true]) {
  for (const [branch, charter, pin, repeat] of [
    ['copper', 'span-works', 'C4', false],
    ['fiber', 'courier-escort', 'C3', false],
    ['radio', 'span-works', null, false],
    ['copper', 'courier-escort', null, false],
    ['fiber', 'courier-escort', 'C4', true],
  ] as const) {
    const route = { charter, pin };
    const title = [account ? 'account' : 'guest', branch, jobs[charter].crew, pin ?? 'shutdown', code(route)];
    if (repeat) title.push('replay C01 → Span Works C3 IC-E1');
    test(title.join(' · '), async ({ outcome }) => play(outcome, account, branch, route, repeat));
  }
}
