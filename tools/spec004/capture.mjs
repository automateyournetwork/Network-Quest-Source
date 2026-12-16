// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// node tools/spec004/capture.mjs .local/polish/base .local/polish/before
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { closeFrame, pressButton } from '../../tests/e2e/support/adventure-controls.ts';

const [build, output] = process.argv.slice(2);
assert(build && output, 'Usage: node tools/spec004/capture.mjs <commercial-build> <output-directory>');
const base = '/arcade/play/network-quest/';
const index = await readFile(join(build, 'index.html'), 'utf8');
assert(index.includes(base), 'Wrong game base');
await mkdir(output, { recursive: true });
const server = await preview({ configFile: false, envFile: false, base, appType: 'mpa', logLevel: 'error',
  build: { outDir: resolve(build) }, preview: { host: '127.0.0.1', port: 0, strictPort: true } });
let browser;
try {
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + base;
  browser = await chromium.launch({ args: ['--mute-audio', '--disable-background-networking', '--enable-unsafe-swiftshader'] });
  const report = { indexSha256: hash('sha256', index), chromium: browser.version(), platform: process.platform, arch: process.arch, base,
    muted: true, reducedMotion: true, deviceScaleFactor: 1, views: [] };
  for (const [width, height] of [[1440, 900], [1280, 720], [768, 1024], [390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const errors = [], glbs = new Set();
    await context.route('**/*', route => {
      if (route.request().url().startsWith(url) && route.request().method() === 'GET') return route.continue();
      errors.push('Blocked request outside local game');
      return route.abort();
    });
    await context.routeWebSocket('**/*', socket => socket.close());
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      const file = basename(new URL(response.url()).pathname);
      if (response.status() >= 400) errors.push(file + ' ' + response.status());
      if (response.ok() && file.endsWith('.glb')) glbs.add(file);
    });
    const press = async (...names) => { for (const name of names) await pressButton(page, name); };
    const shot = async (name, details = {}) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter(image => image.getClientRects().length).map(image => image.decode()));
      });
      const file = name + '-' + width + 'x' + height + '.png';
      const png = await page.screenshot({ path: join(output, file), animations: 'disabled', caret: 'hide' });
      assert.deepEqual(errors, [], file + ' had errors: ' + errors.join(', '));
      const bounds = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }));
      report.views.push({ file, sha256: hash('sha256', png), bounds, ...details });
    };
    const room = async (id, name) => {
      await closeFrame(page);
      const scene = page.locator('.nq-room[data-rendered="true"][data-detail="default"][data-room-id="spec001:' + id + '"]');
      const canvas = scene.locator('canvas.nq-room-focal');
      await canvas.waitFor();
      const { assetIds, modelCount, modelDecodedBytes, triangles, drawCalls, presentation, detailModels, detailMounts } = await scene.evaluate(node => ({ ...node.dataset }));
      const { models } = JSON.parse(await readFile('content/spec001/presentation/' + id + '.json', 'utf8'));
      const { mediaBindings } = JSON.parse(await readFile('content/spec001/rooms/' + id + '.json', 'utf8'));
      assert(+modelCount >= models.length && +modelDecodedBytes > 0 && +triangles > 0, id + ' needs its loaded models');
      const files = models.map(({ assetId }) => {
        const file = basename(mediaBindings.find(item => item.assetId === assetId).exportPath);
        assert(glbs.has(file) && assetIds.split(' ').includes(assetId), id + ' missing ' + file);
        return file;
      });
      const additions = {};
      const manifests = JSON.parse(await readFile('assets-src/spec004/detail.json', 'utf8')).exports;
      const expected = manifests.filter(row => id === 'R01' || row.path.endsWith('/apprentice.glb'));
      const hasDetails = await readFile(join(build, 'assets/models/detail/lift.glb')).then(() => true, () => false);
      if (hasDetails || detailModels !== undefined) {
        assert.equal(+detailModels, expected.length, id + ' detail assemblies');
        assert.deepEqual(detailMounts.split(' ').sort(), expected.flatMap(row => row.mounts).sort(), id + ' detail joints');
        for (const row of expected) {
          assert(glbs.has(basename(row.path)), id + ' missing ' + row.path);
          assert.equal(hash('sha256', await readFile(join(build, row.path.slice(7)))), row.sha256);
        }
        additions.fittings = expected.map(({ path, sha256 }) => ({ file: basename(path), sha256 }));
        additions.mounts = detailMounts.split(' ').sort();
      }
      await shot(name, { files, modelCount, modelDecodedBytes, triangles, drawCalls, presentation, ...additions, stage: await canvas.boundingBox() });
    };
    await page.goto(url);
    await page.getByText(/US\$4\.99/).filter({ visible: true }).first().waitFor();
    await shot('title');
    await press('New Adventure');
    await room('R01', 'arrival');
    await press('Look');
    await shot('look');
    await press('Look at power indication', 'Look at link indication', 'Talk', 'Talk to Photon the Firefly');
    await page.getByRole('dialog', { name: 'Dialogue' }).waitFor();
    await shot('photon');
    await press('Skip dialogue', 'Notebook');
    await page.getByRole('dialog', { name: 'Notebook' }).waitFor();
    await shot('notebook');
    await press('Close notebook', 'Use', 'Inspect physical path', 'Walk', "Walk to The Titan's Workshop");
    await room('R02', 'workshop');
    await press('Talk', 'Talk to the Titan');
    await page.getByRole('dialog', { name: 'Dialogue' }).waitFor();
    await shot('titan');
    await press('Skip dialogue', 'Look', 'Identify known-good endpoints', 'Identify physical path under test', 'Notebook');
    await page.getByRole('textbox', { name: 'Hypothesis', exact: true }).fill('Compare the two routes.');
    await press('Pin hypothesis', 'Close notebook', 'Continue as guest', 'Walk', 'Walk to The Photon Gardens');
    await page.getByRole('region', { name: 'Episode 1 visitor preview' }).locator('img').nth(2).waitFor();
    await shot('scenic');
    await context.close();
    console.log(width + 'x' + height, glbs.size + ' distinct GLBs');
  }
  await writeFile(join(output, 'capture.json'), JSON.stringify(report, null, 2) + '\n');
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
