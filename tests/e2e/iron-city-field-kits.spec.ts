// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { resolve, sep } from 'node:path';
import { staticBuild } from './support/candidate-root';
import type { Page } from '@playwright/test';
import type { CampaignState, SaveSnapshotV1 } from '../../src/state/types';
import deck from '../fixtures/spec002/cross-realm.json' with { type: 'json' };
import { closeFrame, tabTo } from './support/adventure-controls';
import { dialog, expect, notesBefore, test, type OutcomeJourney } from './support/outcome-journey';

type Ticket = 'X2' | 'X3';
type Access = 'guest-loan' | 'local-station';
const tickets = ['X2', 'X3'] as const;
const plan = (ticket: Ticket, mode: Access) =>
  deck.optionalAccess.paths.find(path => path.ticket === ticket && path.mode === mode)!;
const sample = (ticket: Ticket, mode: Access) =>
  deck[ticket].snapshots.find(entry => entry.id === plan(ticket, mode).exercise)!;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const canopy = 'Spanning Tree Canopy';
const customs = 'Threshold Customs';
const exchange = 'Brass Address Exchange';
const rift = 'The Backhoe Rift';
const vault = 'The Prism Vault';
const storm = 'The Storm Observatory';
const well = 'The Skywell';
const balcony = 'The Iron Threshold';
const route = {
  X2: ['The Root Court', canopy, 'Chain Ferry'],
  X3: ['Rooftop Aviary'],
};
const trunk = ['Frame Foundry', exchange, 'District Dyers', 'Tagbridge'];

// Use the built game and the existing real loopback TLS/PHP service. The
// disposable profile owns the only identity. No injected adventure or receipt.
async function builtGame(j: OutcomeJourney) {
  await j.local.enableCampaignWrites();
  const build = staticBuild;
  const writes: string[] = [];
  await j.context.route('**/*', request => {
    const raw = request.request(), url = raw.url();
    if (!url.startsWith(j.local.url)) return request.abort();
    const path = new URL(url).pathname.slice(new URL(j.local.url).pathname.length);
    if (path.startsWith('api/v1/')) {
      if (raw.method() !== 'GET') writes.push(raw.method() + ' ' + path);
      return request.continue();
    }
    const file = resolve(build, path || 'index.html');
    return file.startsWith(build + sep) ? request.fulfill({ path: file }) : request.abort();
  });
  return writes;
}

async function satchel(j: OutcomeJourney) {
  await closeFrame(j.page);
  await j.click('Inventory');
  const items = dialog(j.page, 'Inventory').getByRole('list', { name: 'Inventory items' }).getByRole('listitem');
  await expect(items).toHaveCount(1);
  await expect(items.getByRole('heading')).toHaveText('Reusable inspection kit');
  await expect(items).toContainText('Quantity: 1');
  await j.click('Close Inventory');
  await j.click('Party');
  const party = dialog(j.page, 'Party');
  await expect(party).toContainText('Active allies: none (0/2)');
  await expect(party.getByRole('heading', { name: /Level [12]/ })).toHaveCount(0);
  await j.click('Close party');
  await j.expectNotes(notesBefore);
  await j.objective('Validate at R12', true);
}

function fieldTrip(j: OutcomeJourney, handover: string) {
  const { page } = j;
  const city = page.locator('.nq-city-visit');
  const panel = city.locator('dialog[open]');
  const press = (name: string) => button(page, name).press('Enter');
  const key = (value: string) => page.keyboard.press(value);
  const heading = (name: string) => expect(city.locator('h1')).toHaveText(name);
  const choose = (name: string, id: string) => panel.getByRole('combobox', { name, exact: true }).selectOption(id);
  const escape = async () => { await key('Escape'); await expect(panel).toHaveCount(0); };
  const use = async (target: string) => {
    await key('u');
    await key(target);
    await expect(panel).toBeVisible();
  };
  const walk = async (...rooms: string[]) => {
    for (const name of rooms) {
      if (await button(page, 'Exits').isVisible()) await press('Exits');
      await press('Walk to ' + name);
      await heading(name);
    }
  };
  async function cross() {
    await closeFrame(page);
    await j.click('Walk');
    await j.click('Walk to ' + customs);
    await heading(customs);
    await expect(city).toContainText(handover);
  }
  async function returnHome() {
    await walk(...trunk.slice(0, -1).reverse(), customs);
    await press('Walk back to the Iron Threshold');
    await expect(city).toBeHidden();
    await j.room(balcony);
    await satchel(j);
  }

  // Earn the two outward stamps. Free walking to C08 and C10 requires
  // neither a dispatch nor an additional city lesson.
  async function earnStamps(mode: 'text' | 'low') {
    await city.getByRole('combobox', { name: 'Scene' }).selectOption(mode);
    await city.getByRole('combobox', { name: 'Bench connection' }).selectOption('repaired');
    await press('Use selected connection');
    await key('u'); await key('3'); await key('l'); await key('4');
    await walk('Frame Foundry');
    for (const specimen of ['nicked twin', 'intact letter']) {
      await use('3'); await press('Send ' + specimen); await escape();
    }
    await key('l'); await key('5');
    await expect(panel).toContainText('O01 earned');
    await escape();
    await walk(exchange);
    await use('4');
    for (const [prediction, send] of [['p2 and p5', 'A to B'], ['p1 only', 'B to A'], ['p2 only', 'A to B']] as const) {
      await press('Predict ' + prediction);
      await press('Send ' + send);
    }
    await escape();
    await use('6');
    await choose('Slide in a plate', 'ageing');
    for (let step = 0; step < 3; step++) await press('Step register');
    await press('Destination row expired');
    await expect(panel).toContainText('Recorded');
    await escape();
    await use('5'); await press('Inspect reply'); await escape();
    await walk('District Dyers', 'Tagbridge');
  }

  async function sampleLight() {
    await press('Inspect pair');
    await press('Measure m2');
    await expect(page.locator('dialog[open]')).toContainText('-12 dBm · 2 dB margin · Reserve met');
  }
  async function samplePath() {
    await press('Inspect sightline');
    await expect(page.locator('dialog[open]')).toContainText('Settings match · path clear');
  }
  async function sampleRadio() {
    await press('Measure radio');
    await expect(page.locator('dialog[open]')).toContainText('-65 dBm signal · -85 dBm noise · SNR 20 dB');
  }
  async function instrument(name: string, action: () => Promise<void>) {
    await closeFrame(page);
    await press(name);
    await expect(dialog(page, name)).toBeVisible();
    await expect(button(page, 'File ticket')).toHaveCount(0);
    await action();
    await key('Escape');
    await expect(dialog(page, name)).toBeHidden();
    await expect(button(page, name)).toBeFocused();
    await expect(page.locator('dialog.field-loan')).toHaveCount(0);
    // Closing returns focus synchronously. Model the player moving on in
    // that same frame, before the browser delivers the queued close event.
    // No campaign or game controls are replaced in this check.
    const walkButton = button(page, 'Walk');
    await expect(walkButton).toBeEnabled();
    const next = await walkButton.elementHandle();
    await press(name);
    const loanWindow = dialog(page, name);
    await expect(loanWindow).toBeVisible();
    const dismiss = loanWindow.getByRole('button', { name: 'Close', exact: true });
    await expect(dismiss).toBeVisible();
    await dismiss.evaluate((close, destination) => {
      (close as HTMLButtonElement).click();
      (destination as HTMLElement).focus();
    }, next);
    await expect(page.locator('dialog.field-loan')).toHaveCount(0);
    await expect(walkButton).toBeFocused();
    await next.dispose();
  }
  async function field(id: Ticket) {
    await j.walk(rift, 'Return toward preparation');
    if (id === 'X2') {
      await j.walk(vault);
      await expect(button(page, 'Aviary receiver')).toHaveCount(0);
      await instrument('Ferry meter', sampleLight);
    } else {
      await j.walk(storm);
      await instrument('Aviary receiver', async () => {
        await expect(dialog(page, 'Aviary receiver')).toContainText('Visit the Skywell first');
        await expect(button(page, 'Measure radio')).toHaveCount(0);
      });
      await j.walk(well);
      await expect(button(page, 'Ferry meter')).toHaveCount(0);
      await instrument('Aviary receiver', samplePath);
      await j.walk(storm);
      await instrument('Aviary receiver', sampleRadio);
    }
    await j.walk(rift);
    await j.walk(balcony, 'Walk to the validation balcony');
    await closeFrame(page);
  }

  async function issue(id: Ticket, mode: Access) {
    const optical = id === 'X2';
    const borrow = optical ? 'Borrow meter' : 'Borrow receiver';
    const local = optical ? 'Use ferry bench' : 'Use rooftop bench';
    await expect(button(page, borrow)).toBeEnabled();
    await expect(button(page, local)).toBeEnabled();
    await choose(optical ? 'Gangway setup' : 'Radio setup', sample(id, mode).id);
    if (mode === 'local-station') {
      await press(local);
      if (optical) await sampleLight();
      else { await samplePath(); await sampleRadio(); }
      return;
    }
    // Abandon the first issue. The new slip must start empty even after a
    // successful bench trial at exactly the same physical settings.
    await press(borrow);
    await press('Return kit');
    await press(borrow);
    await expect(panel).toContainText(optical ? 'Prism Vault · Loan kit' : 'Portable RF survey kit · on loan');
    for (const name of ['Inspect pair', 'Inspect sightline', 'Read Po7 and send F2', 'Check association', 'File ticket']) {
      await expect(button(page, name)).toHaveCount(0);
    }
  }
  async function file(id: Ticket, mode: Access) {
    const optical = id === 'X2';
    const result = sample(id, mode).expected;
    await expect(button(page, 'File ticket')).toHaveCount(0);
    if (optical) {
      await expect(panel).toContainText('2 dB margin · Reserve met');
      await press('Read Po7 and send F2');
      await expect(panel).toContainText('Po7 up · Carrying m1 + m2');
      await expect(panel).toContainText('F2 · Dock m2');
    } else {
      await expect(panel).toContainText('SNR 20 dB');
      await press('Check association');
      await expect(panel).toContainText('Swift associated and authorized');
      await expect(button(page, 'File ticket')).toHaveCount(0);
      await press('Read VLAN and send W1');
      await expect(panel).toContainText('West AP acknowledged W1');
      await expect(panel).toContainText('W1 tagged VLAN 20');
    }
    await expect(panel).toContainText(result.receipt!);
    const question = optical ? 'Maintenance finding' : 'Wireless finding';
    await choose(question, optical ? 'degraded-member-excluded' : 'wrong-wlan-mapping');
    await press('File ticket');
    await expect(panel).toContainText(optical ? 'then try again' : 'Did W1 arrive at the desk?');
    await choose(question, result.ticket);
    await tabTo(page, button(page, 'File ticket'));
    await key('Enter');
    await expect(panel).toContainText(optical ? 'Filed · Both gangways cleared.' : 'X3 · Local delivery confirmed');
    await expect(button(page, 'File ticket')).toHaveCount(0);
    await press(optical && mode === 'local-station' ? 'Leave bench' : 'Return kit');
    await expect(panel).toContainText(optical ? 'Ticket closed.' : 'Kit returned.');
  }
  async function log(id: Ticket, mode: Access) {
    const optical = id === 'X2';
    const { l1Rooms, l2Room } = plan(id, mode);
    const { tick } = sample(id, mode);
    await press('Notebook');
    const record = panel.locator('details').filter({ hasText: optical
      ? mode === 'guest-loan' ? 'Prism Vault loan' : 'Local ferry bench'
      : mode === 'guest-loan' ? ' · loan' : ' · bench'
    }).filter({ hasText: optical ? 'Filed · Both carrying' : 'local-delivery' });
    await expect(record).toHaveCount(1);
    await record.locator('summary').first().press('Enter');
    for (const [step, room] of [l1Rooms[0]!, l1Rooms.at(-1)!, l2Room, l2Room, l2Room].entries()) {
      await expect(record).toContainText(room.slice(-3) + ' · tick ' + (tick + step + 1));
    }
    await expect(record).toContainText('Ticket closed · take fresh readings');
    await escape();
  }
  async function station(id: Ticket, mode: Access, take: boolean) {
    await walk(...route[id]);
    await use('5');
    await press(id === 'X2' ? 'Optical ticket' : 'Radio ticket');
    if (take) await issue(id, mode);
    if (!take || mode === 'local-station') await file(id, mode);
    await escape();
    if (!take || mode === 'local-station') await log(id, mode);
    await walk(...route[id].slice(0, -1).reverse(), 'Tagbridge');
  }
  return { cross, earnStamps, station, returnHome, field, walk };
}

async function saveCity(j: OutcomeJourney, revision: number, before: SaveSnapshotV1, modes: Access[]) {
  const { page } = j;
  expect(j.writes).toHaveLength(revision - 1);
  await j.click('Save');
  await j.click('Replace With This Adventure');
  await j.click('Confirm replacement');
  await expect(dialog(page, 'Replace the server save?')).toBeHidden();
  await expect.poll(async () => (await j.local.inspectSlot())?.revision).toBe(revision);
  const slot = (await j.local.inspectSlot())!;
  const saved: CampaignState = JSON.parse(slot.raw);
  expect(saved.saveSchemaVersion).toBe(2);
  expect(saved.adventureId).toBe(before.adventureId);
  expect(saved.player).toMatchObject({ inventory: before.world.inventory, recruits: [], activeAllyIds: [] });
  expect(saved.outcomeHistory).toEqual(before.outcomeHistory.map(event => ({ episodeId: 'spec001', event })));
  for (const key of ['route', 'completedObjectiveIds', 'completedQuestIds', 'achievementIds', 'dialogueEffectIds'] as const) {
    expect(saved.episodes.spec001[key]).toEqual(before.world[key]);
  }
  expect(saved.notebook.personalNotes).toBe(before.notebook.personalNotes);
  expect(saved.notebook.hypotheses).toEqual(before.notebook.hypotheses);
  expect(saved.notebook.factIds).toEqual(expect.arrayContaining([...before.notebook.factIds]));
  const visits = saved.notebook.mapRoomIds;
  if (modes.includes('guest-loan')) {
    expect(visits).toEqual(expect.arrayContaining([...before.notebook.mapRoomIds, 'spec001:R06', 'spec001:R07', 'spec001:R08']));
  } else expect(visits).toEqual(before.notebook.mapRoomIds);
  const run = saved.episodes.spec002.activeRun;
  expect(run.roomId).toBe('spec002:C06');
  expect(run.choices).toEqual({ 'IC-B1': null, 'IC-B2': null });
  expect(run.completedObjectiveIds).toEqual(['spec002:O01', 'spec002:O02']);
  expect([...run.completedQuestIds].sort()).toEqual(['spec002:X2', 'spec002:X3']);
  expect(run.issuedInventory).toEqual([]);
  expect(run.recruits).toEqual([]);
  for (const id of tickets) {
    const rows = run.journal.evidence.filter(entry => entry.profileId === deck[id].profile);
    expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
    const slips = modes.flatMap<{ mode: Access; count: number }>(mode => mode === 'guest-loan'
      ? [{ mode, count: 1 }, { mode, count: 6 }] : [{ mode, count: 6 }]);
    const issues = rows.filter(row => row.stepId === 'issue');
    expect(issues).toHaveLength(slips.length);
    expect(rows).toHaveLength(slips.reduce((n, slip) => n + slip.count, 0));
    for (const [i, issue] of issues.entries()) {
      const { mode, count } = slips[i]!;
      const { l1Rooms, issueAt, l2Room } = plan(id, mode);
      const { revision: configurationRevision, tick, expected, id: setup } = sample(id, mode);
      const series = rows.filter(row => row.fields['issued'] === issue.id);
      const rooms = [issueAt, l1Rooms[0], l1Rooms.at(-1), l2Room, l2Room, l2Room];
      const steps = id === 'X2' ? ['issue', 'inspect-pair', 'measure-m2', 'read-Po7', 'send-F2', 'file']
        : ['issue', 'inspect-path', 'measure-radio', 'read-register', 'send-W1', 'file'];
      expect(series.map(row => row.stepId)).toEqual(steps.slice(0, count));
      for (const [step, row] of series.entries()) {
        expect(row).toMatchObject({ roomId: rooms[step], configurationRevision, tick: tick + step,
          attempt: issue.attempt, stale: true, staleReason: 'Ticket closed · take fresh readings on the next visit.',
          fields: { access: mode, snapshot: setup, ticket: deck[id].id, run: run.runId } });
      }
      if (series.length === 1) continue;
      const physical = id === 'X2' ? deck.physicalReadings['optical-boundary'] : deck.physicalReadings['rf-boundary'];
      expect(series[2]!.fields).toMatchObject(physical.expected);
      expect(series[3]!.result).toBe(id === 'X2' ? 'eligible' : 'current-admitted');
      expect(series[4]!.fields['receipt']).toBe(expected.receipt);
      expect(series[5]!.result).toBe(expected.ticket);
    }
  }
  await closeFrame(page);
  await page.reload();
  await expect(button(page, 'Continue')).toHaveAttribute('aria-disabled', 'false');
  await j.click('Continue');
  await expect(page.locator('.nq-city-visit h1')).toHaveText('Tagbridge');
  expect((await j.local.inspectSlot())!.raw).toBe(slot.raw);
}

test.setTimeout(180_000);
for (const branch of ['copper', 'fiber', 'radio'] as const) {
  for (const { id, carryCaveats } of deck.entry.eligibleOutcomes) {
    for (const account of [false, true]) {
      const player = account ? 'account' : 'guest';
      const permanent = id === 'E01';
      const duration = permanent ? 'permanent' : 'temporary';
      const first = permanent === account ? 'guest-loan' : 'local-station';
      test(`${player} · ${branch} ${id} · both field tickets, ${first} first`, async ({ outcome: j }) => {
        const writes = await builtGame(j);
        await j.prepare(branch, account, true);
        await j.choosePlan(branch, duration);
        await j.execute();
        await j.validate(duration);
        const ending = dialog(j.page, permanent ? 'The Steady Light' : 'The Borrowed Dawn');
        await ending.getByRole('button', { name: 'Continue', exact: true }).press('Enter');
        await expect(ending).toBeHidden();
        await satchel(j);
        const before = account ? (await j.save(true)).snapshot : null;
        if (before) {
          expect(before.world).toMatchObject({ route: branch, recruits: [], activeAllyIds: [],
            inventory: [{ itemId: 'spec001:ITEM-inspection-kit', quantity: 1 }], completedQuestIds: [] });
          expect(before.outcomeHistory).toMatchObject([{ route: branch, outcome: id, caveatIds: carryCaveats }]);
        }
        const handover = 'Underworld handover · ' + branch + ' · ' + id + '. ' +
          (permanent ? 'The permanent repair passed' : 'The borrowed installation still needs a permanent replacement');
        const trip = fieldTrip(j, handover);
        await trip.cross();
        await trip.earnStamps(account ? 'low' : 'text');

        const order = permanent ? [...tickets] : [...tickets].reverse();
        const completed: Access[] = [];
        const modes: Access[] = first === 'guest-loan' ? ['guest-loan', 'local-station'] : ['local-station', 'guest-loan'];
        for (const mode of modes) {
          await test.step(mode, async () => {
            for (const ticket of order) await trip.station(ticket, mode, true);
            if (mode === 'guest-loan') {
              // Carry both kits at once. A second issue or a trip with the
              // other tool must not consume the first ticket's observations.
              await trip.returnHome();
              for (const ticket of order) await trip.field(ticket);
              await trip.cross();
              await trip.walk(...trunk);
              for (const ticket of [...order].reverse()) await trip.station(ticket, mode, false);
            }
            completed.push(mode);
            if (before) await saveCity(j, completed.length + 1, before, completed);
          });
        }
        await trip.returnHome();
        expect(writes).toEqual(account ? Array(3).fill('PUT api/v1/save') : []);
        expect(j.writes.map(write => write.mode)).toEqual(account ? Array(3).fill('manual') : []);
        expect((await j.local.inspectAccount()).saves).toBe(account ? 1 : 0);
      });
    }
  }
}
