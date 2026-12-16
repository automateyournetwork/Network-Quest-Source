// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// node tools/measurement/rooms-summarize.mjs <rooms-dir>... [out.json]
// Reduces the per-run files from `measure-browser.ts --rooms` to one worst-of row per room.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const args = process.argv.slice(2), out = args.find(a => a.endsWith('.json')), dirs = args.filter(a => a !== out);
if (!dirs.length) throw new Error('usage: rooms-summarize.mjs <rooms-dir>... [out.json]');
const profile = JSON.parse(readFileSync(join(dirs[0], 'profile.json'), 'utf8'));
const runs = dirs.flatMap(dir => readdirSync(dir).filter(f => /^C\d\d-\d+-\d+\.json$/.test(f)).sort().map(f => ({ file: f, ...JSON.parse(readFileSync(join(dir, f), 'utf8')) })))
  .sort((a, b) => a.file.localeCompare(b.file));
const failures = dirs.flatMap(dir => readdirSync(dir).filter(f => f.endsWith('-failure.json')).map(f => join(dir, f)));
const max = (list, pick) => Math.max(...list.map(pick)), min = (list, pick) => Math.min(...list.map(pick));
const rooms = [...new Set(runs.map(r => r.room))].map(room => {
  const list = runs.filter(r => r.room === room);
  const by = size => list.filter(r => r.viewport.width === size);
  const view = size => { const s = by(size); return {
    runs: s.length, heightShare: s[0].entryFull.heightShare, fullCanvas: s[0].entryFull.canvas, lowCanvas: s[0].entryLow.canvas,
    fullTriangles: max(s, r => r.entryFull.gl.peakTriangles), lowTriangles: max(s, r => r.entryLow.gl.peakTriangles),
    fullDrawCalls: max(s, r => r.entryFull.gl.peakCalls), lowDrawCalls: max(s, r => r.entryLow.gl.peakCalls),
    fullTextureBytes: max(s, r => r.entryFull.gl.bytes), lowTextureBytes: max(s, r => r.entryLow.gl.bytes) }; };
  return { room, runs: list.length, passed: list.filter(r => r.passed).length, engine: list[0].engine, browser: list[0].browser,
    shellBytes: max(list, r => r.cold.shell.totalBytes), firstRoomBytes: max(list, r => r.cold.firstRoom.totalBytes),
    settledBytes: max(list, r => r.cold.settled.totalBytes), settledFiles: max(list, r => r.cold.settled.files.length),
    shellMsWorst: max(list, r => r.cold.shellMs), interactiveMsWorst: max(list, r => r.cold.interactiveMs), interactiveMsBest: min(list, r => r.cold.interactiveMs),
    modelStates: [...new Set(list.map(r => r.cold.modelState))],
    restRafFpsLowest: min(list, r => r.rest.rafFps), restSubmissionsMax: max(list, r => r.rest.submissions), restP95IntervalMsWorst: max(list, r => r.rest.intervalsMs.p95), restMaxIntervalMsWorst: max(list, r => r.rest.intervalsMs.max),
    stressRafFpsLowest: min(list, r => r.stress.rafFps), stressP95IntervalMsWorst: max(list, r => r.stress.intervalsMs.p95), stressMaxIntervalMsWorst: max(list, r => r.stress.intervalsMs.max), stressSubmissionsMin: min(list, r => r.stress.submissions),
    peakTriangles: max(list, r => Math.max(r.entryFull.gl.peakTriangles, r.retired.gl.peakTriangles)), peakTextureBytes: max(list, r => r.retired.gl.peakBytes),
    liveHandlesAfterRetire: max(list, r => Object.values(r.retired.handles.live).reduce((a, b) => a + b, 0)), retirements: max(list, r => r.retired.gl.lost),
    abortedRequests: [...new Set(list.flatMap(r => r.aborted))], errors: list.flatMap(r => r.errors),
    v1280: view(1280), v1440: view(1440) };
});
const summary = { engine: runs[0]?.engine, started: profile.started, node: profile.node, platform: profile.platform, os: profile.os, cpu: profile.cpu, cores: profile.cores, memory: profile.memory,
  dist: profile.dist, options: profile.options, calibration: { latencyHeadersMs: profile.calibration.latency.headersMs, aggregateMbps: profile.calibration.aggregateMbps, singleMbps: profile.calibration.single.payloadMbps },
  runs: runs.length, passed: runs.filter(r => r.passed).length, failedFiles: failures, rooms };
if (out) writeFileSync(out, JSON.stringify(summary, null, 2) + '\n');
const MiB = 2 ** 20, f = (n, d = 2) => Number(n).toFixed(d);
console.log('| Room | Runs | Shell MiB | First room MiB | Settled MiB | Interactive s (worst) | Rest FPS (low) | Stress FPS (low) | Triangles full/low (1280) | Peak tex KiB | Leaked |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of rooms) console.log(`| ${r.room} | ${r.passed}/${r.runs} | ${f(r.shellBytes / MiB)} | ${f(r.firstRoomBytes / MiB)} | ${f(r.settledBytes / MiB)} | ${f(r.interactiveMsWorst / 1000, 2)} | ${f(r.restRafFpsLowest, 1)} | ${f(r.stressRafFpsLowest, 1)} | ${r.v1280.fullTriangles} / ${r.v1280.lowTriangles} | ${f(r.peakTextureBytes / 1024, 0)} | ${r.liveHandlesAfterRetire} |`);
console.log(`runs ${summary.runs}, passed ${summary.passed}, failure files ${failures.length}`);
