// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { measureFrame } from '../../../docs/evidence/spec007/review/frame-geometry.mjs';
import opening from '../../../docs/evidence/spec007/review/opening-frame.json' with { type:'json' };

// Like W21 the full room title can wrap at 1280. Keep all ten
// controls and the rail exactly where they are on the opening frame.
async function checkToolbar(page,engine) {
  const prior = page.viewportSize();
  const measured = await measureFrame(page);
  for (const [width,height] of [[1280,720],[1440,900],[390,844],[320,640]]) {
    const expected = structuredClone(opening.engines[engine][width]);
    if (width === 1280 && measured[width].stage[3] === 574) {
      expected.chrome = [3,3,1274,65];
      expected.stage = [3,68,1274,574];
    }
    assert.deepEqual(measured[width], expected, engine + ' frame at ' + width);
    await page.setViewportSize({width,height});
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const hits = await page.locator('.nq-game-toolbar:visible button:visible').evaluateAll(controls => controls.filter(b => {
      const {left,top,width,height} = b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(left+width/2,top+height/2));
    }).length);
    assert.equal(hits,10);
  }
  await page.setViewportSize(prior);
  console.log(engine,'stage heights',Object.values(measured).map(v => v.stage[3]));
}

const root = await mkdtemp(join(tmpdir(), 'nq-express-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'express', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/express-browser-entry.mjs';";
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
    for (let i = 0; i < 100; i++) {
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
    assert.deepEqual(covered,[], 'Walk stop under a label ' + await stage.locator('.nq-express').getAttribute('data-stop'));
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Montgomery');
  const check = async (name,value) => {
    const target = dialog.locator('input[name="'+name+'"][value="'+value+'"]');
    if (touch) await target.locator('..').tap();
    else if (keyboard) { await tabTo(target); await key('Space'); }
    else await target.click();
    await expect(target).toBeChecked();
  };
  const run = async (wrong=false) => {
    await open();
    await check('RED','64496:111');
    if (keyboard) {
      await leave();
      await expect(button('Use Montgomery')).toBeFocused();
      await open();
      await expect(dialog.locator('input[name=RED]:checked')).toHaveCount(1);
    }
    if (wrong) await check('RED','64496:102');
    await check('BLUE','64496:102');
    if (width===1440) await check('BLUE','64496:112');
    for (const [name,value] of Object.entries({ order:'BLUE',uniqueBy:'RD',importBy:'RT',switchBy:'top-label',
      steps:'path',afterPhp:'service-only',wireOverhead:'50',minimumIpMtu:'1550',ipEnvelope:'inner-frame' })) {
      await choose(name,value);
    }
    await press('Run the Express');
    await fit(dialog);
    if (wrong) {
      await expect(dialog).toContainText('foreign route');
      await shot('failure');
      await press('Retry the Express');
      await expect(dialog).toContainText('Attempt 1 · stale');
      await leave();
    }
  };
  async function station(name,answers,expected,wrong=false) {
    await press('Use '+name);
    for (const [id,value] of Object.entries(answers)) await choose(id,value);
    await press('Test the prediction');
    await expect(dialog).toContainText(wrong?'Check your prediction':'Prediction matched');
    await expect(dialog).toContainText(expected);
    await fit(dialog);
    if (name==='Bridget' && keyboard) { await shot('bridget'); await scan(); }
    await press('Practise again');
    await leave();
  }
  async function x4(routed,visit,intervention) {
    await press('Use Veronica');
    if (await button('Try another case').isVisible()) await press('Try another case');
    await press(visit?'Visit W15':'Borrow at W18');
    await press(routed?'Compare routing':'Compare the bridge');
    await expect(dialog).toContainText(visit?'W15 · Ministry':'W18 · Loan');
    await expect(dialog).toContainText('50000');
    await fit(dialog);
    if (keyboard && routed) await shot('ministry');
    await choose('intervention',intervention);
    await press('Test the repair');
    await expect(button('File X4')).toHaveCount(0);
    for (const id of routed ? ['client','path','overlay','tenant']:['path','overlay']) await press('Read '+id);
    await fit(dialog);
    await press('File X4');
    await fit(dialog);
    if (routed ? intervention==='vrf' : ['east','west'].includes(intervention)) {
      await expect(dialog).toContainText('X4 verified');
      await expect(dialog).toContainText(routed?'A receives the RED reply':'A receives the bridge reply');
      if (keyboard) { await shot(routed?'routed':'bridge'); await scan(); }
    } else {
      await expect(dialog).toContainText(routed?'No routed reply':'still disagree');
      await press('Retry X4');
    }
    await leave();
  }
  try {
    const target = new URL(url.href);
    if (keyboard || width === 390) target.search = '?city';
    await page.goto(target.href);
    await expect(stage).toContainText('Push, Swap, Pop');
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','Luggage Label'],['Notebook','villages'],['Compendium','platypus'],
        ['Party','Photon'],['Scene','Look at Montgomery'],['Evidence','Montgomery']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale===200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    if (await button('Read full caption').isVisible()) {
      await press('Read full caption');
      await expect(dialog).toContainText('Montgomery');
      await fit(dialog);
      await leave();
    } else {
      const line = page.locator('.nq-guest-line');
      await expect(line).toContainText('Montgomery');
      assert.equal(await line.evaluate(e => e.scrollHeight <= e.clientHeight + 1),true);
    }
    await expect(button('Look at Montgomery')).toBeInViewport({ratio:.95});
    await targets();
    if (width >= 1280 && scale===100) {
      await travellers();
      await verb('Walk');
      for (const name of ['Montgomery','Sid','Vex','Evan','Perry','Bridget','Veronica','claw','W24 signal']) {
        await press('Walk to '+name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at W24 signal');
    await expect(dialog).toContainText('O23');
    await expect(dialog).toContainText('O18');
    await leave();
    await press('Look at Montgomery');
    await expect(dialog).toContainText('show mpls forwarding-table');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await fit(dialog);
    await leave();
    if (keyboard || width===320) {
      await verb('Talk');
      await press('Talk to Montgomery');
      await press('Skip to last');
      await expect(dialog).toContainText('implicit null');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Evan');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width===320) {
      await station('claw',{ stack:'pop' },'0019113d');
      await station('Sid',{ roles:'path',label:'16001' },'16001');
      await station('Vex',{ mtu:'1549',delivered:'yes',port:'4789',bits:'24' },'1549',true);
      await station('Vex',{ mtu:'1550',delivered:'yes',port:'4789',bits:'24' },'1564');
      await station('Evan',{ route:'mac',ip:'none',vni:'10050' },'MAC only');
      await station('Perry',{ wire:'L2',local:'bridge' },'BVI50');
      await station('Bridget',{ service:'route',edit:'vrf' },'50050');
      assert.deepEqual((await report()).rows,[]);
      await x4(false,false,'vrf');
      await x4(true,true,'east');
      assert.deepEqual((await report()).rows,[]);
      await x4(false,keyboard,keyboard?'west':'east');
      await x4(true,!keyboard,'vrf');
      assert.equal((await report()).installs,3);
      assert.equal((await report()).core,undefined);
    }
    if (keyboard) await run(true);
    await open();
    await fit(dialog);
    if (keyboard) { await scan(); await shot('dispatch'); }
    await leave();
    await run();
    await expect(dialog).toContainText('E-red');
    await expect(dialog).toContainText('E-blue');
    await expect(dialog).toContainText('1514 + 8 + 8 + 20');
    await expect(dialog).toContainText('401 / 0 / 1 / 61');
    if (keyboard) {
      await scan(); await shot('compare');
      await press('Next reading');
      await press('Skip to last');
      await press('Replay');
      await leave();
      await open();
    }
    assert.equal((await report()).core,undefined);
    if (width===1280 && scale===200) await page.evaluate(() => window.retire());
    await press('File O18');
    if (width===1280 && scale===200) {
      await expect(dialog).toHaveCount(0);
      await expect(page.locator('.nq-guest-line')).toContainText('No proof was added');
      assert.equal((await report()).core,undefined);
    } else {
      await expect(dialog).toContainText('O18 verified');
      await fit(dialog);
      await leave();
      await expect(button('Use Montgomery')).toBeFocused();
      if (width===390) await x4(true,true,'vrf');
      const done = await report();
      assert.equal(done.open,false);
      assert.equal(!!done.ticket,keyboard || touch);
      assert.equal(done.installs,done.ticket ? 4:3);
      const core = done.rows.find(r=>r.id===done.core);
      assert.equal(core.attempt,keyboard?2:1);
      assert.deepEqual(core.fields,{steps:['push','swap','PHP','service-pop'],arrivals:['BLUE','RED'],
        imports:width===1440?['64496:111','64496:102','64496:112']:['64496:111','64496:102'],vxlanOverhead:50,underlayMtu:1550});
      await expect(stage).toContainText('O18 verified');
      if (width>=1280) await shot('verified');
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O18 verified');
      await open();
      await expect(dialog).toContainText('Retained report');
      await expect(dialog).toContainText('64496:111');
      await expect(dialog.getByRole('radio')).toHaveCount(0);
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
