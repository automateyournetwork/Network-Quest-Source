// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceCue } from '../../../src/presentation/wilderness/sound/voice';

const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
interface Row { id: string; task: string; part: number; roomId: string; title: string; lineId: string; script: string;
  source: string; master: string; target: string; runtime: string;
  reference?: { sourceSha256: string; exportSha256: string } }
interface Take { id: string; caption: string; delivery: string; rawSha256: string; masterSha256: string; sha256: string;
  levels: { lufs: number; truePeakDb: number } }
interface Line { id: string; caption: string; after?: VoiceCue['after'] }
const folder = 'src/presentation/wilderness/sound/';
const rows = json<{ assets: Row[] }>('assets-src/spec007/inventory.json').assets.filter(r => r.task === 'T192');
// An issued script keeps its lines inside the room's Talk.
const find = (o: unknown, id: string): Line | undefined => !o || typeof o !== 'object' ? undefined
  : (o as Line).id === id ? o as Line : Object.values(o).map(v => find(v, id)).find(Boolean);
const settled = { key: 'verdict', values: ['proof'] };
const together = { key: 'joined', values: ['true'] };
const issued: Record<string, VoiceCue['after']> = { 'spec007:LINE-W05-balance': settled, 'spec007:LINE-W05-stitches': settled,
  ...Object.fromEntries(['joined-place', 'fish', 'listeners', 'joined-friend', 'joined-welcome'].map(id => ['spec007:LINE-W21-' + id, together])) };
// One accepted G3 line lasts 2.83 s. Only its exact raw take and MP3 may be this short.
const short = ['spec007:LINE-W21-joined-friend', '1c288fce2dcae3c3e84b25b4160e8c305d50b7e683288dd261dee908e167c4da',
  '2cd6b2b7f502576965826d8cf5439adf0d8932bdfefb667f5277d78fb5bd78d3'].join();
const parts = readdirSync(folder).flatMap(name => /^voices-(\d)\.json$/.exec(name)?.[1] ?? []).map(Number);

function holds(row: Row, cue: VoiceCue, take: Take) {
  const line = find(json(row.script), row.lineId)!;
  expect([cue.roomId, cue.speaker, cue.path, take.id]).toEqual([row.roomId, row.title, row.runtime, row.lineId]);
  expect([cue.caption, take.caption]).toEqual([line.caption, line.caption]);
  expect(cue.after).toEqual(line.after ?? issued[row.lineId]);
  if (row.reference) expect([take.rawSha256, take.sha256], 'G3 digests').toEqual([row.reference.sourceSha256, row.reference.exportSha256]);
  for (const [path, sha] of [[row.source, take.rawSha256], [row.master, take.masterSha256], [row.target, take.sha256]] as const) {
    expect(existsSync(path) && hash(readFileSync(path))).toBe(sha);
  }
  expect([cue.sha256, cue.bytes]).toEqual([take.sha256, readFileSync(row.target).byteLength]);
  const brief = [row.lineId, take.rawSha256, take.sha256].join() === short;
  expect(cue.frames / 48000).toBeGreaterThan(brief ? 2.8 : row.reference ? 3.5 : 4);
  expect(cue.frames / 48000).toBeLessThan(12);
  expect(take.levels.truePeakDb).toBeLessThan(-4);
  expect(Object.keys(cue).filter(k => /master|source|seed|phoneme|delivery/i.test(k))).toEqual([]);
}

describe('Voices · installed parts', () => {
  it('starts with the Borderlands', () => { expect(parts).toContain(1); });
  it.each(parts)('part %i speaks every reserved line with its approved words', part => {
    const plan = rows.filter(r => r.part === part), cues = json<VoiceCue[]>(`${folder}voices-${part}.json`);
    const { takes } = json<{ takes: Take[] }>(`assets-src/spec007/audio/voices/takes-${part}.json`);
    expect(cues.map(c => c.id)).toEqual(plan.map(r => r.id));
    expect(new Set(cues.map(c => c.sha256)).size).toBe(cues.length);
    for (const [i, row] of plan.entries()) holds(row, cues[i]!, takes[i]!);
  });
  it('refuses a short new line and an issued line with another digest', () => {
    const plan = rows.filter(r => r.part === 2), cues = json<VoiceCue[]>(folder + 'voices-2.json');
    const { takes } = json<{ takes: Take[] }>('assets-src/spec007/audio/voices/takes-2.json');
    const fresh = plan.findIndex(r => !r.reference), old = plan.findIndex(r => r.lineId === 'spec007:LINE-W05-silence');
    const short = { ...cues[fresh]!, frames: 3.6 * 48000 };
    holds(plan[fresh]!, cues[fresh]!, takes[fresh]!);
    holds(plan[old]!, cues[old]!, takes[old]!);
    expect(() => { holds(plan[fresh]!, short, takes[fresh]!); }).toThrow('expected 3.6 to be greater than 4');
    for (const key of ['sourceSha256', 'exportSha256'] as const) {
      const other = { ...plan[old]!, reference: { ...plan[old]!.reference!, [key]: '0'.repeat(64) } };
      expect(() => { holds(other, cues[old]!, takes[old]!); }).toThrow('G3 digests');
    }
  });
  it('lets only the accepted joined-friend files last under 3.5 seconds', () => {
    const plan = rows.filter(r => r.part === 6), cues = json<VoiceCue[]>(folder + 'voices-6.json');
    const { takes } = json<{ takes: Take[] }>('assets-src/spec007/audio/voices/takes-6.json');
    const friend = plan.findIndex(r => r.lineId === 'spec007:LINE-W21-joined-friend'), chair = plan.findIndex(r => r.lineId === 'spec007:LINE-W21-chair');
    const { frames } = cues[friend]!;
    expect(frames / 48000).toBeLessThan(3.5);
    holds(plan[friend]!, cues[friend]!, takes[friend]!);
    expect(() => { holds(plan[chair]!, { ...cues[chair]!, frames }, takes[chair]!); }).toThrow('to be greater than 3.5');
    for (const key of ['sourceSha256', 'exportSha256'] as const) {
      const other = { ...plan[friend]!, reference: { ...plan[friend]!.reference!, [key]: '0'.repeat(64) } };
      expect(() => { holds(other, cues[friend]!, takes[friend]!); }).toThrow('G3 digests');
    }
    // Files that are not the accepted ones get the general limit, whatever the plan says.
    const own = plan[friend]!, web = createHash('sha256').update(readFileSync(plan[chair]!.target)).digest('hex');
    const swapped = { ...own, target: plan[chair]!.target, reference: { ...own.reference!, exportSha256: web } };
    const cue = { ...cues[friend]!, sha256: web, bytes: readFileSync(plan[chair]!.target).byteLength };
    expect(() => { holds(swapped, cue, { ...takes[friend]!, sha256: web }); }).toThrow('to be greater than 3.5');
  });
});

const world = { dead: new Set<number>(), contexts: [] as Context[], started: [] as Source[], hold: [] as (() => void)[], holding: false, channels: 1 };
interface Source { name: string; rate: number; live: boolean; onended: (() => void) | null }
async function decode(data: ArrayBuffer) {
  if (world.holding) await new Promise<void>(done => world.hold.push(done));
  return { name: new TextDecoder().decode(data), length: 4800, sampleRate: 48000, numberOfChannels: world.channels };
}
class Context {
  state = 'suspended'; currentTime = 0; destination = {};
  readonly sampleRate: number;
  constructor({ sampleRate }: { sampleRate: number }) { this.sampleRate = sampleRate; world.contexts.push(this); }
  resume() {
    if (world.dead.has(this.sampleRate)) return new Promise<void>(() => undefined);
    this.state = 'running';
    return Promise.resolve();
  }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createGain() { return { gain: { value: 0, setTargetAtTime: () => undefined }, connect: () => undefined, disconnect: () => undefined }; }
  createBufferSource() {
    const rate = this.sampleRate;
    const source = { buffer: { name: '' }, onended: null as (() => void) | null, live: false, name: '', rate,
      connect: () => undefined, disconnect: () => undefined, stop: () => { source.live = false; },
      start: () => { source.live = true; source.name = source.buffer.name; world.started.push(source); } };
    return source;
  }
  decodeAudioData(data: ArrayBuffer) { return decode(data); }
}
const cue = (name: string, after?: VoiceCue['after']): VoiceCue => ({ id: name, roomId: 'r', speaker: name, caption: name + '.', path: name,
  sha256: hash(name), bytes: name.length, frames: 4800, ...(after && { after }) });
const [a, b] = [cue('a'), cue('b')] as const;

beforeEach(() => {
  Object.assign(world, { dead: new Set(), contexts: [], started: [], hold: [], holding: false, channels: 1 });
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('OfflineAudioContext', class { decodeAudioData(data: ArrayBuffer) { return decode(data); } });
  vi.useFakeTimers();
  vi.resetModules();
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

async function open(level = 1) {
  const { createVoicePlayer } = await import('../../../src/presentation/wilderness/sound/voice');
  const doc = { hidden: false };
  const read = vi.fn((c: VoiceCue) => Promise.resolve(new TextEncoder().encode(c.path).buffer as ArrayBuffer));
  const player = createVoicePlayer(doc as unknown as Document, read, () => undefined);
  player.levelTo(level);
  const until = (state: string) => vi.waitFor(() => { expect(player.state).toBe(state); });
  return { doc, read, player, until, live: () => world.started.filter(s => s.live).map(s => s.name) };
}

describe('Voices · one at a time', () => {
  it('lists only earned lines and says nothing about the rest', async () => {
    const { ready } = await import('../../../src/presentation/wilderness/sound/voice');
    const lines = [a, cue('late', { key: 'phase', values: ['resolved', 'proven'] })];
    expect(ready(lines, {}).map(c => c.id)).toEqual(['a']);
    expect(ready(lines, { phase: 'refused' }).map(c => c.id)).toEqual(['a']);
    expect(ready(lines, { phase: 'proven' }).map(c => c.id)).toEqual(['a', 'late']);
  });
  it('fetches on request, plays once and returns its output', async () => {
    const { player, read, until, live } = await open();
    expect([read.mock.calls.length, world.contexts.length]).toEqual([0, 0]);
    player.play(a);
    await until('playing');
    expect(live()).toEqual(['a']);
    world.started[0]!.onended!();
    expect([player.state, world.contexts.map(c => c.state), vi.getTimerCount()]).toEqual(['stopped', ['closed'], 0]);
  });
  it('stops one line before the next, also while the first still loads', async () => {
    const { player, until, live } = await open();
    player.play(a);
    await until('playing');
    player.play(b);
    expect(live()).toEqual([]);
    await until('playing');
    expect(live()).toEqual(['b']);
    world.holding = true;
    player.play(a);
    await vi.waitFor(() => { expect(world.hold).toHaveLength(1); });
    world.holding = false;
    player.play(b);
    await until('playing');
    world.hold[0]!();
    await vi.advanceTimersByTimeAsync(20);
    expect([live(), world.started.map(s => s.name)]).toEqual([['b'], ['a', 'b', 'b']]);
  });
  it('leaves an output that never runs for another rate', async () => {
    world.dead.add(48000);
    const { player, until } = await open();
    player.play(a);
    await vi.advanceTimersByTimeAsync(2010);
    await until('playing');
    expect(world.started[0]!.rate).toBe(96000);
  });
  it('refuses a wrong file, a wrong layout and a stalled load, then retries', async () => {
    const { player, read, until, live } = await open();
    read.mockResolvedValueOnce(new TextEncoder().encode('x').buffer as ArrayBuffer);
    player.play(a);
    await until('unavailable');
    world.channels = 2;
    player.play(a);
    await until('unavailable');
    world.channels = 1;
    read.mockImplementationOnce(() => new Promise(() => undefined));
    player.play(a);
    await vi.advanceTimersByTimeAsync(15010);
    expect([player.state, live(), vi.getTimerCount()]).toEqual(['unavailable', [], 0]);
    player.play(a);
    await until('playing');
  });
  it('stays silent at zero and on a hidden page', async () => {
    const { player, doc, read, until } = await open(0);
    player.play(a);
    player.levelTo(1);
    doc.hidden = true;
    player.play(a);
    expect([read.mock.calls.length, world.contexts.length]).toEqual([0, 0]);
    doc.hidden = false;
    player.play(a);
    await until('playing');
    player.levelTo(0);
    expect([player.state, world.contexts.at(-1)!.state]).toEqual(['stopped', 'closed']);
  });
});
