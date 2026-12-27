// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Isolated content faults in a disposable guest build. No production fault switches.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { chromium, firefox, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

const rooms = {
  W01: ['The Outer Postern', 'NQ letter', 3, 'delete input.snapshots[0].interfaces[1].peer'],
  W02: ['The Valley of Four Numbers', 'folding fence', 5, 'input.allocation.links[0].need = 300'],
  W05: ['The Hall of Living Maps', 'Longshot’s desk', 4, 'delete input.snapshots[0].forwarding.maxNextHopLookups'],
};

// First entry, recheck and re-entry are blocked. The fourth read can start a trial.
// The next two attempts to refresh that trial also receive invalid authored data.
function fault(room) {
  return { name: 'invalid-guest-source', enforce: 'pre', transform(code, path) {
    if (!path.endsWith('/src/content/wilderness-scenario.ts')) return;
    const signature = 'export function readWildernessScenario(input: unknown, catalog?: Catalog) {';
    assert.ok(code.includes(signature));
    return code.replace(signature, `let reads = 0;
      ${signature}
      if (input.roomId === 'spec007:${room}') {
        reads++;
        if (reads === 1 || reads === 6) input = { ...input, modelVersion: 999 };
        if (reads === 2 || reads === 3 || reads === 5) {
          input = structuredClone(input);
          ${rooms[room][3]};
        }
      }`);
  } };
}

async function play(browser, url, room) {
  const [title, target, count] = rooms[room];
  const neighbor = room === 'W01' ? 'W02' : 'W01';
  const engine = browser.browserType().name();
  const viewport = engine === 'chromium' ? { width: 1280, height: 720 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: true, serviceWorkers: 'block' });
  const errors = [];
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/')) return route.continue();
    errors.push('External request');
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(4000);
  const stage = page.locator('.nq-guest-stage');
  const reader = page.locator('.nq-guest-reader[open]');
  const error = page.getByRole('dialog', { name: 'Fieldwork unavailable' });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const press = name => button(name).click();
  const key = value => page.keyboard.press(value);
  const esc = () => key('Escape');
  const again = 'Check the scene again';
  const exit = rooms[neighbor][0];
  const note = 'A hunch for ' + room;
  const journal = page.getByLabel('My field notes');
  const hints = page.getByRole('dialog', { name: 'Field hints' });
  async function shot(label) {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], [engine, room, label].join('-') + '.png') });
  }
  async function fit(root) {
    const problems = await root.evaluate(el => [el, ...el.querySelectorAll('p, h2, button')].filter(node =>
      node.scrollWidth > node.clientWidth + 2 || (node.matches('button') && node.getBoundingClientRect().height < 44))
      .map(node => [node.tagName, node.textContent.slice(0, 20), node.clientWidth, node.scrollWidth]));
    assert.deepEqual(problems, []);
  }
  async function scan(selector) {
    const report = await new AxeBuilder({ page }).include(selector).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  async function blocked() {
    await expect(error).toContainText('authoring error');
    await expect(error).toContainText(title);
    await expect(error.getByRole('heading')).toBeFocused();
    await expect(button(again)).toHaveCount(1);
    await fit(error);
  }
  async function go(id) {
    await press('Game');
    await press(id + ' · ' + rooms[id][0]);
  }
  async function playable() {
    await expect(stage.locator('.nq-guest-target')).toHaveCount(count);
    await expect(stage.locator('.nq-content-error')).toHaveCount(0);
    await expect(stage).toContainText('Attempt 1');
    await expect(button('Look at ' + target)).toHaveCount(1);
  }
  async function notebook() {
    await press('Notebook');
    await expect(reader).toBeVisible();
  }
  async function help(attempt) {
    await press('Game');
    await press('Ask for a hint');
    await expect(hints).toContainText(room + ' · Attempt ' + attempt);
    await expect(hints).toContainText('Help history · ' + (attempt === 1 ? 0 : 3));
    for (const level of [/Show method/, /Show worked step/, /Show answer/, 'Reveal answer']) await press(level);
    await expect(hints).toContainText('Help history · ' + (attempt * 3));
    await esc();
  }
  async function createMiss() {
    if (room === 'W01') await press('Look at NQ letter');
    await press('Use');
    await press('Use ' + target);
    if (room === 'W02') {
      await reader.getByLabel('Network or dotted mask').fill('10.20.0.65/26');
      await press('Raise fences');
    } else {
      for (let sheet = 0; sheet < (room === 'W05' ? 4 : 1); sheet++) {
        for (const field of await reader.locator('fieldset').all()) await field.getByRole('radio').first().check();
        await reader.locator('button[type=submit]').click();
      }
    }
  }
  try {
    await page.goto(url.href);
    await blocked();
    await shot('error');
    if (room === 'W01') await scan('.nq-guest-reader');
    await key('Tab');
    await expect(button('Back to room')).toBeFocused();
    await key('Tab');
    await expect(button(again)).toBeFocused();
    await key('Enter');
    await blocked();
    await esc();
    await expect(button(again)).toBeFocused();
    await fit(stage);
    await shot('escape');
    if (room === 'W01') await scan('.nq-guest-stage');
    await expect(stage.locator('.nq-guest-target')).toHaveCount(0);
    for (const menu of ['Scene', 'Evidence']) {
      await press(menu);
      await expect(page.locator('.nq-window-active')).not.toContainText('Attempt 1');
      await esc();
    }
    await press('Game');
    await press('Ask for a hint');
    await expect(hints).toContainText('Help history · 0');
    await expect(hints).toContainText('This page is missing');
    await esc();
    await notebook();
    await expect(reader).toContainText('Fieldwork unavailable');
    await press('Great Atlas');
    await expect(reader.locator('[data-known],.nq-field-region')).toHaveCount(0);
    await press('My notes');
    await journal.fill(note);
    await esc();
    await page.setViewportSize({ width: 320, height: 640 });
    await press('Sound and reading');
    await page.getByLabel('Text size').selectOption('200');
    await esc();
    await fit(stage);
    await shot('small');
    await button(exit).tap();
    await expect(button('Look at ' + rooms[neighbor][1])).toBeVisible();
    await notebook();
    await press('Great Atlas');
    await expect(reader.locator('[data-known]')).toHaveCount(1);
    await expect(reader.locator('[data-site="' + room + '"]')).toHaveCount(0);
    await esc();
    await go(room);
    await blocked();
    await shot('small-dialog');
    await esc();
    for (const [index, control] of (await stage.locator('button').all()).entries()) {
      if (index) await key('Tab');
      await expect(control).toBeFocused();
      await shot('small-focus-' + index);
      const box = await stage.boundingBox(), targetBox = await control.boundingBox();
      assert.ok(targetBox.y >= box.y && targetBox.y + targetBox.height <= box.y + box.height,
        JSON.stringify({ room, engine, box, targetBox }));
    }
    await notebook();
    await press(neighbor);
    await expect(reader).toContainText(exit);
    await press('My notes');
    await expect(journal).toHaveValue(note);
    await esc();
    await button(again).tap();
    await playable();
    await press('Sound and reading');
    await page.getByLabel('Text size').selectOption('100');
    await esc();
    await page.setViewportSize(viewport);
    await help(1);
    await createMiss();
    const restart = room === 'W05' ? 'Retest at cost 21' : 'Try again';
    await expect(button(restart)).toBeVisible();
    await esc();
    await notebook();
    const before = await reader.locator('.nq-field-paper').innerText();
    assert.match(before, /Attempt 1 · Prediction missed/);
    assert.doesNotMatch(before, /Stale|Fresh attempt|verified/);
    await esc();
    await press('Use ' + target);
    await press(restart);
    await blocked();
    await shot('later');
    await esc();
    await expect(button('Use ' + target)).toBeFocused();
    await go(neighbor);
    await go(room);
    await playable();
    await notebook();
    assert.equal(await reader.locator('.nq-field-paper').innerText(), before);
    await press('My notes');
    await expect(journal).toHaveValue(note);
    await esc();
    await press('Use');
    await press('Use ' + target);
    await press(restart);
    await blocked();
    await press(again);
    await expect(stage).toContainText('Attempt 2');
    if (room === 'W02') await expect(reader.getByLabel('Network or dotted mask')).toHaveValue('10.20.0.65/26');
    if (room === 'W05') await expect(reader).toContainText('Cost 21 practice');
    if (room !== 'W01') await esc();
    await help(2);
    await notebook();
    await expect(reader.locator('[data-kind=retry]')).toHaveCount(1);
    await expect(reader.locator('[data-kind=failed]')).toHaveCount(1);
    await expect(reader.locator('[data-kind=proof]')).toHaveCount(0);
    await expect(reader).toContainText('Attempt 2 · Fresh attempt');
    await expect(reader).toContainText('Stale · Prediction missed');
    assert.deepEqual(errors, []);
    console.log(engine, room, 'entry, Escape, return, recheck, prior work, hints and fresh trial passed');
  } finally {
    await context.close();
  }
}

const root = await mkdtemp(join(tmpdir(), 'nq-guest-error-'));
try {
  for (const room of Object.keys(rooms)) {
    const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
      cacheDir: join(root, 'cache'), build: { outDir: join(root, room) }, plugins: [fault(room)],
      preview: { host: '127.0.0.1', port: 0, strictPort: true } };
    await build(config);
    const server = await preview(config);
    try {
      const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html?room=' + room,
        'http://127.0.0.1:' + server.httpServer.address().port);
      for (const engine of [chromium, firefox]) {
        const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
          : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
        try { await play(browser, url, room); }
        finally { await browser.close(); }
      }
    } finally { await server.close(); }
  }
} finally { await rm(root, { recursive: true, force: true }); }
