// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T161. Launch a private W24 build on the ten actual routes from the
// companion state test. Exercise the room's own controls and text.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { build, createServer, preview } from 'vite';

const stories = {
  direct:['The Blank Atlas','Atlas fills the blank page','Journey unverified','no Underworld or Iron City achievement','No city receipt.'],
  span:['The Spare Road','Root Bailiff pins both maps','Root Bailiff draws a gap','local resilience only','IC-E1 · Original letter'],
  courier:['The Last Courier','courier follows your finger back to M','courier slips a copy',
    'missing city span stayed on the next shift’s list','IC-E2 · Original letter'],
  archive:['The Dead Letter','Postmistress files your round trip','Postmistress files a copy',
    'no packet through the isolated city','Archived copy. The old receipt covers only the local gateway.'],
  compact:['The Dead Letter','Postmistress files your round trip','Postmistress files a copy',
    'no packet through the isolated city','Supplied example. Old receipt left blank.'],
};
const names = ['The Long Road Home','The Living Wilderness','The Master of Two Worlds','The Responsible Closure'];
const variants = ['tracked','dynamic','both','gap','leak','host','native'];
const selected = { tracked:1,dynamic:2,both:3,gap:4,leak:4,host:1,native:2 };

async function arrivals(root) {
  const server = await createServer({configFile:false,envDir:false,publicDir:false,logLevel:'error',
    cacheDir:join(root,'walk'),server:{middlewareMode:true,watch:null,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}});
  try {
    const {journey,starts,accords} = await server.ssrLoadModule('/tests/state/wilderness/verdict-journey.ts');
    const inputs = {};
    for (const start of starts) for (const accord of accords) {
      const {ordinary,extended} = await journey(start,accord);
      inputs[start+'-'+accord] = ordinary;
      inputs[start+'-'+accord+'-X6'] = extended;
    }
    assert.equal(Object.keys(inputs).length,20);
    return inputs;
  } finally { await server.close(); }
}

async function inspect(page,url,inputs,start,accord,variant) {
  const end = selected[variant], closing = end===4, both = end===3, extra = ['host','native'].includes(variant);
  const sample = start+'-'+accord+(both?'-X6':'');
  const {runId,origin,activeSegment:s} = inputs[sample].episodes.spec007.activeRun;
  const [title,reply,report,limit,provenance] = stories[start];
  const name = names[end-1];
  const narrow = extra;
  await page.setViewportSize(narrow?{width:320,height:640}:accord==='DUAL'?{width:1440,height:900}:{width:1280,height:720});
  await page.goto(url+'?'+sample);
  const button = name=>page.getByRole('button',{name,exact:typeof name==='string'});
  const dialog = page.getByRole('dialog').filter({visible:true});
  const select = (key,value)=>dialog.locator('select[name="'+key+'"]').selectOption(value);
  const state = ()=>page.evaluate(()=>window.report());
  const fit = async node=>assert.ok(await node.evaluate(e=>e.scrollWidth<=e.clientWidth+1
    && document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
  await expect(page.locator('.nq-guest-stage')).toContainText('23/23 proofs · '+accord);
  if (narrow) {
    await button('Sound and reading').click();
    await page.getByRole('combobox',{name:'Text size'}).selectOption('200');
    await page.keyboard.press('Escape');
  }
  await button(/^Use( U)?$/).click();
  await button('Use Last Router').click();
  if (variant!=='gap') await select('summary','restored');
  if (variant!=='leak' && variant!=='host') await select('policy','reject');
  if (end===1) await select('route',extra?'s32':'s24');
  if (both || extra) await select('families',both?'both':'native');
  await select('prediction',variant==='leak'?'P':'L');
  await button('Send the letter').click();
  if (closing) {
    await expect(button(/^Review The/)).toHaveCount(0);
    for (const key of ['risk','finding','retest']) await select(key,variant);
    await button('Prepare report for Atlas').click();
  }
  assert.deepEqual(await button(/^Review The/).allTextContents(),(both?[names[1],name]:[name]).map(t=>'Review '+t));
  await button('Review '+name).click();
  await expect(button('Back to preparation')).toBeFocused();
  await expect(page.locator('.nq-dispatch')).toHaveCount(0);
  assert.equal((await state()).installs,0);
  await page.keyboard.press('Tab');
  await expect(button('Sign '+name)).toBeFocused();
  await page.keyboard.press('Enter');
  const panel = dialog.locator('.nq-dispatch');
  await expect(panel.getByRole('heading')).toHaveText(title+' · '+accord+' Accord · '+name);
  const signed = await state();
  const verdict = signed.choices['spec007:EW-B2'];
  assert.equal(signed.installs,1);
  assert.equal(signed.invitations,1);
  assert.equal(signed.verdict,'spec007:EW-E'+end);
  assert.deepEqual(signed.proofs,s.proofs);
  assert.equal(verdict.accordOperationId,s.choices['spec007:EW-B1'].operationId);
  for (const text of [closing?report:reply,limit,provenance]) await expect(panel).toContainText(text);
  await expect(panel).not.toContainText(closing?reply:report);
  if (origin.kind==='dead-letter') await expect(panel).toContainText('IC-E3 seals the Postern in both directions.');
  if (closing) {
    await expect(dialog).toContainText('Both families remain unverified. The onward question stays open.');
    await expect(panel).toContainText(variant==='gap'?'Restore the missing summary at L':'Filter the leak and test both ways');
    await expect(panel).not.toContainText(' · Reply ');
  } else {
    const path = ' · Out M → G → L → H · Reply H → L → R → G → M';
    await expect(panel).toContainText('IPv4'+path);
    if (end===1) await expect(panel).toContainText('Keep watch over this manual route.');
    else await expect(panel).toContainText(accord==='DUAL'?'EIGRP switched to a feasible successor':'OSPF recalculated the shortest paths');
    if (variant==='host') await expect(panel).toContainText('The leak remains unfiltered. The detour protects this letter only.');
    if (both) {
      await expect(panel).toContainText('IPv6'+path);
      await expect(panel).toContainText('The separate W23 test verified NAT64 in both directions.');
    } else await expect(panel).not.toContainText('IPv6'+path);
  }
  await panel.getByText('Dispatch record',{exact:true}).click();
  const record = await panel.innerText();
  for (const id of [runId,s.segmentId,verdict.operationId,verdict.accordOperationId,
    s.proofs[start==='span'?'spec007:O06':start==='courier'?'spec007:O05':'spec007:O01'],
    origin.sourceRunId,origin.verdictId,origin.shutdownRunId,origin.shutdownVerdictId,origin.leadId].filter(Boolean))
    assert.ok(record.includes(id),id);
  assert.equal(record.includes('C12 receipt · '),!!origin.leadId);
  await fit(panel);
  await button('Continue').click();
  for (const text of ['Hearing closed.','The Quartermaster’s Invitation is yours.','Bundle 2 is missing.',
    'Who makes sure everything arrives?','Quartermaster’s examples · separate from your letter',
    'IPv4 Protocol · '+(closing?'no card recorded':'6, 17'),'IPv6 Next Header · '+(both?'17, 60':'no card recorded'),
    'IPv4 · '+(closing?'not verified':'verified'),'IPv6 · '+(both||extra?'verified':'not verified'),
    origin.leadId?'Gateway received locally; onward route unknown.':'No C12 receipt for this letter.',
    closing?'Delivery remains unverified. The onward question stays open.':'Onward question closed for the IPv4 pair in this test.'])
    await expect(dialog).toContainText(text);
  if (origin.kind==='dead-letter' || start==='direct') await expect(dialog).toContainText('Field test only');
  if (origin.kind==='dead-letter') await expect(dialog).toContainText('IC-E3 keeps the Postern sealed in both directions.');
  if (closing) {
    await expect(dialog).not.toContainText('The reply reached the messenger at M.');
    await expect(dialog).toContainText(variant==='gap'?'H received the letter, but L lacked the return summary':'G selected the leaked /25 through P');
  }
  await fit(dialog);
  assert.deepEqual(await state(),signed);
}

const root = await mkdtemp(join(tmpdir(),'nq-verdict-origins-'));
try {
  const inputs = await arrivals(root);
  const config = {configFile:'tests/e2e/support/wilderness/vite.config.ts',logLevel:'error',
    cacheDir:join(root,'assets'),build:{outDir:join(root,'game')},preview:{host:'127.0.0.1',port:0},
    plugins:[{name:'played-harbor',enforce:'pre',transform(code,id) {
      if (id.endsWith('/harbor-browser-entry.mjs')) return 'const harborArrivals='+JSON.stringify(inputs)+';\n'+code;
      if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/harbor-browser-entry.mjs';";
    }}]};
  await build(config);
  const server = await preview(config);
  try {
    const origin = 'http://127.0.0.1:'+server.httpServer.address().port;
    const url = origin+'/arcade/play/network-quest/tests/e2e/support/wilderness/index.html';
    const browser = await chromium.launch({headless:true,args:['--mute-audio']});
    try {
      const ctx = await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block'});
      const errors = [];
      await ctx.route('**/*',route=>{
        if (route.request().url().startsWith(origin+'/') && route.request().method()==='GET') return route.continue();
        errors.push('Unexpected request');
        return route.abort();
      });
      const page = await ctx.newPage();
      page.setDefaultTimeout(6500);
      page.on('pageerror',error=>errors.push(error.message));
      let count = 0;
      for (const start of Object.keys(stories)) for (const accord of ['Link-State','DUAL']) {
        for (const variant of variants) {
          try { await inspect(page,url,inputs,start,accord,variant); }
          catch (error) { console.error(start,accord,variant); throw error; }
          assert.deepEqual(errors,[]);
          count++;
        }
        console.log(start,accord,variants.join(' '),'passed');
      }
      assert.equal(count,70);
      console.log('Chromium',browser.version(),count,'signatures, dispatches, records and safe debriefs. 20 at 320 × 640 and 200% text.');
      await ctx.close();
    } finally { await browser.close(); }
  } finally { await server.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
