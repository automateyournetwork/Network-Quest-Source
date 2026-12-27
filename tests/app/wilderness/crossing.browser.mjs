// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Browser checks for the Great Crossing cliffhanger (T213), in muted Chromium and
// Firefox. The lines of docs/evidence/spec007/T212/hook.mjs (W24) and
// docs/evidence/spec007/T213/hook.mjs (endings.ts) are applied to the test build
// in memory. Usage: node crossing.browser.mjs <output-folder|-> [ending...]
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { connected as room } from '../../../docs/evidence/spec007/T212/hook.mjs';
import { connected as crossing } from '../../../docs/evidence/spec007/T213/hook.mjs';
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

const root = await mkdtemp(join(tmpdir(), 'nq-crossing-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [room(), crossing(), { name: 'endings', enforce: 'pre', transform(code, id) {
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
  const router = () => press('Look at Last Router');
  const cross = () => dialog.locator('.nq-crossing');
  const scan = async () => {
    await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.animationName === 'nq-crossing-in' || a.animationName === 'nq-ending-in').map(a => a.finished)));
    const report = await new AxeBuilder({ page }).include('.nq-crossing').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), [], tag + ' axe');
  };
  const small = async () => {
    const bad = await cross().locator('button:visible').evaluateAll(all => all.filter(b => {
      const r = b.getBoundingClientRect();
      return r.width < 43.5 || r.height < 43.5;
    }).map(b => b.textContent + ' ' + Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height)));
    assert.deepEqual(bad, [], tag + ' small targets');
  };
  const beats = () => cross().locator('.nq-crossing-beat:visible');
  const shot2 = async label => { await cross().locator('.nq-crossing-count').scrollIntoViewIfNeeded(); await shot(label); };
  const setup = async () => {
    await expect(page.locator('.nq-guest-stage')).toContainText('The Letter That Finally Arrived');
    if (scale === 200) {
      await press('Sound and reading');
      await page.getByRole('dialog').filter({ visible: true }).getByRole('combobox', { name: 'Text size' }).selectOption('200');
      await press('Text scene');
      await key('Escape');
    }
  };
  const hearLine = () => cross().locator('.nq-crossing-sound button');
  const heard = () => cross().locator('.nq-crossing-sound p');
try {
    await page.goto(url.href + '?' + ending + (mode === 'silent' ? '#silent' : ''));
    await setup();
    const first = await page.evaluate(() => window.report());
    assert.equal(first.verdict, 'spec007:EW-E' + (['road', 'living', 'worlds', 'closure'].indexOf(ending) + 1));
    assert.equal(first.invitations, 1);

    // The ending, then Continue to the debrief where the crossing stands.
    await router();
    await expect(dialog.getByRole('heading', { name: titles[ending], exact: true })).toBeVisible();
    await expect(cross()).toHaveCount(0);
    await press('Continue');
    await expect(dialog.getByRole('heading', { name: 'Safe debrief', exact: true })).toBeVisible();

    // Scene 1: the labeled boundary. No picture is needed to read it.
    const box = dialog.locator('aside[data-slot=great-crossing]');
    await expect(box).toHaveAccessibleName('Future boundary · The Great Crossing');
    await expect(box.locator('.nq-crossing')).toHaveCount(1);
    await expect(cross().getByRole('heading', { name: 'The Great Crossing · Future boundary' })).toBeVisible();
    await expect(cross()).toContainText('Future boundary · Layer 4 · not in this build');
    await expect(cross()).toContainText('nothing to play, unlock or buy');
    await expect(cross()).toHaveAttribute('data-playable', 'false');
    await expect(cross()).toHaveAttribute('data-ending', ending);
    await expect(cross().locator('.nq-crossing-count')).toHaveText('Crossing scene 1 of 3');
    await expect(beats()).toHaveCount(1);
    await expect(cross()).toContainText('No sailing orders yet');
    await expect(cross().locator('.nq-crossing-art')).toBeHidden();
    await expect(button('Skip the crossing')).toBeVisible();
    // The debrief above and the verdict record are whole and unaffected.
    await expect(dialog).toContainText('1, 3, 4, 3');
    await expect(dialog).toContainText('Who makes sure everything arrives?');
    await expect(dialog.locator('.nq-ending-stage .nq-ending-count')).toHaveText('Scene 1 of 2');
    await fit(dialog);
    await small();
    await shot2('1-crossing-scene-1');
    if (motion === 'no-preference') {
      await expect(cross()).toHaveAttribute('data-calm', 'false');
      assert.notEqual(await beats().first().evaluate(e => getComputedStyle(e).animationName), 'none');
    } else {
      await expect(cross()).toHaveAttribute('data-calm', 'true');
      assert.equal(await beats().first().evaluate(e => getComputedStyle(e).animationName), 'none');
    }

    // Scene 2: the bundle net. ArrowRight is a second way to step; a held key is ignored.
    if (keyboard && motion === 'no-preference') {
      await tabTo(button('Next crossing scene'));
      await page.keyboard.down('ArrowRight');
      await page.keyboard.up('ArrowRight');
    } else await press('Next crossing scene');
    await expect(cross().locator('.nq-crossing-count')).toHaveText('Crossing scene 2 of 3');
    await expect(beats()).toHaveCount(2);
    await expect(cross().locator('.nq-crossing-log li')).toHaveText(['Bundle 1', 'Bundle 3', 'Bundle 4', 'Bundle 3']);
    await expect(cross()).toContainText('Missing: bundle 2. Seen twice: bundle 3.');
    await expect(cross().locator('.nq-crossing-art')).toBeVisible();
    await expect(cross()).toContainText('one, three, four, three');
    await expect(cross().locator('img.nq-face')).toHaveCount(mode === 'missing' ? 0 : 1);
    await expect(hearLine()).toHaveText('Hear this line');
    await scan();
    await small();
    await fit(dialog);
    await shot2('2-crossing-scene-2');

    // The voice plays only through the room's own Voices list.
    if (mode === 'silent') {
      await hearLine().click();
      await expect(heard()).toContainText('volume is off');
    } else {
      await press(hearLine());
      if (mode === 'missing') await expect(heard()).toContainText('did not load');
      else if (mode === 'slow') {
        await expect(heard()).toContainText('Loading the sound');
        // A slow voice never holds the scenes, the skip or the debrief.
        await expect(button('Next crossing scene')).toBeVisible();
        await expect(dialog).toContainText('Safe debrief');
        await shot2('3-crossing-voice-loading');
      } else {
        await expect(heard()).toContainText('Playing', { timeout: 15000 });
        await expect(hearLine()).toHaveText('Stop this line');
        await shot2('3-crossing-voice-playing');
        await press(hearLine());
        await expect(heard()).toHaveText('');
        await hearLine().click();
        await expect(heard()).toContainText(/Loading|Playing/);
      }
    }

    // Leave in the middle (a line may still be sounding), then come back by the Quartermaster.
    await leave();
    await expect(dialog).toHaveCount(0);
    if (mode === 'normal') await expect.poll(() => page.evaluate(() => window.voiceStates())).not.toContain('playing');
    assert.deepEqual(await page.evaluate(() => window.report()), first, tag + ' nothing recorded by leaving');
    await press('Look at Quartermaster');
    await expect(beats()).toHaveCount(2);
    await expect(cross().locator('.nq-crossing-count')).toHaveText('Crossing scene 2 of 3');

    // Scene 3: the blank line. Only the closing ending differs.
    await press('Next crossing scene');
    await expect(cross().locator('.nq-crossing-count')).toHaveText('All 3 scenes of the crossing shown.');
    await expect(beats()).toHaveCount(3);
    await expect(beats().last()).toBeFocused();
    await expect(button('Next crossing scene')).toBeHidden();
    await expect(button('Skip the crossing')).toBeHidden();
    await expect(cross()).toContainText('Who makes sure everything arrives?');
    if (ending === 'closure') await expect(cross()).toContainText('after a Responsible Closure');
    else await expect(cross()).toContainText('Your dispatch stands as signed');
    await scan();
    await small();
    await fit(dialog);
    await shot2('4-crossing-scene-3');
    await leave();
    await expect(button('Look at Quartermaster')).toBeFocused();
    assert.deepEqual(await page.evaluate(() => window.report()), first, tag + ' nothing recorded by the crossing');

    // A new visit: skip at once. Every scene shows, and the debrief and record are whole.
    await page.reload();
    await setup();
    await press('Look at Quartermaster');
    await expect(beats()).toHaveCount(1);
    await press('Skip the crossing');
    await expect(beats()).toHaveCount(3);
    await expect(cross().locator('.nq-crossing-count')).toHaveText('All 3 scenes of the crossing shown.');
    await expect(button('Skip the crossing')).toBeHidden();
    await expect(beats().first()).toBeFocused();
    await expect(cross().locator('.nq-crossing-art')).toBeVisible();
    await expect(dialog.locator('.nq-ending-stage .nq-ending-count')).toHaveText('Scene 1 of 2');
    await scan();
    await fit(dialog);
    await shot2('5-crossing-skipped');
    await leave();
    assert.deepEqual(await page.evaluate(() => window.report()), first, tag + ' nothing recorded by the skip');
    // The ship itself still shows the plain boundary text from the room.
    await press('Look at Ship · Future boundary');
    await expect(dialog).toContainText('future boundary');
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
