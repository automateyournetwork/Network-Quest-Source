// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Isolated, silent component test in the issued frame. No network or service.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { compareViews, paintedSamples } from '../../../docs/evidence/spec007/review/component-host.mjs';

const source = `
import { createAdventureFrame } from '/src/ui/adventure-frame.ts';
import { createWildernessSlot } from '/src/ui/wilderness/slot.ts';
import { createWildernessAccess } from '/src/state/wilderness/access.ts';
import { worldLocation } from '/src/state/wilderness/run.ts';
import maximum from '/specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json';
import minimum from '/specs/007-network-endless-wilderness/contracts/examples/campaign-minimum.json';
import hearing from '/specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json';
import returned from '/specs/007-network-endless-wilderness/contracts/examples/campaign-returned.json';

const main = document.querySelector('main');
main.style.padding = '0';
const div = () => document.createElement('div');
const adventure = div(), saves = div();
adventure.className = 'nq-adventure-host';
adventure.style.overflow = 'auto';
saves.className = 'nq-save';
saves.innerHTML = '<p>Guest</p><p></p>';
const frame = createAdventureFrame(main, { adventure, saves, settings:div(), sound:div(), menu:div() });
frame.element.dataset.playing = 'true';
const top = frame.element.querySelector('.nq-game-chrome');
const indicator = top.insertBefore(saves.firstChild,top.querySelector('button'));
indicator.className = 'nq-save-indicator';
top.querySelector('.nq-game-location').textContent = 'Field notebook';
let snapshot, rights, account, access, activity, slot, journey, mode, finish, aborted, operations, calls;
function restart(name = 'maximum', owner = 'guest', scale = 1) {
  slot?.dispose();
  adventure.style.fontSize = scale + 'em';
  adventure.scrollTop = 0;
  snapshot = structuredClone({ maximum, minimum, hearing, returned }[name]);
  rights = { episode3:true };
  activity = worldLocation(snapshot).safeState;
  const current = () => ({ snapshot, activity });
  access = createWildernessAccess(current, () => rights);
  const backed = owner === 'bound';
  const saved = {revision:7, savedAt:'2026-12-20T08:30:00Z', snapshot:structuredClone(backed ? snapshot : minimum)};
  account = owner === 'guest' ? {kind:'guest'} : {kind:'signed', provider:'github', displayName:'Mira', generation:4,
    backed, slot:owner === 'empty' ? null : owner === 'unknown' ? 'unknown' : saved,
    readFailed:owner === 'unknown'};
  indicator.textContent = account.kind === 'guest' ? 'Guest' : 'Mira';
  mode = 'ready';
  aborted = false;
  operations = [];
  calls = [];
  slot = createWildernessSlot(document,{
    current, rights:() => rights, account:() => account, access, close:() => calls.push('close'),
    installGuest(next) {
      if (mode === 'failed') return false;
      calls.push('guest');
      snapshot = next;
      activity = worldLocation(snapshot).safeState;
    },
    signIn:provider => calls.push(provider),
    forgetReview() {
      calls.push('review');
      if (account.kind === 'signed') account = {...account, readFailed:false, slot:saved};
    },
    async submit(request,signal,progress) {
      operations.push(request);
      signal.addEventListener('abort',()=>aborted=true);
      progress(3,12);
      if (mode === 'defer') await new Promise(resolve => finish = resolve);
      if (mode === 'lost') throw Error('Connection lost');
      if (mode === 'failed' || mode === 'conflict') return mode;
      return {apply() {
        if (request.generation !== account.generation || request.revision !== (account.slot?.revision ?? 0)) return false;
        calls.push('apply');
        if (['save','replace','import'].includes(request.action)) {
          account.slot = { revision:request.revision+1, savedAt:'2026-12-20T08:35:00Z', snapshot:request.candidate };
        }
        snapshot = request.candidate;
        activity = worldLocation(snapshot).safeState;
        account.backed = true;
        return true;
      }};
    },
  });
  adventure.replaceChildren(slot.element);
}
restart();
window.study = {
  restart, mode:value=>mode=value, finish:()=>finish(), dispose:()=>slot.dispose(),
  inspect:()=>({ snapshot, account }), pending:()=>slot.pending,
  log:()=>({ calls, aborted, actions:operations.map(o=>o.action), same:operations[0]===operations[1] }),
  change(kind, refresh = false) {
    if (kind === 'account') ++account.generation;
    if (kind === 'revision') ++account.slot.revision;
    if (kind === 'slot') account.slot.snapshot.episodes.spec007.activeRun.activeSegment.journal.personalNotes = 'new note';
    if (kind === 'inactive') activity = 'active-encounter';
    if (kind === 'revoke') rights.episode3 = false;
    if (kind === 'image') snapshot = structuredClone(snapshot);
    if (kind === 'mutable') snapshot.episodes.spec007.activeRun.activeSegment.journal.personalNotes = 'new note';
    if (kind === 'journey') {
      journey = access.travel.begin({kind:'atlas',roomId:'spec007:W01'});
      if (!journey.ok) throw Error(journey.reason);
    }
    if (kind === 'tour') {
      rights.episode3 = false;
      if (!access.visit('spec007:W24')) throw Error('Tour refused');
    }
    if (refresh) slot.refresh();
  }
};
`;
await compareViews(source, async (page, engine, rules) => {
  const root = '.nq-register-book';
  const panel = page.locator(root);
  const status = panel.getByRole('status');
  const button = name => panel.getByRole('button', { name, exact:true });
  const goBack = button('Back to preparation');
  const back = button('Return to the Observatory');
  const replay = button('Replay the Wilderness');
  const signIn = button('Sign in with Google');
  const load = button('Load Existing Save');
  const replace = button('Replace With This Adventure');
  const confirm = panel.locator('.nq-register-confirm');
  const focused = control => control.evaluate(el=>el===document.activeElement);
  const restart = (...args) => page.evaluate(values=>window.study.restart(...values),args);
  const inspect = () => page.evaluate(()=>window.study.inspect());
  const log = () => page.evaluate(()=>window.study.log());
  const mode = kind => page.evaluate(kind=>window.study.mode(kind),kind);
  const change = (kind, refresh) => page.evaluate(a=>window.study.change(...a),[kind,refresh]);
  const shot = async name => {
    if (process.env.NQ_SLOT_SHOTS) await page.screenshot({path:join(process.env.NQ_SLOT_SHOTS, engine+'-'+name+'.png')});
  };
  const noChanges = async before => {
    assert.deepEqual(await inspect(),before);
    assert.deepEqual((await log()).actions,[]);
    assert.deepEqual((await log()).calls,[]);
  };
  const finish = async () => {
    await page.evaluate(()=>window.study.finish());
    await page.waitForFunction(()=>!window.study.pending());
  };
  console.log(engine, page.context().browser().version());
  await page.setViewportSize({width:1440,height:900});
  await restart();
  await shot('guest');
  const original = await inspect();
  await rules(root);
  await paintedSamples(page,engine,root,['h2','.nq-register-identity','.nq-register-access','h3','dt','dd',
    '.nq-register-caption','.nq-register-gate','summary','.nq-register-back','.nq-register-controls button']);
  await signIn.focus();
  await page.keyboard.press('Tab');
  assert.ok(await focused(button('Sign in with GitHub')));
  await page.keyboard.press('Tab');
  assert.ok(await focused(back));
  await page.keyboard.press('Enter');
  assert.ok(await focused(goBack));
  assert.ok(await goBack.evaluate(el=>document.getElementById(el.getAttribute('aria-describedby')).innerText.includes('O09–O24')));
  const warning = await panel.innerText();
  for (const phrase of ['W09','O09–O24','X4–X7','O01–O08','X1, X2, X3 and X8','Spider’s Perfect Web',
    'Current letter · IC-E1','EW-E3','O24','only your adventure in this tab']) assert.ok(warning.includes(phrase),phrase);
  await shot('return');
  await rules(root);
  await paintedSamples(page,engine,root,['.nq-register-confirm','.nq-register-sheet p']);
  await page.keyboard.press('Escape');
  assert.ok(await focused(back));
  await noChanges(original);
  await mode('failed');
  await back.click();
  await confirm.click();
  await noChanges(original);
  assert.match(await status.innerText(),/Room unavailable/);
  await mode('ready');
  await back.click();
  await page.keyboard.press('Tab');
  assert.ok(await focused(confirm));
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await noChanges(original);
  assert.ok(await focused(confirm));
  await page.keyboard.press('Enter');
  const returned = (await inspect()).snapshot.episodes.spec007.activeRun;
  assert.equal(returned.roomId,'spec007:W09');
  assert.equal(returned.archivedSegments.length,2);
  assert.equal(Object.keys(returned.activeSegment.proofs).length,12);
  assert.deepEqual((await log()).calls,['guest']);
  assert.deepEqual((await log()).actions,[]);
  await replay.click();
  assert.match(await panel.innerText(),/Eligible dispatch · IC-E1/);
  await confirm.click();
  const rerun = (await inspect()).snapshot.episodes.spec007;
  assert.equal(rerun.activeRun.roomId,'spec007:W01');
  assert.deepEqual(rerun.activeRun.activeSegment.proofs,{});
  assert.equal(rerun.archivedRuns.length,2);
  assert.equal(await back.count(),0);
  await restart('hearing');
  await replay.click();
  assert.match(await panel.innerText(),/Historical exercise · no new dispatch.*Direct start.*Postern needs/);
  await goBack.click();
  assert.ok(await focused(replay));
  await signIn.click();
  assert.deepEqual((await log()).calls,['google']);
  await page.setViewportSize({width:1280,height:720});
  await restart('maximum','occupied');
  await shot('choice');
  await rules(root);
  const both = await inspect();
  assert.match(await panel.innerText(),/Mira · GitHub/);
  assert.match(await panel.innerText(),/Revision 7 · 2026-12-20 08:30:00 UTC/);
  for (const control of [load,replace]) {
    await control.click();
    assert.ok(await focused(goBack));
    await goBack.click();
    assert.ok(await focused(control));
    await noChanges(both);
  }
  await load.click();
  await confirm.click();
  assert.deepEqual((await inspect()).snapshot,both.account.slot.snapshot);
  assert.deepEqual((await inspect()).account.slot,both.account.slot);
  assert.deepEqual((await log()).actions,['load']);
  await restart('maximum','occupied');
  await replace.click();
  await confirm.click();
  assert.equal((await inspect()).account.slot.revision,8);
  assert.deepEqual((await inspect()).account.slot.snapshot,both.snapshot);
  assert.deepEqual((await log()).actions,['replace']);
  await button('Update account save').click();
  await confirm.click();
  assert.equal((await inspect()).account.slot.revision,9);
  await back.click();
  assert.match(await panel.innerText(),/records the replay on your account/);
  await confirm.click();
  assert.deepEqual((await log()).actions,['replace','save','return']);
  assert.equal((await inspect()).snapshot.episodes.spec007.activeRun.roomId,'spec007:W09');
  assert.equal((await inspect()).account.slot.revision,9);
  assert.deepEqual((await inspect()).account.slot.snapshot,both.snapshot);
  for (const what of ['account','revision','slot','image','mutable','journey','inactive','revoke']) {
    await restart('maximum','occupied');
    await replace.click();
    await change(what);
    await confirm.click();
    assert.match(await status.innerText(),/changed/);
    assert.deepEqual((await log()).actions,[]);
    assert.deepEqual((await log()).calls,[]);
  }
  for (const what of ['account','revision','slot','image','mutable','journey','inactive','revoke','refresh','dispose']) {
    await restart('maximum','bound');
    await mode('defer');
    await replay.click();
    await confirm.click();
    assert.ok(await page.evaluate(()=>window.study.pending()));
    if (what === 'dispose') await page.evaluate(()=>window.study.dispose());
    else await change(what === 'refresh' ? 'account' : what, what === 'refresh');
    const before = await inspect();
    await finish();
    assert.deepEqual(await inspect(),before);
    assert.deepEqual((await log()).calls,[]);
    assert.equal((await log()).aborted,['refresh','dispose'].includes(what));
  }
  await restart('maximum','occupied');
  await change('tour',true);
  assert.equal(await panel.getByRole('button').count(),1);
  await restart('maximum','unknown');
  assert.equal(await load.count(),0);
  assert.equal(await replace.count(),0);
  assert.equal(await button('Save this adventure').count(),0);
  await button('Read account again').click();
  assert.deepEqual((await log()).calls,['review']);
  assert.equal(await load.count(),1);
  assert.equal(await button('Read account again').count(),0);
  await restart('maximum','guest');
  await change('revoke',true);
  assert.equal(await replay.count(),0);
  await signIn.click();
  assert.deepEqual((await log()).calls,['google']);
  await restart('maximum','bound');
  await mode('lost');
  await replay.click();
  await confirm.click();
  assert.match(await status.innerText(),/unconfirmed/);
  await mode('ready');
  await button('Retry same operation').click();
  assert.deepEqual((await log()).actions,['replay','replay']);
  assert.ok((await log()).same);
  assert.equal((await inspect()).snapshot.episodes.spec007.activeRun.roomId,'spec007:W01');
  await restart('maximum','empty');
  const initial = await inspect();
  await button('Save this adventure').click();
  assert.ok(await focused(goBack));
  await goBack.click();
  await noChanges(initial);
  await mode('defer');
  await button('Save this adventure').click();
  await button('Start first import').click();
  assert.match(await status.innerText(),/3 of 12 parts received.*Awaiting confirmation/);
  await change('noop',true);
  assert.ok(await page.evaluate(()=>window.study.pending()));
  await mode('lost');
  await finish();
  assert.deepEqual(initial,await inspect());
  await change('noop',true);
  await mode('ready');
  await button('Resume first import').click();
  assert.ok((await log()).same);
  assert.deepEqual((await log()).actions,['import','import']);
  assert.equal((await inspect()).account.slot.revision,1);
  for (const failure of ['failed','conflict']) {
    await restart('maximum','occupied');
    await mode(failure);
    await replace.click();
    await confirm.click();
    assert.match(await status.innerText(), failure==='failed'?/declined/:/changed/);
    assert.deepEqual(await inspect(),both);
    assert.deepEqual((await log()).calls,failure==='conflict'?['review']:[]);
  }
  const layout = async (width, scale, stage) => {
    const issues = await panel.evaluate(book=>{
      const bad = [];
      for(const el of [book,...book.querySelectorAll('*')]){
        if (!el.clientWidth) continue;
        if (el.scrollWidth>el.clientWidth+1) bad.push('overflow '+el.tagName+' '+el.className);
        if (el.matches('button,summary')) {
          const r = el.getBoundingClientRect();
          if (r.width<44 || r.height<44) bad.push('target '+el.className);
        }
      }
      return bad;
    });
    assert.deepEqual(issues,[], engine+' '+width+' '+scale+' '+stage+' '+issues);
  };
  for (const [width,height] of [[1440,900],[1280,720],[960,700],[720,620],[390,844],[320,568]]) {
    for (const scale of [1,2]) {
      await page.setViewportSize({width,height});
      await restart('maximum','occupied',scale);
      await panel.locator('summary').click();
      await layout(width,scale,'records');
      if (width===320 || width===390) await shot('records-'+width+'-'+scale);
      await replace.click();
      await layout(width,scale,'replace');
      await goBack.click();
      await replay.click();
      await layout(width,scale,'replay');
      await page.keyboard.press('Escape');
      assert.ok(await focused(replay));
      await noChanges(both);
    }
  }
  console.log(engine,'guest, replacement, import, both replays, interrupted and stale calls, plus 36 layout checks passed');
});
