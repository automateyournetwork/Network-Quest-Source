// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';
import { controls, type Accord, type Letter } from './fieldwork';
import { dispatchRecord, endings, hearing, type Ending } from './hearing';
import { gate, originResult, titles } from './origins';

const objectives = Array.from({ length: 24 }, (_, i) => 'O' + String(i + 1).padStart(2, '0'));
const kept = [...objectives.slice(0, 8), 'X1', 'X2'].join(', ');
const retired = [...objectives.slice(8), 'X6'].join(', ');
const all = [...objectives, 'X1', 'X2', 'X6'].join(', ');
const earlier = {
  span: ['R12 · Last outcome E02 (copper)', 'C12 · Span Works · IC-E1 · The Quiet Crown'],
  courier: ['Unvisited', 'C12 · Courier Escort · IC-E2 · One Good Branch'],
  archive: ['Unvisited', 'C12 · Courier Escort · IC-E3 · The Closed Postern'],
  compact: ['Unvisited', 'C12 · Courier Escort · IC-E3 · The Closed Postern'],
  blank: ['Unvisited', 'Unvisited'],
};
const source = {
  span: 'IC-E1 · The Quiet Crown · The Spare Road', courier: 'IC-E2 · One Good Branch · The Last Courier',
  archive: 'The Dead Letter · archived copy', compact: 'The Dead Letter · supplied example',
  blank: 'Direct start · supplied letter · The Blank Atlas',
};
const segment = (n: number) => 'Run 1 · Segment ' + n;
const reference = (record: string, label: string) => {
  const id = record.split(/\n+/).find(row => row.startsWith(label + ' · '))?.slice(label.length + 3);
  expect(id, label).toMatch(/^[0-9a-f-]{36}$/);
  return id!;
};

type Signed = {
  accord: Accord; ending: Ending; signature: string; record: string; story: string[];
  runId: string; segmentId: string; proofId: string; accordId: string; verdictId: string;
};

/** Check actual earlier letters, not just the summary of a segment in the register. */
async function archived(page: Page, letter: Letter, history: Signed[]) {
  const panel = controls(page).sheet.locator('.nq-dispatch');
  const archive = panel.locator(':scope > details').filter({ hasText: 'Archived endings' });
  if (history.length === 0) return expect(archive).toHaveCount(0);
  await archive.getByText('Archived endings · ' + history.length, { exact: true }).press('Enter');
  await expect(archive).toContainText('They grant no fresh proof.');
  for (const [index, original] of history.entries()) {
    const heading = [segment(index + 1), titles[letter], original.accord + ' Accord', endings[original.ending]].join(' · ');
    const entry = archive.locator(':scope > details').filter({ hasText: heading });
    await entry.getByText(heading, { exact: true }).press('Enter');
    await entry.getByText('Earlier dispatch record', { exact: true }).press('Enter');
    const record = await entry.locator(':scope > details').innerText();
    expect(record.replace('Earlier dispatch record', 'Dispatch record')).toBe(original.record);
    // The current dispatch prints origin and limitation together under its
    // result. The archive brackets the same result with those two lines.
    const paragraphs = await entry.locator(':scope > p').allTextContents();
    expect([...paragraphs.slice(1, -1), paragraphs[0] + ' ' + paragraphs.at(-1)]).toEqual(original.story);
  }
}

/** The story, route readings and UUIDs are all read through the player UI. */
export async function signAndRead(page: Page, letter: Letter, accord: Accord, ending: Ending,
  history: Signed[] = []): Promise<Signed> {
  const { press, sheet, close } = controls(page);
  await hearing(page, accord, ending);
  const { text, record } = await dispatchRecord(page, titles[letter], accord, ending);
  originResult(letter, ending, text, record);
  const replay = history.length === 2;
  const historical = replay && letter === 'blank';
  expect(text.includes('Historical exercise. Repeating the dispatch grants no crossing.')).toBe(historical);
  expect(record).toContain(replay ? 'Run 2 · Segment 1' : segment(history.length + 1));
  const story = (await sheet.locator('.nq-dispatch > p').allTextContents()).slice(0, -1);
  const current = {
    accord, ending, record, story, signature: accord + ' Accord · EW-' + ending + ' · ' + endings[ending],
    runId: reference(record, 'Expedition'), segmentId: reference(record, 'Segment'),
    proofId: reference(record, letter === 'span' ? 'O06' : letter === 'courier' ? 'O05' : 'O01'),
    accordId: reference(record, accord + ' Accord'), verdictId: reference(record, endings[ending]),
  };
  for (const past of history) {
    expect(current.runId === past.runId).toBe(!replay);
    expect(current.proofId === past.proofId).toBe(!replay);
    expect(current.segmentId).not.toBe(past.segmentId);
    expect(current.accordId).not.toBe(past.accordId);
    expect(current.verdictId).not.toBe(past.verdictId);
  }
  await archived(page, letter, history);
  await press('Continue');
  const sealed = letter === 'archive' || letter === 'compact';
  for (const line of [titles[letter], 'Quartermaster’s Invitation', 'future boundary', 'No transport is simulated.',
    letter === 'compact' || letter === 'blank' ? 'No C12 receipt for this letter.' : 'C12 receipt · “',
    sealed ? 'IC-E3 keeps the Postern sealed in both directions.' : letter === 'blank'
      ? 'No current city ruling.' : 'The city has a filed gateway receipt.',
    ending === 'E4' ? 'IPv4 · not verified' : 'IPv4 · verified',
    ending === 'E3' ? 'IPv6 · verified' : 'IPv6 · not verified',
    ending === 'E4' ? 'The onward question stays open.' : 'Onward question closed for the IPv4 pair']) {
    await expect(sheet).toContainText(line);
  }
  if (sealed) await expect(sheet).toContainText('Field test only');
  if (historical) await expect(sheet).toContainText('Historical exercise');
  await close();
  return current;
}

export async function restart(page: Page, letter: Letter, history: Signed[]) {
  const { sheet, press, button, close, here, roads } = controls(page);
  const returning = history.length === 1;
  const action = returning ? 'Return to the Observatory' : 'Replay the Wilderness';
  const destination = returning ? 'W09' : 'W01';
  const latest = history.at(-1)!;
  const origin = source[letter];
  const entry = 'Origin ' + origin;
  const register = async () => { await press('Game'); await press('Expedition register'); };
  const party = async () => {
    await press(/^Party/);
    const options = sheet.locator('.nq-trail-party select option');
    await expect(options.filter({ hasText: /^Nadia · (ready|travelling)$/ })).toHaveCount(1);
    const roster = await options.allTextContents();
    await close();
    return roster;
  };
  const card = sheet.locator('.nq-register-sheet');
  const checkCurrent = async () => {
    await here('W24');
    await expect(card.locator('dd')).toHaveText([...earlier[letter], 'W24 · ' + entry + ' · ' + latest.signature]);
  };
  const roster = await party();
  await register();
  await checkCurrent();
  const back = 'Back to preparation';
  for (const decision of ['Escape', back, action]) {
    await press(action);
    await expect(button(back)).toBeFocused();
    const dispatch = returning ? 'Current letter' : letter === 'blank' ? 'Historical exercise · no new dispatch' : 'Eligible dispatch';
    for (const phrase of [
      dispatch + ' · ' + origin, 'Current choices · ' + latest.signature, 'This changes only your adventure in this tab.',
      'the Underworld and the Iron City', ...(returning ? ['Restart at W09', 'O09–O24', 'X4–X7', 'Spider’s Perfect Web']
        : ['restart at W01', 'O01–O24', 'tickets X1–X8']),
    ]) await expect(card).toContainText(phrase);
    for (const label of ['Earned credit kept · ' + (returning ? kept : 'None'), 'Earned credit retired · ' + (returning ? retired : all)]) {
      await expect(card.getByText(label, { exact: true })).toBeVisible();
    }
    if (decision === action) {
      await page.keyboard.press('Tab');
      await expect(button(action)).toBeFocused();
      await page.keyboard.press('Enter');
      break;
    }
    await page.keyboard.press(decision === back ? 'Enter' : 'Escape');
    await expect(button(action)).toBeFocused();
    await expect(sheet).toContainText('Cancelled. No changes requested.');
    await checkCurrent();
    if (decision === back) {
      await press('Keep playing');
      await press('Use');
      await press('Use Last Router');
      expect((await dispatchRecord(page, titles[letter], latest.accord, latest.ending)).record).toBe(latest.record);
      await close();
      await register();
    }
  }
  await here(destination);
  await register();
  const incoming = !returning && letter === 'blank' ? 'Historical exercise · no new dispatch · ' + origin : entry;
  await expect(card.locator('dd')).toHaveText([...earlier[letter], destination + ' · ' + incoming + ' · No accord · No verdict']);
  await card.getByText('Past Wilderness segments (' + history.length + ')', { exact: true }).press('Enter');
  const rows = card.locator('details[open] li');
  await expect(rows).toHaveCount(history.length);
  for (const [i, original] of history.entries()) {
    const row = rows.nth(i);
    await expect(row).toContainText(segment(i + 1) + ' · ' + original.signature);
    await expect(row).toContainText(entry);
    await expect(row).toContainText('Credit at retirement · ' + all);
  }
  if (returning) {
    // Inspect the new segment's own balance rather than trusting the old
    // warning. Back out without spending the retained credit.
    await press(action);
    await expect(card.getByText('Earned credit kept · ' + kept, { exact: true })).toBeVisible();
    await expect(card).toContainText('Earned credit retired · None');
    await press(back);
  } else {
    for (const name of ['Return to the Observatory', 'Replay the Wilderness']) await expect(button(name)).toHaveCount(0);
    await expect(sheet).toContainText('first accord');
  }
  await press('Keep playing');
  expect(await party()).toEqual(roster);
  await roads();
  const rooms = sheet.getByLabel('Discovered rooms');
  await expect(rooms.locator('option')).toHaveCount(returning ? 24 : 1);
  const observations = sheet.locator('[aria-label="Network observations"] li strong');
  if (returning) {
    await expect(observations).toHaveText(['Road drawn · W01', 'Settlement lit · W05',
      'Destination faded · W07', 'Settlement lit · W08']);
    await rooms.selectOption('spec007:W24');
    await expect(button('Fast travel to W24')).toHaveCount(0);
    await expect(sheet).toContainText('Closed');
  } else {
    await expect(observations).toHaveCount(0);
    await expect(sheet).toContainText('Your first verified observation will leave an ink mark here.');
    await expect(rooms).toHaveValue('spec007:W01');
    await gate(page, letter);
  }
  await close();
  if (returning) {
    await press('Use');
    await press('Use Dijkstra');
    await expect(button('Compare the neighbours')).toBeEnabled();
    await expect(button(/^(Review|Sign) .* Accord$/)).toHaveCount(0);
    await close();
  }
}
