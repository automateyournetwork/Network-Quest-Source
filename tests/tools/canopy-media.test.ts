// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { canopyMediaBudget } from '../../tools/measurement/canopy-media.ts';

const score = 'assets/spec002/audio/score/C01/arrival-in-iron.mp3';
const hall = 'assets/spec002/characters/recursive/hearing.webp';
const glb = 'assets/spec002/rooms/C09/canopy.glb';
const music = 'assets/spec002/audio/canopy/quiet-bell.mp3';
const file = (path: string) => ({ path, bytes: 100, gzipBytes: 60 });
const entry = { totalBytes: 500, files: [] };

describe('Canopy cold traffic and deferred media', () => {
  it('separates registered off-site music and renditions without dropping the city total', () => {
    const result = canopyMediaBudget([score, hall, glb, music].map(file), entry, []);
    expect(result).toEqual({
      allMediaBytes: 660, deferredBytes: 160, otherRoomFiles: [score, hall],
      otherRoomBytes: 160, cityMediaBytes: 820,
    });
  });

  it('counts shared media, bundled art and even an unassigned file in another score directory', () => {
    const files = ['assets/models/CH01.glb', 'assets/canopy-tree-abc.svg', 'assets/spec002/audio/score/C01/spare.mp3'];
    const result = canopyMediaBudget(files.map(file), entry, []);
    expect(result).toMatchObject({ allMediaBytes: 720, otherRoomBytes: 0, otherRoomFiles: [] });
  });

  it('counts cold and later requests even when their registered room differs', () => {
    const start = { totalBytes: 625, files: [{ path: score, bytes: 100 }, { path: music, bytes: 25 }] };
    const result = canopyMediaBudget([score, hall, music].map(file), start, [{ path: hall, bytes: 60 }]);
    expect(result).toMatchObject({ allMediaBytes: 760, deferredBytes: 135, otherRoomFiles: [] });
  });

  it('never subtracts duplicate delivery, ordinary files, API bytes or an oversized cold transfer', () => {
    const totalBytes = 15 * 2 ** 20 + 1;
    const start = { totalBytes, files: [{ path: glb, bytes: 60 }, { path: glb, bytes: 60 }] };
    const result = canopyMediaBudget([glb, score, 'guides/iron-city/cover.webp'].map(file), start, []);
    expect(result).toMatchObject({ allMediaBytes: totalBytes, deferredBytes: 0, otherRoomFiles: [score] });
  });
});
