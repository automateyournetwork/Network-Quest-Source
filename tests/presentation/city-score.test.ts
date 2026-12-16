// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scoreForRoom } from '../../src/presentation/city-score';
import canopy from '../../src/presentation/canopy-cues.json';
import stations from '../../src/presentation/city-score.json';
import score from '../../assets-src/spec002/audio/score.json';

const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

describe('Iron City music', () => {
  it('presents each of the eight registered cues once, retaining the Canopy player', () => {
    const register = JSON.parse(readFileSync(score.register, 'utf8'));
    const music = register.assets.filter((item: {kind: string}) => item.kind === 'music');
    expect(music).toHaveLength(8);
    expect(score.tracks).toHaveLength(8);
    expect(stations).toHaveLength(7);
    for (const key of ['assetId','roomId','captionId','midi','masterSha256','exportSha256'] as const) {
      expect(new Set(score.tracks.map(t=>t[key])).size).toBe(8);
    }
    for (const {assetId, roomId, source, master, export: web, title} of music) {
      const cue = score.tracks.find(t=>t.assetId === assetId)!;
      expect(cue).toMatchObject({roomId, title, source, master, export:web,
        trigger:'arrival', channel:'music', loop:true, rights:'score'});
      const entry = {assetId, text:cue.text, captionId:cue.captionId, label:title};
      expect(cue.text.trim()).not.toBe('');
      if (roomId === 'spec002:C09') {
        expect(scoreForRoom(roomId)).toBeUndefined();
        const recordings = canopy.filter(t=>t.channel === 'music');
        expect(recordings).toHaveLength(1);
        expect(recordings[0]).toMatchObject({...entry, loop:true});
        expect(web).toBe('public/assets/spec002/audio/canopy/' + recordings[0]!.file + '.mp3');
      } else {
        expect(scoreForRoom(roomId)).toEqual({...entry, roomId, exportPath:web});
        expect(web).toMatch(/^public\/assets\/spec002\/audio\/score\/C\d\d\/[a-z-]+\.mp3$/);
      }
      expect(hash(web)).toBe(cue.exportSha256);
      expect(hash(master)).toBe(cue.masterSha256);
      expect(hash(source)).toBe(cue.sourceSha256);
      expect(readFileSync(cue.midi).toString('ascii',0,4)).toBe('MThd');
      expect(cue.stems).toHaveLength(2);
      expect(cue.frames % 1152).toBe(0);
    }
  });

  it('waits for a mounted scored room and never treats a location outside that set as music', () => {
    for (const room of [null, '', 'spec001:R12', 'spec002:C02', 'spec002:C06', 'spec002:C08',
      'spec002:C12', 'spec002:C01.entry', 'C01', 'spec003:C01']) {
      expect(scoreForRoom(room)).toBeUndefined();
    }
  });
});
