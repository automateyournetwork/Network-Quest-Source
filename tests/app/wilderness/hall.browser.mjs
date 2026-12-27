// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local W05 keyboard and touch checks. Registered journey coverage belongs to T053–54.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { chromium, firefox } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

async function checkHall(browser, url, wide) {
  const engine = browser.browserType().name();
  const ctx = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: true });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await ctx.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/')) return route.continue();
    errors.push('Unexpected external request');
    return route.abort();
  });
  page.setDefaultTimeout(4000);
  const dialog = page.locator('.nq-guest-reader[open]');
  const button = name => page.getByRole('button', { name, exact: true });
  const active = target => target.evaluate(el => el === document.activeElement);
  const key = value => page.keyboard.press(value);
  async function shot(name) {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], engine + '-' + name + '.png') });
  }
  async function press(target) {
    for (let i = 0; i < 36; i++) {
      if (await active(target)) return key('Enter');
      await key('Tab');
    }
    throw Error('Tab did not reach ' + target);
  }
  async function radio(id, value) {
    const desired = page.locator('input[name="' + id + '"][value="' + value + '"]');
    const all = page.locator('input[name="' + id + '"]');
    for (let i = 0; i < 14 && !await page.locator('input[name="' + id + '"]:focus').count(); i++) await key('Tab');
    for (let i = 0; i < await all.count(); i++) {
      if (await active(desired)) {
        await key('Space');
        assert.ok(await desired.isChecked());
        return;
      }
      await key('ArrowRight');
    }
    throw Error('Did not reach ' + desired);
  }
  const submit = () => press(dialog.locator('button[type=submit]'));
  const checkWidth = async () => assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  async function scan() {
    await checkWidth();
    const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  await page.goto(url.href);
  await page.locator('.nq-hall').waitFor();
  const stations = ['Professor Ribbit · RIB', 'Fibber · FIB', 'Adjacent Annie · Rack'];
  for (const [width, height] of [[320, 640], [390, 844], wide]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    await shot('stage-' + width);
    const visible = await page.locator('.nq-guest-stage').evaluate(stage => {
      const box = stage.getBoundingClientRect();
      return [...stage.querySelectorAll('button')].filter(target => {
        const r = target.getBoundingClientRect();
        return r.top >= box.top && r.bottom <= box.bottom && target.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }).length;
    });
    assert.equal(visible, 4, engine + ' opening ' + width);
    if (width < 500) {
      for (const name of stations) {
        await button('Look at ' + name).tap();
        await checkWidth();
        assert.ok(await dialog.getByRole('table').count());
        await button('Back to room').tap();
      }
    }
  }
  const box = await page.locator('.nq-hall').boundingBox();
  for (const [i, name] of stations.entries()) {
    const target = button('Look at ' + name);
    await page.mouse.click(box.x + box.width * [.18, .5, .82][i], box.y + box.height * .39);
    assert.ok(await dialog.isVisible(), name);
    await key('Escape');
    await press(target);
    await shot(name.split(' ')[0]);
    await scan();
    await key('Escape');
    assert.ok(await active(target));
  }
  await key('w');
  await press(button('Walk to Fibber · FIB'));
  await key('t');
  await press(button('Talk to Adjacent Annie · Rack'));
  await key('u');
  const desk = button('Use Longshot’s desk');
  await press(desk);
  await radio('winner', 's24');
  await key('Escape');
  assert.ok(await active(desk));
  await press(desk);
  assert.equal(await dialog.locator('input[name="winner"]:checked').inputValue(), 's24');
  await scan();
  await radio('sourceReason', 'lower-distance-same-prefix');
  await submit();
  await radio('members', 'both');
  await radio('memberReason', 'equal-cost-same-ospf-class');
  await radio('stability', 'same-pair-same-path');
  await shot('eels');
  await submit();
  await radio('connected', '203.0.113.4/30');
  await radio('adjacency', 'a6');
  await submit();
  const longest = 'longest-installed-prefix';
  const steps = [['left', longest], ['s24', 'outside-more-specific'], ['s0', 'only-default-matches'],
    ['left', longest], ['right', longest], ['right', longest]];
  for (const [i, [route, why]] of steps.entries()) {
    await radio('route', route);
    await radio('reason', why);
    if (i === 0) { await shot('choice'); await scan(); }
    await submit();
    const read = await dialog.innerText();
    assert.doesNotMatch(read, /Objection\./);
    assert.equal(read.includes('O05 complete'), i === 5);
    if (i < 5) await press(button('Next packet'));
  }
  await shot('proof');
  await scan();
  await press(button('Inspect sent packets'));
  await press(button('Watch packet ride'));
  await shot('ride');
  await press(button('Replay packet ride from the start'));
  await press(button('Read text log'));
  assert.equal(await dialog.getByRole('combobox', { name: 'Go to text step' }).evaluate(el => el.selectedIndex), 0);
  await key('Escape');
  assert.ok(await active(desk));
  assert.deepEqual(errors, []);
  console.log(engine, 'W05 touch tables, illustrated targets, keyboard hearing, six sends, proof and replay passed');
}

const root = await mkdtemp(join(tmpdir(), 'nq-hall-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'guest') }, preview: { host: '127.0.0.1', port: 0 } };
let server;
try {
  await build(config);
  server = await preview(config);
  const path = '/arcade/play/network-quest/tests/e2e/support/wilderness/index.html?room=W05';
  const url = new URL('http://127.0.0.1:' + server.httpServer.address().port + path);
  for (const engine of [chromium, firefox]) {
    const browser = await engine.launch({ headless: true, ...(engine === chromium ? { args: ['--mute-audio'] }
      : { firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } }) });
    try { await checkHall(browser, url, engine === chromium ? [1280, 720] : [1440, 900]); }
    finally { await browser.close(); }
  }
} finally {
  await server?.close();
  await rm(root, { recursive: true, force: true });
}
