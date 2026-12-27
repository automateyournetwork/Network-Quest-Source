// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test, type Locator, type Page } from '@playwright/test';
import { tabTo } from './support/adventure-controls';
import guest from '../fixtures/guest-investigation.json' with { type: 'json' };

test.use({
  viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce',
  launchOptions: { args: ['--mute-audio'], firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function enter(page: Page, control: Locator) {
  await tabTo(page, control);
  await page.keyboard.press('Enter');
}
async function start(page: Page) {
  await enter(page, button(page, 'New Adventure'));
  await expect(page.getByRole('heading', { name: 'The Arrival Lift', exact: true })).toBeFocused();
}

// Decorative art can have an empty alt. A broken image with a CSS box is insufficient.
// Keep following the keyboard path even if an image is missing.
async function expectArt(scope: Locator, description: string) {
  await expect.soft.poll(() => scope.locator('img:visible').evaluateAll(images =>
    images.some(img => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)
  ), { message: description }).toBe(true);
}

test('the illustrated Underworld has one usable guest start beside its library', async ({ page }) => {
  await page.goto('./');
  const title = page.getByRole('region', { name: 'Adventure menu', exact: true });
  await expect(title.getByRole('heading', { name: 'Network Quest', exact: true })).toBeVisible();
  await expect(title).toContainText(/Underworld/i, { useInnerText: true });
  const primary = button(page, 'New Adventure');
  await expect(primary).toHaveCount(1);
  await expect(primary).toBeEnabled();
  await expect(primary).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: 'Field guide & maps' })).toBeVisible();
  await expectArt(title, 'The illustrated world loads on the title');
  await start(page);
});

test('at 390px keyboard shortcuts select one visible verb and expose both distinct lamps', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await start(page);
  const controls = page.getByRole('group', { name: 'Adventure controls' });
  for (const name of ['Walk', 'Use', 'Talk', 'Look']) {
    const key = name.charAt(0);
    const verb = controls.getByRole('button', { name, exact: true });
    await expect(verb).toBeInViewport({ ratio: 1 });
    await expect(verb).toHaveAttribute('aria-keyshortcuts', key);
    await page.keyboard.press(key.toLowerCase());
    await expect(controls.getByRole('button', { pressed: true })).toHaveAccessibleName(name);
  }
  await enter(page, button(page, 'Scene'));
  for (const lamp of ['power', 'link']) await enter(page, button(page, `Look at ${lamp} indication`));
  await page.keyboard.press('Escape');
  await expect(button(page, 'Scene')).toBeFocused();
  await enter(page, button(page, 'Evidence'));
  const evidence = page.getByRole('dialog', { name: 'Evidence and captions', exact: true });
  for (const reading of [guest.ui.text.powerCondition, guest.ui.text.linkCondition]) {
    await expect(evidence).toContainText(reading, { useInnerText: true });
  }
});

test.describe('Illustrated command rail', () => {
  test.use({ hasTouch: true });
  test('all ten commands keep their labels, shortcuts and touch targets through reflow', async ({ page }) => {
    await page.goto('./');
    await start(page);
    const rail = page.locator('.nq-game-toolbar');
    const verbs = ['Walk', 'Look', 'Talk', 'Use'];
    const tools = ['Inventory', 'Notebook', 'Compendium'];
    const names = [...verbs, ...tools, 'Party', 'Scene', 'Evidence'];
    const commands = rail.getByRole('button');
    await expect(commands).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
      const command = commands.nth(index);
      await expect(command).toHaveAccessibleName(name);
      const art = command.locator('svg[aria-hidden=true][focusable=false]');
      await expect(art).toHaveAttribute('data-emblem', name.toLowerCase());
      await expect(art).toHaveCSS('pointer-events', 'none');
      if (index < verbs.length + tools.length) {
        await expect(command).toHaveAttribute('aria-keyshortcuts', name.charAt(0));
        await expect(command.locator('kbd:visible')).toHaveText(name.charAt(0));
      }
    }

    const inspect = async (width: number, height: number, illustrated = true) => {
      await page.setViewportSize({ width, height });
      if (illustrated) await expect(rail.locator('svg:visible')).toHaveCount(names.length);
      await expect(rail.locator('kbd:visible')).toHaveCount(7);
      const missed = await commands.evaluateAll(items => items.filter(item => {
        const r = item.getBoundingClientRect();
        return r.width < 44 || r.height < 44 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight
          || item.scrollWidth > item.clientWidth + 1
          || !item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }).map(item => item.textContent));
      expect(missed, `Clipped, small or obstructed at ${width}×${height}`).toEqual([]);
    };
    await inspect(1280, 720);
    await inspect(768, 1024);
    expect((await button(page, 'Scene').boundingBox())!.y).toBe((await button(page, 'Evidence').boundingBox())!.y);
    await inspect(390, 844);
    const walk = button(page, 'Walk');
    await tabTo(page, walk);
    for (const name of [...verbs.slice(1), 'Walk']) {
      await page.keyboard.press(name.charAt(0).toLowerCase());
      const selected = rail.getByRole('button', { pressed: true });
      await expect(selected).toHaveAccessibleName(name);
      await expect(selected.locator('span')).toHaveCSS('text-decoration-line', 'underline');
      await expect(walk).toBeFocused();
    }
    for (const name of tools) {
      const opener = button(page, name);
      await tabTo(page, opener);
      await page.keyboard.press(name.charAt(0).toLowerCase());
      await expect(page.getByRole('dialog', { name, exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
    }
    await enter(page, button(page, 'Sound and reading'));
    await page.getByRole('slider', { name: 'Text size' }).press('End');
    await expect(page.locator('.nq-game')).toHaveCSS('font-size', '32px');
    await page.keyboard.press('Escape');
    await inspect(390, 844, false);
    await button(page, 'Look').tap();
    await expect(rail.getByRole('button', { pressed: true })).toHaveAccessibleName('Look');
    await inspect(768, 1024);
    // CSS viewport of a 1440×900 display at 200% browser zoom.
    await inspect(720, 450);
    const stage = await page.locator('.nq-game-stage').boundingBox();
    expect(stage!.height).toBeGreaterThan((await rail.boundingBox())!.height);
    await button(page, 'Evidence').tap();
    await expect(page.getByRole('dialog', { name: 'Evidence and captions' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Evidence')).toBeFocused();
    await page.setViewportSize({ width: 320, height: 640 });
    await tabTo(page, walk);
    await expect(walk).toBeInViewport({ ratio: 1 });
    await tabTo(page, button(page, 'Evidence'));
    await expect(button(page, 'Evidence')).toBeInViewport({ ratio: 1 });
  });
});

test('keyboard Talk pairs Photon’s portrait and words and returns to the scene after replay', async ({ page }) => {
  await page.goto('./');
  await start(page);
  await page.keyboard.press('t');
  await enter(page, button(page, 'Scene'));
  const photon = button(page, 'Talk to Photon the Firefly');
  await enter(page, photon);
  const dialogue = page.getByRole('dialog', { name: 'Dialogue', exact: true });
  await expect(dialogue.getByRole('heading', { name: /Photon/ })).toBeVisible();
  await expect(dialogue.getByText(/Small lamp, large opinions/)).toBeVisible();
  await expectArt(dialogue, 'Photon’s portrait loads beside the spoken line');
  await enter(page, button(page, 'Skip dialogue'));
  await expect(dialogue).toBeHidden();
  await expect(photon).toBeFocused();
  await enter(page, button(page, 'Replay dialogue'));
  await expect(dialogue.getByText(/Small lamp, large opinions/)).toBeVisible();
  await enter(page, button(page, 'Next dialogue line'));
  await expect(dialogue.getByText(/power lamp is lit.*link lamp is not/i)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialogue).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Scene')).toBeFocused();
});

for (const chapter of ['access', 'dispatches']) {
  test(`the title and in-room Guides offer an isolated manual/#${chapter} bookmark`, async ({ page, baseURL }) => {
    await page.goto('./');
    const path = `manual/#${chapter}`;
    const link = page.getByRole('link', { name: /\S/ }).and(page.locator(`a[href$="${path}"]`));
    const destination = new URL(path, baseURL).href;
    await expect.soft(link).toHaveJSProperty('href', destination);
    await start(page);
    await enter(page, button(page, 'Guides'));
    const guides = page.getByRole('dialog', { name: 'Player guides', exact: true });
    const bookmark = guides.locator(link);
    await expect(bookmark).toHaveJSProperty('href', destination);
    await expect(bookmark).toHaveAttribute('target', '_blank');
    await expect(bookmark).toHaveAttribute('rel', /\bnoopener\b/);
    const [book] = await Promise.all([page.context().waitForEvent('page'), enter(page, bookmark)]);
    await expect(book).toHaveURL(destination);
    await expect(book.getByRole('article')).toContainText(
      chapter === 'access' ? /guest/i : /Choose Start Level 2/, { useInnerText: true });
    await book.close();
    // Check the return to the original tab before sending it a keystroke.
    await expect(guides).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.visibilityState === 'visible' && document.hasFocus())).toBe(true);
    await expect(bookmark).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Guides')).toBeFocused();
  });
}

test('the free access bookmark explains guest play and the one-slot account save', async ({ page }) => {
  await page.goto('manual/#access');
  const article = page.getByRole('article');
  await expect(article).toContainText(/guest/i, { useInnerText: true });
  await expect(article).toContainText(/\b(?:one|single)[\s-]+(?:account |manual |save )*(?:slot|save)\b/i, { useInnerText: true });
  await expect(article.getByRole('button', { name: /^(?:buy|purchase|checkout)\b/i })).toHaveCount(0);
});

test('the dispatches bookmark distinguishes the playable city and Wilderness from four future realms and steps through the Canopy by keyboard', async ({ page }) => {
  await page.goto('manual/#dispatches');
  const article = page.getByRole('article');
  await expect(article).toContainText('Choose Start Level 2');
  await expect(article).toContainText('choose Start Level 3');
  await expect(article).toContainText('preview Layers 4–7');
  await expect(article.locator('a[href="iron-city/#atlas/C09"]')).toBeVisible();
  await expect(article.getByRole('heading', { name: /preview/i })).toHaveCount(4);
  for (const realm of ['Iron City', 'Endless Wilderness', 'Great Crossing', 'Gateway Realm', 'Mirror Realm', 'Citadel']) {
    await expect(article.getByRole('heading', { name: new RegExp(realm, 'i') })).toBeVisible();
  }
  await expect(article).toContainText(/Canopy/i, { useInnerText: true });
  const status = article.getByRole('status');
  const readings = new Set<string>();
  for (const [name, observations] of [
    ['Intact', [/Alder/i, /C2/i, /discard/i]],
    ['Interrupted', [/A2/i, /C1/i, /carrier/i, /C2/i, /discard/i]],
    ['Settled', [/Birch/i, /cost\D*8\b/i, /reply|echo/i]],
  ] as const) {
    const step = article.getByRole('button', { name: new RegExp(name, 'i') });
    await enter(page, step);
    await expect(step).toHaveAttribute('aria-pressed', 'true');
    for (const observation of observations) await expect(status).toContainText(observation, { useInnerText: true });
    readings.add(await status.innerText());
  }
  expect(readings.size).toBe(3);
});
