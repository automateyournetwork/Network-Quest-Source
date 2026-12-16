// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { availableParallelism, cpus, platform, release, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, firefox, type Page } from '@playwright/test';
import { runnerImport } from 'vite';
import campaign from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };
import { installMeasurementProbe } from '../measurement-browser-probe.ts';
import { installCanopyProbe, measureMotion } from './canopy-probe.ts';
import { canopyMediaBudget } from './canopy-media.ts';
import { calibrateT067, gameBase, sha256, t067Server } from './t067-server.ts';

type Settings = { samples: number; frameMs: number; cycles: number };
type Fixture = typeof import('../../tests/fixtures/spec002/transfer-fixture.ts');
type Server = Awaited<ReturnType<typeof t067Server>>;
const game = 'https://game.invalid' + gameBase;
const model = 'canvas.canopy-model';
const MiB = 2 ** 20;
const views = [{ width: 1280, height: 720 }, { width: 1440, height: 900 }];

// Same four-objective preparation as the recovery test. The real Continue
// path validates the campaign and renders the room. Nothing is set in the DOM.
function entry() {
  const record = structuredClone(campaign);
  const city = record.episodes.spec002;
  const run = city.activeRun;
  Object.assign(run, {
    roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry', safeState: 'safe-preparation',
    configurationRevision: 1, completedObjectiveIds: run.completedObjectiveIds.slice(0, 4),
    choices: { 'IC-B1': null, 'IC-B2': null }, issuedInventory: [], dialogueEffectIds: [], completedQuestIds: [], flags: {},
  });
  run.journal.evidence = run.journal.evidence.filter(e => e.roomId === 'spec002:C03');
  run.journal.mapRoomIds = run.journal.mapRoomIds.slice(0, 9);
  run.journal.personalNotes = 'The direct crossing is open. Check all six ends before sending.';
  city.archivedRuns = [];
  record.outcomeHistory = record.outcomeHistory.filter(e => e.episodeId === 'spec001' && e.runId !== run.runId);
  return JSON.stringify(record);
}

async function readScene(page: Page, detail: 'low' | 'full') {
  const camera = page.locator(model + '[data-detail=' + detail + '][data-rig=still]' +
    (detail === 'full' ? '[data-art=ready]' : ':not([data-art])'));
  await camera.waitFor();
  const scene = await camera.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl2')!;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rect = element.getBoundingClientRect();
    const text = (field: string) => document.querySelector('.canopy-' + field)!.textContent;
    return { device: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) as string,
      detail: element.dataset['detail'], canvas: [element.width, element.height],
      view: { camera: element.dataset['camera'], css: [rect.x, rect.y, rect.width, rect.height],
        pose: element.dataset['pose'], route: element.dataset['route'], phase: text('phase'),
        target: text('target'), pin: text('pin'), carrier: text('carrier'), state: text('state'), reply: text('reply') },
      gl: window.__c09, handles: window.__nqMeasurement.snapshot().live };
  });
  assert.equal(scene.view.camera, 'C09_camera');
  assert.equal(scene.gl.contexts, scene.gl.lost + 1);
  assert(scene.gl.triangles > 0 && scene.gl.bytes > 0);
  return scene;
}

async function sample(server: Server, fixture: ReturnType<Fixture['openTransferFixture']>,
  viewport: typeof views[number], options: Settings) {
  const client = fixture.client(false), transport = fixture.transport(false);
  const raw = entry();
  const first = server.requestRows.length;
  const staticRows = () => server.requestRows.slice(first);
  const api: { path: string; status: number; bytes: number }[] = [];
  const traffic = () => {
    const files = staticRows().map(row => ({ path: String(row['path']).slice(gameBase.length) || 'index.html',
      status: Number(row['status']), bytes: Number(row['bodyBytes']) }));
    const apiBytes = api.reduce((n, r) => n + r.bytes, 0);
    const staticBytes = files.reduce((n, r) => n + r.bytes, 0);
    return { files, api: [...api], apiBytes, staticBytes, totalBytes: apiBytes + staticBytes };
  };
  const errors: string[] = [];
  const interruptions: Record<string, number> = {};
  let entering = true, stress = false;
  // NQ_MEASURE_ENGINE=firefox runs the identical journey in Playwright Firefox (silent by preference).
  const browser = process.env['NQ_MEASURE_ENGINE'] === 'firefox'
    ? await firefox.launch({ headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0' } })
    : await chromium.launch({ channel: 'chromium', headless: true, args: ['--mute-audio', '--use-angle=metal'] });
  try {
    const session = await client.getSession();
    assert(session.ok && session.data.state === 'authenticated');
    const prepared = client.prepareSaveWrite({ requestId: crypto.randomUUID(), mode: 'manual',
      precondition: { header: 'If-None-Match', value: '*' }, confirmAdventureReplacement: false, bodyBytes: Buffer.from(raw) });
    assert(prepared.ok && (await client.putSave(prepared.request)).ok);
    assert((await client.patchPreferences({ textScale: 1, reducedMotion: 'off', musicVolume: .3,
      effectsVolume: .4, voiceVolume: .6, autosaveEnabled: false }, session.data.preferences.etag)).ok);

    const page = await browser.newPage({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'no-preference' });
    page.setDefaultTimeout(20000);
    page.on('pageerror', error => errors.push(error.message));
    // Continue supersedes the transient Underworld room. In the walk
    // stress trial each footstep supersedes its predecessor before its first
    // byte. Report those cancellations and reject anything else.
    page.on('requestfailed', req => {
      const path = new URL(req.url()).pathname.slice(gameBase.length);
      const superseded = entering && /^assets\/models\/(R12-architecture|CH0[123])\.glb$/.test(path);
      const footstep = stress && path === 'assets/spec002/audio/canopy/catwalk.mp3';
      if ((superseded || footstep) && /^(net::ERR_ABORTED|NS_BINDING_ABORTED)$/.test(req.failure()?.errorText ?? ''))
        interruptions[path] = (interruptions[path] ?? 0) + 1;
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
        await delay(50 + Math.ceil(body.length / 2500));
        return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body });
      }
      // Firefox forwards the page's Host header, which the loopback fixture rejects.
      const response = await route.fetch({ url: server.url + (path || '?t067=review'), maxRedirects: 0,
        ...(process.env['NQ_MEASURE_ENGINE'] === 'firefox' ? { headers: { ...req.headers(), host: new URL(server.url).host } } : {}) });
      if (path.endsWith('.webp')) return route.fulfill({ response, contentType: 'image/webp' });
      if (path.endsWith('.svg')) return route.fulfill({ response, contentType: 'image/svg+xml' });
      return route.fulfill({ response });
    });
    const key = (value: string) => page.keyboard.press(value);
    const mode = page.getByRole('combobox', { name: 'Scene', exact: true });
    const step = () => page.locator('.canopy-step').press('Enter');
    const playback = async (track: string) => page.locator('.canopy-phonograph[data-track="' + track +
      '"]:is([data-playback=playing],[data-playback=ended])').waitFor({ state: 'attached' });
    const t0 = performance.now();
    await page.goto(game);
    const resume = page.locator('button[aria-disabled=false]').filter({ hasText: /^Continue$/ });
    await resume.waitFor();
    const shellMs = performance.now() - t0;
    const shell = traffic();
    assert(!shell.files.some(f => /iron-city|canopy|spec002|CH0[13]/.test(f.path)));
    const baseline = await page.evaluate(() => window.__nqMeasurement.snapshot().live);
    await resume.press('Enter');
    await page.locator('.canopy-scenery[data-model=ready] ' + model).waitFor();
    const modelMs = performance.now() - t0;
    await page.locator(model + '[data-art=ready]').waitFor();
    const paintedMs = performance.now() - t0;
    const entryFull = await readScene(page, 'full');
    entering = false;
    await key('w'); await key('4');
    assert.equal(await page.locator('.canopy-target').textContent(), 'Walk · Birch B2');
    const interactiveMs = performance.now() - t0;
    await playback('catwalk');
    const firstRoom = traffic();
    const cold = { shellMs, modelMs, paintedMs, interactiveMs, shell, firstRoom };
    await key('t'); await key('6'); await playback('voice-listening');
    await key('ArrowRight'); await playback('voice-reports');
    await key('Escape');
    async function play(detail: 'full' | 'low') {
      await key('u'); await key('6'); await playback('pin');
      await step(); await playback('loss'); const loss = await readScene(page, detail);
      await step(); await playback('settled'); const settled = await readScene(page, detail);
      const gesture = detail === 'full' ? await page.evaluate(measureMotion, { gesture: true, ms: 0 }) : null;
      if (!gesture) await step();
      await playback('probe');
      const probe = await readScene(page, detail);
      await step(); await playback('reply'); const reply = await readScene(page, detail);
      assert.equal(settled.view.target, 'Use · Cedar C2');
      assert.equal(settled.view.pin, '◆ Prediction C2');
      assert.equal(settled.view.phase, '2 / 4 · Settled');
      assert.equal(probe.view.reply, '◇ No confirmed reply');
      assert.equal(reply.view.route, 'ABC');
      assert.match(reply.view.reply!, /Reply confirmed at C3/);
      stress = true;
      const walk = await page.evaluate(measureMotion, { gesture: false, ms: options.frameMs });
      await playback('catwalk');
      stress = false;
      return { loss, settled, probe, reply, gesture, walk };
    }
    const full = await play('full');
    await key('u'); await key('6'); await playback('pin');
    await page.locator('.canopy-replay').press('Enter');
    await key('l');
    await mode.selectOption('low');
    const entryLow = await readScene(page, 'low');
    assert.deepEqual(entryLow.view, entryFull.view);
    await page.locator('.canopy-command').first().press('Enter');
    await key('4'); await playback('catwalk');
    const low = await play('low');
    for (const phase of ['loss', 'settled', 'probe', 'reply'] as const) assert.deepEqual(low[phase].view, full[phase].view);
    assert(low.settled.gl.bytes < full.settled.gl.bytes && low.settled.canvas[0]! < full.settled.canvas[0]!);
    // Keep the same page, case, prediction, receipt and renderer owner. A
    // reload could conceal a leaked canvas, an orphaned context or a lost pin.
    await key('u'); await key('6'); await playback('pin');
    const retire = async () => {
      await mode.selectOption('text');
      await page.waitForFunction(() => window.__c09.lost === window.__c09.contexts);
      assert.equal(await page.locator(model).count(), 0);
      const result = await page.evaluate(() => ({ gl: window.__c09, handles: window.__nqMeasurement.snapshot() }));
      assert.deepEqual(result.handles.live, baseline);
      assert.equal(result.gl.bytes, 0);
      return result;
    };
    const cycles: { retired: Awaited<ReturnType<typeof retire>>; restored: Awaited<ReturnType<typeof readScene>> }[] = [];
    let retired = await retire();
    for (let i = 0; i < options.cycles; i++) {
      await mode.selectOption('illustrated');
      const restored = await readScene(page, 'full');
      assert.deepEqual(restored.view, full.reply.view);
      assert.equal(restored.gl.contexts, i + 2);
      if (i) assert.deepEqual(restored.handles, cycles[0]!.restored.handles);
      cycles.push({ retired, restored });
      retired = await retire();
    }
    const current = await client.getSave();
    assert(current.ok && current.snapshotJson === raw);
    const peak = retired.gl;
    assert(Object.values(baseline).every(count => count === 0));
    assert.equal(peak.lost, options.cycles + 1);
    for (const [kind, count] of Object.entries(retired.handles.creates)) {
      assert.equal(count, retired.handles.deletes[kind]! + retired.handles.releasedByContextLoss[kind]!);
    }
    const timings = [full.walk, low.walk, full.gesture!];
    const media = canopyMediaBudget(server.manifest, firstRoom, traffic().files);
    const criteria = {
      shell: shell.totalBytes <= 5 * MiB,
      room: firstRoom.totalBytes <= 15 * MiB && media.allMediaBytes <= 15 * MiB,
      playable: interactiveMs <= 12000,
      triangles: peak.peakTriangles <= 500000,
      textures: peak.peakBytes <= 128 * MiB && !peak.formats.some(f => f.startsWith('unsupported')),
      motion: timings.every(t => t.submitFps >= 30 && t.canvasFps >= 30 && !t.dropped && !t.visibilityChanges
        && t.visibility === 'visible' && !t.idle.delivered && !t.idle.submissions && t.distinct === t.delivered
        && t.delivered <= t.submitted + 1 && (!t.actions || t.submitted === t.actions)),
      static: staticRows().every(row => !row['instrumentedHtml'] && !row['aborted'] && [200, 206].includes(Number(row['status']))),
      api: api.every(r => r.status === 200), errors: errors.length === 0,
    };
    return { viewport, chromium: browser.version(), device: entryFull.device, saveHash: sha256(raw), cold,
      ...media, entryFull, entryLow, full, low, cycles, retired, interruptions, errors, criteria, passed: Object.values(criteria).every(Boolean) };
  } finally {
    client.dispose();
    await browser.close();
  }
}

export async function runCanopyMeasurement(options: Settings) {
  const directory = resolve('.local/measurements');
  await mkdir(directory, { recursive: true });
  const out = await mkdtemp(join(directory, 'canopy-'));
  console.log('Canopy evidence', out);
  const { module: { openTransferFixture } } = await runnerImport<Fixture>(
    './tests/fixtures/spec002/transfer-fixture.ts', { configFile: false, envDir: false });
  const server = await t067Server({ dist: resolve('dist'), log: join(out, 'traffic.ndjson') });
  const save = (name: string, data: unknown) => writeFile(join(out, name + '.json'), JSON.stringify(data, null, 2) + '\n');
  try {
    const calibration = await calibrateT067(server);
    const tools = ['tools/measure-browser.ts', 'tools/measurement-browser-probe.ts', 'tools/measurement/canopy.ts',
      'tools/measurement/canopy-media.ts', 'assets-src/spec002/asset-manifest.json',
      'tools/measurement/canopy-probe.ts', 'tools/measurement/t067-server.ts', 'tests/fixtures/spec002/transfer-fixture.ts'];
    await save('profile', { started: new Date(), options, calibration,
      transport: 'Playwright Chromium route.fetch via calibrated HTTP loopback. Raw read-only PHP fixture responses delayed separately.',
      platform: platform(), os: release(),
      cpu: cpus()[0]?.model, cores: availableParallelism(), memory: totalmem(), node: process.version,
      dist: server.manifest.find(f => f.path === 'index.html')!.sha256,
      sources: Object.fromEntries(await Promise.all(tools.map(async path => [path, sha256(await readFile(path))]))) });
    assert(calibration.valid, 'Calibration outside accepted latency/throughput range');
    let passed = true;
    for (const viewport of views) {
      for (let i = 1; i <= options.samples; i++) {
        const fixture = openTransferFixture(false, true);
        const name = viewport.width + '-' + i;
        try {
          const result = await sample(server, fixture, viewport, options);
          await save(name, result);
          console.log(name, Math.round(result.cold.interactiveMs), result.full.walk.canvasFps,
            result.low.walk.canvasFps, result.full.gesture?.canvasFps, result.criteria);
          passed &&= result.passed;
        } catch (error) {
          await save(name + '-failure', { error: String(error) });
          throw error;
        } finally { await fixture.close(); }
      }
    }
    return { output: out, passed };
  } finally { await server.stop(); }
}
