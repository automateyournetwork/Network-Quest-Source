// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-bridge-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'bridge', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/bridge-browser-entry.mjs';";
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
  try {
    await page.goto(url.href);
    await expect(stage).toContainText('The Three-Layer Disaster');
    if (keyboard) {
      await checkToolbar(page, engine);
      await scan();
      for (const [label, words] of [['Inventory', 'receive meter'], ['Notebook', 'current readings'],
        ['Compendium', 'Deputy DAI'], ['Party', 'ARP Seal']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
      await press(/^Scene/);
      await expect(page.getByText('Look at X1 loan station', { exact: true }).last()).toBeVisible();
      await key('Escape');
      await press(/^Evidence/);
      await key('Escape');
      assert.deepEqual((await report()).rows, []);
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox', { name: 'Text size' }).selectOption('200');
      await key('Escape');
    }
    await expect(button('Look at X1 loan station')).toBeInViewport();
    await shot('opening');
    await targets();
    await press('Look at X1 loan station');
    await expect(dialog).toContainText('-15 dBm');
    await expect(dialog).toContainText('no carrier');
    await expect(button('Restore the fiber')).toHaveCount(0);
    await fit(dialog);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to ARP Seal');
      await expect(dialog).toContainText('VLAN 40');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Barry');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) await scan();
    }
    await verb('Use');
    if (keyboard || width === 320) {
      // The room repeats only the decision the casebook has just printed.
      const bridge = stage.locator('.nq-bridge'), decided = v => expect(bridge).toHaveAttribute('data-exception', v);
      await press('Use Deputy DAI');
      await expect(bridge).not.toHaveAttribute('data-exception');
      await press('Blame the bridge');
      await expect(dialog).toContainText('static host');
      await decided('drop');
      await press('Try an approved binding');
      await expect(dialog).toContainText('permitted');
      await decided('permit');
      await press('Try an exact ARP ACL');
      await expect(dialog).toContainText('unrelated to the outage');
      await decided('permit');
      await fit(dialog);
      if (keyboard) await scan();
      await leave();
      await press('Use lease cabinet');
      await press('6,420 s and 3,600 s');
      await expect(dialog).toContainText('remaining');
      await press('120 min and 60 min');
      await expect(dialog).toContainText('Same mask');
      await fit(dialog);
      await leave();
      assert.deepEqual((await report()).rows, []);
    }
    await press('Use X1 loan station');
    const fiber = 'Restore the fiber', trunk = 'Allow VLAN 40', helper = 'Set the DHCP helper';
    const order = keyboard ? [helper,trunk,fiber] : touch ? [trunk,fiber,helper] : [fiber,trunk,helper];
    for (const [i, repair] of order.entries()) {
      await press(repair);
      await expect(dialog).toContainText('Revision ' + (i+1));
      await expect(dialog).toContainText('0 of 3');
      await expect(button(repair)).toHaveCount(0);
      if (i === 0) {
        await press('Check power and carrier');
        if (repair === fiber) {
          await expect(dialog).toContainText('VLAN 10');
          await press('Check trunk and MACs');
          await expect(dialog).toContainText('drops tagged 40');
        } else await expect(dialog).toContainText('no carrier');
        await press('Report restored service');
        await expect(dialog).toContainText('Try again');
        await shot('failure');
        await press('Try again');
        await expect(dialog).toContainText('Attempt 2');
        await expect(dialog).toContainText('stale');
      }
      if (i === 1 && !keyboard) {
        await press('Check power and carrier');
        await press('Check trunk and MACs');
        await press('Check routes and DHCP');
        await expect(dialog).toContainText('old lease');
        await expect(dialog).toContainText('no helper');
      }
      await fit(dialog);
    }
    await leave();
    await expect(button('Use X1 loan station')).toBeFocused();
    assert.deepEqual((await report()).rows, []);
    await press('Use X1 loan station');
    await expect(dialog).not.toContainText('10.40.0.31');
    if (keyboard) {
      await tabTo(button('Check power and carrier'));
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      await expect(dialog).toContainText('1 of 3');
    } else await press('Check power and carrier');
    await expect(dialog).toContainText('-12 dBm');
    await press('Check trunk and MACs');
    await expect(dialog).toContainText('show interfaces trunk');
    await expect(dialog).toContainText('show mac address-table');
    await expect(dialog).not.toContainText('10.40.0.31');
    await press('Check routes and DHCP');
    for (const phrase of ['show ip interface brief','show ip route','show ip ospf neighbor','show ip dhcp binding',
      'FULL/DR','giaddr 10.40.0.1','10.40.0.0/24','DISCOVER','OFFER','REQUEST','ACK','10.40.0.31']) {
      await expect(dialog).toContainText(phrase);
    }
    await expect(dialog).toContainText('3 of 3');
    await fit(dialog);
    await shot('proof');
    const ledger = dialog.locator('summary').filter({ hasText: 'X1 loan instruments' });
    if (keyboard) { await tabTo(ledger); await key('Enter'); }
    else if (touch) await ledger.tap();
    else await ledger.click();
    await expect(dialog).toContainText('3600000 ms');
    await expect(dialog).toContainText('native VLAN 99');
    await fit(dialog);
    if (keyboard) await scan();
    if (width === 320) {
      await page.evaluate(() => window.retire());
      await press('Report restored service');
      await expect(page.locator('.nq-shell-status')).toContainText('No report was filed');
      assert.deepEqual((await report()).rows, []);
    } else {
      await press('Report restored service');
      await expect(dialog).toContainText('X1 and O04 verified');
      const earned = await report();
      assert.equal(earned.rows.length, 5);
      assert.deepEqual(earned.proofs, { 'spec007:X1': earned.rows[3].id, 'spec007:O04': earned.rows[4].id });
      assert.ok(earned.rows.every(r => r.attempt === 2 && r.configurationRevision === 3));
      await leave();
      await press('Use X1 loan station');
      await expect(button('Report restored service')).toHaveCount(0);
      await expect(dialog).toContainText('X1 and O04 verified');
      await leave();
      await press('Use Deputy DAI');
      await press('Recheck after repairs');
      await expect(dialog).toContainText('still drops');
      await expect(stage.locator('.nq-bridge')).toHaveAttribute('data-exception', 'drop');
      assert.deepEqual(await report(), earned);
      await leave();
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
