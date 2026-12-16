// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
/** Cold bytes, readiness, redraw cadence and WebGL budget for every city room
 * (C01-C12), in full and low detail, through the real Continue path. Same
 * calibrated loopback fixture and WebGL probe as the Canopy measurement. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { availableParallelism, cpus, platform, release, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, firefox, type Page } from '@playwright/test';
import { runnerImport } from 'vite';
import campaign from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };
import { installMeasurementProbe } from '../measurement-browser-probe.ts';
import { installCanopyProbe } from './canopy-probe.ts';
import { calibrateT067, gameBase, sha256, t067Server } from './t067-server.ts';

type Settings = { samples: number; frameMs: number; cycles: number };
type Fixture = typeof import('../../tests/fixtures/spec002/transfer-fixture.ts');
type Server = Awaited<ReturnType<typeof t067Server>>;
const game = 'https://game.invalid' + gameBase;
const MiB = 2 ** 20;
const views = [{ width: 1280, height: 720 }, { width: 1440, height: 900 }];
export const headings: Record<number, string> = { 1: 'Threshold Customs', 2: 'Frame Foundry', 3: 'Brass Address Exchange', 4: 'The Seal’s Quay',
  5: 'District Dyers', 6: 'Tagbridge', 7: 'The Root Court', 8: 'Rooftop Aviary', 9: 'Spanning Tree Canopy', 10: 'Chain Ferry',
  11: 'Hall of Echoes', 12: 'Wilderness Postern' };
/** Room number and mandatory objectives already earned, as in the T150 responsive spec. */
export const entries: [number, number][] = [[1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [6, 3], [7, 4], [8, 4], [9, 4], [10, 5], [11, 6], [12, 8]];

/** The authored safe entry to one room, as the e2e city-entry support builds it. */
export function roomRecord(room: number, completed: number) {
  const record = structuredClone(campaign);
  // C12 is the authored example save exactly as shipped, as in the T150 spec.
  if (room === 12) return JSON.stringify(record);
  const run = record.episodes.spec002.activeRun;
  const id = 'spec002:C' + String(room).padStart(2, '0');
  if (room === 11) {
    const signed = structuredClone(run) as unknown as { choices: Record<string, unknown>; completedQuestIds: unknown; issuedInventory: unknown; dialogueEffectIds: unknown; journal: unknown };
    Object.assign(run, { choices: { ...signed.choices, 'IC-B2': null }, completedQuestIds: signed.completedQuestIds,
      issuedInventory: signed.issuedInventory, dialogueEffectIds: signed.dialogueEffectIds });
    (run as { journal: unknown }).journal = signed.journal;
  } else Object.assign(run, { choices: { 'IC-B1': null, 'IC-B2': null }, issuedInventory: [], dialogueEffectIds: [], completedQuestIds: [] });
  Object.assign(run, { roomId: id, safePositionId: id + '.entry', safeState: 'safe-preparation', configurationRevision: 1,
    completedObjectiveIds: run.completedObjectiveIds.slice(0, completed), achievementIds: [], recruits: [], flags: {} });
  if (room !== 11) {
    run.journal.evidence = []; run.journal.factIds = []; run.journal.hypotheses = []; run.journal.assistance = [];
  }
  run.journal.mapRoomIds = run.journal.mapRoomIds.slice(0, Math.max(room, 1));
  record.episodes.spec002.archivedRuns = [];
  record.player.activeAllyIds = [];
  record.outcomeHistory = record.outcomeHistory.filter(e => e.episodeId === 'spec001' && e.runId !== run.runId);
  return JSON.stringify(record);
}

export function quantiles(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b), n = sorted.length;
  const at = (q: number) => sorted[Math.min(n - 1, Math.max(0, Math.ceil(n * q) - 1))] ?? null;
  return { count: n, min: sorted[0] ?? null, median: at(.5), p95: at(.95), max: sorted[n - 1] ?? null };
}

const canvasSelector = '.nq-city-visit canvas.iron-model, .nq-city-visit canvas.canopy-model';

async function readScene(page: Page, detail: 'low' | 'full') {
  await page.locator(`:is(canvas.iron-model, canvas.canopy-model)[data-detail=${detail}]`).waitFor();
  // Painted art and textures arrive after the canvas exists. Read only once the
  // live handle counts and texture bytes have not moved for 400 ms.
  let previous = '';
  for (let i = 0; i < 40; i++) {
    const now = await page.evaluate(() => JSON.stringify([window.__nqMeasurement.snapshot().live, window.__c09.bytes]));
    if (now === previous) break;
    previous = now;
    await page.waitForTimeout(400);
  }
  return page.locator(canvasSelector).evaluate((element: HTMLCanvasElement) => {
    const rect = element.getBoundingClientRect();
    const visit = element.closest('.nq-city-visit')!.getBoundingClientRect();
    const gl = window.__c09;
    return { detail: element.dataset['detail'], camera: element.dataset['camera'], canvas: [element.width, element.height],
      css: [rect.x, rect.y, rect.width, rect.height], visitCss: [visit.width, visit.height], viewport: [innerWidth, innerHeight],
      dpr: devicePixelRatio, heightShare: rect.height / innerHeight,
      gl: { ...gl, formats: [...gl.formats] }, handles: window.__nqMeasurement.snapshot().live };
  });
}

async function sample(server: Server, fixture: ReturnType<Fixture['openTransferFixture']>, room: number, completed: number,
  viewport: typeof views[number], options: Settings) {
  const client = fixture.client(false), transport = fixture.transport(false);
  const raw = roomRecord(room, completed);
  const first = server.requestRows.length;
  const api: { path: string; status: number; bytes: number }[] = [];
  const traffic = () => {
    const files = server.requestRows.slice(first).map(row => ({ path: String(row['path']).slice(gameBase.length) || 'index.html',
      status: Number(row['status']), bytes: Number(row['bodyBytes']), aborted: !!row['aborted'], instrumented: !!row['instrumentedHtml'] }));
    const apiBytes = api.reduce((n, r) => n + r.bytes, 0), staticBytes = files.reduce((n, r) => n + r.bytes, 0);
    return { files, api: [...api], apiBytes, staticBytes, totalBytes: apiBytes + staticBytes };
  };
  const errors: string[] = [], aborted: string[] = [];
  const engine = process.env['NQ_MEASURE_ENGINE'] === 'firefox' ? 'firefox' : 'chromium';
  const browser = engine === 'firefox'
    ? await firefox.launch({ headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0' } })
    : await chromium.launch({ channel: 'chromium', headless: true, args: ['--mute-audio', '--use-angle=metal'] });
  try {
    const session = await client.getSession();
    assert(session.ok && session.data.state === 'authenticated');
    const prepared = client.prepareSaveWrite({ requestId: crypto.randomUUID(), mode: 'manual',
      precondition: { header: 'If-None-Match', value: '*' }, confirmAdventureReplacement: false, bodyBytes: Buffer.from(raw) });
    assert(prepared.ok && (await client.putSave(prepared.request)).ok);
    // Muted, as in the e2e entry support. Audio is deferred and measured elsewhere.
    assert((await client.patchPreferences({ textScale: 1, reducedMotion: 'on', musicVolume: 0,
      effectsVolume: 0, voiceVolume: 0, autosaveEnabled: false }, session.data.preferences.etag)).ok);
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'no-preference' });
    page.setDefaultTimeout(20000);
    page.on('pageerror', error => errors.push(error.message));
    // Entering supersedes the transient Underworld room and, in some rooms,
    // an earlier scenery request. Record cancellations, reject other failures.
    let settling = true;
    page.on('requestfailed', req => {
      const path = new URL(req.url()).pathname.slice(gameBase.length);
      if (settling && /^(net::ERR_ABORTED|NS_BINDING_ABORTED)$/.test(req.failure()?.errorText ?? '')) aborted.push(path);
      else errors.push(path + ' ' + req.failure()?.errorText);
    });
    await page.addInitScript(installMeasurementProbe);
    await page.addInitScript(installCanopyProbe);
    await page.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (!url.startsWith(game) || req.method() !== 'GET') return route.abort();
      const path = new URL(url).pathname.slice(gameBase.length);
      if (path.startsWith('api/v1/')) {
        const headers = Object.fromEntries(Object.entries(req.headers()).filter(([k]) => /^(accept|if-|x-)/.test(k)));
        const response = await transport(url, { method: 'GET', headers });
        const body = Buffer.from(await response.arrayBuffer());
        api.push({ path, status: response.status, bytes: body.length });
        await new Promise(r => setTimeout(r, 50 + Math.ceil(body.length / 2500)));
        return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body });
      }
      const response = await route.fetch({ url: server.url + (path || '?t067=review'), maxRedirects: 0,
        ...(engine === 'firefox' ? { headers: { ...req.headers(), host: new URL(server.url).host } } : {}) });
      if (path.endsWith('.webp')) return route.fulfill({ response, contentType: 'image/webp' });
      if (path.endsWith('.svg')) return route.fulfill({ response, contentType: 'image/svg+xml' });
      return route.fulfill({ response });
    });
    const visit = page.locator('.nq-city-visit');
    const mode = visit.getByRole('combobox', { name: 'Scene' });
    const t0 = performance.now();
    await page.goto(game);
    const resume = page.locator('button[aria-disabled=false]').filter({ hasText: /^Continue$/ });
    await resume.waitFor();
    const shellMs = performance.now() - t0;
    const shell = traffic();
    assert(!shell.files.some(f => /iron-city|canopy|spec002|CH0[13]/.test(f.path)), 'City media in the shell');
    const baseline = await page.evaluate(() => window.__nqMeasurement.snapshot().live);
    await resume.press('Enter');
    await page.getByRole('heading', { name: headings[room]!, exact: true }).waitFor();
    const headingMs = performance.now() - t0;
    // The scenery plate. Rooms report data-model ready or fallback on the plate.
    const plate = visit.locator('[data-model]').first();
    await plate.waitFor({ state: 'attached' });
    await page.waitForFunction(() => document.querySelector('.nq-city-visit [data-model]')?.getAttribute('data-model') !== 'loading'
      && !!document.querySelector('.nq-city-visit canvas.iron-model, .nq-city-visit canvas.canopy-model'));
    const modelState = await plate.getAttribute('data-model');
    const modelMs = performance.now() - t0;
    const entryFull = await readScene(page, 'full');
    const interactiveMs = performance.now() - t0;
    const firstRoom = traffic();
    // Late requests, such as deferred scenery art, after the first paint.
    await page.waitForTimeout(1500);
    const settled = traffic();
    settling = false;
    const cold = { shellMs, headingMs, modelMs, interactiveMs, modelState, shell, firstRoom, settled };

    // Sustained window: the page at rest on the gameplay camera, in full detail.
    const windowOf = async (action?: () => Promise<void>) => {
      const before = await page.evaluate(() => window.__c09.frames);
      await page.evaluate(() => window.__nqMeasurement.begin());
      const start = Date.now();
      if (action) await action(); else await page.waitForTimeout(options.frameMs);
      const frames = await page.evaluate(() => window.__nqMeasurement.end());
      const elapsed = Date.now() - start, after = await page.evaluate(() => window.__c09.frames);
      const intervals = frames.frameIntervals;
      return { elapsedMs: elapsed, submissions: after - before, intervalsMs: quantiles(intervals),
        rafFps: intervals.length * 1000 / Math.max(1, intervals.reduce((a, b) => a + b, 0)),
        longIntervals: intervals.filter(v => v > 50).length, dropped: frames.droppedFrames,
        visibilityChanges: frames.visibilityChanges, visibility: frames.visibilityState };
    };
    const rest = await windowOf();
    // Redraw stress: every Scene switch and resize redraws the plate. Cadence of
    // the page while it does so is the worst sustained load this static scene has.
    const stress = await windowOf(async () => {
      const until = Date.now() + options.frameMs;
      for (let i = 0; Date.now() < until; i++) {
        await mode.selectOption(i % 2 ? 'illustrated' : 'low');
        await page.setViewportSize(i % 2 ? views[0]! : views[1]!);
      }
      await mode.selectOption('illustrated');
      await page.setViewportSize(viewport);
    });
    await readScene(page, 'full');

    // Low detail. Peak counts are reset so each detail reports its own.
    await page.evaluate(() => { const g = window.__c09; g.peakTriangles = 0; g.peakCalls = 0; g.peakBytes = g.bytes; });
    await mode.selectOption('low');
    const entryLow = await readScene(page, 'low');
    await page.evaluate(() => { const g = window.__c09; g.peakTriangles = 0; g.peakCalls = 0; g.peakBytes = g.bytes; });
    await mode.selectOption('illustrated');
    const backFull = await readScene(page, 'full');

    // Retire and rebuild. No leaked handle, texture byte or context.
    const retire = async () => {
      await mode.selectOption('text');
      await page.waitForFunction(() => window.__c09.lost === window.__c09.contexts);
      assert.equal(await page.locator(canvasSelector).count(), 0);
      return page.evaluate(() => ({ gl: { ...window.__c09, formats: [...window.__c09.formats] }, handles: window.__nqMeasurement.snapshot() }));
    };
    let retired = await retire();
    assert.deepEqual(retired.handles.live, baseline);
    assert.equal(retired.gl.bytes, 0);
    const cycles: { retired: typeof retired; restored: Awaited<ReturnType<typeof readScene>> }[] = [];
    for (let i = 0; i < options.cycles; i++) {
      await mode.selectOption('illustrated');
      const restored = await readScene(page, 'full');
      if (i) assert.deepEqual(restored.handles, cycles[0]!.restored.handles);
      cycles.push({ retired, restored });
      retired = await retire();
      assert.deepEqual(retired.handles.live, baseline);
    }
    const current = await client.getSave();
    assert(current.ok && current.snapshotJson === raw, 'Measurement changed the save');
    const peak = retired.gl;
    for (const [kind, count] of Object.entries(retired.handles.creates)) {
      assert.equal(count, retired.handles.deletes[kind]! + retired.handles.releasedByContextLoss[kind]!);
    }
    const peakTriangles = Math.max(entryFull.gl.peakTriangles, entryLow.gl.peakTriangles, backFull.gl.peakTriangles);
    const cadence = [rest, stress].every(w => w.rafFps >= 30 && !w.dropped && !w.visibilityChanges && w.visibility === 'visible');
    const rows = server.requestRows.slice(first);
    const criteria = {
      model: modelState === 'ready',
      shell: shell.totalBytes <= 5 * MiB,
      room: settled.totalBytes <= 15 * MiB,
      playable: interactiveMs <= 12000,
      triangles: Math.max(peak.peakTriangles, peakTriangles) <= 500000,
      textures: peak.peakBytes <= 128 * MiB && !peak.formats.some(f => f.startsWith('unsupported')),
      cadence,
      static: rows.every(row => !row['aborted'] || aborted.length > 0) && rows.every(row => row['instrumentedHtml'] || [200, 206, 404].includes(Number(row['status']))),
      api: api.every(r => r.status === 200),
      errors: errors.length === 0,
    };
    return { room: 'C' + String(room).padStart(2, '0'), viewport, engine, browser: browser.version(), saveHash: sha256(raw), cold,
      rest, stress, entryFull, entryLow, backFull, cycles, retired, aborted, errors, criteria, passed: Object.values(criteria).every(Boolean) };
  } finally {
    client.dispose();
    await browser.close();
  }
}

export async function runRoomsMeasurement(options: Settings) {
  const directory = resolve('.local/measurements');
  await mkdir(directory, { recursive: true });
  const out = await mkdtemp(join(directory, 'rooms-'));
  console.log('Rooms evidence', out);
  const only = process.env['NQ_MEASURE_ROOMS']?.split(',').map(v => Number(v.replace(/^C/, '')));
  const chosen = entries.filter(([room]) => !only || only.includes(room));
  assert(chosen.length > 0, 'No room selected');
  const { module: { openTransferFixture } } = await runnerImport<Fixture>(
    './tests/fixtures/spec002/transfer-fixture.ts', { configFile: false, envDir: false });
  const server = await t067Server({ dist: resolve('dist'), log: join(out, 'traffic.ndjson') });
  const save = (name: string, data: unknown) => writeFile(join(out, name + '.json'), JSON.stringify(data, null, 2) + '\n');
  try {
    const calibration = await calibrateT067(server);
    const tools = ['tools/measure-browser.ts', 'tools/measurement-browser-probe.ts', 'tools/measurement/rooms.ts',
      'tools/measurement/canopy-probe.ts', 'tools/measurement/t067-server.ts', 'tests/fixtures/spec002/transfer-fixture.ts'];
    await save('profile', { started: new Date(), options, rooms: chosen.map(([r]) => r), calibration,
      engine: process.env['NQ_MEASURE_ENGINE'] === 'firefox' ? 'firefox' : 'chromium',
      transport: 'Playwright route.fetch via calibrated HTTP loopback. Raw read-only PHP fixture responses delayed separately.',
      platform: platform(), os: release(), cpu: cpus()[0]?.model, cores: availableParallelism(), memory: totalmem(), node: process.version,
      dist: server.manifest.find(f => f.path === 'index.html')!.sha256,
      sources: Object.fromEntries(await Promise.all(tools.map(async path => [path, sha256(await readFile(path))]))) });
    assert(calibration.valid, 'Calibration outside accepted latency/throughput range');
    let passed = true;
    for (const [room, completed] of chosen) {
      for (const viewport of views) {
        for (let i = 1; i <= options.samples; i++) {
          const fixture = openTransferFixture(false, true);
          const name = 'C' + String(room).padStart(2, '0') + '-' + viewport.width + '-' + i;
          try {
            const result = await sample(server, fixture, room, completed, viewport, options);
            await save(name, result);
            console.log(name, Math.round(result.cold.interactiveMs), Math.round(result.rest.rafFps), result.entryFull.gl.peakTriangles,
              result.passed ? 'pass' : result.criteria);
            passed &&= result.passed;
          } catch (error) {
            await save(name + '-failure', { error: String(error) });
            console.log(name, 'FAILED', String(error).split('\n')[0]);
            passed = false;
          } finally { await fixture.close(); }
        }
      }
    }
    return { output: out, passed };
  } finally { await server.stop(); }
}
