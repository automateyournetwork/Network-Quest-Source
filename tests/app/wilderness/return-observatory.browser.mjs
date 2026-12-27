// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T158 · Real connected walk, disposable guest in each browser context.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';
import { measureFrame } from '../../../docs/evidence/spec007/review/frame-geometry.mjs';
import opening from '../../../docs/evidence/spec007/review/opening-frame.json' with { type:'json' };
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';

const entry = `
  import { openWalk } from '/docs/evidence/spec007/review/walk-frame.mjs';
  import { universesStops } from '/docs/evidence/spec007/review/universes-stops.mjs';
  import { mountHarbor, harborTools } from '/src/app/wilderness/W24.ts';
  import { admitWildernessCampaign } from '/src/state/wilderness/postern.ts';
  import maximum from '/specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json';
  import hearing from '/specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json';
  const mode = location.search.slice(1);
  const image = mode === 'opening' ? null : admitWildernessCampaign(mode === 'hearing' ? hearing : maximum);
  if (!image && mode !== 'opening') throw Error('Invalid sample');
  const stops = [...universesStops,['spec007:W24',[mountHarbor,'Last Router',harborTools]]];
  if (mode === 'failed') {
    const desk = stops.find(([id]) => id === 'spec007:W09')[1];
    const visit = desk[0];
    let fail = true;
    desk[0] = (...args) => {
      if (!fail) return visit(...args);
      fail = false;
      args[0].error(() => {});
    };
  }
  window.inspect = openWalk(stops, image);
`;
const root = await mkdtemp(join(tmpdir(), 'nq-ew188-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 't158-guest', enforce: 'pre', transform(_, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return entry;
  } }] };

async function play(browser, url, mode, width, height, scale) {
  const ctx = await browser.newContext({ viewport:{width,height}, reducedMotion:'reduce',
    hasTouch:width<500, serviceWorkers:'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(6000);
  await ctx.route('**/*', r => {
    if (r.request().url().startsWith(url.origin + '/') && r.request().method() === 'GET') return r.continue();
    errors.push('Unexpected request');
    return r.abort();
  });
  const button = name => page.getByRole('button', {name,exact:typeof name==='string'});
  const stage = page.locator('.nq-guest-stage');
  const panel = page.locator('.nq-register-book');
  const action = 'Return to the Observatory';
  const check = () => page.evaluate(() => window.inspect());
  const engine = browser.browserType().name();
  const press = async name => {
    const target = button(name);
    // The browser recognizes a rapid second tap at the same point as a
    // double tap. Activate the separate confirmation at its leading edge.
    if (width < 500) return target.tap(await target.evaluate(b => b.classList.contains('nq-register-confirm'))
      ? {position:{x:22,y:22}} : {});
    if (width === 1440) return target.click();
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate(b => document.activeElement === b)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('No keyboard route to ' + name);
  };
  const key = name => page.keyboard.press(name);
  const dialog = page.locator('.nq-guest-reader[open]');
  const visit = s => s.episodes.spec007.activeRun;
  const active = s => visit(s).activeSegment;
  const read = async label => {
    const over = await dialog.evaluate(root => Math.max(document.documentElement.scrollWidth - innerWidth,
      root.scrollWidth - root.clientWidth, ...Array.from(root.querySelectorAll('.nq-register-book *'))
        .filter(item => item.clientWidth).map(item => item.scrollWidth - item.clientWidth)));
    assert.ok(over <= 1, 'Horizontal overflow ' + over + ' at ' + width + ' / ' + label);
    const areas = await panel.locator('button, summary').evaluateAll(list => list.map(el => el.getBoundingClientRect())
      .map(({width,height})=>[Math.round(width),Math.round(height)]));
    assert.ok(areas.length > 0 && areas.every(([w,h]) => w >= 44 && h >= 44),JSON.stringify(areas));
    if (mode === 'signed') {
      const audit = await new AxeBuilder({page}).include('.nq-guest-reader[open]')
        .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(audit.violations.map(v => [v.id,v.nodes[0].target]),[]);
      console.log(engine,label,'axe passes',audit.passes.length,'incomplete',audit.incomplete.map(v=>v.id));
    }
  };
  const shot = async label => {
    if (process.argv[2]) await page.screenshot({animations:'disabled',
      path:join(process.argv[2],[engine,width,scale,label].join('-')+'.png')});
  };
  const register = async () => {
    await press('Game');
    await expect(button('Expedition register')).toBeVisible({timeout:2000});
    await press('Expedition register');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('Guest · This tab only');
    await expect(panel).toContainText('Account saving is unavailable');
    await expect(panel.getByRole('button',{name:/save|sign in|load|replace/i})).toHaveCount(0);
  };
  async function proveWeb(image) {
    const old = active(image).choices['spec007:EW-B1'].option;
    const choice = old === 'Link-State' ? 'DUAL' : 'Link-State';
    await press(/^Use( U)?$/);
    await press('Use Dijkstra');
    await expect(button(/^Review .* Accord$/)).toHaveCount(0);
    await press('Compare the neighbours');
    const fill = (name,value) => dialog.locator('input[name="' + name + '"]').fill(String(value));
    await fill('area',0);
    for (const [phase,cost,paths] of [['before',[8,5,9,7],['ACBD']],['after',[10,5,11,7],['ABD','ACED']]]) {
      for (const [i,key] of [...'BCDE'].entries()) await fill(phase + key, cost[i]);
      for (const route of paths) await dialog.locator('input[name="' + phase + 'Path"][value="' + route + '"]').check();
    }
    for (const label of ['Repair and send Hellos','Run SPF from A','Cut C–B','Recalculate the web','File both trees']) await press(label);
    const filed = active(await check());
    assert.equal(filed.choices['spec007:EW-B1'],null);
    assert.notEqual(filed.proofs['spec007:O09'],active(image).proofs['spec007:O09']);
    assert.equal(filed.proofs['spec007:O09'],filed.journal.evidence[0].id);
    await press('Review ' + choice + ' Accord');
    await expect(button('Back to preparation')).toBeFocused();
    await press('Sign the ' + choice + ' Accord');
    await expect(stage).toContainText(choice + ' Accord');
    await key('Escape');
    const signed = await check();
    assert.equal(active(signed).choices['spec007:EW-B1'].proofId,filed.proofs['spec007:O09']);
    assert.equal(active(signed).choices['spec007:EW-B1'].option,choice);
    assert.equal(active(signed).choices['spec007:EW-B2'],null);
    assert.deepEqual(signed.outcomeHistory,image.outcomeHistory);
    assert.deepEqual(visit(signed).archivedSegments.at(-1),active(image));
    await shot('different-accord');
    await register();
    await panel.locator('summary').click();
    await expect(panel.locator('li').last()).toContainText(old + ' Accord');
    if (mode === 'hearing') {
      await expect(panel.locator('li').last()).toContainText(active(image).journal.personalNotes);
      await expect(panel.locator('li').last()).toContainText('Hint · ' + active(image).journal.assistance[0].level);
      await shot('history');
    }
    await expect(panel.locator('dd').last()).toContainText(choice + ' Accord');
    await key('Escape');
    assert.deepEqual(await check(),signed);
  }
  try {
    await page.goto(url.href + '?' + mode);
    if (mode === 'signed') {
      const prior = await measureFrame(page);
      // T145's accepted wrap at W24. The ten toolbar rectangles stay exact.
      const expected = structuredClone(opening.engines[engine]);
      if (prior[1280].stage[3] === 574) Object.assign(expected[1280],{chrome:[3,3,1274,65],stage:[3,68,1274,574]});
      assert.deepEqual(prior,expected);
      await page.setViewportSize({width,height});
    }
    if (scale === 200 || mode === 'hearing') {
      await press('Sound and reading');
      await page.getByRole('combobox',{name:'Text size'}).selectOption(String(scale));
      await press('Text scene');
      await key('Escape');
      await expect(stage.locator('.nq-room-text')).toBeVisible();
    }
    const before = await check();
    await register();
    await read('register');
    await shot('register');
    if (mode === 'opening') {
      await expect(button(action)).toHaveCount(0);
      await expect(panel).toContainText('first accord');
      await press('Keep playing');
      await expect(button('Game')).toBeFocused();
      assert.deepEqual(await check(),before);
    } else {
      await press(action);
      const back = button('Back to preparation');
      const confirm = panel.locator('.nq-register-confirm');
      await expect(back).toBeFocused();
      await expect(back).toBeInViewport();
      const words = await panel.innerText();
      for (const phrase of ['Restart at W09','O09–O24','X4–X7','Spider’s Perfect Web','O01–O08','X1, X2, X3 and X8',
        'every item and companion','the Underworld and the Iron City','history','Current letter','only your adventure in this tab']) {
        assert.ok(words.includes(phrase),phrase);
      }
      const retained = Object.fromEntries(Object.entries(active(before).proofs)
        .filter(([id]) => /^spec007:(O0[1-8]|X[1238])$/.test(id)));
      const names = ids => ids.map(id=>id.slice(8)).sort().join(', ');
      const retired = Object.keys(active(before).proofs).filter(id=>!Object.hasOwn(retained,id));
      if (active(before).choices['spec007:EW-B2']) retired.push('spec007:O24');
      assert.ok(words.includes('Earned credit kept · ' + names(Object.keys(retained))));
      assert.ok(words.includes('Earned credit retired · ' + names(retired)));
      await read('warning');
      await shot('warning');
      const delayed = await confirm.elementHandle();
      await key('Escape');
      await expect(button(action)).toBeFocused();
      await delayed.evaluate(el => el.click());
      assert.deepEqual(await check(),before);
      await press(action);
      await expect(back).toBeFocused();
      await press('Back to preparation');
      await expect(button(action)).toBeFocused();
      assert.deepEqual(await check(),before);
      await press('Keep playing');
      await expect(button('Game')).toBeFocused();
      await register();
      await press(action);
      await expect(back).toBeFocused();
      await key('Tab');
      await expect(confirm).toBeFocused();
      await confirm.dispatchEvent('keydown',{key:'Enter',repeat:true});
      await confirm.dispatchEvent('click',{detail:2});
      assert.deepEqual(await check(),before);
      const repeated = await confirm.elementHandle();
      if (mode === 'signed') {
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        // T160: a held key never confirms. It takes one fresh press.
        assert.deepEqual(await check(),before);
        await expect(stage).toHaveAttribute('data-room','W24');
        await expect(confirm).toBeFocused();
        await key('Enter');
      } else await press(action);
      if (mode === 'failed') {
        await expect(panel).toContainText('Room unavailable');
        await expect(panel.locator('[role=status]')).toBeInViewport();
        assert.deepEqual(await check(),before);
        await expect(stage).toHaveAttribute('data-room','W24');
        await shot('unavailable');
        await press(action);
        await press(action);
      }
      await expect(stage).toContainText('The Spider’s Perfect Web');
      await expect(stage).toContainText('Attempt 1');
      await expect(button('Look at Dijkstra')).toBeVisible();
      await expect(page.locator('.nq-game h1')).toBeFocused();
      await expect(page.locator('.nq-game')).toHaveCount(1);
      await expect(page.locator('select[aria-label="Text size"]')).toHaveValue(String(scale));
      if (scale === 200 || mode === 'hearing') await expect(stage.locator('.nq-room-text')).toBeVisible();
      const next = await check();
      await repeated.evaluate(el => el.click());
      assert.deepEqual(await check(),next);
      assert.deepEqual(active(next).proofs,retained);
      assert.deepEqual(active(next).choices,{'spec007:EW-B1':null,'spec007:EW-B2':null});
      assert.deepEqual(active(next).journal.evidence,[]);
      assert.deepEqual(active(next).journal.mapRoomIds,['spec007:W09']);
      assert.equal(active(next).return.fromSegmentId,active(before).segmentId);
      assert.deepEqual(visit(next).archivedSegments,[...visit(before).archivedSegments,active(before)]);
      assert.deepEqual(visit(next).origin,visit(before).origin);
      assert.equal(visit(next).runId,visit(before).runId);
      for (const realm of ['spec001','spec002']) assert.deepEqual(next.episodes[realm],before.episodes[realm]);
      assert.deepEqual(next.episodes.spec007.collection,before.episodes.spec007.collection);
      assert.deepEqual(next.player,before.player);
      assert.deepEqual(next.outcomeHistory,before.outcomeHistory);
      await shot('returned');
      if (mode === 'signed') await checkToolbar(page,engine);
      await press(/^Party/);
      await expect(dialog).toContainText('Nadia');
      await key('Escape');
      assert.deepEqual(await check(),next);
      if (mode === 'hearing') {
        await press(/^Compendium/);
        await expect(dialog.locator('[data-discovery="spec007:DISCOVERY-the-missing-sixteen"]')).toHaveCount(1);
        await key('Escape');
      }
      if (width >= 1000) await proveWeb(before);
      else {
        await register();
        await press(action);
        await expect(panel).toContainText('Earned credit retired · None');
        await press(action);
        await expect(stage).toHaveAttribute('data-room','W09');
        const again = await check();
        assert.equal(visit(again).archivedSegments.length,visit(next).archivedSegments.length+1);
        assert.deepEqual(active(again).proofs,retained);
        assert.deepEqual(active(again).journal.evidence,[]);
      }
    }
    console.log(engine,browser.version(),mode,width,height,scale,'passed');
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
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium, firefox]) {
      const browser = await engine.launch(engine === chromium ? {headless:true,args:['--mute-audio']}
        : {headless:true,firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}});
      try {
        for (const params of [['signed',1280,720,100], ['hearing',1440,900,100], ['opening',390,844,100],
          ['failed',320,640,200]]) await play(browser,url,...params);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
