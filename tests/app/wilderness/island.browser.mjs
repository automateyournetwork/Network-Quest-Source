// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium,expect,firefox } from '@playwright/test';
import { build,preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(),'nq-islands-'));
const config = { configFile:'tests/e2e/support/wilderness/vite.config.ts',logLevel:'error',
  cacheDir:join(root,'cache'), build:{ outDir:join(root,'game') },preview:{ host:'127.0.0.1',port:0 },
  plugins:[{ name:'islands',enforce:'pre',transform(_code,id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      if (location.search) import('/tests/app/wilderness/crossover-browser-entry.mjs');
      else import('/tests/app/wilderness/gatehouse-browser-entry.mjs');
    `;
  } }] };

async function check(browser,url,width,height,scale,visit,fix) {
  const keyboard = width === 1280, touch = width < 500, engine = browser.browserType().name();
  const ctx = await browser.newContext({ viewport:{ width,height },reducedMotion:'reduce',hasTouch:touch,serviceWorkers:'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror',e => { console.error(e.message); errors.push(e.message); });
  page.setDefaultTimeout(5000);
  await ctx.route('**/*',r => {
    if (r.request().url().startsWith(url.origin + '/') && r.request().method() === 'GET') return r.continue();
    errors.push('Unexpected request');
    return r.abort();
  });
  const stage = page.locator('.nq-guest-stage');
  const dialog = page.getByRole('dialog').filter({ visible:true });
  const key = k => page.keyboard.press(k);
  async function focus(target) {
    await expect(target).toBeVisible();
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate(e => document.activeElement === e)) return;
      await key('Tab');
    }
    throw Error('Tab missed ' + target);
  }
  const button = name => page.getByRole('button',{ name,exact:typeof name === 'string' });
  async function press(name) {
    const control = button(name);
    if (touch) return control.tap();
    if (!keyboard) return control.click();
    await focus(control);
    await key('Enter');
  }
  const leave = () => touch ? press('Back to room') : key('Escape');
  async function choose(name,value) {
    const target = dialog.locator('input[name="'+name+'"][value="'+value+'"]');
    if (touch) await target.locator('..').tap();
    else if (!keyboard) await target.click();
    else {
      const inputs = dialog.locator('input[name="'+name+'"]');
      await focus(inputs.first());
      for (let i=0;i<await inputs.count();i++) {
        if (await page.evaluate(()=>document.activeElement.value)===value) { await key('Space'); break; }
        await key('ArrowRight');
      }
    }
    await expect(target).toBeChecked();
  }
  const report = () => page.evaluate(() => {
    const r = window.report();
    return Array.isArray(r) ? r : r.rows.map(e => e.sourceRoomId);
  });
  async function inspect(step,container=dialog) {
    const overflow = await container.evaluate(d=>Math.max(d.scrollWidth-d.clientWidth,document.documentElement.scrollWidth-innerWidth));
    assert.ok(overflow<=1,'Overflow '+overflow);
    if (process.argv[2]) await page.screenshot({ animations:'disabled', path:join(process.argv[2],
      [engine,width,scale,step].join('-')+'.png') });
    if (keyboard && scale===100) {
      const scan = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(scan.violations.map(v=>[v.id,v.nodes[0].target]),[]);
    }
  }
  async function open() {
    await press('Use ARP Seal');
    await press('Open X3 · The Village on the Wrong Island');
  }
  const gateRows = Array(3).fill('spec007:W03');
  let earlier = [];
  async function run(plan) {
    await press('Read the address books');
    await expect(dialog).toContainText('10.30.0.32');
    if (!visit) await expect(dialog.locator('input[value=visit]')).toHaveCount(0);
    else await choose('route','visit');
    await choose('repair',plan);
    await press('Send a test packet');
    await expect(dialog).toContainText(visit ? 'C05 · District Dyers' : 'W03 · loan');
    await expect(button('Verify direct delivery')).toHaveCount(0);
    await press('Read the switch');
    await expect(dialog).toContainText('Layer 2');
    await press('Read host decisions');
    await press('Check both receipts');
    if (plan === 'subnet' || plan === 'no-return') await press('Check the router');
    await expect(dialog).toContainText('Layer 3');
    assert.deepEqual(await report(),earlier);
  }
  async function x2() {
    await press('Use X2 loan cart');
    await choose('takeover','Harriet');
    await choose('virtualMac','0000.0c07.ac1e');
    await press('Let Henry sleep');
    await press('Step to the last millisecond');
    await press('Inspect the takeover');
    await press('Wake Henry at 12,500 ms');
    await press('Inspect at 33,000 ms');
    for (const [k,v] of Object.entries({hostMapping:'unchanged',hostArpRequired:'no',switch:'p1-to-p2',
      cause:'gratuitous-frame-source',afterReturn:'Henry'})) await choose(k,v);
    if (width === 390) await expect(dialog).toContainText('unfinished X3');
    await press('Explain the change');
    await expect(dialog).toContainText('O03 and X2 verified');
    await leave();
  }
  try {
    await page.goto(url.href+(visit ? '?gate' : ''));
    await expect(stage).toContainText('The King Is Sleeping');
    if (!visit && width === 1440) await checkToolbar(page,engine);
    if (touch || scale===200) {
      await press('Sound and reading');
      if (scale===200) await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await press('Text scene');
      await key('Escape');
    }
    await inspect('opening',stage);
    await press(/^Use(?:$| U$)/);
    await open();
    await leave();
    await expect(button('Use ARP Seal')).toBeFocused();
    assert.deepEqual(await report(),[]);
    // Practice first. Both the retry and a second retry still offer the ticket.
    await press('Use ARP Seal');
    for (const fault of ['gate','stale-physical-pin']) {
      await choose('host','Lantern');
      await choose('fault',fault);
      await press('Test the pinned host');
      await expect(dialog).toContainText(fault==='gate' ? 'Check your prediction' : 'Prediction confirmed');
      await press('Try the station again');
      await expect(button('Open X3 · The Village on the Wrong Island')).toBeVisible();
    }
    await press('Open X3 · The Village on the Wrong Island');
    await expect(button('Read the address books')).toBeVisible();
    await leave();
    assert.deepEqual(await report(),[]);
    if (width === 1440) {
      await press('Use X2 loan cart');
      await leave();
    }
    await open();
    if (width === 390) {
      await run(fix);
      await leave();
      await x2();
      earlier = gateRows;
      await open();
      await expect(dialog).toContainText('X2 was filed');
      await expect(button('Verify direct delivery')).toHaveCount(0);
    }
    if (keyboard || touch) {
      const bad = keyboard ? 'no-return' : 'route';
      await run(bad);
      await press('Check for a missing reply');
      await expect(dialog).toContainText(keyboard ? 'return gateway' : 'router never');
      await inspect('failure');
      await press('Retry X3');
      await expect(dialog).toContainText('Attempt 1 · stale');
    }
    await run(fix);
    await expect(dialog).toContainText(fix==='move' ? 'TTL 64' : 'TTL 63');
    if (width === 1440) await expect(dialog).toContainText('unfinished X2');
    await inspect('comparison');
    if (keyboard || width === 320) {
      await dialog.getByRole('row').filter({hasText:'Reply at A'}).scrollIntoViewIfNeeded();
      await inspect('reply');
    }
    await press(fix==='move' ? 'Verify direct delivery' : 'Verify routed delivery');
    await expect(dialog).toContainText('X3 verified');
    const expected = [visit ? 'spec002:C05' : 'spec007:W03'];
    assert.deepEqual(await report(),[...earlier,...expected]);
    await inspect('filed');
    await leave();
    if (!earlier.length) await x2();
    await open();
    await expect(dialog).toContainText('X3 verified');
    assert.deepEqual(await report(),earlier.length ? [...gateRows,...expected] : [...expected,...gateRows]);
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),width,height,scale,visit?'C05':'W03',fix,'passed');
  } finally { await ctx.close(); }
}

try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:'+server.httpServer.address().port);
    for (const engine of [chromium,firefox]) {
      const browser = await engine.launch(engine===chromium ? {headless:true,args:['--mute-audio']}
        : {headless:true,firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}});
      try {
        for (const args of [[1280,720,100,true,'subnet'],[1440,900,100,false,'move'],[1280,720,200,false,'subnet'],
          [390,844,100,true,'move'],[320,640,200,false,'move']]) await check(browser,url,...args);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
