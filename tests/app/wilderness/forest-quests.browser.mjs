// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable local build, existing room entries and native in-memory arrivals.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { paths as hearings } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';
import book from '../../../content/spec007/quests.json' with { type: 'json' };
import exercises from '../../../content/spec007/practices.json' with { type: 'json' };
import { watchWalk } from './watch-walk.mjs';

const paths = {
  SQ09: [['Admit types 4 and 5 too'], 'The lid springs open',
    ['Keep both type 3 cards', 'Keep only the default'], 'One sign fits'],
  SQ10: [['Send type 7 across'], 'A soggy original',
    ['Print type 5', 'Keep it inside', 'Check the range'], 'The press stays dry'],
  SQ11: [['Stuck already'], 'One second short',
    ['Active · Still waiting', 'Stuck at R11', 'Replay with a route reply'], 'The reply thaws out'],
  SQ12: [['A standby router'], 'No third router',
    ['The shared LAN', 'Cinder at L1', 'Dune at L2'], 'One pool, two reflections'],
};
const extra = {
  SQ09: [['Keep both type 3 cards', 'Bar both type 3 cards'], 'a way out'],
  SQ10: [['Print type 5', 'Print type 5 again'], 'The paddle locks'],
  SQ11: [['Active · Still waiting', 'Use Z on receipt'], 'Two receipts, no route'],
  SQ12: [['The shared LAN', 'Cinder at L1', 'Ash keeps L2'], 'A longer shadow',
    ['The shared LAN', '1921.6800.9001.03', '1921.6800.2001.04']],
};
const finds = {
  W10: ['Talk', 'Talk to Dora', 'Ask why the reserve painter never signs a network sheet.'],
  W11: ['Talk', 'Talk to Eddie', 'Ask why the passive flag flies over a busy pass.'],
  W12: ['Look', 'Look at deep carving chisel', 'Compare the width of the neighbour carving and the IP carving.'],
};
const practices = {
  W10: [['Admit Bruno','Keep both seated','Promote R2','Follow the second vacancy'], 'The crown finally fits'],
  W11: [['Y only','Keep Z in reserve'], 'A spare trail'],
  W12: [['Area 49.0001','LLC carries IS-IS'], 'Straight from the link'],
};
const drafts = {
  W10: ['Use Dora', null, 'input[name=dr42][value=R3]'],
  W11: ['Use Eddie', null, 'input[name=Y][value=feasible-backup]'],
  W12: ['Use Isidora', 'Lift the link carving', 'input[name=afi][value=private]'],
};
const signed = {};
for (const { label, image } of hearings()) {
  if (label === 'postern/Link-State/E3/core' || label === 'returned/DUAL/E4/core') signed[label.split('/')[1]] = image;
}
const root = await mkdtemp(join(tmpdir(), 'nq-forest-quests-'));
const config = {
  configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'forest-quests', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      import { openWalk } from '/docs/evidence/spec007/review/walk-frame.mjs';
      import { councilStops } from '/docs/evidence/spec007/review/council-stops.mjs';
      import { mountPass, passTools } from '/src/app/wilderness/W11.ts';
      import { city, game } from '/tests/app/wilderness/road-campaign.ts';
      import { toCouncil } from '/tests/app/wilderness/council-campaign.ts';
      import { toPass } from '/tests/app/wilderness/pass-campaign.ts';
      const query = new URL(location.href).searchParams, choice = query.get('accord');
      const sample = choice === 'Link-State' ? city('span') : choice === 'DUAL' ? city('courier') : undefined;
      const host = query.has('signed') ? game((${JSON.stringify(signed)})[choice])
        : await (location.hash === '#W11' ? toPass : toCouncil)(choice, sample);
      if (query.has('signed')) host.move(location.hash.slice(1), 'atlas');
      else if (location.hash === '#W12') host.move('W12');
      openWalk([...councilStops, ['spec007:W11',[mountPass,'DUALity',passTools]]], host.current());
    `;
    if (id.endsWith('/docs/evidence/spec007/review/walk-frame.mjs')) return watchWalk(code);
  } }],
};

async function play(browser, url, key, width, height, scale, accord, verdict = null) {
  const engine = browser.browserType().name();
  const item = book.quests[key], room = item.roomId.slice(8);
  const tag = [engine, key, width, scale, accord ?? 'unsigned', verdict].filter(Boolean).join('-');
  const keyboard = width === 1280, touch = width < 500;
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/') && route.request().method() === 'GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const [mistake, why, repeat, result] = paths[key];
  const station = page.locator('.nq-guest-stage').getByRole('button', { name: item.entry, exact: true });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const press = async name => {
    const target = typeof name === 'object' && !(name instanceof RegExp) ? name : button(name);
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate(b => document.activeElement === b)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('Tab missed ' + target);
  };
  const reader = page.locator('.nq-guest-reader[open]');
  const sheet = reader.locator('.nq-quest');
  const image = () => page.evaluate(() => window.questImage());
  const shot = async suffix => {
    if (process.argv[2]) await page.screenshot({ animations: 'disabled', path: join(process.argv[2], tag + '-' + suffix + '.png') });
  };
  const inspect = async () => {
    await expect(sheet).toHaveAttribute('data-quest', item.id);
    await expect(sheet).toHaveAttribute('data-prop', item.propId);
    await expect(sheet).toContainText(item.prop);
    await expect(sheet).toHaveAttribute('data-host', item.hostId);
    await expect(reader.locator('h2')).toHaveText('Side quest · ' + item.title);
    await expect(sheet.locator('h3')).toHaveText(item.title === item.host ? item.prop : item.host + ' · ' + item.prop);
    await expect(button('Back to room')).toBeVisible();
    await expect(button('Retry quest')).toBeVisible();
    assert.deepEqual(await reader.evaluate(el => {
      const frame = el.getBoundingClientRect();
      return [...el.querySelectorAll('h2,button,.nq-quest :is(h3,p,strong)'), el].filter(b =>
        // An inline strong has no client box. Check each wrapped line's actual edges.
        [...b.getClientRects()].some(r => r.left < frame.left - 1 || r.right > frame.right + 1)
        || (b.clientWidth > 0 && b.scrollWidth > b.clientWidth + 1)
        || (b.tagName === 'BUTTON' && (b.offsetHeight < 44 || b.offsetWidth < 44))
      ).map(b => b.textContent);
    }), [], tag);
  };
  const launch = async (viaScene = false) => {
    if (viaScene) {
      await press(/^Scene/);
      await press(page.locator('.nq-shell-objects').getByRole('button', { name: item.entry, exact: true }));
    } else await press(station);
    const link = button('Side quest · ' + item.title);
    assert.ok(await link.evaluate(b => b.offsetHeight >= 44 && b.offsetWidth >= 44 && b.scrollWidth <= b.clientWidth + 1), tag);
    if (width === 1440) await shot('station');
    await press(link);
    await inspect();
    await expect(sheet).toContainText(item.prompt);
  };
  const leave = async () => {
    if (touch) await press('Back to room');
    else await page.keyboard.press('Escape');
    await expect(reader).toHaveCount(0);
    await expect(station).toBeFocused();
  };
  const verb = name => press(new RegExp('^' + name + '(?:$| [A-Z]$)'));
  const discover = async () => {
    const [action, target, clue] = finds[room];
    await verb(action);
    await press(target);
    await press(clue);
    const result = reader.locator('[data-discovery]');
    await expect(result).toContainText('Filed under');
    const id = await result.getAttribute('data-discovery');
    await page.keyboard.press('Escape');
    return id;
  };
  async function fieldwork(resume) {
    const [open, start, selection] = drafts[room];
    await verb('Use');
    await press(open);
    if (resume) await expect(reader.locator(selection)).toBeChecked();
    else {
      if (start) await press(start);
      await reader.locator(selection).check();
    }
    await page.keyboard.press('Escape');
  }
  async function practice() {
    const [moves, result] = practices[room];
    const before = await image(), sample = exercises.rooms[room];
    await verb('Use');
    await press(sample.entry);
    await press('Practice · ' + sample.title);
    for (const action of moves) await press(action);
    await expect(reader.locator('.nq-practice')).toContainText(result);
    await page.keyboard.press('Escape');
    assert.equal(await image(), before);
  }
  async function walk(to) {
    await press('Game');
    await press('Walk or use the Atlas');
    await press(new RegExp('^Walk to ' + to));
    await expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', to);
  }
  try {
    await page.goto(url.href + (accord ? '?accord=' + accord : '') + (verdict ? '&signed' : '') + '#' + room);
    const scene = page.locator('.nq-guest-stage');
    await expect(scene).toHaveAttribute('data-room', room);
    if (width === 1440 && key !== 'SQ10') await checkToolbar(page, engine);
    if (scale === 200 || keyboard) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      await press('Text scene');
      await page.keyboard.press('Escape');
      await expect(scene.getByRole('table', { name: 'Station guide' })).toBeVisible();
    }
    if (width === 1440) await fieldwork(false);
    const found = width === 1440 && (key === 'SQ09' || key === 'SQ11') && await discover();
    if (width === 1440 && !found) await practice();
    await verb('Talk');
    if (width === 1440) await shot('room');
    const initial = await image();
    const prior = JSON.parse(initial).episodes.spec007.activeRun.activeSegment;
    assert.equal(prior.choices['spec007:EW-B1']?.option ?? null, accord);
    assert.equal(prior.choices['spec007:EW-B2']?.option ?? null, verdict ? 'spec007:EW-' + verdict : null);
    assert.equal(!!prior.proofs['spec007:O' + room.slice(1)], !!verdict);
    assert.deepEqual(prior.journal.completedQuestIds, []);
    const before = await scene.innerText();
    await launch(keyboard);
    if (width === 1440 || scale === 200) await shot('prompt');
    if (width === 1440) await press(repeat[0]);
    await leave();
    assert.equal(await image(), initial);
    await launch();
    for (const step of mistake) { await press(step); await inspect(); }
    await expect(sheet).toContainText(why);
    assert.equal(await image(), initial);
    await shot('feedback');
    if (width === 1440) {
      const [errorSteps, explanation, equivalent = repeat] = extra[key];
      await press('Retry quest');
      for (const step of errorSteps) await press(step);
      await expect(sheet).toContainText(explanation);
      await press('Retry quest');
      await page.evaluate(() => { window.refuseQuest = true; });
      for (const step of equivalent) await press(step);
      await expect(sheet).toContainText('could not be recorded');
      await expect(sheet).not.toContainText('Side quest complete');
      assert.equal(await image(), initial);
      await page.evaluate(() => { window.refuseQuest = false; });
      await shot('refusal');
    }
    await press('Retry quest');
    await expect(sheet).toContainText(item.prompt);
    for (const step of repeat) { await press(step); await inspect(); }
    await expect(sheet).toContainText(result);
    await expect(sheet).toContainText('Side quest complete');
    const earned = JSON.parse(initial);
    earned.episodes.spec007.activeRun.activeSegment.journal.completedQuestIds.push(item.id);
    assert.deepEqual(JSON.parse(await image()), earned);
    if (keyboard) {
      const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
    }
    await shot('result');
    await leave();
    assert.equal(await scene.innerText(), before);
    await press(station);
    await press('Side quest · ' + item.title + ' · Complete');
    await expect(sheet).toContainText('Already complete');
    for (const step of width === 1440 ? extra[key][2] ?? repeat : repeat) await press(step);
    await expect(sheet).toContainText('Side quest complete');
    await press('Retry quest');
    await leave();
    assert.deepEqual(JSON.parse(await image()), earned);
    if (width === 1440) {
      const find = found || await discover();
      const current = JSON.parse(await image()).episodes.spec007.activeRun.activeSegment;
      assert.deepEqual(current.journal.discoveryIds, [find]);
      assert.deepEqual(current.journal.completedQuestIds, [item.id]);
      assert.deepEqual(current.proofs, earned.episodes.spec007.activeRun.activeSegment.proofs);
      if (found) await practice();
      await fieldwork(true);
      await walk(room === 'W12' ? 'W10' : 'W09');
      await walk(room);
      await verb('Talk');
      await press(station);
      await press('Side quest · ' + item.title + ' · Complete');
      await expect(sheet).toContainText('Already complete');
      await leave();
      const revisited = JSON.parse(await image()).episodes.spec007.activeRun.activeSegment;
      assert.deepEqual(revisited, current);
    }
    assert.deepEqual(errors, []);
    console.log(tag, 'passed');
  } catch (e) {
    await shot('failure');
    console.error(tag, await page.locator('body').innerText().then(s => s.slice(-520)));
    throw e;
  } finally { await context.close(); }
}

try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium, firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
        : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
      try {
        console.log(engine.name(), browser.version());
        for (const sample of [[1280,720,100,null], [1280,720,100,'Link-State'], [1280,720,100,'DUAL'],
          [1440,900,100,'DUAL'], [390,844,100,null], [320,640,200,'Link-State'],
          [1280,720,100,'Link-State','E3'], [1280,720,100,'DUAL','E4']]) {
          for (const key of Object.keys(paths)) await play(browser, url, key, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
