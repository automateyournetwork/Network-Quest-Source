// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { button, expect, test } from './support/city-entry';
import { closeFrame, openFrame } from './support/adventure-controls';
import full from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };

// Selecting a verb must already point at the subject before the player
// moves the mouse. Check the projected illustration as well as the controls.
const rooms: [number, number][] = [
  [1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [6, 3], [7, 4], [8, 4], [9, 4], [10, 5], [11, 6], [12, 8],
];
const greetings = [
  'Welcome to Customs', 'I drum the preamble', 'Pull the first rope', 'Who has this IPv4 address?',
  'Ten for the office', 'See that shuttle?', 'Three plaques', 'Use the register', null,
  'The clerk counted two chains', 'Check the port label', 'Lift the flap. What destination is written on the packet inside?',
];

for (const [room, completed] of rooms) {
  const id = 'C' + String(room).padStart(2, '0');
  test(id + ' marks what can be used and names the selected verb on hover', async ({ city }, info) => {
    const { page } = city;
    test.setTimeout(60_000);
    await city.open({ room, completed, verbatim: room === 12, viewport: { width: 1440, height: 900 },
      mutate(run) {
        if (room !== 11) return;
        const signed = structuredClone(full.episodes.spec002.activeRun);
        Object.assign(run, { choices: { ...signed.choices, 'IC-B2': null }, completedQuestIds: signed.completedQuestIds,
          issuedInventory: signed.issuedInventory, dialogueEffectIds: signed.dialogueEffectIds, journal: signed.journal });
      },
    });
    const layer = page.locator('.city-pointers');
    const rail = page.locator('.iron-room .nq-game-toolbar');
    await expect(rail.locator('button')).toHaveText([
      'Walk', 'Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party', 'Scene', 'Evidence',
    ]);
    await expect(rail.locator('button .nq-command-art')).toHaveCount(10);
    const line = greetings[room - 1];
    if (line) {
      await expect(page.locator('.nq-media-caption')).toContainText(line);
      await expect(page.locator('.nq-media-caption')).toBeInViewport();
      await expect(page.locator('.nq-media-cue').filter({ hasText: line })).toHaveAttribute('data-audio-status', 'muted');
    } else await expect(page.locator('.nq-media-caption')).toBeEmpty();
    expect(city.requests.some(r => r.endsWith('.mp3'))).toBe(false);
    // A click-through overlay can still hide the entire picture if it inherits the footer gradient.
    await expect(layer).toHaveCSS('background-image', 'none');
    await expect(layer).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(layer).toHaveCSS('pointer-events', 'none');
    const target = page.locator('.city-instrument, .brass-instruments > button, .post-object, .canopy-leaf:visible').first();
    for (const [width, height] of [[1440, 900], [1280, 720], [390, 844], [320, 640]] as const) {
      await page.setViewportSize({ width, height });
      const arrows = page.locator('.city-pointer:visible');
      await expect(arrows.first(), id + ' arrow at ' + width).toBeVisible();
      if (room === 9) await expect(arrows).toHaveCount(6);
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      // Each arrow sits over a real control and inside the scene.
      const stage = { x: 0, width };
      for (const box of await arrows.evaluateAll(list => list.map(el => el.getBoundingClientRect().toJSON()))) {
        expect(box.left, id + ' arrow inside scene at ' + width).toBeGreaterThanOrEqual(stage.x - 1);
        expect(box.right).toBeLessThanOrEqual(stage.x + stage.width + 1);
      }
      const shots = process.env['NQ_POINTER_SHOTS'];
      await button(page, 'Talk').click();
      await expect(button(page, 'Talk')).toHaveAttribute('aria-pressed', 'true');
      if (room !== 9) {
        await expect(layer.locator('.city-marker[data-art] .nq-verb-label[data-command^="Talk"]').first()).toBeVisible();
      } else await expect(arrows).toHaveCount(6);
      if (shots && width >= 1280) await page.screenshot({ path: shots + '/' + id + '-' + width + '-talk.png' });
      for (const verb of ['Look', 'Use'] as const) {
        await button(page, verb).click();
        await expect(button(page, verb)).toHaveAttribute('aria-pressed', 'true');
        await expect(button(page, verb).locator('span')).toHaveCSS('text-decoration-line', 'underline');
        if (room !== 9) {
          const labels = layer.locator('.city-marker[data-art] .nq-verb-label[data-command^="' + verb + '"]');
          await expect(labels).toHaveCount(room <= 3 ? 3 : 1);
          await expect(labels.first()).toBeInViewport({ ratio: 1 });
        }
        if (shots && width >= 1280) await page.screenshot({ path: shots + '/' + id + '-' + width + '-' + verb.toLowerCase() + '.png' });
        await target.hover();
        const caption = page.locator('.city-pointer-caption');
        await expect(caption, id + ' caption names ' + verb + ' at ' + width).toHaveText(new RegExp('^' + verb + ' '));
        if (room === 1) await expect(caption).toHaveText((verb === 'Look' ? 'Look at' : 'Use') + ' the bench instrument');
        await expect(caption).toBeInViewport({ ratio: 1 });
        // The Canopy has six physical ports. In other rooms the tip
        // must land on the artwork, not at the edge of the text plaque.
        await expect.poll(() => target.evaluate(control => {
          const art = document.querySelector('.iron-room :is(.post-view,.brass-art,.city-print)')?.getBoundingClientRect();
          const box = control.getBoundingClientRect();
          return Array.from(document.querySelectorAll('.city-pointer')).some(arrow => {
            const rect = arrow.getBoundingClientRect();
            if (art) return !!arrow.closest('[data-art]') && rect.left >= art.left && rect.right <= art.right
              && rect.top >= art.top && rect.bottom <= art.bottom && rect.width >= 22 && rect.height >= 15;
            if (rect.height > rect.width) {
              return Math.abs(rect.top + rect.height / 2 - box.top - box.height / 2) < 2
                && Math.min(Math.abs(rect.right - box.left), Math.abs(rect.left - box.right)) < 10;
            }
            return Math.abs(rect.left + rect.width / 2 - box.left - box.width / 2) < 2 && Math.abs(rect.bottom - box.top + 3) < 2;
          });
        })).toBe(true);
        const c = (await caption.boundingBox())!;
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.x + c.width).toBeLessThanOrEqual(width + 1);
        if (room === 9) {
          const overlaps = await page.evaluate(() => {
            const labels = Array.from(document.querySelectorAll('.canopy-station, .canopy-leaf'), el => el.getBoundingClientRect());
            return Array.from(document.querySelectorAll('.city-pointer, .city-pointer-caption')).some(el => {
              const r = el.getBoundingClientRect();
              return labels.some(b => b.left < r.right && b.right > r.left && b.bottom > r.top && b.top < r.bottom);
            });
          });
          expect(overlaps, 'keep all six ports and each bridge name clear').toBe(false);
        }
        if (verb === 'Look') {
          const file = id + '-' + width + '-pointer.png';
          await page.screenshot({ path: shots ? shots + '/' + file : info.outputPath(file) });
        }
      }
      await page.mouse.move(2, 2);
      await expect(page.locator('.city-pointer-caption')).toBeHidden();
      await target.focus();
      await expect(page.locator('.city-pointer-caption')).toHaveText(/^Use /);
      await button(page, 'Look').focus();
    }
    const mode = page.locator('.iron-room select').filter({ has: page.locator('option[value="text"]') }).first();
    await mode.selectOption('text');
    await expect(layer).toBeHidden();
    await expect(target).toBeVisible();
    await mode.selectOption('low');
    await expect(layer).toBeVisible();
    // Access to roads doesn't require spotting an arrow or changing verbs.
    const streets = page.locator('.city-surface .city-passages > button');
    const streetNames = await streets.evaluateAll(links => links.map(link => {
      const label = link.cloneNode(true) as HTMLElement;
      label.querySelectorAll('[aria-hidden=true],svg,kbd').forEach(decoration => decoration.remove());
      return { name: label.textContent!.trim(), locked: link.matches(':disabled') };
    }));
    const key = button(page, 'Scene');
    const window = page.getByRole('dialog', { name: 'Scene objects and exits' });
    for (const verb of ['Walk', 'Talk']) {
      await button(page, verb).press('Enter');
      await key.press('Enter');
      await expect(window.getByRole('heading', { name: 'Exits' })).toBeVisible();
      await expect(window.getByRole('button', { name: 'Low detail' })).toHaveAttribute('aria-pressed', 'true');
      for (const route of streetNames) {
        const sign = window.getByRole('button', { name: route.name });
        await expect(sign).toHaveCount(1);
        if (route.locked) await expect(sign).toBeDisabled();
        else await expect(sign).toBeEnabled();
      }
      if (room === 9) await expect(window.getByRole('button', { name: 'Exits', exact: true })).toBeVisible();
      if (room === 12) await expect(window.getByRole('button', { name: 'Check Wilderness routes' })).toBeVisible();
      if (verb === 'Walk') await page.keyboard.press('Escape');
      else await window.getByRole('button', { name: 'Text scene' }).press('Enter');
      await expect(key).toBeFocused();
    }
    await expect(mode).toHaveValue('text');
    expect(city.writes).toEqual([]);
  });
}

test('arriving at Customs speaks and captions a welcome, as the Underworld lift does', async ({ city }) => {
  await city.open({ room: 1, completed: 0, audio: true, viewport: { width: 1440, height: 900 } });
  await expect(city.page.locator('.nq-media-caption')).toContainText('Welcome to Customs');
  await expect(city.page.locator('.nq-media-caption')).toBeInViewport();
  expect(city.requests.some(r => r.endsWith('assets/spec002/audio/voices/C01/arrival-slip.mp3'))).toBe(true);
  expect(city.writes).toEqual([]);
});

test('the Customs keeper can speak the arrival line during Talk, skip it and replay it from Sound and reading', async ({ city, page }) => {
  await city.open({ room: 1, completed: 0, audio: true });
  const row = page.locator('.nq-media-cue[data-asset-id="spec002:ASSET-VOICE-C01-arrival-slip"]');
  await expect(row).toHaveAttribute('data-audio-status', 'playing');
  await button(page, 'Talk').click();
  await page.locator('.post-object').first().click();
  await expect(page.locator('.speaking-tube')).toHaveAttribute('data-line', 'C01/arrival-slip');
  await expect(page.locator('.speaking-tube')).toHaveAttribute('data-playback', 'playing');
  // A separator inside the aside is lost in Orca's whole-dialog reading.
  await expect(page.locator('.speaking-tube + .nq-reading-space')).toHaveJSProperty('textContent', ' ');
  await expect(row).toHaveAttribute('data-audio-status', 'stopped');
  await expect(page.locator('.city-pointer:visible')).toHaveCount(0);
  await button(page, 'Skip voice').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.speaking-tube')).toHaveCount(0);
  await expect(page.locator('.canopy-binding + .nq-reading-space')).toHaveCount(0);
  await openFrame(page, 'Sound and reading');
  await row.getByRole('button', { name: /^Replay / }).click();
  await expect(row).toHaveAttribute('data-audio-status', 'playing');
  await row.getByRole('button', { name: /^Skip / }).click();
  await expect(row).toHaveAttribute('data-audio-status', 'stopped');
  await closeFrame(page);
  await button(page, 'Walk to Frame Foundry').click();
  await expect(row).toHaveCount(0);
  await expect(page.locator('.nq-media-caption')).toBeInViewport();
  await button(page, 'Walk to Threshold Customs').click();
  await expect(row).toHaveCount(1);
  await expect(page.locator('.nq-media-caption')).toBeEmpty();
  expect(city.errors).toEqual([]);
  expect(city.writes).toEqual([]);
});

test('a failed welcome remains readable and can be retried at 320px', async ({ city, page }) => {
  await city.open({ room: 1, completed: 0, audio: true, fail: /arrival-slip\.mp3$/, viewport: { width: 320, height: 640 } });
  const row = page.locator('.nq-media-cue').filter({ hasText: 'Welcome to Customs' });
  await expect(row).toHaveAttribute('data-audio-status', 'unavailable');
  await expect(page.locator('.nq-city-audio-note')).toContainText('Sound unavailable');
  await openFrame(page, 'Sound and reading');
  await expect(row.locator('p')).toBeVisible();
  city.update({ fail: /^no-such-asset$/ });
  await row.getByRole('button', { name: /^Replay / }).press('Enter');
  await expect(row).toHaveAttribute('data-audio-status', 'playing');
  await expect(page.locator('.nq-city-audio-note')).toBeEmpty();
  expect(city.writes).toEqual([]);
});

test('each Level 2 room speaks its opening line on the first visit only', async ({ city }) => {
  const { page } = city;
  await city.open({ room: 1, completed: 0, audio: true, viewport: { width: 1440, height: 900 } });
  const caption = page.locator('.nq-media-caption');
  await expect(caption).toContainText('Welcome to Customs');
  await button(page, 'Walk to Frame Foundry').click();
  await expect(caption).toContainText('I drum the preamble');
  await button(page, 'Walk to Threshold Customs').click();
  await expect(page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeVisible();
  // Customs has already greeted this adventure, so it neither speaks nor captions its welcome again.
  await expect(caption).not.toContainText('Welcome to Customs');
  expect(city.requests.filter(r => r.endsWith('voices/C01/arrival-slip.mp3'))).toHaveLength(1);
  expect(city.writes).toEqual([]);
});
