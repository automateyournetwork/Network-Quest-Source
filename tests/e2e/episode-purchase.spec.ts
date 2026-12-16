// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, firefox, test, type Page } from '@playwright/test';
import { configuredSave } from './support/configured-save';
import { installCookie } from './support/t056-journey';
import { clickButton, tabTo } from './support/adventure-controls';
import { cityControls } from './support/iron-city-endings';

async function completeWorkshopBriefing(page: Page) {
  const click = (name: string) => clickButton(page, name);
  await click('New Adventure'); await click('Start new adventure');
  await click('Look'); await click('Look at power indication'); await click('Look at link indication');
  await click('Talk'); await click('Talk to Photon the Firefly'); await click('Skip dialogue');
  await click('Use'); await click('Inspect physical path');
  await click('Walk'); await click("Walk to The Titan's Workshop");
  await click('Talk'); await click('Talk to the Titan'); await click('Skip dialogue');
  await click('Look'); await click('Identify known-good endpoints'); await click('Identify physical path under test');
  await click('Notebook');
  await page.getByRole('textbox', { name: 'Hypothesis', exact: true }).fill('Compare the two routes.');
  await click('Pin hypothesis'); await click('Close notebook');
}

test('web checkout opens separately and a verified grant unlocks the visited room', async () => {
  test.setTimeout(100_000);
  const local = await configuredSave();
  try {
    const context = await firefox.launchPersistentContext(local.profile, { headless: true, reducedMotion: 'reduce',
      firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
    try {
      await installCookie(context, local.cookies[0]!);
      const page = await context.newPage();
      const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
      let purchased = false, checkouts = 0;
      await page.route('**/api/v1/commerce/episode-1', route => route.fulfill({ headers,
        body: JSON.stringify({ sku: 'NQ-EP01', storefront: 'web', currency: 'usd', unitAmount: 499, owned: purchased }) }));
      // The catalog is the primary ownership read. Answer it from the same simulated purchase state.
      await page.route('**/api/v1/commerce/catalog', route => route.fulfill({ headers, body: JSON.stringify({ currency: 'usd', pricesIncludeTax: false,
        supportContact: 'ptcapo@gmail.com', entitlements: { episode1: purchased, episode2: false }, offers: [
          { sku: 'NQ-EP01', name: 'Level 1 · The Underworld', episodes: [1], unitAmount: 499, owned: purchased, offered: !purchased },
          { sku: 'NQ-EP02', name: 'Level 2 · Iron City', episodes: [2], unitAmount: 699, owned: false, offered: !purchased },
          { sku: 'NQ-EP02-UPGRADE', name: 'Level 2 owner price', episodes: [2], unitAmount: 579, listAmount: 699, savingsAmount: 120, owned: false, offered: purchased },
          { sku: 'NQ-EP01-UPGRADE', name: 'Level 1 owner price', episodes: [1], unitAmount: 379, listAmount: 499, savingsAmount: 120, owned: purchased, offered: false },
          { sku: 'NQ-BUNDLE-EP01-EP02', name: 'Both levels', episodes: [1, 2], unitAmount: 1078, listAmount: 1198, savingsAmount: 120,
            savingsPercent: 10, owned: false, offered: !purchased }] }) }));
      await page.route('**/api/v1/commerce/episode-1/checkout', route => {
        checkouts++;
        expect(route.request().method()).toBe('POST');
        return route.fulfill({ headers, body: JSON.stringify({ status: 'checkout', url: 'https://checkout.stripe.com/c/pay/synthetic' }) });
      });
      await context.route('https://checkout.stripe.com/**', route =>
        route.fulfill({ contentType: 'text/plain', body: 'Simulated hosted Checkout' }));
      await page.goto(local.url + '?edition=web-preview');
      await expect(page.getByText('Synthetic T050 player (github)', { exact: true })).toBeVisible();
      await completeWorkshopBriefing(page);
      const click = (name: string) => clickButton(page, name);
      await click('Walk'); await click('Walk to The Photon Gardens');
      const scenic = page.getByRole('region', { name: 'Level 1 visitor preview' });
      await expect(scenic).toBeVisible();
      const opened = context.waitForEvent('page');
      await scenic.getByRole('button', { name: 'Unlock Level 1 · US$4.99' }).click();
      const popup = await opened;
      await expect(popup).toHaveURL('https://checkout.stripe.com/c/pay/synthetic');
      await popup.close();
      await scenic.getByRole('button', { name: 'Check purchase' }).click();
      await expect(scenic).toContainText('Neither level is unlocked on this web account.');
      purchased = true;
      await scenic.getByRole('button', { name: 'Check purchase' }).click();
      await expect(scenic).toBeHidden();
      await expect(page.getByRole('heading', { name: 'The Photon Gardens', exact: true })).toBeVisible();
      await click('Use');
      expect(checkouts).toBe(1);
    } finally { await context.close(); }
  } finally { await local.stop(); }
});

test('a scenic round trip preserves the full saved adventure and its free-room notebook controls', async () => {
  test.setTimeout(120_000);
  const local = await configuredSave();
  try {
    const context = await firefox.launchPersistentContext(local.profile, { headless: true, reducedMotion: 'reduce',
      firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
    try {
      await installCookie(context, local.cookies[0]!);
      const page = await context.newPage();
      const click = (name: string) => clickButton(page, name);
      await page.goto(local.url + '?edition=web-preview');
      await expect(page.getByText('Synthetic T050 player (github)', { exact: true })).toBeVisible();
      await completeWorkshopBriefing(page);
      await click('Save'); await click('Save this adventure');
      await expect.poll(async () => (await local.inspectSlot())?.revision).toBe(1);
      const before = (await local.inspectSlot())!.snapshot;
      expect(before.world.roomId).toBe('spec001:R02');
      expect(before.notebook.hypotheses).toHaveLength(1);
      await click('Walk'); await click('Walk to The Photon Gardens');
      const visit = page.getByRole('region', { name: 'Level 1 visitor preview' });
      for (const room of ['The Prism Vault', 'The Backhoe Rift', 'The Iron Threshold', 'The Backhoe Rift', 'The Clockworks', "The Titan's Workshop"]) {
        const walk = visit.getByRole('button', { name: 'Walk', exact: true });
        await walk.press('Enter');
        await expect(visit.locator('.nq-tour-position')).not.toHaveText('Room entrance');
        for (const key of ['l', 't', 'u', 'n']) await page.keyboard.press(key);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await visit.getByRole('button', { name: 'Walk to ' + room, exact: true }).press('Enter');
      }
      await expect(visit).toBeHidden();
      await click('Save');
      await expect.poll(async () => (await local.inspectSlot())?.revision).toBe(2);
      expect((await local.inspectSlot())!.snapshot).toEqual(before);
      await click('Notebook');
      await page.getByRole('textbox', { name: 'Personal notes' }).fill('The Threshold is still ahead.');
      await click('Close notebook');
      await click('Save');
      await expect.poll(async () => (await local.inspectSlot())?.snapshot.notebook.personalNotes).toBe('The Threshold is still ahead.');
    } finally { await context.close(); }
  } finally { await local.stop(); }
});

test('commercial release entry buys once, restores separate accounts, and revokes a refunded order', async () => {
  test.setTimeout(150_000);
  const local = await configuredSave(true);
  try {
    const context = await firefox.launchPersistentContext(local.profile, { headless: true, reducedMotion: 'reduce',
      firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
    try {
      await context.route('https://checkout.stripe.com/**', route => route.fulfill({ contentType: 'text/plain', body: 'Hosted test checkout' }));
      await installCookie(context, local.cookies[0]!);
      const page = await context.newPage();
      const click = (name: string) => clickButton(page, name);
      const scenic = page.getByRole('region', { name: 'Level 1 visitor preview' });
      const saveCalls: { method: string; generation: string | undefined }[] = [];
      page.on('request', request => {
        if (request.url() === local.url + 'api/v1/save') saveCalls.push({ method: request.method(), generation: request.headers()['x-save-launch-generation'] });
      });
      const go = async (provider: 'github' | 'google') => {
        await installCookie(context, (await local.syntheticSession(provider)).cookie);
        await page.goto(local.url);
        await expect(page.getByText(provider === 'github' ? 'Synthetic T050 player (github)' : 'Synthetic T056 Google player (google)', { exact: true })).toBeVisible();
      };
      const send = async (type: string, object: object, id: string) => {
        const raw = JSON.stringify({ object: 'event', id, type, livemode: false, data: { object } });
        const signature = await local.signTestEvent(raw);
        const status = await page.evaluate(async ({ raw, signature, url }) => (await fetch(url, { method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature }, credentials: 'omit', body: raw })).status,
        { raw, signature, url: local.url + 'api/v1/commerce/stripe/webhook' });
        expect(status).toBe(204);
      };

      const gardens = '[data-room-id="spec001:R05"][data-rendered=true]';
      const visitorRoom = scenic.locator(gardens);
      const lockedUse = scenic.getByRole('button', { name: 'Use · Locked during this visit' });
      await go('github');
      await expect(page.getByText('One save holds both levels. Sign in with the same account to continue.')).toBeVisible();
      await expect(page.getByText(/Progress saved before the web launch has been reset/)).toHaveCount(0);
      await completeWorkshopBriefing(page);
      await click('Walk'); await click('Walk to The Photon Gardens');
      await expect(scenic).toBeVisible();
      await expect(lockedUse).toBeDisabled();
      await expect(visitorRoom).toBeVisible({ timeout: 15_000 });
      const visitorAssets = (await visitorRoom.getAttribute('data-asset-ids'))!.split(' ').sort();
      expect(visitorAssets.length).toBeGreaterThan(3);
      const opened = context.waitForEvent('page');
      await scenic.getByRole('button', { name: 'Unlock Level 1 · US$4.99' }).click();
      const popup = await opened;
      await expect(popup).toHaveURL(/^https:\/\/checkout\.stripe\.com\/[cg]\/pay\/cs_test_[0-9a-f]{32}$/);
      const session = popup.url().split('/').at(-1)!;
      await popup.close();
      await scenic.getByRole('button', { name: 'Check purchase' }).click();
      await expect(scenic).toContainText('Neither level is unlocked on this web account.');
      const order = session.slice('cs_test_'.length);
      const metadata = { app: 'network-quest', sku: 'NQ-EP01', order };
      await expect(scenic).toContainText('US$4.99 once, plus applicable tax');
      const paid = { object: 'checkout.session', id: session, mode: 'payment', status: 'complete', livemode: false,
        payment_status: 'paid', payment_intent: 'pi_CommercialTest', currency: 'usd', amount_subtotal: 499, amount_total: 564,
        billing_address_collection: 'required', automatic_tax: { enabled: true, status: 'complete' },
        total_details: { amount_tax: 65, amount_discount: 0, amount_shipping: 0 }, client_reference_id: order, metadata };
      await send('checkout.session.completed', paid, 'evt_CommercialPaid');
      await send('checkout.session.completed', paid, 'evt_CommercialPaid');
      await scenic.getByRole('button', { name: 'Check purchase' }).click();
      await expect(scenic).toBeHidden();
      await expect(page.getByRole('heading', { name: 'The Photon Gardens', exact: true })).toBeVisible();
      const paidRoom = page.locator('.nq-game ' + gardens);
      await expect(paidRoom).toBeVisible({ timeout: 15_000 });
      expect((await paidRoom.getAttribute('data-asset-ids'))!.split(' ').sort()).toEqual(visitorAssets);
      await expect(visitorRoom).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Use', exact: true })).toBeEnabled();
      await click('Save'); await click('Save this adventure');
      await expect.poll(async () => (await local.inspectSlot())?.snapshot.world.roomId).toBe('spec001:R05');
      const buyer = await local.inspectSlot();

      await go('google');
      expect(await local.inspectSlot('google')).toBeNull();
      await completeWorkshopBriefing(page);
      await click('Save'); await click('Save this adventure');
      await expect.poll(async () => (await local.inspectSlot('google'))?.snapshot.world.roomId).toBe('spec001:R02');
      const other = await local.inspectSlot('google');
      expect(other?.snapshot.adventureId).not.toBe(buyer?.snapshot.adventureId);
      await click('Walk'); await click('Walk to The Photon Gardens');
      await expect(scenic).toBeVisible();
      await go('google'); await click('Continue');
      await expect(page.getByRole('heading', { name: "The Titan's Workshop", exact: true })).toBeVisible();
      await go('github');
      await completeWorkshopBriefing(page);
      await click('Walk'); await click('Walk to The Photon Gardens');
      await expect(scenic).toBeHidden();
      await expect(page.getByRole('heading', { name: 'The Photon Gardens', exact: true })).toBeVisible();
      expect(await local.inspectSlot()).toEqual(buyer);
      await go('github'); await click('Continue');
      await expect(scenic).toBeHidden();
      await expect(page.getByRole('heading', { name: 'The Photon Gardens', exact: true })).toBeVisible();
      await click('Use');

      await send('charge.refunded', { object: 'charge', id: 'ch_CommercialTest', status: 'succeeded', metadata, currency: 'usd',
        payment_intent: 'pi_CommercialTest', refunded: true, amount: 564, amount_refunded: 564, livemode: false }, 'evt_CommercialRefund');
      await send('checkout.session.completed', paid, 'evt_CommercialLatePaid');
      await go('github'); await click('Continue');
      await expect(scenic).toBeVisible();
      await expect(scenic).toContainText('The Photon Gardens');
      await expect(lockedUse).toBeDisabled();
      await expect(visitorRoom).toBeVisible({ timeout: 15_000 });
      expect((await visitorRoom.getAttribute('data-asset-ids'))!.split(' ').sort()).toEqual(visitorAssets);
      await scenic.getByRole('button', { name: 'Walk', exact: true }).press('Enter');
      await expect(scenic.locator('.nq-tour-position')).toHaveText('Clear inspection walkway');
      expect(await local.inspectSlot()).toEqual(buyer);
      expect(await local.inspectSlot('google')).toEqual(other);
      expect(saveCalls.map(call => call.method)).toEqual(expect.arrayContaining(['GET', 'PUT']));
      expect(saveCalls.every(call => call.generation === '1')).toBe(true);
    } finally { await context.close(); }
  } finally { await local.stop(); }
});

for (const rejection of ['expired session', 'changed account'] as const) {
  test(`keyboard purchase checks keep focus and clear the blocked popup link after a rejected request (${rejection})`, async () => {
    test.setTimeout(100_000);
    const local = await configuredSave(true);
    try {
      const context = await firefox.launchPersistentContext(local.profile, { headless: true, reducedMotion: 'reduce',
        firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
      try {
        await installCookie(context, local.cookies[0]!);
        const page = await context.newPage();
        await page.addInitScript(() => { window.open = () => null; });
        await page.goto(local.url);
        await expect(page.getByText('Synthetic T050 player (github)', { exact: true })).toBeVisible();
        await completeWorkshopBriefing(page);
        await clickButton(page, 'Walk'); await clickButton(page, 'Walk to The Photon Gardens');
        const scenic = page.getByRole('region', { name: 'Level 1 visitor preview' });
        const check = scenic.getByRole('button', { name: 'Check purchase' });
        const buy = scenic.getByRole('button', { name: 'Unlock Level 1 · US$4.99' });
        const link = scenic.getByRole('link', { name: 'Open secure checkout in a new tab' });
        await expect(scenic).toContainText('Synthetic T050 player (GitHub)');
        await expect(scenic).toContainText('Neither level is unlocked on this web account.');
        await page.route('**/api/v1/commerce/catalog', route => route.abort(), { times: 1 });
        await page.route('**/api/v1/commerce/episode-1', route => route.abort(), { times: 1 });
        await tabTo(page, check);
        await page.keyboard.press('Enter');
        await expect(scenic).toContainText('Could not confirm ownership');
        await expect(check).toBeFocused();
        await page.keyboard.press('Space');
        await expect(scenic).toContainText('Neither level is unlocked on this web account.');
        await expect(check).toBeFocused();
        const bundle = scenic.getByRole('button', { name: 'Unlock both levels · US$10.78' });
        const levelTwo = scenic.getByRole('button', { name: 'Unlock Level 2 · US$6.99' });
        const backToFirst = async () => {
          await page.keyboard.press('Shift+Tab');
          await expect(bundle).toBeFocused();
          await page.keyboard.press('Shift+Tab');
          await expect(levelTwo).toBeFocused();
          await page.keyboard.press('Shift+Tab');
        };
        await backToFirst();
        await expect(buy).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(link).toBeFocused();
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        await page.keyboard.press('Shift+Tab');
        await expect(check).toBeFocused();
        const expired = rejection === 'expired session';
        if (expired) await local.expireSession(local.cookies[0]!);
        else {
          await installCookie(context, (await local.syntheticSession('google')).cookie);
          await backToFirst();
          await expect(buy).toBeFocused();
        }
        const rejected = page.waitForResponse(response => response.url().endsWith(
          expired ? '/commerce/catalog' : '/commerce/episode-1/checkout'));
        await page.keyboard.press('Enter');
        expect((await rejected).status()).toBe(expired ? 401 : 403);
        await expect(scenic).toContainText('Sign in again');
        await expect(scenic).not.toContainText('Synthetic T050 player');
        await expect(scenic.locator('a[href]')).toHaveCount(0);
        await expect(buy).toBeHidden();
        await expect(scenic.getByRole('button', { name: 'Sign in with GitHub' })).toBeFocused();
        await scenic.getByRole('button', { name: "Walk to The Titan's Workshop" }).press('Enter');
        await expect(scenic).toBeHidden();
        expect(await local.inspectSlot()).toBeNull();
        expect(await local.inspectSlot('google')).toBeNull();
      } finally { await context.close(); }
    } finally { await local.stop(); }
  });
}

test('generation one reconciles all five zero-tax offers and full reversals without replacing the saved adventure', async () => {
  test.setTimeout(180_000);
  const local = await configuredSave(true);
  try {
    const context = await firefox.launchPersistentContext(local.profile, { headless: true, reducedMotion: 'reduce',
      firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
    try {
      await installCookie(context, local.cookies[0]!);
      const page = await context.newPage();
      await page.addInitScript(() => { window.open = () => null; });
      await context.route('https://checkout.stripe.com/**', route => route.abort());
      const click = (name: string) => clickButton(page, name);
      const visit = page.getByRole('region', { name: 'Level 1 visitor preview' });
      const cityVisit = page.getByRole('region', { name: 'Iron City visitor preview' });
      const base = local.url + 'api/v1/';
      const read = () => page.evaluate(async base => {
        const session = await (await fetch(base + 'session')).json();
        const reply = await fetch(base + 'commerce/catalog', { headers: { 'X-CSRF-Token': session.csrfToken } });
        if (!reply.ok) throw new Error('Unexpected commercial fixture response ' + reply.status);
        return reply.json();
      }, base);
      const send = async (type: string, object: object, id: string) => {
        const raw = JSON.stringify({ object: 'event', id, type, livemode: false, data: { object } });
        const signature = await local.signTestEvent(raw);
        const status = await page.evaluate(async ({ raw, signature, url }) => (await fetch(url, { method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature }, credentials: 'omit', body: raw })).status,
        { raw, signature, url: base + 'commerce/stripe/webhook' });
        expect(status).toBe(204);
      };
      await page.goto(local.url);
      await expect(page.getByText('Synthetic T050 player (github)', { exact: true })).toBeVisible();
      await completeWorkshopBriefing(page);
      await click('Save'); await click('Save this adventure');
      await expect.poll(async () => (await local.inspectSlot())?.revision).toBe(1);
      const original = await local.inspectSlot();
      const verify = async (episode1: boolean, episode2: boolean) => {
        const catalog = await read();
        expect(catalog.entitlements).toEqual({ episode1, episode2 });
        expect(catalog.offers.filter((row: { offered: boolean }) => row.offered).map((row: { sku: string }) => row.sku))
          .toEqual(episode1 ? episode2 ? [] : ['NQ-EP02-UPGRADE'] : episode2 ? ['NQ-EP01-UPGRADE'] : ['NQ-EP01','NQ-EP02','NQ-BUNDLE-EP01-EP02']);
        expect(await local.inspectSlot()).toEqual(original);
      };
      const gardens = async (resume = true) => {
        if (resume) { await page.goto(local.url); await click('Continue'); }
        await click('Walk'); await click('Walk to The Photon Gardens');
        await expect(visit).toBeVisible();
      };
      const buy = async (sku: string, cents: number, label: string, preview = visit) => {
        const fallback = preview.getByRole('link', { name: 'Open secure checkout in a new tab' });
        await preview.getByRole('button', { name: label, exact: true }).press('Enter');
        await expect(fallback).toBeFocused();
        const session = (await fallback.getAttribute('href'))!.split('/').at(-1)!;
        expect(session.startsWith('cs_test_')).toBe(true);
        const order = session.slice(-32);
        const metadata = { app: 'network-quest', sku, order };
        const intent = 'pi_' + order;
        const paid = { object: 'checkout.session', id: session, mode: 'payment', status: 'complete', livemode: false,
          payment_status: 'paid', payment_intent: intent, currency: 'usd', amount_subtotal: cents, amount_total: cents,
          billing_address_collection: 'required', automatic_tax: { enabled: true, status: 'complete' },
          total_details: { amount_tax: 0, amount_discount: 0, amount_shipping: 0 }, client_reference_id: order, metadata };
        await send('checkout.session.completed', paid, 'evt_paid' + order);
        await send('checkout.session.completed', paid, 'evt_paid' + order);
        await preview.getByRole('button', { name: 'Check purchase' }).press('Enter');
        await expect(preview.locator('a[href]')).toHaveCount(0);
        return () => send('charge.refunded', { object: 'charge', id: 'ch_' + order, status: 'succeeded', metadata, currency: 'usd',
          payment_intent: intent, refunded: true, amount: cents, amount_refunded: cents, livemode: false }, 'evt_refund' + order);
      };

      await verify(false, false);
      await gardens(false);
      const refundCity = await buy('NQ-EP02', 699, 'Unlock Level 2 · US$6.99');
      await verify(false, true);
      await expect(visit).toContainText('Owned: Level 2.');
      await expect(visit.getByRole('button', { name: 'Unlock Level 1 · US$4.99' })).toHaveCount(0);
      const refundUnderworldUpgrade = await buy('NQ-EP01-UPGRADE', 379, 'Unlock Level 1 (Level 2 owner price) · US$3.79');
      await verify(true, true);
      await expect(visit).toBeHidden();
      await refundCity(); await verify(true, false);
      await refundUnderworldUpgrade(); await verify(false, false);

      await gardens();
      const refundBundle = await buy('NQ-BUNDLE-EP01-EP02', 1078, 'Unlock both levels · US$10.78');
      await verify(true, true);
      await expect(visit).toBeHidden();
      await refundBundle(); await verify(false, false);

      await gardens();
      const refundUnderworld = await buy('NQ-EP01', 499, 'Unlock Level 1 · US$4.99');
      await verify(true, false);
      await expect(visit).toBeHidden();
      await page.goto(local.url);
      await click('Start Level 2 · Iron City');
      await click('Begin at Threshold Customs');
      const city = cityControls({ page, click });
      await city.view('Threshold Customs');
      await city.letter();
      await city.enter('Walk to The Seal’s Quay');
      await expect(cityVisit).toBeVisible();
      const refundCityUpgrade = await buy('NQ-EP02-UPGRADE', 579, 'Unlock Level 2 (Level 1 owner price) · US$5.79', cityVisit);
      await verify(true, true);
      await expect(cityVisit).toBeHidden();
      await city.view('The Seal’s Quay');
      await refundUnderworld(); await verify(false, true);
      await refundCityUpgrade(); await verify(false, false);
      expect(await local.inspectSlot('google')).toBeNull();
    } finally { await context.close(); }
  } finally { await local.stop(); }
});

test('commercial guest sees the three public prices in Iron City while an unverified account sees none', async () => {
  test.setTimeout(120_000);
  const local = await configuredSave(true);
  try {
    const context = await firefox.launchPersistentContext(local.profile, { headless: true, reducedMotion: 'reduce',
      firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
    try {
      const page = await context.newPage();
      const click = (name: string) => clickButton(page, name);
      const commercePosts: string[] = [];
      page.on('request', request => {
        if (request.method() === 'POST' && request.url().includes('/commerce/')) commercePosts.push(request.method());
      });
      await page.goto(local.url);
      await click('Start Level 2 · Iron City');
      await click('Begin at Threshold Customs');
      const city = cityControls({ page, click });
      await city.view('Threshold Customs');
      await city.letter();
      await city.enter('Walk to The Seal’s Quay');
      const guest = page.getByRole('region', { name: 'Iron City visitor preview' });
      await expect(guest).toContainText('Level 1 · The Underworld · US$4.99');
      await expect(guest).toContainText('Level 2 · Iron City · US$6.99');
      await expect(guest).toContainText('Both levels · US$10.78');
      await expect(guest).not.toContainText('US$5.79');
      await expect(guest).not.toContainText('US$3.79');
      await expect(guest.getByRole('button', { name: /^Unlock/ })).toHaveCount(0);
      await expect(guest.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
      await expect(guest.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();

      await installCookie(context, local.cookies[0]!);
      await page.route('**/api/v1/commerce/catalog', route => route.abort());
      await page.goto(local.url);
      await expect(page.getByText('Synthetic T050 player (github)', { exact: true })).toBeVisible();
      await completeWorkshopBriefing(page);
      await click('Walk'); await click('Walk to The Photon Gardens');
      const authenticated = page.getByRole('region', { name: 'Level 1 visitor preview' });
      await expect(authenticated).toContainText('Current offers are unavailable.');
      await expect(authenticated).not.toContainText('US$');
      await expect(authenticated.getByRole('button', { name: /^Unlock/ })).toHaveCount(0);
      await page.unroute('**/api/v1/commerce/catalog');
      await authenticated.getByRole('button', { name: 'Check purchase' }).press('Enter');
      await expect(authenticated).toContainText('Neither level is unlocked on this web account.');
      await expect(authenticated.getByRole('button', { name: 'Unlock both levels · US$10.78' })).toBeVisible();
      expect(commercePosts).toEqual([]);
      expect(await local.inspectSlot()).toBeNull();
    } finally { await context.close(); }
  } finally { await local.stop(); }
});
