// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T222 · Browser controls only. Reuse the field inputs of the T164 journeys,
// never their outcomes, timings, proposed evidence or campaign state.
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';

export type Letter = 'span' | 'courier' | 'archive' | 'compact' | 'blank';
export type Accord = 'Link-State' | 'DUAL';
type Input = { room: string; label: string } & (
  { kind: 'entry' | 'press' | 'key' | 'move' } |
  { kind: 'destination' | 'select' | 'choose' | 'fill'; value: string }
);

export function controls(page: Page) {
  const sheet = page.locator('dialog[open]').last();
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const press = (name: string | RegExp) => button(name).press('Enter');
  const here = (id: string) => expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', id);
  const close = () => page.keyboard.press('Escape');
  const roads = async () => { await press('Game'); await press('Walk or use the Atlas'); };
  const select = (name: string, value: string) => sheet.locator('select[name="' + name + '"]').selectOption(value);
  const visit = async (id: string) => {
    await roads();
    await sheet.getByLabel('Discovered rooms').selectOption('spec007:' + id);
    await press('Fast travel to ' + id);
    await here(id);
  };
  return { sheet, button, press, here, close, roads, select, visit };
}

/** Exercise both ways out, with no new preparation between cancellations.
 * The third review gets a distinct Tab and Enter on the named action. */
export async function sign(page: Page, label: string, action: string, terms: string[]) {
  const { press, button, close } = controls(page);
  const warning = page.getByRole('dialog', { name: action + '?', exact: true });
  const back = 'Back to preparation';
  for (const leave of ['Escape', back, action]) {
    await press(label);
    await expect(button(back)).toBeFocused();
    await expect(warning).toBeVisible();
    if (leave === 'Escape') {
      for (const text of [...terms, 'W09', 'W01', 'O09–O24', 'X4–X7', 'memory only']) {
        await expect(warning).toContainText(text);
      }
      await close();
    } else if (leave === back) {
      await page.keyboard.press('Enter');
    } else {
      await page.keyboard.press('Tab');
      await expect(button(action)).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await expect(warning).toHaveCount(0);
    if (leave !== action) await expect(button(label)).toBeFocused();
  }
}

async function closedGate(page: Page, next: string, missing: string[]) {
  const { roads, button, sheet, close } = controls(page);
  await roads();
  const locked = sheet.locator('.nq-walk > p').filter({ hasText: new RegExp('^' + next + ' .*Road closed') });
  await expect(locked).toHaveCount(1);
  for (const id of missing) await expect(locked).toContainText('(' + id + ')');
  expect((await locked.innerText()).match(/O\d\d/g)?.sort()).toEqual(missing);
  await expect(button(new RegExp('^Walk to ' + next))).toHaveCount(0);
  await expect(sheet.locator('select option[value="spec007:' + next + '"]')).toHaveCount(0);
  await close();
}

// For DUAL, take the northern branch first. Both harbor road tests must
// lose exactly one missing objective after completing the other branch.
function northernFirst(rows: Input[]) {
  const express = rows.findIndex(row => row.room === 'W18');
  const returnToPortal = rows.findIndex((row, i) => i > express && row.room === 'W17');
  const dominion = rows.findIndex(row => row.room === 'W19');
  const harbor = rows.findIndex(row => row.room === 'W24');
  expect(express).toBeGreaterThan(0);
  expect(returnToPortal).toBeGreaterThan(express);
  expect(dominion).toBeGreaterThan(returnToPortal);
  expect(harbor).toBeGreaterThan(dominion);
  const back: Input[] = [
    { room: 'W23', kind: 'destination', label: 'Atlas', value: 'W17' },
    { room: 'W17', kind: 'move', label: 'Fast travel to W17' },
  ];
  return [
    ...rows.slice(0, express), ...rows.slice(dominion, harbor), ...back,
    ...rows.slice(returnToPortal + 1, dominion), ...rows.slice(express, returnToPortal), ...rows.slice(harbor),
  ];
}

/** Start at W01 and rehearse a verdict before returning to the creek for
 * real proof. On Return at W09 only the later work must be earned again. */
export async function fieldwork(page: Page, accord: Accord, early: (() => Promise<void>) | 'return',
  letter: Letter = 'blank') {
  const courier = letter === 'courier';
  const archived = letter === 'archive' || letter === 'compact';
  const { here, sheet, button, press, select, close, visit } = controls(page);
  const trail = accord === 'DUAL' ? 'dual3' : 'link3';
  const { rows }: { rows: Input[] } = JSON.parse(readFileSync('docs/evidence/spec007/T164/raw/' + trail + '.json', 'utf8'));
  const visited = new Set<string>();
  const gates = new Map<string, [string, string[]]>([
    ['W04', ['W05', ['O04']]], ['W08', ['W09', ['O08']]], ['W17', ['W19', ['O17']]],
    ['W18', ['W24', accord === 'DUAL' ? ['O18'] : ['O18', 'O23']]],
    ['W23', ['W24', accord === 'DUAL' ? ['O18', 'O23'] : ['O23']]],
  ]);
  let separated = false;
  let dockets = 0;
  const path = accord === 'DUAL' ? northernFirst(rows) : rows;
  if (early === 'return') {
    const start = path.findIndex(row => row.room === 'W09');
    expect(start).toBeGreaterThan(0);
    path.splice(0, start + 1, { room: 'W09', kind: 'entry', label: 'Observatory' });
  }
  for (const row of path) {
    const { room, label, kind } = row;
    if (kind === 'entry' || kind === 'move') {
      if (kind === 'move') await press(new RegExp('^' + label));
      await here(room);
      const gate = gates.get(room);
      if (early !== 'return' && gate && !visited.has(room)) await closedGate(page, ...gate);
      visited.add(room);
      if (room === 'W07') {
        // Discovery alone must not fill the hole in the docket.
        await visit('W24');
        await press('Use');
        await press('Use Hearing docket');
        await expect(sheet).toContainText('O07 at W07');
        await expect(sheet).not.toContainText('All 23 fieldwork proofs are present.');
        await close();
        await visit('W07');
      }
    } else if (kind === 'press') {
      // Only the IC-E2 dispatch needs a separate envelope and release.
      if (!courier && room === 'W05' && label === 'Prepare the courier’s envelope') continue;
      if (room === 'W09' && label.startsWith('Review ')) {
        expect(label).toBe('Review ' + accord + ' Accord');
        await expect(button(/^Review .* Accord$/)).toHaveCount(2);
        await sign(page, label, 'Sign the ' + accord + ' Accord', [
          'will close for this run', 'Null0', 'W15', 'W22', 'W24',
          accord === 'DUAL' ? 'EIGRP for IPv6' : 'OSPFv3',
          accord === 'DUAL' ? 'feasible successor' : 'recalculate the shortest paths',
        ]);
        await expect(button(/^Review .* Accord$/)).toHaveCount(0);
        await expect(sheet).toContainText('O09 verified · ' + accord + ' Accord signed.');
        await expect(sheet).toContainText('Signed in memory for this guest adventure.');
        continue;
      }
      if (room === 'W09' && label.startsWith('Sign ')) continue;
      await press(!courier && room === 'W05' && label === 'Release the Last Courier' ? 'Predict and send' : label);
      if (label === 'File O11' || label === 'File both returns') {
        const example = sheet.locator('.nq-plate');
        await expect(example.locator('.nq-plate-example')).toHaveText('You signed the ' + accord + ' Accord.');
        await expect(example.getByRole('heading')).toContainText('Link-State Accord example');
        if (label === 'File O11') await expect(example).toContainText('since the route last settled');
      }
      if (label === 'Send 1,281 bytes') {
        await expect(sheet).toContainText('quotes 1,232 bytes of the oversized packet');
      }
      if (room === 'W01' && label === 'Use NQ letter' && !separated && archived) {
        separated = true;
        const copy = letter === 'archive';
        await expect(sheet).toContainText(copy ? 'Archived copy' : 'Supplied example');
        await expect(sheet).toContainText('IC-E3 seals the Postern in both directions');
        await sheet.locator('input[name="oldReceipt"][value="' + (copy ? 'prior service only' : 'none') + '"]').check();
        await sheet.locator('input[name="transmission"][value="fresh isolated test"]').check();
        await press('Separate the records');
        await expect(sheet).toContainText(copy ? 'The old stamp stays in the archive' : 'The receipt stays blank');
      }
      if (room === 'W05' && label === 'Prepare the courier’s envelope') {
        await expect(sheet).toContainText('Installed match');
        await expect(sheet).toContainText('No frame has left R5');
        await expect(button('Release the Last Courier')).toBeEnabled();
      }
      if (letter === 'span' && room === 'W06' && label === 'Break the distant bridge') {
        for (const text of ['1,200 ms', 'BFD stays up', 'Root Bailiff']) await expect(sheet).toContainText(text);
        await sheet.locator('input[name="detector"][value="primary-echo"]').check();
        await press('Send the observation');
      }
      if (label === 'Seal and send' && room === 'W01') {
        if (archived || letter === 'blank') await expect(sheet).toContainText('isolated Wilderness link');
        else await expect(sheet).toContainText('O01 complete. Both MACs changed');
        await expect(sheet).toContainText('Remote delivery is unverified by this one-hop test.');
      }
      if (label === 'Use Dora' && accord === 'DUAL') await expect(sheet).toContainText('Abraham’s summary assignment is closed.');
      if (label === 'Use Eddie' && accord === 'Link-State') await expect(sheet).toContainText('Eddie’s hub assignment is closed.');
      if (label === 'Use Hearing docket') {
        ++dockets;
        for (const text of ['Hearing open', 'Walk out by W18 or W23', 'Signed ' + accord + ' Accord.']) {
          await expect(sheet).toContainText(text);
        }
        if (early === 'return') {
          await expect(sheet).toContainText('All 23 fieldwork proofs are present.');
          await expect(sheet).not.toContainText('Missing fieldwork');
          await close();
          await press('Use Last Router');
          break;
        } else if (dockets === 1) {
          expect(visited.size).toBe(23);
          expect(visited.has('W07')).toBe(false);
          for (const text of ['O07 at W07', 'metric 16', 'Use the Atlas to reach W08', 'then take the creek road to W07']) {
            await expect(sheet).toContainText(text);
          }
          await close();
          await press('Use Last Router');
          await early();
          // The next Escape in the original inputs leaves the open hearing.
        } else {
          await expect(sheet).toContainText('All 23 fieldwork proofs are present.');
          await expect(sheet).not.toContainText('Missing fieldwork');
        }
      }
      if (label === 'Use Last Router') break;
    } else if (kind === 'key') {
      expect(label).toBe('Escape');
      await close();
    } else if (kind === 'destination') {
      if (row.value === 'W08') {
        await expect(sheet.locator('select option[value="spec007:W07"]')).toHaveCount(0);
        await expect(sheet).toContainText('Fieldwork missing from the hearing');
      }
      await sheet.getByLabel('Discovered rooms').selectOption('spec007:' + row.value);
    } else if (kind === 'select') {
      await select(label, row.value);
    } else if (kind === 'choose') {
      const value = row.value;
      if (!courier && room === 'W05' && label === 'adjacency' && value === 'a10') continue;
      const choice = label === 'footbridge' ? sheet.getByRole('radio', { name: value === 'None' ? value : / and / })
        : sheet.locator('input[name="' + label + '"][value="' + value + '"]');
      await choice.check();
    } else if (kind === 'fill') {
      const input = room === 'W02' ? sheet.getByLabel(label)
        : ['id', 'AAAA'].includes(label) ? sheet.getByRole('textbox')
        : label.startsWith('length') ? sheet.getByRole('textbox').nth(Number(label.at(-1)))
        : sheet.locator('input[name="' + label + '"]');
      await input.fill(row.value);
    } else throw Error('Unrecognized field input ' + kind);
  }
  expect(separated).toBe(archived && early !== 'return');
  expect(dockets).toBe(early === 'return' ? 1 : 2);
  expect(visited.size).toBe(early === 'return' ? 16 : 24);
  await here('W24');
}
