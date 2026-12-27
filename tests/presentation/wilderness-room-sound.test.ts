// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MusicCue } from '../../src/presentation/wilderness/music/player';
import { createEffectPlayer } from '../../src/presentation/wilderness/sound/effects';
import { crossed, observe } from '../../src/presentation/wilderness/sound/observations';
import type { RoomCue } from '../../src/presentation/wilderness/sound/room';

interface Row { id: string; task: string; part: number; class: string; event: string; roomId: string;
  source: string; master: string; export: string; target: string; runtime: string; reference?: { exportSha256: string } }
interface Clip extends RoomCue { master: string; masterSha256: string; sourceSha256: string;
  levels: { lufs: number; truePeakDb: number } }
const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const rows = json<{ assets: Row[] }>('assets-src/spec007/inventory.json').assets.filter(r => r.task === 'T191');
const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const folder = 'src/presentation/wilderness/sound/';
const parts = readdirSync(folder).flatMap(name => /^rooms-(\d)\.json$/.exec(name)?.[1] ?? []).map(Number);

describe('Room sound · installed parts', () => {
  it('starts with the Borderlands', () => { expect(parts).toContain(1); });

  it.each(parts)('part %i places every inventory row once', part => {
    const plan = rows.filter(r => r.part === part), cues = json<RoomCue[]>(folder + `rooms-${part}.json`);
    const { clips } = json<{ clips: Clip[] }>(`assets-src/spec007/audio/foley/mix-${part}.json`);
    expect(cues.map(c => c.id)).toEqual(plan.map(r => r.id));
    expect(cues).toHaveLength(26);
    for (const key of ['id', 'path', 'title', 'caption', 'sha256'] as const) expect(new Set(cues.map(c => c[key])).size).toBe(26);
    for (const [i, row] of plan.entries()) {
      const cue = cues[i]!, clip = clips[i]!, effect = row.class === 'effect';
      expect([cue.roomId, cue.group, cue.event, cue.path, cue.loop]).toEqual([row.roomId, row.class, row.event, row.runtime, !effect]);
      expect(hash(readFileSync(row.target))).toBe(cue.sha256);
      expect(hash(readFileSync(row.export))).toBe(cue.sha256);
      expect(readFileSync(row.target).byteLength).toBe(cue.bytes);
      expect(hash(readFileSync(row.master))).toBe(clip.masterSha256);
      expect(hash(readFileSync(row.source))).toBe(clip.sourceSha256);
      if (row.reference) expect(cue.sha256).toBe(row.reference.exportSha256);
      expect(cue.frames % 1152).toBe(0);
      expect(clip.levels.truePeakDb).toBeLessThan(effect ? -14 : -26);
      expect(!!cue.when).toBe(effect);
      // Nothing private may ride along into the game.
      expect(Object.keys(cue).filter(k => /master|source|export|level/i.test(k))).toEqual([]);
    }
  });
});

describe('Room sound · observations', () => {
  it('needs a new disclosed value', () => {
    expect(crossed({ key: 'sent', to: 'true' }, 'false', 'true')).toBe(true);
    expect(crossed({ key: 'sent', to: 'true' }, 'true', 'true')).toBe(false);
    expect(crossed({ key: 'sent', to: 'true' }, 'true', 'false')).toBe(false);
    expect(crossed({ key: 'phase', from: 'fences', to: 'quilt' }, 'cottage', 'quilt')).toBe(false);
    expect(crossed({ key: 'phase', from: 'fences', to: 'quilt' }, 'fences', 'quilt')).toBe(true);
  });
  it('counts upward only and ignores a cleared reading', () => {
    expect(crossed({ key: 'hellos', grows: true }, '3', '0')).toBe(false);
    expect(crossed({ key: 'hellos', grows: true }, '0', '1')).toBe(true);
    expect(crossed({ key: 'sends', grows: true }, undefined, '1')).toBe(true);
    expect(crossed({ key: 'pegs', changed: true }, 'a', undefined)).toBe(false);
    expect(crossed({ key: 'pegs', changed: true }, undefined, '')).toBe(false);
    expect(crossed({ key: 'pegs', changed: true }, 'a', 'b')).toBe(true);
  });

  it('treats arrival, a rebuilt room and later silence as history', () => {
    let notify = () => undefined as void;
    const closed = vi.fn();
    vi.stubGlobal('MutationObserver', class {
      constructor(run: () => void) { notify = run; }
      observe() { /* The test decides when a change is delivered. */ }
      disconnect() { closed(); }
    });
    const room = (dataset: Record<string, string>) => ({ localName: 'section', dataset });
    const stage = { children: [{ localName: 'header' }, room({ opened: 'true', sent: 'false' })] as unknown[] };
    const seen: boolean[][] = [];
    const stop = observe(stage as unknown as HTMLElement,
      [{ key: 'opened', to: 'true' }, { key: 'sent', to: 'true' }], m => { seen.push(m); });
    notify();
    expect(seen).toEqual([]);
    (stage.children[1] as { dataset: Record<string, string> }).dataset['sent'] = 'true';
    notify();
    notify();
    expect(seen).toEqual([[false, true]]);
    stage.children[1] = room({ opened: 'true', sent: 'true' });
    notify();
    stage.children[1] = room({ opened: 'false', sent: 'false' });
    notify();
    expect(seen).toHaveLength(1);
    stop();
    expect(closed).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});

/** Two short cues in memory. Sound goes nowhere. */
function bench() {
  const files = new Map<string, Uint8Array>();
  const cue = (name: string): MusicCue => {
    const data = new TextEncoder().encode(name);
    files.set(name, data);
    return { id: name, roomIds: [], title: name, caption: name + '.', path: name, event: name, loop: false,
      bytes: data.length, frames: 4800, sha256: hash(data) };
  };
  const started: { name: string; onended: (() => void) | null; stopped: boolean }[] = [];
  const contexts: { state: string }[] = [], held: (() => void)[] = [];
  const plan = { hold: false, frames: 4800 };
  vi.stubGlobal('AudioContext', class {
    state = 'running'; currentTime = 0; destination = {};
    constructor() { contexts.push(this); }
    resume() { return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { return { gain: { value: 0, setTargetAtTime: () => undefined }, connect: () => undefined, disconnect: () => undefined }; }
    createBufferSource() {
      const voice = { name: '', buffer: { name: '' }, onended: null as (() => void) | null, stopped: false,
        connect: () => undefined, disconnect: () => undefined, stop() { voice.stopped = true; },
        start() { voice.name = voice.buffer.name; started.push(voice); } };
      return voice;
    }
    async decodeAudioData(data: ArrayBuffer) {
      const name = new TextDecoder().decode(data), { frames } = plan;
      if (plan.hold) { plan.hold = false; await new Promise<void>(done => held.push(done)); }
      return { name, length: frames, sampleRate: 48000, numberOfChannels: 2 };
    }
  });
  const doc = { hidden: false }, states: string[] = [], heard: (string | undefined)[] = [];
  const player = createEffectPlayer(doc as Document, c => Promise.resolve(files.get(c.path)!.slice().buffer),
    s => { states.push(s); }, c => { heard.push(c?.id); });
  player.levelTo(1);
  return { cue, files, player, started, contexts, held, plan, doc, states, heard };
}

describe('Room sound · effects', () => {
  beforeEach(() => { vi.useRealTimers(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const settled = (player: ReturnType<typeof createEffectPlayer>, state: string) =>
    vi.waitFor(() => { expect(player.state).toBe(state); });

  it('plays one line of cues and lets a new observation replace it', async () => {
    const { cue, player, started, heard } = bench();
    const [a, b, c] = [cue('a'), cue('b'), cue('c')];
    player.open([a, b, c]);
    // Not ready yet. Missing its moment is better than sounding late.
    player.play([a]);
    await settled(player, 'ready');
    expect(started).toEqual([]);
    player.play([a, b]);
    expect(started.map(s => s.name)).toEqual(['a']);
    started[0]!.onended!();
    expect(started.map(s => s.name)).toEqual(['a', 'b']);
    player.play([c]);
    expect(started[1]!.stopped).toBe(true);
    started[1]!.onended!();
    expect(started.map(s => s.name)).toEqual(['a', 'b', 'c']);
    started[2]!.onended!();
    expect(heard).toEqual(['a', undefined, 'b', undefined, 'c', undefined]);
  });

  it('refuses changed bytes and an unexpected length', async () => {
    const { cue, files, player, plan, contexts } = bench();
    const a = cue('a');
    files.set('a', new TextEncoder().encode('b'));
    player.open([a]);
    await settled(player, 'unavailable');
    files.set('a', new TextEncoder().encode('a'));
    plan.frames = 4799;
    player.open([a]);
    await settled(player, 'unavailable');
    plan.frames = 4800;
    player.open([a]);
    await settled(player, 'ready');
    expect(contexts.map(c => c.state)).toEqual(['closed', 'closed', 'running']);
  });

  it('times out a stalled decode, recovers on Retry and drops the late result', async () => {
    vi.useFakeTimers();
    const { cue, player, plan, held, contexts, states } = bench();
    const a = cue('a');
    plan.hold = true;
    player.open([a]);
    await vi.waitFor(() => { expect(held).toHaveLength(1); });
    await vi.advanceTimersByTimeAsync(15000);
    expect(player.state).toBe('unavailable');
    player.open([a]);
    await vi.waitFor(() => { expect(player.state).toBe('ready'); });
    const count = states.length;
    held[0]!();
    await vi.advanceTimersByTimeAsync(20000);
    expect(states).toHaveLength(count);
    expect(contexts.map(c => c.state)).toEqual(['closed', 'running']);
  });

  it('loads nothing at zero, while hidden, for an empty room or after disposal', async () => {
    const { cue, player, contexts, doc, started } = bench();
    const a = cue('a');
    player.levelTo(0);
    player.open([a]);
    player.levelTo(Number.NaN);
    player.open([a]);
    player.levelTo(1);
    player.open([]);
    doc.hidden = true;
    player.open([a]);
    expect([contexts, player.state]).toEqual([[], 'off']);
    doc.hidden = false;
    player.open([a]);
    await settled(player, 'ready');
    player.dispose();
    player.open([a]);
    player.play([a]);
    expect([player.state, started, contexts.map(c => c.state)]).toEqual(['off', [], ['closed']]);
  });
});

describe('Room sound · credits', () => {
  it('keeps a separate notice for new cues', () => {
    const notice = readFileSync('assets-src/spec007/audio/foley/NOTICE.md', 'utf8');
    for (const part of parts) for (const row of rows.filter(r => r.part === part)) {
      expect(notice).toContain(row.roomId.slice(-3));
      if (!row.reference) expect(notice).toContain('`' + row.target.split('/').pop()!.replace('.mp3', '') + '`');
      expect(existsSync(row.source)).toBe(true);
    }
  });
});
