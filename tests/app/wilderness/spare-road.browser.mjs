// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T157 · Leave just O06 outstanding. Finish the rehearsal, return by Atlas
// and sign a fresh hearing on the same disposable expedition.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { paths } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';

const examples = {};
const shutdown = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json'));
for (const { image, label } of paths()) {
  if (!label.startsWith('postern/') || !label.endsWith('/E3/core')) continue;
  const ledger = image.episodes.spec007, run = ledger.activeRun, segment = run.activeSegment;
  run.safeState = 'stable-exploration';
  segment.choices['spec007:EW-B2'] = null;
  delete segment.proofs['spec007:O06'];
  segment.journal.evidence = segment.journal.evidence.filter(row =>
    !['spec007:O06','spec007:O24','spec007:lead-great-crossing'].includes(row.subjectId));
  ledger.collection.itemIds = ledger.collection.itemIds.filter(id => !id.endsWith('quartermasters-invitation'));
  image.outcomeHistory.pop();
  examples[label.split('/')[1]] = image;
  // A later city shutdown must leave the original service and dispatch intact.
  if (label.includes('/DUAL/')) {
    image.episodes.spec002 = shutdown.episodes.spec002;
    image.outcomeHistory.push(shutdown.outcomeHistory.at(-1));
  }
}
const root = await mkdtemp(join(tmpdir(),'nq-spare-'));
const config = { configFile:'tests/e2e/support/wilderness/vite.config.ts', logLevel:'error',
  cacheDir:join(root,'cache'), build:{outDir:join(root,'game')}, preview:{host:'127.0.0.1',port:0},
  plugins:[{ name:'spare-road', enforce:'pre', transform(_,id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      import { mountGuestFieldwork } from './mount.ts';
      import { mountRoad } from '/src/app/wilderness/W06.ts';
      import { mountHarbor, harborTools } from '/src/app/wilderness/W24.ts';
      import { game } from '/tests/app/wilderness/road-campaign.ts';
      const host = game((${JSON.stringify(examples)})[location.search.slice(1)]);
      const road = {id:'W06', title:'The Stone Road of Sir Static', mount(ctx) {
        host.move('W06','atlas');
        mountRoad(ctx,host);
      }};
      const harbor = {id:'W24', title:'The Last Router and the Great Crossing', toolText:harborTools, mount(ctx) {
        host.move('W24','atlas');
        mountHarbor(ctx,host);
      }};
      mountGuestFieldwork(document.querySelector('main'),[road,harbor],road,{
        onVisit({room}) {
          // The guest frame caches rooms. On the second visit move the
          // same campaign before inspecting the retained field report.
          if (room==='W06' && host.current().episodes.spec007.activeRun.roomId!=='spec007:W06')
            host.move('W06','atlas');
        }
      });
      window.readRecord = () => ({image:host.current(),installs:host.state.installs});
    `;
  } }] };

const endings = ['The Long Road Home','The Living Wilderness','The Master of Two Worlds','The Responsible Closure'];
async function play(browser,url,accord,index) {
  const ending = endings[index-1], dual = accord === 'DUAL';
  const width = [0,1280,1440,1280,dual?320:1440][index], height = [0,720,900,720,dual?640:900][index];
  const context = await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
  const page = await context.newPage(), errors = [];
  const dialog = page.getByRole('dialog').filter({visible:true}), letter = dialog.locator('.nq-dispatch');
  const button = name => page.getByRole('button',{name,exact:typeof name==='string'});
  const click = name => button(name).click();
  const key = name => page.keyboard.press(name);
  const select = (name,value) => dialog.locator('select[name="'+name+'"]').selectOption(value);
  const choose = (name,value) => dialog.locator('input[name="'+name+'"][value="'+value+'"]').check();
  const record = () => page.evaluate(() => window.readRecord());
  const checkCity = async () => {
    await expect(letter).toContainText('IC-E1 · Original letter filed at C12');
    await expect(letter).toContainText('The restored city span showed local resilience only.');
    await expect(letter).toContainText(dual ? 'Iron City now · IC-E3 seals the Postern' : 'Iron City now · The IC-E1 handover is filed');
    await expect(letter).not.toContainText('The Dead Letter');
  };
  page.setDefaultTimeout(5000);
  page.on('pageerror',e => errors.push(e.message));
  await context.route('**/*',route => {
    if (route.request().url().startsWith(url.origin+'/') && route.request().method()==='GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  try {
    await page.goto(url.href+'?'+accord);
    await expect(button('Look at drawbridge')).toBeVisible();
    const first = await record();
    const before = first.image.episodes.spec007.activeRun;
    assert.equal(before.activeSegment.proofs['spec007:O06'],undefined);
    assert.equal(first.installs,0);
    await click(/^Use( U)?$/);
    await click('Use drawbridge');
    await checkCity();
    await expect(letter).toContainText('O06 · Fieldwork outstanding');
    await choose('pin',dual?'policy':'host');
    await click('Test the intact road');
    await click('Break the distant bridge');
    await expect(dialog).toContainText('primary-only probe times out');
    await expect(dialog).toContainText('Single-hop BFD stays up');
    await choose('detector','primary-echo');
    await click('Send the observation');
    await choose('share','no');
    await click('Attach Track 1');
    await choose('primary','unverified');
    await click('Repair the bridge');
    await choose('installed','B10');
    await click('Wait for the probe');
    await click('Lift the Null0 stone');
    await click('Restore Null0 and test both addresses');
    for (const [key,value] of Object.entries({before:'Primary',detour:'Spare',restored:'Primary',child:'deliver',unused:'discard'}))
      await choose(key,value);
    await click('File the road report');
    await checkCity();
    const road = await record(), proof = road.image.episodes.spec007.activeRun.activeSegment.proofs['spec007:O06'];
    assert.ok(proof && road.installs===1);
    await expect(letter).toContainText('O06 · '+proof);
    await expect(letter).toContainText('floating backup carried the courier’s test');
    await expect(letter).not.toContainText('carried the letter');
    await key('Escape');
    await click('Game');
    await click(/^W24 ·/);
    await expect(page.locator('.nq-guest-stage')).toContainText('23/23 proofs');
    if (width===320) {
      await click('Sound and reading');
      await dialog.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
    }
    await click(/^Use( U)?$/);
    await click('Use Last Router');
    await expect(dialog).toContainText('Signed '+accord+' Accord');
    const leak = index===4 && !dual;
    if (index!==4) await select('summary','restored');
    if (index===1) await select('route','s32');
    else if (!leak) await select('policy','reject');
    if (index===3) await select('families','both');
    await select('prediction',leak?'P':'L');
    await click('Send the letter');
    if (index===4) {
      for (const name of ['risk','finding','retest']) await select(name,leak?'leak':'gap');
      await click('Prepare report for Atlas');
    }
    await click('Review '+ending);
    await expect(button('Back to preparation')).toBeFocused();
    await expect(letter).toHaveCount(0);
    assert.equal((await record()).installs,1);
    await key('Tab');
    await expect(button('Sign '+ending)).toBeFocused();
    await key('Enter');
    await checkCity();
    await expect(letter.getByRole('heading')).toHaveText('The Spare Road · '+accord+' Accord · '+ending);
    const signed = await record(), after = signed.image.episodes.spec007.activeRun;
    const verdict = after.activeSegment.choices['spec007:EW-B2'];
    assert.equal(signed.installs,2);
    assert.equal(verdict.option,'spec007:EW-E'+index);
    assert.equal(verdict.proofIds[5],proof);
    assert.deepEqual(after.origin,before.origin);
    assert.deepEqual(after.activeSegment.choices['spec007:EW-B1'],before.activeSegment.choices['spec007:EW-B1']);
    for (const id of ['spec001','spec002']) assert.deepEqual(signed.image.episodes[id],first.image.episodes[id]);
    const text = await letter.innerText();
    assert.equal(text.includes('Root Bailiff pins both maps'),index!==4);
    assert.equal(text.includes('IPv4 · Out M → G → L → H · Reply H → L → R → G → M'),index!==4);
    assert.equal(text.includes('IPv6 · Out'),index===3);
    assert.equal(text.includes('verified NAT64 in both directions'),index===3);
    if (index===1) assert.match(text,/tracked route via .* floating backup via .* leak remains unfiltered/);
    else if (index===4) {
      assert.match(text,/Root Bailiff draws a gap/);
      assert.ok(text.includes(leak?'Delivery remains unverified':'The return remains unverified'));
    } else assert.ok(text.includes(dual?'EIGRP switched to a feasible successor':'OSPF recalculated the shortest paths'));
    if (width===320) await letter.evaluate(e => e.scrollIntoView({block:'start'}));
    if (process.argv[2]) await page.screenshot({animations:'disabled',
      path:join(process.argv[2],browser.browserType().name()+'-'+accord+'-E'+index+'.png')});
    const summary = letter.getByText('Dispatch record',{exact:true});
    for (let n=0;n<8 && !await summary.evaluate(e=>document.activeElement===e);n++) await key('Tab');
    await expect(summary).toBeFocused();
    await key('Enter');
    const {sourceRunId,verdictId,leadId} = before.origin;
    for (const value of [before.runId,before.activeSegment.segmentId,sourceRunId,verdictId,leadId,proof,verdict.operationId])
      await expect(letter.getByText(value)).toBeVisible();
    assert.ok(await letter.evaluate(e => e.scrollWidth<=e.clientWidth+1 && e.closest('dialog').scrollWidth<=e.closest('dialog').clientWidth+1));
    if (index===1 || index===4) {
      const axe = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(axe.violations.map(v => [v.id,v.nodes[0].target]),[]);
    }
    await key('Tab');
    await expect(button('Continue')).toBeFocused();
    await key('Enter');
    await expect(dialog).toContainText('Quartermaster’s Invitation');
    await expect(dialog).toContainText('future boundary');
    await expect(letter).toHaveCount(0);
    await key('Escape');
    await click('Use Last Router');
    await checkCity();
    assert.equal(await letter.innerText(),text);
    assert.deepEqual(await record(),signed);
    await key('Escape');
    await click('Game');
    await click(/^W06 ·/);
    await click('Look at drawbridge');
    await checkCity();
    await expect(letter.getByRole('heading')).toContainText(ending);
    await expect(letter).toContainText('O06 · '+proof);
    await expect(dialog).toContainText('The letter stayed sealed here');
    await expect(dialog).not.toContainText('The letter is still sealed');
    assert.equal((await record()).installs,2);
    console.log(browser.browserType().name(),browser.version(),width,accord,index,'passed');
  } finally {
    await context.close();
    assert.deepEqual(errors,[]);
  }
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
        for (const accord of ['Link-State','DUAL']) for (const index of [1,2,3,4]) await play(browser,url,accord,index);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
