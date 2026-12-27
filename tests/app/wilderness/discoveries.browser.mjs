// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Run on a disposable connected walk produced by preview-first-pair.mjs --harbor.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, firefox, expect } from '@playwright/test';
import book from '../../../content/spec007/discoveries.json' with { type: 'json' };
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const out = process.argv[2];
assert.ok(out, 'Supply the temporary directory containing harbor-walk.html');
const archive = pathToFileURL(join(out, 'harbor-walk.html')).href;
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const finds = book.discoveries.slice(0, 12);
const preface = { Look: 'Look at ', Talk: 'Talk to ', Use: 'Use ' };

async function run(browser, width, height) {
  const engine = browser.browserType().name();
  const touch = width < 500, keyboard = width === 1280;
  const tag = engine + '-' + width;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce',
    serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [], earned = [];
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await context.route(/^https?:/, route => { errors.push('Network request'); return route.abort(); });
  page.setDefaultTimeout(6000);
  const button = name => page.getByRole('button', {name, exact: typeof name === 'string'});
  const stage = page.locator('.nq-guest-stage'), reader = page.locator('.nq-guest-reader[open]');
  const screenshot = suffix => page.screenshot({ animations: 'disabled', path: join(out, tag + '-' + suffix + '.png') });
  const activate = async target => {
    const el = typeof target === 'string' || target instanceof RegExp ? button(target) : target;
    if (touch) return el.tap();
    if (!keyboard) return el.click();
    for (let count = 0; count < 65; count++) {
      if (await el.evaluate(b => b === document.activeElement)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('Tab missed ' + el);
  };
  const exit = async opener => {
    if (touch) await activate('Back to room');
    else await page.keyboard.press('Escape');
    await expect(reader).toHaveCount(0);
    if (opener) await expect(opener).toBeFocused();
  };
  const audit = async () => {
    assert.deepEqual(await reader.evaluate(el => [...el.querySelectorAll('.nq-find button, .nq-find summary, .nq-find, .nq-find p'), el]
      .filter(b => b.clientHeight && (b.scrollWidth > b.clientWidth + 1 ||
        ['SUMMARY','BUTTON'].includes(b.tagName) && (b.offsetHeight < 44 || b.offsetWidth < 44)))
      .map(b => b.textContent.slice(0, 60))), []);
    if (keyboard) {
      if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({content: axe});
      const violations = await page.evaluate(async () => (await window.axe.run(document, {
        runOnly: {type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
      })).violations.map(v => [v.id, v.nodes[0].target]));
      assert.deepEqual(violations, []);
    }
  };
  const compendium = async item => {
    await activate('Compendium');
    const pages = reader.locator('[data-compendium]');
    await expect(pages).toHaveCount(new Set(earned.map(entry => entry.compendiumId)).size);
    assert.deepEqual(await reader.locator('article[data-discovery]').evaluateAll(nodes => nodes.map(n => n.dataset.discovery)),
      earned.map(entry => entry.id));
    if (item) {
      const group = reader.locator('[data-compendium="' + item.compendiumId + '"]');
      const cover = group.locator(':scope > summary');
      await expect(cover).toHaveText(item.character);
      await activate(cover);
      const note = group.locator('[data-discovery="' + item.id + '"]');
      await expect(note).toBeVisible();
      await expect(note).toContainText(item.title + ' · ' + item.roomId.slice(8) + ' · Current');
      await expect(note).toContainText(item.fact);
      await expect(note).toContainText(item.reply);
      await activate(note.locator('summary'));
      await expect(note).toContainText(item.source.url);
      await audit();
      if (item === finds[5] || item === finds[11]) await screenshot('book-' + item.roomId.slice(8));
    } else if (!earned.length) await expect(reader).toContainText('No finds yet');
    await exit(button('Compendium'));
  };
  const menu = async () => { await activate('Game'); await activate('Walk or use the Atlas'); };
  const walk = async room => {
    await menu();
    await activate(new RegExp('^Walk to ' + room));
    await expect(stage).toHaveAttribute('data-room', room);
  };
  try {
    await page.goto(archive);
    await expect(stage).toHaveAttribute('data-room', 'W01');
    if (width === 1440) await checkToolbar(page, engine);
    await compendium();
    for (const n of [1, 2, 3, 4, 5, 6, 5, 7, 8]) {
      const room = 'W0' + n;
      if (n !== 1) await walk(room);
      if (n === 5 && earned.length === 10) continue;
      if (keyboard || width === 320) {
        await activate('Sound and reading');
        if (width === 320) await page.getByLabel('Text size').selectOption('200');
        await activate('Text scene');
        await page.keyboard.press('Escape');
        await expect(stage.getByRole('table', {name:'Station guide'})).toBeVisible();
      }
      if (width === 1440) await screenshot(room);
      if (n === 4) {
        await activate('Use');
        await activate('Use X1 loan station');
        await activate('Restore the fiber');
        await exit();
      }
      for (const item of finds.filter(entry => entry.roomId === 'spec007:' + room)) {
        const { verb, action, targetId } = item.trigger;
        const label = preface[verb] + (item.station || item.target);
        await activate(verb);
        const opener = stage.getByRole('button', { name: label, exact: true });
        await expect(opener).toBeVisible();
        assert.ok(await opener.evaluate(el => el.offsetHeight >= 44 && el.offsetWidth >= 44));
        const open = async viaScene => {
          if (viaScene) {
            await activate('Scene');
            await activate(page.locator('.nq-shell-objects').getByRole('button', { name: label, exact: true }));
          } else await activate(opener);
          const clue = reader.locator('[data-target="' + targetId + '"]');
          await expect(clue).toContainText(item.clue);
          await expect(clue).not.toContainText(item.fact);
          await expect(button(action)).toBeVisible();
        };
        await open(keyboard);
        await audit();
        await exit(opener);
        await compendium();
        await open(false);
        await activate(action);
        const sheet = reader.locator('[data-discovery="' + item.id + '"]');
        for (const copy of [item.fact, item.reply, item.source.edition, item.source.section, item.character])
          await expect(sheet).toContainText(copy);
        await expect(reader.getByRole('heading', {name: item.title})).toBeVisible();
        await activate(sheet.locator('summary'));
        await expect(sheet).toContainText(item.source.url);
        await audit();
        if (n === 3 || n === 6) await screenshot('result-' + finds.indexOf(item));
        await exit(opener);
        earned.push(item);
        await compendium(item);
      }
      if (n === 4) {
        await menu();
        await expect(reader).toContainText('Completed puzzles · No completed puzzles yet');
        await expect(button(/^Walk to W05/)).toHaveCount(0);
        await exit();
        await activate('Use');
        await activate('Use X1 loan station');
        for (const text of ['Set the DHCP helper','Allow VLAN 40','Check power and carrier',
          'Check trunk and MACs','Check routes and DHCP','Report restored service']) await activate(text);
        await expect(reader).toContainText('X1 and O04 verified');
        await exit();
      }
      console.log(tag, room, earned.length, 'finds');
    }
    await menu();
    await expect(reader).toContainText('Completed puzzles · W04');
    await expect(reader).not.toContainText('Settlement lit · W08');
    await reader.locator('select').selectOption('spec007:W01');
    await activate('Fast travel to W01');
    await compendium(finds[0]);
    await activate('Look at Padding comb');
    await activate(finds[0].trigger.action);
    await exit();
    await compendium(finds.at(-1));
    await page.reload();
    earned.length = 0;
    await compendium();
    assert.deepEqual(errors, []);
    console.log(tag, 'passed');
  } catch (error) {
    await screenshot('failure');
    console.error(tag, await page.locator('body').innerText().then(s => s.slice(-500)));
    throw error;
  } finally { await context.close(); }
}

for (const engine of [chromium, firefox]) {
  const browser = await engine.launch(engine === chromium ? {headless:true,args:['--mute-audio']}
    : {headless:true,firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}});
  try {
    console.log(engine.name(), browser.version());
    for (const dimensions of [[1440,900],[1280,720],[390,844],[320,640]]) await run(browser, ...dimensions);
  } finally { await browser.close(); }
}
