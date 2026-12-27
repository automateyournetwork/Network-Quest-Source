// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-A06 · Check arrival, recruitment and the earned tools on the same
// journey. An inactive companion's explanation must still work solo.
import { expect, type Page } from '@playwright/test';
import { controls, type Accord } from '../endings/fieldwork';

const seal = 'The ARP Seal', echo = 'Echo the Bat', count = 'Count Downula';
const hole = 'The Black Hole', phoenix = 'Border Guardian Phoenix';
const pair = 'Compare Neighbours';

export function companions(page: Page, accord: Accord) {
  const { press, sheet, button, close } = controls(page);
  const list = sheet.getByRole('combobox', { name: 'Companion' });
  const status = sheet.locator('.nq-trail-summary');
  const names = new Set<string>();
  const readings = new Set<string>();
  async function choose(name: string, state = 'ready') {
    await list.selectOption({ label: name + ' · ' + state });
    await expect(sheet.locator('.nq-trail-party h3')).toHaveText(name);
  }
  async function take(name: string) {
    await choose(name);
    await press('Travel with ' + name);
    await expect(button('Rest ' + name)).toBeFocused();
    names.add(name);
  }
  async function pending(name: string, objective: string) {
    await choose(name, 'met');
    await expect(sheet).toContainText('joins after ' + objective);
    await expect(button('Travel with ' + name)).toHaveCount(0);
  }
  async function locked(skill: string, until: string) {
    await expect(sheet).toContainText(skill + ' · unlock at ' + until);
    await expect(button('Inspect solo · ' + skill)).toHaveCount(0);
    await expect(button('Use ' + skill)).toHaveCount(0);
  }
  async function compare(skill: string, ...expected: string[]) {
    const reading = sheet.locator('.nq-trail-reading');
    const explanation = sheet.locator('.nq-trail-end details p');
    await press('Use ' + skill);
    await expect(explanation).toBeVisible();
    for (const evidence of expected) await expect(reading).toContainText(evidence);
    const shown = await reading.innerText(), lesson = await explanation.innerText();
    expect(lesson.length).toBeGreaterThan(30);
    await press('Inspect solo · ' + skill);
    await expect(sheet.locator('.nq-trail-party h4')).toHaveText(skill + ' · Solo');
    await expect(explanation).toBeHidden();
    expect(await reading.innerText()).toBe(shown);
    await sheet.getByText('How to read this sample', { exact: true }).press('Enter');
    await expect(explanation).toBeVisible();
    expect(await explanation.innerText()).toBe(lesson);
    readings.add(await sheet.locator('.nq-trail-party h3').innerText() + ' / ' + skill);
  }
  const checks: Record<string, () => Promise<void>> = {
    'W01 before': async () => {
      await expect(status).toContainText('Travelling solo · 2 places open');
      await expect(list.locator('option')).toHaveCount(8);
      await choose('Nadia', 'meet at W21');
      await expect(button('Travel with Nadia')).toHaveCount(0);
      await take('Atlas');
      await compare('Route book', 'Left out · OSPF', 'Lookup');
      await locked('Return path check', 'O13');
      await take('Photon');
      await compare('Carrier check', 'no carrier');
      await locked('Optical meter', 'O04');
      await choose(seal);
      await press('Travel with ' + seal);
      await expect(status).toContainText('Both places are taken by Atlas and Photon');
      await expect(button('Rest ' + seal)).toHaveCount(0);
    },
    'W04 before': async () => {
      await expect(status).toContainText('2 of 2 · Atlas and Photon');
      await choose('Photon', 'travelling');
      await locked('Optical meter', 'O04');
    },
    'W04 after': async () => {
      await choose('Photon', 'travelling');
      await compare('Optical meter', 'After fibre repair', 'dB reserve');
      await press('Travel solo');
      await take(seal);
      await compare('Neighbour cache clock', '59999 ms', '60000 ms · expired');
      await compare('Proxy ARP', '/16 asks', '/24 asks');
      await compare('Gratuitous ARP', 'Switch learns the source on a new port');
      await locked(pair, 'O21');
    },
    'W05 before': async () => {
      await take(echo);
      await compare('Ping and probe replies', 'Echo Reply', 'Time Exceeded', 'Port Unreachable');
      await locked('Size errors', 'O17');
    },
    'W06 before': () => pending(hole, 'O06'),
    'W06 after': async () => {
      await press('Travel solo');
      await take(hole);
      await compare('Null0 lookup', '10.20.0.254', '10.20.1.1', 'Null0');
      await locked('Summary gap check', 'accord assignment');
    },
    'W07 before': async () => {
      await take(count);
      await compare('Traceroute candles', 'IPv4', 'Probe 3', 'expires');
      await locked('Hop Limit candles', 'W19');
    },
    'W09 after': async () => {
      await choose(hole, 'travelling');
      await locked('Summary gap check', 'accord assignment');
    },
    'W10 after': async () => {
      await choose(hole, 'travelling');
      if (accord === 'DUAL') await locked('Summary gap check', 'accord assignment');
      else await compare('Summary gap check', 'Link-State', 'ABR', 'uncovered destinations → Null0');
    },
    'W11 after': async () => {
      await choose(hole, 'travelling');
      if (accord === 'DUAL') await compare('Summary gap check', 'DUAL', 'stub spokes', 'uncovered destinations → Null0');
      else await expect(button('Use Summary gap check')).toBeEnabled();
    },
    'W13 before': async () => {
      await pending(phoenix, 'O14');
      await press('Travel solo');
      await take('Atlas');
      await locked('Return path check', 'O13');
    },
    'W13 after': async () => {
      await pending(phoenix, 'O14');
      await choose('Atlas', 'travelling');
      await compare('Return path check', 'M timed out', 'Summary restored');
    },
    'W14 after': async () => {
      await take(phoenix);
      await compare('BGP session log', 'NOTIFICATION');
      await compare('RPKI origin check', 'Parliament', 'AS ');
    },
    'W17 after': async () => {
      await press('Travel solo');
      await take(echo);
      await compare('Size errors', 'Fragmentation Needed', 'Packet Too Big');
      await take(count);
      await locked('Hop Limit candles', 'W19');
    },
    'W19 before': async () => {
      await choose(count, 'travelling');
      await compare('Hop Limit candles', 'IPv6', 'Probe 3', 'expires');
    },
    'W21 before': async () => {
      await pending('Nadia', 'O21');
      await press('Travel solo');
      await take(seal);
      await locked(pair, 'O21');
    },
    'W21 after': async () => {
      await choose(seal, 'travelling');
      await expect(button('Use ' + pair)).toHaveCount(0);
      await expect(button('Inspect solo · ' + pair)).toBeEnabled();
      await take('Nadia');
      await compare('NS, NA, RS and RA cards', 'ICMPv6 135', 'ICMPv6 136', 'ICMPv6 133', 'ICMPv6 134');
      await compare(pair, 'ARP broadcast', 'NS to', 'NA from');
      await choose(seal, 'travelling');
      await compare(pair, 'ARP broadcast', 'NS to', 'NA from');
      await press('Rest ' + seal);
      await choose('Nadia', 'travelling');
      await expect(button('Use ' + pair)).toHaveCount(0);
      await press('Travel solo');
      await press('Inspect solo · ' + pair);
      await expect(sheet.locator('.nq-trail-reading')).toContainText('NS to');
      expect(names.size).toBe(8);
      expect(readings.size).toBe(18);
    },
  };
  return async (room: string, when: 'before' | 'after') => {
    const check = checks[room + ' ' + when];
    if (!check) return;
    await press(/^Party/);
    await check();
    await close();
    await expect(button(/^Party/)).toBeFocused();
  };
}
