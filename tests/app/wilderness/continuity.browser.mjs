// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Muted, isolated game session. Run with the pinned Node and NQ_PHP_BIN.
import { expect } from '@playwright/test';
import { startOwnerSave } from '../../e2e/support/wilderness/owner-save/harness.ts';

const fixture = await startOwnerSave(process.argv[2] ?? 'chromium');
try {
  const page = await fixture.client();
  page.setDefaultTimeout(7000);
  const button = name => page.getByRole('button', { name, exact: true });
  const dialog = name => page.getByRole('dialog', { name, exact: true });
  await button(/^Start Level 3/).click();
  await button(/Begin at the Outer Postern/).click();
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
    if (width === 320) {
      await button('Sound and reading').click();
      await page.getByRole('slider', { name: 'Text size', exact: true }).fill('2');
      await page.keyboard.press('Escape');
    }
    for (const verb of ['Walk', 'Look', 'Talk', 'Use']) {
      const key = button(new RegExp('^' + verb + '(?:$| ' + verb[0] + '$)'));
      await key.press(verb[0].toLowerCase());
      await expect(key).toHaveAttribute('aria-pressed', 'true');
      if (verb === 'Walk') {
        const scene = button('Scene');
        await scene.press('Enter');
        await button('Walk or use the Atlas').press('Enter');
        const roads = dialog('Walk or use the Atlas');
        await expect(roads).toContainText('Leaving a room clears unfinished work');
        await expect(roads.getByRole('button', { name: /^Walk to W02/ })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(scene).toBeFocused();
      }
    }
    for (const name of ['Inventory', 'Notebook', 'Compendium', 'Party']) {
      const opener = button(new RegExp('^' + name + '\\b'));
      await opener.press('Enter');
      const pane = dialog(name);
      await expect(pane).toBeVisible();
      expect(await pane.evaluate(el => el.scrollWidth - el.clientWidth), name + ' at ' + width).toBeLessThanOrEqual(1);
      if (name === 'Notebook') {
        const note = page.getByLabel('My field notes');
        await note.fill('Follow the envelope ' + width);
        await pane.getByRole('button', { name: 'Guides' }).click();
        const guide = dialog('Player guides');
        await expect(guide).toContainText('[EW01] W01');
        await expect(guide.getByRole('link', { name: 'Wilderness FAQ (spoilers)' })).toHaveAttribute('href', /guides\/wilderness\/faq.txt$/);
        await page.keyboard.press('Escape');
        await expect(note).toHaveValue('Follow the envelope ' + width);
      }
      await button('Close ' + name).click();
      await expect(opener).toBeFocused();
    }
    for (const name of ['Settings', 'Controls', 'Credits']) {
      await button('Game').click();
      await button(name).click();
      const pane = dialog(name);
      await expect(pane).toBeVisible();
      if (name === 'Credits') await expect(pane).toContainText('The Endless Wilderness');
      if (name === 'Settings') await expect(pane.getByRole('slider', { name: 'Text size' })).toBeVisible();
      if (name === 'Settings') await expect(pane.locator('.nq-expedition-settings > :first-child')).toHaveClass(/nq-presentation-settings/);
      if (name === 'Controls') await expect(pane.locator('dt')).toHaveText(['Walk W', 'Look L', 'Talk T', 'Use U']);
      await page.keyboard.press('Escape');
      if (name === 'Settings') {
        await expect(button('Settings')).toBeFocused();
        await page.keyboard.press('Escape');
      }
      await expect(button('Game')).toBeFocused();
    }
    console.log('Passed Wilderness controls at ' + width);
  }
} finally { await fixture.close(); }
