// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';

const root = await mkdtemp(join(tmpdir(), 'nq-messenger-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: "messenger", enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/messenger-browser-entry.mjs';";
  } }] };

async function play(browser, url, width, height, scale, room) {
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
      path: join(process.argv[2], [engine, width, scale, room ?? 'unsigned', label].join('-') + '.png') });
  };
  async function fit(container) {
    const over = await container.evaluate(e => Math.max(e.scrollWidth - e.clientWidth, document.documentElement.scrollWidth - innerWidth));
    assert.ok(over <= 1, 'Horizontal overflow ' + over + ' at ' + width);
  }
  async function scan() {
    const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  const report = () => page.evaluate(() => window.report());
  const leave = () => touch ? press('Back to room') : key('Escape');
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
  const open=async()=>{
    await press(room==='W23'?'Use MSS caliper':'Use piston');
    await press('Investigate X6');
    await fit(dialog);
  };
  async function start(scope,method) {
    await choose('scope',scope);
    await choose('route',room==='W17'?'visit':'loan');
    await choose('remedy',method);
    await press('Measure at W17');
    await expect(dialog).toContainText('filter dropped');
    await fit(dialog);
  }
  async function check(family,first,second) {
    if(family===6) await expect(dialog).toContainText('Packet Too Big');
    await choose('finding',family===4?'filtered-feedback':'correlated-ptb');
    await press('Check diagnosis');
    if(keyboard && family===4 && first===1436) {
      await fill('first','oops');
      await fill('second','0');
      await press('Reopen and send outward');
      await expect(dialog).toContainText('No trial ran');
    }
    await fill('first',String(first));
    await fill('second',String(second));
    await fit(dialog);
    await press('Reopen and send outward');
    await expect(dialog).toContainText('One receipt');
    await expect(button('File X6')).toHaveCount(0);
    await fit(dialog);
    await press('Test the return');
    await fit(dialog);
  }
  try {
    const target=new URL(url.href);
    target.searchParams.set('room',room);
    await page.goto(target.href);
    await expect(stage).toContainText(room==='W23'?'Impossible Friendship':'Secret Passage');
    const original=await report();
    if(scale===200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
    }
    if(touch) {await press('Sound and reading');await press('Text scene');await key('Escape');}
    await verb('Use');
    if(room==='W23' && keyboard) {
      await press('Use Friendship bridge');
      await fill('address','2001:db8:23:64::c633:6407');
      await press('Weave address');
      await expect(dialog).toContainText('40023');
      await leave();
    }
    await open();
    await expect(dialog).toContainText('Messenger');
    await shot('start');
    if(keyboard) await scan();
    const mss=room==='W23', scope=width===1440?'station':'core';
    await start(scope,mss?'MSS':'MTU');
    await shot('warning');
    if(keyboard && mss) {
      await choose('finding','fits');
      await press('Check diagnosis');
      await press('Retry the ticket');
      await expect(dialog).toContainText('Attempt 1 · stale');
      await start(scope,'MSS');
      await check(4,1460,1436);
      await press('Cross to W23 instruments');
      await check(6,1440,1416);
      await expect(dialog).toContainText('Return · incomplete');
      await press('Check failed trial');
      await expect(dialog).toContainText('first SYN');
      await expect(dialog).toContainText('UDP control');
      await scan();
      await shot('failed');
      assert.deepEqual(await report(),original);
      await press('Retry the ticket');
      await start(scope,'MSS');
      await leave();
      await expect(button('Use MSS caliper')).toBeFocused();
      await open();
      await expect(dialog).toContainText('Attempt 3');
    }
    const limit=mss?1436:width===1440?1476:1400;
    await check(4,limit,limit);
    if(room==='first') {
      await expect(dialog).toContainText('W17 sample only');
      await expect(button('Cross to W23 instruments')).toHaveCount(0);
      await scan();
      await shot('directions');
      await leave();
      assert.deepEqual(await report(),original);
    } else {
      await press('Cross to W23 instruments');
      await expect(dialog).toContainText('W23 · IPv6');
      if(keyboard) {await shot('feedback');await scan();}
      await check(6,mss?1416:limit,mss?1416:limit);
      if(mss) await expect(dialog).toContainText('Layer 4 question');
      if(limit===1400) await expect(dialog).toContainText('1400, 140');
      if(keyboard) {
        const sample=dialog.locator('summary').filter({hasText:'Separate path probes · IPv6'}).first();
        await tabTo(sample);
        await key('Enter');
        await expect(dialog.getByText('1476 → 1500').filter({visible:true}).first()).toBeVisible();
        await fit(dialog);
        await scan();
      }
      await shot('review');
      assert.deepEqual(await report(),original);
      await press('File X6');
      await expect(dialog).toContainText('X6 verified');
      await fit(dialog);
      await shot('filed');
      const done=await report();
      assert.equal(done.installs,original.installs+1);
      assert.equal(done.rows.length,2);
      const [a,b]=done.rows;
      assert.deepEqual(done.rooms,original.rooms);
      assert.deepEqual(done.proofs,{...original.proofs,'spec007:X6':b.id});
      assert.deepEqual(b.basisIds,[a.id]);
      assert.equal(a.scope,scope);
      assert.equal(b.scope,scope);
      assert.equal(b.attempt,mss&&keyboard?3:1);
      assert.deepEqual(a.fields.backBytes,[1280,1476]);
      assert.deepEqual(b.fields.outBytes,[1280,1476]);
      await leave();
      if(keyboard && mss) {
        await press('Use Friendship bridge');
        await expect(dialog).toContainText('40023');
        await choose('return','b23');
        await press('Send from Village');
        await choose('path','native-ipv4');
        await press('Try the Quay');
        await press('File O23');
        await expect(dialog).toContainText('O23 verified');
        await leave();
      }
      await page.evaluate(()=>window.revisit());
      await open();
      await expect(dialog).toContainText('Retained report');
      if(scope==='station') {
        await press('Start EW-E3 fieldwork');
        await expect(dialog).toContainText('Attempt 2');
        await expect(dialog.locator('input[value="station"]')).toHaveCount(0);
      }
      await leave();
      assert.deepEqual((await report()).rows,done.rows);
    }
    await page.evaluate(()=>window.unmountRoom());
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),room,width,height,scale,'passed');
  } finally {await ctx.close();}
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
        for (const sample of [[1280,720,100,'first'],[1280,720,100,'W23'],[1440,900,100,'W17'],
          [390,844,100,'W23'],[320,640,200,'W17']]) {
          await play(browser, url, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
