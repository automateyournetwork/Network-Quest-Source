// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-council-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'council', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/council-browser-entry.mjs';";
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
          hidden.push([name,scene.querySelector('.nq-council').dataset.stop]);
        }
      }
      return hidden;
    });
    assert.deepEqual(covered,[], 'Walk stop under a label');
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Dora');
  const accord = width === 390 ? null : width === 1440 || width === 320 ? 'DUAL' : 'Link-State';
  async function empty() {
    const result = await report();
    assert.equal(result.installs,accord ? 4 : 2);
    assert.equal(result.proof,undefined);
    assert.deepEqual(result.rows,[]);
    assert.equal(result.accord,accord);
  }
  async function stations() {
    await press('Use easel');
    await expect(dialog).toContainText('Seats in waiting');
    await press('Admit Bruno');
    await expect(dialog).toContainText('62 s');
    await expect(dialog).toContainText('R3');
    if (accord) {
      await press('Wait for the vacancy');
      await expect(dialog).toContainText('110 s');
      await press('Next event');
      await expect(dialog).toContainText('112 s');
      await press('Previous event');
      await press('Skip to last event');
      await expect(dialog).toContainText('162 s');
    }
    await press('Replay the entrance');
    await press('Restart all five');
    for (const dr of ['Dora','Bruno']) {
      await choose('dr42',dr);
      await choose('bdr42','R3');
      await press('Test the restart');
      await expect(dialog).toContainText(dr === 'Dora' ? 'priority zero' : 'Prediction confirmed');
      await expect(dialog).toContainText('42 s');
      if (dr === 'Dora') await press('Try again');
    }
    if (keyboard) { await scan(); await shot('practice'); }
    await leave();
    await press('Use conch');
    await expect(dialog).toContainText('show ip ospf neighbor');
    await expect(dialog).toContainText('show ip ospf interface');
    await expect(dialog).toContainText('2-Way');
    await expect(dialog).toContainText('Full');
    await fit(dialog);
    await leave();
    await press('Use toll ramp');
    for (const [mode,exit,metric] of [['E1','West','25'],['E2','East','20']]) {
      await press('Try ' + mode);
      await choose('via',exit);
      await choose('metric',metric);
      await press('Compare the exits');
      await expect(dialog).toContainText('Prediction confirmed');
      await fit(dialog);
    }
    await leave();
    await press('Use Nessa');
    if (accord) {
      for (const name of ['Normal','Totally stubby','NSSA','Clear the P-bit']) {
        await press(name);
        await expect(dialog).toContainText(name === 'NSSA' ? '203.0.113.0/24' : name === 'Clear the P-bit' ? 'P-bit clear'
          : name === 'Normal' ? '198.51.100.0/24' : '0.0.0.0/0');
        await fit(dialog);
        if (keyboard && name === 'NSSA') await shot('translation');
      }
    }
    await leave();
    await press('Use Abraham');
    await expect(dialog).toContainText(!accord ? 'Unsigned' : accord === 'DUAL' ? 'closed' : 'Link-State');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    await empty();
  }
  async function playToDecision(wrong) {
    await open();
    await expect(dialog).toContainText('50 s');
    await fit(dialog);
    if (keyboard && !wrong) await expect(dialog).toContainText('Attempt 1 · stale');
    await choose('dr42','R3');
    if (keyboard && wrong) {
      await leave();
      await expect(button('Use Dora')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=dr42][value=R3]')).toBeChecked();
    }
    await choose('bdr42','R2');
    for (const [t,dr,bdr] of [[62,'R3','R2'],[112,'R2','Bruno'],[162,'Bruno','R1']]) {
      await choose('dr' + t,dr);
      await choose('bdr' + t,bdr);
    }
    await press('Hold the election');
    await expect(dialog).toContainText('162 s');
    await expect(dialog).toContainText('Area 1');
    if (keyboard && wrong) { await shot('map'); await scan(); }
    for (const id of ['local-router','local-lan','remote-network','remote-asbr','outside-route','stub-exit']) {
      await choose(id,['remote-asbr','outside-route'].includes(id) ? 'block' : 'keep');
    }
    await press('Sift the announcements');
    await fit(dialog);
    await expect(dialog).toContainText('0.0.0.0/0');
    if (accord === 'Link-State') {
      await expect(dialog).toContainText('10.20.0.0/16');
      if (keyboard && wrong) {
        await leave();
        await expect(stage.locator('.designated')).toHaveText('Bruno');
        await expect(stage.locator('.backup')).toHaveText('R1');
        await expect(stage.locator('.sifted')).toBeVisible();
        await shot('seats');
        await press('Use Abraham');
      }
      await choose('discard',wrong ? 'off' : 'on');
      for (const [i,choice] of ['Orchard','Tower',wrong ? 'Backbone' : 'Null0','Backbone'].entries()) await choose('probe' + i,choice);
      await press('Send the summary');
      await expect(dialog).toContainText('10.20.2.7');
      await expect(dialog).toContainText('metric 9');
    } else {
      await expect(dialog).toContainText('closed');
      await expect(button('Send the summary')).toHaveCount(0);
      await expect(dialog).not.toContainText('10.20.2.7');
    }
    await fit(dialog);
    await empty();
  }
  try {
    const target = new URL(url.href);
    if (accord) target.searchParams.set('accord',accord);
    await page.goto(target.href);
    await expect(stage).toContainText('The Election Nobody Wanted');
    await expect(stage).toContainText(accord ?? 'Unsigned');
    await empty();
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label, words] of [['Inventory','conch'],['Notebook','Dora'],['Compendium','Abraham'],
        ['Party','Photon'],['Scene','Look at Dora'],['Evidence','Dora']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox', { name:'Text size' }).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await expect(button('Look at Dora')).toBeInViewport({ ratio:.95 });
    await targets();
    if (width >= 1280 && scale === 100) {
      await travellers();
      await verb('Walk');
      for (const name of ['easel','Dora','conch','Abraham','Nessa','toll ramp']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Dora');
    await expect(dialog).toContainText('9.9.9.9');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Dora');
      await press('Skip to last');
      await expect(dialog).toContainText('network LSA');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to easel');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || touch) await stations();
    if (!accord) {
      await open();
      await expect(dialog).toContainText('W09');
      await expect(dialog).toContainText('W12');
      await expect(dialog.getByRole('radio')).toHaveCount(0);
      await shot('unsigned');
      await leave();
      await empty();
    } else {
      if (keyboard) {
        await playToDecision(true);
        await expect(dialog).toContainText('Abraham → Backbone → Abraham');
        await expect(button('File the minutes')).toHaveCount(0);
        await shot('failure');
        await scan();
        await press('Start a fresh attempt');
        await expect(stage).toContainText('Attempt 2');
        await expect(dialog).toContainText('Attempt 1 · stale');
        await leave();
        await expect(button('Use Abraham')).toBeFocused();
      }
      await playToDecision(false);
      const retired = width === 1280 && scale === 200;
      if (retired) await page.evaluate(() => window.retire());
      await press('File the minutes');
      if (retired) {
        await expect(dialog).toHaveCount(0);
        await empty();
      } else {
        await expect(dialog).toContainText('O10 verified');
        await fit(dialog);
        if (keyboard) await scan();
        await shot('proof');
        const result = await report();
        assert.equal(result.installs,5);
        assert.equal(result.accord,accord);
        assert.equal(result.proof,result.rows.at(-1).id);
        assert.equal(result.rows[0].attempt,keyboard ? 2 : 1);
        assert.deepEqual(result.rows.at(-1).fields,{ dr:['R3','R3','R2','Bruno'],bdr:['R2','R2','Bruno','R1'],
          area:'stub',routes:['local-router','local-lan','remote-network','stub-exit'] });
        assert.deepEqual(result.rows.at(-1).basisIds,accord === 'Link-State' ? [result.rows[0].id] : []);
        if (accord === 'Link-State') assert.deepEqual(result.rows[0].fields,{ from:1,to:0,summary:'10.20.0.0/16',gap:'Null0' });
        else assert.equal(result.rows.length,1);
        await leave();
        await expect(button('Use Dora')).toBeFocused();
        if (keyboard) await shot('released');
        await page.evaluate(() => window.revisit());
        await expect(stage).toContainText('O10 verified');
        await open();
        await expect(dialog).toContainText('Retained');
        await expect(dialog).toContainText('162 s');
        await expect(dialog).toContainText('10.30.1.0/24');
        await expect(dialog).toContainText(accord === 'DUAL' ? 'closed' : 'Null0');
        await expect(dialog.getByRole('radio')).toHaveCount(0);
        await leave();
        assert.deepEqual(await report(),result);
      }
    }
    await page.evaluate(() => window.unmountRoom());
    assert.equal(await page.locator('.nq-room-mode').count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),width,height,scale,'passed');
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
