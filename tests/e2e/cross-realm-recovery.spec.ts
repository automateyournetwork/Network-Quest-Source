// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CampaignState, SaveSnapshotV1 } from '../../src/state/types';
import deck from '../fixtures/spec002/cross-realm.json' with { type: 'json' };
import { closeFrame, revealControl, type Activate } from './support/adventure-controls';
import { dialog, expect, notesAfter, test, type Branch, type OutcomeJourney, type RouteInput } from './support/outcome-journey';
import { canopy, cityControls, customs, hall, jobs, other, road, serveCity, type Charter, type Jack } from './support/iron-city-endings';

const rift = 'The Backhoe Rift';
const balcony = 'The Iron Threshold';
const bridge = 'Tagbridge';
const court = 'The Root Court';
const quay = 'The Seal’s Quay';
const foundry = 'Frame Foundry';
const exchange = 'Brass Address Exchange';
const replay = 'Replay Iron City';
const shutdown = 'The Closed Postern';
const stamp = 'Gateway received locally; onward route unknown.';
const send = 'Send to the gateway';
const file = 'File the handover';
const activate: Activate = async control => control.press(await control.getAttribute('type') === 'checkbox' ? 'Space' : 'Enter');
const choice = 'POST api/v1/city/choice';
const write = 'PUT api/v1/save';

async function inventory(j: OutcomeJourney) {
  await closeFrame(j.page, activate);
  await j.click('Inventory');
  const items = dialog(j.page, 'Inventory').getByRole('list', { name: 'Inventory items' }).getByRole('listitem');
  await expect(items).toHaveCount(1);
  await expect(items.getByRole('heading')).toHaveText('Reusable inspection kit');
  await expect(items).toContainText('Quantity: 1');
  await j.click('Close Inventory');
  await j.expectNotes(notesAfter);
}

// Start from the Lift. The test fixture supplies an empty database and, on
// account runs, a local session. Both episodes must be earned through play.
async function repair(j: OutcomeJourney, branch: Branch, account: boolean, temporary: boolean, input: RouteInput) {
  const { page } = j;
  await j.prepare(branch, account, input);
  await j.choosePlan(branch, 'shutdown');
  await j.execute();
  await j.validate('shutdown', true);
  const end = dialog(page, 'The Honest Shutdown');
  await expect(end).toContainText('service is unresolved');
  const next = end.getByRole('button', { name: 'Continue', exact: true });
  await next.press('Enter');
  const review = dialog(page, 'Continue from Encounter Preparation?');
  await expect(review).toContainText('Items and completion flags rewind together');
  await review.getByRole('button', { name: 'Cancel — keep this attempt' }).press('Enter');
  await expect(end).toBeVisible();
  await next.press('Enter');
  await review.getByRole('button', { name: 'Confirm Continue to Encounter Preparation' }).press('Enter');
  await j.room(rift);
  await j.click('Scene');
  await expect(page.locator('.nq-shell-status')).toContainText('earlier measurements are stale');
  await inventory(j);
  await j.objective('Resolve the intervention in R11', false);
  await j.objective('Validate at R12', false);
  expect(j.writes).toHaveLength(0);

  const duration = temporary ? 'temporary' : 'permanent';
  await j.choosePlan(branch, duration);
  const checks = dialog(page, 'Repair plan').locator('ol[aria-label="Repair observations"] > li');
  await expect(checks.first()).toContainText('Stale observation');
  await expect(checks.last()).toContainText('Current observation');
  await j.execute();
  // The repair needs fresh link and endpoint proof. Visiting R12 or having
  // an E03 in the journal cannot unlock the city by itself.
  await j.walk(balcony, 'Walk to the validation balcony');
  await j.click('Walk');
  const gate = await revealControl(page, 'Walk to ' + customs, activate);
  await expect(gate).toHaveAttribute('aria-disabled', 'true');
  await gate.press('Enter');
  await expect(page.locator('.nq-city-visit')).toBeHidden();
  await j.click('Validate repair');
  await j.click('Read classification criteria');
  const validate = dialog(page, 'Validate repair');
  const classify = temporary ? 'Classify temporary restoration' : 'Classify permanent restoration';
  await j.click('Measure repaired link');
  await j.click(classify);
  await expect(validate).toContainText('No restored service has been awarded.');
  await j.click('Run endpoint test');
  await expect(validate).toContainText('Endpoint service acknowledged: 1 count');
  await j.click(classify);
  const result = dialog(page, temporary ? 'The Borrowed Dawn' : 'The Steady Light');
  await result.getByRole('button', { name: 'Continue', exact: true }).press('Enter');
  await expect(result).toBeHidden();
  await inventory(j);
  await j.objective('Validate at R12', true);
  if (!account) return null;
  const { snapshot } = await j.save(true);
  expect(snapshot.outcomeHistory).toMatchObject([{ outcome: 'E03' }, { outcome: temporary ? 'E02' : 'E01',
    route: branch, caveatIds: deck.entry.eligibleOutcomes.find(entry => entry.id === (temporary ? 'E02' : 'E01'))!.carryCaveats }]);
  expect(snapshot.outcomeHistory[0]!.attemptId).not.toBe(snapshot.outcomeHistory[1]!.attemptId);
  expect(snapshot.world.inventory).toEqual([{ itemId: 'spec001:ITEM-inspection-kit', quantity: 1 }]);
  return snapshot;
}

function checkPhysical(game: CampaignState, start: SaveSnapshotV1) {
  expect(game.adventureId).toBe(start.adventureId);
  expect(game.player.inventory).toEqual(start.world.inventory);
  expect(game.notebook.personalNotes).toBe(notesAfter);
  expect(game.notebook.hypotheses).toEqual(start.notebook.hypotheses);
  expect(game.notebook.factIds).toEqual(expect.arrayContaining([...start.notebook.factIds]));
  expect(game.outcomeHistory.filter(e => e.episodeId === 'spec001')).toEqual(
    start.outcomeHistory.map(event => ({ episodeId: 'spec001', event })));
  const physical = game.episodes.spec001;
  for (const key of ['route', 'completedObjectiveIds', 'completedQuestIds', 'achievementIds'] as const) {
    expect(physical[key]).toEqual(start.world[key]);
  }
  expect(physical.assistance.filter(hint => String(hint.objectiveId) === 'spec001:O12').map(hint => hint.level)).toEqual([1, 2, 3]);
}

async function roam(j: OutcomeJourney, branch: Branch, account: boolean, charter: Charter, pin: Jack | null, withoutGraphics = false) {
  const { page, local } = j;
  const reached = new Set<string>();
  const c = cityControls(j, withoutGraphics ? async place => {
    await expect(page.locator('.nq-city-visit canvas:visible')).toHaveCount(0);
    reached.add(place);
  } : undefined);
  const { city, key, panel, button, view, walk, enter, use, close } = c;
  const { mutations } = await serveCity(j);
  const job = jobs[charter], temporary = branch !== 'copper';
  const end = pin ? job.service : shutdown;
  const input: RouteInput = { activate, write: (field, value) => field.fill(value) };
  const before = await test.step('Underworld E03 → fresh repair and endpoint test', () => repair(j, branch, account, temporary, input));
  const expected = before ? [write] : [];
  let revision = 1;
  const mode = withoutGraphics ? 'illustrated' : account ? 'low' : 'text';
  const refused = new Set<string>();
  if (withoutGraphics) {
    const refuseCityWebGL = () => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (/webgl/i.test(type) && document.querySelector('.nq-city-visit:not([hidden])')) return null;
        return (get as (...values: unknown[]) => unknown).call(this, type, ...args);
      } as typeof get;
    };
    await page.addInitScript(refuseCityWebGL);
    await page.evaluate(refuseCityWebGL);
    await page.route(/\/assets\/spec002\/.*\.(?:png|glb|svg|webp)(?:\?.*)?$/, route => {
      refused.add(new URL(route.request().url()).pathname);
      return route.abort('failed');
    });
  }
  const handover = 'Underworld handover · ' + branch + ' · ' + (temporary ? 'E02' : 'E01');
  async function atCustoms() {
    await view(customs);
    await expect(city).toContainText(handover);
    await expect(city).toContainText(temporary ? 'borrowed installation still needs a permanent replacement' : 'permanent repair passed');
    await city.getByRole('combobox', { name: 'Scene', exact: true }).selectOption(mode);
  }
  async function sign(label: string, confirm: string, terms: string[]) {
    const original = await local.inspectSlot();
    const warning = dialog(page, label);
    for (const cancel of [true, false]) {
      await enter(label);
      await expect(button('Back to preparation')).toBeFocused();
      for (const line of [account ? 'Your manual save stays where you left it.' : 'binding in this tab', 'C01', ...terms]) {
        await expect(warning).toContainText(line);
      }
      await key('Tab');
      await expect(button(confirm)).toBeFocused();
      await key(cancel ? 'Escape' : 'Enter');
      await expect(warning).toBeHidden();
      if (cancel) await expect(button(label)).toBeFocused();
      else if (before) expected.push(choice);
      expect(mutations).toEqual(expected);
      expect(await local.inspectSlot()).toEqual(original);
    }
  }
  async function save() {
    if (!before) return null;
    await j.click('Save');
    await j.click('Replace With This Adventure');
    await j.click('Confirm replacement');
    const next = ++revision;
    await expect.poll(async () => (await local.inspectSlot())?.revision).toBe(next);
    await closeFrame(page, activate);
    expected.push(write);
    expect(mutations).toEqual(expected);
    const slot = (await local.inspectSlot())!;
    const game: CampaignState = JSON.parse(slot.raw);
    checkPhysical(game, before);
    return game;
  }
  async function resume(place: string) {
    const saved = await local.inspectSlot();
    await page.reload();
    await expect(button('Continue')).toHaveAttribute('aria-disabled', 'false');
    await enter('Continue');
    await view(place);
    expect(await local.inspectSlot()).toEqual(saved);
    expect(mutations).toEqual(expected);
  }

  // Crossing the threshold reinstalls the city visit. Exercise both work sites
  // again on re-entry, with the charter open and after the hearing closes.
  let textReturns = 0;
  async function returnToRift(loans: boolean, visitFields = true) {
    await enter('Walk back to the Iron Threshold');
    if (withoutGraphics) {
      const recovery = button('Return to the Iron Threshold in text mode');
      await expect.poll(async () => (await city.isHidden()) || (await recovery.isVisible())).toBe(true);
      if (await recovery.isVisible()) {
        await expect(city).toContainText('You are still at Customs');
        await recovery.press('Enter');
        input.textScene = true;
        textReturns++;
      }
    }
    await expect(city).toBeHidden();
    if (withoutGraphics) await closeFrame(page, activate);
    await j.room(balcony);
    await inventory(j);
    await j.objective('Validate at R12', true);
    await j.walk(rift, 'Return toward preparation');
    if (visitFields) {
      for (const [where, tool] of [['The Prism Vault', 'Ferry meter'], ['The Storm Observatory', 'Aviary receiver']] as const) {
        await j.walk(where);
        await closeFrame(page, activate);
        await expect(button(tool)).toHaveCount(loans ? 1 : 0);
        if (loans) {
          await enter(tool);
          await expect(dialog(page, tool)).toBeVisible();
          await expect(button('File ticket')).toHaveCount(0);
          await key('Escape');
          // Escape restores native focus before the loan dialog's queued
          // close handler returns it again. Finish that handoff before Walk.
          await expect(page.locator('dialog.field-loan')).toHaveCount(0);
          await expect(button(tool)).toBeFocused();
        }
        await j.walk(rift);
      }
    }
    await j.walk(balcony, 'Walk to the validation balcony');
    await c.cross();
    await atCustoms();
  }
  async function signedCanopy() {
    await view(canopy);
    await expect(city).toContainText('Signed charter · ' + job.crew);
    for (const { crew } of Object.values(jobs)) await expect(button('Review ' + crew)).toHaveCount(0);
  }
  async function sites(open: boolean) {
    await walk(foundry, exchange, quay);
    await expect(city.locator('.city-job')).toHaveCount(open && charter === 'courier-escort' ? 1 : 0);
    await walk(bridge, court);
    await expect(city.locator('.city-job')).toHaveCount(open && charter === 'span-works' ? 1 : 0);
    await walk(canopy);
    await signedCanopy();
  }
  await c.cross();
  await atCustoms();
  await c.lessons(charter);
  const dispatch = await test.step('IC-B1 · cross back to R11, then finish only the signed job', async () => {
    await sign('Review ' + job.crew, 'Confirm ' + job.crew, [other(charter).service]);
    await signedCanopy();
    const saved = await save();
    if (saved) {
      const current = saved.episodes.spec002.activeRun;
      expect(current).toMatchObject({ roomId: 'spec002:C09', completedQuestIds: [], issuedInventory: [],
        choices: { 'IC-B1': { option: charter }, 'IC-B2': null } });
      await resume(canopy);
      await signedCanopy();
      await city.getByRole('combobox', { name: 'Scene', exact: true }).selectOption(mode);
    }
    await walk(court, bridge, 'District Dyers', exchange, foundry, customs);
    await returnToRift(false, false);
    await sites(true);
    await c.commission(charter);
    return saved?.episodes.spec002.activeRun;
  });

  await test.step('Retry stales the successful trial but keeps the signed job and clues', async () => {
    const discarded = pin === 'C4' ? 'C3' : 'C4';
    await enter('Inspect order · ' + job.order);
    await key('5');
    await key('t');
    await expect(panel).toContainText('C5 saw 1 copy');
    await key('h');
    await expect(panel).toContainText('Read both dials');
    await key(discarded === 'C4' ? 'b' : 'a');
    await key('t');
    await expect(panel).toContainText('Reply confirmed at ' + discarded);
    await key('r');
    await expect(panel.getByRole('heading', { name: /Back in preparation/ })).toBeFocused();
    await expect(panel).toContainText('C3 up · ▶ VLAN 20 forwarding');
    await expect(panel).toContainText('No confirmed reply');
    await key('3');
    await expect(button('Review ' + job.service)).toHaveCount(0);
    await close();
    await key('n');
    await expect(panel).toContainText('Open hearing · ' + job.crew);
    await expect(panel).toContainText('Signed · ' + job.crew + ' · Job recorded');
    await panel.getByText('Jack readings by revision', { exact: true }).press('Enter');
    await expect(panel.locator('p').filter({ hasText: discarded + ' · VLAN 10 · Reply returned' })).toContainText('Stale · Retry from Preparation');
    await close();
    expect(mutations).toEqual(expected);
    await c.incident(charter, pin);
  });

  await sign('Review ' + end, 'Sign ' + end, [job.crew, pin ? shutdown : job.service]);
  await expect(button('Continue to the city debrief')).toBeFocused();
  await key('Enter');
  await view(hall);
  const paper = panel.locator('article.city-epilogue');
  await enter('Read ' + end);
  const id = await paper.getAttribute('data-run-id');
  expect(id).toBeTruthy();
  await expect(paper).toContainText(job.crew);
  await expect(paper).toContainText('Underworld ' + (temporary ? 'E02' : 'E01') + ' · ' + branch);
  await close();

  async function hallBook(filed: boolean) {
    for (const { order } of Object.values(jobs)) await expect(button('Inspect order · ' + order)).toHaveCount(0);
    await expect(button('Read ' + end)).toBeVisible();
    await key('n');
    if (pin) {
      await expect(panel).toContainText(filed ? 'O08 · Handover filed' : 'O08 · File at the Wilderness Postern');
      await expect(panel).toContainText(stamp);
      await expect(panel).not.toContainText('collect a local receipt');
    } else await expect(panel).toContainText('No local receipt');
    await close();
  }
  async function address(filed: boolean) {
    await expect(city.locator('.postern-address em')).toHaveText(filed ? 'Local receipt filed' : 'Received at Alder');
    await expect(city.getByRole('status')).toContainText(filed ? 'O08 · Handover filed. N · Read the lead.' : '5 · File the handover for the next shift.');
    await key('l');
    await key('5');
    await expect(panel).toContainText((filed ? 'Handover filed. ' : 'Handover still to file. ') + stamp);
    await close();
  }
  async function postern() {
    if (pin) await address(true);
    else await expect(city.locator('.city-boundary')).toContainText('Shutdown · No local service.');
    await use('5');
    await expect(button(send)).toHaveCount(0);
    await expect(button(file)).toHaveCount(0);
    await key('t');
    await key('f');
    await expect(paper).toHaveAttribute('data-run-id', id!);
    await expect(panel).toContainText(pin ? stamp : 'O08 · Shutdown debrief');
    await close();
    await key('n');
    if (pin) {
      for (const text of [stamp, '02:00:00:00:10:01', '198.51.100.7', 'Next observer']) await expect(panel).toContainText(text);
    } else await expect(panel).toContainText('No local receipt');
    await close();
  }

  await test.step('IC-B2 · the sign and desk agree on return, even before a save', async () => {
    await walk(road);
    if (pin) {
      await expect(city.locator('.postern-address em')).toHaveText('Local test pending');
      await use('5');
      await expect(button(file)).toHaveCount(0);
      await enter(send);
      await expect(panel).toContainText(stamp);
      await close();
      await walk(hall);
      await hallBook(false);
      await walk(road);
      await address(false);
      await use('5');
      await expect(button(send)).toHaveCount(0);
      await enter(file);
      await expect(paper).toHaveAttribute('data-run-id', id!);
      await close();
    }
    await walk(hall);
    await hallBook(true);
    await walk(road);
    await postern();
  });

  await test.step('Carry both loans through the Threshold, then revisit the closed Hall', async () => {
    await walk(hall, 'Chain Ferry');
    await use('5');
    if (withoutGraphics) {
      for (const name of ['Check members', 'Read Po7', 'Send F1–F3']) await enter(name);
      await expect(panel).toContainText('200 Mb/s');
      await expect(panel).toContainText('3 of 3 marks received');
    }
    await enter('Optical ticket');
    await enter('Borrow meter');
    await expect(button('Return kit')).toBeEnabled();
    await close();
    await walk(canopy, 'Rooftop Aviary');
    await use('5');
    if (withoutGraphics) {
      for (const name of ['Read beacons', 'Check register', 'Read policy', 'Queue W1']) await enter(name);
      await expect(panel).toContainText('W1 stayed in the queue');
      await expect(panel.getByRole('table', { name: 'Current associations and authorization' })).toContainText('02:00:00:00:08:22');
    }
    await enter('Radio ticket');
    await enter('Borrow receiver');
    await expect(button('Return kit')).toBeEnabled();
    await close();
    await walk(bridge, 'District Dyers', exchange, foundry, customs);
    await returnToRift(true);
    await sites(false);
    await walk(hall);
    await hallBook(true);
    await walk(road);
    await postern();
  });

  const stored = await save();
  if (stored) {
    const run = stored.episodes.spec002.activeRun;
    expect(run.runId).toBe(id);
    expect(run.runId).toBe(dispatch?.runId);
    expect(run.choices['IC-B1']).toEqual(dispatch?.choices['IC-B1']);
    expect(run.choices['IC-B2']?.option).toBe(pin ? job.verdict : 'IC-E3');
    expect(run.completedQuestIds).toEqual([job.quest]);
    expect(run.issuedInventory).toEqual([{ itemId: 'spec002:ITEM-hearing-docket', quantity: 1 }]);
    expect(run.completedObjectiveIds).toEqual([1,2,3,4,5,6,7,8].map(n => 'spec002:O0' + n));
    const rows = run.journal.evidence;
    expect(new Set(rows.map(e => e.id)).size).toBe(rows.length);
    for (const ticket of [deck.X2, deck.X3]) {
      expect(rows.filter(e => e.profileId === ticket.profile)).toMatchObject([
        { stepId: 'issue', stale: false, fields: { ticket: ticket.id, run: id, access: 'guest-loan' } },
      ]);
    }
    expect(rows.filter(e => e.stepId === 'gateway-received')).toMatchObject(pin ? [
      { stale: false, fields: { runId: id, ingress: pin, status: stamp } },
    ] : []);
    expect(run.journal.assistance.filter(e => e.hintId === 'spec002:C11-jack-hint-1')).toHaveLength(1);
    await resume(road);
    await postern();
  }
  await test.step('C01 · retire the loans and ruling, keep the physical route and obligations', async () => {
    await sign(replay, 'Retire this run and replay from C01', ['8 city objectives', 'loans', end, 'Underworld']);
    await atCustoms();
    const fresh = await save();
    if (fresh && stored) {
      const { activeRun, archivedRuns } = fresh.episodes.spec002;
      const old = stored.episodes.spec002.activeRun;
      expect(activeRun.runId).not.toBe(id);
      expect(activeRun).toMatchObject({ roomId: deck.entry.arrival, choices: { 'IC-B1': null, 'IC-B2': null },
        completedObjectiveIds: [], completedQuestIds: [], issuedInventory: [], recruits: [],
        journal: { mapRoomIds: [deck.entry.arrival], evidence: [], assistance: [] } });
      expect(archivedRuns).toMatchObject([{ runId: id, choices: old.choices, journal: old.journal }]);
      expect(fresh.episodes.spec001).toEqual(stored.episodes.spec001);
      expect(fresh.outcomeHistory).toEqual(stored.outcomeHistory);
      await resume(customs);
    }
    await expect(button(replay)).toHaveCount(0);
    await walk(foundry);
    await expect(button('Walk to ' + exchange)).toBeDisabled();
    await walk(customs);
    await returnToRift(false);
    const archive = page.getByText('Earlier Iron City runs', { exact: true });
    await archive.press('Enter');
    const old = city.locator('details[open] article.city-epilogue');
    await expect(old).toHaveAttribute('data-run-id', id!);
    await expect(old).toContainText('Retired run 1');
    await expect(old).toContainText(end);
    await expect(old).toContainText(temporary ? 'borrowed installation' : 'permanent repair passed');
    await expect(city.locator('details[open]').filter({ has: page.locator('article.city-epilogue') })).toContainText('C11-jack-hint-1');
  });
  expect(mutations).toEqual(expected);
  expect(j.writes.map(w => w.mode)).toEqual(account ? Array(4).fill('manual') : []);
  if (withoutGraphics) {
    expect(textReturns).toBeGreaterThan(0);
    expect(reached.size, [...reached].join(', ')).toBe(12);
    expect([...refused].some(path => path.endsWith('.glb'))).toBe(true);
    expect([...refused].some(path => /\.(?:png|svg|webp)$/.test(path))).toBe(true);
  }
  const owner = await local.inspectCityOwner('github');
  expect(owner.counts).toMatchObject({ saves: account ? 1 : 0, dispatches: account ? 1 : 0, verdicts: account ? 1 : 0,
    city_operations: account ? 3 : 0, city_runs: account ? 2 : 0 });
}

test.setTimeout(180_000);
test('continuous graphics failure across all twelve rooms and both crossings, with a saved charter and replay', async ({ outcome }) => {
  await roam(outcome, 'copper', true, 'span-works', 'C3', true);
});
test('continuous graphics failure across all twelve rooms and both crossings, with a guest escort and replay', async ({ outcome }) => {
  await roam(outcome, 'fiber', false, 'courier-escort', 'C4', true);
});
for (const account of [false, true]) {
  for (const [branch, charter, pin] of [
    ['copper', 'span-works', 'C3'],
    ['fiber', 'courier-escort', 'C4'],
    ['radio', account ? 'courier-escort' : 'span-works', null],
  ] as const) {
    const title = [account ? 'account' : 'guest', branch, 'E03 → ' + (branch === 'copper' ? 'E01' : 'E02'),
      jobs[charter].crew, pin ? jobs[charter].verdict : 'IC-E3', 'backtracking and C01 replay'];
    test(title.join(' · '), async ({ outcome }) => roam(outcome, branch, account, charter, pin));
  }
}
