// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Isolated W02 control checks. The registered guest journey belongs to T053–54.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { chromium, firefox, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

const outDir = await mkdtemp(join(tmpdir(), 'nq-valley-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  build: { outDir }, preview: { host: '127.0.0.1', port: 0, strictPort: true } };
const sizes = [[1280, 720, 100], [1440, 900, 100], [320, 640, 100], [390, 844, 100], [320, 640, 200], [390, 844, 200]];

async function play(browser, url, width, height, scale) {
  const touch = width < 500, keyboard = width === 1280;
  const tag = [browser.browserType().name(), width, scale].join('-');
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(3500);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/')) return route.continue();
    errors.push('External request');
    return route.abort();
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const reader = page.locator('.nq-guest-reader[open]');
  const shot = async label => {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], tag + '-' + label + '.png') });
  };
  async function tab(locator) {
    for (let i = 0; i < 36; i++) {
      if (await locator.evaluate(el => document.activeElement === el)) return;
      await page.keyboard.press('Tab');
    }
    throw Error('Tab could not reach ' + locator);
  }
  async function press(name) {
    const control = button(name);
    if (keyboard) { await tab(control); await page.keyboard.press('Enter'); }
    else if (touch) await control.tap();
    else await control.click();
  }
  async function write(label, value) {
    const field = reader.getByLabel(label);
    if (keyboard) { await tab(field); await page.keyboard.type(value); }
    else await field.fill(value);
  }
  async function fit() {
    const issues = await page.evaluate(() => {
      const selection = document.querySelector('.nq-guest-reader[open]') ?? document.querySelector('.nq-guest-stage');
      return [selection, ...selection.querySelectorAll('button, table, td, th, label, textarea, p, summary, select')]
        .filter(el => el.checkVisibility() && !(el.closest('thead')?.clientWidth < 2)
          && (el.scrollWidth > el.clientWidth + 2 ||
          (el.matches('button, select, textarea, summary') && el.clientHeight + 2 < 44)))
        .map(el => [el.tagName, el.textContent.slice(0, 25), el.clientWidth, el.scrollWidth, el.clientHeight]);
    });
    assert.deepEqual(issues, [], tag + ' ' + JSON.stringify(issues));
  }
  async function scan(selector) {
    const result = await new AxeBuilder({ page }).include(selector).analyze();
    assert.deepEqual(result.violations.map(item => [item.id, item.nodes.map(n => n.target)]), []);
  }
  await page.goto(url.href);
  await expect(button('Look at Maskwell')).toBeVisible();
  if (scale !== 100) {
    await press('Sound and reading');
    await page.getByLabel('Text size').selectOption(String(scale));
    await page.keyboard.press('Escape');
  }
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await shot('entry');
  await fit();
  if (scale === 100) {
    const stage = await page.locator('.nq-guest-stage').boundingBox();
    const targets = page.locator('.nq-valley .nq-guest-target');
    await expect(targets).toHaveCount(5);
    for (const control of await targets.all()) {
      const target = await control.boundingBox();
      assert.ok(target.y + target.height <= stage.y + stage.height, tag + ' ' + await control.textContent() + ' below the fold');
    }
    await press('Look at folding fence');
    await expect(reader).toContainText('crosses the Badgers fence');
    await expect(reader).not.toContainText('O02 complete');
    await page.keyboard.press('Escape');
    await expect(button('Look at folding fence')).toBeFocused();
  }
  if (keyboard) {
    await page.keyboard.press('t');
    await press('Talk to Maskwell');
    await expect(page.getByRole('status')).toContainText('100 homes');
    await page.keyboard.press('u');
  } else {
    await press('Use');
  }
  if (width === 1440) await page.locator('[data-art=fences] .vf-dispute').click();
  else await press('Use folding fence');
  await expect(reader).toContainText('Herons');
  await fit();
  await shot('editor');
  if (keyboard) await scan('.nq-guest-reader');
  if (scale === 100) {
    await press('Raise fences');
    await expect(reader).toContainText('crosses the Badgers fence');
    await fit();
    await shot('error');
    await press('Try again');
  }
  await press('Next plot');
  await expect(reader.getByLabel('Network or dotted mask')).toHaveValue('10.20.0.128/26');
  if (width === 1440) {
    await reader.getByRole('button', { name: /^Bridge/ }).click();
    await write('Network or dotted mask', '10.20.0.240 255.255.255.240');
  } else if (width === 390 && scale === 100) {
    await reader.getByRole('button', { name: /^Bridge/ }).tap();
    await reader.getByLabel('Prefix length').selectOption('31');
  }
  await press('Raise fences');
  await press('Use fallow quilt');
  await fit();
  if (width === 1440) await expect(reader).toContainText('through .255');
  else if (keyboard) {
    for (let i = 244; i <= 254; i += 2) await press('.' + i + '–.' + (i + 1));
  } else {
    const unused = '10.20.0.248/29, 10.20.0.244/30';
    await write('Unused prefixes', unused);
    if (width === 390 && scale === 100) {
      await press('Lay the quilt');
      await expect(reader).toContainText('misses 10.20.0.242/31');
      await press('Try again');
      await expect(reader.getByLabel('Unused prefixes')).toHaveValue(unused);
      await write('Unused prefixes', unused + ', 10.20.0.243/32, 10.20.0.242/32');
    }
  }
  await shot('quilt');
  await press('Lay the quilt');
  await press('Use cottage weathercock');
  await fit();
  await write('Cottage address', width === 1440 ? '127' : '126');
  await write('Directed broadcast', '127');
  await press('Ring the weathercock');
  if (width === 1440) {
    await expect(reader).toContainText('woke the whole farm');
    await press('Try again');
    await expect(reader.getByLabel('Directed broadcast')).toHaveValue('127');
    await write('Cottage address', '10.20.0.126');
    await press('Ring the weathercock');
  }
  await press('Use footbridge');
  await fit();
  if (keyboard) {
    await tab(page.getByRole('radio').first());
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowLeft');
  } else {
    await page.getByRole('radio', { name: '10.20.0.240 and 10.20.0.241' }).check();
    if (width === 390 && scale === 100) {
      await page.getByRole('radio', { name: '10.20.0.241', exact: true }).check();
      await press('Test the bridge');
      await expect(reader).toContainText('no directed broadcast');
      await press('Try again');
      await expect(page.getByRole('radio', { name: '10.20.0.240 and 10.20.0.241' })).toBeChecked();
    }
    await page.getByRole('radio', { name: 'None' }).check();
  }
  await shot('bridge');
  await press('Test the bridge');
  await expect(reader).toContainText('O02 complete');
  await expect(reader.getByRole('rowheader')).toHaveCount(5);
  await expect(reader.getByRole('columnheader')).toHaveCount(6);
  await expect(reader.getByRole('cell')).toHaveCount(25);
  await fit();
  await shot('survey');
  if (keyboard) await scan('.nq-guest-reader');
  await page.keyboard.press('Escape');
  await expect(button('Use footbridge')).toBeFocused();
  await shot('settled');
  await press('Use folding fence');
  await expect(reader).toContainText('O02 complete');
  assert.equal(await reader.locator('form').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
  console.log(tag, 'passed');
}

let server;
try {
  await build(config);
  server = await preview(config);
  const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html?room=W02',
    'http://127.0.0.1:' + server.httpServer.address().port);
  for (const engine of [chromium, firefox]) {
    const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
      : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
    try {
      console.log(engine.name(), browser.version());
      for (const [w, h, s] of sizes) await play(browser, url, w, h, s);
    } finally { await browser.close(); }
  }
} finally {
  await server?.close();
  await rm(outDir, { force: true, recursive: true });
}
