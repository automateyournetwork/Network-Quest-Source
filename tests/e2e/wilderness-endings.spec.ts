// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T222 part 1 · a clean guest on every route, using only the play surface.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { deserialize } from 'node:v8';
import { expect, test, type Page } from '@playwright/test';
import { buildGuestGrant, game, stageGuestGrant } from './support/wilderness/game';
import { controls, fieldwork } from './support/wilderness/endings/fieldwork';
import { dispatchRecord, endings, hearing, type Ending } from './support/wilderness/endings/hearing';

test.describe.configure({ mode: 'default', timeout: 360_000 });
test.use({ trace: 'off' });

// EW-A01. Follow a circuit of the 29 declared walk edges in spec order by
// region, in both directions. A fast travel button cannot stand in for an exit.
async function circuit(page: Page) {
  const { roads, press, here } = controls(page);
  const route = ('24 18 17 15 13 12 11 09 08 07 05 04 03 01 02 03 02 01 03 04 05 06 05 07 08 06 08 09 10 ' +
    '09 11 12 10 12 13 14 13 15 16 14 16 15 17 19 20 21 22 20 22 23 22 21 20 19 17 18 24 23 24').split(' ');
  const walked = new Set<string>();
  let from = route[0]!;
  for (const to of route.slice(1)) {
    await roads();
    await press(new RegExp('^Walk to W' + to));
    await here('W' + to);
    walked.add(from + '-' + to);
    from = to;
  }
  expect(walked.size).toBe(58);
  for (const [i, id] of route.entries()) {
    if (i) expect(walked.has(id + '-' + route[i - 1])).toBe(true);
  }
}

test.describe('EW-T222 · Blank Atlas from a clean title', () => {
  let files: Awaited<ReturnType<typeof buildGuestGrant>>;
  test.beforeAll(async () => {
    // A recorded run can share one immutable *build* with the One Letter
    // traversal across workers. Both paths serve the same guest entry.
    const shared = process.env['NQ_ONE_LETTER_BUILD'];
    files = shared ? deserialize(readFileSync(shared)) : await buildGuestGrant();
    const rows = Array.from(files, ([name, bytes]) => [name, createHash('sha256').update(bytes).digest('hex')] as const)
      .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    console.log('EW-T222 guest files', rows.length, createHash('sha256').update(JSON.stringify(rows)).digest('hex'));
  });

  for (const accord of ['Link-State', 'DUAL'] as const) for (const ending of Object.keys(endings) as Ending[]) {
    test(accord + ' · EW-' + ending + ' · ' + endings[ending], async ({ page, browser }) => {
      page.setDefaultTimeout(12_000);
      const { press, button, close, sheet, visit } = controls(page);
      const documents: string[] = [], grants: number[] = [];
      page.on('request', request => { if (request.isNavigationRequest()) documents.push(request.url()); });
      page.on('response', response => { if (response.url() === game + 'earned.json') grants.push(response.status()); });
      const { traffic, errors } = await stageGuestGrant(page, files);
      const origin = 'The Blank Atlas';
      const title = endings[ending];
      await test.step('Begin with an unstamped letter and no existing campaign', async () => {
        await page.goto(game);
        await press('Start Level 3 · The Endless Wilderness');
        await press('Begin at the Outer Postern');
        await expect(page.locator('.nq-guest-stage')).toContainText(origin);
        expect(grants).toEqual([204]);
        await press('Sound and reading');
        await press('Low detail');
        await expect(button('Low detail')).toHaveAttribute('aria-pressed', 'true');
        await close();
      });
      await test.step('Earn the accord, visit early, then follow the docket to fix O07', async () => {
        await fieldwork(page, accord, () => hearing(page, accord, ending, true));
      });
      const record = await test.step('Sign only after recovery, then read the report and the sealed letter', async () => {
        await hearing(page, accord, ending);
        const { text, record } = await dispatchRecord(page, origin, accord, ending);
        expect(text).toContain('Unstamped example from Atlas. No city receipt.');
        expect(text).toContain('It earns no Underworld or Iron City achievement.');
        expect(text).toContain(ending === 'E4' ? 'Atlas writes “Journey unverified”'
          : 'Atlas fills the blank page with the outward journey and the answer');
        expect(text).not.toMatch(/Source city run|Hall verdict|Shutdown verdict|The Postmistress/);
        await press('Continue');
        for (const line of ['Quartermaster’s Invitation', 'future boundary', 'No C12 receipt for this letter.',
          'No current city ruling.', '1, 3, 4, 3', 'Bundle 2 is missing.', 'No transport is simulated.',
          ending === 'E4' ? 'IPv4 · not verified' : 'IPv4 · verified',
          ending === 'E3' ? 'IPv6 · verified' : 'IPv6 · not verified']) await expect(sheet).toContainText(line);
        if (ending === 'E4') await expect(sheet).toContainText('The onward question stays open.');
        await close();
        return record;
      });
      await test.step('The station guide, Talk and Notebook agree that the hearing is closed', async () => {
        if (ending === 'E4') await expect(page.locator('.nq-guest-stage')).toContainText('Delivery unverified');
        await press('Sound and reading');
        await press('Text scene');
        await close();
        const guide = page.getByRole('table', { name: 'Station guide' });
        await expect(guide).toContainText('reread your signed verdict');
        await expect(guide).not.toContainText('Review before signing');
        await press('Talk');
        for (const station of ['Last Router', 'Quartermaster']) {
          await press('Talk to ' + station);
          await expect(sheet.getByRole('heading', { name: 'Before the verdict · ' + station, exact: true })).toBeVisible();
          await close();
        }
        await press('Notebook');
        await expect(sheet).toContainText('Signed ' + title);
        await expect(sheet).toContainText('Use Quartermaster to read your dispatch');
        await expect(sheet).not.toContainText('try a remedy');
        await close();
        await press('Sound and reading');
        await press('Text scene');
        await close();
      });
      if (ending === 'E1' && accord === 'Link-State') {
        await test.step('Walk all 29 roads both ways after signing', () => circuit(page));
      } else {
        await visit('W09');
        await press('Use');
        await press('Use Dijkstra');
        await expect(sheet).toContainText(accord + ' Accord already signed.');
        await expect(button(/^(Review|Sign).* Accord$/)).toHaveCount(0);
        await close();
        await visit('W24');
      }
      await test.step('Reopen a closed hearing and verify unchanged choice, receipt and register', async () => {
        await press('Walk');
        await press('Walk to Last Router');
        await expect(page.locator('.nq-shell-status:visible')).toContainText('The hearing is closed.');
        await press('Use');
        await press('Use Hearing docket');
        await expect(sheet).toContainText('Hearing closed. Signed ' + title);
        await expect(sheet).toContainText('All 23 fieldwork proofs are present.');
        await close();
        await press('Use Last Router');
        expect((await dispatchRecord(page, origin, accord, ending)).record).toBe(record);
        await expect(button(/^(Sign|Review) The /)).toHaveCount(0);
        await close();
        await press('Game');
        await press('Expedition register');
        await expect(sheet).toContainText('W24 · Origin Direct start · supplied letter · ' + origin);
        await expect(sheet).toContainText(accord + ' Accord · EW-' + ending + ' · ' + title);
        await expect(button('Return to the Observatory')).toBeEnabled();
        await expect(button('Replay the Wilderness')).toBeEnabled();
      });
      expect(documents).toEqual([game]);
      expect(grants).toEqual([204]);
      expect(traffic).toEqual(['api/v1/session']);
      expect(errors).toEqual([]);
      expect(page.context().pages()).toHaveLength(1);
      test.info().annotations.push({ type: 'engine', description: browser.version() });
    });
  }
});

// EW-T222 part 2 · earlier adventures supply dispatches, never Wilderness proofs.
import { replayCity } from './support/wilderness/endings/city';
import { enter } from './support/wilderness/endings/origins';
import { restart, signAndRead } from './support/wilderness/endings/history';

test.describe('EW-T222 · origin and replay', () => {
  let files: Awaited<ReturnType<typeof buildGuestGrant>>;
  test.beforeAll(async () => {
    const shared = process.env['NQ_ONE_LETTER_BUILD'];
    files = shared ? deserialize(readFileSync(shared)) : await buildGuestGrant();
    const rows = Array.from(files, ([name, bytes]) => [name, createHash('sha256').update(bytes).digest('hex')] as const)
      .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    console.log('EW-T222 origins guest files', rows.length, createHash('sha256').update(JSON.stringify(rows)).digest('hex'));
  });
  for (const letter of ['span', 'courier', 'archive', 'compact', 'blank'] as const) {
    for (const accord of ['Link-State', 'DUAL'] as const) for (const ending of Object.keys(endings) as Ending[]) {
      test([letter, accord, 'EW-' + ending].join(' · '), async ({ page, browser }) => {
        page.setDefaultTimeout(12_000);
        const audit = await enter(page, files, letter);
        await test.step('Do the origin-specific fieldwork and recover the missing creek proof', async () => {
          await fieldwork(page, accord, () => hearing(page, accord, ending, true), letter);
        });
        const first = await test.step('Read the verdict, provenance and onward question', () =>
          signAndRead(page, letter, accord, ending));
        await test.step('Cancel twice, then retire the later work and return to W09', () =>
          restart(page, letter, [first]));
        const other = accord === 'DUAL' ? 'Link-State' : 'DUAL';
        const next = { E1: 'E4', E2: 'E3', E3: 'E2', E4: 'E1' } as const;
        const second = await test.step('Rebuild the web, change accord and verdict and check the first letter', async () => {
          await fieldwork(page, other, 'return', letter);
          return signAndRead(page, letter, other, next[ending], [first]);
        });
        await test.step('Cancel twice, then retire all credit and replay from W01', () =>
          restart(page, letter, [first, second]));
        await test.step('Prove every region again and compare both signed letters after a third outcome', async () => {
          const third = ({ E1: 'E2', E2: 'E4', E3: 'E1', E4: 'E3' } as const)[ending];
          await fieldwork(page, accord, () => hearing(page, accord, third, true), letter);
          await signAndRead(page, letter, accord, third, [first, second]);
        });
        audit();
        test.info().annotations.push({ type: 'engine', description: browser.version() });
      });
    }
  }

  for (const letter of ['span', 'courier'] as const) {
    test(letter + ' · later Iron City replay keeps the signed Wilderness ending', async ({ page, browser }) => {
      page.setDefaultTimeout(12_000);
      const audit = await enter(page, files, letter);
      const accord = letter === 'span' ? 'Link-State' : 'DUAL';
      const ending = letter === 'span' ? 'E3' : 'E4';
      const original = await test.step('Earn and sign a service letter', async () => {
        await fieldwork(page, accord, () => hearing(page, accord, ending, true), letter);
        return signAndRead(page, letter, accord, ending);
      });
      await test.step('Replay the city at C12, resume W01 from C01 and reread the signed hearing', () =>
        replayCity(page, letter, original));
      audit();
      test.info().annotations.push({ type: 'engine', description: browser.version() });
    });
  }
});
