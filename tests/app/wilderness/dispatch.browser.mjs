// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Isolated rendering only. The host offers no choice, journal or account API.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, firefox, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { paths } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';

const load = name => JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-'+name+'.json'));
const root = await mkdtemp(join(tmpdir(),'nq-dispatch-'));
const config = { configFile:'tests/e2e/support/wilderness/vite.config.ts', logLevel:'error',
  cacheDir:join(root,'cache'), build:{ outDir:join(root,'game') }, preview:{ host:'127.0.0.1',port:0 },
  plugins:[{ name:'dispatch', enforce:'pre', transform(_,id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      import { mountGuestFieldwork } from './mount.ts';
      import { dispatchPanel } from '/src/app/wilderness/dispatch.ts';
      import '/src/app/wilderness/W03.css';
      const room = {id:'W01',title:'Dispatch reader',mount(ctx) {
        window.draw = (source,stop) => {
          const before = JSON.stringify(source);
          const panel = dispatchPanel(document,source,stop);
          if (before !== JSON.stringify(source)) throw Error('Changed expedition');
          if (!panel) return false;
          const page = document.createElement('div');
          page.className = 'nq-gate-reader';
          page.append(panel);
          ctx.open('Dispatch',page);
          return true;
        };
      }};
      mountGuestFieldwork(document.querySelector('main'),[room],room);
    `;
  } }] };

async function play(browser,url,width,height,scale) {
  const engine = browser.browserType().name();
  const ctx = await browser.newContext({ viewport:{ width,height },reducedMotion:'reduce',serviceWorkers:'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await ctx.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/') && route.request().method() === 'GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const panel = page.locator('.nq-dispatch');
  const draw = (image,stop) => page.evaluate(([s,r]) => window.draw(s,r),[image,stop]);
  const key = name => page.keyboard.press(name);
  const shot = async label => {
    if (process.argv[2]) await page.screenshot({ animations:'disabled',
      path:join(process.argv[2],[engine,width,scale,label].join('-') + '.png') });
  };
  async function open(name) {
    const target = panel.getByText(name,{ exact:true });
    await expect(target).toBeVisible();
    for (let i = 0; i < 16 && !await target.evaluate(e => e === document.activeElement); i++) await key('Tab');
    await expect(target).toBeFocused();
    await key('Enter');
    assert.ok(await target.evaluate(e => e.parentElement.open));
    assert.ok(await target.evaluate(e => e.clientHeight >= 44));
  }
  try {
    await page.goto(url.href);
    if (scale === 200) {
      await page.getByRole('button',{name:'Sound and reading'}).click();
      await page.getByRole('combobox',{name:'Text size'}).selectOption('200');
      await key('Escape');
    }
    assert.equal(await draw(load('postern'),'W01'),false);
    assert.equal(await draw(load('minimum'),'W24'),false);
    for (const [name,match] of [['archive','Archived copy'],['compact','Supplied example'],['replayed','Historical exercise']]) {
      assert.ok(await draw(load(name),'W01'));
      await expect(panel).toContainText(match);
      if (name !== 'replayed') await expect(panel).toContainText('IC-E3');
      if (name === 'compact') {
        await expect(panel).toContainText('Old receipt left blank');
        await shot('compact');
      }
    }
    assert.ok(await draw(load('returned'),'W09'));
    await expect(panel).toContainText('The Last Courier');
    await expect(panel).toContainText('Both Accords');
    await open('Both Accords · Compare the backbone assignments');
    await expect(panel.getByText(/^Link-State · At W10/)).toBeVisible();
    await expect(panel.getByText(/^DUAL · At W11/)).toBeVisible();
    await shot('briefing');
    assert.ok(await draw(load('maximum'),'W24'));
    await shot('return');
    await open('Dispatch record');
    await open('Archived endings · 2');
    await open('Run 2 · Segment 1 · The Spare Road · DUAL Accord · The Living Wilderness');
    await expect(panel).toContainText('feasible successor');
    await expect(panel).toContainText(load('maximum').episodes.spec007.activeRun.archivedSegments[0].segmentId);
    await open('Run 1 · Segment 1 · The Spare Road · Link-State Accord · The Long Road Home');
    await expect(panel).toContainText(load('maximum').episodes.spec007.archivedRuns[0].runId);
    await shot('history');
    assert.ok(await panel.evaluate(e => e.scrollWidth <= e.clientWidth+1 &&
      e.closest('dialog').scrollWidth <= e.closest('dialog').clientWidth+1 && document.documentElement.scrollWidth <= innerWidth+1));
    const axe = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(axe.violations.map(v => [v.id,v.nodes[0].target]),[]);
    await key('Escape');
    await expect(panel).toHaveCount(0);
    let checked = 0, briefings = 0;
    if (width === 1280) for (const {label,image} of paths()) {
      if (!label.endsWith('/core')) continue;
      const [source,accord,end] = label.split('/');
      assert.ok(await draw(image,'W24'),label);
      const words = await panel.innerText();
      for (const part of [accord+' Accord', {minimum:'The Blank Atlas',postern:'The Spare Road',
        returned:'The Last Courier',archive:'The Dead Letter',compact:'The Dead Letter'}[source],
        {E1:'tracked',E2:'BGP',E3:'NAT64',E4:'unverified'}[end]]) assert.ok(words.includes(part),label+' '+part);
      assert.equal(words.includes('H → L → R → G → M'),end!=='E4',label);
      assert.equal(words.includes('IPv6'),end==='E3',label);
      if (end === 'E3') {
        // Revisit W09 with this Accord and the 23 room proofs, before the
        // hearing. The W24 examples are independent of the W09 reader.
        const before = structuredClone(image);
        const { activeRun:run, collection } = before.episodes.spec007, segment = run.activeSegment;
        Object.assign(run,{roomId:'spec007:W09',safePositionId:'spec007:W09.entry',safeState:'stable-exploration'});
        segment.choices['spec007:EW-B2'] = null;
        segment.journal.evidence = segment.journal.evidence.filter(e =>
          !['spec007:O24','spec007:lead-great-crossing'].includes(e.subjectId));
        collection.itemIds = collection.itemIds.filter(id => !id.endsWith('quartermasters-invitation'));
        before.outcomeHistory.pop();
        assert.ok(await draw(before,'W09'),label);
        const pageText = await panel.innerText();
        const cue = {minimum:'Atlas opens a page with two blank lines',postern:'The Root Bailiff wants two maps',
          returned:'The courier holds out a return envelope',archive:'keep my archive stamp off',
          compact:'keep my archive stamp off'}[source];
        assert.ok(pageText.includes(cue) && pageText.includes(accord+' Accord'),label);
        assert.equal(pageText.includes('At W10, help Abraham'),accord==='Link-State',label);
        assert.equal(pageText.includes('At W11, help Eddie'),accord==='DUAL',label);
        assert.doesNotMatch(pageText,/Both Accords|The Master of Two Worlds|H → L → R → G → M/);
        await expect(panel).toContainText(segment.choices['spec007:EW-B1'].operationId);
        if (source === 'minimum') await shot('atlas-'+accord);
        briefings++;
      }
      if (label === 'postern/Link-State/E2/core') {
        // This is the same original service followed by a later signed shutdown.
        const shutdown = load('archive');
        const later = {...image,episodes:{...image.episodes,spec002:shutdown.episodes.spec002},
          outcomeHistory:[...image.outcomeHistory,shutdown.outcomeHistory.at(-1)]};
        assert.ok(await draw(later,'W24'));
        await expect(panel).toContainText('The Spare Road · Link-State Accord · The Living Wilderness');
        await expect(panel).toContainText('Iron City now · IC-E3 seals the Postern');
        await expect(panel).toContainText(image.episodes.spec007.activeRun.origin.leadId);
        await expect(panel).not.toContainText('The Dead Letter');
        await shot('later-shutdown');
      }
      checked++;
    }
    assert.equal(checked,width===1280 ? 40 : 0);
    assert.equal(briefings,width===1280 ? 10 : 0);
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),width,height,scale,checked,'signed examples,',briefings,'briefings and keyboard checks passed');
  } finally { await ctx.close(); }
}
try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium,firefox]) {
      const browser = await engine.launch(engine===chromium ? { headless:true,args:['--mute-audio'] }
        : { headless:true,firefoxUserPrefs:{ 'media.volume_scale':'0.0','media.autoplay.default':5 } });
      try {
        for (const size of [[1280,720,100],[1440,900,100],[320,640,200]]) await play(browser,url,...size);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root,{recursive:true,force:true}); }
