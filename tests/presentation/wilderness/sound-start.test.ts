// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MusicCue } from '../../../src/presentation/wilderness/music/player';

/** Silent outputs. A dead rate never runs, as Firefox sometimes leaves one. */
const world = { dead: new Set<number>(), refuse: false, hold: false, held: [] as (() => void)[],
  contexts: [] as Context[], started: [] as { name: string; rate: number }[], decoders: [] as string[] };
async function decode(kind: string, data: ArrayBuffer) {
  world.decoders.push(kind);
  if (world.hold) { world.hold = false; await new Promise<void>(done => world.held.push(done)); }
  return { name: new TextDecoder().decode(data), length: 4800, sampleRate: 48000, numberOfChannels: 2 };
}
class Context {
  state = 'suspended'; currentTime = 0; destination = {}; resumes = 0;
  readonly sampleRate: number;
  constructor({ sampleRate }: { sampleRate: number }) { this.sampleRate = sampleRate; world.contexts.push(this); }
  resume() {
    this.resumes++;
    if (world.refuse) return Promise.reject(new Error('Blocked'));
    if (world.dead.has(this.sampleRate)) return new Promise<void>(() => undefined);
    this.state = 'running';
    return Promise.resolve();
  }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createGain() { return { gain: { value: 0, setTargetAtTime: () => undefined }, connect: () => undefined, disconnect: () => undefined }; }
  createBufferSource() {
    const voice = { buffer: { name: '' }, onended: null, stop: () => undefined, connect: () => undefined, disconnect: () => undefined,
      start: () => { world.started.push({ name: voice.buffer.name, rate: this.sampleRate }); } };
    return voice;
  }
  decodeAudioData(data: ArrayBuffer) { return decode('output ' + this.sampleRate, data); }
}
class Offline {
  constructor(_channels: number, _length: number, readonly sampleRate: number) {}
  decodeAudioData(data: ArrayBuffer) { return decode('file ' + this.sampleRate, data); }
}
const cue = (name: string): MusicCue => ({ id: name, roomIds: [], title: name, caption: name + '.', path: name, event: 'room',
  loop: true, bytes: name.length, frames: 4800, sha256: createHash('sha256').update(name).digest('hex') });
const [a, b] = [cue('a'), cue('b')] as const;
const outputs = () => world.contexts.map(c => c.sampleRate + ' ' + c.state);

beforeEach(() => {
  Object.assign(world, { dead: new Set(), refuse: false, hold: false, held: [], contexts: [], started: [], decoders: [] });
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('OfflineAudioContext', Offline);
  vi.useFakeTimers();
  // The working rate is remembered for the page, so each test is a new page.
  vi.resetModules();
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** Both players start in the same way, so both take the same steps. */
async function page() {
  const [{ createMusicPlayer }, { createEffectPlayer }] = await Promise.all([
    import('../../../src/presentation/wilderness/music/player'), import('../../../src/presentation/wilderness/sound/effects')]);
  const doc = Object.assign(new EventTarget(), { defaultView: new EventTarget(), hidden: false });
  const read = vi.fn((c: MusicCue) => Promise.resolve(new TextEncoder().encode(c.path).buffer));
  const music = createMusicPlayer(doc as unknown as Document, read, () => undefined);
  const effects = createEffectPlayer(doc as unknown as Document, read, () => undefined, () => undefined);
  music.levelTo(1);
  effects.levelTo(1);
  return { doc, read,
    score: { start(c: MusicCue) { music.choose(c); music.play(); }, stop: music.stop, dispose: () => { music.dispose(); },
      live: () => music.state === 'playing', state: () => music.state },
    effects: { start(c: MusicCue) { effects.open([c]); }, stop: () => { effects.stop(); }, dispose: () => { effects.dispose(); },
      live: () => effects.state === 'ready', state: () => effects.state } };
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** Hashing runs off the clock, so a start is awaited, not timed. */
const ready = (p: { live: () => boolean }) => vi.waitFor(() => { expect(p.live()).toBe(true); });

describe.each(['score', 'effects'] as const)('An output that never runs · %s', kind => {
  it('is left for another rate, with the file still decoded at 48 kHz', async () => {
    world.dead.add(48000);
    const p = (await page())[kind];
    p.start(a);
    expect(world.contexts[0]!.resumes).toBe(1);
    await wait(1990);
    expect([p.state(), outputs()]).toEqual(['loading', ['48000 suspended']]);
    await wait(20);
    await ready(p);
    expect([p.live(), outputs(), world.decoders]).toEqual([true, ['48000 closed', '96000 running'], ['file 48000']]);
    p.stop();
    p.start(b);
    await ready(p);
    // The next start goes straight to the rate that worked.
    expect([p.live(), outputs()]).toEqual([true, ['48000 closed', '96000 closed', '96000 running']]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('tries each rate once, then offers a clean Retry', async () => {
    for (const rate of [48000, 96000, 44100]) world.dead.add(rate);
    const p = (await page())[kind];
    p.start(a);
    await wait(6010);
    expect([p.state(), outputs()]).toEqual(['unavailable', ['48000 closed', '96000 closed', '44100 closed']]);
    await wait(60000);
    expect([world.contexts.length, vi.getTimerCount()]).toEqual([3, 0]);
    world.dead.clear();
    p.start(a);
    await ready(p);
    expect([p.live(), world.contexts.at(-1)!.state]).toEqual([true, 'running']);
  });

  it('opens nothing more once the player has stopped, moved on or left', async () => {
    world.dead.add(48000);
    const { doc, read, ...both } = await page(), p = both[kind];
    p.start(a);
    await wait(500);
    p.stop();
    await wait(10000);
    expect([p.live(), outputs(), read.mock.calls.length, vi.getTimerCount()]).toEqual([false, ['48000 closed'], 0, 0]);
    p.start(a);
    await wait(500);
    p.start(b);
    await wait(2010);
    await ready(p);
    expect([p.live(), outputs().slice(1)]).toEqual([true, ['48000 closed', '96000 running']]);
    expect(read.mock.calls.map(([c]) => c.id)).toEqual(['b']);
    p.stop();
    doc.hidden = true;
    p.start(a);
    p.dispose();
    doc.hidden = false;
    p.start(a);
    await wait(10000);
    expect([world.contexts.length, outputs().filter(o => !o.endsWith('closed'))]).toEqual([3, []]);
  });

  it('does not repeat a start the browser refused', async () => {
    world.refuse = true;
    const p = (await page())[kind];
    p.start(a);
    await wait(10000);
    expect([p.state(), outputs()]).toEqual(['unavailable', ['48000 closed']]);
    world.refuse = false;
    p.start(a);
    await ready(p);
    expect([p.live(), outputs()[1]]).toEqual([true, '48000 running']);
  });

  it('changes nothing when the output runs', async () => {
    const p = (await page())[kind];
    for (let i = 0; i < 5; i++) { p.start(i % 2 ? a : b); p.stop(); }
    p.start(a);
    await ready(p);
    expect([p.live(), outputs().at(-1), outputs().filter(o => o.endsWith('running')).length]).toEqual([true, '48000 running', 1]);
    expect(world.decoders.every(d => d === 'output 48000')).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('drops a late decode that a stopped output left behind', async () => {
    world.dead.add(48000);
    const p = (await page())[kind];
    world.hold = true;
    p.start(a);
    await wait(2010);
    await vi.waitFor(() => { expect(world.held).toHaveLength(1); });
    p.stop();
    p.start(b);
    await ready(p);
    const count = world.started.length;
    world.held[0]!();
    await wait(20000);
    expect([p.live(), world.started.length, world.contexts.at(-1)!.state]).toEqual([true, count, 'running']);
  });
});

it('shares the working rate between the score, the atmosphere and the effects', async () => {
  world.dead.add(48000);
  const { score, effects } = await page();
  score.start(a);
  effects.start(b);
  await wait(2010);
  await ready(score);
  await ready(effects);
  // Two players met the same dead output. The rate moved on once.
  expect(outputs()).toEqual(['48000 closed', '48000 closed', '96000 running', '96000 running']);
});
