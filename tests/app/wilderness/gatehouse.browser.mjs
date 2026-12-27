// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-gatehouse-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'gatehouse', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/gatehouse-browser-entry.mjs';";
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
    assert.deepEqual(results, [9, []]);
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  async function stations() {
    await press('Use Harriet');
    await choose('elect', 'Henry');
    await press('Elect the keeper');
    await expect(dialog).toContainText('Prediction confirmed');
    await leave();
    for (const [who, tag, member] of [['Sir Vector', '30', 'yes'], ['Dot', '10', 'no'], ['Rudy', '30', 'no']]) {
      await press('Use ' + who);
      await choose('tag', tag);
      await choose('member', member);
      await choose('vector', 'SVI');
      await choose('line', member === 'yes' ? 'up' : 'down');
      await choose('dot', 'g0/0.' + tag);
      await choose('rudy', 'routed-port');
      await press('Test the three interfaces');
      await expect(dialog).toContainText('Prediction confirmed');
      await expect(dialog).toContainText('Vlan30 · ' + (member === 'yes' ? 'up' : 'down'));
      await expect(dialog).toContainText('g0/0.' + tag);
      await expect(dialog).toContainText('Te1/0/1');
      await fit(dialog);
      await leave();
    }
    // Victor's wing follows the verdict on the desk, never the open question.
    const roost = stage.locator('.nq-gatehouse');
    await expect(roost).not.toHaveAttribute('data-roost');
    await press('Use Victor');
    await choose('vrrp', '0000.0c07.ac1e');
    await expect(roost).not.toHaveAttribute('data-roost');
    await press('Wait for VRRP');
    await expect(dialog).toContainText('Check your prediction');
    await expect(dialog).toContainText('show vrrp brief');
    await expect(roost).toHaveAttribute('data-roost', 'false');
    await press('Try the station again');
    await choose('vrrp', '0000.5e00.011e');
    await expect(roost).toHaveAttribute('data-roost', 'false');
    await press('Wait for VRRP');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(roost).toHaveAttribute('data-roost', 'true');
    await leave();
    await press('Use GLBP llamas');
    await choose('avg', 'A');
    await choose('first', '0007.b400.0101');
    await choose('second', '0007.b400.0102');
    await press('Send both requests');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(roost).toHaveAttribute('data-roost', 'true');
    await leave();
    await press('Use ARP Seal');
    await choose('host', 'Lantern');
    await choose('fault', 'stale-physical-pin');
    await press('Test the pinned host');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(dialog).toContainText('0200.0000.3002');
    await leave();
    await press('Use Henry');
    await choose('without', 'Harriet');
    await press('Return without preemption');
    await expect(dialog).toContainText('Prediction confirmed');
    await leave();
    assert.deepEqual((await report()).rows, []);
  }
  async function gate(wrong = false) {
    await press('Use X2 loan cart');
    if (keyboard) {
      await tabTo(dialog.getByText('Read command cards', { exact: true }).first());
      await key('Enter');
      const cards = dialog.getByRole('table', { name: /VRF default/ });
      await expect(cards).toContainText('show standby brief');
      await expect(cards).toContainText('show ip arp');
      await expect(cards).toContainText('show mac address-table');
      await key('Enter');
    }
    await choose('takeover', 'Harriet');
    if (keyboard && !wrong) {
      await leave();
      await press('Use X2 loan cart');
      await expect(dialog.locator('input[name=takeover][value=Harriet]')).toBeChecked();
    }
    await choose('virtualMac', '0000.0c07.ac1e');
    await press('Let Henry sleep');
    await press('Step to the last millisecond');
    await expect(dialog).toContainText('9,999 ms');
    await expect(dialog.getByRole('table', { name: /two books/ })).not.toContainText('10,000 ms · Harriet');
    await press('Inspect the takeover');
    await expect(dialog).toContainText('p1 → p2');
    await expect(dialog).toContainText('0 requests');
    const books = dialog.getByRole('table', { name: /two books/ });
    const proof = async (i, role, port) => {
      const row = books.getByRole('row').nth(i);
      await expect(row.getByRole('rowheader')).toContainText(role);
      await expect(row.getByRole('cell')).toHaveText(['0000.0c07.ac1e → ' + port,
        'Seal · 10.30.0.1 → 0000.0c07.ac1e Lantern · 10.30.0.1 → 0000.0c07.ac1e']);
    };
    await proof(1, 'Henry', 'p1');
    await proof(2, 'Harriet', 'p2');
    await fit(dialog);
    if (keyboard && !wrong) { await shot('takeover'); await scan(); }
    await press('Wake Henry at 12,500 ms');
    await press('Inspect at 33,000 ms');
    await expect(dialog).toContainText('p2 → p1');
    await proof(3, 'Henry', 'p1');
    await choose('hostMapping', 'unchanged');
    await choose('hostArpRequired', wrong ? 'yes' : 'no');
    await choose('switch', 'p1-to-p2');
    await choose('cause', 'gratuitous-frame-source');
    await choose('afterReturn', 'Henry');
    assert.deepEqual((await report()).proofs, {});
    await press('Explain the change');
    await fit(dialog);
    if (wrong) {
      await expect(dialog).toContainText('Check your prediction');
      assert.deepEqual((await report()).rows, []);
      await shot('failure');
      await press('Start a fresh attempt');
      await expect(stage).toContainText('Attempt 2');
      return;
    }
    await expect(dialog).toContainText('O03 and X2 verified');
    const result = await report();
    assert.equal(result.rows.length, 3);
    assert.deepEqual(result.proofs, { 'spec007:X2': result.rows[1].id, 'spec007:O03': result.rows[2].id });
    if (keyboard) {
      await expect(dialog).toContainText('Attempt 1 · stale');
      await press('Replay');
      await press('Next reading');
      await press('Skip to last');
      assert.deepEqual(await report(), result);
    }
    await leave();
    await expect(button('Use X2 loan cart')).toBeFocused();
    await press('Use X2 loan cart');
    assert.deepEqual(await report(), result);
    await leave();
  }
  try {
    await page.goto(url.href);
    await expect(stage).toContainText('The King Is Sleeping');
    if (keyboard) {
      await checkToolbar(page, engine);
      await scan();
      for (const [label, words] of [['Inventory', 'two books'], ['Notebook', 'current attempt'],
        ['Compendium', 'Harriet'], ['Party', 'ARP Seal']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
      await press(/^Scene/);
      await expect(dialog).toContainText('Look at X2 loan cart');
      await key('Escape');
      await press(/^Evidence/);
      await expect(dialog).toContainText('Harriet catches');
      await key('Escape');
      assert.deepEqual((await report()).rows, []);
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox', { name: 'Text size' }).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await targets();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Harriet');
      await expect(dialog).toContainText('Henry');
      await press('Skip to last');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to ARP Seal');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) await gate(true);
    await gate();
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
