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

const root = await mkdtemp(join(tmpdir(), 'nq-kingdoms-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: "kingdoms", enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/kingdoms-browser-entry.mjs';";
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
    assert.deepEqual(covered,[], 'Walk stop under a label ' + await stage.locator('.nq-kingdoms').getAttribute('data-stop'));
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Effie’s ferry');
  async function fill(name,value) {
    const input = dialog.locator('input[name="' + name + '"]');
    if (keyboard) {
      await tabTo(input);
      await key('ControlOrMeta+a');
      await page.keyboard.type(value);
    } else {
      if (touch) await input.tap();
      await input.fill(value);
    }
  }
  async function empty() {
    const result = await report();
    assert.equal(result.installs,3);
    assert.ok(result.passage);
    assert.deepEqual(result.rows,[]);
  }
  async function stations() {
    await press('Use zone buoy');
    await press('Find R.west');
    await fill('peer','fe80::1');
    await press('Point the compass');
    await expect(dialog).toContainText('No default zone');
    await press('Practise again');
    await press('Find R.west');
    await fill('peer','FE80:0:0:0:0:0:0:1%1');
    if (keyboard) { await scan(); await shot('practice'); }
    await press('Point the compass');
    await expect(dialog).toContainText('Prediction confirmed');
    await press('Practise again');
    await press('Find Ferry.jetty');
    await fill('peer','fe80::1%eth1');
    await press('Point the compass');
    await expect(dialog).toContainText('Prediction confirmed');
    await fit(dialog);
    await leave();
    await press('Use address coral');
    await choose('set','one');
    await press('Grow the coral');
    await expect(dialog).toContainText('Keep all six');
    await press('Practise again');
    await choose('set','all');
    await press('Grow the coral');
    await expect(dialog).toContainText('Prediction confirmed');
    await leave();
    for (const [name,id,pick] of [['wind chime','nodes','nodes'],['Andi’s mirrors','pair','tower-b'],['Nil’s shell','empty','unspecified']]) {
      await press('Use ' + name);
      await choose(id,pick);
      await press('Test the label');
      await expect(dialog).toContainText('Prediction confirmed');
      await fit(dialog);
      await leave();
    }
    await empty();
  }
  async function send(source) {
    await choose('source',source);
    await press('Send the Echo');
    await fit(dialog);
  }
  async function roles(...values) {
    for (const [i,value] of values.entries()) await choose('card' + i,value);
    await press('Check the labels');
    await fit(dialog);
  }
  try {
    const target = new URL(url.href);
    if (keyboard || width === 390) target.search = '?city';
    await page.goto(target.href);
    await expect(stage).toContainText('The Frog Who Couldn’t Leave His Island');
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','travel wardrobe'],['Notebook','three journeys'],['Compendium','Andi'],
        ['Party','Photon'],['Scene','Look at Effie’s ferry'],['Evidence','Effie Eighty']]) {
        await press(new RegExp('^' + label));
        await expect(dialog).toContainText(words);
        await leave();
      }
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
      // Both 200% layouts need Read. The frame measures the caption on resize.
      await expect(button('Read full caption')).toBeVisible();
    }
    await shot('opening');
    if (width === 1440) {
      const mono = await page.addStyleTag({ content:'html { filter: grayscale(1); }' });
      await shot('gray');
      await mono.evaluate(el => el.remove());
    }
    if (await button('Read full caption').isVisible()) {
      await press('Read full caption');
      await expect(dialog).toContainText('shell parcel');
      await expect(dialog).toContainText('test the crossing.');
      await fit(dialog);
      if (scale === 200) await shot('caption');
      await leave();
    } else {
      const line = page.locator('.nq-guest-line');
      await expect(line).toContainText('shell parcel');
      assert.equal(await line.evaluate(e => e.scrollHeight <= e.clientHeight + 1),true);
    }
    await expect(button('Look at Effie’s ferry')).toBeInViewport({ratio:.95});
    await targets();
    if (width >= 1280 && scale === 100) {
      await travellers();
      await verb('Walk');
      for (const name of ['Effie’s ferry','Andi’s mirrors','Nil’s shell','wind chime','address coral','zone buoy']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at Effie’s ferry');
    await expect(dialog).toContainText('fe80::e1');
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Effie’s ferry');
      await press('Skip to last');
      await expect(dialog).toContainText('keep my local address');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to zone buoy');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    await open();
    await fit(dialog);
    if (keyboard) {
      await choose('result','arrival');
      await leave();
      await expect(button('Use Effie’s ferry')).toBeFocused();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await open();
      await expect(dialog.locator('input[name=result]:checked')).toHaveValue('arrival');
      await leave();
      await press('Picture scene');
      await open();
      await expect(dialog.locator('input[name=result]:checked')).toHaveValue('arrival');
      await scan(); await shot('launch');
      const expansion = dialog.locator('summary').filter({hasText:'Expand :: · Source'});
      await tabTo(expansion);
      await key('Enter');
      await expect(dialog.getByText(/IPv6 hextets/).filter({visible:true}).first()).toBeVisible();
      await press('Launch the ferry');
      await expect(dialog).toContainText('Type 1 Code 2');
      await expect(dialog).toContainText('link-local source');
      await empty();
      await scan(); await shot('drop');
      await press('Skip to last');
      await press('Replay');
      await press('Retry this check');
      await expect(dialog).toContainText('Attempt 1 · stale');
    }
    await choose('result','drop');
    await press('Launch the ferry');
    await expect(dialog).toContainText('Type 1 Code 2');
    if (keyboard) {
      await send('2001:db8:20:3::e1');
      await expect(dialog).toContainText('no return route');
      await scan(); await shot('asymmetric');
      await press('Retry this check');
    }
    const routed = width === 1440 ? '2001:db8:20:1::e2':'2001:db8:20:1::e1';
    await send(routed);
    await expect(dialog).toContainText('Hop Limit 63');
    await send('fe80::e1');
    await expect(dialog).toContainText('Hop Limit 64');
    await send('fd4b:7e23:91ac:1::e2');
    await roles('documentation','local','private');
    if (keyboard) {
      await roles('undefined','broadcast','routers');
      await expect(dialog).toContainText('IPv6 has no broadcast');
      await press('Retry this check');
    }
    await roles('undefined','nodes','routers');
    if (keyboard) { await scan(); await shot('labels'); }
    await roles('loopback','unspecified','tower-b');
    await expect(dialog).toContainText('Three round trips');
    await expect(dialog).toContainText(routed);
    await empty();
    if (keyboard) { await scan(); await shot('review'); }
    if (width === 1280 && scale === 200) await page.evaluate(() => window.retire());
    await press('File O20');
    if (width === 1280 && scale === 200) {
      await expect(dialog).toHaveCount(0);
      await expect(page.locator('.nq-guest-line')).toContainText('No proof was added');
      await empty();
    } else {
      await expect(dialog).toContainText('O20 verified');
      await expect(dialog).toContainText('fd4b:7e23:91ac:1::e2');
      await fit(dialog);
      if (keyboard) await scan();
      await leave();
      await expect(button('Use Effie’s ferry')).toBeFocused();
      const done = await report();
      assert.equal(done.installs,4);
      assert.equal(done.rows.length,1);
      assert.equal(done.rows[0].id,done.core);
      assert.equal(done.rows[0].attempt,keyboard ? 4 : 1);
      assert.deepEqual(done.rows[0].fields,{routed,neighbor:'fe80::e1',site:'fd4b:7e23:91ac:1::e2',port:'eth0'});
      await expect(stage).toContainText('O20 verified');
      if (width >= 1280) {
        await expect(stage.locator('.tether')).toBeHidden();
        await expect(stage.locator('.free')).toBeVisible();
        await shot('verified');
      }
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O20 verified');
      await open();
      await expect(dialog).toContainText('Retained ferry log');
      await expect(dialog).toContainText('No new trial was run');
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
