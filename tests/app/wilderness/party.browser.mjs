// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { paths } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';

const arrival = [...paths()].find(p=>p.label==='minimum/Link-State/E3/core').image;
const root = await mkdtemp(join(tmpdir(),'nq-party-'));
const config = {configFile:'tests/e2e/support/wilderness/vite.config.ts', logLevel:'error',
  cacheDir:join(root,'cache'), build:{outDir:join(root,'game')}, preview:{host:'127.0.0.1',port:0},
  plugins:[{name:'party',enforce:'pre',transform(code,id){
    if(id.endsWith('/party-browser-entry.mjs'))return 'const hearingImage='+JSON.stringify(arrival)+';\n'+code;
    if(id.endsWith('/tests/e2e/support/wilderness/guest.ts'))return "import '/tests/app/wilderness/party-browser-entry.mjs';";
  }}]};
const all = [
  ['Atlas','Route book','Return path check'],
  ['The ARP Seal','Neighbour cache clock','Proxy ARP','Gratuitous ARP'],
  ['Photon','Carrier check','Optical meter'],
  ['Count Downula','Traceroute candles','Hop Limit candles'],
  ['Echo the Bat','Ping and probe replies','Size errors'],
  ['The Black Hole','Null0 lookup','Summary gap check'],
  ['Border Guardian Phoenix','BGP session log','RPKI origin check'],
  ['Nadia','NS, NA, RS and RA cards'],
];

async function exercise(browser,url,width,height,scale,gap) {
  const engine = browser.browserType().name(), keys=width===1280, touch=width<500;
  const profile=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:touch,serviceWorkers:'block'});
  const page=await profile.newPage(), errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.setDefaultTimeout(7000);
  await profile.route('**/*',r=>{
    if(r.request().method()==='GET' && r.request().url().startsWith(url.origin+'/'))return r.continue();
    errors.push('Unexpected request'); return r.abort();
  });
  const button = name=>page.getByRole('button',{name,exact:true});
  const party = page.getByRole('dialog',{name:'Party'});
  const key = k=>page.keyboard.press(k);
  const read = ()=>page.evaluate(()=>window.report());
  async function tabTo(target) {
    for(let n=0;n<48;n++) {
      if(await target.evaluate(e=>document.activeElement===e)) return;
      await key('Tab');
    }
    throw Error('Tab missed '+target);
  }
  async function press(name) {
    const b=button(name);
    if(keys){await tabTo(b);await key('Enter');}
    else if(touch)await b.tap();
    else await b.click();
  }
  const select = page.getByRole('combobox',{name:'Companion'});
  async function choose(name) {
    const index=await select.evaluate((e,n)=>[...e.options].findIndex(o=>o.text.startsWith(n+' ·')),name);
    assert.ok(index>=0,name);
    if(keys){
      await tabTo(select);
      await page.keyboard.type(name.slice(0,5));
      await key('Tab');
    } else await select.selectOption({index});
    await expect(party.getByRole('heading',{name,exact:true})).toBeVisible();
  }
  async function fit(tag) {
    const bounds = await party.evaluate(p=>({width:p.clientWidth,scroll:p.scrollWidth,
      missed:[...p.querySelectorAll('button,select')].filter(b=>b.offsetHeight<44||b.offsetWidth<44).map(b=>b.textContent)}));
    assert.ok(bounds.scroll<=bounds.width+1,JSON.stringify(bounds));
    assert.deepEqual(bounds.missed,[]);
    if(process.argv[2])await page.screenshot({path:join(process.argv[2],engine+'-'+width+'-'+scale+'-'+tag+'.png')});
  }
  async function show(label) {
    const before = await read();
    await press('Use '+label);
    const proof = party.locator('.nq-trail-reading');
    const first = await proof.innerText();
    assert.ok(first.length>30,label);
    const note = party.locator('details p');
    await expect(note).toBeVisible();
    const explanation = await note.innerText();
    if(label==='Compare Neighbours'||label==='Route book'){
      await fit(label==='Route book'?'routes':'pair');
      const scan=await new AxeBuilder({page}).include('.nq-guest-reader[open]').analyze();
      assert.deepEqual(scan.violations.map(r=>[r.id,r.nodes.map(n=>n.failureSummary)]),[]);
    }
    await press('Inspect solo · '+label);
    assert.equal(await proof.innerText(),first);
    await expect(note).toBeHidden();
    const summary=party.locator('summary');
    if (keys) {await tabTo(summary);await key('Enter');}
    else if (touch) await summary.tap();
    else await summary.click();
    await expect(note).toBeVisible();
    assert.equal(await note.innerText(),explanation);
    assert.deepEqual(await read(),before);
  }
  try {
    const first=!gap&&(keys||width===390);
    await page.goto(url.href+(first?'?new':gap==='creek'?'?creek':''));
    await expect(button('Party')).toBeVisible();
    if(scale>100) {
      await page.locator('select[aria-label="Text size"]').evaluate((e,size)=>{
        e.value=String(size);e.dispatchEvent(new Event('change',{bubbles:true}));
      },scale);
    }
    const toolbar = page.locator('.nq-game-toolbar:visible button:visible');
    assert.equal(await toolbar.count(),10);
    const bounds=()=>toolbar.evaluateAll(bs=>bs.map(b=>[b.offsetLeft,b.offsetTop,b.offsetWidth,b.offsetHeight]));
    const rail=await bounds(), initial=await read();
    await press('Party');
    await expect(party).toBeVisible();
    if (!gap) await fit('open');
    if(gap) {
      await press('Travel solo');
      for (const name of ['Count Downula','The Black Hole']) {
        await choose(name);
        await press('Travel with '+name);
      }
      await show('Null0 lookup');
      await fit(gap);
      const scan=await new AxeBuilder({page}).include('.nq-guest-reader[open]').analyze();
      const hit=()=>button('Travel solo').evaluate(b=>{
        const r=b.getBoundingClientRect();
        return [r.top+1,r.bottom-1].every(y=>b.contains(document.elementFromPoint(r.left+r.width/2,y)));
      });
      if(gap==='creek')assert.equal(await hit(),true,'Travel solo under reader bar');
      await tabTo(button('Travel solo'));
      assert.equal(await hit(),true,'Focused Travel solo obscured');
      assert.deepEqual(scan.violations.map(r=>[r.id,r.nodes.map(n=>n.failureSummary)]),[]);
      await press('Close party');
      await expect(button('Party')).toBeFocused();
      await press('Party');
    } else if(first) {
      await choose('Atlas');
      await press('Travel with Atlas');
      await show('Route book');
      await choose('Photon');
      await press('Travel with Photon');
      await choose('The ARP Seal');
      await press('Travel with The ARP Seal');
      await expect(party).toContainText('Both places are taken');
      assert.equal((await read()).active.length,2);
      await fit('full');
      await press('Travel solo');
      await press('Inspect solo · Neighbour cache clock');
      await expect(party).toContainText('60000 ms · expired');
      await key('Escape');
      await expect(button('Party')).toBeFocused();
      await press('Party');
      await expect(party).toContainText('Travelling solo');
    } else {
      for(const [name,...labels] of width===1440 ? all : [all.at(-1)]) {
        await press('Travel solo');
        await choose(name);
        await press('Travel with '+name);
        for (const label of labels) await show(label);
      }
      await choose('The ARP Seal');
      await press('Travel with The ARP Seal');
      await show('Compare Neighbours');
      await choose('Nadia');
      await show('Compare Neighbours');
      await page.evaluate(()=>window.revoke());
      await press('Rest Nadia');
      await expect(party).toContainText('Return to the room');
      await expect(party.getByRole('button')).toHaveCount(1);
      assert.equal((await read()).active.length,2);
      await fit('blocked');
    }
    await press('Back to room');
    await expect(button('Party')).toBeFocused();
    assert.deepEqual(await bounds(),rail);
    assert.deepEqual((await read()).segment,initial.segment);
    await page.evaluate(()=>window.dispose());
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),width,height,scale,'passed');
  } finally {await profile.close();}
}
try {
  await build(config);
  const server=await preview(config);
  try {
    const url=new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html','http://127.0.0.1:'+server.httpServer.address().port);
    for(const engine of [chromium,firefox]) {
      const browser=await engine.launch(engine===chromium?{headless:true,args:['--mute-audio']}:
        {headless:true,firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}});
      try {
        for(const sample of [[1280,720,100,'creek'],[1280,720,100,'harbor'],[1280,720,100],[1440,900,100],[390,844,100],[320,640,200]])await exercise(browser,url,...sample);
      } finally {await browser.close();}
    }
  } finally {await server.close();}
} finally {await rm(root,{recursive:true,force:true});}
