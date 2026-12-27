// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-pass-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'pass', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/pass-browser-entry.mjs';";
  } }] };

async function play(browser, url, width, height, scale) {
  const engine = browser.browserType().name();
  const keyboard = width === 1280 && scale === 100, touch = width < 500;
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  page.setDefaultTimeout(10000);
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
  async function travellers() {
    const covered = await stage.evaluate(scene => {
      const buttons = [...scene.querySelectorAll('button')].map(b => b.getBoundingClientRect());
      const hidden = [];
      for (const name of ['apprentice','photon']) {
        const r = scene.querySelector('.travellers .' + name).getBoundingClientRect();
        if (r.width < 1 || buttons.some(b => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top)) {
          hidden.push(name + ' at ' + scene.querySelector('.nq-pass').dataset.stop);
        }
      }
      return hidden;
    });
    assert.deepEqual(covered,[], 'Walk stop under a label');
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Eddie');
  const accord = width === 390 ? null : width === 1440 || width === 320 ? 'Link-State' : 'DUAL';
  const dual = accord === 'DUAL', retired = width === 1280 && scale === 200;
  async function empty() {
    const result = await report();
    assert.equal(result.installs,accord ? 4 : 2);
    assert.equal(result.proof,undefined);
    assert.deepEqual(result.rows,[]);
  }
  async function stations() {
    await press('Use compass');
    await expect(dialog).toContainText('30 ≥ 30');
    await expect(dialog).toContainText('61');
    await fit(dialog);
    await leave();
    await press('Use abacus');
    await expect(dialog).toContainText('64-bit');
    for (const value of ['10240','parts']) {
      await choose('metric',value);
      await press('Weigh the route');
      await expect(dialog).toContainText(value === 'parts' ? 'Classic metric confirmed' : 'Check your units');
      await expect(dialog).toContainText('2,560 + 768 = 3,328');
      if (value !== 'parts') await press('Try again');
    }
    await fit(dialog);
    await leave();
    await press('Use Query');
    for (const [reply,state,expected] of [['soon','passive-without-query','Check the reply'],
        ['soon','passive-after-reply','FD 45'],['lost','withdrawn','withdrawn'],
        ['late','passive-after-reply','150 s'],['pending','active','180 s'],['silent','sia','182 s']]) {
      await choose('reply',reply);
      await choose('state',state);
      await press('Send the query');
      await expect(dialog).toContainText(expected);
      if (state !== 'passive-without-query') await expect(dialog).toContainText('Prediction confirmed');
      if (state === 'sia' && keyboard) { await scan(); await shot('query'); }
      await fit(dialog);
      await press('Try another reply');
    }
    await leave();
    await press('Use SIA');
    await press('Skip to last');
    await expect(dialog).toContainText('182 s');
    await expect(dialog).toContainText('stuck in active');
    await press('Replay');
    await expect(dialog.getByRole('status')).toContainText('0 s');
    await leave();
    await empty();
  }
  async function trial(wrong = false) {
    await open();
    await expect(dialog).toContainText('show ip eigrp topology all-links');
    await expect(dialog).toContainText('illustrative');
    await fit(dialog);
    if (keyboard && wrong) { await scan(); await shot('forecast'); }
    if (keyboard && wrong) {
      const cards = dialog.getByText('Engineer view · IOS XE style · 0 s',{ exact:true });
      await tabTo(cards);
      await key('Enter');
      const normal = dialog.getByRole('table',{ name:/show ip eigrp topology ·/ });
      const all = dialog.getByRole('table',{ name:/show ip eigrp topology all-links/ });
      await expect(normal).toContainText('40 / 25');
      await expect(normal).not.toContainText('45 / 35');
      await expect(all).toContainText('45 / 35');
      await key('Enter');
    }
    await choose('X','successor');
    await choose('Y','feasible-backup');
    if (keyboard && !wrong) {
      await leave();
      await expect(button('Use Eddie')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=Y][value=feasible-backup]')).toBeChecked();
      await expect(dialog).toContainText('Attempt 1 · stale');
    }
    await choose('Z',wrong ? 'feasible-backup' : 'fails-feasibility');
    await choose('sharing','XY');
    await choose('via',wrong ? 'Z' : 'Y');
    await choose('query','no');
    if (keyboard) {
      await tabTo(button('Test variance 2'));
      await page.keyboard.down('Enter'); await page.keyboard.down('Enter'); await page.keyboard.up('Enter');
    } else await press('Test variance 2');
    await expect(dialog).toContainText('X and Y');
    await expect(dialog).toContainText('35 ≥ 30');
    await expect(dialog.locator('.nq-pass-trails .chosen')).toHaveCount(2);
    await expect(dialog.getByText(/Gi0\/1/).filter({ visible:true })).toHaveCount(0);
    await fit(dialog);
    await press('Lose X');
    await expect(dialog.locator('.nq-pass-trails .chosen')).toHaveText('R11 → Y · successor');
    await expect(dialog).toContainText('passive');
    await expect(dialog).toContainText('FD 30');
    await expect(dialog.getByRole('button',{ name:'File O11' })).toHaveCount(0);
    await press('Send the party');
    await expect(dialog.locator('.nq-pass-trails .chosen')).toHaveText('R11 → Y · packet');
    await expect(dialog).toContainText('192.0.2.6');
    await expect(dialog.getByText(/Gi0\/1/).filter({ visible:true })).toHaveCount(1);
    await fit(dialog);
    await empty();
  }
  async function repair(correct) {
    await choose('East',correct ? 'stub' : 'ordinary');
    await choose('West',correct ? 'stub' : 'ordinary');
    await choose('summary','on');
    await press('Test the boundary');
    await expect(dialog).toContainText('10.20.255.254');
    await expect(dialog).toContainText('Null0');
    await expect(dialog).toContainText(correct ? 'No spokes queried' : 'A summary alone');
    await fit(dialog);
    await empty();
  }
  try {
    const target = new URL(url.href);
    if (accord) target.searchParams.set('accord',accord);
    await page.goto(target.href);
    await expect(stage).toContainText('The Mountain Pass Collapse');
    assert.equal((await report()).accord,accord);
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','compass'],['Notebook','stale'],['Compendium','EIGRP'],
        ['Party','Photon'],['Scene','Look at Eddie'],['Evidence','Eddie']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{ name:'Text size' }).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await expect(button('Look at Eddie')).toBeInViewport({ ratio:.95 });
    await targets();
    if (width >= 1280 && scale === 100) {
      await travellers();
      await verb('Walk');
      for (const name of ['Eddie','hub','Query','SIA','compass','abacus']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Eddie');
    await expect(dialog).toContainText('198.51.100.0/24');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || touch) {
      await verb('Talk');
      await press('Talk to Eddie');
      await press('Skip to last');
      await expect(dialog).toContainText('pouch');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to compass');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    await press('Use hub');
    await expect(dialog).toContainText(dual ? 'DUAL Accord' : accord ? 'closed' : 'W09');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || !accord) await stations();
    if (!accord) {
      await open();
      await expect(dialog).toContainText('Unsigned');
      await expect(dialog).toContainText('W12');
      await expect(dialog.getByRole('radio')).toHaveCount(0);
      await shot('unsigned');
      await leave();
      await empty();
    } else {
      if (keyboard) {
        await trial(true);
        await expect(dialog).toContainText('Check your prediction');
        await shot('failure');
        await scan();
        await press('Retry the crossing');
        await leave();
      }
      await trial();
      if (dual) {
        await expect(dialog.getByRole('button',{ name:'File O11' })).toHaveCount(0);
        if (keyboard) {
          await leave();
          await shot('detour');
          await expect(stage.locator('.nq-pass')).toHaveAttribute('data-route','Y');
          await press('Use hub');
          await repair(false);
          await shot('hub-failure');
          await press('Retry the hub');
          await expect(dialog).toContainText('Attempt 2 · stale');
          await scan();
        }
        await repair(true);
      } else {
        await expect(dialog).toContainText('closed');
        await expect(dialog.getByRole('radio')).toHaveCount(0);
      }
      if (retired) await page.evaluate(() => window.retire());
      await press('File O11');
      if (retired) {
        await expect(dialog).toHaveCount(0);
        await expect(page.locator('.nq-shell-status')).toContainText('No proof');
        await empty();
      } else {
        await expect(dialog).toContainText('O11 verified');
        await fit(dialog);
        if (keyboard) await scan();
        await shot('proof');
        const result = await report();
        assert.equal(result.installs,5);
        assert.equal(result.accord,accord);
        assert.equal(result.rows.length,dual ? 2 : 1);
        assert.equal(result.proof,result.rows.at(-1).id);
        assert.equal(result.rows.at(-1).attempt,keyboard ? 3 : 1);
        assert.deepEqual(result.rows.at(-1).fields,{ fd:30,feasible:'Y',excluded:'Z',variance2:['X','Y'],afterLoss:'Y',queries:[] });
        if (dual) {
          assert.deepEqual(result.rows.at(-1).basisIds,[result.rows[0].id]);
          assert.deepEqual(result.rows[0].fields,{ spokes:['East','West'],summary:'10.20.0.0/16',gap:'Null0',queriesToStubs:[] });
        }
        await leave();
        await expect(button(keyboard ? 'Use hub' : 'Use Eddie')).toBeFocused();
        await shot('filed');
        await page.evaluate(() => window.revisit());
        await expect(stage).toContainText('O11 verified');
        await open();
        await expect(dialog).toContainText('Retained');
        await expect(dialog.getByRole('radio')).toHaveCount(0);
        await leave();
        assert.deepEqual(await report(),result);
      }
    }
    await page.evaluate(() => window.unmountRoom());
    assert.equal(await page.locator('.nq-room-mode').count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),width,height,scale,accord,'passed');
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
