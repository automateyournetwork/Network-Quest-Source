// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { WildernessSnapshot } from '../../../../../src/state/wilderness/campaign-types';
import { earlierView } from '../../../../../src/state/migrations/wilderness-origins';
import { game, stageGuestGrant } from '../game';
import { legacy } from '../resume-path';
import { controls, type Letter } from './fieldwork';
import { type Ending } from './hearing';

export const titles = {
  span: 'The Spare Road', courier: 'The Last Courier',
  archive: 'The Dead Letter', compact: 'The Dead Letter', blank: 'The Blank Atlas',
} as const;
const example = (id: string): WildernessSnapshot =>
  JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + id + '.json', 'utf8'));

// Use only earlier history. No current observations, Atlas stops, choices,
// companions or Wilderness runs enter the browser with the guest grant.
function startingImage(letter: Letter) {
  if (letter === 'blank') return undefined;
  if (letter === 'span') return legacy();
  if (letter === 'courier') return JSON.parse(readFileSync('tests/fixtures/spec007/T052/records.json', 'utf8')).courier;
  return earlierView(example(letter));
}

export async function enter(page: Page, files: Parameters<typeof stageGuestGrant>[1], letter: Letter) {
  const { press, button, sheet, here, close, roads } = controls(page);
  const documents: string[] = [], reads: number[] = [];
  const image = startingImage(letter);
  page.on('request', req => { if (req.isNavigationRequest()) documents.push(req.url()); });
  page.on('response', res => { if (res.url() === game + 'earned.json') reads.push(res.status()); });
  const { traffic, errors } = await stageGuestGrant(page, files);
  if (letter !== 'blank') {
    expect(image).toMatchObject({ saveSchemaVersion: 2 });
    expect(image.episodes.spec007).toBeUndefined();
    // Last registered handler wins. This is the one edition response that
    // differs from the 204 start, exactly as in openGame's v2 fixture path.
    await page.route(game + 'earned.json', async route => {
      expect(route.request().method()).toBe('GET');
      await route.fulfill({ json: image, headers: { 'Test-Preview': 'no', 'Test-Level-Three': 'yes' } });
    });
  }
  await page.goto(game);
  await press('Start Level 3 · The Endless Wilderness');
  if (letter === 'archive' || letter === 'compact') {
    await expect(sheet).toContainText('IC-E3 seals');
    await expect(sheet).toContainText(letter === 'archive' ? 'Archived copy' : 'Supplied example');
    await expect(button('Cross to the Outer Postern')).toHaveCount(0);
    await press('Investigate the Dead Letter');
  } else if (letter === 'blank') {
    await press('Begin at the Outer Postern');
  } else {
    await expect(sheet).toContainText(titles[letter]);
    await expect(sheet).toContainText(letter === 'span' ? 'W06' : 'W05');
    await press('Resume earlier adventure');
    await expect(page.locator('.nq-city-visit h1')).toHaveText('Wilderness Postern');
    await expect(page.locator('.postern-address em')).toHaveText('Local receipt filed');
    await expect(page.locator('[data-wilderness-postern] .postern-gate')).toHaveAttribute('data-order', 'service');
    await press('Check Wilderness routes');
    await expect(sheet).toContainText(titles[letter]);
    await press('Cross to the Outer Postern');
  }
  await here('W01');
  await expect(page.locator('.nq-guest-stage')).toContainText(titles[letter]);
  await press('Sound and reading');
  await press('Low detail');
  await expect(button('Low detail')).toHaveAttribute('aria-pressed', 'true');
  await close();
  await roads();
  await gate(page, letter);
  await close();
  return () => {
    expect(documents).toEqual([game]);
    expect(reads).toEqual([letter === 'blank' ? 204 : 200]);
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
    expect(page.context().pages()).toHaveLength(1);
  };
}

export async function gate(page: Page, letter: Letter) {
  const { sheet, button } = controls(page);
  if (letter === 'span' || letter === 'courier') {
    await expect(button('Return to C12 · Wilderness Postern')).toBeEnabled();
  } else {
    await expect(button(/^Return to C12/)).toHaveCount(0);
    await expect(sheet).toContainText(letter === 'blank' ? 'The Postern is closed' : 'IC-E3 seals the Postern in both directions');
  }
}

export function originResult(letter: Letter, ending: Ending, text: string, record: string) {
  const report = ending === 'E4';
  const archive = letter === 'archive' || letter === 'compact';
  if (archive) {
    expect(text).toContain(letter === 'archive' ? 'Archived copy. The old receipt covers only the local gateway.'
      : 'Supplied example. Old receipt left blank. Only the earlier service verdict survives.');
    expect(text).toContain(report ? 'The Postmistress files a copy of your field report beside the sealed gate'
      : 'The Postmistress files your round trip under Wilderness tests');
    expect(text).toContain('The field test sent no packet through the isolated city.');
    expect(text).toContain('IC-E3 seals the Postern in both directions.');
    expect(record).toContain('Shutdown run · 00000052-0000-4000-8000-000000000070');
    expect(record).toContain('Shutdown verdict · 00000052-0000-4000-8000-000000000098');
  } else if (letter === 'span') {
    expect(text).toContain('IC-E1 · Original letter filed at C12.');
    expect(text).toContain(report ? 'The Root Bailiff draws a gap where your evidence ends'
      : 'The Root Bailiff pins both maps to a tree');
    expect(text).toContain('The restored city span showed local resilience only.');
    expect(text).toContain('The IC-E1 handover is filed.');
  } else if (letter === 'courier') {
    expect(text).toContain('IC-E2 · Original letter filed at C12.');
    expect(text).toContain(report ? 'The courier slips a copy of your report into the return envelope'
      : 'The courier follows your finger back to M.');
    expect(text).toContain('Birch carried the dispatch. The missing city span stayed on the next shift’s list.');
    expect(text).toContain('The IC-E2 handover is filed.');
  } else {
    expect(text).toContain(report ? 'Atlas writes “Journey unverified”' : 'Atlas fills the blank page');
    expect(text).toContain('It earns no Underworld or Iron City achievement.');
    expect(record).not.toMatch(/city run|Hall verdict|C12 receipt|Shutdown/);
  }

  if (letter !== 'blank') {
    // Expected references belong to the original v2 history, independently
    // fixed by T052, T056 and the reader examples.
    const [source, verdict, receipt] = letter === 'span'
      ? ['00000036-0000-4000-8000-000000000002', '00000036-0000-4000-8000-000000000205', '00000056-0000-4000-8000-000000000182'] as const
      : ['661c49b8-1106-4860-950c-216ccf68bcfa', '00000052-0000-4000-8000-0000000000' + (archive ? '35' : '66'),
        '00000052-0000-4000-8000-0000000000' + (archive ? '36' : '68')] as const;
    expect(record).toContain('Source city run · ' + source);
    expect(record).toContain('Hall verdict · ' + verdict);
    if (letter === 'compact') expect(record).not.toContain('C12 receipt');
    else expect(record).toContain('C12 receipt · ' + receipt);
    if (!archive) expect(record).not.toContain('Shutdown');
  }
  const field = letter === 'span' ? 'O06' : letter === 'courier' ? 'O05' : 'O01';
  expect(record).toMatch(new RegExp(field + ' · [0-9a-f-]{36}'));
}
