// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import cues from '../../src/presentation/wilderness/music/cues-1.json';
import second from '../../src/presentation/wilderness/music/cues-2.json';
import mix from '../../assets-src/spec007/audio/music/mix-1.json';
import mixTwo from '../../assets-src/spec007/audio/music/mix-2.json';
import type { MusicCue } from '../../src/presentation/wilderness/music/player';
import { createExpeditionScore } from '../../src/presentation/wilderness/music/score';

interface Plan {
  id: string; title: string; task: string; part: number; roomIds: string[];
  source: string; master: string; midi: string; runtime: string; export: string; target: string;
}
const inventory: { assets: Plan[] } = JSON.parse(readFileSync('assets-src/spec007/inventory.json', 'utf8'));
const rows = inventory.assets.filter(row => row.task === 'T190' && row.part === 1);
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

describe('Wilderness score · Borderlands to the concert', () => {
  it('places each cue in its two rooms and keeps only player data in the runtime index', () => {
    expect(rows).toHaveLength(8);
    expect(mix.clips).toHaveLength(8);
    expect(cues.flatMap(c => c.roomIds)).toEqual(Array.from({ length: 16 }, (_, i) =>
      'spec007:W' + String(i + 1).padStart(2, '0')));
    for (const key of ['id', 'title', 'path', 'sha256'] as const) {
      expect(new Set(cues.map(c => c[key])).size).toBe(8);
    }
    for (const { id, roomIds, title, runtime } of rows) {
      const clip = mix.clips.find(c => c.id === id)!;
      const { caption, bytes, frames, sha256 } = clip;
      const expected: MusicCue = { id, title, caption, bytes, frames, sha256,
        roomIds, path: runtime, event: 'room', loop: true };
      expect(cues.find(c => c.id === id)).toEqual(expected);
      expect(runtime).toMatch(/^assets\/spec007\/audio\/W\d\d\/[a-z-]+\.mp3$/);
      expect(caption).not.toHaveLength(0);
      expect(frames % 1152).toBe(0);
      expect(bytes).toBeLessThan(2 * 1024 * 1024);
      expect(clip.levels.truePeakDb).toBeLessThan(-17);
      expect(Math.abs(clip.levels.lufs + 27)).toBeLessThan(1);
    }
  });

  it('installs the exact MP3s and retains editable notes, MIDI, stems and separate masters', () => {
    const base = 'assets-src/spec007/audio/';
    for (const row of rows) {
      const clip = mix.clips.find(c => c.id === row.id)!;
      expect(row.target).toBe('public/' + clip.path);
      expect(hash(row.target)).toBe(clip.sha256);
      expect(hash(row.export)).toBe(clip.sha256);
      expect(readFileSync(row.target).byteLength).toBe(clip.bytes);
      expect(row.source).toBe(base + clip.events);
      expect(row.master).toBe(base + clip.master);
      expect(row.midi).toBe(base + clip.midi);
      expect(hash(row.source)).toBe(clip.eventsSha256);
      expect(hash(row.master)).toBe(clip.masterSha256);
      expect(hash(row.midi)).toBe(clip.midiSha256);
      expect(clip.stems).toHaveLength(2);
      for (const stem of clip.stems) expect(hash(base + stem.file)).toBe(stem.sha256);
    }
    const w05 = rows.find(r => r.id === 'spec007:MUSIC-W05-pie')!;
    expect(hash(w05.target)).toBe('cb53d55a159d48f9fe8419d427b7ceba36123125aa77e9eae712315f5a1fdbcf');
  });
});

const endings = { 'long-road': 'spec007:EW-E1', living: 'spec007:EW-E2',
  'two-worlds': 'spec007:EW-E3', closure: 'spec007:EW-E4' } as const;
const slug = (path: string) => path.split('/').pop()!.replace('.mp3', '');

describe('Wilderness score · Highways to the harbor', () => {
  const plans = inventory.assets.filter(row => row.task === 'T190' && row.part === 2);

  it('covers W17–W24 once and gives each ending one cue that stops', () => {
    expect(plans).toHaveLength(8);
    expect(second.map(c => c.id)).toEqual(plans.map(r => r.id));
    expect(second.filter(c => c.event === 'room').flatMap(c => c.roomIds).sort()).toEqual(
      Array.from({ length: 8 }, (_, i) => 'spec007:W' + (17 + i)));
    const finales = second.filter(c => c.event !== 'room');
    expect(Object.fromEntries(finales.map(c => [slug(c.path), c.event]))).toEqual(endings);
    for (const cue of finales) expect(cue.roomIds).toEqual(['spec007:W24']);
    for (const key of ['id', 'title', 'path', 'sha256', 'caption'] as const) {
      expect(new Set([...cues, ...second].map(c => c[key])).size).toBe(16);
    }
    for (const { id, roomIds, title, runtime } of plans) {
      const { caption, bytes, frames, sha256, event, loop, levels } = mixTwo.clips.find(c => c.id === id)!;
      const expected: MusicCue = { id, title, caption, bytes, frames, sha256, roomIds, path: runtime, event, loop };
      expect(second.find(c => c.id === id)).toEqual(expected);
      expect(loop).toBe(event === 'room');
      expect(frames % 1152).toBe(0);
      expect(bytes).toBeLessThan(2 * 1024 * 1024);
      expect(levels.truePeakDb).toBeLessThan(-17);
      expect(Math.abs(levels.lufs + 27)).toBeLessThan(1);
    }
  });

  it('installs the exact MP3s with their editable sources and keeps the G3 lagoon suite', () => {
    const base = 'assets-src/spec007/audio/';
    for (const row of plans) {
      const clip = mixTwo.clips.find(c => c.id === row.id)!;
      expect(hash(row.target)).toBe(clip.sha256);
      expect(hash(row.export)).toBe(clip.sha256);
      expect(readFileSync(row.target).byteLength).toBe(clip.bytes);
      expect([row.source, row.master, row.midi]).toEqual([clip.events, clip.master, clip.midi].map(f => base + f));
      expect(hash(row.source)).toBe(clip.eventsSha256);
      expect(hash(row.master)).toBe(clip.masterSha256);
      expect(hash(row.midi)).toBe(clip.midiSha256);
      expect(clip.stems).toHaveLength(2);
      for (const stem of clip.stems) expect(hash(base + stem.file)).toBe(stem.sha256);
    }
    expect(hash('public/assets/spec007/audio/W21/small-lights.mp3'))
      .toBe('3d1691f66e6fa29e774bf0294baaf2255527ceb35766f49cd9eba500f241d585');
  });
});

/** Only the members the panel and player touch. Sound goes nowhere. */
class Fake extends EventTarget {
  dataset: Record<string, string> = {}; children: Fake[] = [];
  textContent = ''; hidden = false; disabled = false; className = ''; type = '';
  onclick: (() => void) | null = null;
  constructor(readonly tag = '') { super(); }
  setAttribute() { /* Labels are covered in the browser. */ }
  append(...nodes: Fake[]) { this.children.push(...nodes); }
  prepend(...nodes: Fake[]) { this.children.unshift(...nodes); }
  remove() { /* The host discards the panel. */ }
  focus() { /* No focus model here. */ }
}
function harbor() {
  const sources: { frames: number; loop: boolean; onended: (() => void) | null }[] = [];
  const read: string[] = [];
  const param = () => ({ value: 0, setTargetAtTime: () => undefined });
  const node = () => ({ connect: () => undefined, disconnect: () => undefined });
  vi.stubGlobal('AudioContext', class {
    state = 'running'; currentTime = 0; destination = {};
    resume() { return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { return { ...node(), gain: param() }; }
    createBufferSource() {
      const voice = { ...node(), buffer: { length: 0 }, loop: false, loopEnd: 0, onended: null, stop: () => undefined,
        start() { sources.push(Object.assign(voice, { frames: voice.buffer.length })); }, frames: 0 };
      return voice;
    }
    decodeAudioData(data: ArrayBuffer) {
      const cue = [...cues, ...second].find(c => c.bytes === data.byteLength && read.at(-1)!.endsWith(c.path))!;
      return Promise.resolve({ length: cue.frames, sampleRate: 48000, numberOfChannels: 2 });
    }
  });
  vi.stubGlobal('fetch', (url: string) => {
    read.push(url);
    return Promise.resolve(new Response(readFileSync('public/assets/' + url.split('/assets/')[1])));
  });
  const view = new EventTarget();
  const doc = Object.assign(new Fake(), { defaultView: view, activeElement: null, createElement: (tag: string) => new Fake(tag) });
  const settings = new Fake();
  const score = createExpeditionScore(doc as unknown as Document);
  const arrive = (room: string, verdict?: Parameters<typeof score.signed>[0]) =>
    score.arrive(settings as unknown as HTMLElement, 'spec007:' + room, verdict);
  score.applySettings({ musicVolume: 1, captions: true } as Parameters<typeof score.applySettings>[0]);
  arrive('W24');
  const panel = settings.children[0]!;
  const button = panel.children[2]!.children[0]!;
  const state = (value: string) => vi.waitFor(() => { expect(panel.dataset['state']).toBe(value); });
  return { score, arrive, panel, press: () => button.onclick!(), state, sources, read };
}

describe('Wilderness score · Choosing an ending', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('stays silent through a signature until the player presses Play', () => {
    const { score, panel, sources, read } = harbor();
    expect(panel.dataset['clip']).toBe('spec007:MUSIC-W24-soundings');
    for (const [key, verdict] of Object.entries(endings)) {
      score.signed(verdict);
      expect(panel.dataset).toEqual({ clip: 'spec007:MUSIC-W24-' + key, state: 'stopped' });
    }
    expect([sources, read]).toEqual([[], []]);
    score.dispose();
  });

  it('follows a playing score into the signed ending once, then lets it finish', async () => {
    const { score, panel, press, state, sources, read } = harbor();
    press();
    await state('playing');
    expect(sources.map(s => s.loop)).toEqual([true]);
    score.signed(null);
    expect(read).toHaveLength(1);
    score.signed('spec007:EW-E4');
    await state('playing');
    const closure = second.find(c => c.event === 'spec007:EW-E4')!;
    expect(panel.dataset['clip']).toBe(closure.id);
    expect(sources.map(s => [s.frames, s.loop])[1]).toEqual([closure.frames, false]);
    expect(panel.children[1]!.textContent).toBe('This piece plays once and then stops.');
    // Later fieldwork in the same room repeats the verdict. No restart.
    score.signed('spec007:EW-E4');
    expect([sources.length, read.length]).toEqual([2, 2]);
    sources[1]!.onended!();
    expect(panel.dataset['state']).toBe('stopped');
    score.dispose();
  });

  it('keeps the ending in the harbor and drops it for a new run', () => {
    const { score, arrive, panel } = harbor();
    arrive('W18', 'spec007:EW-E2');
    expect(panel.dataset['clip']).toBe('spec007:MUSIC-W17-rails');
    score.signed('spec007:EW-E2');
    expect(panel.dataset['clip']).toBe('spec007:MUSIC-W17-rails');
    arrive('W24', 'spec007:EW-E2');
    expect(panel.dataset['clip']).toBe('spec007:MUSIC-W24-living');
    arrive('W24', null);
    expect(panel.dataset['clip']).toBe('spec007:MUSIC-W24-soundings');
    arrive('W21');
    expect(panel.dataset['clip']).toBe('spec007:MUSIC-W21-small-lights');
    score.dispose();
  });
});
