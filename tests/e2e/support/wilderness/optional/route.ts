// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-A06. Only the input controls of T164's short routes are reused. This
// journey has its own itinerary, proof checks and stopping points.
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { controls, sign, type Accord } from '../endings/fieldwork';
import { endings } from '../endings/hearing';

type Input = { room: string; section: string; label: string } & (
  { kind: 'entry' | 'press' | 'key' } |
  { kind: 'select' | 'choose' | 'fill'; value: string }
);
type Stop = (room: string, when: 'before' | 'after') => Promise<void>;

const route = ('01 02 03 04 05 06 05 07 08 09 10 12 11 12 13 14 16 15 17 18 17 19 20 21 22 23 24')
  .split(' ').map(code => 'W' + code);
const subjects = Array.from({ length: 23 }, (_, i) => 'O' + String(i + 1).padStart(2, '0'));
const desks = ['NQ letter', 'ARP Seal', 'NQ letter', 'folding fence', 'fallow quilt', 'cottage weathercock',
  'footbridge', 'X2 loan cart', 'X1 loan station', 'Longshot’s desk', 'drawbridge', 'Prince Ripley II',
  'Dijkstra', 'Dora', 'Isidora', 'Eddie', 'Baron von BGP', 'Lord Local Preference', 'Pimothy', 'library',
  'Gregory', 'Montgomery', 'rune gate', 'Effie’s ferry', 'Friendship dock', 'Osprey’s globe', 'Friendship bridge', 'Ripley'];

function inputs(accord: Accord, ticket = false) {
  const trail = (accord === 'DUAL' ? 'dual' : 'link') + (ticket ? '3' : '2');
  const { rows }: { rows: Input[] } = JSON.parse(readFileSync('docs/evidence/spec007/T164/raw/' + trail + '.json', 'utf8'));
  const steps = rows.filter(row => row.room !== 'W24' && row.section === (ticket ? 'X6' : 'core'));
  expect(steps.filter(row => row.label.startsWith('Use ')).map(row => row.label.slice(4)))
    .toEqual(ticket ? ['MSS caliper'] : desks);
  expect(steps.some(row => /^(Practice ·|Side quest ·|Ask for a hint)/.test(row.label))).toBe(false);
  return steps;
}

type Return = 'X2' | 'X6' | 'station' | 'upgrade';

async function play(page: Page, accord: Accord, rows: Input[], revisit?: Return) {
  const { press, select, sheet, close } = controls(page);
  const scope = revisit === 'station' ? 'station' : 'core';
  expect(rows.at(-1)?.label).toBe('Escape');
  for (const row of rows) {
    const { label, room, kind } = row;
    if (kind === 'entry') continue;
    if (kind === 'key') {
      expect(label).toBe('Escape');
      await close();
    } else if (kind === 'press') {
      if (room === 'W09' && label === 'Review ' + accord + ' Accord') {
        await sign(page, label, 'Sign the ' + accord + ' Accord', ['Null0', 'W15', 'W22', 'W24']);
      } else if (room === 'W09' && label === 'Sign the ' + accord + ' Accord') {
        await expect(sheet).toContainText('Signed in memory for this guest adventure.');
      } else if (room === 'W05' && label === 'Prepare the courier’s envelope') {
        continue;
      } else {
        await press(label === 'Release the Last Courier' ? 'Predict and send' : label);
        if (label === 'Report restored service') await expect(sheet).toContainText('X1 and O04 verified.');
        if (label === 'Explain the change') await expect(sheet).toContainText('O03 and X2 verified.');
        if (label === 'Investigate X6' && revisit === 'upgrade') {
          await expect(sheet).toContainText('This optional record cannot supply EW-E3.');
          await press('Start EW-E3 fieldwork');
        }
        if (label === 'File X6') await expect(sheet).toContainText('X6 verified · ' + (scope === 'station'
          ? 'Optional station' : 'EW-E3 fieldwork'));
      }
    } else if (kind === 'select') {
      await select(label, row.value);
    } else if (kind === 'choose') {
      const value = row.section === 'X6' && label === 'scope' ? scope : row.value;
      if (room === 'W05' && label === 'adjacency' && value === 'a10') continue;
      const field = label === 'footbridge' ? sheet.getByRole('radio', { name: value === 'None' ? value : / and / })
        : sheet.locator('input[name="' + label + '"][value="' + value + '"]');
      await field.check();
    } else if (kind === 'fill') {
      const input = room === 'W02' ? sheet.getByLabel(label)
        : label === 'id' || label === 'AAAA' ? sheet.getByRole('textbox')
        : label.startsWith('length') ? sheet.getByRole('textbox').nth(Number(label.at(-1)))
        : sheet.locator('input[name="' + label + '"]');
      await input.fill(row.value);
    } else throw Error('Unrecognized core input ' + label);
  }
}

/** Walk past the sleeping king. Test the bridge before opening it. A
 * discovered W03 with an opened cart must provide neither X2 nor O03. */
export async function shortRoute(page: Page, accord: Accord, stop?: Stop) {
  const { here, sheet, press, button, roads, close } = controls(page);
  const steps = inputs(accord);
  const seen = new Set<string>();
  for (const room of route) {
    if (room !== 'W01') {
      await roads();
      await press(new RegExp('^Walk to ' + room));
    }
    await here(room);
    if (seen.has(room)) continue;
    seen.add(room);
    if (room === 'W24') break;
    if (room === 'W03' || room === 'W04') {
      const entry = room === 'W03' ? 'Use X2 loan cart' : 'Use X1 loan station';
      await press('Use');
      await press(entry);
      await expect(sheet).toBeVisible();
      await close();
      if (room === 'W03') continue;
      await roads();
      await expect(sheet.locator('.nq-walk > p').filter({ hasText: /^W05 .*Road closed/ })).toContainText('(O04)');
      await expect(button(/^Walk to W05/)).toHaveCount(0);
      await expect(sheet.locator('option[value="spec007:W05"]')).toHaveCount(0);
      await close();
    }
    await stop?.(room, 'before');
    await play(page, accord, steps.filter(row => row.room === room));
    await stop?.(room, 'after');
  }
  expect(seen.size).toBe(24);
}

/** Read the server-free guest's own warning, cancel and check the exact
 * credit list. Merely seeing an item or a character cannot fill a hole. */
export async function credit(page: Page, tickets: string[], signed = false) {
  const { press, button, sheet, close } = controls(page);
  await press('Game');
  await press('Expedition register');
  await press('Replay the Wilderness');
  await expect(button('Back to preparation')).toBeFocused();
  const list = subjects.filter(id => tickets.includes('X2') || id !== 'O03');
  if (signed) list.push('O24');
  const expected = [...list, ...tickets].sort().join(', ');
  await expect(sheet.getByText('Earned credit retired · ' + expected, { exact: true })).toBeVisible();
  await close();
  await expect(sheet).toContainText('Cancelled. No changes requested.');
  await press('Keep playing');
}

/** Repeat the identical dual-stack observation with only X2 and X6 varied. */
export async function eligibility(page: Page, accord: Accord, proof: 'X1' | 'X2' | 'X6') {
  const { press, sheet, button, select, close } = controls(page);
  await press('Use');
  await press('Use Hearing docket');
  await expect(sheet).toContainText('Signed ' + accord + ' Accord.');
  if (proof === 'X1') {
    expect((await sheet.innerText()).match(/O\d\d at W\d\d/g)).toEqual(['O03 at W03']);
    await expect(sheet).toContainText('Complete X2. Watch the switch move the virtual MAC during failover');
    await expect(sheet).toContainText('The Atlas can take you there and back to W24.');
  } else await expect(sheet).toContainText('All 23 fieldwork proofs are present.');
  const directions = 'Only The Master of Two Worlds also needs X6 fieldwork. Walk W24 to W23. ' +
    'Use the MSS caliper to test both directions. Return W23 to W24.';
  if (proof !== 'X6') await expect(sheet).toContainText(directions);
  else await expect(sheet).not.toContainText(directions);
  await close();
  await press('Use Last Router');
  const plan = { policy: 'reject', summary: 'restored', route: 'dynamic', families: 'both', observers: 'full',
    style: 'echo', configuration: 'clear', prediction: 'L' };
  for (const [name, value] of Object.entries(plan)) await select(name, value);
  await press('Send the letter');
  for (const result of ['Your prediction matched.', 'M → G → L → H', 'H → L → R → G → M', 'same binding']) {
    await expect(sheet).toContainText(result);
  }
  if (proof === 'X1') await expect(sheet).toContainText('Follow the docket');
  if (proof === 'X2') await expect(sheet).toContainText('For The Master of Two Worlds, finish X6 fieldwork at W17 and W23.');
  await expect(button(/^Review The /)).toHaveCount(proof === 'X1' ? 0 : proof === 'X2' ? 1 : 2);
  if (proof !== 'X1') await expect(button('Review ' + endings.E2)).toBeEnabled();
  if (proof === 'X6') await expect(button('Review ' + endings.E3)).toBeEnabled();
  else await expect(button('Review ' + endings.E3)).toHaveCount(0);
  await close();
}

export async function recover(page: Page, accord: Accord, ticket: Return) {
  const { visit } = controls(page);
  const room = ticket === 'X2' ? 'W03' : 'W23';
  await visit(room);
  await play(page, accord, inputs(accord, ticket !== 'X2').filter(row => row.room === room), ticket);
  await visit('W24');
}
