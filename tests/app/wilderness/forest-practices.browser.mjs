// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import book from '../../../content/spec007/practices.json' with { type: 'json' };

const paths = {
  W09: [['Pull C–B','B costs 8'], 'A loose end',
    ['Pull C–B','B costs 10','Keep both branches'], 'Two strands meet at D'],
  W10: [['Admit Bruno','Keep both seated','Promote Bruno'], 'The backup goes first',
    ['Admit Bruno','Keep both seated','Promote R2','Follow the second vacancy'], '162 s · DR Bruno · backup R1'],
  W11: [['Y and Z'], 'A whisker catches', ['Y only','Keep Z in reserve'], 'A spare trail'],
  W12: [['Area 49.0001','An IPv4 header'], 'The Sphinx names a capability',
    ['Area 49.0001','LLC carries IS-IS'], 'Straight from the link'],
};
const drafts = {
  W09: ['Use Dijkstra', 'Compare the neighbours', 'input[name=beforePath][value=ACBD]'],
  W10: ['Use Dora', null, 'input[name=dr42][value=R3]'],
  W11: ['Use Eddie', null, 'input[name=Y][value=feasible-backup]'],
  W12: ['Use Isidora', 'Lift the link carving', 'input[name=afi][value=private]'],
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
    await press(/^Use(?:$| U$)/);
    const [open, start, selected] = drafts[room];
    if (width === 1440) {
      await press(open);
      if (start) await press(start);
      await dialog.locator(selected).check();
      await page.keyboard.press('Escape');
    }
    await shot('room');
    const initial = await snapshot(), before = await scene.innerText();
    assert.equal(initial.accord, accord);
    assert.equal(!!initial.proof, !!accord && room === 'W09');
    assert.equal(initial.installs, accord ? 4 : 2);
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
    for (const step of repeat) { await press(step); await inspect(); }
    await expect(sheet).toContainText(result);
    if (keyboard) {
      const audit = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(audit.violations.map(v => [v.id,v.nodes[0].target]), []);
    }
    await shot('result');
    await leave();
    assert.equal(await scene.innerText(), before);
    assert.deepEqual(await snapshot(), initial);
    if (width === 1440) {
      await press(open);
      await expect(dialog.locator(selected)).toBeChecked();
    }
    assert.deepEqual(errors, []);
    console.log(tag, 'passed');
  } catch (error) {
    await shot('failure');
    console.error(tag, errors, (await page.locator('body').innerText()).slice(-450));
    throw error;
  } finally { await context.close(); }
}

const root = await mkdtemp(join(tmpdir(), 'nq-forest-practices-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'forest-practices', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/forest-practices-entry.mjs';";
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
            if (size[0] === 1440 && room !== 'W09') params[3] = room === 'W11' ? 'DUAL' : 'Link-State';
            await play(browser, url, room, ...params);
          }
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
