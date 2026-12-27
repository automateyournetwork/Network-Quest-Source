// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Isolated in-memory component check. No listener, account or shipped test hook.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { compareViews, paintedSamples } from '../../../docs/evidence/spec007/review/component-host.mjs';

const source = `
import { createAdventureFrame } from '/src/ui/adventure-frame.ts';
import { createWildernessAtlas } from '/src/ui/wilderness/atlas.ts';
import { createWildernessTransitions } from '/src/state/wilderness/transition.ts';
import { worldLocation } from '/src/state/wilderness/run.ts';
import maximum from '/specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json';
import hearing from '/specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json';
import returned from '/specs/007-network-endless-wilderness/contracts/examples/campaign-returned.json';
import minimum from '/specs/007-network-endless-wilderness/contracts/examples/campaign-minimum.json';
const main = document.querySelector('main');
main.style.padding = '0';
const div = () => document.createElement('div');
const adventure = div(), saves = div();
adventure.className = 'nq-adventure-host';
adventure.style.overflow='auto';
saves.className = 'nq-save';
saves.innerHTML = '<p>Guest</p><p></p>';
const frame = createAdventureFrame(main, { adventure, saves, settings:div(), sound:div(), menu:div() });
frame.element.dataset.playing = 'true';
const top = frame.element.querySelector('.nq-game-chrome');
top.insertBefore(saves.firstChild,top.querySelector('button')).className='nq-save-indicator';
top.querySelector('.nq-game-location').textContent = 'Field notebook';
let snapshot = maximum, allowed = true, action = 'load', aborted = false;
const current = () => ({snapshot, activity:worldLocation(snapshot).safeState});
const travel = createWildernessTransitions(current, () => allowed);
let resolveLoad;
const atlas = createWildernessAtlas(document,{
  current, travel,
  load: async (to, signal) => {
    aborted = false;
    signal.addEventListener('abort', () => aborted = true);
    if (action === 'fail') throw Error('Missing room');
    if (action === 'wrong') return { ...to, safePositionId:'spec007:W19.entry' };
    if (action === 'defer') return new Promise(resolve => resolveLoad = () => resolve(to));
    return to;
  },
  install: next => snapshot = next
});
adventure.append(atlas.element);
window.study = {
  restart(name, scale) {
    snapshot = {maximum,returned,minimum,hearing}[name];
    adventure.style.fontSize = scale + 'em';
    action = 'load';
    allowed = true;
    atlas.refresh();
    adventure.scrollTop=0;
  },
  action: value => action = value, allow: value => allowed = value,
  complete: () => resolveLoad(), state: () => snapshot, pending: () => travel.pending,
  replace: () => snapshot = minimum, dispose: () => atlas.dispose(), aborted: () => aborted
};
`;
await compareViews(source, async (page, engine, rules) => {
  const pick = page.getByRole('combobox',{name:'Discovered rooms'});
  const go = page.locator('.nq-atlas-go');
  const status = page.getByRole('status');
  const root = '.nq-atlas-book';
  const shot = async name => {
    if (process.env.NQ_ATLAS_SHOTS) await page.screenshot({ path:join(process.env.NQ_ATLAS_SHOTS, engine+'-'+name+'.png') });
  };
  async function show(name, width, height, scale=1) {
    await page.setViewportSize({width,height});
    await page.evaluate(([name, scale]) => window.study.restart(name, scale),[name,scale]);
  }
  await show('maximum',1440,900);
  console.log(engine, page.context().browser().version());
  await shot('full');
  assert.equal(await pick.locator('optgroup').count(),7);
  assert.equal(await pick.locator('option').count(),24);
  assert.deepEqual(await pick.locator('optgroup').evaluateAll(groups => groups.map(g => g.label)),
    ['I','II','III','IV','V','VI','VII'].map(n=>'Region '+n));
  assert.deepEqual(await pick.locator('option').evaluateAll(options=>options.map(el=>el.getAttribute('aria-label'))),
    await page.locator('.nq-atlas-pin').evaluateAll(pins=>pins.map(el=>el.getAttribute('aria-label'))));
  assert.equal(await page.locator('.nq-atlas-log li span[aria-hidden=true]').count(),9);
  await rules(root);
  await paintedSamples(page,engine,root,['header h2','header span','header p','.nq-atlas-legend','.nq-atlas-pin[aria-current]',
    '.nq-atlas-page label','.nq-atlas-page select','.nq-atlas-detail h3','.nq-atlas-region','.nq-atlas-page h4',
    '.nq-atlas-page li','.nq-atlas-explain','.nq-atlas-log h3','.nq-atlas-log strong','.nq-atlas-log li']);
  const here = page.locator('.nq-atlas-pin[aria-current]');
  await here.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await pick.inputValue(),'spec007:W01');
  await page.keyboard.press('Tab');
  assert.ok(await pick.evaluate(el=>el===document.activeElement));
  await page.keyboard.type('W02');
  assert.equal(await pick.inputValue(),'spec007:W02');
  await paintedSamples(page,engine,root,['.nq-atlas-go','.nq-atlas-pin[aria-pressed=false]']);
  const state = () => page.evaluate(()=>window.study.state());
  const original = await state();
  await page.keyboard.press('Tab');
  assert.ok(await go.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Enter');
  await status.filter({hasText:'Arrived'}).waitFor();
  assert.ok(await pick.evaluate(el=>el===document.activeElement));
  const expected = structuredClone(original);
  Object.assign(expected.episodes.spec007.activeRun, {roomId:'spec007:W02',safePositionId:'spec007:W02.entry',safeState:'stable-exploration'});
  expected.episodes.spec007.activeRun.activeSegment.journal.mapRoomIds.push('spec007:W02');
  assert.ok(isDeepStrictEqual(await state(),expected), 'Travel changed fields outside the arrival and visit');
  for (const mode of ['fail','wrong','cancel','revoked']) {
    await pick.selectOption('spec007:W05');
    const deferred = mode==='cancel'||mode==='revoked';
    await page.evaluate(action => window.study.action(action),deferred?'defer':mode);
    await go.click();
    if (deferred) {
      const cancel = page.getByRole('button',{name:'Cancel travel'});
      assert.ok(await cancel.evaluate(el=>el===document.activeElement));
      if (mode==='cancel') {
        await paintedSamples(page,engine,root,['.nq-atlas-notice','.nq-atlas-cancel']);
        await page.keyboard.press('Enter');
      } else await page.evaluate(()=>window.study.allow(false));
      await page.evaluate(()=>window.study.complete());
    }
    await page.waitForFunction(()=>!window.study.pending());
    assert.ok(await page.evaluate(()=>window.study.aborted()));
    assert.ok(isDeepStrictEqual(await state(),expected), mode+' changed the source');
    assert.ok(await pick.evaluate(el=>el===document.activeElement));
  }
  await show('hearing',1280,720);
  assert.match(await page.locator('.nq-atlas-page').innerText(),/O16/);
  await show('returned',1280,720);
  await pick.selectOption('spec007:W24');
  await shot('closed');
  assert.match(await page.locator('.nq-atlas-locked').innerText(),/O17.*O18.*O23/);
  assert.equal(await page.locator('.nq-atlas-log li').count(),4);
  assert.ok(await go.isHidden());
  await rules(root);
  await paintedSamples(page,engine,root,['.nq-atlas-locked','.nq-atlas-pin[data-closed]']);
  for (const [width,height] of [[1440,900],[1280,720],[960,700],[720,620],[390,844],[320,568]]) {
    for (const scale of [1,2]) {
      await show('returned',width,height,scale);
      await pick.selectOption('spec007:W24');
      const issues=await page.locator(root).evaluate(book=>{
        const bad=[];
        for(const el of [book,...book.querySelectorAll('*')]){
          if (!el.clientWidth || el.closest('svg')) continue;
          if(el.scrollWidth>el.clientWidth+1) bad.push('overflow '+el.className);
          if (el.matches('button,select')) {
            const r = el.getBoundingClientRect();
            if (r.width<44 || r.height<44) bad.push('target '+el.className);
          }
        }
        return bad;
      });
      assert.deepEqual(issues,[], engine+' '+width+' '+scale+' '+issues);
      if(width===390 || width===320) await shot('closed-'+width+'-'+scale);
      await pick.selectOption('spec007:W01');
      await go.click();
      assert.equal((await state()).episodes.spec007.activeRun.roomId,'spec007:W01');
    }
  }
  await show('minimum',390,844);
  assert.equal(await pick.locator('option').count(),1);
  assert.equal(await page.locator('.nq-atlas-log li').count(),0);
  assert.match(await page.locator('.nq-atlas-page').innerText(),/W02 · Unexplored/);
  assert.ok(await go.isHidden());
  await rules(root);
  await show('returned',390,844);
  await pick.selectOption('spec007:W01');
  await page.evaluate(()=>window.study.replace());
  await go.click();
  assert.match(await status.innerText(),/adventure changed/);
  assert.equal(await pick.locator('option').count(),1);
  await show('returned',390,844);
  await pick.selectOption('spec007:W01');
  await page.evaluate(()=>window.study.action('defer'));
  await go.click();
  await page.evaluate(()=>{window.study.dispose();window.study.complete()});
  assert.ok(await page.evaluate(()=>window.study.aborted()&&!window.study.pending()));
  assert.equal((await state()).episodes.spec007.activeRun.roomId,'spec007:W09');
  console.log(engine,'12 sizes/scales, keyboard travel, cancellation, failure, revoked access and closed gates passed');
});
