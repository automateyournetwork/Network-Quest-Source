// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Page } from '@playwright/test';
import full from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };
import { button, expect, game, test, type CityGame } from './support/city-entry';
import { closeFrame, openFrame, revealControl } from './support/adventure-controls';

// T154. Failed rooms, a lost WebGL context, unavailable audio, an expired
// session and a lost save each recover honestly, and none of them credits an
// activity the player did not perform. The disposable PHP account and the
// built client are real. Only the transport is made to fail.

const chip = (page: Page) => page.locator('.nq-city-visit').getByRole('button', { name: /^O0\d · / });
const scenery = (page: Page) => page.locator('.nq-city-visit [data-model]').first();
const latest = (page: Page) => page.getByRole('region', { name: 'Latest frame observation', exact: true });

// One real observation at the Exchange: A speaks to B across the cold table.
async function ring(page: Page) {
  await button(page, 'Use · Letter bells').press('Enter');
  await button(page, 'Predict p2 and p5').press('Enter');
  await button(page, 'Send A to B').press('Enter');
  const egress = latest(page).getByRole('list', { name: 'Egress ports', exact: true });
  await expect(egress.getByRole('listitem')).toHaveText(['p2', 'p5']);
  const text = await latest(page).innerText();
  await button(page, 'Close').press('Enter');
  return text;
}

async function reopenObservation(page: Page) {
  await button(page, 'Use · Letter bells').press('Enter');
  const text = await latest(page).innerText();
  await button(page, 'Close').press('Enter');
  return text;
}

const evidenceCount = (raw: string | null) => JSON.parse(raw!).episodes.spec002.activeRun.journal.evidence.length as number;

async function exchange(city: CityGame, options: Parameters<CityGame['open']>[0]) {
  await city.open(options);
  await expect(button(city.page, 'Use · Letter bells')).toBeVisible();
}

test('a failed room model keeps every action and observation, credits nothing and recovers on retry', async ({ city }) => {
  const { page } = city;
  await exchange(city, { room: 3, completed: 1, fail: /spec002\/rooms\/C03\/room\.glb$/ });
  await expect(scenery(page)).toHaveAttribute('data-model', 'fallback');
  const retry = button(page, 'Model unavailable · Retry');
  await expect(retry).toBeVisible();
  // The same verbs, targets and exits remain without the scenery.
  for (const name of ['Walk', 'Look', 'Talk', 'Use', 'Notebook', 'Compendium', 'Neighbor delivery', 'Stamp Sort', 'Use · Envelope bench', 'Use · Clock & register']) {
    await expect(button(page, name)).toBeVisible();
  }
  await expect(button(page, 'Walk to Frame Foundry')).toBeEnabled();
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  const observed = await ring(page);
  // One real observation is one real step of O02. The fault adds nothing to it.
  await expect(chip(page)).toHaveText('O02 · 1 of 4');
  city.update({ fail: /^no-such-asset$/ });
  await retry.press('Enter');
  await expect(scenery(page)).toHaveAttribute('data-model', 'ready');
  await expect(retry).toHaveCount(0);
  expect(await reopenObservation(page)).toBe(observed);
  await expect(chip(page)).toHaveText('O02 · 1 of 4');
  expect(city.writes).toEqual([]);
  expect(await city.slot()).toBe(city.raw);
});

test('a lost WebGL context drops to the text room, keeps the observation and can be retried', async ({ city }) => {
  const { page } = city;
  await exchange(city, { room: 3, completed: 1 });
  await expect(scenery(page)).toHaveAttribute('data-model', 'ready');
  await expect(chip(page)).toHaveText('O02 · 0 of 4');
  const observed = await ring(page);
  await expect(chip(page)).toHaveText('O02 · 1 of 4');
  const lost = await page.evaluate(() => {
    for (const canvas of document.querySelectorAll<HTMLCanvasElement>('.nq-city-visit canvas')) {
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      const extension = gl?.getExtension('WEBGL_lose_context');
      if (extension) { extension.loseContext(); return true; }
    }
    return false;
  });
  expect(lost).toBe(true);
  await expect(scenery(page)).toHaveAttribute('data-model', 'fallback');
  expect(await reopenObservation(page)).toBe(observed);
  await expect(button(page, 'Use · Letter bells')).toBeVisible();
  await expect(chip(page)).toHaveText('O02 · 1 of 4');
  // Scenery can be asked for again. The reading and the count do not move.
  await expect(scenery(page)).toHaveAttribute('data-model', 'fallback');
  await button(page, 'Model unavailable · Retry').press('Enter');
  await expect(scenery(page)).toHaveAttribute('data-model', 'ready');
  expect(await reopenObservation(page)).toBe(observed);
  await expect(chip(page)).toHaveText('O02 · 1 of 4');
  // Text scene is always available and leaves the same words.
  const mode = page.getByRole('combobox', { name: 'Scene' });
  await mode.selectOption('text');
  await expect(mode).toHaveValue('text');
  expect(await reopenObservation(page)).toBe(observed);
  expect(city.writes).toEqual([]);
});

test('unavailable audio never blocks, credits or hides an observation', async ({ city }) => {
  const { page } = city;
  await exchange(city, { room: 3, completed: 1, audio: true, fail: /\.mp3$/ });
  await expect(scenery(page)).toHaveAttribute('data-model', 'ready');
  const observed = await ring(page);
  expect(observed).toContain('Egress');
  await expect(chip(page)).toHaveText('O02 · 1 of 4');
  // Sound was genuinely requested and refused, not silently disabled.
  expect(city.requests.some(row => /^GET .*\.mp3$/.test(row))).toBe(true);
  const notice = page.locator('.nq-game-chrome .nq-city-audio-note');
  await expect(notice).toHaveText('Sound unavailable. Open Sound and reading to replay or read the transcript.');
  await expect(notice).toBeInViewport();
  city.update({ fail: /^no-such-asset$/ });
  await button(page, 'Walk to Frame Foundry').press('Enter');
  await expect(page.locator('.nq-city-visit h1')).toHaveText('Frame Foundry');
  await expect(notice).toBeEmpty();
  expect(city.writes).toEqual([]);
});

test('failed city cues keep their transcripts until each can be replayed, even at 320px', async ({ city }) => {
  const { page } = city;
  await exchange(city, { room: 3, completed: 1, audio: true, viewport: { width: 320, height: 640 },
    fail: /\/(bell-street|bell-ropes)\.mp3$/ });
  const notice = page.locator('.nq-game-chrome .nq-city-audio-note');
  await expect(notice).toHaveText(/^Sound unavailable/);
  await expect(notice).toBeInViewport({ ratio: 1 });
  await openFrame(page, 'Sound and reading');
  const music = page.locator('.city-score'), sounds = page.locator('.city-sounds');
  for (const player of [music, sounds]) {
    await expect(player).toHaveAttribute('data-playback', 'unavailable');
    await expect(player.locator('p')).toHaveText(/\S+/);
  }
  city.update({ fail: /^no-such-asset$/ });
  await button(page, 'Replay music').press('Enter');
  await expect(music).toHaveAttribute('data-playback', 'playing');
  await expect(notice).toHaveText(/^Sound unavailable/);
  await button(page, 'Replay sound').press('Enter');
  await expect(sounds).toHaveAttribute('data-playback', 'playing');
  await expect(notice).toBeEmpty();
  await closeFrame(page);
  expect(await ring(page)).toContain('Egress');
  await expect(chip(page)).toHaveText('O02 · 1 of 4');
  expect(city.writes).toEqual([]);
  expect(await city.slot()).toBe(city.raw);
});

test('deliberately muted city cues stay silent without an unavailable warning', async ({ city }) => {
  const { page } = city;
  await exchange(city, { room: 3, completed: 1, audio: false });
  expect(await ring(page)).toContain('Egress');
  await expect(page.locator('.nq-game-chrome .nq-city-audio-note')).toBeEmpty();
  await openFrame(page, 'Sound and reading');
  await button(page, 'Replay music').press('Enter');
  await button(page, 'Replay sound').press('Enter');
  await expect(page.locator('.city-score')).toHaveAttribute('data-playback', 'muted');
  await expect(page.locator('.city-sounds')).toHaveAttribute('data-playback', 'muted');
  expect(city.requests.filter(row => /\.mp3$/.test(row))).toEqual([]);
  await expect(page.locator('.nq-game-chrome .nq-city-audio-note')).toBeEmpty();
  expect(city.writes).toEqual([]);
});

test('an expired session is reported, keeps the unsaved work and saves nothing until the player signs in again', async ({ city }) => {
  const { page } = city;
  let expired = false;
  await exchange(city, { room: 3, completed: 1, expire: () => expired });
  const observed = await ring(page);
  const before = city.raw;
  expect(evidenceCount(before)).toBe(0);
  expired = true;
  await closeFrame(page);
  await (await revealControl(page, 'Save')).click();
  await expect(page.getByText(/Sign in to review and save this adventure|Sign-in expired/).first()).toBeVisible();
  await expect(page.getByText('The save could not be confirmed.')).toHaveCount(0);
  await expect(page.getByText(/^Saved at /)).toHaveCount(0);
  expect(await city.slot()).toBe(before);
  expect(city.writes).toEqual([]);
  // The work is still in this tab, and no objective was invented.
  await button(page, 'Cancel sign-in').press('Enter');
  await closeFrame(page);
  expect(await reopenObservation(page)).toBe(observed);
  await expect(chip(page)).toHaveText('O02 · 1 of 4');
  // Signing in again is a separate act: check the session, then replace deliberately.
  expired = false;
  const pending = page.waitForResponse(r => r.url() === game + 'api/v1/save' && r.request().method() === 'PUT');
  await closeFrame(page);
  await (await revealControl(page, 'Save')).click();
  const check = button(page, 'Check Session');
  if (await check.isVisible()) await check.click();
  await (await revealControl(page, 'Replace With This Adventure')).click();
  await (await revealControl(page, 'Confirm replacement')).click();
  expect((await pending).status()).toBe(200);
  const saved = JSON.parse((await city.slot())!);
  expect(saved.episodes.spec002.activeRun.completedObjectiveIds).toEqual(['spec002:O01']);
  expect(saved.episodes.spec002.activeRun.journal.evidence.length).toBeGreaterThan(0);
  expect(city.writes).toEqual(['PUT api/v1/save']);
});

test('a lost save request keeps the acknowledged slot and retrying the pending save commits it once', async ({ city }) => {
  const { page } = city;
  let lose = false;
  await exchange(city, { room: 3, completed: 1, drop: (method, path) => lose && method === 'PUT' && path.endsWith('/save') });
  const observed = await ring(page);
  const acknowledged = await city.slot();
  lose = true;
  await closeFrame(page);
  await (await revealControl(page, 'Save')).click();
  await (await revealControl(page, 'Replace With This Adventure')).click();
  await (await revealControl(page, 'Confirm replacement')).click();
  await expect(page.getByRole('dialog', { name: 'Save outcome unconfirmed', exact: true })).toBeVisible();
  await expect(page.getByText(/^Saved at /)).toHaveCount(0);
  expect(await city.slot()).toBe(acknowledged);
  expect(city.writes).toEqual(['PUT api/v1/save']);
  // The exact pending operation is retried, not replaced. Nothing was acknowledged twice.
  lose = false;
  const retried = page.waitForResponse(r => r.url().endsWith('/api/v1/save') && r.request().method() === 'PUT');
  await button(page, 'Retry pending save').press('Enter');
  expect((await retried).status()).toBe(200);
  await expect(page.getByText(/^Saved at /).first()).toBeAttached();
  expect(city.writes).toEqual(['PUT api/v1/save', 'PUT api/v1/save']);
  const committed = JSON.parse((await city.slot())!);
  expect(committed.episodes.spec002.activeRun.completedObjectiveIds).toEqual(['spec002:O01']);
  expect(committed.episodes.spec002.activeRun.journal.evidence.length).toBeGreaterThan(0);
  await closeFrame(page, el => el.press('Enter'));
  expect(await reopenObservation(page)).toBe(observed);
});

// Graphics absent. WebGL is refused for the whole page and every image,
// model and engraving fails, so the visit has only its semantic controls.
// Every room must still say where it is, list its exits and offer each
// instrument, target and observation as native text controls.
const rooms: [number, number, ((run: never) => void)?][] = [
  [1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [6, 3], [7, 4], [8, 4], [9, 4], [10, 5],
  [11, 6, run => {
    const signed = structuredClone(full.episodes.spec002.activeRun) as never as Record<string, unknown> & { journal: unknown; choices: Record<string, unknown> };
    Object.assign(run as object, { choices: { ...signed.choices, 'IC-B2': null }, completedQuestIds: signed['completedQuestIds'],
      issuedInventory: signed['issuedInventory'], dialogueEffectIds: signed['dialogueEffectIds'] });
    (run as { journal: unknown }).journal = signed.journal;
  }],
  // The Postern is the authored save's own room: signed dispatch and verdict, as shipped.
  [12, 8],
];
for (const [room, completed, mutate] of rooms) {
  test('C' + String(room).padStart(2, '0') + ' with graphics absent keeps every action, target and observation in text', async ({ city }) => {
    const { page } = city;
    await city.open({ room, completed, noWebGL: true, fail: /\.(?:glb|webp|png|svg)$/, verbatim: room === 12, mutate: mutate as never });
    const visit = page.locator('.nq-city-visit');
    await expect(visit.locator('canvas:visible')).toHaveCount(0);
    if (room === 9) {
      // The Canopy keeps its six ends, table and probes as text buttons beside the live readings.
      for (const end of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) await expect(page.locator('button[data-leaf="' + end + '"]')).toBeVisible();
      for (const name of ['Port table', 'Field test', 'Previous step']) await expect(button(page, name)).toBeVisible();
      for (const part of ['step', 'replay']) await expect(page.locator('.canopy-' + part)).toBeVisible();
      await expect(page.locator('.canopy-target')).toContainText('Look · Cedar C2');
      await expect(page.locator('.canopy-carrier')).toContainText('Carrier up');
    } else await expect(visit.getByRole('navigation', { name: 'City exits' }).getByRole('button').first()).toBeAttached();
    for (const verb of ['Walk', 'Look', 'Talk', 'Use', 'Notebook', 'Compendium']) await expect(button(page, verb)).toBeVisible();
    // Every instrument, person and practice control opens real text, then Escape closes it.
    const opened: string[] = [];
    for (const target of await visit.locator('button[aria-keyshortcuts], button.city-instrument, button[aria-description]').all()) {
      if (!(await target.isVisible()) || !(await target.isEnabled())) continue;
      const label = (await target.innerText()).trim().replace(/\s+/g, ' ');
      if (!label || /^(Walk|Look|Talk|Use|Notebook|Compendium|Exits)$/.test(label)) continue;
      // Q adds the frame's Read button to the controls above. It opens a
      // role-based window, while the city's instruments use native dialogs.
      const reader = await target.getAttribute('aria-label') === 'Read full caption';
      await target.press('Enter');
      const panel = page.locator('dialog[open], .nq-frame-window[role="dialog"]:visible');
      if (reader) await expect(page.getByRole('dialog', { name: 'Full caption' })).toBeVisible();
      if (await panel.count()) {
        expect((await panel.first().innerText()).trim().length, label).toBeGreaterThan(20);
        await page.keyboard.press('Escape');
        await expect(panel).toHaveCount(0);
        if (reader) await expect(target).toBeFocused();
        else opened.push(label);
      }
    }
    expect(opened.length, 'at least one instrument or practice opened as text').toBeGreaterThan(0);
    // The Notebook records the room in words, and the chip still states the mandatory count.
    await button(page, 'Notebook').press('Enter');
    await expect(page.getByRole('dialog', { name: 'Field notebook', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    expect(city.writes).toEqual([]);
  });
}

// Spec006 · F43. An accepted load has no write receipt. Inspect the mounted
// status even while the game menu is closed, then check the first real action.
test('city restore stays loaded until a frame observation changes the run', async ({ city }) => {
  const { page } = city;
  await exchange(city, { room: 3, completed: 1, noWebGL: true });
  const loaded = page.getByText('Save loaded', { exact: true });
  await expect(loaded).toBeVisible();
  await button(page, 'Notebook').press('Enter');
  await page.keyboard.press('Escape');
  await expect(loaded).toBeVisible();
  await ring(page);
  await expect(page.getByText('Unsaved changes', { exact: true })).toBeVisible();
  expect(city.writes).toHaveLength(0);
  expect(await city.slot()).toBe(city.raw);
});
