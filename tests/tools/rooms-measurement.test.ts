// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { entries, headings, quantiles, roomRecord } from '../../tools/measurement/rooms.ts';

describe('every-room measurement fixtures', () => {
  it('covers C01 to C12 once each with a heading', () => {
    expect(entries.map(([room]) => room)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const [room] of entries) expect(headings[room]).toBeTruthy();
  });

  it('builds the authored safe entry for each room with only the stated objectives', () => {
    for (const [room, completed] of entries) {
      const run = JSON.parse(roomRecord(room, completed)).episodes.spec002.activeRun;
      const id = 'spec002:C' + String(room).padStart(2, '0');
      expect(run.roomId).toBe(id);
      expect(run.safePositionId).toBe(id + '.entry');
      expect(run.completedObjectiveIds.length).toBeLessThanOrEqual(completed);
      if (room !== 11 && room !== 12) { expect(run.completedQuestIds).toEqual([]); expect(run.choices).toEqual({ 'IC-B1': null, 'IC-B2': null }); }
    }
  });

  it('reports nearest-rank quantiles and rejects nothing silently', () => {
    expect(quantiles([5, 1, 3, 2, 4])).toEqual({ count: 5, min: 1, median: 3, p95: 5, max: 5 });
    expect(quantiles([])).toEqual({ count: 0, min: null, median: null, p95: null, max: null });
  });
});
