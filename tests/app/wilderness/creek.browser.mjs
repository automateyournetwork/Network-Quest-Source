// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-creek-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'creek', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/creek-browser-entry.mjs';";
  } }] };

async function play(browser, url, width, height, scale) {
  const engine = browser.browserType().name();
  const keyboard = width === 1280 && scale === 100, touch = width < 500;
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  page.setDefaultTimeout(5000);
  await ctx.route('**/*', r => {
    if (r.request().url().startsWith(url.origin + '/') && r.request().method() === 'GET') return r.continue();
    errors.push('Unexpected request');
    return r.abort();
  });
  const stage = page.locator('.nq-guest-stage');
  const dialog = page.getByRole('dialog').filter({ visible: true });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const key = value => page.keyboard.press(value);
  const tabTo = async target => {
    for (let i = 0; i < 52; i++) {
      if (await target.evaluate(e => document.activeElement === e)) return;
      await key('Tab');
    }
    throw Error('Tab missed ' + target);
  };
  const press = async name => {
    const target = button(name);
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    await tabTo(target);
    await key('Enter');
  };
  const verb = name => press(new RegExp('^' + name + '(?:$| ' + name[0] + '$)'));
  async function choose(name, value) {
    const target = dialog.locator('input[name="' + name + '"][value="' + value + '"]');
    if (touch) await target.locator('..').tap();
    else if (!keyboard) await target.click();
    else {
      const choices = dialog.locator('input[name="' + name + '"]');
      const checked = choices.and(dialog.locator(':checked'));
      await tabTo(await checked.count() ? checked : choices.first());
      for (let j = 0; j < await choices.count() && !await target.evaluate(r => r === document.activeElement); j++) {
        await key('ArrowRight');
      }
      await key('Space');
    }
    await expect(target).toBeChecked();
  }
  const shot = async label => {
    if (process.argv[2]) await page.screenshot({ animations: 'disabled',
      path: join(process.argv[2], [engine, width, scale, label].join('-') + '.png') });
  };
  async function fit(container) {
    const over = await container.evaluate(e => Math.max(e.scrollWidth - e.clientWidth, document.documentElement.scrollWidth - innerWidth));
    assert.ok(over <= 1, 'Horizontal overflow ' + over + ' at ' + width);
  }
  async function scan() {
    const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  async function targets() {
    await fit(stage);
    const results = await stage.locator('button.nq-guest-target:visible').evaluateAll(async controls => {
      const bad = [];
      for (const b of controls) {
        b.scrollIntoView({ block: 'center' });
        await new Promise(requestAnimationFrame);
        const { x, y, width, height } = b.getBoundingClientRect();
        if (!b.contains(document.elementFromPoint(x + width / 2, y + height / 2)) || width < 44 || height < 44) bad.push(b.innerText);
      }
      return [controls.length, bad];
    });
    assert.deepEqual(results, [5, []]);
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Ripley');
  async function empty() {
    const result = await report();
    assert.equal(result.installs, 1);
    assert.equal(result.proof, undefined);
    assert.deepEqual(result.rows, []);
  }
  async function stations() {
    await press('Use round paddle');
    await expect(dialog).toContainText('Lily-pad dispatch');
    await press('Next round');
    await expect(dialog).toContainText('B → C · 2');
    if (keyboard) await expect(button('Next round')).toBeFocused();
    await press('Next round');
    await press('Previous round');
    await expect(dialog).toContainText('1 s · round 1');
    await press('Skip to last round');
    await expect(dialog).toContainText('Delete at 145 s');
    if (keyboard) {
      await expect(button('Previous round')).toBeFocused();
      for (const round of [15,14,13]) {
        await key('Enter');
        await expect(button('Previous round')).toBeFocused();
        await expect(dialog.getByRole('status')).toContainText('round ' + round + ' ·');
      }
      await expect(dialog.getByRole('table', {name:/25 s · round 13/})).toContainText('Withdrawn · 16 via C');
    }
    await press('Replay from loss');
    if (keyboard) {
      await expect(button('Next round')).toBeFocused();
      const announced = dialog.getByRole('status');
      await expect(announced).toHaveAttribute('aria-atomic', 'true');
      await expect(announced).toContainText('0 s · N disappears');
      await key('Enter');
      await key('Enter');
      await key('Enter');
      await expect(dialog.getByRole('table', {name:/5 s · round 3/})).toBeVisible();
      await expect(announced).toHaveText('5 s · round 3 · 2 updates');
      await expect(announced.locator('xpath=preceding-sibling::p[1]')).toHaveText('5 s · round 3 · 2 updates');
      await expect(button('Next round')).toBeFocused();
    }
    await press('Simple split horizon');
    await press('Next round');
    await expect(dialog).toContainText('B → C · omitted');
    await press('Poison reverse');
    await press('Next round');
    await expect(dialog).toContainText('B → C · 16');
    await press('Early warning');
    await expect(dialog).toContainText('0 s · round 0');
    await press('Try the sixteenth pad');
    await choose('capped','r13.AB');
    await press('Test the next round');
    await expect(dialog).toContainText('Check your prediction');
    await press('Try again');
    await choose('capped','r13.CB');
    await press('Test the next round');
    await expect(dialog).toContainText('Prediction confirmed');
    await press('Back to paddle');
    await fit(dialog);
    await leave();
    await press('Use silence buoy');
    for (const absent of ['180','300']) {
      await choose('expire','180');
      await choose('absent',absent);
      await press('Let the clock run');
      await expect(dialog).toContainText('299 s');
      await expect(dialog).toContainText('300 s');
      await expect(dialog).toContainText(absent === '180' ? 'Check your prediction' : 'Prediction confirmed');
      if (absent === '180') await press('Try again');
    }
    await fit(dialog);
    await leave();
    await press('Use speedboat');
    await choose('via','A');
    await choose('basis','Mbps');
    await press('Release both boats');
    await expect(dialog).toContainText('Check your prediction');
    await press('Try again');
    await choose('via','C');
    await choose('basis','hops');
    await press('Release both boats');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(dialog).toContainText('203.0.113.2');
    await leave();
    await press('Use Count Downula');
    await press('Next reading');
    await expect(dialog).toContainText('TTL');
    await leave();
    await empty();
  }
  async function playToDecision(method) {
    await open();
    if (keyboard) {
      await tabTo(button('Disconnect village N'));
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      await expect(button('Launch B’s skiff')).toBeVisible();
    } else await press('Disconnect village N');
    await expect(dialog).toContainText('0 s');
    await press('Launch B’s skiff');
    await expect(dialog).toContainText('B → C · 2');
    await expect(dialog).toContainText('C → B · 3');
    await press('Follow the count to 15');
    await expect(dialog).toContainText('23 s');
    const count = dialog.locator('details').filter({ hasText: 'Read the unguarded count and database' });
    await expect(count).not.toContainText('25 s · round 13');
    await press('Test the sixteenth pad');
    await expect(count).toContainText('25 s · round 13');
    await expect(count).toContainText('27 s · round 14');
    await expect(dialog).toContainText('pad sinks');
    await expect(dialog.getByRole('table', { name: 'The last three steps' })).toContainText('15 / 16 / 15');
    await fit(dialog);
    if (keyboard) {
      await leave();
      await expect(button('Use Ripley')).toBeFocused();
      await shot('sunk');
      await open();
    }
    await press(method === 'omit' ? 'Test the shutter' : 'Test the inkpot');
    await expect(dialog).toContainText('B → C · omitted');
    await expect(dialog).toContainText('B → C · 16');
    await expect(dialog).toContainText('C → B · 16');
    const read = dialog.getByText('Inspect the receiver after each send', { exact: true });
    async function toggle() {
      if (keyboard) {
        await tabTo(read);
        await key('Enter');
      } else if (touch) await read.tap();
      else await read.click();
    }
    await toggle();
    const card = dialog.getByRole('table', { name: /show ip rip database/ });
    await expect(card).toContainText('Delete at 121 s');
    await expect(card).toContainText('203.0.113.2');
    await fit(dialog);
    await toggle();
    await fit(dialog);
  }
  async function answer(method, wrong = false) {
    await choose('format', touch || width === 1440 ? 'tuple' : 'event');
    await choose('reverse', 'r1.BC');
    if (keyboard && !wrong) {
      await leave();
      await open();
      await expect(dialog.locator('input[name=reverse][value="r1.BC"]')).toBeChecked();
    }
    await choose('handling', method);
    await choose('breaking', wrong ? 'r1.BC' : 'r1.CB');
    await choose('boundary','15');
    await empty();
  }
  try {
    await page.goto(url.href);
    await expect(stage).toContainText('The Village Sixteen Hops Away');
    if (keyboard) {
      await checkToolbar(page, engine);
      await scan();
      for (const [label, text] of [['Inventory','paddle'],['Notebook','stale attempts'],
        ['Compendium','without a mask'],['Party','TTL candles'],['Scene','Look at Ripley'],['Evidence','skiff']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(text);
        await leave();
      }
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox', { name: 'Text size' }).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await expect(button('Look at Ripley')).toBeInViewport({ ratio: .95 });
    await targets();
    await press('Look at Ripley');
    await expect(dialog).toContainText('192.0.2.0/24');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Ripley');
      await press('Skip to last');
      await expect(dialog).toContainText('mask');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to round paddle');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) {
      await playToDecision('poison-reverse');
      await answer('poison-reverse', true);
      await press('Send the correction');
      await expect(dialog).toContainText('Check your prediction');
      await shot('failure');
      await empty();
      await press('Start a fresh attempt');
      await expect(stage).toContainText('Attempt 2');
    }
    const method = keyboard || width === 390 ? 'omit' : 'poison-reverse';
    await playToDecision(method);
    if (keyboard) {
      await expect(dialog).toContainText('Attempt 1 · stale');
      await scan();
      await shot('marking');
    }
    await answer(method);
    const retired = width === 1280 && scale === 200;
    if (retired) await page.evaluate(() => window.retire());
    await press('Send the correction');
    if (retired) {
      await expect(dialog).toHaveCount(0);
      await empty();
    } else {
      await expect(dialog).toContainText('O07 verified');
      await fit(dialog);
      if (keyboard) await scan();
      await shot('proof');
      const result = await report();
      assert.equal(result.installs, 2);
      assert.equal(result.proof, result.rows[0].id);
      assert.equal(result.rows[0].attempt, keyboard ? 2 : 1);
      assert.deepEqual(result.rows[0].fields, { breaking: 'r1.CB', lastFinite: 15, infinity: 16, reachable: false });
      await leave();
      await expect(button('Use Ripley')).toBeFocused();
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O07 verified');
      await open();
      await expect(dialog).toContainText('r1.CB');
      await expect(dialog.getByRole('radio')).toHaveCount(0);
      await leave();
      assert.deepEqual(await report(), result);
    }
    await page.evaluate(() => window.unmountRoom());
    assert.equal(await page.locator('.nq-room-mode').count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine, browser.version(), width, height, scale, 'passed');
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
        for (const sample of [[1280,720,100], [1440,900,100], [1280,720,200], [390,844,100], [320,640,200]]) {
          await play(browser, url, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
