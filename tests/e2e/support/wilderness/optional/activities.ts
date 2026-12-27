// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-A06 · Replay the reviewed T196 button labels in a live guest. Compare
// the result on screen, then leave with the keyboard and reopen the record.
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { controls, type Accord } from '../endings/fieldwork';
import { samples } from './stations';

type Visits = Record<string, { labs: string[]; activities: Record<string, [string, string, ...string[]]> }>;
const { visits }: { visits: Visits } = JSON.parse(readFileSync('docs/evidence/spec007/T196/optional.json', 'utf8'));
const { discoveries }: { discoveries: { id: string; title: string; fact: string }[] } =
  JSON.parse(readFileSync('content/spec007/discoveries.json', 'utf8'));
const faq = readFileSync('public/guides/wilderness/faq.txt', 'ascii');
const stations = new Map([...faq.matchAll(/^\[(LAB\d\d[A-Z])\] (.+)$/gm)].map(match => [match[1]!, match[2]!]));
const results = [
  'teeth stop at NQ', 'gains two squares', 'pennon agrees', 'start time match',
  'Three arms released', 'The neighbour still answers', 'B takes down the sign', 'Just the cousins',
  'ECMP', 'priority 0', 'X and Y', '192.0.2.12', '125 s · Established', 'V takes the floor',
  'RED via Rose', '14 ms · west · drop', 'The return filter', 'BLUE gets the trunk', 'A single sash',
  'R.west found', 'A sleeve set aside', 'Ferry takes the second letter', 'Two replies, one translator', 'Two confirmed drops',
];
const printed = (text: string) => text.replace(/[’‘]/g, "'").replaceAll('·', '|').replaceAll('–', '-')
  .replaceAll('→', '->').replace(/\s+/g, ' ').trim();

/** The plain-text FAQ spells smart punctuation in ASCII. Never match a
 * partial label or rely on the button's ordinal position. */
async function label(page: Page, text: string) {
  const buttons = await page.getByRole('button').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('aria-label') || (node as HTMLElement).innerText));
  const matches = buttons.filter(name => printed(name) === printed(text));
  expect(matches, text).toHaveLength(1);
  return matches[0]!;
}

/** LAB21A–C share scenery between observations and hands-on exercises.
 * Look gives the capture, Use opens the separate prediction. */
const lanternLooks: Record<string, [string, string]> = {
  LAB21A: ['The last 24 bits', 'MLD and IGMP'],
  LAB21B: ['Neighbor Advertisement · answer', 'STALE'],
  LAB21C: ['Wait for the router', 'RA Guard'],
};

async function engineering(page: Page, accord: Accord, id: string) {
  const { press, button, sheet, close } = controls(page);
  const entry = stations.get(id)!;
  const { fields, prepare, actions, reading } = samples(accord)[id]!;
  const lantern = lanternLooks[id];
  if (lantern) {
    const [observation, exercise] = lantern;
    const guide = faq.split('[' + id + '] ')[1]!.split('\n[')[0]!;
    expect(guide).toContain('\n  Look ');
    expect(guide.split('\n  Use ')[1]).toContain(exercise);
    const look = entry.replace(/^Use /, 'Look at ');
    await press('Look');
    await press(look);
    await expect(sheet).toContainText(observation);
    if (id === 'LAB21C') {
      await sheet.getByText('Wait for the router', { exact: true }).press('Enter');
      await expect(sheet.locator('details[open][data-frame="ra.011.1800"]')).toContainText('Router Advertisement · periodic');
    }
    await close();
    await expect(button(look)).toBeFocused();
  }
  await press(entry.split(' ')[0]!);
  const name = await label(page, entry);
  await press(name);
  for (const action of prepare ?? []) await press(action);
  for (const [key, value] of Object.entries(fields ?? {})) {
    const field = sheet.locator('input[name="' + key + '"],select[name="' + key + '"]');
    const kind = await field.first().evaluate(el => el instanceof HTMLSelectElement ? 'select' : (el as HTMLInputElement).type);
    if (kind === 'select') await field.selectOption(value);
    else if (kind === 'radio') await sheet.locator('input[name="' + key + '"][value="' + value + '"]').check();
    else await field.fill(value);
  }
  for (const action of actions) await press(action);
  if (id === 'LAB05E') {
    // Firefox omits select options from innerText. Read the chosen dispatch
    // separately from the observed next hop in Longshot's packet log.
    const dispatch = sheet.getByRole('combobox', { name: 'Dispatch' }).locator('option:checked');
    await expect(dispatch).toHaveText('6 · 192.0.2.32 → 198.51.100.7');
  }
  await expect(sheet, id + ' · ' + entry).toContainText(reading, { useInnerText: true });
  await close();
  await expect(button(name)).toBeFocused();
}

// The Harbor's detailed readings belong to the current rehearsal only.
// Inspect both paths before closing the hearing or travelling away.
export async function harborActivities(page: Page, accord: Accord) {
  expect(visits['W24']!.labs).toEqual(['LAB24A', 'LAB24B', 'LAB24C']);
  for (const id of visits['W24']!.labs) await engineering(page, accord, id);
}

export async function optionalActivities(page: Page, accord: Accord) {
  const { visit, press, button, sheet, close } = controls(page);
  const completed = new Set<string>();
  const expected = Object.keys(samples(accord)).sort();
  expect(expected).toHaveLength(112);
  expect(faq).toMatch(/Count Downula W07[^\n]*W19[^\n]*Hop Limit/);
  expect([...stations.keys()].sort()).toEqual(expected);
  expect(Object.values(visits).flatMap(visit => visit.labs).sort()).toEqual(expected);
  async function leave(entry: string) {
    await close();
    await expect(sheet).toHaveCount(0);
    await expect(button(entry)).toBeFocused();
  }
  async function open(entry: string) {
    await press(entry.split(' ')[0]!);
    await press(entry);
    await expect(sheet).toBeVisible();
  }
  for (const [room, site] of Object.entries(visits)) {
    await visit(room);
    if (room !== 'W24') for (const id of site.labs) await engineering(page, accord, id);
    for (const [id, [entry, action, ...steps]] of Object.entries(site.activities)) {
      const discovery = id.startsWith('D'), practice = id.startsWith('P');
      const number = Number(id.slice(-2));
      await open(entry);
      await expect(button(action)).toBeEnabled();
      if (!discovery) await press(action);
      await leave(entry);
      await open(entry);
      if (discovery) {
        const find = discoveries[number - 1]!;
        await expect(sheet).not.toContainText(find.fact);
        await press(action);
        await expect(sheet).toContainText(find.title);
        await expect(sheet).toContainText(find.fact);
        await expect(sheet).toContainText('Your main task is unchanged.');
      } else {
        await press(action);
        if (practice) await expect(sheet).toContainText('Practice leaves your progress unchanged.');
        else await expect(sheet).not.toContainText('Already complete');
        // The recorded optional route was DUAL. Rita must bar the
        // returning tag of this guest's own protocol at W15.
        if (id === 'SQ15' && accord === 'Link-State') steps[1] = 'Deny tag 77';
        for (const step of steps) await press(await label(page, step));
        if (practice) {
          await expect(sheet.locator('.nq-practice')).toContainText(results[number - 1]!);
          await press('Retry practice');
          await expect(button(await label(page, steps[0]!))).toBeEnabled();
        } else {
          await expect(sheet).toContainText('Side quest complete · Recorded in this expedition’s journal.');
          await press('Retry quest');
          await expect(sheet).toContainText('Already complete');
        }
      }
      await leave(entry);
      completed.add(id);
    }
  }
  for (const [prefix, total] of [['P', 24], ['SQ', 16], ['D', 36]] as const) {
    for (let i = 1; i <= total; ++i) expect(completed.has(prefix + String(i).padStart(2, '0'))).toBe(true);
  }
  expect(completed.size).toBe(76);
  await press('Compendium');
  const finds = sheet.locator('article[data-discovery]');
  await expect(finds).toHaveCount(36);
  expect((await finds.evaluateAll(nodes => nodes.map(el => el.getAttribute('data-discovery')))).sort())
    .toEqual(discoveries.map(item => item.id).sort());
  await close();
}
