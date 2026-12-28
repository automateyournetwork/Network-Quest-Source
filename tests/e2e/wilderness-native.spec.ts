// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { tabTo } from './support/adventure-controls';
import { openGame } from './support/wilderness/game';

// EW-T225. Mac Safari is a separate replay. Narrow contexts measure CSS
// reflow and browser touch input, without claiming physical device coverage.
const sizes = [[1280, 720], [1440, 900], [320, 640], [390, 844]] as const;
const rail = ['Walk', 'Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party', 'Scene', 'Evidence'];
const resume = 'Resume Level 3 · The Endless Wilderness';
const room = (page: Page, id: string) => expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', id);
const fixture = (name: string) => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));

test.use({ trace: 'off', screenshot: 'only-on-failure', video: 'off', reducedMotion: 'reduce', serviceWorkers: 'block' });
test.describe.configure({ mode: 'default', timeout: 110_000 });

async function expectArrival(page: Page, text: string) {
  await expect(page.locator('.nq-travel-note')).toHaveText(text);
  // Only the inner panels should scroll, including when a new announcement is present.
  const extra = await page.evaluate(() => {
    const root = document.documentElement;
    return [root.scrollWidth - innerWidth, root.scrollHeight - innerHeight];
  });
  expect(extra, text).toEqual([0, 0]);
}

function player(page: Page, touch: boolean) {
  const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const status = page.locator('.nq-shell-status:visible');
  const escape = () => page.keyboard.press('Escape');
  async function activate(control: Locator) {
    if (touch) return control.tap();
    await tabTo(page, control);
    await page.keyboard.press('Enter');
  }
  const press = (name: string | RegExp) => activate(button(name));
  const select = (name: string) => page.getByRole('combobox', { name, exact: true });
  async function verb(name: 'Walk' | 'Talk') {
    await press(name);
    await expect(button(name)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.nq-game-toolbar:visible [aria-pressed=true]')).toHaveCount(1);
  }

  // The game allows vertical scrolling inside the frame and exposes long
  // captions separately. A wider page or panel would strand controls.
  async function reflow(label: string) {
    const overflow = await page.evaluate(() => {
      const panels = document.querySelectorAll<HTMLElement>('dialog[open], [role=dialog], .nq-game-toolbar');
      return [document.documentElement, ...panels].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        .map(el => [el.getAttribute('aria-label') || el.className || el.tagName, el.clientWidth, el.scrollWidth]);
    });
    expect(overflow, label).toEqual([]);
  }

  async function picture(label: string) {
    await reflow(label);
    await page.screenshot({ path: test.info().outputPath(label + '.png') });
  }

  async function controls(id: string) {
    const toolbar = page.locator('.nq-game-toolbar:visible');
    await expect(toolbar).toHaveCount(1);
    const items = toolbar.getByRole('button');
    await expect(items).toHaveCount(rail.length);
    for (const [i, name] of rail.entries()) await expect(items.nth(i)).toHaveAccessibleName(name);
    await reflow(id);
    await press('Guides');
    const guide = page.getByRole('dialog', { name: 'Player guides' });
    const root = '/arcade/play/network-quest/manual/' + (id.startsWith('R') ? '' : id.startsWith('C') ? 'iron-city/' : 'wilderness/');
    await expect(guide.getByRole('link', { name: 'Open this room in the field guide' })).toHaveAttribute('href', root + '#atlas/' + id);
    await expect(guide.getByRole('link', { name: 'Walk, Look, Talk & Use' })).toHaveAttribute('href', root + '#controls');
    await reflow(id + ' guides');
    await escape();
    await expect(button('Guides')).toBeFocused();
  }

  async function reading(wilderness: boolean) {
    await press('Sound and reading');
    const slider = (name: string) => page.getByRole('slider', { name, exact: true });
    for (const name of ['Music volume', 'Effects volume', 'Voice volume', ...(wilderness ? ['Ambience volume'] : []), 'Text size']) {
      const range = slider(name);
      const text = name === 'Text size';
      if (touch) await range.fill(text ? '2' : '0');
      else {
        await tabTo(page, range);
        await page.keyboard.press(text ? 'End' : 'Home');
      }
      await expect(range).toHaveValue(text ? '2' : '0');
    }
    await expect(slider('Text size')).toHaveAttribute('aria-valuetext', '200%');
    await select('Reduced motion').selectOption('on');
    await expect(select('Reduced motion')).toHaveValue('on');
    await reflow('Sound and reading');
    await escape();
    await expect(button('Sound and reading')).toBeFocused();
  }

  async function atlas(to: string) {
    await press('Scene');
    await press('Walk or use the Atlas');
    await select('Discovered rooms').selectOption('spec007:' + to);
    await reflow('Atlas to ' + to);
    await press('Fast travel to ' + to);
    await room(page, to);
  }

  async function enter(name?: 'postern' | 'hearing') {
    page.setDefaultTimeout(12_000);
    const audit = await openGame(page, name ? { adventure: fixture(name), grant: true } : {});
    if (name) {
      const id = name === 'hearing' ? 'W24' : 'W01';
      await press(resume);
      await press(new RegExp('^Resume at ' + id));
      await room(page, id);
    }
    return () => {
      expect(audit.errors).toEqual([]);
      expect(audit.traffic).toEqual(['api/v1/session']);
    };
  }
  return { activate, atlas, button, controls, enter, escape, picture, press, reading, select, status, verb };
}

test.describe('390×699 with the browser controls visible', () => {
  test.use({ viewport: { width: 390, height: 699 }, hasTouch: true });

  test('Scene returns the caption to Read without a second resize on the way to the Atlas', async ({ page }) => {
    const p = player(page, true);
    const audit = await p.enter('postern');
    // Undelivered resize notifications arrive as window errors without a
    // thrown exception. The normal pageerror listener cannot see them.
    const warnings = await page.evaluateHandle(() => {
      const messages: string[] = [];
      window.addEventListener('error', event => {
        if (event.message.includes('ResizeObserver')) messages.push(event.message);
      });
      return messages;
    });
    await p.reading(true);
    await p.verb('Talk');
    await p.press('Talk to ARP Seal');
    await expect(p.status).toContainText('Gary checks the letter first.');
    for (let visit = 0; visit < 2; visit++) {
      await p.press('Scene');
      await expect(page.locator('.nq-guest-expand')).toBeHidden();
      await p.press('Walk or use the Atlas');
      await expect(p.button('Return to C12 · Wilderness Postern')).toBeVisible();
      await p.escape();
      await p.press('Read full caption');
      await expect(page.getByRole('dialog', { name: 'Full caption' })).toContainText('It’s in the union agreement.');
      await p.escape();
      await expect(p.button('Read full caption')).toBeFocused();
    }
    expect(await warnings.jsonValue()).toEqual([]);
    audit();
  });
});

// A reply in the strip may be too short to trigger live speech before
// focus returns. Read it without tabbing away or giving up the selected verb.
for (const id of ['R01', 'C01', 'W01']) test(id + ' Read shortcut keeps the target and verb', async ({ page }) => {
  const p = player(page, false);
  const audit = await p.enter(id === 'W01' ? 'postern' : undefined);
  if (id === 'R01') await p.press('New Adventure');
  if (id === 'C01') {
    await p.press('Start Level 2 · Iron City');
    await p.press('Begin at Threshold Customs');
    await expect(page.getByRole('heading', { name: 'Threshold Customs' })).toBeFocused();
  }
  // Guides belongs to the persistent shell. Wait for the room's tab stops
  // before measuring the keyboard route back to the shell.
  await expect(p.button('Walk')).toBeVisible();
  if (id === 'R01' || id === 'W01') {
    const initial = page.viewportSize();
    if (!initial) throw new Error('Expected a sized browser context.');
    await page.setViewportSize({ width: 375, height: 549 });
    if (id === 'W01') {
      // The picture and the first stop share the opening view on a short phone.
      const picture = page.locator('.nq-scenery-art');
      const stop = page.locator('.nq-scenery-row > button:visible').first();
      await expect(picture).toBeInViewport({ ratio: 0.99 });
      await expect(stop).toBeInViewport({ ratio: 0.99 });
      await expect.poll(() => stop.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    } else {
      const line = page.locator('.nq-game-stage > .nq-media-caption');
      await expect(line).toContainText('The lift stops');
      await expect.poll(() => line.evaluate(el => {
        const height = parseFloat(getComputedStyle(el).lineHeight);
        return Math.abs(el.clientHeight - height) < 1 && el.scrollHeight > el.clientHeight;
      })).toBe(true);
      expect(await line.evaluate(el => {
        el.scrollTop = el.scrollHeight;
        const moved = el.scrollTop > 0;
        el.scrollTop = 0;
        return moved;
      })).toBe(true);
    }
    await page.setViewportSize(initial);
  }
  const full = page.getByRole('dialog', { name: 'Full caption' });
  await p.press('Guides');
  await page.keyboard.press('q');
  await expect(full).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Player guides' })).toBeVisible();
  await p.escape();
  if (id === 'C01') {
    const selector = p.select('Scene');
    await tabTo(page, selector);
    await page.keyboard.press('q');
    await expect(selector).toBeFocused();
    await expect(full).toHaveCount(0);
  }
  await p.verb('Walk');
  if (id === 'W01') {
    await p.press('Walk to ARP Seal');
    await p.verb('Talk');
    await p.press('Talk to ARP Seal');
  } else {
    await p.press('Scene');
    if (id === 'R01') {
      await p.press('Low detail scene');
      await p.press('Clear lift landing');
      await p.escape();
    } else {
      await p.activate(page.getByRole('dialog', { name: 'Scene objects and exits' })
        .getByRole('button', { name: 'Walk to Bench instrument' }));
    }
  }
  const line = id === 'R01' ? 'You cross the lift landing' :
    id === 'C01' ? 'You reach the bench instrument.' : 'It’s in the union agreement.';
  await expect(p.status).toContainText(line);
  const verb = id === 'W01' ? 'Talk' : 'Walk';
  const origin = p.button(id === 'W01' ? 'Talk to ARP Seal' : verb);
  await tabTo(page, origin);
  await expect(p.button('Read full caption')).toHaveAttribute('aria-keyshortcuts', 'Q');
  for (const modifier of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true },
    { repeat: true }, { isComposing: true }]) {
    await origin.dispatchEvent('keydown', { key: 'q', ...modifier });
    await expect(full).toHaveCount(0);
  }
  await origin.dispatchEvent('compositionstart');
  await page.keyboard.press('q');
  await expect(full).toHaveCount(0);
  await origin.dispatchEvent('compositionend');
  await page.keyboard.press('q');
  await expect(full).toContainText(line);
  await expect(full.getByRole('heading', { name: 'Full caption' })).toBeFocused();
  await page.keyboard.press('q');
  await expect(full).toHaveCount(1);
  await p.escape();
  await expect(origin).toBeFocused();
  await expect(p.button(verb)).toHaveAttribute('aria-pressed', 'true');
  audit();
});

for (const [width, height] of sizes) test.describe(width + '×' + height, () => {
  const touch = width < 400;
  test.use({ viewport: { width, height }, hasTouch: touch });
  test.beforeEach(async ({ browser, browserName }, info) => {
    info.annotations.push({ type: 'engine', description: browserName + ' ' + browser.version() });
  });

  test('R01 landing and Photon from the Scene list', async ({ page }) => {
    const p = player(page, touch);
    const audit = await p.enter();
    await p.press('New Adventure');
    await expectArrival(page, 'Level 1 · The Underworld · R01');
    await p.reading(false);
    await expect(page.locator('.nq-travel-note')).toBeEmpty();
    await p.controls('R01');
    await p.verb('Walk');
    await p.press('Scene');
    await p.press('Low detail scene');
    await p.press('Clear lift landing');
    await expect(p.status).toContainText('You cross the lift landing');
    await p.escape();
    await p.verb('Talk');
    await p.press('Scene');
    await p.press('Talk to Photon the Firefly');
    const dialogue = page.getByRole('dialog', { name: 'Dialogue' });
    await expect(dialogue.getByRole('heading', { name: 'Photon the Firefly' })).toBeVisible();
    await expect(dialogue).toContainText('Small lamp, large opinions');
    await p.picture('R01-Photon');
    audit();
  });

  test('C01 bench and Customs Heron from the Scene list', async ({ page }) => {
    const p = player(page, touch);
    const audit = await p.enter();
    await p.press('Start Level 2 · Iron City');
    await p.press('Begin at Threshold Customs');
    await expect(page.getByRole('heading', { name: 'Threshold Customs' })).toBeVisible();
    await expectArrival(page, 'Level 2 · Iron City · C01');
    await p.reading(false);
    await p.controls('C01');
    await p.select('Scene').selectOption('low');
    await expect(page.locator('.post-room')).toHaveAttribute('data-mode', 'low');
    const list = page.getByRole('dialog', { name: 'Scene objects and exits' });
    await p.verb('Walk');
    await p.press('Scene');
    await p.activate(list.getByRole('button', { name: 'Walk to Bench instrument' }));
    await expect(p.status).toContainText('You reach the bench instrument.');
    await p.verb('Talk');
    await p.press('Scene');
    await p.activate(list.getByRole('button', { name: 'Talk to Customs Heron' }));
    const compendium = page.getByRole('dialog', { name: 'Compendium' });
    await expect(compendium.getByRole('heading', { name: 'Customs Heron' })).toBeVisible();
    await expect(compendium.locator('blockquote')).toContainText('One foot on the platform');
    await p.picture('C01-Heron');
    audit();
  });

  test('W01 to C12, local receipt, return by Game', async ({ page }) => {
    const p = player(page, touch);
    const audit = await p.enter('postern');
    await p.reading(true);
    await p.controls('W01');
    await p.press('Game');
    await expect(p.button('Expedition register')).toHaveAccessibleDescription(/stays in this tab/);
    await expect(page.locator('[data-nq-save="note"]:visible')).toHaveCount(1);
    await expect(page.locator('.nq-expedition-menu')).not.toContainText('Save or restore in the Expedition register');
    await p.escape();
    await p.verb('Walk');
    await p.press('Walk to ARP Seal');
    await expect(p.status).toContainText('You step onto the river stones.');
    await p.verb('Talk');
    await p.press('Talk to ARP Seal');
    await expect(p.status).toContainText('Gary checks the letter first.');
    await p.picture('W01-ARP');
    if (touch) {
      await p.press('Read full caption');
      await expect(page.getByRole('dialog', { name: 'Full caption' })).toContainText('It’s in the union agreement.');
      await p.picture('W01-full-caption');
      await p.escape();
      await expect(p.button('Read full caption')).toBeFocused();
    }
    await p.press('Scene');
    await p.press('Walk or use the Atlas');
    await p.press('Return to C12 · Wilderness Postern');
    await expect(page.locator('.nq-city-visit h1')).toContainText('Wilderness Postern');
    await expectArrival(page, 'Level 2 · Iron City · C12');
    await p.controls('C12');
    await p.press('Walk');
    await p.press('Walk · Handover desk');
    // Orca reads this live region as one string, including the boundary
    // between the station name and the result of the walk.
    await expect(page.locator('.canopy-output')).toContainText('Walk · Handover desk You reach the handover desk.');
    await p.press('Read full caption');
    await expect(page.getByRole('dialog', { name: 'Full caption' })).toContainText('You reach the handover desk.');
    await p.escape();
    await p.press('Evidence');
    const receipt = page.locator('.city-receipt').first();
    for (const text of ['Gateway received locally', '192.0.2.1', '198.51.100.7', 'onward route unknown']) {
      await expect(receipt).toContainText(text);
    }
    await p.activate(receipt.locator('summary'));
    await expect(receipt.locator('.city-frame-bytes')).toContainText('4e 51');
    await p.picture('C12-receipt');
    await p.escape();
    await expect(p.button('Evidence')).toBeFocused();
    await p.press('Game');
    await p.press(resume);
    await p.press(/^Resume at W01/);
    await room(page, 'W01');
    await expectArrival(page, 'Level 3 · The Endless Wilderness · W01');
    await p.controls('W01');
    await p.press('Sound and reading');
    for (const name of ['Music volume', 'Effects volume', 'Voice volume', 'Ambience volume']) {
      await expect(page.getByRole('slider', { name, exact: true })).toHaveValue('0');
    }
    await p.escape();
    audit();
  });

  const fallback = width === 1440 || width === 390;
  test('W24 Atlas, W21 and W05 with ' + (fallback ? 'WebGL unavailable' : 'layered art') + ' and Text scene', async ({ page }) => {
    if (fallback) await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
        return kind.includes('webgl') ? null : Reflect.apply(get, this, [kind, ...args]);
      } as typeof get;
    });
    const p = player(page, touch);
    const audit = await p.enter('hearing');
    await p.reading(true);
    await p.controls('W24');
    const table = page.getByRole('table', { name: 'Station guide' });
    async function toggleText(on: boolean) {
      await p.press('Sound and reading');
      await expect(page.getByRole('slider', { name: 'Text size' })).toHaveAttribute('aria-valuetext', '200%');
      await expect(p.select('Reduced motion')).toHaveValue('on');
      await p.press('Text scene');
      await expect(p.button('Text scene')).toHaveAttribute('aria-pressed', String(on));
      await p.escape();
      if (on) await expect(table).toBeVisible();
      else await expect(table).toBeHidden();
    }
    async function checkArt(id: 'W05' | 'W21') {
      const hall = id === 'W05';
      const model = page.locator(hall ? '.nq-hall-render' : '.w21-room');
      await expect(model).toHaveAttribute(hall ? 'data-mode' : 'data-art', fallback ? 'fallback' : 'ready', { timeout: 18_000 });
      if (fallback) {
        await expect(page.getByText(/3D unavailable\./).first()).toBeVisible();
        await expect(p.button(hall ? 'Retry the 3D Hall' : 'Retry 3D')).toBeEnabled();
      } else {
        await expect(model.locator('canvas').first()).toBeVisible();
        const layers = page.locator('.nq-guest-stage img.nq-painted-layer');
        await expect(layers).toHaveCount(hall ? 5 : 4);
        await layers.evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
      }
      await p.picture(id + '-picture');
    }
    async function dock() {
      await p.verb('Walk');
      await p.press('Walk to Friendship dock');
      await expect(p.status).toContainText('Friendship dock · Compare Neighbours.');
      await p.verb('Talk');
      await p.press('Talk to Friendship dock');
      const story = page.getByRole('dialog', { name: 'The Retirement of the ARP Seal' });
      await expect(story).toContainText('Two replies in the book');
      const text = await story.locator('p').first().innerText();
      await p.escape();
      return text;
    }
    await p.atlas('W21');
    await p.controls('W21');
    await checkArt('W21');
    const caption = await dock();
    await toggleText(true);
    await p.picture('W21-text');
    expect(await dock()).toBe(caption);
    await p.atlas('W05');
    await p.controls('W05');
    await expect(table).toBeVisible();
    await p.picture('W05-text');
    async function ribbit() {
      await p.verb('Talk');
      await p.press('Talk to Professor Ribbit · RIB');
      const story = page.getByRole('dialog', { name: 'The case of the missing lunch' });
      await expect(story).toContainText('Three maps claim the very same streets');
      return story.locator('p').first().innerText();
    }
    const speech = await ribbit();
    await p.picture('W05-Ribbit');
    await p.escape();
    await toggleText(false);
    await checkArt('W05');
    expect(await ribbit()).toBe(speech);
    audit();
  });
});

// Hold the actual split module at the network boundary. A direct start must
// never expose the dormant half of the save, even for a single focus event.
test('C01 waits at the recap, focuses only Customs and retires an earlier visit on restart', async ({ page }) => {
  const p = player(page, false);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let requested = false;
  const audit = await openGame(page, { before: async name => {
    if (/iron-city-exchange-.*\.js$/.test(name)) { requested = true; await held; }
    return false;
  } });
  await page.evaluate(() => {
    document.addEventListener('focusin', event => {
      if (event.target instanceof HTMLHeadingElement && event.target.tagName === 'H1') {
        document.body.dataset['arrivals'] = (document.body.dataset['arrivals'] ?? '') + event.target.textContent + '|';
      }
    }, true);
  });
  await p.press('Start Level 2 · Iron City');
  const begin = p.button('Begin at Threshold Customs');
  try {
    await begin.press('Enter');
    await expect.poll(() => requested).toBe(true);
    await expect(begin).toBeFocused();
    await expect(begin).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('status').filter({ hasText: 'Opening Threshold Customs' })).toBeVisible();
    await expect(p.button('Walk')).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveAttribute('data-arrivals');
    await expect(page.locator('.nq-travel-note')).toBeEmpty();
    await begin.press('Enter');
  } finally { release(); }
  const room = page.getByRole('heading', { name: 'Threshold Customs', exact: true });
  await expect(room).toBeFocused();
  await expect(page.locator('body')).toHaveAttribute('data-arrivals', 'Threshold Customs|');
  await p.verb('Walk');
  await p.press('Scene');
  await p.activate(page.getByRole('dialog', { name: 'Scene objects and exits' }).getByRole('button', { name: 'Walk to Bench instrument' }));
  await expect(p.status).toContainText('You reach the bench instrument.');
  const earlier = await room.elementHandle();
  await p.press('Game');
  await p.press('Start Level 2 · New adventure');
  await p.press('Cancel');
  await p.escape();
  await expect(p.status).toContainText('You reach the bench instrument.');
  expect(await earlier.evaluate(el => el.isConnected)).toBe(true);
  await p.press('Game');
  await p.press('Start Level 2 · New adventure');
  await begin.press('Enter');
  await expect(room).toBeFocused();
  expect(await earlier.evaluate(el => el.isConnected)).toBe(false);
  await expect(p.status).not.toContainText('You reach the bench instrument.');
  expect(audit.errors).toEqual([]);
  expect(audit.traffic.filter(name => name !== 'api/v1/session')).toEqual([]);
});

test('C01 failed download leaves the existing adventure and Cancel available', async ({ page }) => {
  const p = player(page, false);
  const audit = await openGame(page, { before: async (name, route) => {
    if (!/iron-city-exchange-.*\.js$/.test(name)) return false;
    await route.abort(); return true;
  } });
  await p.press('New Adventure');
  const lift = page.getByRole('heading', { name: 'The Arrival Lift', exact: true });
  await expect(lift).toBeFocused();
  const earlier = await lift.elementHandle();
  await p.press('Game');
  await p.press('Start Level 2 · New adventure');
  await p.press('Begin at Threshold Customs');
  await expect(page.getByRole('status').filter({ hasText: 'Iron City could not load' })).toBeVisible();
  await expect(p.button('Begin at Threshold Customs')).toHaveAttribute('aria-disabled', 'false');
  await p.escape();
  await p.escape();
  await expect(lift).toBeVisible();
  expect(await earlier.evaluate(el => el.isConnected)).toBe(true);
  await p.verb('Talk');
  expect(audit.errors).toEqual([]);
  expect(audit.traffic.filter(name => name !== 'api/v1/session')).toEqual([]);
});

for (const path of ['Game','Atlas'] as const) {
  test(path + ' keeps the destination focused and can cancel a late trip to C12', async ({ page }) => {
    const p = player(page, false);
    const chunk = /iron-city-exchange-.*\.js$/;
    let release!: () => void, pending = false;
    const ready = new Promise<void>(resolve => { release = resolve; });
    const audit = await openGame(page, { adventure: fixture('postern'), grant: true, before: async name => {
      if (chunk.test(name)) { pending = true; await ready; }
      return false;
    } });
    await p.press(resume);
    await p.press(/^Resume at W01/);
    await room(page, 'W01');
    const route = path === 'Game' ? 'Resume earlier adventure' : 'Return to C12 · Wilderness Postern';
    const choose = async () => {
      await p.press('Game');
      if (path === 'Atlas') await p.press('Walk or use the Atlas');
      await p.press(route);
    };
    const late = page.waitForResponse(chunk);
    try {
      await choose();
      await expect.poll(() => pending).toBe(true);
      await expect(p.button(route)).toBeFocused();
      await expect(p.button(route)).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByRole('status').filter({ hasText: 'Loading C12' })).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(p.button(route)).toBeFocused();
      if (path === 'Game') {
        await p.press('Cancel travel');
        await expect(p.button(route)).toBeFocused();
        await expect(p.button(route)).toBeEnabled();
      }
      await p.escape();
      await expect(p.button('Game')).toBeFocused();
    } finally { release(); }
    expect(await (await late).finished()).toBeNull();
    await room(page, 'W01');
    await choose();
    await expect(page.getByRole('heading', { name: 'Wilderness Postern', exact: true })).toBeFocused();
    expect(audit.errors).toEqual([]);
    expect(audit.traffic.filter(name => name !== 'api/v1/session')).toEqual([]);
  });
}

test('a failed return offers Retry beside the same choice and preserves the guest adventure', async ({ page }) => {
  const p = player(page, false);
  await page.setViewportSize({ width: 320, height: 640 });
  let offline = true, misses = 0;
  const audit = await openGame(page, { adventure: fixture('postern'), grant: true, before: async (name, route) => {
    if (!offline || !/iron-city-exchange-.*\.js$/.test(name)) return false;
    misses++;
    await route.abort();
    return true;
  } });
  await p.press(resume);
  await p.press(/^Resume at W01/);
  await room(page, 'W01');
  await p.press('Game');
  await p.press('Resume earlier adventure');
  const menu = page.getByRole('dialog', { name: 'Game menu' });
  await expect(menu.getByRole('button', { name: 'Retry' })).toBeVisible();
  await expect(p.button('Resume earlier adventure')).toBeFocused();
  await expect(menu.getByRole('status').filter({ hasText: /did not load/ })).toBeVisible();
  expect(await menu.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await room(page, 'W01');
  expect(misses).toBeGreaterThan(0);
  offline = false;
  await p.press('Retry');
  await expect(page.getByRole('heading', { name: 'Wilderness Postern', exact: true })).toBeFocused();
  await p.press('Game');
  await p.press(resume);
  await p.press(/^Resume at W01/);
  await room(page, 'W01');
  expect(audit.errors).toEqual([]);
  expect(audit.traffic.filter(name => name !== 'api/v1/session')).toEqual([]);
});
