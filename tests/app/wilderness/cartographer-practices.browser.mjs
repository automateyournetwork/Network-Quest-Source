// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Four native campaign adapters with isolated arrivals. No response injection.
import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import book from '../../../content/spec007/practices.json' with { type: 'json' };

const turn = ['Turn without a guard', 'Try omission', 'Try poison reverse'];
const fold = 'Compare automatic folding';
const paths = {
  W05: [['198.51.100.0/24'], 'Arm held', ['198.51.100.0/25','198.51.100.0/24','0.0.0.0/0'], 'No reply'],
  W06: [['Down at 301 ms'], 'Check the starting tick', ['Down at 300 ms','Still up'], '554 ms'],
  W07: [[...turn, 'B → C at 16'], 'That warns C', [...turn, 'C → B at 16'], 'B withdraws'],
  W08: [[fold, '172.16.0.0/16'], 'The whole valley again', [fold, '172.16.2.0/23'], 'Just the cousins'],
};
const core = {
  W05: ['Use Longshot’s desk', 'input[name=winner][value=s24]'],
  W06: ['Use drawbridge', 'input[name=pin][value=host]'],
  W07: ['Use Ripley', 'Disconnect village N', 'Launch B’s skiff'],
  W08: ['Use Prince Ripley II', 'Unfold the ballroom', 'Try RIPv2 with automatic summary'],
};
const root = await mkdtemp(join(tmpdir(), 'nq-cartographer-'));
const config = {
  configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'cartographer', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      switch (location.hash) {
        case '#W05': import('/tests/app/wilderness/hall-browser-entry.ts'); break;
        case '#W06': import('/tests/app/wilderness/road-browser-entry.mjs'); break;
        case '#W07': import('/tests/app/wilderness/creek-browser-entry.mjs'); break;
        case '#W08': import('/tests/app/wilderness/masquerade-browser-entry.mjs'); break;
      }`;
    const match = id.match(/\/tests\/app\/wilderness\/(hall|road|creek|masquerade)-browser-entry\.(ts|mjs)$/);
    if (match) return code + '\nwindow.practiceImage = () => JSON.stringify(' +
      (match[1] === 'hall' ? 'game' : 'host') + '.current());';
  } }],
};

async function play(browser, url, room, width, height, scale) {
  const keyboard = width === 1280, touch = width < 500;
  const tag = [browser.browserType().name(),room,width,scale].join('-');
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block',
    hasTouch: touch, reducedMotion: 'reduce' });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(6500);
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', route => {
    if (route.request().method() === 'GET' && new URL(route.request().url()).origin === url.origin) return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const shot = async suffix => {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], tag + '-' + suffix + '.png'), animations: 'disabled' });
  };
  const item = book.rooms[room], [mistake, why, repeat, result] = paths[room];
  const scene = page.locator('.nq-guest-stage'), dialog = page.locator('.nq-guest-reader[open]');
  const sheet = dialog.locator('.nq-practice');
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: typeof name === 'string' });
  const station = button(item.entry, scene);
  const press = async name => {
    const target = typeof name === 'string' || name instanceof RegExp ? button(name) : name;
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate(b => document.activeElement === b)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('Tab missed ' + name);
  };
  const inspect = async () => {
    await expect(sheet).toHaveAttribute('data-practice', item.id);
    await expect(sheet).toHaveAttribute('data-prop', item.propId);
    await expect(sheet).toContainText(item.prop);
    await expect(button('Back to room')).toBeVisible();
    await expect(button('Retry practice')).toBeVisible();
    assert.deepEqual(await dialog.evaluate(el => [...el.querySelectorAll('.nq-practice :is(button,li,p,h3)'), el]
      .filter(b => b.scrollWidth > b.clientWidth + 1 || b.tagName === 'BUTTON' && b.offsetHeight < 44)
      .map(b => b.textContent)), [], tag);
  };
  const launch = async viaScene => {
    if (viaScene) {
      await press(/^Scene/);
      await press(button(item.entry, page.locator('.nq-shell-objects')));
    } else await press(station);
    const open = button('Practice · ' + item.title);
    assert.ok(await open.evaluate(b => b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1));
    await press(open);
    await inspect();
    await expect(sheet).toContainText(item.prompt);
  };
  const leave = async () => {
    if (touch) await press('Back to room');
    else await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(station).toBeFocused();
  };
  const snapshot = () => page.evaluate(() => [window.practiceImage(), window.report()]);
  try {
    const origin = width === 1440 && ({ W05: 'courier', W06: 'span' })[room];
    await page.goto(url.href + '?' + (origin || 'direct') + '#' + room);
    await expect(scene).toHaveAttribute('data-room', room);
    if (scale === 200 || keyboard) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      await press('Text scene');
      await page.keyboard.press('Escape');
      await expect(scene.getByRole('table', { name: 'Station guide' })).toBeVisible();
    }
    await press(/^Use(?:$| U$)/);
    const [open, start, resume] = core[room];
    if (width === 1440) {
      await press(open);
      if (resume) await press(start);
      else await dialog.locator(start).check();
      await page.keyboard.press('Escape');
    }
    await shot('room');
    const initial = await snapshot(), before = await scene.innerText();
    await launch(keyboard);
    await shot('prompt');
    if (width === 1440) await press(repeat[0]);
    await leave();
    await launch(false);
    for (const step of mistake) { await press(step); await inspect(); }
    await expect(sheet).toContainText(why);
    await shot('feedback');
    await press('Retry practice');
    await expect(sheet).toContainText(item.prompt);
    if (room === 'W06') {
      for (const choice of ['Down at 395 ms', 'Down at 390 ms']) {
        await press('Catch a later heartbeat');
        await inspect();
        await press(choice);
        await inspect();
        await expect(sheet).toContainText('389 ms · up, 390 ms · down');
        await expect(sheet).toContainText(choice.includes('395') ? 'Check the reset' : 'A fresh deadline');
        await press('Retry practice');
      }
    }
    for (const step of repeat) { await press(step); await inspect(); }
    await expect(sheet).toContainText(result);
    if (keyboard) {
      const audit = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(audit.violations.map(v => [v.id,v.nodes[0].target]), []);
    }
    await shot('result');
    await leave();
    assert.equal(await scene.innerText(), before);
    assert.deepEqual(await snapshot(), initial);
    if (width === 1440) {
      await press(open);
      if (resume) await expect(button(resume)).toBeVisible();
      else await expect(dialog.locator(start)).toBeChecked();
    }
    assert.deepEqual(errors, []);
    console.log(tag, 'passed');
  } catch (error) {
    await shot('failure');
    console.error(tag, errors, (await page.locator('body').innerText()).slice(-450));
    throw error;
  } finally { await context.close(); }
}

try {
  await build(config);
  for (const file of ['models/CH01.glb', 'models/CH03.glb', 'spec007/rooms/W05/room.glb',
    ...['distance', 'middle', 'near'].map(id => 'spec007/images/layers/W05-' + id + '.webp'),
    ...['longshot', 'the-last-courier'].map(id => 'spec007/images/portraits/' + id + '.webp')]) {
    await cp('public/assets/' + file, join(root, 'game/assets', file));
  }
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium, firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
        : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
      try {
        console.log(engine.name(), browser.version());
        for (const size of [[1280,720,100],[1440,900,100],[390,844,100],[320,640,200]]) {
          for (const room of Object.keys(paths)) await play(browser, url, room, ...size);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
