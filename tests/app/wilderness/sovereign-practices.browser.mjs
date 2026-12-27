// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import book from '../../../content/spec007/practices.json' with { type: 'json' };
import discoveries from '../../../content/spec007/discoveries.json' with { type: 'json' };

const paths = {
  W13: [['A’s OPEN','Bad Peer AS'], 'No OPEN arrived',
    ['A’s OPEN','Lost connection'], '125 s · Established'],
  W14: [['P by Weight','Q by LOCAL_PREF','U by MED'], 'Skip MED',
    ['P by Weight','Q by LOCAL_PREF','V by eBGP'], 'V takes the floor'],
  W15: [['Renumber only'], 'No replies',
    ['Move permit to 90','RED then BLUE'], 'BLUE via Bell'],
  W16: [['Point west','Point north','Forward the late copy'], 'West is stale',
    ['Point west','Point north','Drop the late copy'], '14 ms · west · drop'],
};
const drafts = {
  W13: [['Use Baron von BGP', 'Inspect the failed opening', 'input[name=fault][value="B-expects-wrong-AS"]']],
  W14: [['Use Lord Local Preference', 'Read the offers', 'input[name=path][value=Q]']],
  W15: [['Use library', 'Read both requests', 'input[name=tables][value=separate]']],
  W16: [['Use Pimothy', null, 'input[name=song][value="01:00:5e:01:01:01"]'],
    ['Use X5 harmonium', 'Read the silent clock', 'input[name=route][value=loan]']],
};

async function play(browser, url, room, width, height, scale, accord) {
  const keyboard = width === 1280, touch = width < 500;
  const tag = [browser.browserType().name(),room,width,scale,accord ?? 'unsigned'].join('-');
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block',
    hasTouch: touch, reducedMotion: 'reduce' });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(9000);
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', route => {
    if (route.request().method() === 'GET' && new URL(route.request().url()).origin === url.origin) return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const shot = async suffix => {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], tag + '-' + suffix + '.png'), animations: 'disabled' });
  };
  const item = book.rooms[room], [mistake, why, repeat, result] = paths[room];
  const find = discoveries.discoveries.find(d => d.roomId === item.roomId && d.station);
  const discover = width === 1440 || keyboard && !!accord;
  const scene = page.locator('.nq-guest-stage'), dialog = page.locator('.nq-guest-reader[open]');
  const sheet = dialog.locator('.nq-practice');
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: typeof name === 'string' });
  const station = button(item.entry, scene);
  const press = async name => {
    const target = typeof name === 'string' || name instanceof RegExp ? button(name) : name;
    if (touch) return target.tap();
    if (!keyboard) return target.click();
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate(b => document.activeElement === b)) return page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
    }
    throw Error('Tab missed ' + name);
  };
  const inspect = async () => {
    await expect(sheet).toHaveAttribute('data-practice', item.id);
    await expect(dialog.locator('.nq-find')).toHaveCount(0);
    await expect(dialog.locator('h2')).toBeFocused();
    await expect(sheet).toHaveAttribute('data-prop', item.propId);
    await expect(sheet).toContainText(item.prop);
    await expect(button('Back to room')).toBeVisible();
    await expect(button('Retry practice')).toBeVisible();
    assert.deepEqual(await dialog.evaluate(el => [...el.querySelectorAll('.nq-practice :is(button,li,p,h3)'), el]
      .filter(b => b.scrollWidth > b.clientWidth + 1 || b.tagName === 'BUTTON' && b.offsetHeight < 44)
      .map(b => b.textContent)), [], tag);
  };
  const launch = async viaScene => {
    if (viaScene) {
      await press(/^Scene/);
      await press(button(item.entry, page.locator('.nq-shell-objects')));
    } else await press(station);
    const open = button('Practice · ' + item.title);
    assert.ok(await open.evaluate(b => b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1));
    await press(open);
    await inspect();
    await expect(sheet).toContainText(item.prompt);
  };
  const leave = async () => {
    if (touch) await press('Back to room');
    else await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(station).toBeFocused();
  };
  const snapshot = () => page.evaluate(() => window.report());
  try {
    await page.goto(url.href + (accord ? '?accord=' + accord : '') + '#' + room);
    await expect(scene).toHaveAttribute('data-room', room);
    if (scale === 200 || keyboard) {
      await press('Sound and reading');
      if (scale === 200) await page.getByLabel('Text size').selectOption('200');
      await press('Text scene');
      await page.keyboard.press('Escape');
      await expect(scene.getByRole('table', { name: 'Station guide' })).toBeVisible();
    }
    if (discover) {
      const { verb, action } = find.trigger;
      await press(verb);
      await press(({ Use:'Use ', Look:'Look at ', Talk:'Talk to ' })[verb] + find.station);
      await press(action);
      await expect(dialog).toContainText(find.fact);
      await page.keyboard.press('Escape');
    }
    await press(/^Use(?:$| U$)/);
    if (width === 1440) for (const [open, start, selected] of drafts[room]) {
      await press(open);
      if (start) await press(start);
      await dialog.locator(selected).check();
      await page.keyboard.press('Escape');
    }
    await shot('room');
    const initial = await snapshot(), before = await scene.innerText();
    assert.equal(initial.accord, accord);
    assert.equal(initial.proof, null);
    assert.equal(initial.ticket, null);
    assert.equal(initial.installs, (accord ? 4 : 2) + Number(discover));
    assert.deepEqual(initial.finds, discover ? [find.id] : []);
    await launch(keyboard);
    await shot('prompt');
    if (width === 1440) await press(repeat[0]);
    await leave();
    assert.deepEqual(await snapshot(), initial);
    await launch(false);
    for (const step of mistake) { await press(step); await inspect(); }
    await expect(sheet).toContainText(why);
    assert.deepEqual(await snapshot(), initial);
    await shot('feedback');
    await press('Retry practice');
    await expect(sheet).toContainText(item.prompt);
    const steps = room === 'W15' && accord === 'DUAL' ? ['Move deny to 120', repeat[1]] : repeat;
    for (const step of steps) { await press(step); await inspect(); }
    await expect(sheet).toContainText(result);
    if (keyboard) {
      const audit = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(audit.violations.map(v => [v.id,v.nodes[0].target]), []);
    }
    await shot('result');
    await leave();
    assert.equal(await scene.innerText(), before);
    assert.deepEqual(await snapshot(), initial);
    if (width === 1440) for (const [open, , selected] of drafts[room]) {
      await press(open);
      await expect(dialog.locator(selected)).toBeChecked();
      await page.keyboard.press('Escape');
    }
    await press('Compendium');
    if (discover) {
      await press(dialog.locator('[data-compendium] > summary'));
      await expect(dialog.locator('[data-discovery]')).toContainText(find.fact);
    } else await expect(dialog).toContainText('No finds yet');
    await page.keyboard.press('Escape');
    assert.deepEqual(await snapshot(), initial);
    assert.deepEqual(errors, []);
    console.log(tag, 'passed');
  } catch (error) {
    await shot('failure');
    console.error(tag, errors, (await page.locator('body').innerText()).slice(-450));
    throw error;
  } finally { await context.close(); }
}

const root = await mkdtemp(join(tmpdir(), 'nq-sovereign-practices-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'sovereign-practices', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/sovereign-practices-entry.mjs';";
  } }] };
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
        for (const size of [[1280,720,100,null], [1280,720,100,'Link-State'], [1280,720,100,'DUAL'],
          [1440,900,100,null], [390,844,100,'DUAL'], [320,640,200,'Link-State']]) {
          for (const room of Object.keys(paths)) {
            const params = [...size];
            if (size[0] === 1440 && room !== 'W13') params[3] = room === 'W15' ? 'DUAL' : 'Link-State';
            await play(browser, url, room, ...params);
          }
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
