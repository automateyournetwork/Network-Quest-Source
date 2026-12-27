// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-concert-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'concert', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/concert-browser-entry.mjs';";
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
    assert.deepEqual(covered,[], 'Walk stop under a label ' + await stage.locator('.nq-concert').getAttribute('data-stop'));
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Pimothy');
  const x5 = () => press('Use X5 harmonium');
  const city = keyboard || width === 390;
  async function empty() {
    const result = await report();
    assert.equal(result.installs,2);
    assert.deepEqual(result.rows,[]);
  }
  async function stations() {
    await press('Use backward baton');
    await choose('shared','east');
    await choose('source','north');
    await press('Raise the baton');
    await expect(dialog).toContainText('Check the incoming interfaces');
    await press('Practise again');
    await choose('shared','west');
    await choose('source','north');
    await press('Raise the baton');
    await expect(dialog).toContainText('Both trees matched');
    await fit(dialog);
    await leave();
    await press('Use Rupert');
    await expect(dialog).toContainText('show ip mroute');
    await expect(dialog).toContainText('TCP 639');
    await expect(dialog).toContainText('pines, stone');
    await press('Add downstream interest');
    await expect(dialog).toContainText('sends a join');
    await expect(dialog).toContainText('receipt is unknown');
    await press('Remove interest');
    await fit(dialog);
    await leave();
    await press('Use alias organ');
    await press('Press the bottom pedal');
    await expect(dialog).toContainText('32 groups');
    await expect(dialog).toContainText('239.129.1.1');
    await fit(dialog);
    await leave();
    await press('Use duet shells');
    await expect(dialog).toContainText('Source excluded');
    await press('Include both sources');
    await expect(dialog).toContainText('Other group');
    await expect(dialog.getByText('Delivered',{ exact:true })).toHaveCount(2);
    if (keyboard) { await scan(); await shot('shells'); }
    await press('Remove the subscription');
    await expect(dialog).toContainText('No subscription');
    await expect(dialog.getByText('Delivered',{ exact:true })).toHaveCount(0);
    await fit(dialog);
    await leave();
    await empty();
  }
  async function perform(wrong) {
    await open();
    await fit(dialog);
    await choose('song','01:00:5e:01:01:01');
    if (keyboard && !wrong) {
      await leave();
      await expect(button('Use Pimothy')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=song]:checked')).toHaveCount(1);
      await expect(dialog).toContainText('Score 1 · stale');
    }
    await choose('other','01:00:5e:01:01:01');
    await choose('count','32');
    await choose('ports','audience router');
    await press('Seat the audience');
    await expect(dialog).toContainText('reverse');
    await expect(dialog).toContainText('North, Rupert, Side');
    await fit(dialog);
    await choose('target','192.0.2.16');
    await choose('beat11','forward');
    await choose('beat12','drop');
    await press('Conduct the shared tree');
    await expect(dialog).toContainText('RPF drop');
    await expect(dialog).toContainText('show ip mroute');
    await expect(dialog).not.toContainText('14 ms · west');
    await choose('target','198.51.100.16');
    await choose('beat13','forward');
    await choose('beat14',wrong ? 'forward':'drop');
    await press('Switch to the source tree');
    await expect(dialog).toContainText('14 ms · west');
    await expect(dialog).toContainText('north required');
    await expect(dialog.getByRole('table',{name:/show ip mroute/})).toHaveCount(2);
    if (keyboard && !wrong) {
      await shot('comparison');
      await scan();
      await press('Next reading');
      await press('Skip to last');
      await press('Replay');
      await leave();
      await expect(stage.locator('.solo')).toBeVisible();
      await expect(stage.locator('.shared')).toBeHidden();
      await open();
    }
    await fit(dialog);
    if (width === 1280 && scale === 200) await page.evaluate(() => window.retire());
    await press('File the concert score');
    if (wrong) {
      await expect(dialog).toContainText('Check the score');
      await shot('failure');
      await empty();
      await press('Start a fresh score');
      await leave();
    }
  }
  async function runTicket() {
    await x5();
    await press('Read the silent clock');
    await expect(dialog).toContainText('260000 ms');
    await expect(dialog).toContainText('unregistered · out router');
    await expect(dialog).toContainText('239.129.1.1');
    await expect(dialog.locator('input[value=visit]')).toHaveCount(Number(city));
    await fit(dialog);
    if (keyboard) {
      await scan();
      await shot('expiry');
      await leave();
      await x5();
    }
    const test = async (remedy, listen) => {
      await choose('route',city ? 'visit':'loan');
      await choose('remedy',remedy);
      await choose('listen',listen);
      await press('Play a new copy');
      await expect(dialog).toContainText(city ? 'C03 visit':'W16 loan');
      await expect(dialog).toContainText('known · out audience, router');
      await fit(dialog);
    };
    const claim = async () => {
      await choose('count','32');
      for (const name of ['flood','local']) await choose(name,'audience monitor other router');
      await choose('claim','yes');
      await press('File X5');
    };
    if (keyboard) {
      await test('static','skip');
      await expect(dialog).toContainText('Receipt unknown');
      await claim();
      await expect(dialog).toContainText('listener was left unchecked');
      await shot('unverified');
      await empty();
      await press('Retry X5');
      await press('Read the silent clock');
      await test('static','listen');
      await press('Change setup and retire readings');
      await expect(dialog).toContainText('revision 2 · stale');
      await press('Read the silent clock');
      await empty();
    }
    await test(city ? 'renew' : 'static','listen');
    await expect(dialog).toContainText('Audience received');
    await expect(dialog).toContainText(city ? '260009 ms' : '260008 ms');
    if (keyboard) { await shot('visit'); await scan(); }
    await claim();
    await expect(dialog).toContainText('X5 verified');
    await fit(dialog);
    if (width === 1440 || width === 320) await shot('loan');
    const result = await report();
    const row = result.rows.find(e => e.subjectId === 'spec007:X5');
    assert.equal(result.ticket,row.id);
    assert.equal(row.sourceRoomId,city ? 'spec002:C03':'spec007:W16');
    assert.deepEqual(row.fields,{atExpiry:['router'],renewed:['audience','router']});
    await leave();
  }
  try {
    const target = new URL(url.href);
    if (city) target.search = '?city';
    await page.goto(target.href);
    await expect(stage).toContainText('The Concert Nobody Asked For');
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','forked baton'],['Notebook','harmonium'],['Compendium','red panda'],
        ['Party','listener'],['Scene','Look at Pimothy'],['Evidence','Pimothy']]) {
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
    if (scale === 200) {
      await press('Read full caption');
      await expect(dialog).toContainText('Use Pimothy to sort out the seating.');
      await fit(dialog);
      await leave();
    }
    await expect(button('Look at Pimothy')).toBeInViewport({ratio:.95});
    await targets();
    if (width >= 1280 && scale === 100) {
      await travellers();
      await verb('Walk');
      for (const name of ['Pimothy','Rupert','X5 harmonium','backward baton','alias organ','duet shells']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Pimothy');
    await expect(dialog).toContainText('239.129.1.1');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Pimothy');
      await press('Skip to last');
      await expect(dialog).toContainText('soloist');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Rupert');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) { await perform(true); await runTicket(); }
    await perform(false);
    if (width === 1280 && scale === 200) {
      await expect(dialog).toHaveCount(0);
      await empty();
    } else {
      await expect(dialog).toContainText('O16 verified');
      await expect(dialog).toContainText('32 possible groups');
      await fit(dialog);
      if (keyboard) await scan();
      await leave();
      await expect(button('Use Pimothy')).toBeFocused();
      if (!keyboard) {
        assert.equal((await report()).ticket,undefined);
        await runTicket();
      }
      const done = await report();
      assert.equal(done.installs,4);
      assert.equal(done.rows.find(e => e.id === done.core).attempt,keyboard ? 2 : 1);
      await expect(stage).toContainText('X5 verified');
      if (width >= 1280) {
        await expect(stage.locator('.echo')).toBeHidden();
        await expect(stage.locator('.renewed')).toBeVisible();
        await shot('verified');
      }
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O16 verified');
      await open();
      await expect(dialog).toContainText('Retained score');
      await expect(dialog.getByRole('radio')).toHaveCount(0);
      await leave();
      await x5();
      await expect(dialog).toContainText('Retained ticket');
      await expect(dialog).toContainText('No new listener test on this visit');
      await expect(dialog).not.toContainText('fresh listener receipt');
      await expect(dialog).toContainText(city ? 'C03 visit':'W16 loan');
      await expect(dialog).not.toContainText('260009 ms');
      await leave();
      assert.deepEqual(await report(),done);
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
