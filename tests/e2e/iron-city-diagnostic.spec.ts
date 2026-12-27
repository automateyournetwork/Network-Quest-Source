// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build, preview, type PreviewServer } from 'vite';
import { revealControl, tabTo } from './support/adventure-controls';

type Input = 'keyboard' | 'pointer';

// Each journey builds the real opening into its own test directory. The normal
// game preview remains available for the Underworld capsule preflight.
const test = base.extend<{ guestEntry: string }>({
  guestEntry: async ({}, use, testInfo) => {
    const outDir = testInfo.outputPath('guest');
    // Keep the registered G1 files intact. The preview wraps their guest entry in the current game frame.
    const entry = 'tests/e2e/support/iron-city/index.html';
    const config = {
      configFile: 'tests/fixtures/spec002/g1/vite.config.ts',
      build: { outDir, rolldownOptions: { input: resolve(entry) } },
      logLevel: 'silent',
    } as const;
    let server: PreviewServer | undefined;
    try {
      await build(config);
      server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0, strictPort: true } });
      const address = server.httpServer.address();
      if (!address || typeof address === 'string') throw new Error('Guest preview has no TCP port');
      await use(`http://127.0.0.1:${address.port}/arcade/play/network-quest/${entry}`);
    } finally {
      await server?.close();
      await rm(outDir, { recursive: true, force: true });
    }
  },
});

function activateWith(page: Page, input: Input) {
  return async (control: Locator) => {
    if (input === 'pointer') {
      await control.click();
      return;
    }
    await tabTo(page, control);
    await page.keyboard.press('Enter');
  };
}

// DL03's accepted cold/reply/warm trace. Read the latest observation so a
// matching port left in notebook history cannot satisfy a new transmission.
async function expectTransmission(page: Page, destination: string, ports: string[]) {
  const receipt = page.getByRole('region', { name: 'Latest frame observation', exact: true });
  await expect(receipt.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Destination MAC', exact: true }),
  }).getByRole('cell')).toHaveText(destination);
  const egress = receipt.getByRole('list', { name: 'Egress ports', exact: true });
  await expect(egress.getByRole('listitem')).toHaveCount(ports.length);
  for (const port of ports) await expect(egress.getByText(port, { exact: true })).toBeVisible();
}

for (const input of ['keyboard', 'pointer'] as const) {
  test(`${input} preflight inspects the Underworld letter carried into the city`, async ({ page }) => {
    const activate = activateWith(page, input);
    await page.goto('./');
    for (const label of ['New Adventure', 'Look', 'Look at message capsule']) {
      await activate(await revealControl(page, label, activate));
    }
    const ride = page.getByRole('dialog', { name: 'Packet journey', exact: true });
    await expect(ride).toContainText('0x4E 0x51');
    await activate(ride.getByRole('button', { name: 'Step journey', exact: true }));
    await expect(ride.getByRole('heading')).toContainText('encode');
  });

  test(`${input} predicts, inspects and retests cold and learned delivery in the Brass Address Exchange`, async ({ page, guestEntry }) => {
    const faults: string[] = [], unexpectedRequests: string[] = [];
    const origin = new URL(guestEntry).origin;
    page.on('pageerror', error => faults.push(error.message));
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.origin !== origin || url.pathname.includes('/api/')) unexpectedRequests.push(url.href);
    });
    await page.goto(guestEntry);
    const activate = activateWith(page, input);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const press = (name: string) => activate(button(name));
    const bench = page.getByRole('combobox', { name: 'Bench connection' });
    if (input === 'keyboard') {
      await tabTo(page, bench);
      await page.keyboard.press('r');
    } else await bench.selectOption('repaired');
    await expect(bench).toHaveValue('repaired');
    await press('Use selected connection');
    const meter = button('Use the bench instrument');
    await expect(meter).toHaveAccessibleDescription('Untested');
    await press('Use the bench instrument');
    await expect(meter).toHaveAccessibleDescription(/Passed/);
    await press('Look');
    await press('Look at the carrier indicator');
    await press('Walk to Frame Foundry');
    const onward = 'Walk to Brass Address Exchange';
    await expect(button(onward)).toBeDisabled();
    await expect(button(onward)).toHaveAccessibleDescription('Needs O01 · Compare both receipts');
    await press('Use');
    await press('Use NQ strip in the frame press');
    const pressWindow = page.getByRole('dialog', { name: 'Frame press', exact: true });
    const dies = pressWindow.getByText('Inspect the address dies and frame size', { exact: true });
    await activate(dies);
    await expect(pressWindow).toContainText('Internet Protocol version 4 (IPv4)');
    await expect(pressWindow).toContainText('virtual local area network (VLAN)');
    const readAddresses = pressWindow.getByText('Read addresses by octet', { exact: true });
    for (let reading = 0; reading < 2; reading++) {
      await activate(readAddresses);
      await expect(pressWindow.getByText('Destination · 0 0, 0 0, 5 E, 0 0, 5 3, 0 B', { exact: true })).toBeVisible();
      await expect(pressWindow.getByText('Source · 0 0, 0 0, 5 E, 0 0, 5 3, 0 A', { exact: true })).toBeVisible();
      await activate(readAddresses);
    }
    await activate(dies);
    await press('Send nicked twin');
    const latest = page.getByRole('region', { name: 'Latest frame observation' });
    await expect(latest).toContainText('drops the frame');
    await expect(latest).toContainText('Zero outgoing copies');
    await press('Close');
    await expect(button('Use the frame press')).toBeFocused();
    await expect(button(onward)).toBeDisabled();
    await press('Use the frame press');
    await press('Send intact letter');
    await expect(latest).toContainText('matches the calculated FCS');
    await expect(latest.getByRole('list', { name: 'Egress ports' }).getByRole('listitem')).toHaveText(['receipt-desk']);
    await press('Close');
    await expect(button(onward)).toBeDisabled();
    await press('Look');
    await press('Look at the receiving ledger');
    const compared = page.getByRole('region', { name: 'Compared receipts' });
    await expect(compared).toContainText('damaged-1 · × Dropped');
    await expect(compared).toContainText('intact-2 · ✓ Accepted');
    await expect(compared).toContainText('Calculated FCS 64 92 59 1c');
    await expect(compared).toContainText('Calculated FCS f2 a2 5e 6b');
    await press('Close');
    await expect(button('Look at the receiving ledger')).toBeFocused();
    await expect(page.getByRole('status', { name: 'Investigation result' })).toContainText('O01 earned');
    await expect(button(onward)).toHaveAccessibleDescription('O01 earned');
    await press(onward);
    await expect(page.getByRole('heading', { name: 'Brass Address Exchange', exact: true })).toBeFocused();

    const addressA = '00:00:5e:00:53:0a';
    const addressB = '00:00:5e:00:53:0b';
    const notebook = page.getByRole('region', { name: 'Exchange notebook' });
    const table = notebook.getByRole('table', { name: 'MAC address table before and after this send' });
    const row = async (name: string) => expect(table.getByRole('row', { name, exact: true })).toBeVisible();
    const openBook = async () => { await press('Close'); await press('Notebook'); };
    const openBells = async () => { await press('Close'); await press('Use · Letter bells'); };
    await expect(button('Walk to The Seal’s Quay')).toBeDisabled();
    await expect(button('Walk to District Dyers')).toBeDisabled();
    await expect(button('Walk to District Dyers')).toHaveAccessibleDescription('Needs O02 · Ochre alley');
    await expect(button('Stamp Sort')).toHaveAccessibleDescription('Optional practice. No story credit.');
    await press('Use · Letter bells');
    await press('Predict p2 only');
    await press('Send A to B');
    await expectTransmission(page, addressB, ['p2', 'p5']);
    const feedback = page.getByRole('status', { name: 'Prediction result', exact: true });
    await expect(feedback.getByText('Incorrect prediction', { exact: true })).toBeVisible();
    await expect(feedback).toContainText(/unknown|unlearned/i);
    await openBook();
    await row('Before Empty table');
    await row(`After 10 ${addressA} p1 0`);
    await openBells();
    await press('Send B to A');
    await expectTransmission(page, addressA, ['p1']);
    await openBook();
    await row(`Before 10 ${addressA} p1 0`);
    await expect(table.getByRole('row', { name: `Before 10 ${addressB} p2 1`, exact: true })).toHaveCount(0);
    await row(`After 10 ${addressB} p2 1`);
    await openBells();
    await press('Predict p2 only');
    await press('Send A to B');
    await expectTransmission(page, addressB, ['p2']);
    await expect(feedback.getByText('Correct prediction', { exact: true })).toBeVisible();
    await openBook();
    await row(`Before 10 ${addressB} p2 1`);
    await row(`After 10 ${addressA} p1 2`);

    await openBells();
    await press('Start a fresh Exchange attempt');
    await expect(latest).toHaveCount(0);
    await openBook();
    await expect(notebook).toContainText('Historical attempt 1');
    await openBells();
    await press('Predict p2 and p5');
    await press('Send A to B');
    await expectTransmission(page, addressB, ['p2', 'p5']);
    await expect(feedback.getByText('Correct prediction', { exact: true })).toBeVisible();
    await openBook();
    await row('Before Empty table');
    await expect(notebook).toContainText('Current attempt 2');
    await openBells();
    await press('Predict p1 only');
    await press('Send B to A');
    await press('Predict p2 only');
    await press('Send A to B');
    await press('Close');
    await press('Use · Clock & register');
    for (let turn = 0; turn < 4; turn++) await press('Step register');
    await press('Destination row expired');
    await expect(page.getByRole('status', { name: 'Clerk’s verdict' })).toContainText('Try again');
    await press('Destination on the same port');
    await expect(page.getByRole('status', { name: 'Clerk’s verdict' })).toContainText('Recorded');
    await press('Close');
    await expect(button('Walk to The Seal’s Quay')).toBeDisabled();
    await press('Use · Envelope bench');
    await press('Inspect reply');
    const letter = page.getByRole('region', { name: 'Envelope under glass' });
    await expect(letter).toContainText('From ' + addressB);
    await expect(letter).toContainText('To ' + addressA);
    await press('Close');
    await expect(button('Walk to The Seal’s Quay')).toBeEnabled();
    await expect(button('Walk to District Dyers')).toBeEnabled();
    await expect(button('Walk to District Dyers')).toHaveAccessibleDescription('Via Ochre alley');
    await press(input === 'keyboard' ? 'Walk to District Dyers' : 'Walk to The Seal’s Quay');
    await expect(page.getByRole('heading', { name: input === 'keyboard' ? 'District Dyers' : 'The Seal’s Quay', exact: true })).toBeFocused();
    expect(unexpectedRequests).toEqual([]);
    expect(faults).toEqual([]);
  });
}

test('a signed guest revisits the opening, cancels replay, then starts at Customs with a fresh ticket', async ({ page, guestEntry }) => {
  const requests: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET' || new URL(request.url()).origin !== new URL(guestEntry).origin) requests.push(request.method()); });
  await page.goto(guestEntry + '?visit=signed');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const notes = page.getByRole('region', { name: 'Exchange notebook' });
  await button('Notebook').click();
  await expect(notes).toContainText('A-to-B-0 at tick 0 contradicts this hypothesis.');
  await expect(notes).toContainText('The clerk archived this configuration after the retest.');
  await page.getByLabel('My hypothesis').fill('Compare the next two door receipts.');
  await button('Pin hypothesis').click();
  await button('Show method').click();
  await button('Close').click();
  await button('Use · Letter bells').click();
  await button('Send A to B').click();
  await button('Start a fresh Exchange attempt').click();
  await button('Send A to B').click();
  await button('Close').click();
  await button('Walk to Frame Foundry').click();
  await button('Walk to Threshold Customs').click();
  await button('Use the bench instrument').click();
  await page.getByLabel('Bench connection').selectOption('repaired');
  await button('Use selected connection').click();
  await button('Use the bench instrument').click();
  await button('Look').click();
  await button('Look at the carrier indicator').click();
  await button('Walk to Frame Foundry').click();
  await button('Use').click();
  await button('Use NQ strip in the frame press').click();
  await button('Send intact letter').click();
  await button('Send nicked twin').click();
  await button('Close').click();
  await button('Look').click();
  await button('Look at the receiving ledger').click();
  await button('Close').click();
  await button('Walk to Threshold Customs').click();
  await page.getByLabel('Bench connection').selectOption('fiber');
  await button('Use selected connection').click();
  await button('Replay Iron City').click();
  const warning = page.getByRole('dialog', { name: 'Replay Iron City' });
  await expect(warning.getByRole('button', { name: 'Back to preparation' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button('Replay Iron City')).toBeFocused();
  await button('Walk to Frame Foundry').click();
  await button('Walk to Brass Address Exchange').click();
  await button('Notebook').click();
  await expect(page.getByRole('list', { name: 'Pinned hypotheses' })).toContainText('Compare the next two door receipts.');
  await button('Close').click();
  await button('Replay Iron City').click();
  await expect(warning).toContainText('IC-E1');
  await warning.getByRole('button', { name: 'Retire this run and replay from C01' }).click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeFocused();
  await expect(button('Replay Iron City')).toHaveCount(0);
  await page.getByText('Earlier Iron City runs', { exact: true }).click();
  const archive = page.locator('details').filter({ hasText: 'Earlier Iron City runs' });
  await expect(archive).toContainText('Retired city run 2');
  await expect(archive).toContainText('Compare the next two door receipts.');
  await expect(archive).toContainText('spec002:HINT-O02-method');
  const pastBell = archive.getByRole('listitem').filter({ hasText: 'attempt 2 · configuration 1 · C03-exchange · A-to-B-0' });
  await expect(pastBell).toHaveCount(1);
  await expect(pastBell).toContainText('Earlier Exchange attempt');
  await expect(archive).toContainText('A required conductor is open.');
  const damaged = archive.getByRole('listitem').filter({ hasText: 'damaged-2' });
  await expect(damaged).toContainText('Calculated FCS 64 92 59 1c');
  await expect(damaged).toContainText('Bench connection changed');
  await expect(archive).toContainText('attempt 3 · configuration 1 · C03-exchange · A-to-B-0');
  await expect(archive).toContainText('tick 0 contradicts this hypothesis.');
  await expect(archive).toContainText('IC-E1');
  await expect(page.getByLabel('Bench connection')).toHaveValue('open');
  await button('Walk to Frame Foundry').click();
  await expect(button('Walk to Brass Address Exchange')).toBeDisabled();
  await button('Walk to Threshold Customs').click();
  await page.getByLabel('Bench connection').selectOption('repaired');
  await button('Use selected connection').click();
  await button('Use the bench instrument').click();
  await button('Look').click();
  await button('Look at the carrier indicator').click();
  await button('Walk to Frame Foundry').click();
  await button('Use').click();
  await button('Use NQ strip in the frame press').click();
  await button('Send intact letter').click();
  await button('Send nicked twin').click();
  await button('Close').click();
  await button('Look').click();
  await button('Look at the receiving ledger').click();
  await button('Close').click();
  await expect(page.getByRole('status', { name: 'Investigation result' })).toContainText('O01 earned');
  await button('Walk to Brass Address Exchange').click();
  await button('Notebook').click();
  await expect(page.getByRole('list', { name: 'Pinned hypotheses' })).toBeEmpty();
  await expect(page.getByRole('region', { name: 'Exchange notebook' })).toContainText('The clerk has recorded no sends.');
  expect(requests).toEqual([]);
});
