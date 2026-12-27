// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Exercise recovery and isolation between actual guest visits in a temporary test build.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';

// Only the first visitor's W01 preflight fails. No runtime switch.
const fault = { name: 'missing-postern', enforce: 'pre', transform(code, path) {
  if (!path.endsWith('/src/content/wilderness-scenario.ts')) return;
  const signature = 'export function readWildernessScenario(input: unknown, catalog?: Catalog) {';
  assert.ok(code.includes(signature));
  return code.replace(signature, `let arrivals = 0;
    ${signature}
    if (input.roomId === 'spec007:W01' && ++arrivals === 2) input = { ...input, modelVersion: 999 };`);
} };

async function play(browser, url) {
  const engine = browser.browserType().name();
  const viewport = engine === 'chromium' ? { width: 1280, height: 720 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/') && route.request().method() === 'GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const press = name => button(name).press('Enter');
  const reader = page.locator('.nq-guest-reader[open]');
  const stage = page.locator('.nq-guest-stage');
  const caption = page.locator('.nq-shell-status');
  const escape = () => page.keyboard.press('Escape');
  const menu = async label => { await press('Game'); await press(label); };
  const door = () => menu('Postern door');
  const pick = async name => {
    await reader.getByRole('combobox', { name: 'City record' }).selectOption(name);
    await press('Try the Postern');
  };
  const write = async (expected, value) => {
    await press('Notebook');
    await press('My notes');
    const edit = reader.getByLabel('My field notes');
    await expect(edit).toHaveValue(expected);
    if (value) await edit.fill(value);
    await escape();
  };
  const shot = async name => {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], engine + '-' + name + '.png') });
  };
  const inspect = async () => {
    const report = await new AxeBuilder({ page }).include('.nq-guest-reader').analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
    assert.deepEqual(await reader.evaluate(el => [el, ...el.querySelectorAll('p,button,h2,select')]
      .filter(n => n.scrollWidth > n.clientWidth + 2 || (n.matches('button,select') && n.getBoundingClientRect().height < 44))
      .map(n => n.tagName)), []);
  };
  try {
    await page.goto(url.href);
    await expect(stage).toContainText('The Blank Atlas');
    await press('Look at NQ letter');
    await write('', 'Blank Atlas note');
    await menu('Ask for a hint');
    await press(/Show method/);
    await escape();
    await door();
    await inspect();
    await shot('selector');
    for (const [id, reason] of [['maximum', 'O08'], ['unfiled', 'File the receipt'], ['isolation', 'Dead Letter']]) {
      await pick(id);
      await expect(reader).toContainText(reason);
      await expect(button('Cross to W01')).toHaveCount(0);
      await press('Choose another record');
    }
    await pick('span');
    await shot('desk');
    await press('Cross to W01');
    await expect(reader).toContainText('Fieldwork unavailable');
    await expect(stage).toContainText('The Blank Atlas');
    await expect(stage).toContainText('Use the NQ letter');
    await shot('failed-mount');
    await press('Check the scene again');
    await expect(stage).toContainText('The Spare Road');
    await shot('span');
    await write('', 'Bailiff note');
    await menu('Ask for a hint');
    await expect(page.getByRole('dialog')).toContainText('Help history · 0');
    await escape();
    await press('Look at NQ letter');
    await expect(caption).toContainText('filed C12');
    await door();
    await press('Check return after IC-E3');
    await expect(reader).toContainText('both directions');
    await expect(button('Return to C12')).toHaveCount(0);
    await shot('shutdown');
    await press('Resume visitor fieldwork');
    await door();
    await press('Return to C12');
    await expect(reader).toContainText('spec002:C12.entry');
    await press('Resume guest fieldwork');
    await expect(button('Game')).toBeFocused();
    await expect(stage).toContainText('The Blank Atlas');
    await write('Blank Atlas note');
    await menu('Ask for a hint');
    await expect(page.getByRole('dialog')).toContainText('Help history · 1');
    await escape();
    await door();
    await pick('courier');
    await press('Cross to W01');
    await expect(stage).toContainText('The Last Courier');
    await expect(caption).toContainText('spare span');
    await shot('courier');
    await write('');
    await menu(/^W05 ·/);
    await press('Use');
    await press('Use Longshot’s desk');
    for (const choices of [
      [/^Static via 203\.0\.113\.6 /, 'Lowest AD for the same prefix'],
      ['Both .10 and .26', 'Equal costs in one OSPF class', 'Keep the same path'],
      ['203.0.113.4/30', /^a6 /],
      ['OSPF /25 via 203.0.113.10', 'The /25 is the longest installed match', /^a10 /],
    ]) {
      for (const name of choices) await reader.getByRole('radio', { name, exact: typeof name === 'string' }).check();
      await reader.locator('button[type=submit]').click();
    }
    await press('Release the Last Courier');
    await expect(reader).toContainText('The city’s missing span still needs work');
    await expect(reader).not.toContainText('O05 complete');
    await shot('released');
    await escape();
    await door();
    await expect(button('Return to C12')).toHaveCount(0);
    await press('Visit W01');
    await door();
    await press('Return to C12');
    await press('Resume guest fieldwork');
    await write('Blank Atlas note');
    await page.setViewportSize({ width: 320, height: 640 });
    await press('Sound and reading');
    await page.getByRole('dialog').getByRole('combobox', { name: 'Text size' }).selectOption('200');
    await escape();
    await door();
    await inspect();
    await reader.getByRole('combobox', { name: 'City record' }).focus();
    await shot('small');
    await pick('span');
    await inspect();
    await button('Cross to W01').tap();
    await expect(stage).toContainText('Use the NQ letter');
    await write('Bailiff note');
    await door();
    await button('Return to C12').tap();
    await inspect();
    await shot('returned');
    await escape();
    await write('Blank Atlas note');
    await page.reload();
    await expect(stage).toContainText('The Blank Atlas');
    await write('');
    assert.deepEqual(errors, []);
    console.log(engine, 'Postern rejection, mount recovery, two service routes, Courier release, guest isolation and safe return passed');
  } finally { await context.close(); }
}

const root = await mkdtemp(join(tmpdir(), 'nq-postern-'));
try {
  const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
    cacheDir: join(root, 'cache'), build: { outDir: join(root, 'guest') }, plugins: [fault],
    preview: { host: '127.0.0.1', port: 0, strictPort: true } };
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html?origin=IC-E2&trip=courier',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium, firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
        : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
      try { await play(browser, url); }
      finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
