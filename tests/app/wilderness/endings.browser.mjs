// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Browser checks for the W24 endings and debriefs (T212), in muted Chromium and
// Firefox. The room lines of docs/evidence/spec007/T212/hook.mjs are applied to
// the test build in memory. Usage: node endings.browser.mjs [views-folder] [ending...]
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { connected } from '../../../docs/evidence/spec007/T212/hook.mjs';
import { paths } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';

// The four signed records the harbor test also uses for an ordinary return.
const records = { road: 'postern/Link-State/E1/core', living: 'returned/DUAL/E2/stations',
  worlds: 'archive/Link-State/E3/stations', closure: 'compact/DUAL/E4/core' };
const titles = { road: 'The Long Road Home', living: 'The Living Wilderness', worlds: 'The Master of Two Worlds', closure: 'The Responsible Closure' };
const words = { road: 'A long road needs a lookout', living: 'I’ve never been so happy to redraw a map',
  worlds: 'I’ve drawn us a box marked Friend', closure: 'It’s the bravest page I own' };
const debriefWords = { road: 'Whatever you didn’t test stays blank', living: 'Whatever you didn’t test stays blank',
  worlds: 'Whatever you didn’t test stays blank', closure: 'There’s cocoa' };
const arrivals = {};
for (const { image, label } of paths()) for (const [name, key] of Object.entries(records)) if (label === key) arrivals[name] = image;
assert.deepEqual(Object.keys(arrivals).sort(), Object.keys(records).sort());

const root = await mkdtemp(join(tmpdir(), 'nq-endings-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [connected(), { name: 'endings', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/endings-browser-entry.mjs')) return 'const endingArrivals=' + JSON.stringify(arrivals) + ';\n' + code;
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/endings-browser-entry.mjs';";
  } }] };
const views = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '';
const only = process.argv.slice(3);

/** What to do with the game's media. `normal` serves the installed files from public/. */
async function media(ctx, origin, mode) {
  await ctx.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
    const asset = /\/assets\/(spec007\/(?:audio|images)\/.+\.(?:mp3|webp))$/.exec(url.pathname);
    if (!asset) return route.continue();
    if (mode === 'missing') return route.fulfill({ status: 404, body: 'gone' });
    if (mode === 'slow') await new Promise(done => setTimeout(done, 4000));
    return route.fulfill({ status: 200, contentType: asset[1].endsWith('mp3') ? 'audio/mpeg' : 'image/webp',
      body: await readFile('public/assets/' + asset[1]) });
  });
}

async function play(browser, url, { ending, width, height, scale = 100, mode = 'normal', motion = 'reduce', touch = width < 500, keyboard = width === 1280 && scale === 100 }) {
  const engine = browser.browserType().name();
  const tag = [engine, width, scale, ending, mode, motion].join('-');
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: motion, hasTouch: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => { console.error(e.stack); errors.push(e.message); });
  page.setDefaultTimeout(10000);
  await media(ctx, url.origin, mode);
  const dialog = page.getByRole('dialog').filter({ visible: true }).first();
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const key = value => page.keyboard.press(value);
  const tabTo = async target => {
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate(e => document.activeElement === e)) return;
      await key('Tab');
    }
    throw Error('Tab missed');
  };
  // Keyboard on the wide run, a tap on a phone, a plain click elsewhere.
  const press = async name => {
    const target = typeof name === 'string' || name instanceof RegExp ? button(name) : name;
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    await tabTo(target);
    await key('Enter');
  };
  const leave = () => touch ? press('Back to room') : key('Escape');
  const shot = async label => {
    if (views) await page.screenshot({ animations: 'disabled', path: join(views, tag + '-' + label + '.png') });
  };
  const fit = async box => {
    const over = await box.evaluate(e => Math.max(e.scrollWidth - e.clientWidth, document.documentElement.scrollWidth - innerWidth));
    assert.ok(over <= 1, tag + ' horizontal overflow ' + over);
  };
  const stage = () => dialog.locator('.nq-ending-stage');
  const scan = async () => {
    // The fade-in of a scene is not a final color. The lamps never finish, so wait only for the fade.
    await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.animationName === 'nq-ending-in').map(a => a.finished)));
    const report = await new AxeBuilder({ page }).include('.nq-ending-stage').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), [], tag + ' axe');
  };
  const small = async () => {
    const bad = await dialog.locator('.nq-ending-stage button:visible').evaluateAll(all => all.filter(b => {
      const r = b.getBoundingClientRect();
      return r.width < 43.5 || r.height < 43.5;
    }).map(b => b.textContent + ' ' + Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height)));
    assert.deepEqual(bad, [], tag + ' small targets');
  };
  const beats = () => stage().locator('.nq-ending-beat:visible');
  const router = () => press('Look at Last Router');
  try {
    await page.goto(url.href + '?' + ending + (mode === 'silent' ? '#silent' : ''));
    await expect(page.locator('.nq-guest-stage')).toContainText('The Letter That Finally Arrived');
    if (scale === 200) {
      await press('Sound and reading');
      await page.getByRole('dialog').filter({ visible: true }).getByRole('combobox', { name: 'Text size' }).selectOption('200');
      await press('Text scene');
      await key('Escape');
    }
    await page.evaluate(() => window.report());
    const first = await page.evaluate(() => window.report());
    assert.equal(first.verdict, 'spec007:EW-E' + (['road', 'living', 'worlds', 'closure'].indexOf(ending) + 1));
    assert.equal(first.invitations, 1);

    // The ending. The first scene is the room's own narration and is visible at once.
    await router();
    await expect(dialog.getByRole('heading', { name: titles[ending], exact: true })).toBeVisible();
    await expect(dialog).toContainText('O24 · Signed ' + titles[ending]);
    await expect(stage()).toHaveAttribute('data-ending', ending);
    await expect(stage().locator('figcaption')).toContainText('Dusk over the harbor');
    await expect(beats()).toHaveCount(1);
    await expect(stage().locator('.nq-ending-count')).toHaveText('Scene 1 of 2');
    await expect(stage().locator('.nq-ending-line')).toBeHidden();
    await expect(button('Skip the scenes')).toBeVisible();
    await expect(dialog).toContainText('Continue');
    await fit(dialog);
    await small();
    await shot('1-ending-scene-1');
    if (motion === 'no-preference') {
      await expect(stage()).toHaveAttribute('data-calm', 'false');
      assert.notEqual(await beats().first().evaluate(e => getComputedStyle(e).animationName), 'none');
    } else {
      await expect(stage()).toHaveAttribute('data-calm', 'true');
      assert.equal(await beats().first().evaluate(e => getComputedStyle(e).animationName), 'none');
    }

    // Step, then leave in the middle of the sequence and come back.
    if (keyboard && motion === 'no-preference') {
      // The right arrow is a second way to step. A held key is ignored.
      await tabTo(button('Next scene'));
      await page.keyboard.down('ArrowRight');
      await page.keyboard.up('ArrowRight');
    } else await press('Next scene');
    await expect(beats()).toHaveCount(2);
    await expect(stage()).toContainText(words[ending]);
    await expect(stage().locator('.nq-ending-count')).toHaveText('All 2 scenes shown.');
    await expect(button('Next scene')).toBeHidden();
    await expect(beats().last()).toBeFocused();
    // A missing portrait leaves no broken picture, only the words.
    await expect(stage().locator('img.nq-face')).toHaveCount(mode === 'missing' ? 0 : 1);
    await expect(stage().locator('.nq-ending-line')).toBeVisible();
    await scan();
    await shot('2-ending-scene-2');
    if (!keyboard || touch) {
      await leave();
      await router();
      // Back in the same sequence, where it stopped.
      await expect(beats()).toHaveCount(2);
    }

    // The voice. It plays only through the room's own Voices list.
    const hear = stage().locator('li .nq-ending-sound button');
    await expect(hear).toHaveText('Hear this line');
    if (mode === 'silent') {
      await hear.click();
      await expect(stage().locator('.nq-ending-sound p').first()).toContainText('volume is off');
    } else {
      await press(hear);
      if (mode === 'missing') await expect(stage().locator('.nq-ending-sound p').first()).toContainText('did not load');
      else if (mode === 'slow') {
        await expect(stage().locator('.nq-ending-sound p').first()).toContainText('Loading the sound');
        // A slow voice never holds the scenes or the record.
        await expect(button('Skip the scenes')).toBeHidden();
        await expect(dialog).toContainText('Continue');
        await shot('3-ending-voice-loading');
      } else {
        await expect(stage().locator('.nq-ending-sound p').first()).toContainText('Playing', { timeout: 15000 });
        await expect(hear).toHaveText('Stop this line');
        await shot('3-ending-voice-playing');
        await press(hear);
        await expect(stage().locator('.nq-ending-sound p').first()).toHaveText('');
      }
    }
    // Music is the journey's own score. Its words are on the page either way.
    await expect(stage()).toContainText('Music · ');
    const song = stage().locator('.nq-ending-score button');
    await expect(song).toHaveText('Play the music');
    if (mode === 'normal') {
      await song.click();
      await expect(stage().locator('.nq-ending-score .nq-ending-sound p')).toContainText(/Playing|Loading/, { timeout: 15000 });
      await song.click();
    }
    // A line that is still sounding stops with its window.
    if (mode === 'normal') {
      await hear.click();
      await expect(stage().locator('.nq-ending-sound p').first()).toContainText(/Loading|Playing/);
    }
    await leave();
    await expect(dialog).toHaveCount(0);
    if (mode === 'normal') await expect.poll(() => page.evaluate(() => window.voiceStates())).not.toContain('playing');
    assert.deepEqual(await page.evaluate(() => window.report()), first, tag + ' nothing recorded by leaving');

    // Reopen, skip at once, and confirm that every scene and the whole record are there.
    await page.evaluate(() => 0);
    await router();
    await expect(beats()).toHaveCount(2);
    await leave();
    await page.reload();
    await expect(page.locator('.nq-guest-stage')).toContainText('The Letter That Finally Arrived');
    if (scale === 200) {
      await press('Sound and reading');
      await page.getByRole('dialog').filter({ visible: true }).getByRole('combobox', { name: 'Text size' }).selectOption('200');
      await press('Text scene');
      await key('Escape');
    }
    await router();
    await expect(beats()).toHaveCount(1);
    await press('Skip the scenes');
    await expect(beats()).toHaveCount(2);
    await expect(stage().locator('.nq-ending-count')).toHaveText('All 2 scenes shown.');
    await expect(button('Skip the scenes')).toBeHidden();
    await expect(beats().first()).toBeFocused();
    await shot('4-ending-skipped');

    // The record under the scenes stays whole: the narration, the effect and the letter.
    await expect(dialog).toContainText('Dispatch record');
    await expect(dialog).toContainText(/Hearing closed/);
    await press('Continue');

    // The debrief, with its own scenes and the labeled boundary.
    await expect(dialog.getByRole('heading', { name: 'Safe debrief', exact: true })).toBeVisible();
    await expect(stage()).toHaveAttribute('data-script', 'debrief-' + ending);
    await expect(stage().locator('.nq-ending-count')).toHaveText('Scene 1 of 2');
    await expect(beats()).toHaveCount(1);
    await expect(stage()).toContainText(debriefWords[ending]);
    await expect(dialog.locator('aside[data-slot=great-crossing]')).toContainText('Future boundary');
    await expect(dialog.locator('aside[data-slot=great-crossing]')).toHaveAccessibleName('Future boundary · The Great Crossing');
    await expect(dialog).toContainText('1, 3, 4, 3');
    await expect(dialog).toContainText('Who makes sure everything arrives?');
    await fit(dialog);
    await small();
    await shot('5-debrief-scene-1');
    await press('Next scene');
    await expect(stage()).toContainText('one, three, four, three');
    await expect(stage().locator('img.nq-face')).toHaveCount(mode === 'missing' ? 0 : 2);
    await scan();
    await shot('6-debrief-scene-2');
    await leave();
    await expect(button('Look at Last Router')).toBeFocused();
    assert.deepEqual(await page.evaluate(() => window.report()), first, tag + ' nothing recorded by the debrief');
    // The Quartermaster reaches the same debrief by the other road.
    await press('Look at Quartermaster');
    await expect(stage()).toHaveAttribute('data-script', 'debrief-' + ending);
    // It was read to the end a moment ago, so it opens with every scene shown.
    await expect(beats()).toHaveCount(2);
    await expect(button('Skip the scenes')).toBeHidden();
    await leave();
    assert.deepEqual(await page.evaluate(() => window.report()), first);
  } finally {
    await page.evaluate(() => window.unmountRoom?.()).catch(() => undefined);
    await ctx.close();
    assert.deepEqual(errors, [], tag + ' page errors');
  }
}

try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html', 'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium, firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
        : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
      try {
        const runs = [];
        const widths = { road: [1280, 720, 100], living: [390, 844, 100], worlds: [1440, 900, 100], closure: [320, 640, 200] };
        for (const ending of ['road', 'living', 'worlds', 'closure']) {
          const [width, height, scale] = widths[ending];
          runs.push({ ending, width, height, scale });
          // The other three sizes for every ending, then the media and motion variants.
          for (const [w, h, s] of [[1280, 720, 100], [390, 844, 100], [320, 640, 200]]) if (w !== width || s !== scale) runs.push({ ending, width: w, height: h, scale: s });
          runs.push({ ending, width: 1280, height: 720, mode: 'missing' }, { ending, width: 1280, height: 720, mode: 'slow' },
            { ending, width: 1280, height: 720, mode: 'silent' }, { ending, width: 1280, height: 720, motion: 'no-preference' });
        }
        for (const run of runs) {
          if (only.length && !only.includes(run.ending)) continue;
          console.log(browser.browserType().name(), browser.version(), JSON.stringify(run));
          await play(browser, url, run);
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
