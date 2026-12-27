// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-masquerade-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'masquerade', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/masquerade-browser-entry.mjs';";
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
    assert.deepEqual(results, [6, []]);
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Prince Ripley II');
  async function empty() {
    const result = await report();
    assert.equal(result.installs, 1);
    assert.equal(result.proof, undefined);
    assert.equal(result.open, false);
    assert.deepEqual(result.rows, []);
  }
  async function toggle(name) {
    const target = dialog.getByText(name, { exact: true });
    if (keyboard) { await tabTo(target); await key('Enter'); }
    else if (touch) await target.tap();
    else await target.click();
  }
  async function stations() {
    async function answer(value, fact, success = true) {
      await choose('prediction',value);
      await press('Check the invitation');
      await expect(dialog).toContainText(success ? 'Prediction confirmed' : 'Check your prediction');
      await expect(dialog).toContainText(fact);
      await fit(dialog);
    }
    await press('Use Summy');
    await answer('major','172.16.2.0/23',false);
    await press('Try again');
    await answer('manual','255.255.254.0');
    await shot('manual');
    await press('Separate invitations');
    await answer('components','172.16.3.0/24');
    await press('Automatic summary');
    await answer('no','No route');
    await press('Admit the broad route');
    await answer('yes','172.16.0.0/16');
    await leave();
    await press('Use pond grate');
    await answer('removed','172.16.2.0/24',false);
    await press('Try again');
    await answer('right','Silent');
    await press('Lift the grate');
    await answer('yes','Output enabled');
    await leave();
    await press('Use invitation horn');
    await answer('255.255.255.255','224.0.0.9',false);
    await press('Try again');
    await answer('224.0.0.9','Multicast');
    await press('Compatibility broadcast');
    await answer('255.255.255.255','Broadcast');
    await press('Version 1 receiver');
    await answer('version-disabled','Version refused');
    await leave();
    await press('Use roulette');
    await answer('none','Wrong side',false);
    await press('Try again');
    await answer('R','10.0.0.1');
    await press('Send both right');
    await answer('L','10.0.0.6');
    await leave();
    await press('Use dance card');
    await expect(dialog).toContainText('0.0.0.0');
    await leave();
    await empty();
  }
  async function prepare(wrong = false, mismatch = false) {
    await open();
    if (keyboard) {
      await tabTo(button('Unfold the ballroom'));
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
    } else await press('Unfold the ballroom');
    await expect(dialog).toContainText('No mask');
    await expect(dialog).toContainText('255.255.255.255');
    await expect(dialog).not.toContainText('t30.LR');
    await press('Try RIPv2 with automatic summary');
    await expect(dialog).toContainText('224.0.0.9');
    await expect(dialog).toContainText('255.255.0.0');
    await expect(dialog).not.toContainText('t60.LR');
    await press('Try the separate masks');
    await expect(dialog).toContainText('t60.LR');
    await expect(dialog).toContainText('One way');
    await toggle('Read the learned routes · 60 s');
    const database = dialog.getByRole('table', { name: /show ip rip database/ });
    await expect(database).toContainText('10.0.0.2');
    await expect(database).toContainText('240 s');
    await fit(dialog);
    await toggle('Read the learned routes · 60 s');
    if (keyboard && !wrong) {
      await expect(dialog).toContainText('Attempt 1 · stale');
      await shot('oneway');
      await scan();
    }
    await choose('identify', wrong ? 't60.RL' : 't60.LR');
    if (keyboard) {
      await leave();
      await expect(button('Use Prince Ripley II')).toBeFocused();
      await open();
    }
    const labels = ['Send and receive RIPv2', 'Disable automatic summary'];
    if (!mismatch) labels.push('Match L to R');
    for (const label of touch ? labels.reverse() : labels) {
      await press(label);
      await expect(button(label)).toHaveAttribute('aria-pressed','true');
      if (keyboard) await expect(button(label)).toBeFocused();
      await expect(button(label)).toBeInViewport();
    }
    await expect(dialog.locator('input[name=identify]:checked')).toHaveValue(wrong ? 't60.RL' : 't60.LR');
    await choose('diagnosis','authentication-mismatch');
    await expect(dialog.getByRole('table', { name: /^90 s · RIPv/ })).toHaveCount(0);
    await press('Retest the invitations');
    await expect(dialog.getByRole('table', { name: /^90 s · RIPv/ })).toContainText('t90.LR');
    const walks = ['Walk L to R','Walk R to L'];
    if (touch) walks.reverse();
    await press(walks[0]);
    await expect(button('File both walks')).toHaveCount(0);
    await press(walks[1]);
    await expect(dialog).toContainText('172.16.1.10');
    await expect(dialog).toContainText('172.16.2.10');
    if (mismatch) await expect(dialog.getByRole('table', { name: /Route walks · 90 s/ })).toContainText('No route');
    else await expect(dialog).toContainText('10.0.0.1');
    await expect(dialog).toContainText('10.0.0.2');
    await fit(dialog);
    await empty();
  }
  try {
    await page.goto(url.href);
    await expect(stage).toContainText('The Missing Masks');
    if (keyboard) {
      await checkToolbar(page, engine);
      await scan();
      for (const [label, text] of [['Inventory','domino'],['Notebook','both walks'],['Compendium','Summy'],
        ['Party','Photon'],['Scene','Look at Prince Ripley II'],['Evidence','dance']]) {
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
    await expect(button('Look at Prince Ripley II')).toBeInViewport({ ratio: .95 });
    await targets();
    await press('Look at Prince Ripley II');
    await expect(dialog).toContainText('10.0.0.0/30');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await press('Look at dance card');
      await expect(dialog).toContainText('An empty arrow');
      await leave();
      await verb('Talk');
      await press('Talk to Prince Ripley II');
      await press('Skip to last');
      await expect(dialog).toContainText('mask');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Summy');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard || width === 1440) {
      await prepare(keyboard, !keyboard);
      await press('File both walks');
      await expect(dialog).toContainText(keyboard ? 'Check your diagnosis' : 'The dance is still one way');
      await shot('failure');
      await empty();
      await press('Start a fresh attempt');
      await expect(stage).toContainText('Attempt 2');
    }
    await prepare();
    const retired = width === 1280 && scale === 200;
    if (retired) await page.evaluate(() => window.retire());
    await press('File both walks');
    if (retired) {
      await expect(dialog).toHaveCount(0);
      await empty();
    } else {
      await expect(dialog).toContainText('O08 verified');
      await fit(dialog);
      if (keyboard) await scan();
      await shot('proof');
      const result = await report();
      assert.equal(result.installs, 2);
      assert.equal(result.open, true);
      assert.equal(result.proof, result.rows[0].id);
      assert.equal(result.rows[0].attempt, keyboard || width === 1440 ? 2 : 1);
      assert.deepEqual(result.rows[0].fields, { diagnosis: 'authentication-mismatch', version: 2,
        summary: 'none', routes: ['172.16.2.0/24', '172.16.1.0/24'] });
      await leave();
      await expect(button('Use Prince Ripley II')).toBeFocused();
      await shot('stair');
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O08 verified');
      await open();
      await expect(dialog).toContainText('Retained report');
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
