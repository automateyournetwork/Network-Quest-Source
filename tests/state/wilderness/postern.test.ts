// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { enterPostern, returnPostern } from '../../../src/state/wilderness/postern.ts';
import { posternReading, signedHallReceipt } from '../../../src/state/postern.ts';
import type { CampaignState, CityRun } from '../../../src/state/types.ts';
import { boundHall, move, restored } from '../hall-walk.ts';
import maximum from '../../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import letter from '../../../docs/evidence/spec002/T100/letter.json';
import records from '../../fixtures/spec007/T052/records.json';

const { span, courier, unfiled, isolation } = records as unknown as Record<keyof typeof records, CampaignState>;
const compact = maximum as unknown as CampaignState;
const run = (source: CampaignState) => source.episodes.spec002.activeRun;
function change(source: CampaignState, fields: Partial<CityRun>): CampaignState {
  const { episodes } = source;
  return { ...source, episodes: { ...episodes, spec002: { ...episodes.spec002, activeRun: { ...run(source), ...fields } } } };
}
function cross(source: CampaignState) {
  const result = enterPostern(source);
  if (!result.ok) throw Error(result.message);
  return result.trip;
}

describe('G1 · Two-way Postern', () => {
  it('carries the C12 frame and returns to the original anchor without changing either realm', () => {
    for (const source of [span, courier]) {
      const before = JSON.stringify(source);
      const result = enterPostern(source, 'stable-exploration');
      if (!result.ok) throw Error(result.message);
      expect(result.destination).toEqual({ roomId: 'spec007:W01', safePositionId: 'spec007:W01.entry', activity: 'stable-exploration' });
      const active = run(source);
      expect(result.trip).toMatchObject({ adventureId: source.adventureId, runId: active.runId,
        leadId: active.journal.evidence.at(-1)!.id, frame: letter.frame, origin: source === span ? 'IC-E1' : 'IC-E2' });
      expect(returnPostern(source, result.trip, result.destination.roomId)).toEqual({ ok: true, destination: {
        roomId: active.roomId, safePositionId: active.safePositionId, activity: active.safeState,
      } });
      expect(returnPostern(source, result.trip, 'spec007:W05')).toMatchObject({ ok: false, reason: 'outside' });
      expect(JSON.stringify(source)).toBe(before);
    }
  });

  it('keeps the old O08 and permits a genuine new transmission without a duplicate filing', () => {
    const before = JSON.stringify(compact);
    expect(posternReading(run(compact))).toMatchObject({ kind: 'service', earned: true, lead: null });
    expect(enterPostern(compact)).toMatchObject({ ok: false, reason: 'missing' });
    const city = restored(compact);
    expect(city.postern().send()).toBe(true);
    expect(city.postern().file()).toBe(false);
    const next = city.capture(), trip = cross(next);
    expect(trip.frame).toBe(letter.frame);
    expect(returnPostern(next, trip)).toMatchObject({ ok: true, destination: { activity: 'safe-continue' } });
    expect(run(next).completedObjectiveIds).toEqual(run(compact).completedObjectiveIds);
    expect(JSON.stringify(compact)).toBe(before);
  });

  it('blocks a pending hearing, pending filing and a shutdown despite an earlier service case', () => {
    const unsigned = boundHall('span-works');
    move(unsigned, 'C12');
    expect(enterPostern(unsigned.capture())).toMatchObject({ ok: false, reason: 'unsigned' });
    expect(enterPostern(unfiled)).toMatchObject({ ok: false, reason: 'unfiled' });
    expect(returnPostern(unfiled, cross(courier))).toMatchObject({ ok: false, reason: 'unfiled' });
    expect(signedHallReceipt(isolation.episodes.spec002.archivedRuns[0]!)?.option).toBe('IC-E1');
    expect(enterPostern(isolation)).toMatchObject({ ok: false, reason: 'shutdown' });
    expect(returnPostern(isolation, cross(span))).toMatchObject({ ok: false, reason: 'shutdown' });
  });

  it('rejects mismatched activity, location, versions and trip substitutions', () => {
    const trip = cross(span);
    for (const location of ['safe-continue', 'room-transition', 'active-encounter'] as const) {
      expect(enterPostern(span, location).ok).toBe(false);
    }
    for (const source of [change(span, { safePositionId: 'spec002:C11.entry' }), change(span, { roomId: 'spec002:C11' }),
      change(span, { safeState: 'safe-preparation' }), { ...span, episodeId: 'spec001' } as const,
      { ...span, contentVersion: 'unknown' } as unknown as CampaignState]) {
      expect(enterPostern(source).ok).toBe(false);
      expect(returnPostern(source, trip).ok).toBe(false);
    }
    expect(returnPostern(courier, trip)).toMatchObject({ ok: false, reason: 'changed' });
    for (const key of Object.keys(trip)) {
      expect(returnPostern(span, { ...trip, [key]: 'altered' }), key).toMatchObject({ ok: false, reason: 'changed' });
    }
  });

  it('recomputes the current lead and Hall order on both legs', () => {
    const active = run(courier);
    const trip = cross(courier);
    const rejected = (source: CampaignState) => {
      expect(enterPostern(source).ok).toBe(false);
      expect(returnPostern(source, trip).ok).toBe(false);
    };
    const journal = active.journal;
    for (const id of [trip.hallReceiptId, trip.leadId]) {
      const receipt = journal.evidence.find(e => e.id === id)!;
      for (const edit of [
        { stale: true, staleReason: 'earlier attempt' }, { configurationRevision: receipt.configurationRevision + 1 },
        { observerId: 'spec002:other' }, { fields: { ...receipt.fields, runId: 'retired' } },
        { fields: { ...receipt.fields, dispatchId: 'stale' } },
        { fields: { ...receipt.fields, ...(id === trip.leadId ? { frame: '00' } : { repair: 'spare-jack' }) } },
      ]) {
        const evidence = journal.evidence.map(e => e === receipt ? { ...receipt, ...edit } : e);
        rejected(change(courier, { journal: { ...journal, evidence } }));
      }
    }
  });
});
