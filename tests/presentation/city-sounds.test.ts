// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createAudioAdapter, type AudioCue } from '../../src/presentation/audio';
import { stationTracks } from '../../src/presentation/city-sounds';
import frozen from '../../assets-src/spec002/asset-manifest.json';
import sounds from '../../assets-src/spec002/audio/ambience-effects.json';
import station from '../../src/presentation/city-sounds.json';
import canopy from '../../src/presentation/canopy-cues.json';

const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

function desk() {
  const levels = new Map<string, number>();
  const create = vi.fn((cue: AudioCue) => ({
    play: async () => {}, pause() {}, listen: () => () => {}, dispose() { levels.delete(cue.id); },
    setVolume(v: number) { levels.set(cue.id, v); },
  }));
  const adapter = createAudioAdapter({
    backend: { userActivated: () => true, create }, maxCues: 10, maxVoices: 5, maxPendingPlays: 5,
    volumes: { music: .25, effects: .5, voice: .75 },
  });
  function present(id: string, channel: AudioCue['channel'], options: Partial<AudioCue> = {}) {
    return adapter.present({ id, channel, src: '/'+id+'.mp3', text: id, ...options });
  }
  const air = present('air','effects',{ loop:true, effectsGroup:'ambience' });
  const action = present('action','effects',{ effectsGroup:'action' });
  const music = present('music','music',{ loop:true });
  const voice = present('voice','voice');
  const earlier = present('earlier','effects');
  return { adapter, levels, create, air, action, music, voice, earlier, present };
}

describe('Iron City ambience and effects', () => {
  it('binds each T106 placement once with a discoverable text equivalent and reviewed source paths', () => {
    const allocation = frozen.assets.filter(a => a.batch === 'T123');
    expect(hash(sounds.register)).toBe(sounds.registerSha256);
    expect(allocation).toHaveLength(52);
    expect(station).toHaveLength(45);
    expect(sounds.tracks).toHaveLength(52);
    expect(sounds.tracks.filter(t => t.loop)).toHaveLength(12);
    for (const key of ['assetId', 'text', 'captionId', 'sourceSha256', 'masterSha256', 'exportSha256'] as const) {
      expect(new Set(sounds.tracks.map(t => t[key])).size).toBe(52);
    }
    for (const asset of allocation) {
      const { assetId, roomId, title, source, master, kind, use } = asset;
      const track = sounds.tracks.find(t => t.assetId === assetId)!;
      expect(track).toMatchObject({ roomId, title, source, master, use, kind, export: asset.export,
        channel:'effects', loop:kind === 'ambience', rights:'synthesis', hz:48_000, channels:2 });
      expect(track.text.trim()).toBeTruthy();
      if (track.loop) expect(track.frames % 1152).toBe(0);
      const shared = { assetId, text:track.text, captionId:track.captionId };
      if (roomId === 'spec002:C09') {
        const row = canopy.find(c => c.assetId === assetId)!;
        expect(row).toMatchObject({ ...shared, channel:'effects', loop:track.loop });
        expect(asset.export).toBe('public/assets/spec002/audio/canopy/'+row.file+'.mp3');
      } else {
        expect(stationTracks(roomId).filter(c => c.trigger === track.trigger)).toEqual([
          { ...shared, label:title, roomId, trigger:track.trigger, exportPath:asset.export },
        ]);
        expect(track.stems).toHaveLength(2);
        expect(track.decodedLevels.truePeakDb).toBeLessThanOrEqual(track.loop ? -27 : -15);
      }
      expect(hash(source)).toBe(track.sourceSha256);
      expect(hash(track.master)).toBe(track.masterSha256);
      expect(hash(asset.export)).toBe(track.exportSha256);
    }
  });

  it('keeps one entry track per station and leaves the Canopy and other episodes to their own players', () => {
    for (const other of [null,'','spec001:R12','spec002:C09','spec002:C07.entry','C07','spec003:C07']) {
      expect(stationTracks(other)).toEqual([]);
    }
    for (const room of new Set(station.map(c => c.roomId))) {
      const clips = stationTracks(room);
      expect(clips.filter(t => t.trigger === 'arrival')).toHaveLength(1);
      expect(clips).toHaveLength(room === 'spec002:C11' ? 5 : 4);
    }
  });

  it('combines two city levels with the existing Effects preference independently of music and speech', async () => {
    const f = desk();
    await Promise.all([f.air, f.action, f.music, f.voice, f.earlier].map(c => c.play()));
    f.adapter.setEffectsMix({ ambience:.8, action:.3 });
    expect(Object.fromEntries(f.levels)).toEqual({ air:.4, action:.15, music:.25, voice:.75, earlier:.5 });
    f.adapter.setEffectsMix({ ambience:0, action:.4 });
    expect(f.air.snapshot().status).toBe('muted');
    expect(Object.fromEntries(f.levels)).toEqual({ action:.2, music:.25, voice:.75, earlier:.5 });
    f.adapter.setEffectsMix({ ambience:1, action:0 });
    expect(f.action.snapshot().status).toBe('muted');
    expect(Object.fromEntries(f.levels)).toEqual({ music:.25, voice:.75, earlier:.5 });
    expect((await f.air.play()).status).toBe('playing');
    f.adapter.setVolumes({ music:0, effects:0, voice:.5 });
    expect(Object.fromEntries(f.levels)).toEqual({ voice:.5 });
    f.adapter.dispose();
    expect(f.levels.size).toBe(0);
  });

  it('prevents any source creation under a zero trim or master, even on replay', async () => {
    const f = desk();
    f.adapter.setEffectsMix({ ambience:0, action:0 });
    for (const c of [f.air,f.action]) expect((await c.play()).status).toBe('muted');
    f.adapter.setVolumes({ music:1, effects:0, voice:1 });
    f.adapter.setEffectsMix({ ambience:1, action:1 });
    for (const c of [f.air,f.action]) expect((await c.play()).status).toBe('muted');
    expect(f.create).not.toHaveBeenCalled();
    f.adapter.dispose();
  });

  it('rejects invalid or misrouted mixes and keeps the previous levels', async () => {
    const f = desk();
    await f.air.play();
    for (const n of [-.1, 2, NaN, Infinity]) {
      expect(() => f.adapter.setEffectsMix({ ambience:0, action:n })).toThrow(/mix/);
      expect(() => f.adapter.setEffectsMix({ ambience:n, action:0 })).toThrow(/mix/);
    }
    expect(() => f.present('wrong','voice',{ effectsGroup:'ambience' })).toThrow(/effects group/);
    expect(f.air.snapshot().volume).toBe(.5);
    expect(f.levels.get('air')).toBe(.5);
    f.adapter.dispose();
  });
});
