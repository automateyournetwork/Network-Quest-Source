// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium,expect,firefox } from '@playwright/test';
import { build,preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(),'nq-accord-'));
const config = { configFile:'tests/e2e/support/wilderness/vite.config.ts',logLevel:'error',
  cacheDir:join(root,'cache'),build:{ outDir:join(root,'game') },preview:{ host:'127.0.0.1',port:0 },
  plugins:[{ name:'accord',enforce:'pre',transform(code,id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/accord-browser-entry.mjs';";
  } }] };

async function play(browser,url,width,height,scale,mode,option) {
  const engine = browser.browserType().name(), touch = width < 500, keyboard = width === 1280;
  const ctx = await browser.newContext({ viewport:{ width,height },reducedMotion:'reduce',hasTouch:touch,serviceWorkers:'block' });
  const page = await ctx.newPage(), errors = [], calls = [];
  page.on('pageerror',error => { console.error(error.message); errors.push(error.message); });
  page.setDefaultTimeout(5000);
  await ctx.route('**/*',route => {
    if (route.request().url().startsWith(url.origin + '/') && route.request().method() === 'GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  let receipt;
  await page.exposeFunction('submitAccord',(image,request) => {
    calls.push(request);
    if (!receipt) receipt = JSON.parse(execFileSync(process.env.NQ_PHP_BIN ?? 'php',
      ['-d','auto_prepend_file=', '-d','auto_append_file=', 'tests/state/wilderness/accord.php'],
      { input:JSON.stringify([image,request,'inline']),encoding:'utf8',env:{ LANG:'C',LC_ALL:'C' },timeout:15000 }));
    if (width === 390 && calls.length === 1) throw Error('Lost reply');
    return receipt;
  });
  const body = page.locator('body');
  const button = name => page.getByRole('button',{ name,exact:typeof name === 'string' });
  const key = name => page.keyboard.press(name);
  const tabTo = async target => {
    await expect(target).toBeVisible();
    for (let i=0;i<60;i++) {
      if (await target.evaluate(e => document.activeElement === e)) return;
      await key('Tab');
    }
    throw Error('Tab missed ' + target);
  };
  const press = async name => {
    const control = button(name);
    if (touch) return control.tap();
    if (!keyboard) return control.click();
    await tabTo(control);
    await key('Enter');
  };
  const shot = async label => {
    if (process.argv[2]) await page.screenshot({ animations:'disabled',
      path:join(process.argv[2],[engine,width,scale,label].join('-') + '.png') });
  };
  const read = () => page.evaluate(() => window.readAccord());
  const back = 'Back to preparation';
  const opening = name => 'Review ' + name + ' Accord';
  const signing = name => 'Sign the ' + name + ' Accord';
  const close = () => touch ? press('Back to room') : key('Escape');
  async function web() {
    await expect(button(/^Review .*Accord$/)).toHaveCount(0);
    await press('Compare the neighbours');
    const field = async (name,value) => {
      await tabTo(page.locator('input[name="' + name + '"]'));
      await page.keyboard.type(String(value));
    };
    await field('area',0);
    for (const phase of ['before','after']) {
      const first = phase === 'before';
      for (const [router,cost] of Object.entries({ C:5,E:7,B:first ? 8 : 10,D:first ? 9 : 11 })) await field(phase+router,cost);
      for (const path of first ? ['ACBD'] : ['ABD','ACED']) {
        await tabTo(page.locator('input[name="' + phase + 'Path"][value="' + path + '"]'));
        await key('Space');
      }
    }
    for (const label of ['Repair and send Hellos','Run SPF from A','Cut C–B','Recalculate the web','File both trees']) {
      await expect(button(/^Review .*Accord$/)).toHaveCount(0);
      await press(label);
    }
  }
  try {
    await page.goto(url.href + '?' + mode);
    await expect(page.locator('.nq-guest-stage')).toContainText('The Spider’s Perfect Web',{ timeout:15000 });
    if (mode === 'play') await checkToolbar(page,engine);
    if (scale === 200) {
      await press('Sound and reading');
      await page.getByRole('combobox',{ name:'Text size' }).selectOption('200');
      if (touch) await press('Text scene');
      await key('Escape');
    }
    await press(/^Use(?:$| U$)/);
    await press('Use Dijkstra');
    if (mode === 'play') await web();
    const before = await read();
    assert.equal(before.installs,3);
    assert.equal(before.signature,null);
    await expect(button(/^Review .*Accord$/)).toHaveCount(2);
    const dispatch = page.locator('.nq-dispatch');
    await expect(dispatch).toContainText('The Blank Atlas');
    await expect(dispatch).toContainText('Both Accords');
    await expect(dispatch).toContainText('No city receipt');
    if (mode === 'play') {
      await tabTo(page.getByText('How to read the harp',{ exact:true }));
      await key('Space');
    }
    await shot('preparation');
    for (const choice of ['Link-State','DUAL']) {
      const openingButton = button(opening(choice));
      if (keyboard) {
        await tabTo(openingButton);
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
      } else await press(opening(choice));
      const modal = page.getByRole('dialog',{ name:signing(choice) + '?',exact:true });
      await expect(button(back)).toBeFocused();
      await expect(modal).toContainText(choice === 'DUAL' ? 'Abraham' : 'Eddie');
      await expect(modal).toContainText('X4–X7');
      await expect(modal).toContainText('O01–O24');
      await expect(modal).toContainText(mode === 'account' ? /account records/i : /memory/i);
      assert.ok(await modal.evaluate(e => e.scrollWidth <= e.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1));
      await shot(choice);
      if (mode === 'play') {
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
        assert.deepEqual(axe.violations.map(v => [v.id,v.nodes[0].target]),[]);
      }
      await key('Tab');
      const sign = button(signing(choice));
      await expect(sign).toBeFocused();
      await expect(sign).toBeInViewport();
      assert.ok(await sign.evaluate(e => e.clientHeight >= 42));
      await sign.dispatchEvent('keydown',{ key:'Enter',repeat:true,bubbles:true,cancelable:true });
      await expect(modal).toBeVisible();
      if (choice === 'Link-State' && !touch) await key('Escape');
      else await press(back);
      await expect(openingButton).toBeFocused();
      assert.deepEqual(await read(),before);
      if (mode === 'play') await expect(page.getByText(/^Shortest Path First .*starts at A/)).toBeVisible();
      assert.equal(calls.length,0);
    }
    if (!keyboard && !touch) {
      await button(opening(option)).dblclick();
      await expect(button(back)).toBeFocused();
      assert.equal(calls.length,0);
    } else await press(opening(option));
    if (mode === 'revoke') await page.evaluate(() => window.revoke());
    await press(signing(option));
    if (mode === 'revoke') {
      await expect(body).toContainText('visit changed');
      await shot('revoked');
      assert.deepEqual(await read(),before);
    } else {
      if (width === 1440) {
        await expect(body).toContainText('Waiting for the account record');
        await close();
        await press('Use Dijkstra');
        await expect(button(/^Review .*Accord$/)).toHaveCount(0);
        await page.evaluate(() => window.releaseReply());
      }
      if (width === 390) {
        await expect(body).toContainText('unconfirmed');
        await shot('unconfirmed');
        assert.deepEqual(await read(),before);
        await close();
        await press('Use Dijkstra');
        await press('Retry the same signature');
        assert.deepEqual(calls[0],calls[1]);
      }
      await expect(body).toContainText(option + ' Accord signed');
      await expect(dispatch).toContainText('The Blank Atlas · ' + option + ' Accord');
      await expect(dispatch).not.toContainText('Both Accords');
      await expect(dispatch).toContainText(option === 'DUAL' ? 'feasible successor' : 'shortest paths');
      await expect(button(/^Review .*Accord$/)).toHaveCount(0);
      if (mode === 'account') await expect(body).toContainText('Recorded on your account');
      await shot('signed');
      const after = await read();
      assert.equal(after.signature.option,option);
      assert.equal(after.installs,4);
      await close();
      await expect(button('Use Dijkstra')).toBeFocused();
      await page.evaluate(() => window.revisit());
      await press('Use Dijkstra');
      await expect(body).toContainText(option + ' Accord already signed');
      await expect(dispatch).toContainText(after.signature.operationId);
      await expect(button(/^Review .*Accord$/)).toHaveCount(0);
      assert.deepEqual((await read()).signature,after.signature);
      assert.equal((await read()).installs,4);
    }
    assert.equal(calls.length,mode === 'account' ? (width === 390 ? 2 : 1) : 0);
    await close();
    await page.evaluate(() => window.unmountRoom());
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),width,height,scale,mode,option,'passed');
  } finally { await ctx.close(); }
}
try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium,firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless:true,args:['--mute-audio'] }
        : { headless:true,firefoxUserPrefs:{ 'media.volume_scale':'0.0','media.autoplay.default':5 } });
      try {
        for (const sample of [[1280,720,100,'play','DUAL'],[1440,900,100,'account','Link-State'],
          [1280,720,200,'revoke','DUAL'],[390,844,100,'account','DUAL'],[320,640,200,'guest','Link-State']]) {
          await play(browser,url,...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{ recursive:true,force:true }); }
