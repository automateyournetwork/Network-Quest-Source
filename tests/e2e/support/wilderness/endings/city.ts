// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';
import { openFrame } from '../../adventure-controls';
import { controls } from './fieldwork';
import { dispatchRecord } from './hearing';
import type { signAndRead } from './history';
import { titles } from './origins';

/** Retire the issuing city after a signed hearing. A new city has no ruling,
 * yet the service record and outcome still belong to the original letter. */
export async function replayCity(page: Page, letter: 'span' | 'courier', original: Awaited<ReturnType<typeof signAndRead>>) {
  const { press, sheet, button, here, visit, roads, close } = controls(page);
  const span = letter === 'span';
  const verdict = span ? 'IC-E1 · The Quiet Crown' : 'IC-E2 · One Good Branch';
  const receipt = original.record.split(/\n+/).find(line => line.startsWith('Source city run'))!.split(' · ')[1]!;
  const city = page.locator('.nq-city-visit h1');
  const replay = 'Replay Iron City';
  const back = 'Back to preparation';
  await visit('W01');
  await roads();
  await press('Return to C12 · Wilderness Postern');
  await expect(city).toHaveText('Wilderness Postern');
  await expect(page.locator('.postern-address em')).toHaveText('Local receipt filed');

  const warning = page.getByRole('dialog', { name: replay, exact: true });
  for (const option of ['Escape', back, 'Retire this run and replay from C01']) {
    await press(replay);
    await expect(button(back)).toBeFocused();
    for (const line of [verdict, 'All eight objectives', 'Underworld', 'This guest replay', 'no account slot']) {
      await expect(warning).toContainText(line);
    }
    if (option === 'Escape') await close();
    else await press(option);
    await expect(warning).toHaveCount(0);
    if (option === back || option === 'Escape') {
      await expect(city).toHaveText('Wilderness Postern');
      await expect(button(replay)).toBeFocused();
    }
  }
  await expect(city).toHaveText('Threshold Customs');
  await expect(button(replay)).toHaveCount(0);
  await page.getByText('Earlier Iron City runs', { exact: true }).press('Enter');
  const oldCity = page.locator('.city-epilogue[data-run-id="' + receipt + '"]');
  await expect(oldCity).toBeVisible();
  await expect(oldCity).toContainText(verdict);
  await expect(oldCity).toContainText(span ? 'Alder A2–Cedar C1 is back in service.'
    : 'Alder A2–Cedar C1 remains unavailable. The surviving path through Birch has no spare.');
  if (span) await expect(oldCity).toContainText('Underworld E02 · copper');

  const closed = 'The Postern is closed. Iron City needs a signed ruling from the Hall.';
  await openFrame(page, 'Game', control => control.press('Enter'));
  await press('Resume Level 3 · The Endless Wilderness');
  await expect(sheet).toContainText(titles[letter]);
  await expect(sheet).toContainText(closed);
  await expect(button('Cross to the Outer Postern')).toHaveCount(0);
  await press(/^Resume at W01/);
  await here('W01');
  await roads();
  await expect(button(/^Return to C12/)).toHaveCount(0);
  await expect(sheet).toContainText('The Postern is closed');
  await close();
  await visit('W24');
  await press('Use');
  await press('Use Last Router');
  const reread = await dispatchRecord(page, titles[letter], original.accord, original.ending);
  expect(reread.record).toBe(original.record);
  const story = await sheet.locator('.nq-dispatch > p').allTextContents();
  expect(story.slice(0, -1)).toEqual(original.story);
  expect(story.at(-1)).toBe('Iron City now · ' + closed);
  await expect(button(/^(Sign|Review) The /)).toHaveCount(0);
  await close();
  await press('Game');
  await press('Expedition register');
  const rows = sheet.locator('.nq-register-sheet dd');
  await expect(rows.nth(0)).toHaveText(span ? 'R12 · Last outcome E02 (copper)' : 'Unvisited');
  await expect(rows.nth(1)).toHaveText('C01 · No charter · No ruling');
  await expect(rows.nth(2)).toContainText('W24 · Origin ' + verdict + ' · ' + titles[letter] + ' · ' + original.signature);
  await press('Replay the Wilderness');
  await expect(sheet).toContainText('Historical exercise · no new dispatch · ' + verdict + ' · ' + titles[letter]);
  await expect(button(back)).toBeFocused();
  await close();
  await expect(button('Replay the Wilderness')).toBeFocused();
}
