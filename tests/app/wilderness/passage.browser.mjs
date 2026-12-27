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

const root = await mkdtemp(join(tmpdir(), 'nq-passage-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'passage', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/passage-browser-entry.mjs';";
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
    assert.deepEqual(covered,[], 'Walk stop under a label ' + await stage.locator('.nq-passage').getAttribute('data-stop'));
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
  const open = () => press('Use Gregory');
  const mtu = dialog.locator('input[name=mtu]');
  const send = () => press('Send the singing letter');
  const setSize = async text => {
    if (keyboard) {
      await tabTo(mtu);
      await key('ControlOrMeta+a');
      await page.keyboard.type(text);
    } else {
      if (touch) await mtu.tap();
      await mtu.fill(text);
    }
  };
  async function empty() {
    const result = await report();
    assert.equal(result.installs,2);
    assert.equal(result.open,false);
    assert.deepEqual(result.rows,[]);
  }
  async function stations() {
    await press('Use piston');
    await choose('large','1477');
    await choose('result','delivered');
    await press('Lower the piston');
    await expect(dialog).toContainText('Check the gauge');
    await expect(dialog).toContainText('3/4 mtu 1476');
    await press('Practise again');
    await choose('large','1476');
    await choose('result','delivered');
    await press('Lower the piston');
    await expect(dialog).toContainText('Both passed');
    await fit(dialog);
    await leave();
    await press('Use Ipsum');
    await expect(dialog).toContainText('UDP 500');
    await expect(dialog).toContainText('IP protocol 51');
    await choose('pair','1439');
    await press('Measure the padding');
    await expect(dialog).toContainText('1512 IP bytes');
    await press('Practise again');
    await choose('pair','1427');
    await press('Measure the padding');
    await expect(dialog).toContainText('Fits this 1500-byte path');
    await expect(dialog).toContainText('1427 / 1387');
    await expect(dialog).toContainText('1438 / 1398');
    if (keyboard) { await scan(); await shot('padding'); }
    await fit(dialog);
    await leave();
    await press('Use NHRP wheel');
    await choose('first','B');
    await choose('mapping','198.51.100.3');
    await choose('path','direct');
    await press('Turn the wheel');
    await expect(dialog).toContainText('Direct path matched');
    await press('Skip to last');
    await expect(dialog).toContainText('A → B');
    await fit(dialog);
    await leave();
    await press('Use Lizzie');
    await choose('locator','10.18.0.7');
    await press('Turn the sign');
    await expect(dialog).toContainText('Check the outer label');
    await press('Practise again');
    await choose('locator','203.0.113.2');
    await press('Turn the sign');
    await expect(dialog).toContainText('Egress locator matched');
    await fit(dialog);
    await leave();
    await empty();
  }
  async function explain(exposed, protocol) {
    await choose('heard',exposed ? 'exposed':'hidden');
    await choose('need','confidentiality');
    await choose('protocol',protocol);
    await press('Try the northern portal');
    await fit(dialog);
    await empty();
  }
  async function wrong() {
    await open();
    await setSize('68.5');
    await send();
    await expect(dialog).toContainText('No letter sent');
    await expect(mtu).toBeFocused();
    await setSize('1477');
    await leave();
    await expect(button('Use Gregory')).toBeFocused();
    await open();
    await expect(mtu).toHaveValue('1477');
    await send();
    await expect(dialog).toContainText('1501 bytes');
    await expect(dialog).toContainText('ICMP 3/4');
    await expect(dialog).not.toContainText('passersby heard');
    await shot('drop');
    await empty();
    await press('Retry the passage');
    await setSize('1400');
    await send();
    await explain(false,'41');
    await expect(dialog).toContainText('The platform joined in');
    await expect(dialog).not.toContainText('1300 bytes');
    await press('Retry the passage');
    await setSize('1476');
    await send();
    await explain(true,'47');
    await expect(dialog).toContainText('without the GRE layer');
    await press('Retry the passage');
    await expect(dialog).toContainText('Attempt 3 · stale');
    await leave();
  }
  try {
    const target = new URL(url.href);
    if (keyboard || width === 390) target.search = '?city';
    await page.goto(target.href);
    await expect(stage).toContainText('The Secret Passage');
    if (keyboard) {
      await checkToolbar(page,engine);
      await scan();
      for (const [label,words] of [['Inventory','Golden Shovel'],['Notebook','porters'],['Compendium','GRE mole'],
        ['Party','pangolin'],['Scene','Look at Gregory'],['Evidence','Gregory']]) {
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
    if (await button('Read full caption').isVisible()) {
      await press('Read full caption');
      await expect(dialog).toContainText('listen for his song');
      await fit(dialog);
      await leave();
    } else {
      const line = page.locator('.nq-guest-line');
      await expect(line).toContainText('listen for his song');
      assert.equal(await line.evaluate(e => e.scrollHeight <= e.clientHeight + 1),true);
    }
    await expect(button('Look at Gregory')).toBeInViewport({ratio:.95});
    await targets();
    if (width >= 1280 && scale === 100) {
      await travellers();
      await verb('Walk');
      for (const name of ['Gregory','Ipsum','Lizzie','NHRP wheel','piston','northern portal']) {
        await press('Walk to ' + name);
        await travellers();
      }
      await shot('walk');
      await verb('Look');
    }
    await press('Look at northern portal');
    await expect(page.locator('.nq-guest-line')).toContainText('W19 closed');
    await press('Look at Gregory');
    await expect(dialog).toContainText('Outer IPv4');
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    await leave();
    if (keyboard || width === 320) {
      await verb('Talk');
      await press('Talk to Gregory');
      await press('Skip to last');
      await expect(dialog).toContainText('second verse');
      await press('Replay');
      await leave();
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Lizzie');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (keyboard) { await scan(); await press('Picture scene'); }
    }
    await verb('Use');
    if (keyboard || width === 320) await stations();
    if (keyboard) await wrong();
    await open();
    await fit(dialog);
    const bytes = width === 1440 ? 1476 : width === 390 ? 68 : 1400;
    await setSize(String(bytes));
    if (keyboard) { await scan(); await shot('gauge'); }
    await send();
    await expect(dialog).toContainText(bytes + ' inner bytes arrived in ' + (bytes+24) + ' outer bytes');
    await expect(dialog).toContainText('Three porters');
    await expect(dialog).toContainText('0x0800');
    await expect(dialog).not.toContainText('1300 bytes');
    await fit(dialog);
    if (keyboard) {
      await scan();
      await shot('song');
      await choose('heard','exposed');
      await leave();
      await expect(stage.locator('.notes')).toBeVisible();
      await expect(stage.locator('.north-light')).toBeHidden();
      await open();
      await expect(dialog.locator('input[name=heard]:checked')).toHaveCount(1);
    }
    await explain(true,'41');
    await expect(dialog).toContainText('1280 + 20 = 1300 bytes');
    await expect(dialog).toContainText('1476 bytes maximum');
    if (keyboard) {
      await scan();
      await shot('compare');
      await press('Next reading');
      await press('Skip to last');
      await press('Replay');
      await leave();
      await expect(stage.locator('.north-light')).toBeHidden();
      await press('Use northern portal');
    }
    if (width === 1280 && scale === 200) await page.evaluate(() => window.retire());
    await press('File O17 and open W19');
    if (width === 1280 && scale === 200) {
      await expect(dialog).toHaveCount(0);
      await expect(page.locator('.nq-guest-line')).toContainText('No proof was added');
      await empty();
    } else {
      await expect(dialog).toContainText('O17 verified');
      await expect(dialog).toContainText('maximum inner IP MTU 1476 bytes');
      await fit(dialog);
      if (keyboard) await scan();
      await leave();
      await expect(button(keyboard ? 'Use northern portal':'Use Gregory')).toBeFocused();
      const done = await report();
      assert.equal(done.installs,3);
      assert.equal(done.open,true);
      assert.equal(done.ticket,undefined);
      assert.equal(done.rows.length,1);
      assert.equal(done.rows[0].id,done.core);
      assert.equal(done.rows[0].attempt,keyboard ? 4 : 1);
      assert.deepEqual(done.rows[0].fields,{gre:'up',innerMtu:1476,confidentiality:false,portalProtocol:41});
      await expect(stage).toContainText('W19 open');
      if (width >= 1280) {
        await expect(stage.locator('.shutter')).toBeHidden();
        await expect(stage.locator('.north-light')).toBeVisible();
        await shot('verified');
      }
      await page.evaluate(() => window.revisit());
      await expect(stage).toContainText('O17 verified');
      await open();
      await expect(dialog).toContainText('Retained measurement');
      await expect(dialog).toContainText('No new letter was sent');
      await expect(dialog).not.toContainText('inner bytes arrived');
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
