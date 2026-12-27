// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MusicCue } from '../../../src/presentation/wilderness/music/player';
import type { PresentationSettings } from '../../../src/state/types';

// Sound that starts on Begin: the rules of the start, and a quiet, ducked, refusable player.
const world = { refuse: false, targets: [] as number[], contexts: 0 };
class Context {
  state = 'suspended'; currentTime = 0; destination = {}; readonly sampleRate: number;
  constructor({ sampleRate }: { sampleRate: number }) { this.sampleRate = sampleRate; world.contexts++; }
  resume() {
    // A browser that refuses never answers and the context stays suspended.
    if (world.refuse) return new Promise<void>(() => undefined);
    this.state = 'running';
    return Promise.resolve();
  }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createGain() { return { gain: { value: 0, setTargetAtTime: (v: number) => { world.targets.push(v); } }, connect: () => undefined, disconnect: () => undefined }; }
  createBufferSource() {
    return { buffer: null, loop: false, loopEnd: 0, onended: null, stop: () => undefined, connect: () => undefined, disconnect: () => undefined, start: () => undefined };
  }
  decodeAudioData() { return Promise.resolve({ length: 4800, sampleRate: 48000, numberOfChannels: 2 }); }
}
const cue: MusicCue = { id: 'a', roomIds: [], title: 'a', caption: 'a.', path: 'a', event: 'room', loop: true, bytes: 1,
  frames: 4800, sha256: createHash('sha256').update('a').digest('hex') };
const settings = (patch: Partial<PresentationSettings> = {}): PresentationSettings =>
  ({ musicVolume: 1, effectsVolume: 1, voiceVolume: 1, captions: true, reducedMotion: 'off', textScale: 1, ...patch });
const fake = (active: boolean | undefined, reduce = false) => ({ hidden: false, defaultView: {
  navigator: { userActivation: active === undefined ? undefined : { hasBeenActive: active } },
  matchMedia: () => ({ matches: reduce }), addEventListener: () => undefined } }) as unknown as Document;

beforeEach(() => {
  Object.assign(world, { refuse: false, targets: [], contexts: 0 });
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('OfflineAudioContext', Context);
  vi.useFakeTimers();
  vi.resetModules();
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('When sound may start by itself', () => {
  it('needs a click, a channel above zero and no request for a quiet page', async () => {
    const { mayStart, quietPage } = await import('../../../src/presentation/wilderness/sound/begin');
    expect(mayStart(fake(true), settings(), 1)).toBe(true);
    expect(mayStart(fake(false), settings(), 1)).toBe(false);
    expect(mayStart(fake(undefined), settings(), 1)).toBe(true);
    expect(mayStart(fake(true), settings(), 0)).toBe(false);
    expect(mayStart(fake(true), undefined, 1)).toBe(false);
    expect(mayStart({ ...fake(true), hidden: true } as Document, settings(), 1)).toBe(false);
    expect([quietPage(fake(true), settings({ reducedMotion: 'on' })), quietPage(fake(true, true), settings({ reducedMotion: 'off' })),
      quietPage(fake(true, true), settings({ reducedMotion: 'system' })), quietPage(fake(true, false), settings({ reducedMotion: 'system' }))])
      .toEqual([true, false, true, false]);
  });
});

describe('A score that Begin started', () => {
  async function page() {
    const { createMusicPlayer, quietLevel, duckedTo } = await import('../../../src/presentation/wilderness/music/player');
    const refused = vi.fn();
    const doc = Object.assign(new EventTarget(), { defaultView: new EventTarget(), hidden: false });
    const states: string[] = [];
    const player = createMusicPlayer(doc as unknown as Document, () => Promise.resolve(new TextEncoder().encode('a').buffer), (_c, s) => states.push(s), refused);
    player.levelTo(1);
    player.choose(cue);
    return { player, refused, states, quietLevel, duckedTo };
  }
  it('starts quietly, ducks under a voice and rises on the player\'s own level', async () => {
    const { player, quietLevel, duckedTo } = await page();
    player.play(0, true);
    await vi.waitFor(() => { expect(player.state).toBe('playing'); });
    expect(world.targets.at(-1)).toBe(quietLevel);
    expect(player.quiet).toBe(true);
    player.duck(true);
    expect(world.targets.at(-1)).toBeCloseTo(quietLevel * duckedTo);
    player.duck(false);
    expect(world.targets.at(-1)).toBe(quietLevel);
    player.levelTo(.8);
    expect(world.targets.at(-1)).toBe(.8);
    expect(player.quiet).toBe(false);
  });
  it('keeps a level the player set below the quiet level', async () => {
    const { player, quietLevel } = await page();
    player.levelTo(.1);
    player.play(0, true);
    await vi.waitFor(() => { expect(player.state).toBe('playing'); });
    expect([world.targets.at(-1), .1 < quietLevel]).toEqual([.1, true]);
  });
  it('plays a pressed Play at the full level', async () => {
    const { player } = await page();
    player.play(0, true);
    await vi.waitFor(() => { expect(player.state).toBe('playing'); });
    player.stop();
    player.play();
    await vi.waitFor(() => { expect(player.state).toBe('playing'); });
    expect(world.targets.at(-1)).toBe(1);
  });
  it('goes back to Play when the browser refuses, not to an error', async () => {
    world.refuse = true;
    const { player, refused, states } = await page();
    player.play(0, true);
    await vi.advanceTimersByTimeAsync(7000);
    expect([player.state, refused.mock.calls.length, states.includes('unavailable')]).toEqual(['stopped', 1, false]);
    // A press the player made that fails still offers Retry.
    player.play();
    await vi.advanceTimersByTimeAsync(7000);
    expect([player.state, refused.mock.calls.length]).toEqual(['unavailable', 1]);
  });
});
