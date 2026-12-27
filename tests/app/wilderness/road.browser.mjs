// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-road-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'road', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/road-browser-entry.mjs';";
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
  const spare = keyboard || width === 390;
  const letter = dialog.locator('.nq-dispatch');
  async function checkLetter(proof) {
    await expect(letter).toHaveCount(spare ? 1 : 0);
    if (!spare) return;
    await expect(letter.getByRole('heading')).toHaveText('The Spare Road');
    await expect(letter).toContainText('IC-E1 · Original letter filed at C12');
    await expect(letter).toContainText('local resilience only');
    await expect(letter).toContainText('Iron City now · The IC-E1 handover is filed');
    await expect(letter).toContainText(proof ? 'The probe caught the loss' : 'Cut the distant bridge');
    const record = letter.getByText('Dispatch record', { exact: true });
    if (keyboard) {
      await tabTo(record);
      await key('Enter');
    } else await record.tap();
    await expect(letter.getByText('O06 · ' + (proof ?? 'Fieldwork outstanding'), { exact: true })).toBeVisible();
    await expect(letter.getByText(/^C12 receipt · /)).toBeVisible();
    await fit(dialog);
    if (keyboard) await scan();
    await shot(proof ? 'receipt' : 'briefing');
  }
  const pin = width >= 1280 && scale === 100 ? 'host' : 'policy';
  const open = () => press('Use drawbridge');
  const unearned = async () => {
    const result = await report();
    assert.equal(result.installs, 1);
    assert.equal(result.proof, undefined);
    assert.deepEqual(result.rows, []);
  };
  async function stations() {
    await press('Use Biff');
    await choose('deadline', '301');
    await press('Compare the two breaks');
    await expect(dialog).toContainText('Check your prediction');
    await press('Try again');
    await choose('deadline', '300');
    await press('Compare the two breaks');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(dialog).toContainText('299 ms');
    await expect(dialog).toContainText('300 ms');
    await fit(dialog);
    await leave();
    await press('Use Sir Static');
    await choose('backup', 'B1');
    await choose('standby', 'none');
    await press('Try the distance');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(dialog).toContainText('203.0.113.18');
    await press('Try again');
    await choose('backup', 'B10');
    await choose('standby', 'backup');
    await press('Try the distance');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(dialog.getByRole('table')).not.toContainText('203.0.113.18');
    await leave();
    await press('Use Black Hole');
    await choose('covered', 'C');
    await choose('hole', 'N');
    await press('Send both samples');
    await expect(dialog).toContainText('Prediction confirmed');
    await leave();
    await press('Use X8 loan wheel');
    await choose('fits', 'no');
    await press('Test 1,493 bytes');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(dialog).toContainText('1,492');
    await leave();
    await unearned();
  }
  async function cut(wrong = false) {
    await open();
    await choose('pin', pin);
    if (keyboard && !wrong) {
      await leave();
      await expect(button('Use drawbridge')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=pin][value=host]')).toBeChecked();
    }
    await press('Test the intact road');
    await expect(dialog).toContainText('60 ms');
    await press('Break the distant bridge');
    await expect(dialog).toContainText('1,200 ms');
    await expect(dialog).toContainText('BFD stays up');
    if (spare) {
      await expect(dialog).toContainText('Root Bailiff');
      await choose('detector', wrong ? 'single-hop-bfd' : 'primary-echo');
      await press('Send the observation');
    } else await expect(dialog).not.toContainText('Root Bailiff');
    if (wrong) {
      await expect(dialog).toContainText('Check your prediction');
      await shot('failure');
      await unearned();
      await press('Start a fresh attempt');
      await expect(stage).toContainText('Attempt 2');
    }
  }
  try {
    await page.goto(url.href + (spare ? '?span' : ''));
    await expect(stage).toContainText('The Road That Never Changes');
    if (keyboard) {
      await checkToolbar(page, engine);
      await scan();
      for (const [label, text] of [['Inventory','tether reel'],['Notebook','stale attempts'],
        ['Compendium','Biff'],['Party','Black Hole'],['Scene','Look at drawbridge'],['Evidence','Bailiff']]) {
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
    await targets();
    await press('Look at drawbridge');
    await checkLetter();
    await expect(dialog).toContainText('198.51.100.254');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Biff');
      await press('Skip to last');
      await expect(dialog).toContainText('independently');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Black Hole');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) await cut(true);
    await cut();
    await choose('share', 'no');
    await press('Attach Track 1');
    await expect(dialog).toContainText('2,200 ms');
    await expect(dialog).toContainText('2,240 ms');
    await fit(dialog);
    if (keyboard) {
      await expect(dialog).toContainText('Attempt 1 · stale');
      await scan();
      await shot('detour');
      await tabTo(dialog.getByText('Show installed routes', { exact: true }));
      await key('Enter');
      const card = dialog.getByRole('table', { name: /show ip route/ });
      await expect(card).toContainText('203.0.113.18');
      await expect(card).toContainText('198.51.100.254/32');
      await key('Enter');
      await press('Replay');
      await press('Next reading');
      await press('Skip to last');
      await leave();
      await shot('cut');
      await open();
    }
    await choose('primary', 'unverified');
    await press('Repair the bridge');
    await expect(dialog).toContainText('3,019 ms');
    await expect(dialog).not.toContainText('3,020 ms');
    await choose('installed', 'B10');
    await press('Wait for the probe');
    await expect(dialog).toContainText('3,020 ms');
    await expect(dialog).toContainText('3,120 ms');
    await press('Lift the Null0 stone');
    await expect(dialog).toContainText('3 → 2 → 1 → 0');
    await press('Restore Null0 and test both addresses');
    await expect(dialog).toContainText('10.20.0.254');
    await fit(dialog);
    await choose('before', 'Primary');
    await choose('detour', 'Spare');
    await choose('restored', 'Primary');
    await choose('child', 'deliver');
    await choose('unused', 'discard');
    await unearned();
    if (width === 1280 && scale === 200) await page.evaluate(() => window.retire());
    await press('File the road report');
    if (width === 1280 && scale === 200) {
      await expect(dialog).toHaveCount(0);
      await unearned();
    } else {
      await expect(dialog).toContainText('O06 verified');
      await expect(dialog).toContainText('Keeper of the Gaps');
      await fit(dialog);
      await shot('redemption');
      const result = await report();
      assert.equal(result.installs, 2);
      assert.equal(result.proof, result.rows[0].id);
      assert.equal(result.rows[0].fields.spareRoad, spare);
      assert.equal(result.rows[0].fields.recoveryMs, 3120);
      await checkLetter(result.proof);
      await leave();
      await expect(button('Use drawbridge')).toBeFocused();
      if (keyboard) await shot('keeper');
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O06 verified');
      await open();
      await expect(dialog).toContainText('3,120 ms');
      if (spare) await expect(letter).toContainText('O06 · ' + result.proof);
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
