// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lastStep, readCanopy } from '../../src/state/canopy-reading';
import { canopyExchange } from '../../src/state/canopy-dialogue';
import { canopyRoom, spokenCue, stepCue } from '../../src/presentation/canopy-audio';
import cues from '../../src/presentation/canopy-cues.json';
import manifest from '../../assets-src/spec002/audio/canopy/manifest.json';

const exercises = ['span', 'root', 'crossed', 'vlan'] as const;
const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

describe('C09 sound', () => {
  it('binds the sixteen exports to their captions, credits and channels', () => {
    expect(manifest.room).toBe(canopyRoom);
    expect(cues).toHaveLength(16);
    for (const key of ['assetId', 'file', 'captionId'] as const) expect(new Set(cues.map(c => c[key])).size).toBe(16);
    expect(cues.filter(c => c.loop).map(c => c.file)).toEqual(['quiet-bell', 'viaduct']);
    expect(cues.filter(c => c.channel === 'effects' && !c.loop).map(c => c.file)).toEqual(
      ['catwalk', 'pin', 'loss', 'settled', 'probe', 'reply']);
    expect(manifest.tracks).toHaveLength(cues.length);
    for (const cue of cues) {
      const row = manifest.tracks.find(t => t.assetId === cue.assetId)!;
      expect(row).toMatchObject({ ...cue, room: canopyRoom, sampleRate: 48_000 });
      expect(row.export).toBe('public/assets/spec002/audio/canopy/' + cue.file + '.mp3');
      expect(hash(row.export)).toBe(row.sha256);
    }
  });
  it('uses both outage sequences and reserves the return bells for a matching confirmation', () => {
    for (const exercise of exercises) {
      for (let n = 0; n <= lastStep(exercise); n++) {
        const view = readCanopy(exercise, n, 4);
        const snapshot = structuredClone(view);
        const expected = exercise === 'span' || exercise === 'root'
          ? [null, 'loss', 'settled', 'probe', 'reply'][n] : null;
        expect(stepCue(n - 1, view)).toBe(expected);
        for (const previous of [n, n + 1, n - 2]) expect(stepCue(previous, view)).toBeNull();
        if (expected === 'reply') {
          expect(stepCue(n - 1, { ...view, confirmed: false })).toBeNull();
          expect(stepCue(n - 1, { ...view, traffic: null })).toBeNull();
        }
        expect(view).toEqual(snapshot);
      }
    }
  });
  it('performs only fixed words for the current speaker at all eighty port observations', () => {
    const heard = new Set<string>();
    let observations = 0;
    expect(spokenCue(null)).toBeUndefined();
    for (const exercise of exercises) {
      for (let n = 0; n <= lastStep(exercise); n++) {
        const view = readCanopy(exercise, n, 2);
        for (const { id } of view.leaves) {
          observations++;
          for (const line of canopyExchange(view, id)) {
            const actual = spokenCue(line);
            if (!actual) {
              expect(cues.some(c => c.captionId === line.id)).toBe(false);
              continue;
            }
            expect(line.fixed).toBe(true);
            expect(actual).toMatchObject({ text: line.text, speaker: line.speaker, channel: 'voice' });
            heard.add(actual.file);
            expect(spokenCue({ ...line, fixed: false })).toBeUndefined();
            expect(spokenCue({ ...line, id: line.id + '-changed' })).toBeUndefined();
            expect(spokenCue({ ...line, text: line.text + '!' })).toBeUndefined();
            expect(spokenCue({ ...line, speaker: line.speaker === 'tree' ? 'switchmaster' : 'tree' })).toBeUndefined();
          }
        }
      }
    }
    expect(observations).toBe(80);
    expect(heard.size).toBe(8);
    expect(heard).toEqual(new Set(cues.filter(c => c.channel === 'voice').map(c => c.file)));
  });
});
