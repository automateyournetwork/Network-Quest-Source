// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';

const root = await mkdtemp(join(tmpdir(), 'nq-crossover-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root,'cache'), build: { outDir: join(root,'game') }, preview: { host:'127.0.0.1',port:0 },
  plugins:[{ name:'crossover', enforce:'pre', transform(_code,id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/crossover-browser-entry.mjs';";
  } }] };

async function check(browser, url, scenario, width, height) {
  const gate = scenario === 'gate', mixed = scenario === 'city';
  const ctx = await browser.newContext({viewport:{width,height},reducedMotion:'reduce', serviceWorkers:'block'});
  const page = await ctx.newPage(), errors = [];
  const engine = browser.browserType().name();
  page.on('pageerror', e=>{ console.error(e.message); errors.push(e.message); });
  page.setDefaultTimeout(5000);
  await ctx.route('**/*', r=>{
    if (r.request().url().startsWith(url.origin + '/') && r.request().method()==='GET') return r.continue();
    errors.push('Unexpected request');
    return r.abort();
  });
  const dialog = page.getByRole('dialog').filter({ visible:true });
  const key = k => page.keyboard.press(k);
  async function focus(target) {
    await expect(target).toBeVisible();
    for (let i=0;i<50;i++) {
      if (await target.evaluate(e=>document.activeElement===e)) return;
      await key('Tab');
    }
    throw Error('Tab missed ' + target);
  }
  const button = name => page.getByRole('button',{name,exact:typeof name==='string'});
  const press = async name => { await focus(button(name)); await key('Enter'); };
  async function choose(name,value) {
    const inputs = dialog.locator('input[name="'+name+'"]');
    await focus(inputs.first());
    for (let i=0;i<await inputs.count();i++) {
      if (await page.evaluate(()=>document.activeElement.value)===value) { await key('Space'); return; }
      await key('ArrowRight');
    }
    throw Error('No choice for '+name);
  }
  const report = () => page.evaluate(()=>window.report());
  async function inspect(step) {
    const overflow = await dialog.evaluate(d=>Math.max(d.scrollWidth-d.clientWidth,document.documentElement.scrollWidth-innerWidth));
    assert.ok(overflow<=1,'Overflow '+overflow);
    if (process.argv[2]) await page.screenshot({ animations:'disabled', path:join(process.argv[2],
      [engine,scenario,width,step].join('-')+'.png') });
    if (width===1280) {
      const scan = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(scan.violations.map(v=>v.id),[]);
    }
    assert.deepEqual(await report(),[]);
  }
  try {
    await page.goto(url.href+'?'+scenario);
    if (width===320) {
      await press('Sound and reading');
      await dialog.getByRole('combobox',{ name:'Text size' }).selectOption('200');
      await key('Escape');
    }
    await press(/^Use(?:$| U$)/);
    if (gate) {
      await press('Use X2 loan cart');
      await choose('takeover','Harriet');
      await choose('virtualMac','0000.0c07.ac1e');
      await press('Let Henry sleep');
      await press('Step to the last millisecond');
      await press('Visit C03 to inspect the takeover');
      await expect(dialog).toContainText('C03 · Brass Address Exchange');
      await inspect('takeover');
      await press('Wake Henry at 12,500 ms');
      await press('Inspect at 33,000 ms');
      for (const [k,v] of Object.entries({hostMapping:'unchanged',hostArpRequired:'no',switch:'p1-to-p2',
        cause:'gratuitous-frame-source',afterReturn:'Henry'})) await choose(k,v);
      await press('Explain the change');
      await expect(dialog).toContainText('O03 and X2 verified');
      assert.deepEqual(await report(),['spec002:C03','spec007:W03','spec007:W03']);
    } else {
      await press('Use X1 loan station');
      for (const action of ['Set the DHCP helper','Restore the fiber','Allow VLAN 40']) await press(action);
      if (mixed) {
        await expect(button(/^Visit R11/)).toHaveCount(0);
        await press('Check power and carrier');
      } else {
        await press('Visit R11 and R06 for carrier and power');
        await expect(dialog).toContainText('R11 · Backhoe Rift');
        await expect(dialog).toContainText('R06 · Prism Vault');
      }
      await inspect('fiber');
      await press('Visit C06 for the trunk and MAC tables');
      await expect(dialog).toContainText('C06 · Tagbridge');
      await inspect('switch');
      await press('Check routes and DHCP');
      await press('Report restored service');
      await expect(dialog).toContainText('X1 and O04 verified');
      const home='spec007:W04';
      assert.deepEqual(await report(),[mixed?home:'spec001:R11',mixed?home:'spec001:R06','spec002:C06',home,home]);
    }
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),scenario,width,height,'passed');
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
        for (const scenario of ['gate','bridge','city']) {
          for (const [w,h] of [[1280,720],[1440,900],[320,640]]) await check(browser,url,scenario,w,h);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
