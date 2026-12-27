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
import { measureFrame } from '../../../docs/evidence/spec007/review/frame-geometry.mjs';
import opening from '../../../docs/evidence/spec007/review/opening-frame.json' with { type: 'json' };
import book from '../../../content/spec007/quests.json' with { type: 'json' };
import exercises from '../../../content/spec007/practices.json' with { type: 'json' };
import { watchWalk } from './watch-walk.mjs';

// W15 and W17 can use W21's second line of title space at 1280.
// The ten commands retain their measured opening positions.
async function checkToolbar(page, engine, room) {
  const prior = page.viewportSize();
  const measured = await measureFrame(page);
  for (const [width,height] of [[1280,720],[1440,900],[390,844],[320,640]]) {
    const expected = structuredClone(opening.engines[engine][width]);
    if (room !== 'W14' && width === 1280 && measured[width].stage[3] === 574) {
      expected.chrome = [3,3,1274,65];
      expected.stage = [3,68,1274,574];
    }
    assert.deepEqual(measured[width], expected, engine + ' ' + room + ' frame at ' + width);
    await page.setViewportSize({ width,height });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const hits = await page.locator('.nq-game-toolbar:visible button:visible').evaluateAll(controls =>
      controls.filter(b => {
        const { left, top, width, height } = b.getBoundingClientRect();
        return b.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      }).length);
    assert.equal(hits, 10);
  }
  await page.setViewportSize(prior);
  console.log(engine, room, 'stage heights', Object.values(measured).map(v => v.stage[3]));
}

const paths = {
  SQ13: [['West · 64501','East · 64502'], 'Returned by claw',
    ['West · 64501','Canopy · 64503'], 'Two invitations delivered'],
  SQ14: [['Q by sticker'], 'Just a sticker',
    ['P by length','Q by preference'], 'A vote for the longer road'],
  SQ15: [['Return blocked'], 'The scroll comes back',
    ['Return offered','Deny tag 77'], 'The hook catches'],
  SQ16: [['Endpoint · 10.18.0.7'], 'The arrow points astray',
    ['Exit router','Same exit'], 'Two cousins, one exit'],
};
const extra = {
  SQ13: [['Canopy · 64503','Canopy · 64503'], 'East sees West’s member AS 64501'],
  SQ14: [['P by length','P by length'], 'A higher vote'],
  SQ15: [['Return offered','Rely on the tag alone'], 'Ink needs a matching deny rule'],
  SQ16: [['Exit router','New endpoint · 10.18.0.254'], 'The arrow points astray', ['203.0.113.2','203.0.113.2']],
};
const finds = {
  W14: ['Look', 'Look at mirror', 'Trace the silver line from the non-client side.'],
  W15: ['Talk', 'Talk to villages', 'Ask about the round badge beside the square port slips.'],
  W17: ['Look', 'Look at Protocol type punch', 'Inspect the faint 0800 impression inside the tunnel lining.'],
};
const practices = {
  W14: [['P by Weight','Q by LOCAL_PREF','V by eBGP'], 'V takes the floor'],
  W15: [['Move permit to 90','RED then BLUE'], 'BLUE via Bell'],
  W17: [['1476 bytes','ICMP 3/4 · MTU 1476','No reply'], 'The return filter'],
};
const drafts = {
  W14: [['Use Lord Local Preference', 'Read the offers', 'input[name=path][value=Q]']],
  W15: [['Use library', 'Read both requests', 'input[name=tables][value=separate]']],
  W17: [['Use Gregory', null, 'input[name=mtu]', '1476'],
    ['Use piston', 'Investigate X6', 'input[name=remedy][value=MSS]']],
};
const signed = {};
for (const { label, image } of hearings()) {
  if (label === 'postern/Link-State/E3/core' || label === 'returned/DUAL/E4/core') signed[label.split('/')[1]] = image;
}
const root = await mkdtemp(join(tmpdir(), 'nq-highway-quests-'));
const config = {
  configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'highway-quests', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      import { openWalk } from '/docs/evidence/spec007/review/walk-frame.mjs';
      import { dominionStops } from '/docs/evidence/spec007/review/dominion-stops.mjs';
      import { city, game } from '/tests/app/wilderness/road-campaign.ts';
      import { toBazaar } from '/tests/app/wilderness/bazaar-campaign.ts';
      const query = new URL(location.href).searchParams, choice = query.get('accord');
      const sample = choice === 'Link-State' ? city('span') : choice === 'DUAL' ? city('courier') : undefined;
      const host = query.has('signed') ? game((${JSON.stringify(signed)})[choice]) : await toBazaar(choice,sample);
      if (query.has('signed')) host.move(location.hash.slice(1), 'atlas');
      else {
        if (location.hash === '#W17') host.move('W15');
        host.move(location.hash.slice(1));
      }
      openWalk(dominionStops, host.current());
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
  const [mistake, why, steps, result] = paths[key];
  const repeat = key === 'SQ15' && accord === 'DUAL' ? ['Return offered','Deny tag 88'] : steps;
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
    await expect(reader.locator('h2')).toBeFocused();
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
    for (const [open, start, selection, value] of drafts[room]) {
      await verb('Use');
      await press(open);
      if (start && (!resume || open === 'Use piston')) await press(start);
      const field = reader.locator(selection);
      if (value) {
        if (resume) await expect(field).toHaveValue(value);
        else await field.fill(value);
      } else if (resume) await expect(field).toBeChecked();
      else await field.check();
      await page.keyboard.press('Escape');
    }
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
    if (width === 1440 && key !== 'SQ14') await checkToolbar(page, engine, room);
    if (scale === 200 || keyboard) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      await press('Text scene');
      await page.keyboard.press('Escape');
      await expect(scene.getByRole('table', { name: 'Station guide' })).toBeVisible();
    }
    if (width === 1440) await fieldwork(false);
    const found = width === 1440 && (key === 'SQ13' || key === 'SQ16') && await discover();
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
      await walk(room === 'W17' ? 'W15' : 'W13');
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

// Revisit the entire roster through the real Atlas on two completed
// adventures. A quest can only add one ID to the active journal.
async function allQuests(browser, url, accord) {
  const solutions = {
    SQ01: ['Read the server slips','Router · 10.40.0.1','120 min and 60 min'],
    SQ02: ['Pull the proxy string','Gary’s near foot','Ask for 10.20.0.1'],
    SQ03: ['Use mask 255.255.255.128','Pass the sign','Cut the bridge sign'],
    SQ04: ['Shared','RFC 1918','Loopback','RFC 1918','Link-local','RFC 1918'],
    SQ05: ['Left ferry','Change the sender to .32','No, pairs can share'],
    SQ06: ['Open the first doll','Open the second doll','Open the third doll','The neighbour · .6','Use the /25'],
    SQ07: ['Three teeth · 300 ms','Set 390 ms','Session up'],
    SQ08: ['Lower both grates · Passive','R’s pond · 172.16.2.0/24','Leave from R','Check the return'],
    SQ09: ['Keep both type 3 cards','Keep only the default'],
    SQ10: ['Print type 5','Keep it inside','Check the range'],
    SQ11: ['Active · Still waiting','Stuck at R11','Replay with a route reply'],
    SQ12: ['The shared LAN','Cinder at L1','Dune at L2'],
    SQ13: paths.SQ13[2],
    SQ14: paths.SQ14[2],
    SQ15: accord === 'DUAL' ? ['Return offered','Deny tag 88'] : paths.SQ15[2],
    SQ16: extra.SQ16[2],
  };
  const steps = Object.keys(solutions);
  assert.deepEqual(steps, Object.keys(book.quests));
  assert.equal(steps.length, 16);
  if (accord === 'DUAL') steps.reverse();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(6500);
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/') && route.request().method() === 'GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const stage = page.locator('.nq-guest-stage');
  const click = label => page.getByRole('button', { name: label, exact: typeof label === 'string' }).click();
  const snapshot = () => page.evaluate(() => JSON.parse(window.questImage()));
  const segment = image => image.episodes.spec007.activeRun.activeSegment;
  let room = book.quests[steps[0]].roomId.slice(8);
  try {
    await page.goto(url.href + '?accord=' + accord + '&signed#' + room);
    await expect(stage).toHaveAttribute('data-room', room);
    const before = await snapshot(), earned = [];
    assert.deepEqual(segment(before).journal.completedQuestIds, earned);
    await click('Sound and reading');
    await click('Text scene');
    await page.keyboard.press('Escape');
    for (const key of steps) {
      const item = book.quests[key], next = item.roomId.slice(8);
      if (room !== next) {
        await click('Game');
        await click('Walk or use the Atlas');
        await page.getByLabel('Discovered rooms').selectOption(item.roomId);
        await click('Fast travel to ' + next);
        await expect(stage).toHaveAttribute('data-room', next);
        room = next;
      }
      const prior = await snapshot();
      assert.deepEqual(segment(prior).journal.completedQuestIds, earned);
      const verb = item.entry.split(' ')[0];
      await click(new RegExp('^' + verb + '(?:$| [A-Z]$)'));
      const station = stage.getByRole('button', { name: item.entry, exact: true });
      await station.click();
      await click('Side quest · ' + item.title);
      const sheet = page.locator('.nq-quest');
      await expect(sheet).toHaveAttribute('data-quest', item.id);
      for (const action of solutions[key]) await click(action);
      await expect(sheet).toContainText('Side quest complete');
      await page.keyboard.press('Escape');
      await expect(station).toBeFocused();
      earned.push(item.id);
      segment(prior).journal.completedQuestIds.push(item.id);
      assert.deepEqual(await snapshot(), prior);
    }
    const final = await snapshot();
    segment(before).journal.completedQuestIds.push(...earned);
    assert.deepEqual(segment(final), segment(before));
    assert.deepEqual(final.outcomeHistory, before.outcomeHistory);
    assert.deepEqual(final.episodes.spec001, before.episodes.spec001);
    assert.deepEqual(final.episodes.spec002, before.episodes.spec002);
    assert.deepEqual(errors, []);
    console.log(browser.browserType().name(), accord, 'all 16 passed');
  } catch (error) {
    console.error(accord, room, await page.locator('body').innerText().then(s => s.slice(-460)));
    throw error;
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
        for (const accord of ['Link-State','DUAL']) await allQuests(browser, url, accord);
        for (const sample of [[1440,900,100,'DUAL'], [1280,720,100,null], [1280,720,100,'Link-State'], [1280,720,100,'DUAL'],
          [390,844,100,null], [320,640,200,'Link-State'],
          [1280,720,100,'Link-State','E3'], [1280,720,100,'DUAL','E4']]) {
          for (const key of Object.keys(paths)) await play(browser, url, key, ...sample);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
