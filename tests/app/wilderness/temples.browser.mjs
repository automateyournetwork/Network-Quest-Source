// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-temples-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'temples', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/temples-browser-entry.mjs';";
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
          hidden.push(name);
        }
      }
      return hidden;
    });
    assert.deepEqual(covered,[], 'Walk stop under a label');
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Isidora');
  async function empty() {
    const result = await report();
    assert.equal(result.installs, 2);
    assert.equal(result.proof, undefined);
    assert.deepEqual(result.rows, []);
  }
  async function stations() {
    await press('Use Iron City tray');
    await expect(dialog).toContainText('fe fe 03');
    await expect(dialog).toContainText('3b 17 8e bc');
    const bytes = dialog.getByText('Inspect field offsets, payload and wire bytes', { exact: true });
    if (keyboard) { await tabTo(bytes); await key('Enter'); } else await bytes.tap();
    await expect(dialog.getByRole('table',{ name: 'Hello contents' })).toContainText('192.0.2.12');
    await expect(dialog.getByRole('table', { name: 'Wire inspection' })).toContainText('01 80 c2 00 00 14');
    await fit(dialog);
    await leave();
    await press('Use rubbing press');
    await expect(dialog).toContainText('03 49 00 01');
    await expect(dialog).toContainText('c0 00 02 0c');
    if (keyboard) { await scan(); await shot('practice'); }
    for (const wrong of ['size','capability','interface',null]) {
      await choose('area', wrong === 'size' ? 'size' : 'area');
      await choose('protocol', wrong === 'capability' ? 'header' : 'ipv4');
      await choose('address', wrong === 'interface' ? 'peer' : 'local');
      await press('Lift the rubbing');
      await expect(dialog).toContainText(wrong ? 'Check the rubbing' : 'Tablet complete');
      await expect(dialog).toContainText('192.0.2.12');
      await expect(dialog).toContainText('49.0001');
      await fit(dialog);
      if (wrong) await press('Try again');
    }
    await leave();
    await press('Use DIS sundial');
    await expect(dialog).toContainText('Brine');
    await press('Bring in Cinder');
    await expect(dialog).toContainText('Cinder');
    await press('Bring in Dune');
    await expect(dialog).toContainText('Dune');
    await expect(dialog).toContainText('no backup');
    await press('Let Cinder leave');
    await expect(dialog).toContainText('Brine wins the new L1');
    await press('Rewind the sundial');
    await expect(dialog).toContainText('Brine and Ash tie');
    await fit(dialog);
    await leave();
    await press('Use deep carving chisel');
    await expect(dialog).toContainText('63');
    await expect(dialog).toContainText('ffffff');
    await leave();
    await press('Use Sphinx');
    await expect(dialog).toContainText('Gate');
    await leave();
    await empty();
  }
  async function playToDecision(wrong) {
    await open();
    if (keyboard) {
      await tabTo(button('Lift the link carving'));
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
    } else await press('Lift the link carving');
    await expect(dialog).toContainText('Iron City');
    await expect(dialog).toContainText('00 2d');
    await expect(dialog).toContainText('fe fe 03');
    await expect(dialog).toContainText('IS-IS LAN Hello');
    await expect(dialog).toContainText('3b 17 8e bc');
    await fit(dialog);
    if (keyboard && !wrong) {
      await expect(dialog).toContainText('Attempt 1 · stale');
      await shot('frame');
      await scan();
    }
    await choose('afi','private');
    await choose('area','full');
    await choose('system',touch ? '192168001001' : '1921.6800.1001');
    if (keyboard && !wrong) {
      await leave();
      await expect(button('Use Isidora')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=system][value="1921.6800.1001"]')).toBeChecked();
    }
    await choose('selector','00');
    await choose('frame',touch ? 'stack' : 'llc');
    await press('Fit the inscription');
    await expect(dialog).toContainText('1921.6800.1004');
    await expect(dialog.getByRole('table',{ name: /show isis neighbors/ })).toHaveCount(0);
    await choose('l1', touch ? 'Gate Reed' : 'Reed Gate');
    await choose('l2','Gate East West');
    for (const [index, label] of ['Open the twin crown gate','Lower the east branch','Lower the west branch'].entries()) {
      await choose('att',index === 2 && !wrong ? 'clear' : 'set');
      await choose('via',index === 2 ? 'Gate' : 'Sphinx');
      await press(label);
      const card = dialog.getByRole('table', { name: /show isis neighbors/ });
      await expect(card).toContainText('Gate');
      if (index > 0) await expect(card).not.toContainText('East');
      if (index === 2) await expect(card).not.toContainText('West');
      else await expect(card).toContainText('West');
      await fit(dialog);
    }
    await expect(dialog).toContainText('Gate · 12');
    if (keyboard && !wrong) {
      await shot('comparison');
      await leave();
      await shot('lowered');
      await expect(stage.locator('.letter')).toBeVisible();
      await press('Use Sphinx');
      await press('Next reading');
      await expect(dialog).toContainText('10 s');
      await press('Skip to last');
      await expect(dialog).toContainText('20 s');
      await press('Replay');
      await leave();
      await open();
    }
    await empty();
  }
  const accord = width === 1440 || width === 320 ? 'DUAL' : keyboard ? 'Link-State' : null;
  try {
    const target = new URL(url.href);
    if (accord) target.searchParams.set('accord',accord);
    await page.goto(target.href);
    await expect(stage).toContainText('The Twin Crown Gate');
    await expect(stage).toContainText(accord === 'Link-State' ? 'IS-IS core' : 'IS-IS field lesson');
    assert.equal((await report()).accord,accord);
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label, words] of [['Inventory','rubbing press'],['Notebook','stale attempts'],
        ['Compendium','system ID'],['Party','local neighbour'],['Scene','Look at Isidora'],['Evidence','Isidora']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox', { name: 'Text size' }).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await expect(button('Look at Isidora')).toBeInViewport({ ratio: .95 });
    await targets();
    if (width >= 1280 && scale === 100) {
      await travellers();
      await verb('Walk');
      for (const name of ['Sphinx','Isidora','Iron City tray','DIS sundial','deep carving chisel','rubbing press']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Isidora');
    await expect(dialog).toContainText('49.0001.1921.6800.1001.00');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Isidora');
      await press('Skip to last');
      await expect(dialog).toContainText('system ID');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to rubbing press');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) {
      await playToDecision(true);
      await press('Send the route to Reed');
      await expect(dialog).toContainText('Check your prediction');
      await expect(dialog).toContainText('same area');
      await shot('failure');
      await empty();
      await press('Start a fresh attempt');
      await expect(stage).toContainText('Attempt 2');
    }
    await playToDecision(false);
    const retired = width === 1280 && scale === 200;
    if (retired) await page.evaluate(() => window.retire());
    await press('Send the route to Reed');
    if (retired) {
      await expect(dialog).toHaveCount(0);
      await empty();
    } else {
      await expect(dialog).toContainText('O12 verified');
      await fit(dialog);
      if (keyboard) await scan();
      await shot('proof');
      const result = await report();
      assert.equal(result.installs,3);
      assert.equal(result.accord,accord);
      assert.equal(result.proof,result.rows[0].id);
      assert.equal(result.rows[0].attempt,keyboard ? 2 : 1);
      assert.deepEqual(result.rows[0].fields,{ net: '49.0001.1921.6800.1001.00', l1:['Reed','Gate'],
        l2:['Gate','East','West'], attached:[true,true,false], frame:'802.3-LLC', ipHeader:false });
      await leave();
      await expect(button('Use Isidora')).toBeFocused();
      await expect(stage.locator('.letter')).toBeHidden();
      if (keyboard) await shot('released');
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O12 verified');
      await open();
      await expect(dialog).toContainText('Retained');
      await expect(dialog.getByRole('radio')).toHaveCount(0);
      await leave();
      assert.deepEqual(await report(),result);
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
