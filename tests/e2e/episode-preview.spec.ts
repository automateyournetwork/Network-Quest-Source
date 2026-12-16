// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import world from '../../content/spec001/world.json' with { type: 'json' };
import type { room as Room } from '../../src/content/schema-types.generated';
import { expect, test, type Page } from '@playwright/test';
import { clickButton, closeFrame, tabTo } from './support/adventure-controls';

test.use({ reducedMotion: 'reduce', launchOptions: { args: ['--mute-audio'], firefoxUserPrefs: { 'media.volume_scale': '0.0' } } });

async function reachWorkshop(page: Page) {
  await page.goto('?edition=web-preview');
  const click = (label: string) => clickButton(page, label);
  const heading = (label: string) => page.getByRole('heading', { name: label, exact: true });
  const walk = async (name: string) => { await click('Walk'); await click('Walk to ' + name); };
  await expect(page.getByText(/three areas are fully playable/i)).toBeVisible();
  await click('New Adventure');
  await click('Look'); await click('Look at power indication'); await click('Look at link indication');
  await click('Talk'); await click('Talk to Photon the Firefly'); await click('Skip dialogue');
  await click('Use'); await click('Inspect physical path');
  await walk("The Titan's Workshop");
  await click('Talk'); await click('Talk to the Titan'); await click('Skip dialogue');
  await click('Look'); await click('Identify known-good endpoints'); await click('Identify physical path under test');
  await click('Notebook');
  await page.getByRole('textbox', { name: 'Hypothesis', exact: true }).fill('Compare the length of the two physical paths.');
  await click('Pin hypothesis'); await click('Close notebook'); await click('Continue as guest');
  return { click, heading, walk };
}

test('Retry scenery recovers a cached unreadable layer without disturbing the visit', async ({ page }) => {
  test.setTimeout(75_000);
  const { heading, walk } = await reachWorkshop(page);
  const urls: URL[] = [];
  await page.route('**/assets/images/R05/background.webp*', route => {
    const url = new URL(route.request().url());
    urls.push(url);
    // A retained bad 200 can poison this URL even on a later image element.
    if (!url.searchParams.has('retry')) return route.fulfill({
      status: 200, contentType: 'image/webp', body: 'truncated', headers: { 'Cache-Control': 'max-age=3600' },
    });
    return route.continue();
  });
  await walk('The Photon Gardens');
  const visit = page.getByRole('region', { name: 'Level 1 visitor preview' });
  const retry = visit.getByRole('button', { name: 'Retry scenery' });
  await expect(retry).toBeVisible();
  await expect(visit.locator('img[src$="guides/rooms/R05.webp"]')).toBeVisible();
  await expect(visit.getByText(/Characters .*Single-Mode Unicorn.*Multimode Hydra/)).toBeVisible();
  await expect(visit.getByText(/In the room .*Connector inspection dock/)).toBeVisible();
  await visit.getByRole('button', { name: 'Walk', exact: true }).press('Enter');
  await expect(visit.getByText('Clear inspection walkway', { exact: true })).toBeVisible();
  await expect(visit.getByText('Show less', { exact: true })).toBeVisible();
  await tabTo(page, retry);
  await page.keyboard.press('Enter');
  await expect.poll(() => visit.locator('img').evaluateAll(images => images.length === 3 && images.every(img =>
    img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0))).toBe(true);
  expect(urls).toHaveLength(2);
  expect(urls[1]!.pathname).toBe(urls[0]!.pathname);
  expect(urls[1]!.searchParams.get('retry')).toBeTruthy();
  await expect(retry).toBeHidden();
  await expect(visit.locator('.nq-scenic-stage summary')).toBeFocused();
  await expect(visit.locator('.nq-room')).toHaveAttribute('data-player-foot', '4.000,0.000,5.500');
  await visit.locator('.nq-scenic-stage summary').press('Escape');
  const entrance = visit.locator('[data-graybox-object="spec001:R05.entry"]');
  await entrance.click();
  await expect(visit.locator('.nq-room')).toHaveAttribute('data-player-foot', '5.000,0.000,3.000');
  await expect(visit.locator('.nq-tour-position')).toHaveText('Room entrance');
  await expect(heading('The Photon Gardens')).toBeVisible();
  await visit.getByRole('button', { name: "Walk to The Titan's Workshop" }).click();
  await expect(heading("The Titan's Workshop")).toBeVisible();
});

test('a visitor plays the three free maps and explores the nine scenic maps by keyboard', async ({ page }) => {
  test.setTimeout(180_000);
  const { click, heading, walk } = await reachWorkshop(page);
  await walk('The Copper Warrens');
  await click('Use'); await click('Read and keep the supplied compatibility card');
  await click('Read and keep the diagnosed-defect card; this is not a performed measurement');
  await click('Fit the supplied replacement section: 85 m + 10 m');
  await closeFrame(page); await click('Diagnostics'); await click('Take measurement');
  await page.getByRole('dialog', { name: 'Diagnostics', exact: true }).getByRole('button', {name: 'Submit this reading'}).last().click();
  await expect(page.getByRole('dialog', { name: 'Diagnostics', exact: true })).toContainText('Objective complete.');
  await click('Close diagnostics');
  await click('Open Maintenance record');
  await click('Practice with one supplied record'); await click('Read explanation');
  await expect(page.getByRole('dialog', { name: 'Optional activity' })).toContainText('not the missing Photon Gardens observation');
  await click('Close the record and return');
  await click('Inventory');
  await expect(page.getByRole('dialog', { name: 'Inventory' })).toContainText('Reusable inspection kit');
  await click('Close Inventory');
  await click('Party');
  await expect(page.getByRole('dialog', { name: 'Party' })).toBeVisible();
  await click('Close party');
  await click('Compendium');
  await page.getByRole('button', { name: /^Open notebook source:/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'Notebook' })).toBeVisible();
  await click('Close notebook');
  await click('Notebook');
  const objectives = page.locator('ul[aria-label="Objectives"]:visible');
  const before = await objectives.innerText();
  const maps = page.getByRole('list', { name: 'Maps', exact: true });
  const knownRooms = await maps.innerText();
  await click('Close notebook');
  await walk('The Echo Cavern');
  const visit = page.getByRole('region', { name: 'Level 1 visitor preview' });
  await expect(visit).toBeVisible();
  const seen = new Set<string>();
  const inspectScenery = async () => {
    const title = await visit.getByRole('heading').innerText();
    const metadata = world.rooms.find(entry => entry.name === title)!;
    const room = JSON.parse(readFileSync('content/spec001/rooms/' + metadata.shortId + '.json', 'utf8')) as Room;
    const scene = visit.locator('.nq-room[data-rendered=true]');
    await expect(scene).toHaveAttribute('data-room-id', metadata.id, { timeout: 15_000 });
    await expect(scene.locator('canvas.nq-room-focal')).toBeVisible();
    // Verify every registered model and sprite sheet, including non-hotspot props.
    const uses = ['background', 'midground', 'foreground', 'character-placement', 'prop-placement', 'room-architecture', 'sprite-animation'];
    const required = room.mediaBindings!.filter(b => uses.includes(b.use)).map(b => b.assetId);
    const loaded = (await scene.getAttribute('data-asset-ids'))!.split(' ');
    expect(loaded.sort()).toEqual(required.sort());
    for (const id of room.characterIds) {
      await expect(visit.locator('.nq-scenic-stage details')).toContainText(world.characters.find(c => c.id === id)!.name);
    }
    if (metadata.shortId === 'R12') await expect(scene.locator('.nq-room-stage')).toHaveAttribute('data-mural-folio', 'blank');
    const rail = visit.getByRole('group', { name: 'Adventure controls · Walk only' });
    const step = rail.getByRole('button', { name: 'Walk', exact: true });
    await expect(step).toBeEnabled();
    await expect(rail.locator('button:enabled')).toHaveCount(1);
    await expect(rail.locator('button:disabled .nq-tour-lock')).toHaveCount(9);
    for (const name of ['Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party', 'Scene', 'Evidence']) {
      await expect(rail.getByRole('button', { name: name + ' · Locked during this visit' })).toBeDisabled();
    }
    const entrance = await scene.getAttribute('data-player-foot');
    expect(entrance).toBeTruthy();
    const entryPin = scene.locator('[data-graybox-object="' + room.safePositions[0]!.id + '"]');
    const floorPin = scene.locator('[data-graybox-object="' + room.walkRegions[0]!.id + '"]');
    await expect(entryPin).toBeHidden();
    await expect(floorPin).toBeVisible();
    await step.press('Enter');
    await expect(entryPin).toBeVisible();
    await expect(floorPin).toBeHidden();
    await expect(scene).not.toHaveAttribute('data-player-foot', entrance!);
    await expect(visit.locator('.nq-tour-position')).toHaveText(room.walkRegions[0]!.label);
    await page.keyboard.press('w');
    await expect(scene).toHaveAttribute('data-player-foot', entrance!);
    await expect(visit.locator('.nq-tour-position')).toHaveText('Room entrance');
    await expect(visit.locator('[data-graybox-object*="HOTSPOT"]:visible')).toHaveCount(0);
    await expect(page.locator('.nq-game .nq-room')).toHaveAttribute('data-paused', 'true');
    seen.add(room.id);
    await expect(visit.locator('audio[controls]')).toHaveCount(1);
    await expect.poll(() => visit.locator('img').evaluateAll(images =>
      images.filter(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0).length)).toBe(3);
    await expect(page.getByRole('button', { name: /^(?:Use|Look|Talk|Diagnostics|Repair plan|Validate repair|Party)$/ })).toHaveCount(0);
  };
  await inspectScenery();
  const details = visit.getByText('Sound and reading', { exact: true });
  await tabTo(page, details);
  await page.keyboard.press('Enter');
  await expect(visit.getByRole('slider', { name: 'Text size' })).toBeVisible();
  await visit.getByRole('combobox', { name: 'Reduced motion' }).selectOption('on');
  await details.press('Enter');
  for (const key of ['i', 'n', 'c', 'w', 'l', 't', 'u', 'Escape']) {
    await page.keyboard.press(key);
    await expect(visit).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  const walkScenic = async (name: string) => {
    const exit = visit.getByRole('button', { name: 'Walk to ' + name, exact: true });
    await tabTo(page, exit);
    await page.keyboard.press('Enter');
    await expect(heading(name)).toBeFocused();
    await inspectScenery();
  };
  await walkScenic('The Backhoe Rift');
  const retiredRiftExit = await visit.getByRole('button', { name: 'Walk to The Iron Threshold' }).elementHandle();
  await walkScenic('The Iron Threshold');
  await walkScenic('The Backhoe Rift');
  // The Walk check above left keyboard focus on Walk. An exit from an older
  // visit must neither navigate nor steal focus when that room is redrawn.
  const currentWalk = visit.getByRole('button', { name: 'Walk', exact: true });
  await expect(currentWalk).toBeFocused();
  await retiredRiftExit!.evaluate(button => (button as HTMLButtonElement).click());
  await expect(heading('The Backhoe Rift')).toBeVisible();
  await expect(currentWalk).toBeFocused();
  await retiredRiftExit!.dispose();
  await walkScenic('The Prism Vault');
  await walkScenic('The Photon Gardens');
  await visit.getByRole('button', { name: "Walk to The Titan's Workshop" }).click();
  await expect(heading("The Titan's Workshop")).toBeVisible();
  await walk('The Clockworks');
  await inspectScenery();
  await visit.getByRole('button', { name: "Walk to The Titan's Workshop" }).click();
  await walk('The Shell Market');
  await inspectScenery();
  await visit.getByRole('button', { name: "Walk to The Titan's Workshop" }).click();
  await walk('The Skywell');
  await inspectScenery();
  for (const name of ['The Storm Observatory', 'The Backhoe Rift', 'The Clockworks']) await walkScenic(name);
  await visit.getByRole('button', { name: "Walk to The Titan's Workshop" }).click();
  await click('Notebook');
  expect([...seen].sort()).toEqual(world.rooms.slice(3).map(room => room.id).sort());
  expect(await objectives.innerText()).toBe(before);
  expect(await maps.innerText()).toBe(knownRooms);
});

test('touring with graphics unavailable keeps the room illustration, Walk and return path at 200% text', async ({ page }) => {
  test.setTimeout(100_000);
  const { walk, heading } = await reachWorkshop(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/assets/images/R05/midground.webp*', route => route.abort());
  await walk('The Photon Gardens');
  const visit = page.getByRole('region', { name: 'Level 1 visitor preview' });
  await expect(visit.getByRole('button', { name: 'Retry scenery' })).toBeVisible();
  const rail = visit.getByRole('group', { name: 'Adventure controls · Walk only' });
  const checkCommands = async () => {
    await expect(rail.getByRole('button')).toHaveCount(10);
    await expect(rail.locator('button:disabled .nq-tour-lock:visible')).toHaveCount(9);
    expect(await rail.getByRole('button').evaluateAll(buttons => buttons.filter(button =>
      button.clientWidth < 42 || button.clientHeight < 42 || button.scrollWidth > button.clientWidth + 1
    ).map(button => button.textContent))).toEqual([]);
    expect(await visit.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  };
  for (const width of [320, 688, 768, 1160, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await checkCommands();
  }
  const atlas = visit.locator('img[src$="guides/rooms/R05.webp"]');
  await expect.poll(() => atlas.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1280);
  await visit.getByText('Sound and reading', { exact: true }).press('Enter');
  await visit.getByRole('slider', { name: 'Text size' }).press('End');
  await visit.getByText('Sound and reading', { exact: true }).press('Escape');
  await checkCommands();
  await visit.getByRole('button', { name: 'Walk', exact: true }).press('Enter');
  await expect(visit.locator('.nq-tour-position')).toHaveText('Clear inspection walkway');
  await visit.getByRole('button', { name: "Walk to The Titan's Workshop" }).press('Enter');
  await expect(heading("The Titan's Workshop")).toBeVisible();
  await expect(visit.locator('canvas')).toHaveCount(0);
});

test('the released entry keeps its original title and gameplay controls', async ({page}) => {
  await page.goto('./');
  await expect(page.getByText(/three areas are fully playable/i)).toHaveCount(0);
  await clickButton(page, 'New Adventure');
  await expect(page.getByRole('heading', { name: 'The Arrival Lift', exact: true })).toBeVisible();
});

test('browser Back and Forward honor the entry edition', async ({ page }) => {
  await page.goto('./');
  await page.goto('?edition=web-preview');
  await expect(page.getByText(/three areas are fully playable/i)).toBeVisible();
  await page.goBack();
  await expect(page.getByText(/three areas are fully playable/i)).toHaveCount(0);
  await page.goForward();
  await expect(page.getByText(/three areas are fully playable/i)).toBeVisible();
  await clickButton(page, 'New Adventure');
  await expect(page.getByRole('heading', { name: 'The Arrival Lift', exact: true })).toBeVisible();
});
