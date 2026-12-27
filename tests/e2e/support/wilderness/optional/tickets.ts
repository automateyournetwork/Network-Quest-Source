// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-A06 · Take opposite branches of the optional field tickets. Never
// borrow access to an earlier realm while borrowing its instruments.
import { expect, type Page } from '@playwright/test';
import { controls, type Accord } from '../endings/fieldwork';

export async function optionalTickets(page: Page, accord: Accord) {
  const { visit, sheet, press, button, close } = controls(page);
  const first = accord === 'Link-State';
  async function steps(...titles: string[]) {
    for (const title of titles) await press(title);
  }
  const choose = (key: string, value: string) =>
    sheet.locator('input[name="' + key + '"][value="' + value + '"]').check();
  async function open(room: string, station: string, title?: string) {
    await visit(room);
    // Cancel before making a choice. Reopening cannot report a completed ticket.
    for (const cancel of [true, false]) {
      await steps('Use', station);
      if (title) await press(title);
      await expect(sheet).toBeVisible();
      await expect(sheet).not.toContainText(/X[34578] verified|Filed with the Quartermaster/);
      if (cancel) {
        await close();
        await expect(button(station)).toBeFocused();
      }
    }
  }
  async function finish(ticket: string) {
    await expect(sheet).toContainText(ticket === 'X7' ? 'Filed with the Quartermaster' : ticket + ' verified');
    await close();
  }

  await open('W03', 'Use ARP Seal', 'Open X3 · The Village on the Wrong Island');
  await press('Read the address books');
  // The loan is automatic when C05 is unavailable.
  await expect(sheet.locator('input[name="route"]')).toHaveCount(0);
  await choose('repair', first ? 'move' : 'subnet');
  await steps('Send a test packet', 'Check both receipts');
  if (!first) await press('Check the router');
  await steps('Read host decisions', 'Read the switch', first ? 'Verify direct delivery' : 'Verify routed delivery');
  await expect(sheet).toContainText('W03 · loan');
  await finish('X3');

  await open('W06', 'Use X8 loan wheel', 'Open X8 · The Ancient WAN Crossing');
  await expect(button('Visit R03 to test copper')).toHaveCount(0);
  const wire = ['Test at W06 loan station', 'Check carrier', 'Step through LCP', 'Step through IPCP'];
  await choose('circuit', 'lcp-failed');
  await steps(...wire);
  await expect(sheet).toContainText('IPCP and IPv6CP stay closed');
  await steps('Compare PPPoE sizes', 'Check incomplete ticket');
  await expect(sheet).toContainText('3,000 ms');
  await press('Retry X8');
  await expect(sheet).toContainText('Attempt 1 · stale');
  await steps(...wire, 'Compare PPPoE sizes');
  await choose('ip', '203.0.113.30');
  await choose('mtu', '1492');
  await press('File X8');
  await finish('X8');

  await open('W16', 'Use X5 harmonium');
  await press('Read the silent clock');
  await choose('route', 'loan');
  await choose('remedy', first ? 'renew' : 'static');
  await choose('listen', 'listen');
  await press('Play a new copy');
  await choose('count', '32');
  for (const field of ['flood', 'local']) await choose(field, 'audience monitor other router');
  await choose('claim', 'yes');
  await press('File X5');
  await finish('X5');

  await open('W18', 'Use Veronica');
  await steps('Borrow at W18', first ? 'Compare the bridge' : 'Compare routing');
  await choose('intervention', first ? 'west' : 'vrf');
  await steps('Test the repair', 'Read overlay', 'Read path');
  if (!first) await steps('Read tenant', 'Read client');
  await press('File X4');
  await finish('X4');

  await open('W24', 'Use Quartermaster', 'X7 · Investigate the silent kingdom');
  await steps('Use loan station', first ? 'First watch' : 'Second watch', 'Run ping');
  await expect(button(/^File a/)).toHaveCount(0);
  await steps('Check service record', 'Read access list', first ? 'File a denial' : 'File an absent listener');
  await expect(sheet).toContainText(first ? 'line 20' : 'no listener');
  await finish('X7');
}
