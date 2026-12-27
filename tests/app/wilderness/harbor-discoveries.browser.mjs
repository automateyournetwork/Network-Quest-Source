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
import { measureFrame } from '../../../docs/evidence/spec007/review/frame-geometry.mjs';
import opening from '../../../docs/evidence/spec007/review/opening-frame.json' with { type:'json' };
import { earnWeb } from '../../../docs/evidence/spec007/review/play-register.mjs';
import { deliver } from '../../../docs/evidence/spec007/review/play-passage.mjs';
import { ride } from '../../../docs/evidence/spec007/review/play-train.mjs';
import { speak } from '../../../docs/evidence/spec007/review/play-runes.mjs';
import { cross } from '../../../docs/evidence/spec007/review/play-ferry.mjs';
import { teach, compare } from '../../../docs/evidence/spec007/review/play-dock.mjs';
import { recalculate } from '../../../docs/evidence/spec007/review/play-crystal.mjs';

// W17 and W21 both use the wrapped title measured by T132 and T137.
// Keep all ten controls and the rail exactly where they are on the opening frame.
async function checkToolbar(page,engine) {
  const prior = page.viewportSize();
  const measured = await measureFrame(page);
  for (const [width,height] of [[1280,720],[1440,900],[390,844],[320,640]]) {
    const expected = structuredClone(opening.engines[engine][width]);
    if (width === 1280) {
      expected.chrome = [3,3,1274,65];
      expected.stage = [3,68,1274,574];
    }
    assert.deepEqual(measured[width], expected, engine + ' frame at ' + width);
    await page.setViewportSize({width,height});
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const hits = await page.locator('.nq-game-toolbar:visible button:visible').evaluateAll(controls => controls.filter(b => {
      const {left,top,width,height} = b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(left+width/2,top+height/2));
    }).length);
    assert.equal(hits,10);
  }
  await page.setViewportSize(prior);
  console.log(engine,'stage heights',Object.values(measured).map(v => v.stage[3]));
}

const out = process.argv[2];
assert.ok(out, 'Supply the directory containing the disposable harbor-walk.html');
const url = pathToFileURL(join(out, 'harbor-walk.html')).href;
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const finds = frozen.discoveries.slice(24);
const preface = { Look:'Look at ', Talk:'Talk to ', Use:'Use ' };

async function visit(browser, driver, width, height) {
  const engine = driver.name(), keyboard = width === 1280, touch = width < 500;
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
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= width);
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
    await expect(dialog.locator('[data-compendium]')).toHaveCount(new Set(expected.map(f => f.compendiumId)).size);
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
  // Take the ordinary route through each exhibit without touching the clue.
  const original = async (station, opener) => {
    if (['Montgomery', 'Andi’s mirrors', 'Count Downula'].includes(station)) {
      await activate('Skip to last');
      await expect(dialog.getByRole('status')).toContainText({
        Montgomery:'implicit null', 'Andi’s mirrors':'smaller cost', 'Count Downula':'quiet hop',
      }[station]);
      await activate('Replay');
    }
    if (station === 'runestones') {
      await activate('Expand the tie');
      await expect(dialog).toContainText('The leftmost wins a tie');
    }
    const text = {
      'Vex':'4789', 'identity cube':'32 switches', 'MTU prism':'1,280 bytes', 'answer well':'tower.example',
      'Listening shoal':'The last 24 bits',
    }[station];
    if (text) await expect(dialog).toContainText(text);
    if (station === 'Angler’s announcement canopy') {
      await activate('Where does H find a default router?');
      await activate('Next line');
      await expect(dialog).toContainText('My prefix has its own lifetimes');
      await activate('More questions');
      await expect(button(finds[7].trigger.action)).toBeVisible();
    }
    await leave(opener);
  };
  const textMode = keyboard || width === 320;
  const search = async room => {
    const display = stage.locator(room === 'W21' ? '.w21-title h2' : 'header p');
    const initial = await display.innerText();
    if (textMode) {
      await activate('Sound and reading');
      if (width === 320) await page.getByLabel('Text size').selectOption('200');
      await activate('Text scene');
      await back();
      if (width === 320) await expect(page.locator('.nq-game')).toHaveCSS('font-size','32px');
      await expect(stage.getByRole('table',{name:'Station guide'})).toBeVisible();
    }
    if (room === 'W17' || room === 'W21') await shot(room);
    for (const item of finds.filter(f => f.roomId === 'spec007:' + room)) {
      const {station,target,clue,reply,character} = book.discoveries.find(d => d.id === item.id);
      const {verb,targetId,action} = item.trigger, label = station || target;
      await activate('Walk');
      await activate('Walk to ' + label);
      await expect(dialog).toHaveCount(0);
      await activate(verb);
      const name = preface[verb] + label, opener = button(name,stage);
      // W21 buttons also own transparent hit areas projected onto the art.
      // Check the actual label and each hit area independently.
      await opener.scrollIntoViewIfNeeded();
      assert.ok(await opener.evaluate(b => {
        const box = b.getBoundingClientRect();
        if (Math.min(box.height,box.width) < 44) return false;
        const contacts = [...b.querySelectorAll('.w21-contact')].filter(t => t.getClientRects().length);
        if (!contacts.length) return b.scrollWidth <= b.clientWidth + 1;
        const label = document.createRange();
        label.selectNodeContents(b.firstChild);
        const fits = [...label.getClientRects()].every(r => r.left >= box.left && r.right <= box.right);
        return fits && [b,...contacts].every(target => {
          const {x,y,width,height} = target.getBoundingClientRect();
          return b.contains(document.elementFromPoint(x + width/2,y + height/2));
        });
      }), name);
      if (keyboard) {
        await activate('Scene');
        await activate(button(name, page.locator('.nq-shell-objects')));
      } else await activate(opener);
      const card = dialog.locator('[data-target="' + targetId + '"]');
      await expect(card).toContainText(clue);
      await expect(dialog).not.toContainText(item.fact);
      await expect(button(action)).toBeVisible();
      await audit();
      if (room === 'W17' || room === 'W21') await shot('clue-' + finds.indexOf(item));
      await original(station, opener);
      await checkBook();
      await activate(opener);
      if (station === 'Angler’s announcement canopy') {
        await activate('What do M and O mean?');
        await activate('More questions');
      }
      await activate(action);
      const result = dialog.locator('[data-discovery="' + item.id + '"]');
      for (const copy of [item.fact,reply,item.source.edition,item.source.section,character])
        await expect(result).toContainText(copy);
      await expect(dialog.getByRole('heading',{name:item.title})).toBeVisible();
      await activate(result.locator('summary'));
      await expect(result).toContainText(item.source.url);
      await audit();
      if (['W17','W21','W24'].includes(room)) await shot('result-' + finds.indexOf(item));
      await leave(opener);
      earned.add(item.id);
      await checkBook(item);
    }
    assert.equal(await display.innerText(), initial);
    if (textMode) await activate('Picture scene');
    console.log(tag, room, earned.size, 'finds');
  };
  try {
    await page.goto(url);
    await expect(stage).toHaveAttribute('data-room','W01');
    await checkBook();
    // Open the actual gates. No imported image or direct state changes.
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
    await press('Use');
    await press('Use Dijkstra');
    const run = {page,press,choose,dialog,stage,back,width,signingChoice,engine:driver,test:out};
    await earnWeb(run);
    await press('Review ' + signingChoice + ' Accord');
    await press('Sign the ' + signingChoice + ' Accord');
    await expect(dialog).toContainText(signingChoice + ' Accord signed');
    await back();
    for (const room of [signingChoice === 'DUAL' ? 'W11' : 'W10','W12','W13','W15','W17']) await walk(room);
    if (width === 1440) await checkToolbar(page,engine);
    await search('W17');
    await menu();
    await expect(button(/^Walk to W19/)).toHaveCount(0);
    await back();
    await deliver({...run, bytes:width === 320 ? 1400 : 1476});
    await walk('W18');
    await search('W18');
    await ride(run);
    await menu();
    await expect(button(/^Walk to W24/)).toHaveCount(0);
    await back();
    await walk('W17');
    for (const [room, solve] of [['W19',speak],['W20',cross],['W21',teach],['W22',recalculate]]) {
      await walk(room);
      if (room === 'W21') await expect(stage.locator('.w21-room')).toHaveAttribute('data-art','ready',{timeout:15000});
      if (room === 'W21' && width === 1440) await checkToolbar(page,engine);
      await search(room);
      await solve(run);
      if (room === 'W21') await compare(run);
    }
    await walk('W23');
    await search('W23');
    await press('Use');
    await press('Use Friendship bridge');
    await dialog.getByRole('textbox',{name:/Synthesized AAAA/}).fill('2001:db8:23:64::c633:6407');
    await press('Weave address');
    await choose('return','b23');
    await press('Send from Village');
    await choose('path','native-ipv4');
    await press('Try the Quay');
    await press('File O23');
    if (await dialog.count()) await back();
    await expect(stage).toContainText('O23 verified');
    await walk('W24');
    await search('W24');
    assert.equal(earned.size,12);
    await press('Use');
    await press('Use Hearing docket');
    await expect(dialog).toContainText('O01');
    await expect(button(/^Sign /)).toHaveCount(0);
    await back();
    await menu();
    const tally = await dialog.locator('p').filter({hasText:/^Completed puzzles/}).innerText();
    assert.deepEqual(tally.match(/W\d\d/g), ['W04','W08','W09','W17','W18','W19','W20','W21','W22','W23']);
    await dialog.locator('select').selectOption('spec007:W17');
    await press('Fast travel to W17');
    await expect(stage).toContainText('O17 verified');
    await activate('Look');
    await activate('Look at Protocol type punch');
    await activate(finds[0].trigger.action);
    await leave(button('Look at Protocol type punch'));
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

for (const driver of [chromium, firefox]) {
  const browser = await driver.launch(driver === chromium ? {headless:true,args:['--mute-audio']}
    : {headless:true,firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}});
  try {
    console.log(driver.name(), browser.version());
    for (const dimensions of [[1440,900],[1280,720],[390,844],[320,640]]) await visit(browser,driver,...dimensions);
  } finally { await browser.close(); }
}
