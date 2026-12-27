// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable local build, existing room entries and native in-memory arrivals.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';
import book from '../../../content/spec007/quests.json' with { type: 'json' };
import { watchWalk } from './watch-walk.mjs';

const dolls = ['Open the first doll', 'Open the second doll', 'Open the third doll'];
const pond = ['Lower both grates · Passive', 'R’s pond · 172.16.2.0/24'];
const paths = {
  SQ05: [['Right ferry'], 'same pair',
    ['Left ferry', 'Change the sender to .32', 'No, pairs can share'], '192.0.2.32'],
  SQ06: [[...dolls, 'The first pointer · .88'], 'our neighbour',
    [...dolls, 'The neighbour · .6', 'Use the /25'], 'cycle'],
  SQ07: [['Four teeth · 400 ms'], 'peer’s calculation',
    ['Three teeth · 300 ms', 'Set 390 ms', 'Session up'], '554 ms'],
  SQ08: [['Lift both grates · Output enabled'], 'Two small splashes',
    [...pond, 'Leave from L', 'Check the return'], 'Quiet on both banks'],
};
const extra = {
  SQ05: [['Left ferry', 'Change the sender to .33'], 'share an exit',
    ['Left ferry', 'Change the destination to .8', 'No, pairs can share']],
  SQ06: [[...dolls, 'The neighbour · .6', 'Keep the /32'], 'cannot be installed',
    [...dolls, 'The neighbour · .6', 'Use the /25']],
  SQ07: [['Three teeth · 300 ms', 'Set 395 ms'], 'five-millisecond',
    ['Three teeth · 300 ms', 'Set 0.390 seconds', 'Session up']],
  SQ08: [['Lower both grates · Passive', 'No route'], 'stays connected',
    [...pond, 'Leave from R', 'Check the return']],
};
const finds = {
  SQ05: ['Talk', 'Talk to The Identical Eels', 'Ask why two spare berths are roped off.'],
  SQ06: ['Use', 'Use Longshot’s aperture', 'Slide the widest paper aperture all the way open.'],
  SQ07: ['Talk', 'Talk to Biff', 'Ask to see the slow hand on the back of the clock.'],
  SQ08: ['Look', 'Look at dance card', 'Check the four zeroes under the removable direction arrow.'],
};
const root = await mkdtemp(join(tmpdir(), 'nq-kingdom-quests-'));
const config = {
  configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'kingdom-quests', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      import { openWalk } from '/docs/evidence/spec007/review/walk-frame.mjs';
      import { masksStops } from '/docs/evidence/spec007/review/masks-stops.mjs';
      import { game, city } from '/tests/app/wilderness/road-campaign.ts';
      const host = game(location.search === '?direct' ? undefined : city(location.search.slice(1)));
      host.arrive();
      if (location.hash !== '#W06') host.move(location.hash.slice(1));
      openWalk(masksStops, host.current());
    `;
    if (id.endsWith('/docs/evidence/spec007/review/walk-frame.mjs')) return watchWalk(code);
  } }],
};

async function play(browser, url, key, width, height, scale) {
  const engine = browser.browserType().name();
  const item = book.quests[key], room = item.roomId.slice(8);
  const tag = [engine, key, width, scale].join('-');
  const keyboard = width === 1280, touch = width < 500;
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: touch,
    serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(6000);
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
    await expect(sheet).toContainText(item.host);
    await expect(button('Back to room')).toBeVisible();
    await expect(button('Retry quest')).toBeVisible();
    assert.deepEqual(await reader.evaluate(el => [...el.querySelectorAll('.nq-quest button, .nq-quest li, .nq-quest p'), el]
      .filter(b => b.scrollWidth > b.clientWidth + 1 || b.tagName === 'BUTTON' && (b.offsetHeight < 44 || b.offsetWidth < 44))
      .map(b => b.textContent)), [], tag);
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
    const [action, target, clue] = finds[key];
    await verb(action);
    await press(target);
    await press(clue);
    const result = reader.locator('[data-discovery]');
    await expect(result).toContainText('Filed under');
    const id = await result.getAttribute('data-discovery');
    await page.keyboard.press('Escape');
    return id;
  };
  const activity = { W05: 'Use Longshot’s desk', W06: 'Use drawbridge', W08: 'Use Prince Ripley II' }[room];
  async function fieldwork(resume) {
    await verb('Use');
    await press(activity);
    if (room === 'W05') {
      const choice = reader.locator('input[name=winner][value=s24]');
      if (resume) await expect(choice).toBeChecked();
      else await choice.check();
    } else if (room === 'W06') {
      if (!resume) {
        await reader.locator('input[name=pin][value=host]').check();
        await press('Test the intact road');
        await press('Break the distant bridge');
      }
      await expect(reader).toContainText('Root Bailiff');
      await expect(reader).toContainText('BFD stays up');
    } else {
      if (!resume) {
        await press('Unfold the ballroom');
        await press('Try RIPv2 with automatic summary');
        await press('Try the separate masks');
        await press('Send and receive RIPv2');
      }
      await expect(button('Send and receive RIPv2')).toHaveAttribute('aria-pressed', 'true');
    }
    await page.keyboard.press('Escape');
  }
  try {
    const origin = width === 1440 && ({ W05: 'courier', W06: 'span' })[room];
    await page.goto(url.href + '?' + (origin || 'direct') + '#' + room);
    const scene = page.locator('.nq-guest-stage');
    await expect(scene).toHaveAttribute('data-room', room);
    if (width === 1440 && key !== 'SQ06') await checkToolbar(page, engine);
    if (scale === 200 || keyboard) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      await press('Text scene');
      await page.keyboard.press('Escape');
      await expect(scene.getByRole('table', { name: 'Station guide' })).toBeVisible();
    }
    if (width === 1440) await fieldwork(false);
    const found = width === 1440 && (key === 'SQ05' || key === 'SQ07') && await discover();
    await verb(item.entry.split(' ')[0]);
    if (width === 1440) await shot('room');
    const initial = await image();
    const before = await scene.innerText();
    await launch(keyboard);
    if (width === 1440) {
      await shot('prompt');
      await press(repeat[0]);
    }
    await leave();
    assert.equal(await image(), initial);
    await launch();
    for (const step of mistake) { await press(step); await inspect(); }
    await expect(sheet).toContainText(why);
    assert.equal(await image(), initial);
    await shot('feedback');
    if (width === 1440) {
      const [errorSteps, explanation, equivalent] = extra[key];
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
    for (const step of width === 1440 ? extra[key][2] : repeat) await press(step);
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
      await fieldwork(true);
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
        for (const sample of [[1280,720,100], [1440,900,100], [390,844,100], [320,640,200]]) {
          for (const key of Object.keys(paths)) await play(browser, url, key, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
