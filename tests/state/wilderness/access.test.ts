// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createIntroductionRuntime } from '../../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import { campaignRoomAccess, createWildernessAccess, type WildernessRights } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import type { TravelRequest, TravelSource } from '../../../src/state/wilderness/transition.ts';

const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const at = (snapshot: WildernessSnapshot) => ({ snapshot, activity: worldLocation(snapshot)!.safeState });
const first = { runId: '00000078-0000-4000-8000-000000000001', segmentId: '00000078-0000-4000-8000-000000000002' };
const start = { kind: 'start', first, registry: loadIntroductionContent().registry } as const;
const walk = (roomId: string) => ({ kind: 'walk', roomId } as const);
const atlas = (roomId: string) => ({ kind: 'atlas', roomId } as const);
const w = (n: number) => 'spec007:W' + String(n).padStart(2, '0');
const bytes = (value: unknown) => Buffer.from(JSON.stringify(value));
const level3 = { episode3: true };

// Preserve the actual W01–W03 observations, X2 loan, proof references,
// notebook and hint use from the direct-start contract example.
function freeRun(): WildernessSnapshot {
  const source = sample('minimum');
  const active = run(source);
  const { proofs, journal } = run(sample('hearing')).activeSegment;
  const subjects = ['spec007:O01', 'spec007:O02', 'spec007:X2', 'spec007:O03'];
  const activeSegment = { ...active.activeSegment,
    proofs: Object.fromEntries(Object.entries(proofs).filter(([key]) => subjects.includes(key))),
    journal: { ...journal, discoveryIds: [], mapRoomIds: [w(1), w(2), w(3)],
      evidence: journal.evidence.filter(row => subjects.includes(row.subjectId)) } };
  const activeRun = { ...active, roomId: w(3), safePositionId: w(3) + '.entry', activeSegment };
  return { ...source, episodes: { ...source.episodes, spec007: { ...source.episodes.spec007, activeRun } } };
}

function host(snapshot: WildernessSnapshot | null, rights: WildernessRights) {
  let live: TravelSource = snapshot ? at(snapshot) : { snapshot: null, activity: null, runtime: createIntroductionRuntime() };
  const access = createWildernessAccess(() => live, () => rights);
  function arrive(request: TravelRequest) {
    const pending = access.travel.begin(request);
    if (!pending.ok) throw Error(pending.message);
    expect(access.canRequestSave).toBe(false);
    const result = pending.finish(pending.destination);
    if (!result.ok) throw Error(result.message);
    live = at(result.snapshot);
    return result.snapshot;
  }
  return { access, arrive, update(next: WildernessRights) { rights = next; }, get current() { return live.snapshot; } };
}

describe('T078 · local room boundaries', () => {
  it('keeps all eight ownership combinations independent across the three catalogs', () => {
    for (let bits = 0; bits < 8; bits++) {
      const rights = { episode1: !!(bits & 1), episode2: !!(bits & 2), episode3: !!(bits & 4) };
      for (let n = 1; n <= 24; n++) {
        expect(campaignRoomAccess(w(n), rights)).toBe(n <= 3 || rights.episode3 ? 'play' : 'scenic');
      }
      for (const [room, flag] of [['spec001:R', rights.episode1], ['spec002:C', rights.episode2]] as const) {
        for (let n = 1; n <= 12; n++) {
          expect(campaignRoomAccess(room + String(n).padStart(2, '0'), rights)).toBe(n <= 3 || flag ? 'play' : 'scenic');
        }
      }
    }
  });

  it('requires an explicit current grant for a known paid room', () => {
    for (const rights of [null, undefined, {}, Object.create(level3), { episode3: 'true' }, { episode3: 1 }]) {
      expect(campaignRoomAccess(w(3), rights)).toBe('play');
      expect(campaignRoomAccess(w(4), rights)).toBe('scenic');
    }
    for (const wrong of ['__proto__', 'constructor', 'W01', 'spec001:W01', 'spec002:C13', w(0), w(25)]) {
      expect(campaignRoomAccess(wrong, level3)).toBe('unknown');
    }
    const live = at(sample('hearing'));
    const access = createWildernessAccess(() => live, () => { throw Error('unavailable'); });
    expect(access.play).toBeNull();
    expect(access.canRequestSave).toBe(false);
    expect(access.travel.begin(atlas(w(4)))).toMatchObject({ ok: false, reason: 'access' });
  });

  it.each([false, true])('allows a direct start and the three lessons with Level 3 ownership %s', paid => {
    const h = host(null, paid ? level3 : undefined);
    expect(h.access.play).toBeNull();
    for (const n of [1, 2, 3]) {
      const arrival = h.arrive(n === 1 ? start : walk(w(n)));
      expect(run(arrival).origin).toEqual({ kind: 'direct' });
      expect(h.access.play).toEqual({ roomId: w(n), objectiveId: 'spec007:O0' + n, bindingId: null,
        hasReplayAccess: paid, loanIds: n === 3 ? ['spec007:X2', 'spec007:X3'] : [] });
      expect(run(arrival).activeSegment.proofs).toEqual({});
      expect(h.access.canRequestSave).toBe(true);
    }
  });

  it('accepts actual X2 loan evidence through O03 with no earlier or paid room', () => {
    const source = freeRun();
    const h = host(source, null);
    expect(h.access.play?.loanIds).toContain('spec007:X2');
    const next = h.arrive(atlas(w(1)));
    const { proofs, journal, choices } = run(next).activeSegment;
    expect(journal.evidence.some(row => row.subjectId === 'spec007:X2' && row.route === 'loan')).toBe(true);
    expect(Object.keys(proofs)).toEqual(['spec007:O01', 'spec007:O02', 'spec007:X2', 'spec007:O03']);
    expect(choices).toEqual({ 'spec007:EW-B1': null, 'spec007:EW-B2': null });
    expect(next.episodes.spec001).toEqual(source.episodes.spec001);
    expect(next.episodes.spec002).toEqual(source.episodes.spec002);
  });
});

describe('T078 · the detached tour', () => {
  it.each([undefined, { episode1: true, episode2: true, episode3: false }])(
    'visits all 21 paid rooms without a single write under %j', rights => {
      const source = freeRun();
      const live = { ...at(source), dirtyGeneration: 8, slot: { revision: 5, image: JSON.stringify(sample('minimum')) } };
      const access = createWildernessAccess(() => live, () => rights);
      const before = bytes(live);
      expect(access.travel.begin(walk(w(4)))).toMatchObject({ ok: false, reason: 'access' });
      expect(access.travel.begin(atlas(w(4)))).toMatchObject({ ok: false, reason: 'undiscovered' });
      expect(access.visit(w(24))).toBe(false);
      expect(access.visit(w(3))).toBe(false);
      const route = [4, 5, 6, 8, 7, 8, 9, 10, 12, 11, 12, 13, 14, 16, 15, 17, 18, 24, 23, 22, 21, 20, 19];
      expect(new Set(route).size).toBe(21);
      for (const n of route) {
        expect(access.visit(w(n))).toBe(true);
        expect(access.scenic).toBe(w(n));
        expect(access.play).toBeNull();
        expect(access.canRequestSave).toBe(false);
        expect(live.snapshot).toBe(source);
        expect(bytes(live).equals(before)).toBe(true);
      }
      expect(access.visit(w(3))).toBe(false);
      expect(access.scenic).toBe(w(19));
      expect(access.travel.begin(atlas(w(1)))).toMatchObject({ ok: false, reason: 'access' });
      access.leave();
      expect(access.scenic).toBeNull();
      expect(access.play?.roomId).toBe(w(3));
      expect(bytes(live).equals(before)).toBe(true);
    });

  it('requires an explicit exit after gaining access and keeps O04 closed for real travel', () => {
    const h = host(freeRun(), null);
    expect(h.access.visit(w(4))).toBe(true);
    h.update(level3);
    expect(h.access.visit(w(5))).toBe(false);
    expect(h.access.play).toBeNull();
    expect(h.access.travel.begin(walk(w(4)))).toMatchObject({ ok: false, reason: 'access' });
    h.access.leave();
    h.arrive(walk(w(4)));
    expect(h.access.play?.loanIds).toEqual(['spec007:X1']);
    expect(h.access.travel.begin(walk(w(5)))).toMatchObject({ ok: false, reason: 'locked', message: expect.stringContaining('O04') });
    expect(h.access.visit(w(5))).toBe(false);
  });

  it('refuses malformed anchors and unsafe or pending visits', () => {
    const source = freeRun();
    const invalid = { ...source, episodes: { ...source.episodes, spec007: { ...source.episodes.spec007,
      activeRun: { ...run(source), safePositionId: w(9) + '.entry' } } } };
    for (const current of [{ ...at(source), activity: 'cutscene' as const }, at(invalid)]) {
      const access = createWildernessAccess(() => current, () => null);
      expect(access.visit(w(4))).toBe(false);
      expect(access.play).toBeNull();
      expect(access.canRequestSave).toBe(false);
    }
    const { access } = host(source, undefined);
    const pending = access.travel.begin(walk(w(1)));
    if (!pending.ok) throw Error(pending.message);
    expect(access.visit(w(4))).toBe(false);
    expect(access.canRequestSave).toBe(false);
    expect(pending.finish('cancelled')).toMatchObject({ ok: false, reason: 'cancelled' });
    expect(access.visit(w(4))).toBe(true);
  });

  it('rechecks a mutable ledger even when the outer object is frozen', () => {
    const source = Object.freeze(freeRun());
    const { access } = host(source, level3);
    expect(access.canRequestSave).toBe(true);
    Object.assign(run(source).activeSegment.proofs, { 'spec007:O09': 'no-observation' });
    expect(access.play).toBeNull();
    expect(access.canRequestSave).toBe(false);
  });
});

describe('T078 · changes to live rights', () => {
  it.each([['returned', 'spec007:EW-B1'], ['hearing', 'spec007:EW-B2']])(
    'revokes access to %s during an Atlas load and preserves the original location', (name, choice) => {
      const image = sample(name);
      const original = bytes(image);
      const h = host(image, level3);
      expect(h.access.play?.bindingId).toBe(choice);
      const pending = h.access.travel.begin(atlas(w(4)));
      if (!pending.ok) throw Error(pending.message);
      h.update({ episode1: true, episode2: true });
      const refused = pending.finish(pending.destination);
      expect(refused).toMatchObject({ ok: false, reason: 'access' });
      expect(refused.snapshot).toBe(image);
      expect(h.access.play).toBeNull();
      expect(h.access.canRequestSave).toBe(false);
      expect(h.access.travel.begin({ kind: 'resume' })).toMatchObject({ ok: false, reason: 'access' });
      expect(h.access.visit(run(image).roomId)).toBe(true);
      h.access.leave();
      expect(h.access.play).toBeNull();
      expect(bytes(h.current).equals(original)).toBe(true);
    });

  it('keeps every earlier-realm loan after losing both earlier levels', () => {
    const source = sample('maximum');
    const h = host(source, { ...level3, episode1: true, episode2: true });
    const old = bytes([source.episodes.spec001, source.episodes.spec002, source.notebook, source.outcomeHistory]);
    h.update(level3);
    for (const [n, ids] of [[3, ['X2', 'X3']], [4, ['X1']], [6, ['X8']], [16, ['X5']]] as const) {
      const next = h.arrive(atlas(w(n)));
      expect(h.access.play?.loanIds).toEqual(ids.map(id => 'spec007:' + id));
      expect(h.access.canRequestSave).toBe(true);
      expect(bytes([next.episodes.spec001, next.episodes.spec002, next.notebook, next.outcomeHistory]).equals(old)).toBe(true);
      if (n === 4) {
        expect(h.access.visit('spec002:C05')).toBe(false);
        for (const stop of ['spec001:R06', 'spec001:R11', 'spec002:C06']) {
          expect(h.access.visit(stop)).toBe(true);
          expect(h.access.play).toBeNull();
          expect(h.access.canRequestSave).toBe(false);
          h.access.leave();
          expect(h.current).toBe(next);
        }
      }
    }
  });

  it('preserves a sealed Postern and offers the eligible desk as scenery after losing Level 2', () => {
    const closed = host(sample('archive'), level3);
    expect(closed.access.visit('spec002:C12')).toBe(false);
    expect(closed.access.travel.begin({ kind: 'return' })).toMatchObject({ ok: false, reason: 'shutdown' });
    const image = sample('postern');
    const h = host(image, level3);
    expect(h.access.travel.begin({ kind: 'return' })).toMatchObject({ ok: false, reason: 'access' });
    expect(h.access.visit('spec002:C12')).toBe(true);
    expect(h.access.canRequestSave).toBe(false);
    h.access.leave();
    expect(h.current).toBe(image);
    h.update({ ...level3, episode2: true });
    expect(h.arrive({ kind: 'return' }).episodeId).toBe('spec002');
    expect(h.access.play).toBeNull();
    expect(h.arrive({ kind: 'postern' }).episodeId).toBe('spec007');
  });
});
