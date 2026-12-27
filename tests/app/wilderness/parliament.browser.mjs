// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-parliament-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'parliament', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/parliament-browser-entry.mjs';";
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
      if (scene.querySelector('.banner-q').getBoundingClientRect().right >=
          scene.querySelector('.guardian use').getBoundingClientRect().left) hidden.push('Q covered by the Phoenix');
      for (const name of ['apprentice','photon']) {
        const r = scene.querySelector('.travellers .' + name).getBoundingClientRect();
        if (r.width < 1 || buttons.some(b => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top)) {
          hidden.push([name, scene.querySelector('.nq-parliament').dataset.stop]);
        }
      }
      return hidden;
    });
    assert.deepEqual(covered,[], 'Walk stop under a label');
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Lord Local Preference');
  const accord = width === 1440 || width === 320 ? 'DUAL' : keyboard ? 'Link-State' : null;
  const installs = accord ? 4 : 2;
  async function empty() {
    const result = await report();
    assert.equal(result.installs, installs);
    assert.equal(result.proof, undefined);
    assert.deepEqual(result.rows, []);
  }
  async function ballot(path, decisive, submit) {
    await choose('path',path);
    await choose('decisive',decisive);
    await press(submit);
  }
  async function stations() {
    await press('Use staircase');
    await expect(dialog).toContainText('Parliament debate');
    await press('1 · The broken road');
    await ballot('U','weight','Check this vote');
    await expect(dialog).toContainText('Check your prediction');
    await expect(dialog).toContainText('unreachable');
    await press('Try again');
    const cases = [['V','reachable'],['P','weight'],['Q','localPref'],['U','localOrigin'],['P','asLength'],
      ['U','origin'],['U','med'],['V','external'],['U','igpCost'],['U','oldest'],['V','routerId'],
      ['U','clusters'],['U','neighbor'],['V','external']];
    if (touch) cases.length = 1;
    for (const [i,[path,reason]] of cases.entries()) {
      await ballot(path,reason,'Check this vote');
      await expect(dialog).toContainText('Prediction matched');
      if (i === 13) {
        await expect(dialog).toContainText('different neighbouring ASes');
        await shot('practice');
        await scan();
      }
      await fit(dialog);
      if (i + 1 < cases.length) await press('Next debate');
    }
    await leave();
    await press('Use Preston');
    await press('20 · Three extra stamps');
    await ballot('R','asLength','Check this vote');
    await expect(dialog).toContainText('64499 64499 64499 64499 64510 64498');
    await press('Next debate');
    await ballot('Q','localPref','Check this vote');
    await expect(dialog).toContainText('Prediction matched');
    await leave();
    await press('Use mirror');
    await press('From non-client N');
    await expect(dialog).toContainText('L and M');
    await expect(dialog).toContainText('iBGP');
    await leave();
    await press('Use Crabs');
    for (const number of ['64502','64503']) {
      await choose('member','64501');
      await choose('outside',number);
      await press('Lift the parasol');
      await expect(dialog).toContainText(number === '64502' ? 'Check your prediction' : 'Prediction matched');
      if (number === '64502') await press('Try again');
    }
    await leave();
    await press('Use Phoenix');
    await expect(dialog).toContainText('maxLength 24');
    await expect(dialog).toContainText('NotFound');
    await leave();
    await empty();
  }
  async function playToDecision(wrong) {
    await open();
    if (keyboard) {
      await tabTo(button('Read the offers'));
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
    } else await press('Read the offers');
    await expect(dialog).toContainText('AS_PATH');
    await expect(dialog).toContainText('LOCAL_PREF');
    await expect(dialog.getByRole('table',{name:/show ip bgp/})).toContainText('64499 64510 64498');
    await expect(dialog.getByRole('img',{name:/IPv4 octets/}).first()).toBeVisible();
    await fit(dialog);
    if (keyboard && !wrong) {
      await expect(dialog).toContainText('Attempt 1 · stale');
      await shot('offers');
      await scan();
    }
    await choose('path','Q');
    if (keyboard && !wrong) {
      await leave();
      await expect(button('Use Lord Local Preference')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=path][value=Q]')).toBeChecked();
    }
    await choose('decisive','localPref');
    await press('Give the floor');
    await expect(dialog).toContainText('Q takes the floor');
    await expect(dialog).toContainText('200');
    if (keyboard && !wrong) {
      const step = dialog.getByText('Step through this decision',{exact:true}).first();
      await tabTo(step);
      await key('Enter');
      await press('Next reading');
      await press('Skip to last');
      await expect(dialog).toContainText('Q wins');
      await press('Replay');
      await tabTo(step);
      await key('Enter');
      await dialog.evaluate(d => d.scrollTop = 0);
      await shot('treaty');
      await leave();
      await expect(stage).toContainText('Q takes the floor');
      await expect(stage.locator('.sash')).toBeVisible();
      await expect(stage.locator('.vote-q')).toBeVisible();
      await expect(stage.locator('.vote-p')).toBeHidden();
      await shot('q');
      await open();
    }
    await ballot('P','asLength','Unhook the sash');
    await expect(dialog).toContainText('P takes the floor');
    await expect(dialog).toContainText('maxLength 24');
    await expect(dialog.getByRole('table',{name:'Four independent announcements'})
      .getByRole('img',{name:/IPv4 octets/})).toHaveCount(4);
    await fit(dialog);
    if (keyboard && !wrong) {
      await shot('origins');
      await scan();
      await leave();
      await expect(stage.locator('.sash')).toBeHidden();
      await expect(stage.locator('.vote-q')).toBeHidden();
      await expect(stage.locator('.vote-p')).toBeVisible();
      await shot('p');
      await open();
    }
    for (const [row,state] of [['match','Valid'],['longer','Invalid'],['other','Invalid'],['outside',wrong ? 'Invalid' : 'NotFound']]) {
      await choose(row,state);
    }
    await press('Check the origins');
    await expect(dialog).toContainText('NotFound');
    await fit(dialog);
    await empty();
  }
  try {
    const target = new URL(url.href);
    if (accord) target.searchParams.set('accord',accord);
    await page.goto(target.href);
    await expect(stage).toContainText('The Long Way Is the Right Way');
    assert.equal((await report()).accord,accord);
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','Treaty'],['Notebook','sash'],['Compendium','autonomous system'],
        ['Party','Phoenix'],['Scene','Look at Lord Local Preference'],['Evidence','Lord Local Preference']]) {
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
    await expect(button('Look at Lord Local Preference')).toBeInViewport({ ratio:.95 });
    await targets();
    if (width >= 1280 && scale === 100) {
      await travellers();
      await verb('Walk');
      for (const name of ['Lord Local Preference','Phoenix','Preston','mirror','Crabs','staircase']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Lord Local Preference');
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
      await press('Walk to staircase');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) {
      await playToDecision(true);
      await expect(dialog).toContainText('Check your prediction');
      await expect(dialog).toContainText('uncovered');
      await shot('failure');
      await empty();
      await press('Start a fresh attempt');
      await expect(stage).toContainText('Attempt 2');
    }
    await playToDecision(false);
    const retired = width === 1280 && scale === 200;
    if (retired) await page.evaluate(() => window.retire());
    await press('Settle Parliament');
    if (retired) {
      await expect(dialog).toHaveCount(0);
      await empty();
    } else {
      await expect(dialog).toContainText('O14 verified');
      await fit(dialog);
      if (keyboard) await scan();
      await shot('proof');
      const result = await report();
      assert.equal(result.installs,installs + 1);
      assert.equal(result.accord,accord);
      assert.equal(result.proof,result.rows[0].id);
      assert.equal(result.rows[0].attempt,keyboard ? 2 : 1);
      assert.deepEqual(result.rows[0].fields,{ selected:'Q',decisive:'localPref',origins:['Valid','Invalid','Invalid','NotFound'] });
      await leave();
      await expect(button('Use Lord Local Preference')).toBeFocused();
      if (width === 320) {
        await expect(stage).toContainText('Q holds the floor');
        await press('Picture scene');
      }
      await expect(stage.locator('.sash')).toBeVisible();
      await expect(stage.locator('.vote-q')).toBeVisible();
      await expect(stage.locator('.seal')).toBeVisible();
      if (width >= 1280) { await shot('settled'); }
      await press('Use Phoenix');
      await expect(dialog).toContainText('joins you');
      await expect(dialog).toContainText('wrong origin AS');
      await leave();
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O14 verified');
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
