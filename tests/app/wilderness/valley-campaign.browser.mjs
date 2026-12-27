// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';

const root = await mkdtemp(join(tmpdir(), 'nq-w02-field-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'valley-guest', enforce: 'pre', transform(_, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/valley-browser-entry.ts';";
  } }] };

async function play(browser, url, width, height, scale) {
  const keyboard = width === 1280, touch = width < 500, shifted = width === 1440 || width === 390;
  const unused = width === 390 && scale === 100;
  const probe = unused ? 'unused' : shifted ? 'endpoint' : 'directed broadcast';
  const tag = [browser.browserType().name(), width, scale].join('-');
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await ctx.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/') && route.request().method() === 'GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const report = () => page.evaluate(() => window.report());
  const stage = page.locator('.nq-guest-stage');
  const dialog = page.locator('.nq-guest-reader[open]');
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const key = value => page.keyboard.press(value);
  const tab = async target => {
    for (let n = 0; n < 55; n++) {
      if (await target.evaluate(b => document.activeElement === b)) return;
      await key('Tab');
    }
    throw Error('Tab missed ' + target);
  };
  async function press(name) {
    const control = button(name);
    if (touch) return control.tap();
    if (!keyboard) return control.click();
    await tab(control);
    await key('Enter');
  }
  async function write(label, value) {
    const field = dialog.getByLabel(label);
    if (!keyboard) return field.fill(value);
    await tab(field);
    await key('ControlOrMeta+a');
    await page.keyboard.type(value);
  }
  const verb = name => press(new RegExp('^' + name + '(?:$| ' + name[0] + '$)'));
  async function fit() {
    const issues = await page.evaluate(() => {
      const view = document.querySelector('.nq-guest-reader[open]') ?? document.querySelector('.nq-guest-stage');
      return [view, ...view.querySelectorAll('button, p, table, summary, input, select, textarea')]
        .filter(el => el.checkVisibility() && (el.scrollWidth > el.clientWidth + 2 ||
          el.matches('button, select, summary') && el.getBoundingClientRect().height < 43.9))
        .map(el => [el.tagName, el.innerText.slice(0, 40), el.clientWidth, el.scrollWidth, el.clientHeight]);
    });
    assert.deepEqual(issues, [], tag + ' ' + JSON.stringify(issues));
  }
  async function scan() {
    const result = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(result.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  async function shot(label) {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], tag + '-' + label + '.png') });
  }
  try {
    await page.goto(url.href);
    await expect(stage).toContainText('The Great Land Dispute');
    if (scale === 200) {
      await press('Sound and reading');
      await page.getByLabel('Text size').selectOption('200');
      await key('Escape');
    }
    await fit();
    await shot('entry');
    await press('Look at Maskwell');
    await press('Explore address exhibits');
    await fit();
    await press('Private Penny’s drawers');
    await expect(dialog).toContainText('100.64.0.0/10');
    await expect(dialog).toContainText('127.0.0.0/8');
    await press('The lonely gatepost');
    await expect(dialog).toContainText('255.255.255.255');
    await press('Slash’s scythe');
    await expect(dialog).toContainText('10.20.0.0/25');
    await press('The census oven');
    await expect(dialog).toContainText('126');
    await fit();
    if (keyboard) await scan();
    await key('Escape');
    await expect(button('Look at Maskwell')).toBeFocused();
    if (keyboard || width === 320) {
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await expect(stage.locator('.nq-valley')).toBeHidden();
      await verb('Walk');
      await press('Walk to folding fence');
      await expect(stage).toContainText('Here ·');
      await expect(stage.getByRole('table', { name: 'Station guide' }).getByRole('rowheader')).toHaveCount(5);
      await fit();
      await shot('text');
      if (keyboard) await scan();
    }
    await verb('Use');
    await press('Use folding fence');
    await press('Raise fences');
    await expect(dialog).toContainText('crosses the Badgers fence');
    await press('Try again');
    if (shifted) {
      for (const [name, value] of [['Badgers','128/25'],['Herons','0/26'],['Voles','64/27'],['Wrens','96/28'],
        ['Bridge', unused ? '112/30' : '126/31']]) {
        await press(new RegExp('^' + name));
        await write('Network or dotted mask', '10.20.0.' + value);
      }
    } else await press('Next plot');
    await key('Escape');
    await expect(button('Use folding fence')).toBeFocused();
    assert.deepEqual((await report()).rows, []);
    await press('Use folding fence');
    await press('Raise fences');
    await press('Use fallow quilt');
    await write('Unused prefixes', unused ? '10.20.0.116/30,10.20.0.120/29'
      : shifted ? '10.20.0.112/29,10.20.0.120/30,10.20.0.124/31' : '10.20.0.244/30,10.20.0.248/29');
    await press('Lay the quilt');
    await press('Use cottage weathercock');
    const bell = shifted ? '255' : '127';
    await write('Cottage address', bell);
    await write('Directed broadcast', bell);
    await press('Ring the weathercock');
    await expect(dialog).toContainText('woke the whole farm');
    await expect(dialog).toContainText('birthday');
    await press('Try again');
    await write('Cottage address', shifted ? '129' : '1');
    await press('Ring the weathercock');
    await verb('Talk');
    await press('Talk to cottage weathercock');
    await press('Whisper to one cottage');
    await expect(dialog).toContainText(shifted ? '10.20.0.129' : '10.20.0.1');
    await press('Tell the whole farm');
    await expect(dialog).toContainText('10.20.0.' + bell);
    await expect(dialog).toContainText('birthday');
    await fit();
    await shot('secret');
    if (keyboard) await scan();
    await press('Try 10.20.0.127');
    await expect(dialog.getByRole('status')).toContainText(probe);
    if (unused) await shot('fallow');
    await key('Escape');
    await expect(button('Talk to cottage weathercock')).toBeFocused();
    assert.deepEqual((await report()).rows, []);
    await verb('Use');
    await press('Use footbridge');
    if (keyboard) {
      await tab(dialog.getByRole('radio').first());
      await key('ArrowRight');
      await key('Tab');
      await key('ArrowLeft');
    } else {
      await dialog.getByRole('radio', { name: / and / }).check();
      await dialog.getByRole('radio', { name: 'None' }).check();
    }
    await key('Escape');
    assert.deepEqual((await report()).rows, []);
    await press('Use footbridge');
    if (width === 320) {
      await page.evaluate(() => window.retire());
      await press('Test the bridge');
      await expect(page.locator('.nq-shell-status')).toContainText('No survey was filed');
      assert.deepEqual((await report()).rows, []);
    } else {
      await press('Test the bridge');
      await expect(dialog).toContainText('O02 complete');
      await fit();
      await shot('settled');
      const result = await report();
      assert.equal(result.rows.length, 1);
      assert.equal(result.rows[0].attempt, 3);
      assert.equal(result.rows[0].fields.broadcast, '10.20.0.' + bell);
      assert.deepEqual(result.proofs, { 'spec007:O02': result.rows[0].id });
      await key('Escape');
      await page.evaluate(() => window.retire());
      await page.evaluate(() => window.revisit());
      await press('Use Maskwell');
      await expect(dialog).toContainText('10.20.0.' + bell);
      await expect(dialog).toContainText('O02 complete');
      await expect(dialog.locator('form')).toHaveCount(0);
      await press('Whisper a secret');
      await press('Try 10.20.0.127');
      await expect(dialog.getByRole('status')).toContainText(probe);
      assert.deepEqual((await report()).rows, result.rows);
    }
    assert.deepEqual(errors, []);
    console.log(tag, browser.version(), 'passed');
  } catch (error) {
    await shot('failure');
    console.error(errors, await stage.innerText());
    throw error;
  } finally { await ctx.close(); }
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
        for (const [w,h,scale] of [[320,640,200],[1280,720,100],[1440,900,100],[390,844,100],[390,844,200]]) {
          await play(browser, url, w, h, scale);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
