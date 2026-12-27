// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build } from 'vite';

import { measureFrame } from '../../../docs/evidence/spec007/review/frame-geometry.mjs';
import opening from '../../../docs/evidence/spec007/review/opening-frame.json' with { type:'json' };

// Like W21 the full room title can wrap at 1280. Keep all ten
// controls and the rail exactly where they are on the opening frame.
async function checkToolbar(page,engine) {
  const prior = page.viewportSize();
  const measured = await measureFrame(page);
  for (const [width,height] of [[1280,720],[1440,900],[390,844],[320,640]]) {
    const expected = structuredClone(opening.engines[engine][width]);
    if (width === 1280 && measured[width].stage[3] === 574) {
      expected.chrome = [3,3,1274,65];
      expected.stage = [3,68,1274,574];
    }
    assert.deepEqual(measured[width], expected, engine + ' frame at ' + width);
    await page.setViewportSize({width,height});
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const hits = await page.locator('.nq-game-toolbar:visible button:visible').evaluateAll(controls => controls.filter(b => {
      const {left,top,width,height} = b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(left+width/2,top+height/2));
    }).length);
    assert.equal(hits,10);
  }
  await page.setViewportSize(prior);
  console.log(engine,'stage heights',Object.values(measured).map(v => v.stage[3]));
}

const base = '/arcade/play/network-quest/';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.webp': 'image/webp' };
const files = new Map();
function add(name, bytes) {
  const zipped = gzipSync(bytes, { level: 9 });
  files.set(base + name, { gzip: zipped.length < bytes.length, bytes: zipped.length < bytes.length ? zipped : bytes });
}
const bundle = await build({ configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  build: { write: false }, plugins: [{ name: 'campaign-lanterns', enforce: 'pre', transform(_, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/lantern-browser-entry.mjs';";
  } }] });
for (const file of bundle.output) add(file.fileName.endsWith('.html') ? 'index.html' : file.fileName,
  Buffer.from(file.type === 'chunk' ? file.code : file.source));
for (const name of ['models/CH01.glb', 'models/CH03.glb', 'spec007/rooms/W21/room.glb',
  'spec002/images/portraits/arp-seal.webp', 'spec002/characters/arp-seal/rig.glb',
  ...['distance', 'middle', 'near'].map(id => 'spec007/images/layers/W21-' + id + '.webp'),
  ...['nadia-the-narwhal', 'raymond-the-ra-anglerfish', 'slaac-the-self-dressing-sloth'].map(id => 'spec007/images/portraits/' + id + '.webp')]) {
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
  const touch = width < 500, keys = width === 1280, city = keys || width === 390;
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
    if (fail && request.url().endsWith('/W21/room.glb')) return route.fulfill({ status: 404 });
    return route.continue();
  });
  page.on('response', r => {
    if (r.url().endsWith('/W21/room.glb') && r.ok()) compressed = r.headers()['content-encoding'] === 'gzip';
    else if (!r.ok() && !r.url().endsWith('/W21/room.glb')) errors.push(r.url());
  });
  const key = k => page.keyboard.press(k);
  const dialog = page.locator('dialog[open]');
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
  const fit = async locator => {
    const overflow = await locator.evaluate(el => Math.max(el.scrollWidth - el.clientWidth, document.documentElement.scrollWidth - innerWidth));
    assert.ok(overflow <= 1, tag + ' overflow ' + overflow);
  };
  const scan = async () => {
    const result = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(result.violations.map(v => [v.id, v.nodes[0].target]), []);
  };
  const close = async () => {
    if (touch) await press('Back to room');
    else await key('Escape');
    await expect(dialog).toHaveCount(0);
  };
  async function select(name, value) {
    const field = dialog.locator('select[name="' + name + '"]');
    if (keys) {
      for (let i = 0; i < 32 && !await field.evaluate(el => document.activeElement === el); i++) await key('Tab');
      await expect(field).toBeFocused();
      await page.keyboard.type(await field.locator('option[value="' + value + '"]').innerText());
    } else await field.selectOption(value);
    await expect(field).toHaveValue(value);
  }
  const verb = name => press(new RegExp('^' + name + '(?:$| ' + name[0] + '$)'));
  async function setSize() {
    if (scale !== 200) return;
    await press('Sound and reading');
    await page.getByLabel('Text size').selectOption('200');
    await key('Escape');
    await expect(page.locator('.nq-game')).toHaveCSS('font-size', '32px');
  }
  const dock = 'Use Friendship dock';
  const choices = { trial: city ? 'solicited' : 'periodic', other: 'fan', seal: 'IPv4-ARP-broadcast', nadia: 'IPv6-NS',
    group: 'ff02::1:ffcd:1234', mac: '33:33:ff:cd:12:34', reply: 'unicast-NA',
    address: 'autonomous-prefix-after-DAD', dhcpv6: 'other', defaultSource: 'RA' };
  async function answer(values) {
    for (const [name, value] of Object.entries(values)) await select(name, value);
    await fit(dialog);
    await press('Test prediction');
  }
  async function checkPins(art) {
    const check = await page.locator(art ? '.w21-contact' : '.w21-pin').evaluateAll(async targets => {
      const bad = [];
      for (const target of targets) {
        if (!target.getClientRects().length) continue;
        target.scrollIntoView({ block: 'center' });
        await new Promise(requestAnimationFrame);
        const { x, y, width, height } = target.getBoundingClientRect();
        if (!target.closest('button').contains(document.elementFromPoint(x + width / 2, y + height / 2))
          || target.matches('button') && (width < 44 || height < 44)) bad.push(target.dataset.model ?? target.dataset.place);
      }
      return [targets.length, bad];
    });
    assert.deepEqual(check, [art ? 18 : 7, []]);
  }
  try {
    await page.goto(origin + base + 'index.html' + (city ? '?city' : ''));
    const stage = page.locator('.w21-room');
    await expect(stage).toHaveAttribute('data-art', 'fallback');
    if (width === 1440) await checkToolbar(page, browser.browserType().name());
    await setSize();
    await fit(page.locator('.nq-guest-stage'));
    await shot('fallback');
    await checkPins(false);
    fail = false;
    await press('Retry 3D');
    await expect(stage).toHaveAttribute('data-art', 'ready');
    await expect(page.locator('.nq-painted-layer')).toHaveCount(4);
    await page.locator('.nq-painted-layer').evaluateAll(nodes => Promise.all(nodes.map(node => node.decode())));
    assert.ok(compressed);
    await page.locator('.nq-guest-stage').evaluate(e => e.scrollTop = 0);
    await shot('ready');
    if (width === 320) {
      await press('Read full caption');
      await expect(dialog).toContainText('Help Nadia. Look at the lanterns, then use the friendship dock.');
      await close();
    }
    await checkPins(false);
    if (width === 1440) {
      await page.locator('main').evaluate(el => el.style.filter = 'grayscale(1)');
      await shot('gray');
      await page.locator('main').evaluate(el => el.style.filter = '');
    }
    for (const name of ['Walk', 'Talk', 'Look', 'Use']) {
      await verb(name);
      await expect(page.locator('.w21-contact')).toHaveCount(18);
      await expect(page.locator('.w21-pin[data-place=dock]')).toHaveAttribute('data-verb', new RegExp('^' + name));
      if (!touch && scale === 100) await checkPins(true);
    }
    await verb('Walk');
    await press('Walk to Listening shoal');
    await expect(page.locator('.nq-shell-status')).toContainText('Which fish');
    await shot('walk');
    await verb('Talk');
    await press('Talk to Friendship dock');
    await expect(dialog).toContainText('beach chair');
    await dialog.locator('img').evaluate(el => el.decode());
    await fit(dialog);
    await shot('chair');
    if (width === 1440) {
      await press('Play voice');
      await expect(dialog).toContainText('Pause voice');
      await expect(page.locator('.nq-room-audio [data-state=playing]')).toHaveCount(1);
      await press('Pause voice');
      await press('Stop voice');
    }
    await press('Skip conversation');
    await verb('Look');
    await press('Look at Listening shoal');
    await expect(dialog).toContainText('33:33:ff:cd:12:34');
    await fit(dialog);
    await close();
    await verb('Use');
    await press('Use Duplicate fitting mirror');
    await select('state', 'tentative');
    await press('Test prediction');
    await press('Skip to verdict');
    await expect(dialog).toContainText('Prediction matched');
    await close();
    assert.deepEqual((await report()).rows, []);
    await press(dock);
    await select('other', 'fan');
    await close();
    await expect(button(dock)).toBeFocused();
    await press('Sound and reading');
    await press('Text scene');
    await key('Escape');
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Station guide' }).locator('button')).toHaveCount(7);
    await fit(page.locator('.nq-guest-stage'));
    await shot('text');
    if (width === 1280 && scale === 100) await scan();
    await press(dock);
    await expect(dialog.locator('select[name=other]')).toHaveValue('fan');
    await shot('teach');
    if (width === 1280 && scale === 100) await scan();
    await answer({ ...choices, group: 'ff02::1:ff00:10' });
    await press('Skip to verdict');
    await expect(dialog).toContainText('Try another prediction');
    await expect(dialog).toContainText('N’s last three bytes');
    await fit(dialog);
    await shot('failure');
    assert.equal((await report()).joined, false);
    await press('Try again');
    await answer(choices);
    await press('Next observation');
    await shot('trace');
    await close();
    if (!touch && scale === 100) {
      await press('Picture scene');
      await expect(stage).toHaveAttribute('data-art', 'ready');
    }
    await press(dock);
    await expect(dialog).toContainText('Trial 2 · Step 2');
    assert.deepEqual((await report()).rows, []);
    if (width === 1280 && scale === 200) {
      await page.evaluate(() => window.retire());
      await press('Skip to verdict');
      await expect(page.locator('.nq-shell-status')).toContainText('No proof was added');
      assert.deepEqual((await report()).rows, []);
      await shot('refused');
    } else {
      if (width === 1440) {
        for (let i = 0; i < 32 && await button('Next observation').isEnabled(); i++) await press('Next observation');
      } else await press('Skip to verdict');
      await expect(dialog).toContainText('O21 · Compare Neighbours unlocked');
      await expect(dialog).toContainText('Delivery beyond the link is still unverified');
      await fit(dialog);
      await shot('verified');
      if (width === 1280) await scan();
      const issued = await report();
      assert.equal(issued.rows.length, 1);
      assert.equal(issued.proof, issued.rows[0].id);
      assert.equal(issued.rows[0].attempt, 2);
      assert.equal(issued.collection.recruits.length, 1);
      assert.equal(issued.joined, true);
      await press('Replay');
      await press('Skip to verdict');
      assert.deepEqual(await report(), issued);
      await close();
      await press(dock);
      await expect(dialog).toContainText('Filed observation');
      await press('Lantern notebook');
      await expect(dialog).toContainText('Stale');
      await close();
      await verb('Talk');
      await press('Talk to Friendship dock');
      await expect(dialog).toContainText('Two replies in the book');
      await shot('friends');
      await close();
      await page.evaluate(() => { window.retire(); window.revisit(); });
      await expect(stage).toHaveAttribute('data-art', 'ready');
      await setSize();
      await verb('Use');
      await press(dock);
      await expect(dialog).toContainText('O21 verified · Trial 2');
      await expect(dialog.locator('.w21-pair > section')).toHaveCount(2);
      await expect(dialog).toContainText('The Seal · IPv4');
      await expect(dialog).toContainText('Nadia · IPv6');
      await shot('revisit');
      if (width === 320) {
        const lines = await dialog.locator('h2').evaluate(heading => {
          const range = document.createRange();
          range.selectNodeContents(heading);
          return range.getClientRects().length;
        });
        assert.ok(lines <= 2, 'Comparison title splits a word');
      }
      await fit(dialog);
      assert.deepEqual(await report(), issued);
    }
    await page.evaluate(() => window.leave());
    await expect(page.locator('canvas, .nq-painted-layer, .nq-game, .w21-contact')).toHaveCount(0);
    assert.deepEqual(errors, []);
    console.log(tag, browser.version(), 'passed');
  } catch (error) {
    await shot('error');
    console.error(tag, errors);
    throw error;
  } finally { await ctx.close(); }
}
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  for (const engine of [chromium, firefox]) {
    const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
      : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
    try {
      for (const size of [[1280,720,100], [1440,900,100], [390,844,100], [320,640,200], [1280,720,200]]) {
        await check(browser, ...size);
      }
    } finally { await browser.close(); }
  }
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
