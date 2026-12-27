// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T093 / EW-PERF. Use one worker for measured runs. One uncached room in
// each direction, then four live replacements in the same document.
import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { observeRooms, sampleWalk } from './support/wilderness/performance-probe.ts';
import { serveReferenceRooms, type ReferenceRoom as Room } from './support/wilderness/reference-rooms.ts';

const MiB = 1024 ** 2;
type Host = Awaited<ReturnType<typeof serveReferenceRooms>>;
const mac = process.platform === 'darwin';
// Supply the Metal flags directly. The silence preloader appends --mute-audio
// at launch and would otherwise replace Chromium's default project arguments.
const test = base.extend({
  browser: [async ({ browserName, playwright }, use) => {
    const browser = await playwright[browserName].launch(browserName === 'chromium'
      ? { headless: true, args: ['--mute-audio', ...(mac ? ['--enable-gpu', '--use-angle=metal'] : [])] }
      : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
    try { await use(browser); } finally { await browser.close(); }
  }, { scope: 'worker' }],
});
test.use({ reducedMotion: 'no-preference', deviceScaleFactor: 1, trace: 'off' });

async function calibration(host: Host) {
  const origin = new URL(host.url('W05')).origin;
  const room = host.inventory.find(f => f.path.endsWith('/W21/room.glb'))!;
  const start = performance.now();
  const response = await fetch(host.url('W05'));
  const headerMs = performance.now() - start;
  await response.arrayBuffer();
  async function sample(count: number) {
    const before = performance.now();
    await Promise.all(Array.from({ length: count }, async () => {
      const result = await fetch(origin + room.path);
      expect(Number(result.headers.get('Content-Length'))).toBe(room.encoded);
      expect((await result.arrayBuffer()).byteLength).toBe(room.raw);
    }));
    const elapsedMs = performance.now() - before;
    return { count, bytes: count * room.encoded, elapsedMs, mbps: count * room.encoded * 8 / (elapsedMs - 50) / 1000 };
  }
  return { headerMs, single: await sample(1), concurrent: await sample(3) };
}

let host: Host, link: Awaited<ReturnType<typeof calibration>>;
test.beforeAll(async () => {
  host = await serveReferenceRooms({ profile: true });
  link = await calibration(host);
});
test.afterAll(async () => { await host?.close(); });

function bytes(requests: string[]) {
  return requests.reduce((n, path) => n + host.inventory.find(f => f.path === path)!.encoded, 0);
}

async function ready(page: Page, room: Room) {
  await page.locator(room === 'W05' ? '.nq-hall-render[data-mode=ready]' : '.w21-room[data-art=ready]')
    .waitFor({ timeout: 15_000 });
  await expect(page.locator('canvas')).toBeVisible();
  const layers = page.locator('.nq-painted-layer');
  await expect(layers).toHaveCount(room === 'W05' ? 5 : 4);
  await layers.evaluateAll(nodes => Promise.all(nodes.map(img => (img as HTMLImageElement).decode())));
}

async function play(page: Page, room: Room, cold: boolean) {
  const hall = room === 'W05';
  const from = host.requests.length;
  const start = cold ? 0 : await page.evaluate(code => {
    const at = performance.now();
    void window.referenceRoom.enter(code);
    return at;
  }, room);
  if (cold) await page.goto(host.url(room));
  await ready(page, room);
  const paintedMs = await page.evaluate(() => performance.now()) - start;
  const target = (place: string) => page.locator(hall ? 'button[data-station=' + place + ']' : 'button[data-place=' + place + ']');
  const visit = async (verb: 'w' | 't', place: string) => {
    await target(place).focus();
    await page.keyboard.press(verb);
    await page.keyboard.press('Enter');
  };
  await visit('w', hall ? 'press' : 'shell');
  const status = page.locator('.nq-shell-status');
  await expect(status).toContainText(hall ? 'hooked brass die' : 'Answer shell');
  const interactiveMs = await page.evaluate(() => performance.now()) - start;
  const requests = host.requests.slice(from);
  expect(requests.some(path => path.endsWith('/' + room + '/room.glb'))).toBe(true);
  expect(new Set(requests.filter(path => path.includes('/layers/' + room))).size).toBe(3);
  expect(requests.some(path => path.endsWith('.mp3') || path.includes(hall ? 'W21' : 'W05'))).toBe(false);

  // Charge every room take to the optional path, then play both loops and
  // a walk with the real audio adapter. The browser output stays muted.
  await page.evaluate(() => window.referenceRoom.prepareAudio());
  const control = (name: string) => page.getByRole('button', { name, exact: true });
  await control('Sound and reading').press('Enter');
  await control('Start room sound').press('Enter');
  await expect(page.locator('.nq-room-audio [data-state=playing]')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => performance.now() - window.wildernessProbe.scenes.at(-1)!.lastDraw > 200);
  const destination = target(hall ? 'desk' : 'canopy');
  await expect(destination).toHaveAccessibleName(/^Walk to/);
  const walk = await destination.evaluate(sampleWalk);
  await expect(status).toContainText(hall ? 'compass rose' : 'announcement canopy');
  await visit('t', hall ? 'rib' : 'dock');
  const portrait = page.locator('dialog[open] img');
  await portrait.evaluate(img => (img as HTMLImageElement).decode());
  const domBytes = await page.evaluate(() =>
    Array.from(document.images).reduce((sum, img) => sum + img.naturalWidth * img.naturalHeight * 4, 0));
  await page.keyboard.press('Escape');
  const all = host.requests.slice(from);
  expect(all.filter(path => path.endsWith('.mp3'))).toHaveLength(hall ? 14 : 15);
  expect(all.some(path => path.includes('/portraits/'))).toBe(true);
  const book = readFileSync('content/spec007/dialogue/' + room + '.json', 'utf8');
  const speakers = new Set([...book.matchAll(/"speaker":\s*"([a-z-]+)"/g)].map(row => row[1]!));
  const otherPortraits = [...speakers].map(id => host.inventory.find(f => f.path.endsWith('/portraits/' + id + '.webp'))!.path)
    .filter(path => !all.includes(path));
  const completeBytes = bytes([...all, ...otherPortraits]);
  return { room, cold, paintedMs, interactiveMs, requests, initialBytes: bytes(requests),
    optional: all.slice(requests.length), actualBytes: bytes(all), otherPortraits, completeBytes, domBytes, walk };
}

for (const [width, height] of [[1280, 720], [1440, 900]] as const) {
  for (const first of ['W05', 'W21'] as const) {
    const other = first === 'W05' ? 'W21' : 'W05';
    test('EW-PERF ' + width + ' cold ' + first + ' then ' + other, async ({ page, browser, browserName }, info) => {
      test.setTimeout(60_000);
      const errors: string[] = [];
      const origin = new URL(host.url(first)).origin;
      page.on('request', req => {
        if (req.method() !== 'GET' || new URL(req.url()).origin !== origin) errors.push(req.url());
      });
      page.on('pageerror', e => errors.push(e.message));
      page.on('requestfailed', req => errors.push(req.url()));
      page.on('response', res => { if (!res.ok()) errors.push(res.url()); });
      await page.setViewportSize({ width, height });
      await page.addInitScript(observeRooms);
      const samples = [await play(page, first, true), await play(page, other, false)];
      // Re-enter both without navigation and without another active animation.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const room of [first, other, first, other] as const) {
        await page.evaluate(code => window.referenceRoom.enter(code), room);
        await ready(page, room);
      }
      await page.evaluate(() => window.referenceRoom.dispose());
      await page.waitForFunction(() => window.wildernessProbe.scenes.every(s => s.lost)
        && window.wildernessProbe.audio.every(ctx => ctx.state === 'closed'), undefined, { timeout: 3000 });
      await expect(page.locator('canvas, .nq-game, img, .nq-room-audio')).toHaveCount(0);
      const probe = await page.evaluate(() => {
        const { audio, ...stats } = window.wildernessProbe;
        return { ...stats, audio: audio.map(ctx => ctx.state) };
      });
      const shellBytes = bytes(samples[0]!.requests.filter(path => /\.(html|js|css|svg)$/.test(path)));
      const summary = { width, height, first, browserName, version: browser.version(), cpu: cpus()[0]?.model,
        memory: totalmem(), arch: process.arch, link, shellBytes, samples, probe, errors, inventory: host.inventory };
      writeFileSync(info.outputPath('profile.json'), JSON.stringify(summary, null, 2) + '\n');
      console.log(browserName, width, first, samples.map(s =>
        [s.room, s.interactiveMs.toFixed(1), s.walk.fps.toFixed(1), s.completeBytes].join(' ')).join(' | '));
      expect(errors).toEqual([]);
      for (const sample of [link.single, link.concurrent]) {
        expect(sample.mbps).toBeGreaterThan(19);
        expect(sample.mbps).toBeLessThan(20.2);
      }
      expect(shellBytes).toBeLessThanOrEqual(5 * MiB);
      expect(probe.listeners).toBe(0);
      expect(probe.observers).toBe(0);
      expect(probe.audio).toEqual(['closed', 'closed']);
      expect(probe.status).toEqual(expect.arrayContaining(['Opening the 3D Hall…', 'Lighting the lanterns…']));
      expect(probe.scenes).toHaveLength(6);
      for (const scene of probe.scenes) {
        if (browserName === 'chromium' && mac) expect(scene.renderer).toContain('Metal');
        expect(scene.lost).toBe(true);
        expect(scene.peakTriangles).toBeGreaterThan(100_000);
        expect(scene.peakTriangles).toBeLessThanOrEqual(500_000);
        expect(scene.peakTextureBytes).toBeGreaterThan(0);
        expect(scene.peakTextureBytes).toBeLessThanOrEqual(128 * MiB);
        for (const [key, created] of Object.entries(scene.created)) {
          expect((scene.deleted[key] ?? 0) + (scene.reclaimed[key] ?? 0)).toBe(created);
        }
      }
      for (const [i, sample] of samples.entries()) {
        expect(sample.interactiveMs).toBeLessThanOrEqual(sample.cold ? 12_000 : 5000);
        expect(sample.completeBytes).toBeLessThanOrEqual((sample.cold ? 15 : 8) * MiB);
        expect(probe.scenes[i]!.peakTextureBytes + sample.domBytes).toBeLessThanOrEqual(128 * MiB);
        expect(sample.walk.idle).toEqual({ draws: 0, frames: 0 });
        expect(sample.walk.visibility).toBe('visible');
        if (browserName === 'chromium') expect(sample.walk.method).toBe('distinct-canvas-video-frames');
        expect(sample.walk.fps).toBeGreaterThanOrEqual(30);
      }
    });
  }
}
