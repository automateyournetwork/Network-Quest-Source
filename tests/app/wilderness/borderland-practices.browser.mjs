// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable local build, existing room entries and native in-memory arrivals.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import book from '../../../content/spec007/practices.json' with { type: 'json' };

const steps = ['Lift DISCOVER', 'Lift OFFER', 'Lift REQUEST', 'Lift ACK'];
const paths = {
  W01: [['Keep all 46 bytes'], 'wrap the packing', ['Peel off the zero padding'], '16 zero bytes'],
  W02: [['Set the first peg at .253'], '10.20.0.252/31', ['Set the first peg at .254', 'Mark the old plot free'], '10.20.0.240/29, 10.20.0.248/30, 10.20.0.252/31'],
  W03: [['Turn preemption off', 'Henry'], 'Harriet is Active', ['Turn preemption on', 'Henry'], 'Henry is Active'],
  W04: [[...steps, '10.40.0.30'], 'predates the exchange', [...steps, '10.40.0.31'], 'expires at 3780 s'],
};
const root = await mkdtemp(join(tmpdir(), 'nq-practice-'));
const config = {
  configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'borderlands', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      switch (location.hash) {
        case '#W01': import('/tests/app/wilderness/postern-browser-entry.ts'); break;
        case '#W02': import('/tests/app/wilderness/valley-browser-entry.ts'); break;
        case '#W03': import('/tests/app/wilderness/gatehouse-browser-entry.mjs'); break;
        case '#W04': import('/tests/app/wilderness/bridge-browser-entry.mjs'); break;
      }`;
    if (id.includes('/tests/app/wilderness/') && /-browser-entry\.(ts|mjs)$/.test(id)) {
      return code + '\nwindow.practiceImage = () => JSON.stringify(host.current());';
    }
  } }],
};

async function play(browser, url, room, width, height, scale) {
  const engine = browser.browserType().name();
  const tag = [engine, room, width, scale].join('-');
  const keyboard = width === 1280, touch = width < 500;
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/') && route.request().method() === 'GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const item = book.rooms[room];
  const [mistake, why, repeat, result] = paths[room];
  const station = page.locator('.nq-guest-stage').getByRole('button', { name: item.entry, exact: true });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const press = async name => {
    const target = typeof name === 'object' && !(name instanceof RegExp) ? name : button(name);
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate(b => document.activeElement === b)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('Tab missed ' + target);
  };
  const reader = page.locator('.nq-guest-reader[open]');
  const sheet = reader.locator('.nq-practice');
  const image = () => page.evaluate(() => window.practiceImage());
  const shot = async suffix => {
    if (process.argv[2]) await page.screenshot({ animations: 'disabled', path: join(process.argv[2], tag + '-' + suffix + '.png') });
  };
  const inspect = async () => {
    await expect(sheet).toHaveAttribute('data-practice', item.id);
    await expect(sheet).toHaveAttribute('data-prop', item.propId);
    await expect(sheet).toContainText(item.prop);
    await expect(button('Back to room')).toBeVisible();
    await expect(button('Retry practice')).toBeVisible();
    assert.deepEqual(await reader.evaluate(el => [...el.querySelectorAll('.nq-practice button, .nq-practice li, .nq-practice p'), el]
      .filter(b => b.scrollWidth > b.clientWidth + 1 || b.tagName === 'BUTTON' && b.offsetHeight < 44)
      .map(b => b.textContent)), [], tag);
  };
  const launch = async (viaScene = false) => {
    if (viaScene) {
      await press(/^Scene/);
      await press(page.locator('.nq-shell-objects').getByRole('button', { name: item.entry, exact: true }));
    } else await press(station);
    await press('Practice · ' + item.title);
    await inspect();
    await expect(sheet).toContainText(item.prompt);
  };
  const leave = async () => {
    if (touch) await press('Back to room');
    else await page.keyboard.press('Escape');
    await expect(reader).toHaveCount(0);
    await expect(station).toBeFocused();
  };
  try {
    await page.goto(url.href + '?direct#' + room);
    const scene = page.locator('.nq-guest-stage');
    await expect(scene).toHaveAttribute('data-room', room);
    if (scale === 200 || keyboard) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      await press('Text scene');
      await page.keyboard.press('Escape');
      await expect(scene.getByRole('table', { name: 'Station guide' })).toBeVisible();
    }
    // Rehearse among unfinished core actions too, including a changed configuration.
    if (width === 1440 && room === 'W01') await press('Look at NQ letter');
    if (room !== 'W02') await press(/^Use(?:$| U$)/);
    if (width === 1440 && room === 'W02') {
      await press(/^Use(?:$| U$)/);
      await press('Use folding fence');
      await press('Raise fences');
      await expect(reader).toContainText('crosses the Badgers fence');
      await page.keyboard.press('Escape');
      await press(/^Look(?:$| L$)/);
    }
    if (width === 1440 && room === 'W03') {
      await press('Use X2 loan cart');
      await reader.locator('input[name=takeover][value=Harriet]').check();
      await page.keyboard.press('Escape');
    }
    if (width === 1440 && room === 'W04') {
      await press('Use X1 loan station');
      await press('Restore the fiber');
      await page.keyboard.press('Escape');
    }
    const initial = await image();
    // The picture's own notice changes once, when loading ends. Read the room after that.
    await expect(scene.locator('[data-scenery=loading]')).toHaveCount(0);
    const before = await scene.innerText();
    await launch(keyboard);
    if (width === 1440) await press(mistake[0]);
    await leave();
    await launch();
    for (const step of mistake) { await press(step); await inspect(); }
    await expect(sheet).toContainText(why);
    await shot('feedback');
    await press('Retry practice');
    await expect(sheet).toContainText(item.prompt);
    for (const step of repeat) { await press(step); await inspect(); }
    await expect(sheet).toContainText(result);
    if (keyboard) {
      const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
    }
    await shot('result');
    await leave();
    assert.equal(await scene.innerText(), before);
    assert.ok(await image() === initial, 'Campaign changed');
    if (width === 1440 && room === 'W03') {
      await press('Use X2 loan cart');
      await expect(reader.locator('input[name=takeover][value=Harriet]')).toBeChecked();
    }
    assert.deepEqual(errors, []);
    console.log(tag, 'passed');
  } catch (e) {
    await shot('failure');
    console.error(tag, await page.locator('body').innerText().then(s => s.slice(-520)));
    throw e;
  } finally { await context.close(); }
}

try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium, firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
        : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
      try {
        console.log(engine.name(), browser.version());
        for (const sample of [[1280,720,100], [1440,900,100], [390,844,100], [320,640,200]]) {
          for (const room of Object.keys(paths)) await play(browser, url, room, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
