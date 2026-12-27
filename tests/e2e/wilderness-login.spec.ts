// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import stored from '../../specs/007-network-endless-wilderness/contracts/examples/campaign-compact.json' with { type:'json' };
import { authorize, openWildernessAccount } from './support/wilderness/account';

test.use({ trace:'off', screenshot:'off', video:'off' });
test.describe('Wilderness account continuity over disposable HTTPS', () => {
  for (const provider of ['google','github'] as const) {
    test('SAVE01 and SAVE13 · ' + provider, async ({ browserName }) => {
      test.setTimeout(60_000);
      if (browserName !== 'chromium' && browserName !== 'firefox') throw new Error('Unexpected project.');
      const local = await openWildernessAccount(browserName);
      try {
        const other = provider === 'github' ? 'google' : 'github';
        await local.seed(provider, stored);
        const original = await local.inspect(provider);
        const baseline = await local.sessions(provider);
        expect(original.revision).toBe(1);
        expect(original.saves.rows).toBe(1);
        expect(original.write_receipts.rows).toBe(1);
        const page = await local.client();
        const button = (name: string) => page.getByRole('button', { name, exact:true });
        const press = (name: string) => button(name).press('Enter');
        const notes = page.getByRole('textbox', { name:'My field notes' });
        const items = page.getByRole('list', { name:'Inventory' }).getByRole('listitem');
        const postern = page.getByRole('heading', { name:'W01 · The Outer Postern', level:1 });
        const durable = stored.episodes.spec007.activeRun.activeSegment.journal.personalNotes;
        const guest = 'Guest journal · keep the next hop in memory';
        const edit = 'Private draft · never saved';
        const signed = page.getByText('Signed in as ' + (provider === 'google' ? 'Google' : 'GitHub') + ' traveler', { exact:true });
        await expect(postern).toBeVisible();
        await press('My notes');
        await notes.fill(guest);
        const inventory = await items.allTextContents();
        expect(inventory).toHaveLength(31);
        await authorize(page, provider, 'Decline');
        await expect(page.getByText('Guest adventure remains in this tab.', { exact:true })).toBeVisible();
        await expect(postern).toBeVisible();
        await expect(notes).toHaveValue(guest);
        await expect(items).toHaveText(inventory);
        expect(await local.sessions(provider)).toBe(baseline);
        expect(await local.inspect(provider)).toEqual(original);
        expect(local.traffic).not.toContain('GET /save');
        expect(local.traffic).not.toContain('POST /logout');

        await authorize(page, provider, 'Approve');
        await expect(signed).toBeVisible();
        await expect(notes).toHaveValue(guest);
        await expect(items).toHaveText(inventory);
        await press('Load Existing Save');
        await press('Discard current progress and load');
        await expect(page.getByText('Account adventure loaded.', { exact:true })).toBeVisible();
        await press('My notes');
        await expect(notes).toHaveValue(durable);
        await notes.fill(edit);
        await expect(items).toHaveCount(0);
        await press('Keep playing');
        await expect(button('Review account save')).toBeFocused();
        await press('Settings');
        await press('Log out');
        await expect(page.getByRole('dialog', { name:'Settings' })).toContainText('Unsaved progress and notes');
        const beforeCancel = local.traffic.slice();
        await press('Cancel');
        await press('Close settings');
        await expect(postern).toBeVisible();
        await expect(notes).toHaveValue(edit);
        await expect(signed).toBeVisible();
        expect(local.traffic).toEqual(beforeCancel);
        expect(await local.sessions(provider)).toBe(baseline + 1);
        expect(await local.inspect(provider)).toEqual(original);

        await press('Settings');
        await press('Log out');
        await press('Confirm logout');
        await expect(page.getByRole('dialog', { name:'Settings' })).toContainText('Logout confirmed');
        await press('Close settings');
        await expect(page.getByRole('heading', { name:'Network Quest', exact:true })).toBeVisible();
        await expect(page.locator('textarea, .nq-register-book, .nq-field-book')).toHaveCount(0);
        await expect(postern).toHaveCount(0);
        for (const value of [edit, durable, guest]) expect(await page.locator('body').textContent()).not.toContain(value);
        expect(local.traffic.filter(entry => entry === 'POST /logout')).toHaveLength(1);
        expect((await page.context().cookies(page.url())).some(cookie => cookie.name === '__Secure-nq_session')).toBe(false);
        expect(await local.sessions(provider)).toBe(baseline);
        expect(await local.inspect(provider)).toEqual(original);

        await authorize(page, provider, 'Approve');
        await expect(signed).toBeVisible();
        await expect(postern).toHaveCount(0);
        await press('Continue');
        await expect(postern).toBeVisible();
        await press('My notes');
        await expect(notes).toHaveValue(durable);
        expect(await local.inspect(provider)).toEqual(original);
        expect((await local.inspect(other)).saves.rows).toBe(0);
        expect(local.traffic.filter(entry => !entry.startsWith('GET '))).toEqual([
          'POST /auth/' + provider + '/start', 'POST /auth/' + provider + '/start', 'POST /logout', 'POST /auth/' + provider + '/start',
        ]);
      } finally { await local.close(); }
    });
  }
});
