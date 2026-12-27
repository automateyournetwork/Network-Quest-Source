// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium,expect,firefox } from '@playwright/test';
import { build,preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(),'nq-x8-'));
const config = { configFile:'tests/e2e/support/wilderness/vite.config.ts',logLevel:'error',
  cacheDir:join(root,'cache'), build:{ outDir:join(root,'game') },preview:{ host:'127.0.0.1',port:0 },
  plugins:[{ name:'wan',enforce:'pre',transform(_code,id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/wan-browser-entry.mjs';";
  } }] };

async function check(browser,url,width,height,scale,visit,roadFirst) {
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
  const report = () => page.evaluate(() => window.report());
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
  const wheel = 'Use X8 loan wheel';
  const place = visit ? 'Visit R03 to test copper' : 'Test at W06 loan station';
  async function open() {
    await press(wheel);
    await press('Open X8 · The Ancient WAN Crossing');
  }
  async function run(fault = false) {
    await expect(dialog.locator('input[name=circuit][value=intact]')).toBeChecked();
    if (!visit) await expect(button('Visit R03 to test copper')).toHaveCount(0);
    if (fault) await choose('circuit',keyboard ? 'lcp-failed' : 'ipcp-incomplete');
    await press(place);
    await expect(dialog).toContainText(visit ? 'R03 · Copper Warrens' : 'W06 · loan');
    await expect(dialog).toContainText('Layer 1');
    await expect(button('File X8')).toHaveCount(0);
    await press('Check carrier');
    await press('Step through LCP');
    await expect(dialog).toContainText('Layer 2');
    await press('Step through IPCP');
    await expect(dialog).toContainText('Layer 3');
    if (fault && keyboard) await expect(dialog).toContainText('IPCP and IPv6CP stay closed');
    else await expect(dialog).toContainText('interface identifiers');
    await press('Compare PPPoE sizes');
    await expect(dialog).toContainText('1,493');
    await expect(dialog).toContainText('1,501');
    if (fault) {
      await press('Check incomplete ticket');
      await expect(dialog).toContainText(keyboard ? '3,000 ms' : 'suggestion');
      await inspect('failure');
      await press('Retry X8');
      await expect(dialog).toContainText('Attempt 1 · stale');
    }
  }
  async function road(partial) {
    await press('Use drawbridge');
    await choose('pin','host');
    await press('Test the intact road');
    if (partial) return leave();
    await press('Break the distant bridge');
    if (await dialog.locator('input[name=detector]').count()) {
      await choose('detector','primary-echo');
      await press('Send the observation');
    }
    await choose('share','no');
    await press('Attach Track 1');
    await choose('primary','unverified');
    await press('Repair the bridge');
    await choose('installed','B10');
    await press('Wait for the probe');
    await press('Lift the Null0 stone');
    await press('Restore Null0 and test both addresses');
    if (roadFirst) await expect(dialog).toContainText('unfinished X8');
    for (const [name,value] of Object.entries({ before:'Primary',detour:'Spare',restored:'Primary',child:'deliver',unused:'discard' })) {
      await choose(name,value);
    }
    await press('File the road report');
    await expect(dialog).toContainText('O06 verified');
    await leave();
  }
  try {
    await page.goto(url.href+(visit ? '?visit' : ''));
    await expect(stage).toContainText('The Road That Never Changes');
    if (width === 1440) await checkToolbar(page,engine);
    if (touch || scale===200) {
      await press('Sound and reading');
      if (scale===200) await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await press('Text scene');
      await key('Escape');
    }
    await inspect('opening',stage);
    await press(/^Use(?:$| U$)/);
    await open();
    await inspect('wheel');
    await leave();
    await expect(button(wheel)).toBeFocused();
    assert.deepEqual(await report(),{ road:false,ticket:null,installs:1 });
    if (roadFirst) {
      await open();
      await run();
      await leave();
      await road(false);
    } else await road(true);
    await open();
    if (roadFirst) {
      await expect(dialog).toContainText('O06 was filed');
      await expect(dialog).toContainText('Before O06 · Attempt 1 · stale');
      await expect(button('File X8')).toHaveCount(0);
    }
    if (touch || keyboard) await run(true);
    if (width === 1440) {
      await choose('circuit','inclusive');
      await press(place);
      await expect(dialog).toContainText('100 m · continuous');
      await press('Change circuit and retire readings');
      await expect(dialog).toContainText('Revision 1');
      await run();
      await choose('ip','203.0.113.30');
      await choose('mtu','1493');
      await press('File X8');
      await expect(dialog).toContainText('exceeds the available space');
      await press('Retry X8');
    }
    await run();
    if (!roadFirst) await expect(dialog).toContainText('unfinished road');
    await inspect('comparison');
    const trace = dialog.getByText('Read every observation in order',{ exact:true });
    async function toggle() {
      if (keyboard) { await focus(trace); await key('Enter'); }
      else if (touch) await trace.tap();
      else await trace.click();
    }
    await toggle();
    const log = dialog.getByRole('table',{ name:/X8/ });
    await expect(log).toContainText('Configure-Nak');
    await expect(log).toContainText('0200000000000030');
    await expect(log).toContainText('1493 IP bytes need 1501 bytes');
    await log.getByRole('row').filter({ hasText:'Configure-Nak' }).scrollIntoViewIfNeeded();
    await inspect('trace');
    await toggle();
    await choose('ip','203.0.113.30');
    await leave();
    await open();
    await expect(dialog.locator('input[name=ip][value="203.0.113.30"]')).toBeChecked();
    await choose('mtu','1492');
    assert.deepEqual(await report(),{ road:roadFirst,ticket:null,installs:roadFirst?2:1 });
    await press('File X8');
    await expect(dialog).toContainText('X8 verified');
    await inspect('filed');
    await leave();
    if (!roadFirst) await road(false);
    const final = { road:true,ticket:visit?'spec001:R03':'spec007:W06',installs:3 };
    assert.deepEqual(await report(),final);
    await page.evaluate(()=>window.revisit());
    await expect(stage).toContainText('X8 verified');
    await open();
    await expect(dialog).toContainText('203.0.113.30');
    await expect(dialog).toContainText('1,492');
    await expect(dialog.getByRole('radio')).toHaveCount(0);
    await leave();
    assert.deepEqual(await report(),final);
    await page.evaluate(()=>window.unmountRoom());
    assert.equal(await page.locator('.nq-room-mode').count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),width,height,scale,visit?'R03':'loan',roadFirst?'O06 → X8':'X8 → O06','passed');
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
        for (const args of [[1280,720,100,true,true],[1440,900,100,false,false],[1280,720,200,false,true],
          [390,844,100,true,true],[320,640,200,false,false]]) await check(browser,url,...args);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
