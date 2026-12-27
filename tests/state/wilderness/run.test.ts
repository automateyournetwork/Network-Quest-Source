// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { moveWilderness, previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';

const reader = createWildernessImageReader();
const load = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const segment = (s: WildernessSnapshot) => run(s).activeSegment;
const id = (index: number) => 'a064cdef-0000-4000-8000-' + String(index).padStart(12, '0');
const back = (n = 1) => ({ kind: 'confirm', operationId: id(n), segmentId: id(n + 1) } as const);
const replay = { ...back(20), runId: id(22) };
const activity = (s: WildernessSnapshot) => worldLocation(s)!.safeState;
const retained = ['O01', 'O02', 'O03', 'O04', 'O05', 'O06', 'O07', 'O08', 'X1', 'X2', 'X3', 'X8'].map(id => 'spec007:' + id);
const walk = (s: WildernessSnapshot, room: string) => moveWilderness(s, activity(s), 'walk', 'spec007:' + room);
const atlas = (s: WildernessSnapshot, room: string) => moveWilderness(s, activity(s), 'atlas', 'spec007:' + room);

function read(source: WildernessSnapshot) {
  const result = reader.readNative(Buffer.from(JSON.stringify(source)));
  if (result.status !== 'ready') throw Error(result.status === 'invalid' ? result.code + result.path : result.status);
  expect(result.snapshot).toEqual(source);
  expect(result.canReplace || result.canAutosave).toBe(false);
  return result.snapshot;
}

function applied(result: ReturnType<typeof moveWilderness>) {
  if (!result.ok) throw Error(result.reason);
  return result.snapshot;
}

function preview(source: WildernessSnapshot, kind: 'return' | 'replay') {
  const proposal = previewWildernessReplay(source, activity(source), kind);
  if (!proposal.ok) throw Error(proposal.reason);
  return proposal;
}

function reset(source: WildernessSnapshot, kind: 'return' | 'replay', ids = kind === 'return' ? back() : replay) {
  const result = preview(source, kind).decide(source, activity(source), ids);
  return read(applied(result));
}

function preserved(before: WildernessSnapshot, after: WildernessSnapshot) {
  const { activeRun: _before, archivedRuns: _archivedBefore, ...prior } = before.episodes.spec007;
  const { activeRun: _after, archivedRuns: _archivedAfter, ...remaining } = after.episodes.spec007;
  expect(remaining).toEqual(prior);
  expect({ ...after, episodeId: before.episodeId, episodes: { ...after.episodes, spec007: before.episodes.spec007 } }).toEqual(before);
}

// A direct expedition remains in the history after the player starts earlier
// realms. Only the current service or shutdown changes the next dispatch.
function laterCity(name: string) {
  const earlier = load(name);
  const { entry: _entry, ...direct } = load('hearing').episodes.spec007;
  return read({ ...earlier, player: { ...earlier.player, activeAllyIds: [] },
    episodes: { ...earlier.episodes, spec007: { ...direct, earlierEpisodeId: 'spec002' } },
    outcomeHistory: earlier.outcomeHistory.filter(e => e.episodeId !== 'spec007') });
}

describe('T061 · the active location and the suspended ledgers', () => {
  it('selects only the active realm and never creates a run by moving', () => {
    const home = read(load('unstarted'));
    expect(worldLocation(home)).toMatchObject({ episodeId: 'spec001', roomId: 'spec001:R01',
      safePositionId: 'spec001:R01.entry', runId: null, segmentId: null });
    expect(walk(home, 'W01')).toMatchObject({ ok: false, reason: 'outside' });
    const city = read({ ...laterCity('postern'), episodeId: 'spec002' });
    expect(worldLocation(city)).toMatchObject({ episodeId: 'spec002', roomId: 'spec002:C12',
      runId: city.episodes.spec002.activeRun.runId, segmentId: null });
    expect(atlas(city, 'W01')).toMatchObject({ ok: false, reason: 'outside' });
    const returned = reset(city, 'return');
    expect(worldLocation(returned)).toEqual({ episodeId: 'spec007', roomId: 'spec007:W09',
      safePositionId: 'spec007:W09.entry', safeState: 'stable-exploration', runId: run(city).runId, segmentId: id(2) });
    preserved(city, returned);
  });

  it('records only the first visit, never a proof, shortcut, scope change or extra run', () => {
    const start = read(load('minimum'));
    expect(atlas(start, 'W02')).toMatchObject({ ok: false, reason: 'undiscovered' });
    expect(walk(start, 'W04')).toMatchObject({ ok: false, reason: 'no-road' });
    const second = applied(walk(start, 'W02'));
    const third = applied(walk(second, 'W03'));
    const bridge = applied(walk(third, 'W04'));
    expect(walk(bridge, 'W05')).toMatchObject({ ok: false, reason: 'locked' });
    const back = read(applied(atlas(bridge, 'W01')));
    expect(run(back)).toEqual({ ...run(start), activeSegment: { ...segment(start),
      journal: { ...segment(start).journal, mapRoomIds: ['spec007:W01', 'spec007:W02', 'spec007:W03', 'spec007:W04'] } } });
    expect(run(applied(walk(back, 'W02'))).activeSegment).toEqual(segment(back));
    expect(Object.isFrozen(segment(bridge).journal.mapRoomIds)).toBe(true);
    preserved(start, back);
  });

  it('walks every road both ways with the same accord, including an early harbor visit', () => {
    const initial = read(load('hearing'));
    const roads = ['01-02','01-03','02-03','03-04','04-05','05-06','05-07','06-08','07-08','08-09',
      '09-10','09-11','10-12','11-12','12-13','13-14','13-15','14-16','15-16','15-17','17-18',
      '17-19','19-20','20-21','20-22','21-22','22-23','23-24','18-24'];
    let current = initial;
    for (const road of roads) {
      const [from, to] = road.split('-').map(n => 'W' + n);
      current = applied(atlas(current, from!));
      current = applied(walk(current, to!));
      current = applied(walk(current, from!));
      expect(worldLocation(current)).toMatchObject({ roomId: 'spec007:' + from, safePositionId: 'spec007:' + from + '.entry' });
      expect(segment(current)).toEqual(segment(initial));
    }
    expect(read(applied(atlas(current, 'W24')))).toEqual(initial);
  });

  it('revisits a signed harbor without reopening the hearing or duplicating its outcome', () => {
    const initial = read(load('maximum'));
    expect(applied(atlas(initial, 'W24'))).toBe(initial);
    for (const path of ['W18', 'W23']) {
      const visit = read(applied(walk(applied(walk(initial, path)), 'W24')));
      expect(run(visit)).toEqual({ ...run(initial), safeState: 'stable-exploration' });
      preserved(initial, visit);
    }
  });

  it('does not trust a mutable input after a same-room Atlas no-op', () => {
    const mutable = load('maximum');
    expect(applied(atlas(mutable, 'W24'))).toBe(mutable);
    Object.assign(run(mutable), { safePositionId: 'spec007:W18.entry' });
    expect(walk(mutable, 'W18')).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it.each(['active-encounter', 'room-transition', 'terminal-failure', 'shutdown', 'pending-effect', 'safe-preparation'] as const)(
    'refuses a stale safe anchor during %s', activity => {
      const initial = read(load('maximum'));
      const result = moveWilderness(initial, activity, 'walk', 'spec007:W18');
      expect(result).toMatchObject({ ok: false, reason: 'unsafe' });
      expect(result.snapshot).toBe(initial);
      expect(previewWildernessReplay(initial, activity, 'return')).toMatchObject({ ok: false, reason: 'unsafe' });
    });

  it('will not repair an invalid anchor or a missing proof by moving or replaying', () => {
    const initial = load('maximum');
    for (const activeRun of [{ ...run(initial), safePositionId: 'spec007:W01.entry' },
      { ...run(initial), activeSegment: { ...segment(initial), proofs: {} } }]) {
      const invalid = { ...initial, episodes: { ...initial.episodes, spec007: { ...initial.episodes.spec007, activeRun } } };
      expect(walk(invalid, 'W18')).toMatchObject({ ok: false, reason: 'invalid' });
      expect(previewWildernessReplay(invalid, 'safe-continue', 'replay')).toMatchObject({ ok: false, reason: 'invalid' });
    }
  });
});

describe('T061 · retirement and replay', () => {
  it.each(['return', 'replay'] as const)('requires the first accord in this run for %s', kind => {
    for (const name of ['minimum', 'postern', 'replayed', 'compact', 'archive']) {
      const initial = read(load(name));
      expect(previewWildernessReplay(initial, activity(initial), kind)).toMatchObject({ ok: false, reason: 'unsigned' });
    }
  });

  it('returns twice, including from an unsigned segment, with the original proof references', () => {
    const initial = read(load('maximum'));
    const proposal = preview(initial, 'return');
    expect(proposal.origin).toEqual(run(initial).origin);
    expect(proposal.dispatch).toBe('preserved');
    expect([...proposal.retained].sort()).toEqual(retained);
    expect(proposal.retired).toHaveLength(20);
    expect(proposal.retired).toContain('spec007:O24');
    const first = reset(initial, 'return');
    const second = reset(first, 'return', back(3));
    for (const [prior, fresh] of [[initial, first], [first, second]] as const) {
      expect(run(fresh).runId).toBe(run(initial).runId);
      expect(run(fresh).origin).toEqual(run(initial).origin);
      expect(run(fresh).archivedSegments).toEqual([...run(prior).archivedSegments, segment(prior)]);
      expect(segment(fresh).return?.fromSegmentId).toBe(segment(prior).segmentId);
      expect(segment(fresh).proofs).toEqual(Object.fromEntries(retained.map(key => [key, segment(initial).proofs[key]])));
      expect(segment(fresh).choices).toEqual({ 'spec007:EW-B1': null, 'spec007:EW-B2': null });
      expect(segment(fresh).journal).toEqual({ ...segment(load('minimum')).journal, mapRoomIds: ['spec007:W09'] });
      expect(atlas(fresh, 'W24')).toMatchObject({ ok: false, reason: 'locked' });
      expect(atlas(fresh, 'W19')).toMatchObject({ ok: false, reason: 'locked' });
      preserved(prior, fresh);
    }
    const field = read(applied(atlas(second, 'W01')));
    expect(segment(field).journal.mapRoomIds).toEqual(['spec007:W09', 'spec007:W01']);
    expect(segment(field).proofs).toEqual(segment(second).proofs);
  });

  it('retains only earned early proofs, including a gap filled after the first return', async () => {
    const { exploration }: { exploration(): Iterable<{ name: string; image: WildernessSnapshot }> } =
      await import(new URL('../../../docs/evidence/spec007/review/early-routes.mjs', import.meta.url).href);
    const cases = new Map(Array.from(exploration(), item => [item.name, item.image]));
    for (const name of ['return-to-W09', 'fill-gap-after-W09']) {
      const initial = read(cases.get('unsigned/' + name)!);
      const expected = name === 'return-to-W09' ? ['O04', 'O08', 'X1'] : ['O02', 'O04', 'O08', 'X1'];
      const proposal = preview(initial, 'return');
      expect([...proposal.retained].sort()).toEqual(expected.map(id => 'spec007:' + id));
      expect(proposal.retired).toEqual([]);
      const fresh = reset(initial, 'return');
      expect(segment(fresh).proofs).toEqual(segment(initial).proofs);
      expect(segment(fresh).journal.evidence).toEqual([]);
      expect(run(fresh).archivedSegments.at(-1)).toEqual(segment(initial));
    }
  });

  it('retires the final segment of the actual run on W01 replay and keeps the entire collection', () => {
    const initial = reset(read(load('maximum')), 'return');
    const fresh = reset(initial, 'replay');
    expect(fresh.episodes.spec007.archivedRuns).toEqual([...initial.episodes.spec007.archivedRuns, run(initial)]);
    expect(run(fresh)).toEqual({ ...run(load('minimum')), runId: replay.runId, origin: run(initial).origin,
      replay: { operationId: replay.operationId, warningVersion: 1, fromRunId: run(initial).runId,
        fromSegmentId: segment(initial).segmentId, dispatch: 'eligible' },
      activeSegment: { ...segment(load('minimum')), segmentId: replay.segmentId } });
    expect(atlas(fresh, 'W09')).toMatchObject({ ok: false, reason: 'undiscovered' });
    expect(previewWildernessReplay(fresh, activity(fresh), 'return')).toMatchObject({ ok: false, reason: 'unsigned' });
    preserved(initial, fresh);
  });

  it.each(['postern', 'returned', 'archive', 'compact'])('recomputes %s only for full replay', name => {
    const initial = laterCity(name);
    const proposal = preview(initial, 'replay');
    expect(proposal.origin).toEqual(run(load(name)).origin);
    expect(proposal.dispatch).toBe('eligible');
    expect(proposal.retained).toEqual([]);
    expect(proposal.retired).toHaveLength(Object.keys(segment(initial).proofs).length);
    const again = reset(initial, 'replay');
    expect(run(again).origin).toEqual(proposal.origin);
    expect(run(reset(initial, 'return')).origin).toEqual({ kind: 'direct' });
    preserved(initial, again);
  });

  it('keeps direct entry and labels the old exercise historical without a new dispatch', () => {
    const initial = read(load('hearing'));
    const proposal = preview(initial, 'replay');
    expect(proposal).toMatchObject({ roomId: 'spec007:W01', dispatch: 'historical', origin: { kind: 'direct' } });
    const fresh = reset(initial, 'replay');
    expect(fresh.episodes.spec007.entry).toBe('direct');
    expect(run(fresh).replay?.dispatch).toBe('historical');
    preserved(initial, fresh);
  });

  it('rejects changed preparation, cancellation and invalid IDs without modifying either side', () => {
    const initial = read(load('maximum'));
    const proposal = preview(initial, 'return');
    const changed = applied(walk(initial, 'W18'));
    expect(proposal.decide(changed, activity(changed), back())).toMatchObject({ ok: false, reason: 'changed' });
    expect(proposal.decide(initial, 'active-encounter', back())).toMatchObject({ ok: false, reason: 'unsafe' });
    for (const confirm of [replay, { ...back(), segmentId: id(1).toUpperCase() },
      { ...back(), operationId: 'invalid' }, { ...back(), operationId: initial.adventureId.toUpperCase() },
      { ...back(), operationId: run(initial).archivedSegments[0]!.segmentId }]) {
      const result = proposal.decide(initial, activity(initial), confirm);
      expect(result).toMatchObject({ ok: false, reason: 'invalid-operation' });
      expect(result.snapshot).toBe(initial);
    }
    const full = preview(initial, 'replay');
    expect(full.decide(initial, activity(initial), back())).toMatchObject({ ok: false, reason: 'invalid-operation' });
    for (const preview of [proposal, full]) {
      const result = preview.decide(initial, activity(initial), { kind: 'cancel' });
      expect(result).toMatchObject({ ok: false, reason: 'cancelled' });
      expect(result.snapshot).toBe(initial);
      const late = preview.decide(initial, activity(initial), preview.kind === 'return' ? back() : replay);
      expect(late).toMatchObject({ ok: false, reason: 'cancelled' });
      expect(late.snapshot).toBe(initial);
    }
    expect(initial).toEqual(load('maximum'));
  });

  it.each(['return', 'replay'] as const)('does not restart on repeat delivery of %s', kind => {
    const initial = read(load('maximum'));
    const proposal = preview(initial, kind);
    const command = kind === 'return' ? back() : replay;
    const restarted = read(applied(proposal.decide(initial, activity(initial), command)));
    const later = applied(walk(restarted, kind === 'return' ? 'W10' : 'W02'));
    const repeated = proposal.decide(later, activity(later), command);
    expect(repeated.ok).toBe(true);
    expect(repeated.snapshot).toBe(later);
    expect(proposal.decide(later, activity(later), { ...command, operationId: id(33) }))
      .toMatchObject({ ok: false, reason: 'changed' });
  });
});
