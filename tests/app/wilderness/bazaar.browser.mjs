// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-bazaar-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'bazaar', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/bazaar-browser-entry.mjs';";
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
    assert.deepEqual(results, [5, []]);
  }
  async function travellers() {
    const covered = await stage.evaluate(scene => {
      const buttons = [...scene.querySelectorAll('button')].map(b => b.getBoundingClientRect());
      const hidden = [];
      for (const name of ['apprentice','photon']) {
        const r = scene.querySelector('.travellers .' + name).getBoundingClientRect();
        if (r.width < 1 || buttons.some(b => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top)) {
          hidden.push([name, scene.querySelector('.nq-bazaar').dataset.stop]);
        }
      }
      return hidden;
    });
    assert.deepEqual(covered,[], 'Walk stop under a label');
  }
  async function awnings(joined) {
    // Measure at the two tips of the brass hems. Browsers differ on
    // whether the bounding box of a <use> includes its curved trim.
    const gap = await stage.evaluate(node => {
      const tip = role => new DOMPoint(531,143).matrixTransform(node.querySelector(role).getScreenCTM()).x;
      return tip('.east-silk') - tip('.west-silk');
    });
    assert.ok(joined ? Math.abs(gap) < 1 : gap > 100, 'Gap between awnings ' + gap);
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Baron von BGP');
  const accord = width === 1440 || width === 320 ? 'DUAL' : keyboard ? 'Link-State' : null;
  const installs = accord ? 4 : 2;
  async function empty() {
    const result = await report();
    assert.equal(result.installs, installs);
    assert.equal(result.proof, undefined);
    assert.deepEqual(result.rows, []);
  }
  async function stations() {
    await press('Use Porter');
    await expect(dialog).toContainText('Layer 4 teaser');
    await expect(dialog).toContainText('unscored');
    await press('Next reading');
    await press('Skip to last');
    await press('Replay');
    await leave();
    await press('Use sand bowls');
    await expect(dialog).toContainText('RFC 4271');
    await expect(dialog).toContainText('Cisco IOS XE');
    for (const pair of ['60','30']) {
      await choose('timers',pair);
      await press('Tip the sand bowls');
      await expect(dialog).toContainText(pair === '60' ? 'Try the smaller' : 'Timers matched');
      await expect(dialog).toContainText('90 s');
      await fit(dialog);
      if (pair === '60') await press('Try again');
    }
    await leave();
    await press('Use multihop kite');
    for (const [path, answer] of [['direct','yes'],['off','no'],['multi','yes']]) {
      await choose('route',path);
      await choose('eligible',answer);
      await press('Check the road');
      await expect(dialog).toContainText('Prediction matched');
      await expect(dialog).toContainText(path === 'off' ? 'off-link' : 'TTL at peer 1');
      if (path !== 'multi') await press('Try again');
    }
    await leave();
    await press('Use Phoenix');
    await expect(dialog).toContainText('Border Guardian Phoenix');
    for (const [loss,after] of [['Connect','Idle'],['OpenSent','Active']]) {
      await choose('loss',loss);
      await choose('after',after);
      await press('Test a lost connection');
      await expect(dialog).toContainText('Prediction matched');
      await expect(dialog).toContainText(after);
      await expect(dialog).toContainText(loss === 'OpenSent' ? '122 s' : '5 s');
      if (loss === 'Connect') await press('Try again');
    }
    await shot('practice');
    await leave();
    await empty();
  }
  async function playToDecision(wrong) {
    await open();
    if (keyboard) {
      await tabTo(button('Inspect the failed opening'));
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
    } else await press('Inspect the failed opening');
    await expect(dialog).toContainText('Layer 4 teaser');
    await expect(dialog).toContainText('NOTIFICATION');
    await expect(dialog).toContainText('Bad Peer AS');
    await expect(dialog).toContainText('64496');
    await expect(dialog.getByRole('table',{name:/show ip bgp summary/})).toContainText('Idle');
    await fit(dialog);
    if (keyboard && !wrong) {
      await expect(dialog).toContainText('Attempt 1 · stale');
      await shot('reset');
      await scan();
    }
    await choose('fault','B-expects-wrong-AS');
    if (keyboard && !wrong) {
      await leave();
      await expect(button('Use Baron von BGP')).toBeFocused();
      await expect(stage.locator('.clapper')).toBeVisible();
      await shot('clapper');
      await open();
      await expect(dialog.locator('input[name=fault][value="B-expects-wrong-AS"]')).toBeChecked();
    }
    await choose('end','Idle');
    await press('Explain the reset');
    await choose('as',touch ? 'passport' : '64496');
    await choose('end','Established');
    await press('Amend the register');
    await expect(dialog).toContainText('KEEPALIVE');
    await expect(dialog).toContainText('UPDATE');
    await expect(dialog).toContainText('Established');
    await fit(dialog);
    if (keyboard && !wrong) {
      await shot('update');
      await leave();
      await expect(stage).toContainText('Established');
      await awnings(true);
      await expect(stage.locator('.grille')).toBeVisible();
      await expect(stage.locator('.clapper')).toBeHidden();
      await shot('joined');
      await press('Use Phoenix');
      await press('Next reading');
      await press('Skip to last');
      await expect(dialog).toContainText('9 s');
      await press('Replay');
      await leave();
      await open();
    }
    await choose('address','192.0.2.2');
    await choose('use','no');
    await press('Send the route inland');
    await expect(dialog.getByRole('table',{name:/show ip bgp · I/})).toContainText('unreachable');
    await choose('fix',touch ? 'igp' : 'self');
    await choose('use','yes');
    await press('Check the new next hop');
    await expect(dialog.getByRole('table',{name:/show ip bgp · I/}).first()).toContainText(touch ? '192.0.2.2' : '203.0.113.1');
    await expect(dialog).toContainText('64497 64496 64498');
    await choose('loop',wrong ? 'yes' : 'no');
    await press('Check the second offer');
    if (!wrong) await expect(dialog).toContainText('rejected');
    await fit(dialog);
    await empty();
  }
  try {
    const target = new URL(url.href);
    if (accord) target.searchParams.set('accord',accord);
    await page.goto(target.href);
    await expect(stage).toContainText('International Relations');
    assert.equal((await report()).accord,accord);
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','Passport'],['Notebook','next hop'],['Compendium','autonomous system'],
        ['Party','Phoenix'],['Scene','Look at Baron von BGP'],['Evidence','Baron von BGP']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await expect(button('Look at Baron von BGP')).toBeInViewport({ ratio:.95 });
    await targets();
    if (width >= 1280 && scale === 100) {
      await awnings(false);
      await travellers();
      await verb('Walk');
      for (const name of ['Baron von BGP','Phoenix','Porter','sand bowls','multihop kite']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Baron von BGP');
    await expect(dialog).toContainText('64498');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Phoenix');
      await press('Skip to last');
      await expect(dialog).toContainText('Parliament');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to multihop kite');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) {
      await playToDecision(true);
      await expect(dialog).toContainText('Check your prediction');
      await expect(dialog).toContainText('local AS');
      await shot('failure');
      await empty();
      await press('Start a fresh attempt');
      await expect(stage).toContainText('Attempt 2');
    }
    await playToDecision(false);
    const retired = width === 1280 && scale === 200;
    if (retired) await page.evaluate(() => window.retire());
    await press('Open the Bazaar');
    if (retired) {
      await expect(dialog).toHaveCount(0);
      await empty();
    } else {
      await expect(dialog).toContainText('O13 verified');
      await fit(dialog);
      if (keyboard) await scan();
      await shot('proof');
      const result = await report();
      assert.equal(result.installs,installs + 1);
      assert.equal(result.accord,accord);
      assert.equal(result.proof,result.rows[0].id);
      assert.equal(result.rows[0].attempt,keyboard ? 2 : 1);
      assert.deepEqual(result.rows[0].fields,{ remoteAs:64496,state:'Established',nextHop:touch ? 'igp' : 'self',loop:'reject' });
      await leave();
      await expect(button('Use Baron von BGP')).toBeFocused();
      await expect(stage.locator('.grille')).toBeHidden();
      if (width >= 1280) { await awnings(true); await shot('opened'); }
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O13 verified');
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
