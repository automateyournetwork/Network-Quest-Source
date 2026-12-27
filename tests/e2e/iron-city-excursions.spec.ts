// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Page } from '@playwright/test';
import type { CharacterId } from '../../src/domain/types';
import type { CampaignState } from '../../src/state/types';
import { button, expect, test, type CityGame } from './support/city-entry';
import { cityControls } from './support/iron-city-endings';
import guards from '../fixtures/spec002/discovery-guards.json' with { type: 'json' };
import trunks from '../fixtures/spec002/vlan-trunks.json' with { type: 'json' };
import full from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };

// T148. Every excursion is optional and every one starts from the authored
// safe entry to its room with only the mandatory objectives already earned.
// Each journey drives native controls, then reads the committed slot to prove
// the excursion neither opened nor closed a mandatory objective, and that a
// skipped one leaves no quest, recruit or achievement behind.

const objectives = (g: CampaignState) => g.episodes.spec002.activeRun.completedObjectiveIds;
const chip = (page: Page) => page.locator('.nq-city-visit').getByRole('button', { name: /^O0\d · / });

// The unaltered quest the Bellringer posts. Each answer follows from the
// supplied advertisement lifetimes: LLDP leaf 40 s + 30 s, CDP bell 50 s + 40 s,
// old LLDP bell 10 s + 30 s, at the time named on each slip.
const parcels = [
  { slip: '1', expired: 'none', local: 'brass-2', remote: 'leaf-7' },
  { slip: '2', expired: 'brass-2', hold: true },
  { slip: '3', expired: 'brass-6', local: 'brass-3', remote: 'bell-5' },
  { slip: '4', expired: 'brass-3', hold: true },
  { slip: '5', expired: 'none', hold: true },
] as const;

async function deliver(page: Page) {
  const desk = page.locator('dialog[open]');
  await expect(desk).toContainText('Optional · Five lost parcels');
  for (const parcel of parcels) {
    await desk.getByLabel('Delivery slip').selectOption({ index: Number(parcel.slip) - 1 });
    await desk.getByLabel('Expired lead').selectOption(parcel.expired);
    if ('hold' in parcel) {
      await desk.getByLabel('Exchange port').selectOption('hold');
      await desk.getByLabel('Reason to hold').selectOption('insufficient-evidence');
    } else {
      await desk.getByLabel('Exchange port').selectOption(parcel.local);
      await desk.getByLabel('Neighbor port').selectOption(parcel.remote);
    }
    await desk.getByRole('button', { name: 'Stamp slip', exact: true }).press('Enter');
    await expect(desk).toContainText('✓ Stamped');
  }
  await expect(desk).toContainText('5 of 5 stamped');
  await expect(desk).toContainText('All five sorted');
}

async function openExchange(city: CityGame, completed: number) {
  await city.open({ room: 3, completed });
  await expect(button(city.page, 'Neighbor delivery')).toBeVisible();
}

test('neighbor delivery: wrong stamps, an abandoned desk and five correct parcels never touch O02', async ({ city }) => {
  const { page } = city;
  await openExchange(city, 1);
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  await expect(button(page, 'Walk to The Seal’s Quay')).toBeDisabled();
  await button(page, 'Neighbor delivery').press('Enter');
  const desk = page.locator('dialog[open]');
  await desk.getByLabel('Exchange port').selectOption('brass-3');
  await desk.getByLabel('Neighbor port').selectOption('bell-5');
  await desk.getByRole('button', { name: 'Stamp slip', exact: true }).press('Enter');
  await expect(desk).toContainText('Try again');
  await expect(desk).toContainText('0 of 5 stamped');
  await page.keyboard.press('Escape');
  await expect(desk).toHaveCount(0);
  await expect(button(page, 'Neighbor delivery')).toBeFocused();
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  expect(city.writes).toEqual([]);

  await button(page, 'Neighbor delivery').press('Enter');
  await deliver(page);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Neighbor delivery')).toBeFocused();
  async function deliveryLog() {
    // Every level now has a Notebook. Wait for the restored Exchange before opening it.
    const exchange = page.locator('.nq-city-visit');
    await expect(exchange.getByRole('heading', { name: 'Brass Address Exchange' })).toBeVisible();
    await exchange.getByRole('button', { name: 'Notebook', exact: true }).press('Enter');
    const notes = page.getByRole('region', { name: 'Delivery notes', exact: true });
    await expect(notes).toContainText('Optional · 5 of 5 stamped');
    const receipts = await notes.locator('p').filter({ hasText: / at \d+ s\./ }).allTextContents();
    expect(new Set(receipts).size).toBe(5);
    await page.keyboard.press('Escape');
    return receipts;
  }
  const before = await deliveryLog();
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  await expect(button(page, 'Walk to The Seal’s Quay')).toBeDisabled();
  await expect(button(page, 'Walk to District Dyers')).toBeDisabled();

  const saved = await city.save();
  expect(objectives(saved)).toEqual(['spec002:O01']);
  expect(saved.episodes.spec002.activeRun.recruits).toEqual([]);
  expect(saved.episodes.spec002.activeRun.choices).toEqual({ 'IC-B1': null, 'IC-B2': null });
  // The optional ticket is recorded as its own quest and nothing else.
  expect(saved.episodes.spec002.activeRun.completedQuestIds).toEqual(['spec002:QUEST-neighbor-delivery']);
  expect(saved.episodes.spec002.activeRun.achievementIds).toEqual([]);
  const slot = await city.slot();
  await page.reload();
  await expect(button(page, 'Continue')).toHaveAttribute('aria-disabled', 'false');
  await button(page, 'Continue').press('Enter');
  expect(await deliveryLog()).toEqual(before);
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  await expect(button(page, 'Walk to The Seal’s Quay')).toBeDisabled();
  await expect(button(page, 'Walk to District Dyers')).toBeDisabled();
  expect(await city.slot()).toBe(slot);
  expect(city.writes).toEqual(['PUT api/v1/save']);
});

// Every excursion remains available but never gates the lesson. Earn O02
// without touching the desk, the practice or the book, then leave.
test('skipping every optional control at the Exchange still earns O02 and opens both districts', async ({ city }) => {
  const { page } = city;
  await openExchange(city, 1);
  await expect(button(page, 'Stamp Sort')).toHaveAccessibleDescription('Optional practice. No story credit.');
  const c = cityControls({ page } as never);
  const { enter, use, close, panel } = c;
  const pick = (name: string, value: string) => panel.getByRole('combobox', { name, exact: true }).selectOption(value);
  await use('4');
  for (const [ports, direction] of [['p2 and p5', 'A to B'], ['p1 only', 'B to A'], ['p2 only', 'A to B']]) {
    await enter('Predict ' + ports);
    await enter('Send ' + direction);
    await expect(panel.getByRole('status', { name: 'Prediction result' })).toContainText('Correct prediction');
  }
  await close();
  await use('6');
  await pick('Slide in a plate', 'ageing');
  for (let i = 0; i < 3; i++) await enter('Step register');
  await enter('Destination row expired');
  await expect(panel).toContainText('Recorded');
  await close();
  await expect(button(page, 'Walk to The Seal’s Quay')).toBeDisabled();
  await use('5');
  await enter('Inspect reply');
  await close();
  await expect(button(page, 'Walk to The Seal’s Quay')).toBeEnabled();
  await expect(button(page, 'Walk to District Dyers')).toBeEnabled();
  const saved = await city.save();
  const run = saved.episodes.spec002.activeRun;
  expect(objectives(saved)).toEqual(['spec002:O01', 'spec002:O02']);
  expect(run.completedQuestIds).toEqual([]);
  expect(run.recruits).toEqual([]);
  expect(run.achievementIds).toEqual([]);
  expect(run.journal.factIds).toEqual(expect.not.arrayContaining(['spec002:FACT-met-ledger-moth']));
});

// Stamp Sort sorts four addresses by their first octet. The class is derived
// from the displayed hexadecimal, not from the authored answer.
function addressClass(first: string) {
  const octet = parseInt(first, 16);
  if (octet & 1) return octet === 0xff ? 'Broadcast' : 'Multicast';
  return octet & 2 ? 'Local individual' : 'Universal individual';
}

test('Stamp Sort teaches, retries and exits without story credit', async ({ city }) => {
  const { page } = city;
  await openExchange(city, 1);
  await button(page, 'Stamp Sort').press('Enter');
  const tray = page.getByRole('dialog', { name: 'Stamp Sort', exact: true });
  await expect(tray).toBeVisible();
  const octet = async () => (await tray.getByText(/^First octet · /).innerText()).replace(/^First octet · /, '').replace(/ in hex$/, '');
  const wrong = addressClass(await octet()) === 'Broadcast' ? 'Multicast' : 'Broadcast';
  await tray.getByRole('button', { name: wrong, exact: true }).press('Enter');
  await expect(tray).toContainText('Try again');
  await tray.getByRole('button', { name: 'Retry', exact: true }).press('Enter');
  for (let turn = 0; turn < 4; turn++) {
    await expect(tray).toContainText('Untimed · ' + (turn + 1) + ' of 4');
    await tray.getByRole('button', { name: addressClass(await octet()), exact: true }).press('Enter');
    await expect(tray).toContainText(turn === 3 ? 'Practice complete' : 'Matched');
    await tray.getByRole('button', { name: turn === 3 ? 'Play again' : 'Next', exact: true }).press('Enter');
  }
  await tray.getByRole('button', { name: 'Exit practice', exact: true }).press('Enter');
  await expect(tray).toHaveCount(0);
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  expect(objectives(await city.save())).toEqual(['spec002:O01']);
});

test('Tag Loom answers a wrong prediction, retries and exits without story credit', async ({ city }) => {
  const { page } = city;
  await city.open({ room: 6, completed: 3 });
  await expect(button(page, 'Tag Loom')).toHaveAccessibleDescription('Optional practice. No story credit.');
  await button(page, 'Tag Loom').press('Enter');
  const tray = page.getByRole('dialog', { name: 'Tag Loom', exact: true });
  await expect(tray).toContainText('Untimed · 1 of 5');
  // The shuttle waits until every wire is predicted. Predict until the loom disagrees.
  const send = tray.getByRole('button', { name: 'Send shuttle', exact: true });
  await expect(send).toBeDisabled();
  const wires = ['West access', 'Trunk', 'East access'].map(name => tray.locator('label', { hasText: name }).locator('select'));
  const values = (await wires[0]!.locator('option').evaluateAll(list => list.map(o => (o as HTMLOptionElement).value))).filter(Boolean);
  expect(values.length).toBeGreaterThan(1);
  for (const [i, value] of values.entries()) {
    for (const wire of wires) await wire.selectOption(value);
    await send.press('Enter');
    const outcome = await tray.getByText(/^(Matched|Try again)$/).first().innerText();
    if (outcome === 'Try again') break;
    expect(i).toBeLessThan(values.length - 1);
    await tray.getByRole('button', { name: 'Next', exact: true }).press('Enter');
    await tray.getByRole('button', { name: 'Exit practice', exact: true }).press('Enter');
    await button(page, 'Tag Loom').press('Enter');
  }
  await expect(tray).toContainText('Try again');
  await tray.getByRole('button', { name: 'Retry', exact: true }).press('Enter');
  await expect(tray).toContainText('Untimed · 1 of 5');
  await page.keyboard.press('Escape');
  await expect(tray).toHaveCount(0);
  await expect(button(page, 'Walk to The Root Court')).toBeEnabled();
  expect(objectives(await city.save())).toEqual(['spec002:O01', 'spec002:O02', 'spec002:O03']);
});

test('Leaf Choir orders both verses by trial and error, then exits without story credit', async ({ city }) => {
  const { page } = city;
  await city.open({ room: 7, completed: 4 });
  await expect(button(page, 'Leaf Choir')).toHaveAccessibleDescription('Optional practice. No story credit.');
  await button(page, 'Leaf Choir').press('Enter');
  const tray = page.getByRole('dialog', { name: 'Leaf Choir', exact: true });
  let wrong = 0;
  for (const verse of [1, 2]) {
    await expect(tray).toContainText('Untimed · ' + verse + ' of 2');
    const choices = tray.locator('.practice-choices button');
    const labels = await choices.allInnerTexts();
    expect(labels.length).toBeGreaterThan(1);
    for (const label of labels) {
      await tray.getByRole('button', { name: label, exact: true }).press('Enter');
      const matched = await tray.getByText(/^(Matched|Practice complete)$/).count();
      if (matched) break;
      wrong++;
      await expect(tray).toContainText('Try again');
      await tray.getByRole('button', { name: 'Retry', exact: true }).press('Enter');
    }
    await expect(tray).toContainText(verse === 2 ? 'Practice complete' : 'Matched');
    if (verse === 1) await tray.getByRole('button', { name: 'Next', exact: true }).press('Enter');
  }
  expect(wrong).toBeGreaterThanOrEqual(0);
  await tray.getByRole('button', { name: 'Exit practice', exact: true }).press('Enter');
  await expect(tray).toHaveCount(0);
  expect(objectives(await city.save())).toEqual(['spec002:O01', 'spec002:O02', 'spec002:O03', 'spec002:O04']);
});

test('the protection desk can be refused, abandoned or filed without touching the verdict path', async ({ city }) => {
  const { page } = city;
  // C11 with the Span Works dispatch and its signed work order, before any verdict.
  await city.open({ room: 11, completed: 6, mutate: run => {
    const signed = structuredClone(full.episodes.spec002.activeRun);
    Object.assign(run, { choices: { ...signed.choices, 'IC-B2': null }, completedQuestIds: signed.completedQuestIds,
      issuedInventory: signed.issuedInventory, dialogueEffectIds: signed.dialogueEffectIds });
    run.journal = signed.journal;
  } });
  const order = button(page, 'Inspect order · Install the replacement span');
  await expect(order).toBeVisible();
  await expect(button(page, 'Protection desk')).toBeVisible();
  await button(page, 'Protection desk').press('Enter');
  const desk = page.locator('dialog[open]');
  await expect(desk).toContainText('Optional');
  await desk.getByRole('button', { name: 'File finding', exact: true }).press('Enter');
  await expect(desk).toContainText('Try again');
  await expect(desk).toContainText('0 of ');
  // Retrying has no penalty. Find the first case's three-part finding by trial.
  const [a, b, c] = ['Port security', '802.1X data', 'Person known?'].map(name => desk.getByLabel(name, { exact: true }));
  const options = async (select: typeof a) => (await select!.locator('option').evaluateAll(list => list.map(o => (o as HTMLOptionElement).value))).filter(Boolean);
  let filed = false, tries = 0;
  search: for (const x of await options(a)) for (const y of await options(b)) for (const z of await options(c)) {
    await a!.selectOption(x); await b!.selectOption(y); await c!.selectOption(z);
    tries++;
    await desk.getByRole('button', { name: 'File finding', exact: true }).press('Enter');
    if (await desk.getByText(/✓ Filed/).count()) { filed = true; break search; }
  }
  expect(filed).toBe(true);
  expect(tries).toBeLessThanOrEqual(27);
  await page.keyboard.press('Escape');
  await expect(desk).toHaveCount(0);
  await expect(button(page, 'Protection desk')).toBeFocused();
  await expect(order).toBeEnabled();
  const saved = await city.save();
  const run = saved.episodes.spec002.activeRun;
  expect(objectives(saved)).toEqual(full.episodes.spec002.activeRun.completedObjectiveIds.slice(0, 6));
  expect(run.choices['IC-B2']).toBeNull();
  expect(run.recruits).toEqual([]);
});

const book = (page: Page) => page.getByRole('dialog', { name: 'Compendium', exact: true });
async function meet(page: Page, name: string) {
  await button(page, 'Compendium').press('Enter');
  const pages = book(page);
  await expect(pages).toBeVisible();
  await pages.getByRole('combobox').first().selectOption({ label: name + ' · here' });
  return pages;
}

const MOTH = 'spec002:CHAR-ledger-moth' as CharacterId, SEAL = 'spec002:CHAR-arp-seal' as CharacterId;

test('the Ledger Moth is met, recruited, carried and upgraded from the moved entry alone', async ({ city }) => {
  const { page } = city;
  await openExchange(city, 1);
  const c = cityControls({ page } as never);
  const plate = () => c.panel.getByRole('combobox', { name: 'Slide in a plate', exact: true }).selectOption({ label: 'B changes platforms' });
  // No Seal, no O02, no dispatch: only the observed moved entry.
  let pages = await meet(page, 'Ledger Moth');
  await expect(pages.getByRole('button', { name: 'Invite Ledger Moth', exact: true })).toHaveCount(0);
  await pages.getByRole('button', { name: 'Talk to Ledger Moth', exact: true }).press('Enter');
  await expect(pages.getByRole('button', { name: 'Invite Ledger Moth', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await c.use('6');
  await plate();
  for (let i = 0; i < 2; i++) await c.enter('Step register');
  await c.close();
  pages = await meet(page, 'Ledger Moth');
  await pages.getByRole('button', { name: 'Invite Ledger Moth', exact: true }).press('Enter');
  await expect(pages).toContainText('Ledger Moth joined your party');
  // The Underworld pair already hold both travelling places. Rest one first.
  await expect(pages).toContainText('Ledger Moth · level 1 · resting');
  await pages.getByRole('button', { name: 'Travel with Ledger Moth', exact: true }).press('Enter');
  await expect(pages).toContainText('Ledger Moth · level 1 · travelling');
  await pages.getByRole('button', { name: 'Bookmark tables', exact: true }).press('Enter');
  await expect(pages).toContainText('Two silk threads');
  await pages.getByRole('button', { name: 'Open bookmarks', exact: true }).press('Enter');
  await expect(pages).toContainText('Bookmarked tables');
  // The same evidence is readable without the recruit: the book is a lens, not a gate.
  await pages.getByRole('button', { name: 'Solo evidence', exact: true }).press('Enter');
  await expect(pages.getByRole('button', { name: 'Upgrade Ledger Moth', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  await c.use('6');
  await c.enter('Step register');
  await c.enter('Step register');
  await c.close();
  pages = await meet(page, 'Ledger Moth');
  await pages.getByRole('button', { name: 'Upgrade Ledger Moth', exact: true }).press('Enter');
  await expect(pages).toContainText('Ledger Moth learned Align rows.');
  await pages.getByRole('button', { name: 'Align rows', exact: true }).press('Enter');
  await expect(pages).toContainText('Rows aligned by VLAN and MAC');
  await page.keyboard.press('Escape');
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  await expect(button(page, 'Walk to The Seal’s Quay')).toBeDisabled();
  const saved = await city.save();
  const run = saved.episodes.spec002.activeRun;
  expect(objectives(saved)).toEqual(['spec002:O01']);
  expect(run.recruits).toMatchObject([{ characterId: MOTH, level: 2, abilityIds: ['spec002:ABILITY-compare-rows'] }]);
  expect(saved.player.activeAllyIds).toContain(MOTH);
  expect(run.recruits.some(r => r.characterId === SEAL)).toBe(false);
  expect(run.completedQuestIds).toEqual([]);
});

test('the ARP Seal joins after O03, annotates a mapping and learns the transfer comparison without the Moth', async ({ city }) => {
  const { page } = city;
  await city.open({ room: 4, completed: 2 });
  const c = cityControls({ page } as never);
  const { enter, panel, close } = c;
  const pick = (name: string, value: string) => panel.getByRole('combobox', { name, exact: true }).selectOption(value);
  const peer = '00:00:5e:00:53:0b', gateway = '00:00:5e:00:53:01';
  // Before O03 the Seal may be met but cannot be invited.
  let pages = await meet(page, 'ARP Seal');
  await pages.getByRole('button', { name: 'Talk to ARP Seal', exact: true }).press('Enter');
  await expect(pages.getByRole('button', { name: 'Invite ARP Seal', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  async function file(letter: string, trial: string, mac: string, ip: string, receiver: string, arp: boolean) {
    await pick('Letter', letter);
    await pick('Trial', trial);
    await enter('Load letter');
    if (arp) {
      await pick('Request Ethernet destination', 'ff:ff:ff:ff:ff:ff');
      await pick('ARP target IPv4', '192.0.2.1');
      await enter('Send request');
      await enter('Listen for reply');
      await expect(panel).toContainText(gateway);
    }
    await pick('Envelope destination MAC', mac);
    await pick('Packet destination IPv4', ip);
    await enter('Stamp and send');
    await pick('Who received the IPv4 letter?', receiver);
    await enter('File receipt');
  }
  await c.use('5');
  await file('peer', 'hit', peer, '192.0.2.20', 'peer', false);
  await enter('Next letter');
  await file('remote', 'miss', gateway, '198.51.100.7', 'gateway', true);
  await expect(panel).toContainText('stamp earned');
  await close();

  pages = await meet(page, 'ARP Seal');
  await pages.getByRole('button', { name: 'Invite ARP Seal', exact: true }).press('Enter');
  await expect(pages).toContainText('ARP Seal joined your party');
  await pages.getByRole('button', { name: 'Travel with ARP Seal', exact: true }).press('Enter');
  await expect(pages).toContainText('ARP Seal · level 1 · travelling');
  await pages.getByRole('button', { name: 'Annotate mapping', exact: true }).press('Enter');
  await expect(pages).toContainText('Seal’s annotation');
  await expect(pages.getByRole('button', { name: 'Upgrade ARP Seal', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // The second lesson is the transfer case: a third destination through the same gateway.
  await c.use('5');
  await enter('Next letter');
  await file('alternate', 'hit', gateway, '203.0.113.42', 'gateway', false);
  await close();
  pages = await meet(page, 'ARP Seal');
  await pages.getByRole('button', { name: 'Upgrade ARP Seal', exact: true }).press('Enter');
  await expect(pages).toContainText('ARP Seal learned Compare neighbours.');
  await pages.getByRole('button', { name: 'Compare neighbours', exact: true }).press('Enter');
  await page.keyboard.press('Escape');

  const saved = await city.save();
  const run = saved.episodes.spec002.activeRun;
  expect(objectives(saved)).toEqual(['spec002:O01', 'spec002:O02', 'spec002:O03']);
  expect(run.recruits).toMatchObject([{ characterId: SEAL, level: 2 }]);
  expect(run.recruits.some(r => r.characterId === MOTH)).toBe(false);
  expect(saved.player.activeAllyIds).toContain(SEAL);
  expect(run.completedQuestIds).toEqual([]);
});

// Spec006 · F19. Predictions come from the reviewed independent wire traces,
// never the renderer or the runtime grader. The text route must be sufficient.
test('five Tag Loom crossings are playable from the three text predictions without objective credit', async ({ city }) => {
  test.setTimeout(90_000);
  const { page } = city;
  await city.open({ room: 6, completed: 3, noWebGL: true, fail: /\.(?:glb|webp|png|svg|mp3)$/ });
  await button(page, 'Tag Loom').press('Enter');
  const tray = page.getByRole('dialog', { name: 'Tag Loom', exact: true });
  const cases = ['allowed-20', 'omitted-at-receiver', 'omitted-20', 'still-allowed-10', 'native-99'];
  const label = (wire?: string) => wire?.replace('tag', '') ?? 'none';
  for (const [i, id] of cases.entries()) {
    const record = trunks.cases.find(c => c.id === id)!;
    const expected = [record.send!.wire, label(record.hops![1]?.wire),
      label(Object.values<string>(record.hops![1]?.tx ?? {})[0])];
    await expect(tray).toContainText('Untimed · ' + (i + 1) + ' of 5');
    await expect(tray).toContainText('VLAN ' + record.hops![0]!.admitVid);
    await expect(tray.locator('.practice-stencil')).toHaveCount(2);
    const send = tray.getByRole('button', { name: 'Send shuttle', exact: true });
    for (const [index, name] of ['West access', 'Trunk', 'East access'].entries()) {
      await expect(send).toBeDisabled();
      await tray.locator('label', { hasText: name }).locator('select').selectOption(expected[index]!);
    }
    await send.press('Enter');
    await expect(tray).toContainText(i === 4 ? 'Practice complete' : 'Matched');
    if (i !== 4) await tray.getByRole('button', { name: 'Next', exact: true }).press('Enter');
  }
  await expect(tray).toContainText('Five crossings checked.');
  await tray.getByRole('button', { name: 'Exit practice', exact: true }).press('Enter');
  await expect(button(page, 'Walk to The Root Court')).toBeEnabled();
  expect(city.writes).toHaveLength(0);
  expect(objectives(await city.save())).toEqual(['spec002:O01', 'spec002:O02', 'spec002:O03']);
});

test('all fourteen Protection desk reports survive a text-only save and restore without signing the verdict', async ({ city }) => {
  test.setTimeout(120_000);
  const { page } = city;
  await city.open({ room: 11, completed: 6, noWebGL: true, fail: /\.(?:glb|webp|png|svg|mp3)$/, mutate: run => {
    const signed = structuredClone(full.episodes.spec002.activeRun);
    Object.assign(run, { choices: { ...signed.choices, 'IC-B2': null }, completedQuestIds: signed.completedQuestIds,
      issuedInventory: signed.issuedInventory, dialogueEffectIds: signed.dialogueEffectIds, journal: signed.journal });
  } });
  const { admission, inspection, witnesses } = guards;
  const cases = [...admission.cases, ...inspection.cases, { id: witnesses.id, expected: {
    trail: 'tap-fdb-cache', inputErrorDelta: String(witnesses.expected.inputErrorDelta),
    destinationReceipt: witnesses.expected.destinationReceipt, cause: witnesses.expected.cause,
  } }];
  expect(new Set(cases.map(item => item.id)).size).toBe(14);
  await button(page, 'Protection desk').press('Enter');
  const desk = page.locator('dialog[open]');
  const selector = desk.getByLabel('Case', { exact: true });
  await expect(selector.locator('option')).toHaveCount(14);
  for (const [i, slip] of cases.entries()) {
    await selector.selectOption(slip.id);
    await expect(desk.locator('.watch-sheet')).toBeVisible();
    expect((await desk.locator('.watch-sheet').innerText()).trim().length).toBeGreaterThan(25);
    for (const [field, value] of Object.entries(slip.expected)) {
      const input = desk.locator('select[name="' + field + '"]');
      await expect(input).toHaveAccessibleName(/.+/);
      await input.selectOption(String(value));
    }
    await desk.getByRole('button', { name: 'File finding', exact: true }).press('Enter');
    await expect(desk).toContainText('✓ Filed');
    await expect(desk).toContainText((i + 1) + ' of 14 filed');
  }
  await expect(desk).toContainText('All fourteen filed.');
  await page.keyboard.press('Escape');
  await expect(button(page, 'Protection desk')).toBeFocused();
  expect(city.writes).toHaveLength(0);
  const saved = await city.save();
  const run = saved.episodes.spec002.activeRun;
  const reports = run.journal.evidence.filter(e => e.stepId === 'file-protection');
  expect(reports).toHaveLength(14);
  expect(new Set(reports.map(e => e.caseId)).size).toBe(14);
  expect(run.completedQuestIds).toContain('spec002:QUEST-protection-desk');
  expect(objectives(saved)).toEqual(full.episodes.spec002.activeRun.completedObjectiveIds.slice(0, 6));
  expect(run.choices['IC-B2']).toBeNull();
  expect(run.recruits).toEqual([]);
  const slot = await city.slot();
  await page.reload();
  await expect(button(page, 'Continue')).toHaveAttribute('aria-disabled', 'false');
  await button(page, 'Continue').press('Enter');
  await button(page, 'Protection desk').press('Enter');
  await expect(desk).toContainText('14 of 14 filed');
  await expect(selector.locator('option').filter({ hasText: '· filed' })).toHaveCount(14);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Inspect order · Install the replacement span')).toBeEnabled();
  expect(await city.slot()).toBe(slot);
});
