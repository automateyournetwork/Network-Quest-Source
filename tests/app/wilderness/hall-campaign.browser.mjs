// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const base = '/arcade/play/network-quest/';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const files = new Map();
function add(name, bytes) {
  const zipped = gzipSync(bytes, { level: 9 });
  files.set(base + name, { gzip: zipped.length < bytes.length, bytes: zipped.length < bytes.length ? zipped : bytes });
}
const bundle = await build({ configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  build: { write: false }, plugins: [{ name: 'campaign-hall', enforce: 'pre', transform(_, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/hall-browser-entry.ts';";
  } }] });
for (const file of bundle.output) add(file.fileName.endsWith('.html') ? 'index.html' : file.fileName,
  Buffer.from(file.type === 'chunk' ? file.code : file.source));
for (const name of ['models/CH01.glb', 'models/CH03.glb', 'spec007/rooms/W05/room.glb',
  'spec007/sprites/fibber.webp',
  ...['distance', 'middle', 'near'].map(id => 'spec007/images/layers/W05-' + id + '.webp'),
  ...['longshot', 'the-last-courier'].map(id => 'spec007/images/portraits/' + id + '.webp')]) {
  add('assets/' + name, readFileSync('public/assets/' + name));
}
const server = createServer((req, res) => {
  const path = req.url.split('?')[0], resource = files.get(path);
  if (!resource || req.method !== 'GET') return res.writeHead(path === '/favicon.ico' ? 204 : 404).end();
  res.writeHead(200, { 'Content-Type': types[extname(path)], ...(resource.gzip && { 'Content-Encoding': 'gzip' }),
    'Content-Length': resource.bytes.length, 'Cache-Control': 'no-store' });
  res.end(resource.bytes);
});

async function check(browser, width, height, scale) {
  const touch = width < 500, keys = width === 1280, courier = keys || width === 390;
  const tag = [browser.browserType().name(), width, scale].join('-');
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: touch });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push(e.message));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let fail = true, compressed = false;
  await ctx.route('**/*', route => {
    const request = route.request();
    if (new URL(request.url()).origin !== origin || request.method() !== 'GET') {
      errors.push('Unexpected request');
      return route.abort();
    }
    if (fail && request.url().endsWith('/W05/room.glb')) return route.fulfill({ status: 404 });
    return route.continue();
  });
  page.on('response', r => {
    if (r.url().endsWith('/W05/room.glb') && r.ok()) compressed = r.headers()['content-encoding'] === 'gzip';
    else if (!r.ok() && !r.url().endsWith('/W05/room.glb')) errors.push(r.url());
  });
  const key = k => page.keyboard.press(k);
  const dialog = page.locator('dialog[open]');
  const letter = dialog.locator('.nq-dispatch');
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const report = () => page.evaluate(() => window.report());
  const shot = async id => {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], tag + '-' + id + '.png') });
  };
  async function press(name) {
    const control = typeof name === 'string' || name instanceof RegExp ? button(name) : name;
    if (touch) return control.tap();
    if (!keys) return control.click();
    for (let i = 0; i < 60; i++) {
      if (await control.evaluate(el => el === document.activeElement)) return key('Enter');
      await key('Tab');
    }
    throw Error('Tab missed ' + name);
  }
  async function choose(name, value) {
    const option = dialog.locator('input[name="' + name + '"][value="' + value + '"]');
    if (keys) {
      const group = dialog.locator('input[name="' + name + '"]');
      for (let i = 0; i < 18 && !await dialog.locator('input[name="' + name + '"]:focus').count(); i++) await key('Tab');
      for (let i = 0; i < await group.count() && !await option.evaluate(el => el === document.activeElement); i++) await key('ArrowRight');
      await expect(option).toBeFocused();
      await key('Space');
    } else if (touch) await option.tap();
    else await option.check();
    await expect(option).toBeChecked();
  }
  async function scan() {
    const result = await new AxeBuilder({ page }).include('dialog[open]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    assert.deepEqual(result.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  const submit = () => press(dialog.locator('button[type=submit]'));
  async function board() {
    await choose('winner', 's24');
    await choose('sourceReason', 'lower-distance-same-prefix');
    await submit();
    await choose('members', 'both');
    await choose('memberReason', 'equal-cost-same-ospf-class');
    await choose('stability', 'same-pair-same-path');
    await submit();
    await choose('connected', '203.0.113.4/30');
    await choose('adjacency', 'a6');
    await submit();
  }
  try {
    await page.goto(origin + base + 'index.html' + (courier ? '?courier' : ''));
    await expect(page.locator('.nq-hall-render')).toHaveAttribute('data-mode', 'fallback');
    if (scale === 200) {
      await press('Sound and reading');
      await page.getByLabel('Text size').selectOption('200');
      await key('Escape');
    }
    await page.evaluate(() => document.fonts.ready);
    await shot('fallback');
    const layout = await page.locator('.nq-hall').evaluate(hall => {
      const stage = hall.getBoundingClientRect();
      const warning = hall.querySelector('.nq-map-room-state').getBoundingClientRect();
      // The face of the hare lies between y=132 and y=264 of 560 SVG units.
      const desktop = getComputedStyle(hall.querySelector('header')).position === 'absolute';
      const artHeight = desktop ? stage.height : stage.width * 560 / 1200;
      const blocked = Array.from(hall.querySelectorAll('button[data-station], header')).filter(target => {
        const box = target.getBoundingClientRect();
        return box.right > warning.left && box.left < warning.right && box.top < warning.bottom && box.bottom > warning.top;
      }).length;
      return { fromTop: warning.top - stage.top, faceBottom: artHeight * 264 / 560, blocked, overflow: hall.scrollWidth - hall.clientWidth };
    });
    assert.ok(layout.fromTop > layout.faceBottom && !layout.blocked && layout.overflow < 2, JSON.stringify(layout));
    assert.deepEqual((await report()).rows, []);
    fail = false;
    await press('Retry the 3D Hall');
    await expect(page.locator('.nq-hall-render')).toHaveAttribute('data-mode', 'ready');
    await expect(page.locator('.nq-painted-layer')).toHaveCount(5);
    await page.locator('.nq-painted-layer').evaluateAll(nodes => Promise.all(nodes.map(node => node.decode())));
    assert.ok(compressed);
    await shot('ready');
    if (keys) await checkToolbar(page, browser.browserType().name());
    if (width >= 1280) {
      const targets = await page.locator('.nq-hall button[data-station]').evaluateAll(buttons =>
        buttons.map(b => {
          const { left, top, width, height } = b.getBoundingClientRect();
          return width >= 44 && height >= 44 && b.contains(document.elementFromPoint(left + width/2, top + height/2));
        }));
      assert.deepEqual(targets, Array(5).fill(true));
    }
    await press(/^Talk( T)?$/);
    await press('Talk to Longshot’s desk');
    await expect(dialog.getByText('Courier, how did you cross Iron City?')).toHaveCount(courier ? 1 : 0);
    await key('Escape');
    await press(/^Use( U)?$/);
    await press('Use Longshot’s desk');
    await expect(letter).toHaveCount(courier ? 1 : 0);
    if (courier) {
      await expect(letter).toContainText('Match the destination to the installed prefix');
      await expect(letter).toContainText('missing city span');
      await expect(letter).toContainText('O05 · Fieldwork outstanding');
      await shot('briefing');
      await press(letter.getByText('Dispatch record', { exact: true }));
      await expect(letter.getByText(/^C12 receipt/)).toBeVisible();
      assert.ok(await letter.evaluate(e => e.scrollWidth <= e.clientWidth + 1 &&
        e.closest('dialog').scrollWidth <= e.closest('dialog').clientWidth + 1));
      if (keys) await scan();
    }
    await choose('winner', 's24');
    await key('Escape');
    await expect(button('Use Longshot’s desk')).toBeFocused();
    await press('Sound and reading');
    await press('Text scene');
    await key('Escape');
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Station guide' }).locator('button')).toHaveCount(5);
    await press('Use Longshot’s desk');
    await expect(dialog.locator('input[name=winner]:checked')).toHaveValue('s24');
    await board();
    if (courier) await press('Try to release without an envelope');
    else {
      await choose('route', 's24');
      await choose('reason', 'lowest-distance');
      await submit();
    }
    await expect(dialog).toContainText('Objection.');
    if (courier) {
      await expect(dialog).toContainText('No frame left R5');
      await expect(letter).toContainText('O05 · Fieldwork outstanding');
    }
    else await expect(dialog).toContainText('cannot overrule');
    await shot('objection');
    await press('Start a fresh hearing');
    await board();
    const longest = 'longest-installed-prefix';
    const path = [['left',longest], ['s24','outside-more-specific'], ['s0','only-default-matches'],
      ['left',longest], ['right',longest], ['right',longest]];
    for (const [i, [route, why]] of path.entries()) {
      const before = await report();
      assert.deepEqual(before.rows, []);
      assert.deepEqual(before.atlas.marks, []);
      await choose('route', route);
      await choose('reason', why);
      if (courier && i === 0) await choose('adjacency', 'a10');
      if (i === 5 && width === 320) await page.evaluate(() => window.retire());
      await submit();
      if (courier && i === 0) {
        await expect(dialog).toContainText('198.51.100.7');
        await expect(dialog).toContainText('198.51.100.0/25 via 203.0.113.10');
        await expect(dialog).toContainText('a10');
        await expect(dialog).toContainText('02:00:00:05:00:0a');
        await expect(dialog).toContainText('No frame has left R5');
        await shot('prepared');
        if (keys) await scan();
        assert.deepEqual((await report()).rows, []);
        await key('Escape');
        await press('Use Longshot’s desk');
        await press('Release the Last Courier');
        await expect(dialog).toContainText('missing span');
        await expect(dialog).not.toContainText('Prepare the next envelope');
        await shot('released');
      }
      if (width === 320 && i === 5) {
        await expect(page.locator('.nq-shell-status')).toContainText('No proof was added');
        assert.deepEqual((await report()).rows, []);
        break;
      }
      await expect(dialog).toContainText('No reply or distant delivery was observed');
      if (i < 5) await press('Next packet');
    }
    if (width !== 320) {
      await expect(dialog).toContainText('O05 complete');
      const earned = await report();
      assert.equal(earned.rows.length, courier ? 8 : 7);
      assert.equal(earned.rows.at(-1).attempt, 2);
      assert.equal(earned.atlas.marks[0].roomId, 'spec007:W05');
      await expect(letter).toHaveCount(courier ? 1 : 0);
      if (courier) {
        await expect(letter).toContainText('The courier left with the envelope you prepared');
        await expect(letter).toContainText('O05 · ' + earned.rows.at(-1).id);
        await expect(letter).not.toContainText('Fieldwork outstanding');
        await shot('filed');
      }
      await press('Inspect sent packets');
      await expect(dialog.getByRole('combobox', { name: /Dispatch/ }).locator('option')).toHaveCount(6);
      await key('Escape');
      await press(/^Notebook( N)?$/);
      await expect(dialog).toContainText('Settlement lit · W05');
      await expect(dialog).toContainText('R5 learned a more specific prefix through OSPF.');
      await shot('atlas');
      await dialog.getByText('Settlement lit · W05').scrollIntoViewIfNeeded();
      await shot('mark');
      await key('Escape');
      await page.evaluate(() => { window.retire(); window.revisit(); });
      await press(/^Use( U)?$/);
      await press('Use Longshot’s desk');
      await expect(dialog).toContainText('O05 complete');
      await expect(dialog.locator('form')).toHaveCount(0);
      if (courier) await expect(letter).toContainText('O05 · ' + earned.rows.at(-1).id);
      assert.deepEqual((await report()).rows, earned.rows);
      assert.equal((await report()).installs, 1);
    }
    await page.evaluate(() => window.leave());
    await expect(page.locator('canvas, .nq-painted-layer, .nq-game')).toHaveCount(0);
    assert.deepEqual(errors, []);
    console.log(tag, browser.version(), 'passed', layout);
  } catch (e) {
    await shot('failure');
    console.error(tag, errors);
    throw e;
  } finally { await ctx.close(); }
}
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  for (const engine of [chromium, firefox]) {
    const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
      : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
    try {
      for (const size of [[1280,720,100], [1440,900,100], [390,844,100], [320,640,200], [390,844,200]]) {
        await check(browser, ...size);
      }
    } finally { await browser.close(); }
  }
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
