// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-observatory-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'observatory', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/observatory-browser-entry.mjs';";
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
  const open = () => press('Use Dijkstra');
  async function empty() {
    const state = await report();
    assert.equal(state.installs,2);
    assert.equal(state.proof,undefined);
    assert.deepEqual(state.rows,[]);
    assert.equal(state.accord,null);
    await expect(page.locator('body')).not.toContainText('Cartographers’ Accord');
  }
  async function toggle(name) {
    const target = dialog.getByText(name, { exact: true });
    if (keyboard) { await tabTo(target); await key('Enter'); }
    else if (touch) await target.tap();
    else await target.click();
  }
  async function set(name, value) {
    const target = dialog.locator('input[name="' + name + '"]');
    if (keyboard) {
      await tabTo(target);
      await page.keyboard.type(String(value));
    } else {
      if (touch) await target.tap();
      await target.fill(String(value));
    }
  }
  async function tree(which, wrong = false) {
    const before = which === 'before';
    for (const [label, value] of Object.entries({ C:5, E:7, B:before ? 8 : 10, D:before ? 9 : 11 })) {
      await set(which + label,value);
    }
    for (const route of before ? ['ACBD'] : wrong ? ['ABD'] : touch ? ['ACED','ABD'] : ['ABD','ACED']) {
      const box = dialog.locator('input[name="' + which + 'Path"][value="' + route + '"]');
      if (keyboard) { await tabTo(box); await key('Space'); }
      else if (touch) await box.locator('..').tap();
      else await box.check();
      await expect(box).toBeChecked();
    }
  }
  async function stations() {
    await press('Use orrery');
    await expect(dialog).toContainText('Silver thread');
    await press('Next event');
    await expect(dialog).toContainText('C.area');
    await press('Previous event');
    await press('Jump to the break');
    await expect(dialog).toContainText('stale');
    await press('Rebuild from A');
    await tree('after',true);
    await press('Test my tree');
    await expect(dialog).toContainText('Check your prediction');
    await press('Try again');
    await tree('after');
    await press('Test my tree');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(dialog).toContainText('A → C → E → D');
    await press('Replay the thread');
    await press('Skip to last event');
    await expect(dialog).toContainText('D 11 via E and B');
    await fit(dialog);
    await shot('practice');
    if (keyboard) await scan();
    await leave();
    await press('Use Osprey');
    if (keyboard) {
      for (const [sample,event] of [
        ['Matching pair','Full'],['Different area','area mismatch'],['Different subnet','source off subnet'],
        ['Different mask','mask mismatch'],['Hello every 5 s','hello interval mismatch'],['Dead after 45 s','dead interval mismatch'],
        ['Authentication enabled','authentication mismatch'],['Stub flag mismatch','external capability mismatch'],
        ['M advertises 9,000 bytes','N rejected a Database Description'],['One-way Hello','M was missing from the Hello'],
      ]) {
        await press(sample);
        await expect(dialog).toContainText(event);
      }
    }
    await press('N advertises 9,000 bytes');
    await expect(dialog).toContainText('ExStart');
    await expect(dialog).toContainText('Exchange');
    await expect(dialog).toContainText('1500');
    await press('Match N to M');
    await expect(dialog).toContainText('Full');
    await press('Two ordinary neighbours');
    await expect(dialog).toContainText('2-Way');
    await leave();
    await press('Use name roost');
    await choose('rid','198.51.100.11');
    await press('Start the process');
    await expect(dialog).toContainText('Check your prediction');
    await expect(dialog).toContainText('10.9.0.15');
    await press('Set a manual ID');
    await choose('rid','10.0.0.1');
    await press('Start the process');
    await expect(dialog).toContainText('Prediction confirmed');
    await press('Remove loopbacks and manual ID');
    await choose('rid','198.51.100.11');
    await press('Start the process');
    await expect(dialog).toContainText('Prediction confirmed');
    await leave();
    await press('Use prism');
    await choose('before','1,1');
    await choose('after','100,10');
    await press('Turn the prism');
    await expect(dialog).toContainText('Prediction confirmed');
    await expect(dialog).toContainText('100000');
    await fit(dialog);
    await leave();
    await empty();
  }
  async function playWeb(wrong = false, area = 0) {
    await open();
    await expect(dialog).toContainText('10.9.10.1/30');
    await expect(dialog).toContainText('10.9.10.2/30');
    await press('Compare the neighbours');
    assert.doesNotMatch(await dialog.innerText(),/Revision 1 installed/);
    await set('area',area);
    await tree('before');
    if (keyboard) {
      await leave();
      await expect(button('Use Dijkstra')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=beforeD]')).toHaveValue('9');
      await expect(dialog.locator('input[value=ACBD]:checked')).toHaveCount(1);
      if (!wrong) { await expect(dialog).toContainText('Attempt 1 · stale'); await scan(); }
    }
    await tree('after',wrong);
    await fit(dialog);
    await press('Repair and send Hellos');
    if (area) {
      await expect(dialog).toContainText('A rejected C’s Hello');
      await expect(button('Run SPF from A')).toHaveCount(0);
      await toggle('See every step');
      await expect(dialog).toContainText('received 2');
      await empty();
      await press('Start a fresh attempt');
      return;
    }
    await expect(dialog.getByRole('list', { name:'A–C neighbour states' }).getByRole('listitem')).toHaveCount(7);
    await expect(dialog).toContainText('ExStart');
    await expect(dialog).toContainText('Full');
    if (keyboard && !wrong) await shot('adjacent');
    assert.doesNotMatch(await dialog.innerText(),/Revision 1 installed/);
    await press('Run SPF from A');
    await expect(dialog).toContainText('Revision 1 installed');
    assert.doesNotMatch(await dialog.innerText(),/Revision 2 installed/);
    await expect(dialog).toContainText('A → C → B → D');
    await press('Fly A → C → B → D');
    await press('Next hop');
    await expect(dialog).toContainText('At C');
    await press('Cut C–B');
    await expect(dialog).toContainText('Revision 1 is stale');
    assert.doesNotMatch(await dialog.innerText(),/Revision 2 installed/);
    await expect(dialog.locator('[data-link=CB]')).toHaveAttribute('data-state','down');
    await press('Recalculate the web');
    await expect(dialog).toContainText('Revision 2 installed');
    await expect(dialog).toContainText('A → C → E → D');
    await expect(dialog).toContainText('A → B → D');
    await fit(dialog);
    await empty();
    if (wrong) {
      await expect(dialog).toContainText('Check your prediction');
      await expect(button('File both trees')).toHaveCount(0);
      await shot('failure');
      await press('Start a fresh attempt');
      await expect(stage).toContainText('Attempt 2');
      return;
    }
    await shot('split');
    if (keyboard) {
      for (const path of ['ABD','ACED']) {
        await press('Fly ' + [...path].join(' → '));
        for (const hop of path.slice(1)) {
          await press('Next hop');
          await expect(dialog).toContainText('At ' + hop);
        }
        await expect(dialog).toContainText('Cost so far 11');
      }
      await toggle('See every step');
      await expect(dialog).toContainText('D 11 via E and B');
      await scan();
    }
    const retired = width === 1280 && scale === 200;
    if (retired) await page.evaluate(() => window.retire());
    await press('File both trees');
    if (retired) {
      await expect(dialog).toHaveCount(0);
      await empty();
      return;
    }
    await expect(dialog).toContainText('O09 verified');
    await expect(dialog).toContainText('Cartographers’ Accord');
    await fit(dialog);
    await shot('proof');
    if (keyboard) await scan();
    const state = await report();
    assert.equal(state.installs,3);
    assert.equal(state.accord,null);
    assert.equal(state.proof,state.rows[0].id);
    assert.equal(state.rows[0].attempt,keyboard || width === 1440 ? 2 : 1);
    assert.deepEqual(state.rows[0].fields, { area: 0, neighbor: 'Full', beforeCost: 9, afterCost: 11,
      before: ['ACBD'], after: ['ACED','ABD'] });
    await leave();
    await expect(button('Use Dijkstra')).toBeFocused();
    await page.evaluate(() => window.revisit());
    await expect(stage).toContainText('O09 verified');
    await open();
    await expect(dialog).toContainText('Retained report');
    await expect(dialog.locator('input')).toHaveCount(0);
    await leave();
    assert.deepEqual(await report(),state);
  }
  try {
    await page.goto(url.href);
    await expect(stage).toContainText('The Spider’s Perfect Web', { timeout:15000 });
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,text] of [['Inventory','harp'],['Notebook','trees'],['Compendium','Dijkstra'],
        ['Party','Photon'],['Scene','Look at Osprey'],['Evidence','silk']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(text);
        await leave();
      }
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox', { name:'Text size' }).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await expect(button('Look at Dijkstra')).toBeInViewport({ ratio: .95 });
    await targets();
    await press('Look at Dijkstra');
    await expect(dialog).toContainText('show ip ospf interface');
    await expect(dialog.locator('input')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Dijkstra');
      await press('Skip to last');
      await expect(dialog).toContainText('cost');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Osprey');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) await playWeb(true);
    if (width === 1440) await playWeb(false,2);
    await playWeb();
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
