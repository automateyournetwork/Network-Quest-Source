// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable local build, existing room entries and native in-memory arrivals.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';
import book from '../../../content/spec007/quests.json' with { type: 'json' };

const paths = {
  SQ01: [['Read the server slips', 'Router · 192.0.2.54'], 'DNS server',
    ['Read the server slips', 'Router · 10.40.0.1', '120 min and 60 min'], '7,200 s'],
  SQ02: [['Pull the proxy string', 'Gary’s far foot'], 'Gi0/1',
    ['Unhook Proxy ARP', 'Pull the proxy string', 'Gary’s near foot', 'Ask for 10.20.0.1'], 'old entry'],
  SQ03: [['Cut a /24 sign'], 'extra',
    ['Cut a /25 sign', 'Pass the sign', 'Cut the bridge sign'], '10.20.0.240/31'],
  SQ04: [['RFC 1918'], '100.64.0.0/10',
    ['Shared', 'RFC 1918', 'Loopback', 'RFC 1918', 'Link-local', 'RFC 1918'], 'three private'],
};
const extra = {
  SQ01: [['Read the server slips', 'Router · 10.40.0.1', '6,420 s and 3,600 s'], '780 seconds',
    ['Read the server slips', 'Router · 10.40.0.1', '7,200 s and 3,600 s']],
  SQ02: [['Pull the proxy string', 'Gary’s near foot', 'Ask for 10.20.1.7'], 'selects a route',
    ['Pull the proxy string', 'Gary’s near foot', 'Ask for 10.20.0.1']],
  SQ03: [['Cut a /26 sign'], 'second farm',
    ['Use mask 255.255.255.128', 'Pass the sign', 'Cut the bridge sign']],
  SQ04: [['Shared', 'RFC 1918', 'Loopback', 'Shared'], '172.16.0.0/12',
    ['Shared', 'RFC 1918', 'Loopback', 'Shared', 'Try this seed again', 'RFC 1918', 'Link-local', 'RFC 1918']],
};
const root = await mkdtemp(join(tmpdir(), 'nq-quest-'));
const config = {
  configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'borderlands', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      switch (location.hash) {
        case '#W01': import('/tests/app/wilderness/postern-browser-entry.ts'); break;
        case '#W02': import('/tests/app/wilderness/valley-browser-entry.ts'); break;
        case '#W04': import('/tests/app/wilderness/bridge-browser-entry.mjs'); break;
      }`;
    if (id.includes('/tests/app/wilderness/') && /-browser-entry\.(ts|mjs)$/.test(id)) {
      return code + `
        window.questImage = () => JSON.stringify(host.current());
        const install = host.replace.bind(host);
        host.replace = (...args) => !window.refuseQuest && install(...args);
      `;
    }
  } }],
};

async function play(browser, url, key, width, height, scale) {
  const engine = browser.browserType().name();
  const item = book.quests[key], room = item.roomId.slice(8);
  const tag = [engine, key, width, scale].join('-');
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
  const [mistake, why, repeat, result] = paths[key];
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
  const sheet = reader.locator('.nq-quest');
  const image = () => page.evaluate(() => window.questImage());
  const shot = async suffix => {
    if (process.argv[2]) await page.screenshot({ animations: 'disabled', path: join(process.argv[2], tag + '-' + suffix + '.png') });
  };
  const inspect = async () => {
    await expect(sheet).toHaveAttribute('data-quest', item.id);
    await expect(sheet).toHaveAttribute('data-prop', item.propId);
    await expect(sheet).toContainText(item.prop);
    await expect(sheet).toHaveAttribute('data-host', item.hostId);
    await expect(sheet).toContainText(item.host);
    await expect(button('Back to room')).toBeVisible();
    await expect(button('Retry quest')).toBeVisible();
    assert.deepEqual(await reader.evaluate(el => [...el.querySelectorAll('.nq-quest button, .nq-quest li, .nq-quest p'), el]
      .filter(b => b.scrollWidth > b.clientWidth + 1 || b.tagName === 'BUTTON' && (b.offsetHeight < 44 || b.offsetWidth < 44))
      .map(b => b.textContent)), [], tag);
  };
  const launch = async (viaScene = false) => {
    if (viaScene) {
      await press(/^Scene/);
      await press(page.locator('.nq-shell-objects').getByRole('button', { name: item.entry, exact: true }));
    } else await press(station);
    const link = button('Side quest · ' + item.title);
    assert.ok(await link.evaluate(b => b.offsetHeight >= 44 && b.offsetWidth >= 44 && b.scrollWidth <= b.clientWidth + 1), tag);
    await press(link);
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
    if (width === 1440 && key !== 'SQ04') await checkToolbar(page, engine);
    if (scale === 200 || keyboard) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      await press('Text scene');
      await page.keyboard.press('Escape');
      await expect(scene.getByRole('table', { name: 'Station guide' })).toBeVisible();
    }
    // Play among unfinished core actions too, including a changed configuration.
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
    assert.equal(await image(), initial);
    await launch();
    for (const step of mistake) { await press(step); await inspect(); }
    await expect(sheet).toContainText(why);
    assert.equal(await image(), initial);
    await shot('feedback');
    if (width === 1440) {
      const [errorSteps, explanation, equivalent] = extra[key];
      await press('Retry quest');
      for (const step of errorSteps) await press(step);
      await expect(sheet).toContainText(explanation);
      await press('Retry quest');
      await page.evaluate(() => { window.refuseQuest = true; });
      for (const step of equivalent) await press(step);
      await expect(sheet).toContainText('could not be recorded');
      await expect(sheet).not.toContainText('Side quest complete');
      assert.equal(await image(), initial);
      await page.evaluate(() => { window.refuseQuest = false; });
      await shot('refusal');
    }
    await press('Retry quest');
    await expect(sheet).toContainText(item.prompt);
    for (const step of repeat) { await press(step); await inspect(); }
    await expect(sheet).toContainText(result);
    await expect(sheet).toContainText('Side quest complete');
    const earned = JSON.parse(initial);
    earned.episodes.spec007.activeRun.activeSegment.journal.completedQuestIds.push(item.id);
    assert.deepEqual(JSON.parse(await image()), earned);
    if (keyboard) {
      const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
    }
    await shot('result');
    await leave();
    assert.equal(await scene.innerText(), before);
    await press(station);
    await press('Side quest · ' + item.title + ' · Complete');
    await expect(sheet).toContainText('Already complete');
    for (const step of width === 1440 ? extra[key][2] : repeat) await press(step);
    await expect(sheet).toContainText('Side quest complete');
    await press('Retry quest');
    await leave();
    assert.deepEqual(JSON.parse(await image()), earned);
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
          for (const key of Object.keys(paths)) await play(browser, url, key, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
