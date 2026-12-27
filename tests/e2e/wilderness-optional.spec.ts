// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T223 · Direct starts, no earlier adventure, a real decision at W24.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { deserialize } from 'node:v8';
import { expect, test } from '@playwright/test';
import { buildGuestGrant, game, stageGuestGrant } from './support/wilderness/game';
import { controls } from './support/wilderness/endings/fieldwork';
import { dispatchRecord, endings, hearing } from './support/wilderness/endings/hearing';
import { credit, eligibility, recover, shortRoute } from './support/wilderness/optional/route';
import { companions } from './support/wilderness/optional/party';
import { harborActivities, optionalActivities } from './support/wilderness/optional/activities';
import { optionalTickets } from './support/wilderness/optional/tickets';

test.describe.configure({ mode: 'default', timeout: 360_000 });
test.use({ trace: 'off' });

test.describe('EW-T223 · Optional fieldwork', () => {
  let files: Awaited<ReturnType<typeof buildGuestGrant>>;
  test.beforeAll(async () => {
    const shared = process.env['NQ_ONE_LETTER_BUILD'];
    files = shared ? deserialize(readFileSync(shared)) : await buildGuestGrant();
    const rows = Array.from(files, ([name, bytes]) => [name, createHash('sha256').update(bytes).digest('hex')] as const)
      .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    console.log('EW-T223 guest files', rows.length, createHash('sha256').update(JSON.stringify(rows)).digest('hex'));
  });
  for (const accord of ['Link-State', 'DUAL'] as const) for (const ending of ['E1', 'E2', 'E4', 'E3'] as const) {
    const master = ending === 'E3';
    const journey = master ? 'with companions and X6' : 'without extras';
    test(accord + ' · EW-' + ending + ' · ' + journey, async ({ page, browser }) => {
      page.setDefaultTimeout(12_000);
      const { press, button, sheet, close, here } = controls(page);
      const documents: string[] = [], reads: number[] = [];
      page.on('request', req => { if (req.isNavigationRequest()) documents.push(req.url()); });
      page.on('response', res => { if (res.url() === game + 'earned.json') reads.push(res.status()); });
      const { traffic, errors } = await stageGuestGrant(page, files);
      // Start the real guest edition with both earlier realms unowned. A
      // default review grant opens all three, which cannot prove the loans.
      await page.route(game + 'earned.json', async route => {
        expect(route.request().method()).toBe('GET');
        await route.fulfill({ status: 204, headers: { 'Test-Preview': 'yes', 'Test-Level-Three': 'yes' } });
      });
      await test.step('Begin with Level 3 access and no inherited progress', async () => {
        await page.goto(game);
        await press('Start Level 3 · The Endless Wilderness');
        await press('Begin at the Outer Postern');
        await here('W01');
        await press('Sound and reading');
        await press('Low detail');
        await expect(button('Low detail')).toHaveAttribute('aria-pressed', 'true');
        await close();
        await press('Game');
        await press('Expedition register');
        await expect(sheet).toContainText('Underworld · First three rooms and scenic visits');
        await expect(sheet).toContainText('Iron City · First three rooms and scenic visits');
        await expect(sheet).toContainText('Wilderness open');
        await press('Keep playing');
      });
      await test.step('Leave X2 open, test the X1 gate and reach W24', async () => {
        await shortRoute(page, accord, master ? companions(page, accord) : undefined);
        await credit(page, ['X1']);
        await eligibility(page, accord, 'X1');
      });
      await test.step('Return to the X2 cart and earn all offers except Master', async () => {
        await recover(page, accord, 'X2');
        await credit(page, ['X1', 'X2']);
        await eligibility(page, accord, 'X2');
        await press('Compendium');
        await expect(sheet).toContainText('No finds yet.');
        await close();
        await press(/^Party/);
        await expect(sheet.locator('.nq-trail-summary')).toContainText('Travelling solo · 2 places open');
        await expect(sheet.getByRole('combobox', { name: 'Companion' }).locator('option').filter({ hasText: / · ready$/ })).toHaveCount(8);
        await close();
      });
      const tickets = ['X1', 'X2'];
      if (master) await test.step('Complete the optional activities and five other tickets without earning Master', async () => {
        await optionalActivities(page, accord);
        await credit(page, tickets);
        await optionalTickets(page, accord);
        tickets.push('X3', 'X4', 'X5', 'X7', 'X8');
        await credit(page, tickets);
        await eligibility(page, accord, 'X2');
        await harborActivities(page, accord);
      });
      if (master && accord === 'DUAL') await test.step('An optional X6 rehearsal still cannot establish Master', async () => {
        await recover(page, accord, 'station');
        await eligibility(page, accord, 'X2');
      });
      if (master) await test.step('File fresh X6 fieldwork at W23 and retest the same delivery', async () => {
        await recover(page, accord, accord === 'DUAL' ? 'upgrade' : 'X6');
        tickets.push('X6');
        await credit(page, tickets);
        await eligibility(page, accord, 'X6');
      });
      await test.step('Sign ' + endings[ending] + ' and check the exact field credit', async () => {
        await press('Use');
        await press('Use Last Router');
        await press('Change the plan');
        await hearing(page, accord, ending);
        await dispatchRecord(page, 'The Blank Atlas', accord, ending);
        await press('Continue');
        await expect(sheet).toContainText('Quartermaster’s Invitation');
        await close();
        await credit(page, tickets, true);
      });
      expect(documents).toEqual([game]);
      expect(reads).toEqual([204]);
      expect(traffic).toEqual(['api/v1/session']);
      expect(errors).toEqual([]);
      expect(page.context().pages()).toHaveLength(1);
      test.info().annotations.push({ type: 'engine', description: browser.version() });
    });
  }
});
