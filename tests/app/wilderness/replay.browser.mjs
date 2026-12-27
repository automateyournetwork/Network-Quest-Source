// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T159 · Connected walk and a disposable bound register. No external service.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const entry = `
  import { openWalk } from '/docs/evidence/spec007/review/walk-frame.mjs';
  import { universesStops } from '/docs/evidence/spec007/review/universes-stops.mjs';
  import { mountPostern } from '/src/app/wilderness/W01.ts';
  import { mountHarbor, harborTools } from '/src/app/wilderness/W24.ts';
  import { admitWildernessCampaign } from '/src/state/wilderness/postern.ts';
  import { createWildernessAccess } from '/src/state/wilderness/access.ts';
  import { createAccountReplay } from '/src/state/wilderness/replay.ts';
  import { createWildernessSlot } from '/src/ui/wilderness/slot.ts';
  import maximum from '/specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json';
  import hearing from '/specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json';
  import archive from '/specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json';
  import returned from '/specs/007-network-endless-wilderness/contracts/examples/campaign-returned.json';
  const mode = location.search.slice(1);
  const direct = hearing.episodes.spec007;
  // A direct expedition with a later verified city shutdown. Do not reuse the direct marker.
  const changed = {...archive, player:{...archive.player,activeAllyIds:[]}, episodes:{...archive.episodes,
    spec007:{...direct, entry:undefined, earlierEpisodeId:'spec002'}}};
  const image = admitWildernessCampaign(({hearing, changed, returned})[mode] ?? maximum);
  if (!image) throw Error('Bad replay source');
  const stops = [...universesStops,['spec007:W24',[mountHarbor,'Last Router',harborTools]]];
  if (mode === 'failed') {
    let failed = false;
    stops.push(['spec007:W01',[(ctx,field) => {
      if (failed) return mountPostern(ctx,field);
      failed = true;
      ctx.error(() => {});
    },'Postern']]);
  }
  if (mode !== 'account') window.inspect = openWalk(stops,image);
  else {
    const generation=3, revision=1;
    const slot={snapshot:image, revision, savedAt:'2026-12-21T00:00:00Z'};
    const rights=() => ({episode3:true});
    let now={snapshot:image, activity:image.episodes.spec007.activeRun.safeState};
    const current=() => now;
    const access=createWildernessAccess(current,rights);
    const account=() => ({kind:'signed', displayName:'Reader', provider:'github',backed:true,generation,slot});
    let stages=0, discards=0, installs=0;
    const host={current,rights,access,stage(snapshot,destination) {
      stages++;
      return {destination,discard(){ discards++; },install(){
        now={snapshot,activity:destination.activity};
        installs++;
        return true;
      }};
    }};
    const submit=createAccountReplay(host,{
      current:() => ({generation,revision,adventureId:image.adventureId}),
      submit:request => window.sendToFixture(request)
    });
    const register=createWildernessSlot(document,{...host,account,submit,close(){},installGuest(){throw Error('Guest fallback')}});
    document.querySelector('main').append(register.element);
    window.inspect=() => ({image:now.snapshot,slot,stages,discards,installs});
  }
`;
const root = await mkdtemp(join(tmpdir(), 'nq-ew191-'));
const config = { configFile:'tests/e2e/support/wilderness/vite.config.ts',logLevel:'error',
  cacheDir:join(root,'cache'),build:{outDir:join(root,'game')},preview:{host:'127.0.0.1',port:0},
  plugins:[{ name:'t159-guest', enforce:'pre', transform(_,id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return entry;
  } }] };

const replay = 'Replay the Wilderness', back = 'Back to preparation', narrower = 'Return to the Observatory';
const run = image => image.episodes.spec007.activeRun;
const active = image => run(image).activeSegment;
function compare(before, image) {
  const old = run(before), fresh = run(image);
  assert.deepEqual(image.episodes.spec007.archivedRuns,[...before.episodes.spec007.archivedRuns,old]);
  assert.notEqual(fresh.runId,old.runId);
  assert.notEqual(active(image).segmentId,active(before).segmentId);
  assert.equal(fresh.roomId,'spec007:W01');
  assert.equal(fresh.safePositionId,'spec007:W01.entry');
  assert.equal(fresh.replay.fromRunId,old.runId);
  assert.equal(fresh.replay.fromSegmentId,active(before).segmentId);
  assert.deepEqual(fresh.archivedSegments,[]);
  assert.deepEqual(fresh.activeSegment.choices,{'spec007:EW-B1':null,'spec007:EW-B2':null});
  assert.deepEqual(fresh.activeSegment.proofs,{});
  assert.deepEqual(fresh.activeSegment.journal,{mapRoomIds:['spec007:W01'],discoveryIds:[],completedQuestIds:[],
    personalNotes:'',hypotheses:[],assistance:[],evidence:[]});
  assert.deepEqual({...image,episodes:{...image.episodes,spec007:before.episodes.spec007}},before);
  assert.deepEqual(image.episodes.spec007.collection,before.episodes.spec007.collection);
}

async function accountRun(page, url) {
  const php = spawn(process.env.NQ_PHP_BIN ?? 'php',
    ['-d','auto_prepend_file=','-d','auto_append_file=','tests/state/wilderness/replay.php'],
    {env:{LANG:'C',LC_ALL:'C'},stdio:['pipe','pipe','inherit']});
  const done = once(php,'exit');
  const responses = createInterface({input:php.stdout})[Symbol.asyncIterator]();
  const write = data => php.stdin.write(JSON.stringify(data)+'\n');
  const sent = [], replies = [];
  try {
    await page.exposeFunction('sendToFixture',async request => {
      sent.push(request);
      write(request);
      const result = await responses.next();
      if (result.done) throw Error('Fixture ended');
      const {next,...reply} = JSON.parse(result.value);
      replies.push({next,reply});
      if (sent.length === 1) throw Error('First response lost after confirmation');
      return reply;
    });
    await page.goto(url+'?account');
    const inspect = () => page.evaluate(() => window.inspect());
    const before = await inspect();
    write([before.image,'inline']);
    const button = name => page.getByRole('button',{name,exact:true});
    await button(replay).click();
    await expect(button(back)).toBeFocused();
    await expect(page.locator('main')).toContainText('Restoring an older save cannot undo it.');
    await page.keyboard.press('Escape');
    assert.deepEqual(await inspect(),before);
    assert.equal(sent.length,0);
    await button(replay).click();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(button('Retry same operation')).toBeFocused();
    assert.deepEqual(await inspect(),{...before,stages:1,discards:1});
    assert.equal(replies[0].reply.status,200);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toContainText('Replay recorded. The account save is unchanged.');
    const after = await inspect();
    assert.deepEqual(sent,[sent[0],sent[0]]);
    assert.deepEqual(replies,[replies[0],replies[0]]);
    assert.deepEqual(after,{...before,image:replies[0].next,stages:2,discards:1,installs:1});
    compare(before.image,after.image);
    await expect(button(replay)).toHaveCount(0);
    await expect(button(narrower)).toHaveCount(0);
  } finally {
    php.stdin.end();
    assert.deepEqual(await done,[0,null]);
  }
}

async function play(browser,url,mode,width,height,scale,title) {
  const engine = browser.browserType().name();
  const ctx = await browser.newContext({ viewport:{width,height},reducedMotion:'reduce',hasTouch:width<500,serviceWorkers:'block' });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror',e => { console.error(e); errors.push(e.message); });
  await ctx.route('**/*',r => {
    if (r.request().url().startsWith(url.origin+'/') && r.request().method()==='GET') return r.continue();
    errors.push('Unexpected request');
    return r.abort();
  });
  const inspect = () => page.evaluate(() => window.inspect());
  const panel = page.locator('.nq-register-book'), stage = page.locator('.nq-guest-stage');
  const dialog = page.locator('.nq-guest-reader[open]');
  const button = name => page.getByRole('button',{name,exact:typeof name==='string'});
  const key = name => page.keyboard.press(name);
  const press = async name => {
    const target = button(name);
    // A same-location double tap must never count as a confirmation.
    // Tap the separate confirmation at its leading edge after reading.
    if (width<500) return target.tap(await target.evaluate(b=>b.classList.contains('nq-register-confirm'))
      ? {position:{x:22,y:22}} : {});
    if (width===1440) return target.click();
    for (let i=0;i<60;i++) {
      if (await target.evaluate(el=>el===document.activeElement)) return key('Enter');
      await key('Tab');
    }
    throw Error('Tab missed '+name);
  };
  const register = async () => {
    await press('Game');
    await press('Expedition register');
    await expect(panel).toContainText('Guest · This tab only');
  };
  async function audit(label) {
    const size = await dialog.evaluate(root => {
      const controls=Array.from(root.querySelectorAll('.nq-register-book button, summary')).map(el=>el.getBoundingClientRect());
      return [Math.max(document.documentElement.scrollWidth-innerWidth,root.scrollWidth-root.clientWidth,
        ...Array.from(root.querySelectorAll('.nq-register-book *')).filter(e=>e.clientWidth).map(e=>e.scrollWidth-e.clientWidth)),
        Math.min(...controls.map(e=>Math.min(e.width,e.height)))];
    });
    assert.ok(size[0]<=1 && size[1]>=44,mode+' '+label+' '+size);
    if (mode==='signed' || mode==='failed' && label==='history') {
      const report = await new AxeBuilder({page}).include('.nq-guest-reader[open]')
        .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(report.violations.map(v=>[v.id,v.nodes[0].target]),[]);
      console.log(engine,mode,label,'axe',report.passes.length,'passed, incomplete',report.incomplete.map(v=>v.id));
    }
  }
  async function shot(label) {
    if (process.argv[2]) await page.screenshot({animations:'disabled',path:join(process.argv[2],
      [engine,mode,width,scale,label].join('-')+'.png')});
  }
  try {
    if (mode==='account') {
      await accountRun(page,url.href);
      console.log(engine,browser.version(),'bound register, lost reply, identical retry, one install passed');
      return;
    }
    await page.goto(url.href+'?'+mode);
    if (scale===200 || mode==='hearing') {
      await press('Sound and reading');
      await page.getByRole('combobox',{name:'Text size'}).selectOption(String(scale));
      await press('Text scene');
      await key('Escape');
    }
    const before = await inspect();
    await register();
    await expect(button(narrower)).toBeVisible();
    await audit('register');
    await shot('register');
    await press(replay);
    await expect(button(back)).toBeFocused();
    await expect(button(back)).toBeInViewport();
    const words = await panel.innerText();
    for (const phrase of ['O01–O24','every ticket','X1–X8','labeled history','restart at W01','every item, every companion',
      'the Underworld and the Iron City','Earned credit kept · None',title,'only your adventure in this tab',
      mode==='hearing'?'Historical exercise · no new dispatch':'Eligible dispatch']) assert.ok(words.includes(phrase),phrase);
    const retired = Object.keys(active(before).proofs).map(id=>id.slice(8));
    if (active(before).choices['spec007:EW-B2']) retired.push('O24');
    const credit = retired.sort().join(', ');
    assert.ok(words.includes('Earned credit retired · '+credit));
    await audit('warning');
    await shot('warning');
    const confirm = panel.locator('.nq-register-confirm');
    const stale = await confirm.elementHandle();
    await key('Escape');
    await expect(button(replay)).toBeFocused();
    await stale.evaluate(el=>el.click());
    assert.deepEqual(await inspect(),before);
    await press(replay);
    await press(back);
    await expect(button(replay)).toBeFocused();
    assert.deepEqual(await inspect(),before);
    await press(replay);
    await key('Tab');
    await expect(confirm).toBeFocused();
    await confirm.dispatchEvent('keydown',{key:'Enter',repeat:true});
    await confirm.dispatchEvent('click',{detail:2});
    assert.deepEqual(await inspect(),before);
    const oldControl = await confirm.elementHandle();
    if (mode==='signed') {
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      assert.deepEqual(await inspect(),before);
      await expect(confirm).toBeFocused();
      await key('Enter');
    } else await press(replay);
    if (mode==='failed') {
      await expect(panel).toContainText('Room unavailable');
      await expect(panel.getByRole('status')).toBeFocused();
      await expect(stage).toHaveAttribute('data-room','W24');
      assert.deepEqual(await inspect(),before);
      await shot('unavailable');
      await press(replay);
      await press(replay);
    }
    await expect(stage).toHaveAttribute('data-room','W01');
    await expect(stage).toContainText(title+' · Attempt 1');
    await expect(stage).toContainText('Look at the NQ letter');
    await expect(page.locator('.nq-game h1')).toBeFocused();
    await expect(page.locator('select[aria-label="Text size"]')).toHaveValue(String(scale));
    if (scale===200 || mode==='hearing') await expect(stage.locator('.nq-room-text')).toBeVisible();
    if (mode==='hearing') await expect(page.locator('.nq-shell-status')).toContainText('Historical exercise');
    const next = await inspect();
    compare(before,next);
    await oldControl.evaluate(el=>el.click());
    assert.deepEqual(await inspect(),next);
    await shot('fresh');
    if (mode==='signed') await checkToolbar(page,engine);
    if (scale===200) {
      await press('Read full caption');
      await expect(dialog).toContainText('The Root Bailiff sent word of the restored span. Test the distant bridge at W06.');
      await shot('caption');
      await key('Escape');
    }
    if (mode==='hearing') {
      await press(/^Compendium/);
      const page = dialog.locator('article[data-discovery="spec007:DISCOVERY-the-missing-sixteen"]');
      await expect(page.locator('h4')).toContainText(' · History');
      await key('Escape');
      await press(/^Party/);
      await expect(dialog).toContainText('Atlas');
      await key('Escape');
    }
    await register();
    for (const name of [replay,narrower]) await expect(button(name)).toHaveCount(0);
    await expect(panel).toContainText('first accord');
    const current = panel.locator('dd').last();
    await expect(current).toContainText(title);
    await expect(current).toContainText('No accord · No verdict');
    if (mode==='hearing') await expect(current).toContainText('Historical exercise');
    if (mode==='changed') await expect(panel).toContainText('The shutdown seals the Postern in both directions.');
    const summary = panel.locator('summary');
    await summary.press('Enter');
    const last = panel.locator('li').last();
    await expect(last).toContainText('Credit at retirement · '+credit);
    if (active(before).journal.personalNotes) await expect(last).toContainText(active(before).journal.personalNotes);
    if (mode==='changed') await expect(last).toContainText('The Blank Atlas');
    await last.evaluate(el=>el.scrollIntoView({block:'center'}));
    await audit('history');
    await shot('history');
    await key('Escape');
    await expect(button('Game')).toBeFocused();
    await press('Game');
    await press('Walk or use the Atlas');
    await expect(dialog).toContainText('No completed puzzles yet');
    await expect(dialog).toContainText('1 / 24 discovered');
    await expect(dialog.locator('option[value="spec007:W24"]')).toHaveCount(0);
    await key('Escape');
    assert.deepEqual(await inspect(),next);
    await press('Look at NQ letter');
    await press(/^Use( U)?$/);
    await press('Use NQ letter');
    const choose = (name,value) => dialog.locator('input[name="'+name+'"][value="'+value+'"]').check();
    if (mode==='changed') {
      await expect(dialog).toContainText('Archived copy');
      await choose('oldReceipt','prior service only');
      await choose('transmission','fresh isolated test');
      await press('Separate the records');
    }
    if (mode==='hearing') await expect(dialog).toContainText('Historical exercise. Repeating the dispatch grants no crossing.');
    await choose('sender','192.0.2.31');
    await choose('gateway','192.0.2.1');
    await press('Hand the letter to Gary');
    await press(/^Talk( T)?$/);
    await press('Talk to ARP Seal');
    await press(/^Use( U)?$/);
    await press('Use ARP Seal');
    await choose('nextHop','203.0.113.2');
    await press('Ask the Seal to resolve it');
    await press('Use NQ letter');
    await choose('arrivingDestinationMac','02:00:00:00:10:01');
    await press('Next choice');
    await choose('departingDestinationMac','02:00:00:00:30:02');
    await choose('departingSourceMac','02:00:00:00:30:01');
    await press('Next choice');
    await choose('sourceIp','192.0.2.31');
    await choose('destinationIp','198.51.100.7');
    await press('Next choice');
    await choose('ttl','63');
    assert.deepEqual(await inspect(),next);
    await press('Seal and send');
    await expect(dialog).toContainText('O01 complete');
    const filed = await inspect();
    const evidence = active(filed).journal.evidence;
    assert.deepEqual(active(filed).proofs,{'spec007:O01':evidence.at(-1).id});
    assert.notEqual(evidence.at(-1).id,active(before).proofs['spec007:O01']);
    assert.equal(evidence[0].fields.letter,({changed:'copy',hearing:'supplied'})[mode]??'original');
    assert.deepEqual(filed.episodes.spec007.archivedRuns,next.episodes.spec007.archivedRuns);
    console.log(engine,browser.version(),mode,width,height,scale,title,'fresh O01 passed');
  } finally {
    await ctx.close();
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
        for (const params of [['signed',1280,720,100,'The Spare Road'],['hearing',1440,900,100,'The Blank Atlas'],
          ['changed',390,844,100,'The Dead Letter'],['returned',1280,720,100,'The Last Courier'],
          ['failed',320,640,200,'The Spare Road'],['account',1280,720,100]]) await play(browser,url,...params);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
