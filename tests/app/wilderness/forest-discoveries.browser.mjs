// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local connected guest walk only. Build with preview-first-pair.mjs --harbor.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, firefox, expect } from '@playwright/test';
import book from '../../../content/spec007/discoveries.json' with { type: 'json' };
import frozen from '../../../content/spec007/production.json' with { type: 'json' };
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';
import { finishBazaar, finishCouncil, finishParliament, finishPass, finishTemples }
  from '../../../docs/evidence/spec007/review/play-forest.mjs';
import { finishConcert } from '../../../docs/evidence/spec007/review/play-echoes.mjs';
import { finishMinistry } from '../../../docs/evidence/spec007/review/play-ministry.mjs';

const out = process.argv[2];
assert.ok(out, 'Supply the directory containing the disposable harbor-walk.html');
const url = pathToFileURL(join(out, 'harbor-walk.html')).href;
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const finds = frozen.discoveries.slice(12, 24);
const preface = { Look:'Look at ', Talk:'Talk to ', Use:'Use ' };

async function visit(browser, width, height) {
  const engine = browser.browserType().name(), keyboard = width === 1280, touch = width < 500;
  const signingChoice = (engine === 'chromium') === (keyboard || width === 390) ? 'DUAL' : 'Link-State';
  const tag = [engine, width, signingChoice].join('-');
  const context = await browser.newContext({viewport:{width,height}, hasTouch:touch, reducedMotion:'reduce', serviceWorkers:'block'});
  const page = await context.newPage(), errors = [], earned = new Set();
  page.setDefaultTimeout(7000);
  page.on('pageerror', e => errors.push(e.message));
  await context.route(/^https?:/, route => { errors.push('Unexpected network request'); return route.abort(); });
  const stage = page.locator('.nq-guest-stage'), dialog = page.locator('.nq-guest-reader[open]');
  const shot = suffix => page.screenshot({path:join(out, tag + '-' + suffix + '.png'), animations:'disabled'});
  const button = (name, parent = page) => parent.getByRole('button', { name, exact:typeof name === 'string' });
  const press = name => button(name).click();
  const choose = (k,v) => dialog.locator('input[name="' + k + '"][value="' + v + '"]').check();
  const back = () => page.keyboard.press('Escape');
  const menu = async () => { await press('Game'); await press('Walk or use the Atlas'); };
  const walk = async room => {
    await menu();
    await press(new RegExp('^Walk to ' + room));
    await expect(stage).toHaveAttribute('data-room', room);
  };
  const activate = async target => {
    const element = typeof target === 'string' ? button(target) : target;
    if (touch) return element.tap();
    if (!keyboard) return element.click();
    for (let n = 0; n < 65; n++) {
      if (await element.evaluate(el => el === document.activeElement)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('Tab missed ' + target);
  };
  const leave = async opener => {
    if (touch) await activate('Back to room');
    else await back();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  };
  const audit = async () => {
    assert.deepEqual(await dialog.evaluate(el => [...el.querySelectorAll('.nq-find, .nq-find :is(button,summary,p)'), el]
      .filter(b => b.clientHeight && (b.scrollWidth > b.clientWidth + 1 ||
        ['SUMMARY','BUTTON'].includes(b.tagName) && Math.min(b.offsetHeight,b.offsetWidth) < 44))
      .map(b => b.textContent.slice(0, 60))), []);
    if (!keyboard) return;
    if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({content:axe});
    const violations = await page.evaluate(async () => (await window.axe.run(document, {
      runOnly:{type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
    })).violations.map(v => [v.id,v.nodes[0].target]));
    assert.deepEqual(violations, []);
  };
  const checkBook = async item => {
    await activate('Compendium');
    const expected = finds.filter(f => earned.has(f.id));
    assert.deepEqual(await dialog.locator('article[data-discovery]').evaluateAll(a => a.map(n => n.dataset.discovery)),
      expected.map(f => f.id));
    await expect(dialog.locator('[data-compendium]')).toHaveCount(expected.length);
    if (!expected.length) await expect(dialog).toContainText('No finds yet');
    if (item) {
      const group = dialog.locator('[data-compendium="' + item.compendiumId + '"]');
      await activate(group.locator(':scope > summary'));
      const note = group.locator('[data-discovery="' + item.id + '"]');
      await expect(note).toContainText(item.title + ' · ' + item.roomId.slice(8) + ' · Current');
      await expect(note).toContainText(item.fact);
      await activate(note.locator('summary'));
      await expect(note).toContainText(item.source.url);
      await audit();
      if (item === finds[11]) await shot('book');
    }
    await leave(button('Compendium'));
  };
  // Existing exhibits and conversations must still work without earning a find.
  const original = async (station, opener) => {
    if (['Dora', 'Eddie', 'villages'].includes(station)) {
      await activate('Next reading');
      await activate('Replay');
      if (station === 'villages') await expect(dialog).toContainText('Natalie the Newt');
    }
    if (station === 'sand bowls') {
      await choose('timers','30');
      await activate('Tip the sand bowls');
      await expect(dialog).toContainText('Timers matched');
    }
    if (station === 'mirror') {
      await activate('From non-client N');
      await expect(dialog).toContainText('A non-client’s route goes to clients only');
    }
    if (station === 'alias organ') {
      await activate('Press the bottom pedal');
      await expect(dialog).toContainText('32 groups · 01:00:5e:01:01:01');
    }
    await leave(opener);
    if (station === 'deep carving chisel') {
      await expect(page.locator('.nq-shell-status')).toContainText('Compare the deepest narrow carving');
      await activate('Use');
      await activate('Use deep carving chisel');
      await expect(dialog).toContainText('Optional metric bench');
      await expect(dialog.locator('.nq-find')).toHaveCount(0);
      await leave(button('Use deep carving chisel'));
      await activate('Look');
    }
  };
  const search = async room => {
    const initial = await stage.locator('header p').innerText();
    if (keyboard || width === 320) {
      await activate('Sound and reading');
      if (width === 320) await page.getByLabel('Text size').selectOption('200');
      await activate('Text scene');
      await back();
      await expect(stage.getByRole('table',{name:'Station guide'})).toBeVisible();
    }
    if (width === 1440 || room === 'W09') await shot(room);
    for (const item of finds.filter(f => f.roomId === 'spec007:' + room)) {
      const {station,target,clue,reply,character} = book.discoveries.find(d => d.id === item.id);
      const {verb,targetId,action} = item.trigger, label = station || target;
      await activate('Walk');
      await activate('Walk to ' + label);
      await expect(dialog).toHaveCount(0);
      await activate(verb);
      const name = preface[verb] + label, opener = button(name,stage);
      assert.ok(await opener.evaluate(b => Math.min(b.offsetHeight,b.offsetWidth) >= 44 && b.scrollWidth <= b.clientWidth + 1));
      if (keyboard) {
        await activate('Scene');
        await activate(button(name, page.locator('.nq-shell-objects')));
      } else await activate(opener);
      const card = dialog.locator('[data-target="' + targetId + '"]');
      await expect(card).toContainText(clue);
      await expect(card).not.toContainText(item.fact);
      await expect(button(action)).toBeVisible();
      await audit();
      if (room === 'W12') await shot('chisel');
      await original(station, opener);
      await checkBook();
      await activate(opener);
      await activate(action);
      const result = dialog.locator('[data-discovery="' + item.id + '"]');
      for (const copy of [item.fact, reply, item.source.edition, item.source.section, character])
        await expect(result).toContainText(copy);
      await expect(dialog.getByRole('heading',{name:item.title})).toBeVisible();
      await activate(result.locator('summary'));
      await expect(result).toContainText(item.source.url);
      await audit();
      if (room === 'W14') await shot('result-' + finds.indexOf(item));
      await leave(opener);
      earned.add(item.id);
      await checkBook(item);
    }
    assert.equal(await stage.locator('header p').innerText(), initial);
    console.log(tag, room, earned.size, 'finds');
  };
  try {
    await page.goto(url);
    await expect(stage).toHaveAttribute('data-room', 'W01');
    await checkBook();
    // Start from the real Postern and open both road gates. No injected saves.
    await walk('W03');
    await walk('W04');
    for (const action of ['Use','Use X1 loan station','Restore the fiber','Set the DHCP helper',
      'Allow VLAN 40','Check power and carrier','Check trunk and MACs','Check routes and DHCP','Report restored service'])
      await press(action);
    await expect(dialog).toContainText('X1 and O04 verified');
    await back();
    for (const room of ['W05', 'W06', 'W08']) await walk(room);
    for (const action of ['Use','Use Prince Ripley II','Unfold the ballroom','Try RIPv2 with automatic summary',
      'Try the separate masks','Send and receive RIPv2','Disable automatic summary','Match L to R']) await press(action);
    await choose('identify','t60.LR');
    await choose('diagnosis','authentication-mismatch');
    for (const action of ['Retest the invitations','Walk L to R','Walk R to L','File both walks']) await press(action);
    await expect(dialog).toContainText('O08 verified');
    await back();
    await walk('W09');
    if (width === 1440) await checkToolbar(page,engine);
    await press('Use');
    await press('Use Dijkstra');
    await press('Compare the neighbours');
    await back();
    await search('W09');
    await press('Use');
    await press('Use Dijkstra');
    await expect(button('Compare the neighbours')).toHaveCount(0);
    const fill = (name,n) => dialog.locator('input[name="' + name + '"]').fill(String(n));
    await fill('area',0);
    for (const side of ['before','after']) {
      const before = side === 'before';
      for (const [router,cost] of Object.entries({ B:before?8:10,C:5,D:before?9:11,E:7 })) await fill(side+router,cost);
      for (const path of before ? ['ACBD'] : ['ABD','ACED']) await choose(side+'Path',path);
    }
    for (const action of ['Repair and send Hellos','Run SPF from A','Cut C–B','Recalculate the web','File both trees'])
      await press(action);
    await expect(dialog).toContainText('O09 verified');
    await press('Review ' + signingChoice + ' Accord');
    await expect(button('Back to preparation')).toBeFocused();
    await press('Sign the ' + signingChoice + ' Accord');
    await expect(dialog).toContainText(signingChoice + ' Accord signed');
    await back();
    const run = {press,choose,dialog,stage,back,width,signingChoice,instrument:'loan'};
    const stops = {W10:finishCouncil,W11:finishPass,W12:finishTemples,W13:finishBazaar,W14:finishParliament,
      W15:finishMinistry,W16:finishConcert};
    const left = signingChoice === 'Link-State' ? 'W10' : 'W11';
    for (const room of [left,'W12',left === 'W10' ? 'W11' : 'W10','W12','W13','W14','W16','W15']) {
      await walk(room);
      if (room === 'W12' && earned.size === 6) {
        await expect(stage).toContainText('O12 verified');
        continue;
      }
      await search(room);
      // The original Ministry exercise checks its painted seal after filing.
      if (room === 'W15' && (keyboard || width === 320)) await activate('Picture scene');
      await stops[room](run);
    }
    assert.equal(earned.size, 12);
    await menu();
    const tally = await dialog.locator('p').filter({hasText:/^Completed puzzles/}).innerText();
    assert.deepEqual(tally.match(/W\d\d/g), ['W04','W08','W09','W10','W11','W12','W13','W14','W15','W16']);
    await dialog.locator('select').selectOption('spec007:W09');
    await press('Fast travel to W09');
    await expect(stage).toContainText(signingChoice + ' Accord');
    await activate('Look at Two-way perch');
    await activate(finds[0].trigger.action);
    await leave(button('Look at Two-way perch'));
    await checkBook(finds[0]);
    await page.reload();
    earned.clear();
    await checkBook();
    assert.deepEqual(errors, []);
    console.log(tag, 'passed');
  } catch (error) {
    await shot('failure');
    console.error(tag, await page.locator('body').innerText().then(s => s.slice(-1000)));
    throw error;
  } finally { await context.close(); }
}

for (const engine of [chromium, firefox]) {
  const browser = await engine.launch(engine === chromium ? {headless:true,args:['--mute-audio']}
    : {headless:true,firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}});
  try {
    console.log(engine.name(), browser.version());
    for (const dimensions of [[1440,900],[1280,720],[390,844],[320,640]]) await visit(browser, ...dimensions);
  } finally { await browser.close(); }
}
