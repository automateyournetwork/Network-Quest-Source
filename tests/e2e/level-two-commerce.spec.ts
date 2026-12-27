// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { button, expect, test } from './support/city-entry';
import minimum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json' with { type: 'json' };

// Level 2 commerce (spec005): C01-C03 are free for everyone, C04-C12 are sightseeing only until the
// account owns NQ-EP02. Stripe is never contacted: the account service is real and local, and the
// commerce routes answer from this file with simulated, signed-webhook-equivalent responses.
const offers = (own1: boolean, own2: boolean) => ({ currency: 'usd', pricesIncludeTax: false, supportContact: 'ptcapo@gmail.com', entitlements: { episode1: own1, episode2: own2 }, offers: [
    { sku: 'NQ-EP01', name: 'Level 1 · The Underworld', episodes: [1], unitAmount: 499, owned: own1, offered: !own1 && !own2 },
    { sku: 'NQ-EP02', name: 'Level 2 · Iron City', episodes: [2], unitAmount: 699, owned: own2, offered: !own1 && !own2 },
    { sku: 'NQ-EP02-UPGRADE', name: 'Level 2 owner price', episodes: [2], unitAmount: 579, listAmount: 699, savingsAmount: 120, owned: own2, offered: own1 && !own2 },
    { sku: 'NQ-EP01-UPGRADE', name: 'Level 1 owner price', episodes: [1], unitAmount: 379, listAmount: 499, savingsAmount: 120, owned: own1, offered: own2 && !own1 },
    { sku: 'NQ-BUNDLE-EP01-EP02', name: 'Both levels', episodes: [1, 2], unitAmount: 1078, listAmount: 1198, savingsAmount: 120,
      savingsPercent: 10, owned: own1 && own2, offered: !own1 && !own2 }] });
const names = ['The Seal’s Quay', 'District Dyers', 'Tagbridge', 'The Root Court', 'Rooftop Aviary', 'Spanning Tree Canopy', 'Chain Ferry', 'Hall of Echoes', 'Wilderness Postern'];
const checkout = 'https://checkout.stripe.com/c/pay/synthetic';

function commerce(state: { own1: boolean; own2: boolean; posts: string[] }) {
  return (method: string, path: string) => {
    if (method === 'GET' && path === 'commerce/catalog') return { body: offers(state.own1, state.own2) };
    if (method === 'POST' && path.endsWith('/checkout')) { state.posts.push(path); return { body: { status: 'checkout', url: checkout } }; }
    return null;
  };
}
const scenic = (page: Page) => page.getByRole('region', { name: 'Iron City visitor preview' });

test('a visitor tours C04-C12 without changing the adventure, then Level 2 unlocks the next room', async ({ city, page }, info) => {
  test.setTimeout(120_000);
  const state = { own1: true, own2: false, posts: [] as string[] };
  await city.open({ room: 3, completed: 2, edition: 'web-preview', commerce: commerce(state) });
  const before = JSON.parse(city.raw).episodes.spec002.activeRun;
  // C03 is free: its own instrument is mounted, not the visitor preview.
  await expect(scenic(page)).toHaveCount(0);
  await button(page, 'Walk to The Seal’s Quay').click();
  await expect(scenic(page)).toBeVisible();
  await expect(page.locator('.city-pointer')).toHaveCount(0);
  await expect(page.locator('.nq-media-caption')).toContainText('Who has this IPv4 address?');
  await expect(page.getByRole('heading', { name: 'The Seal’s Quay', exact: true })).toBeFocused();
  // The buyer owns Level 1, so only Level 2 is for sale. The tax note and the bundle explanation are shown.
  await expect(scenic(page)).toContainText('US$5.79');
  await expect(scenic(page)).toContainText('before applicable tax');
  await expect(scenic(page)).toContainText('Owned: Level 1.');
  await expect(scenic(page)).toContainText('ptcapo@gmail.com');
  await expect(button(page, 'Unlock Level 2 (Level 1 owner price) · US$5.79')).toBeVisible();
  await expect(button(page, 'Unlock Level 2 · US$6.99')).toHaveCount(0);
  // No paid instrument is mounted in a scenic room.
  await expect(page.getByRole('button', { name: /stamp|dispatch|install|sign/i })).toHaveCount(0);
  // Tour every paid room by following the visible walk buttons.
  const seen = new Set<string>(['The Seal’s Quay']);
  const visit = async (name: string) => {
    await button(page, 'Walk to ' + name).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeFocused();
    await expect(scenic(page)).toBeVisible();
    await expect(page.locator('.city-pointer')).toHaveCount(0);
  };
  const toured = new Set(names);
  // Depth-first by the page's own buttons: from each room, walk to any unseen paid room, then back.
  async function explore(here: string) {
    const labels = (await scenic(page).getByRole('button', { name: /^Walk to / }).allTextContents()).map(t => t.replace(/^Walk to /, ''));
    for (const next of labels) {
      if (!toured.has(next) || seen.has(next)) continue;
      seen.add(next); await visit(next); await explore(next); await visit(here);
    }
  }
  await explore('The Seal’s Quay');
  expect([...seen].sort()).toEqual([...names].sort());
  const evidence = resolve(info.project.outputDir, 'spec005/client');
  mkdirSync(evidence, { recursive: true });
  // Nothing in the account changed: no writes of any kind, and the live run is exactly what was loaded.
  expect(city.writes).toEqual([]);
  // Walk home to the last playable room through the preview's own control.
  await button(page, 'Return to Brass Address Exchange').click();
  await expect(scenic(page)).toHaveCount(0);
  await expect(page.locator('.city-pointer').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Brass Address Exchange', exact: true })).toBeFocused();
  const saved = (await city.save()).episodes.spec002.activeRun;
  expect(saved.roomId).toBe('spec002:C03');
  expect(saved.completedObjectiveIds).toEqual(before.completedObjectiveIds);
  expect(saved.completedQuestIds).toEqual([]); expect(saved.recruits).toEqual([]);
  expect(saved.issuedInventory).toEqual([]); expect(saved.choices).toEqual({ 'IC-B1': null, 'IC-B2': null });
  expect(saved.journal.mapRoomIds.filter((id: string) => !['spec002:C01', 'spec002:C02', 'spec002:C03'].includes(id))).toEqual([]);
  writeFileSync(resolve(evidence, `scenic-tour-${info.project.name}.json`), JSON.stringify({ toured: [...seen], writesBeforeFinalManualSave: 0, finalManualSaveWrites: city.writes.length,
    savedRoom: saved.roomId, savedObjectives: saved.completedObjectiveIds, savedMapRooms: saved.journal.mapRoomIds }, null, 2) + '\n');
});

test('checkout opens separately and a verified Level 2 grant unlocks the room being viewed', async ({ city, page, context }) => {
  test.setTimeout(90_000);
  const state = { own1: true, own2: false, posts: [] as string[] };
  await context.route('https://checkout.stripe.com/**', route => route.fulfill({ contentType: 'text/plain', body: 'Simulated hosted Checkout' }));
  await city.open({ room: 3, completed: 2, edition: 'web-preview', commerce: commerce(state) });
  await button(page, 'Walk to The Seal’s Quay').click();
  await expect(scenic(page)).toBeVisible();
  const opened = context.waitForEvent('page');
  await button(page, 'Unlock Level 2 (Level 1 owner price) · US$5.79').click();
  const popup = await opened;
  await expect(popup).toHaveURL(checkout);
  await popup.close();
  expect(state.posts).toEqual(['commerce/episode-2-upgrade/checkout']);
  await button(page, 'Check purchase').click();
  await expect(scenic(page)).toContainText('Level 2 sightseeing stays open');
  state.own2 = true;
  await button(page, 'Check purchase').click();
  // The viewed room is one street from the last playable room, so the story resumes there.
  await expect(scenic(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'The Seal’s Quay', exact: true })).toBeVisible();
  expect(city.writes.filter(w => !w.includes('commerce'))).toEqual([]);
});

test('a Level 1 owner is offered Level 2 alone, and a bundle owner has everything', async ({ city, page }) => {
  test.setTimeout(60_000);
  const state = { own1: true, own2: false, posts: [] as string[] };
  await city.open({ room: 3, completed: 2, edition: 'web-preview', commerce: commerce(state) });
  await button(page, 'Walk to The Seal’s Quay').click();
  await expect(scenic(page)).toContainText('Owned: Level 1.');
  await expect(button(page, 'Unlock Level 2 (Level 1 owner price) · US$5.79')).toBeVisible();
  await expect(button(page, 'Unlock Level 1 · US$4.99')).toHaveCount(0);
  await expect(button(page, 'Unlock Levels 1 and 2 · US$10.78')).toHaveCount(0);
  state.own2 = true;
  await button(page, 'Check purchase').click();
  await expect(scenic(page)).toHaveCount(0);
});

test('a saved city resumes for a Level 2 owner with no Level 1, and never falls back to the Level 1 preview', async ({ city, page }) => {
  test.setTimeout(60_000);
  const state = { own1: false, own2: true, posts: [] as string[] };
  await city.open({ room: 5, completed: 2, edition: 'web-preview', commerce: commerce(state), title: true });
  await button(page, 'Continue').click();
  await expect(page.getByRole('heading', { name: 'District Dyers', exact: true })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Level 1 visitor preview' })).toHaveCount(0);
  await expect(scenic(page)).toHaveCount(0);
});

test('with no Level 2 and no Level 1, a saved paid room shows the scenic view and the full three-way offer', async ({ city, page }) => {
  test.setTimeout(60_000);
  const state = { own1: false, own2: false, posts: [] as string[] };
  await city.open({ room: 5, completed: 2, edition: 'web-preview', commerce: commerce(state), title: true });
  await button(page, 'Continue').click();
  const preview = scenic(page);
  await expect(preview).toBeVisible();
  await expect(page.getByRole('region', { name: 'Level 1 visitor preview' })).toHaveCount(0);
  for (const label of ['Unlock Level 1 · US$4.99', 'Unlock Level 2 · US$6.99', 'Unlock Levels 1 and 2 · US$10.78']) {
    await expect(button(page, label)).toBeVisible();
  }
  await expect(preview).toContainText('Save US$1.20, 10% off');
  await expect(preview).toContainText('Refunds: full refunds only');
  await expect(button(page, 'Unlock Level 2 (Level 1 owner price) · US$5.79')).toHaveCount(0);
  await expect(preview).toContainText('before applicable tax');
  await expect(page.getByRole('heading', { name: 'District Dyers', exact: true })).toBeFocused();
  expect(city.writes.filter(w => !w.includes('commerce'))).toEqual([]);
});

test('an unreadable catalog fails closed and never unlocks anything', async ({ city, page }) => {
  test.setTimeout(60_000);
  await city.open({ room: 5, completed: 2, edition: 'web-preview', title: true, commerce: () => ({ status: 503, body: { code: 'unavailable', message: 'The service is temporarily unavailable.', requestId: crypto.randomUUID() } }) });
  await button(page, 'Continue').click();
  const preview = scenic(page);
  await expect(preview).toContainText('Could not confirm ownership');
  await expect(preview).not.toContainText('US$');
  await expect(preview.getByRole('button', { name: /^Unlock/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'District Dyers', exact: true })).toBeFocused();
});

// Spec 005 T513: a direct start is a real, saveable campaign: pristine Level 1 half, city run at C01, entry 'direct'.
const pristine = (record: any) => {
  const base = structuredClone(minimum) as any;
  record.entry = 'direct'; record.episodeId = 'spec002';
  record.episodes.spec001 = base.episodes.spec001; record.player = base.player; record.notebook = base.notebook; record.outcomeHistory = [];
};
const directSlot = (room: number) => ({ room, completed: 0, edition: 'web-preview' as const, title: true, mutate: (_run: unknown, record: unknown) => pristine(record) });
const rooms = ['Threshold Customs', 'Frame Foundry', 'Brass Address Exchange'];

test('Start Level 2 from the title shows the recap, arrives at Threshold Customs and the run saves with entry direct', async ({ city, page }) => {
  test.setTimeout(90_000);
  const state = { own1: false, own2: false, posts: [] as string[] };
  await city.open({ room: 3, completed: 0, edition: 'web-preview', commerce: commerce(state), title: true });
  await button(page, 'Start Level 2 · Iron City').click();
  const recap = page.getByRole('dialog', { name: 'Start Level 2 · Iron City' });
  await expect(recap).toBeVisible();
  await expect(recap).toContainText('Threshold Customs');
  await expect(recap).toContainText('NQ');
  await expect(recap).toContainText('saves like any adventure');
  await expect(recap).toContainText('If you play Level 1 later, your Level 2 progress is kept');
  await expect(recap).not.toContainText(/episode/i);
  await button(page, 'Begin at Threshold Customs').click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeFocused();
  await expect(scenic(page)).toHaveCount(0);
  await expect(button(page, 'Walk to Frame Foundry')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Return to the Iron Threshold' })).toHaveCount(0);
  const saved = await city.save();
  expect(saved.entry).toBe('direct'); expect(saved.episodeId).toBe('spec002');
  const l1 = saved.episodes.spec001 as any;
  expect(l1.roomId).toBe('spec001:R01'); expect(l1.completedObjectiveIds).toEqual([]); expect(l1.flags).toEqual({});
  expect(saved.outcomeHistory).toEqual([]); expect(saved.player.inventory).toEqual([]); expect(saved.player.compendiumIds).toEqual([]);
  expect(saved.episodes.spec002.activeRun.roomId).toBe('spec002:C01');
  expect(saved.episodes.spec002.activeRun.journal.mapRoomIds).toEqual(['spec002:C01']);
});

for (const room of [1, 2, 3]) {
  test(`a saved direct start restores into ${rooms[room - 1]} for a visitor`, async ({ city, page }) => {
    test.setTimeout(60_000);
    await city.open({ ...directSlot(room), commerce: commerce({ own1: false, own2: false, posts: [] }) });
    await button(page, 'Continue').click();
    await expect(page.getByRole('heading', { name: rooms[room - 1]!, exact: true })).toBeFocused();
    await expect(scenic(page)).toHaveCount(0);
    expect(JSON.parse(city.raw).entry).toBe('direct');
  });
}

test('a saved direct start in C05 without Level 2 shows the scenic view and writes nothing', async ({ city, page }) => {
  test.setTimeout(60_000);
  await city.open({ ...directSlot(5), commerce: commerce({ own1: false, own2: false, posts: [] }) });
  await button(page, 'Continue').click();
  await expect(scenic(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'District Dyers', exact: true })).toBeFocused();
  expect(city.writes.filter(w => !w.includes('commerce'))).toEqual([]);
});

test('the title offers Play Level 1 only for a direct start, and playing it keeps Level 2 and starts Level 1 fresh', async ({ city, page }) => {
  test.setTimeout(90_000);
  await city.open({ ...directSlot(1), commerce: commerce({ own1: true, own2: false, posts: [] }) });
  await button(page, 'Continue').click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeFocused();
  const { revealControl } = await import('./support/adventure-controls');
  const play = await revealControl(page, 'Play Level 1 · The Underworld');
  await play.click();
  const dialog = page.getByRole('dialog', { name: 'Play Level 1 · The Underworld?' });
  await expect(dialog).toContainText('Your Level 2 progress is kept. Level 1 begins fresh.');
  await expect(dialog).toContainText('same Level 2 run. Nothing is lost.');
  await page.getByRole('button', { name: 'Play Level 1 · The Underworld', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toHaveCount(0);
  const saved = await city.save();
  expect(saved.entry).toBeUndefined(); expect(saved.episodeId).toBe('spec001');
  expect(saved.episodes.spec001.roomId).toBe('spec001:R01');
  expect(saved.episodes.spec002.activeRun.roomId).toBe('spec002:C01');
  expect(saved.episodes.spec002.activeRun.runId).toBe(JSON.parse(city.raw).episodes.spec002.activeRun.runId);
});

test('a story-progression city run never shows Play Level 1', async ({ city, page }) => {
  test.setTimeout(60_000);
  await city.open({ room: 1, completed: 0, edition: 'web-preview', title: true, commerce: commerce({ own1: true, own2: false, posts: [] }) });
  await button(page, 'Continue').click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Play Level 1 · The Underworld' })).toHaveCount(0);
});

test('a direct start walks to the Underworld through a door in Customs, with no menu, keeping the Level 2 run', async ({ city, page }) => {
  test.setTimeout(90_000);
  await city.open({ ...directSlot(1), commerce: commerce({ own1: true, own2: false, posts: [] }) });
  await button(page, 'Continue').click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeFocused();
  const door = page.getByRole('button', { name: 'Walk to the Underworld · Level 1' });
  await expect(door).toHaveAttribute('aria-expanded', 'false');
  await door.press('Enter');
  await expect(button(page, 'Begin Level 1')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(door).toBeFocused();
  await expect(door).toHaveAttribute('aria-expanded', 'false');
  expect(city.writes).toEqual([]);
  await door.click();
  await expect(page.getByRole('group', { name: 'Walk to the Underworld' })).toContainText('Your Level 2 progress is kept. Level 1 begins fresh.');
  // Declining changes nothing.
  await page.getByRole('button', { name: 'Stay in Iron City' }).click();
  await expect(door).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeVisible();
  await door.click();
  await page.getByRole('button', { name: 'Begin Level 1' }).click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toHaveCount(0);
  const saved = await city.save();
  expect(saved.entry).toBeUndefined(); expect(saved.episodeId).toBe('spec001');
  expect(saved.episodes.spec001.roomId).toBe('spec001:R01');
  expect(saved.episodes.spec002.activeRun.runId).toBe(JSON.parse(city.raw).episodes.spec002.activeRun.runId);
});

test('a city run that crossed from the Underworld has no Underworld door, only its balcony return', async ({ city, page }) => {
  test.setTimeout(60_000);
  await city.open({ room: 1, completed: 0, edition: 'web-preview', title: true, commerce: commerce({ own1: true, own2: false, posts: [] }) });
  await button(page, 'Continue').click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Walk to the Underworld · Level 1' })).toHaveCount(0);
  await expect(button(page, 'Walk back to the Iron Threshold')).toBeVisible();
});
