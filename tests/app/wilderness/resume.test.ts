// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import { prepareEarlierLevel, prepareWildernessResume } from '../../../src/app/wilderness/entry.ts';
import { wildernessWayBack } from '../../../src/app/wilderness/resume.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { CityRun } from '../../../src/state/types.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { preparePosternReturn } from '../../../src/state/wilderness/postern.ts';
import { moveWilderness, previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import prior from '../../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import records from '../../fixtures/spec007/T052/records.json';

const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const active = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const atCity = (s: WildernessSnapshot): WildernessSnapshot => ({ ...s, episodeId: 'spec002' });
const reader = createWildernessImageReader();
const stable = 'stable-exploration';
type Proposal = ReturnType<typeof prepareWildernessResume>;
type Offer = Extract<Proposal, { ok: true }>['offer'];

function resume(source: WildernessSnapshot, offer?: Offer) {
  const before = JSON.stringify(source);
  const current = worldLocation(source)!;
  const result = prepareWildernessResume(source, current.safeState, offer);
  if (!result.ok) throw Error(result.message);
  const run = active(source);
  expect(result.snapshot).toEqual({ ...source, episodeId: 'spec007' });
  expect(result.destination).toEqual({ roomId: run.roomId, safePositionId: run.safePositionId, activity: run.safeState });
  expect(result.origin).toEqual(run.origin);
  expect(result.offer).toEqual({ adventureId: source.adventureId, runId: run.runId, segmentId: run.activeSegment.segmentId });
  expect(result.message).toContain(run.roomId.slice(-3));
  expect(result.city.message).toMatch(/\S/);
  expect(JSON.stringify(source)).toBe(before);
  for (const item of [result, result.city, result.offer, result.destination, result.snapshot, active(result.snapshot).activeSegment]) {
    expect(Object.isFrozen(item)).toBe(true);
  }
  const reread = reader.readNative(Buffer.from(JSON.stringify(result.snapshot)));
  expect(reread.status).toBe('ready');
  expect(reread.canReplace || reread.canAutosave).toBe(false);
  return result;
}

function refused(source: WildernessSnapshot, result: Proposal, reason: string) {
  expect(result).toMatchObject({ ok: false, reason, message: expect.stringMatching(/\S/) });
  expect(result.snapshot).toBe(source);
  expect(result).not.toHaveProperty('destination');
  expect(result).not.toHaveProperty('offer');
}

describe('T063 · the saved expedition at the title', () => {
  it.each([
    ['minimum', 'The Blank Atlas', 'waiting'], ['replayed', 'The Blank Atlas', 'waiting'],
    ['hearing', 'The Blank Atlas', 'waiting'], ['postern', 'The Spare Road', 'filed'],
    ['returned', 'The Last Courier', 'filed'], ['maximum', 'The Spare Road', 'filed'],
    ['archive', 'The Dead Letter (archived copy)', 'shutdown'], ['compact', 'The Dead Letter (supplied example)', 'shutdown'],
  ] as const)('preserves the complete %s record on a repeated selection', (name, route, status) => {
    const source = sample(name);
    const result = resume(source);
    expect(result.city.kind).toBe(status);
    const directions = wildernessWayBack(result.snapshot);
    if (source.episodes.spec007.entry) expect(directions).toMatch(/Play Level 1.*R01.*Play Level 2.*C01/);
    if (status === 'shutdown') expect(directions).toContain('IC-E3 seals the Postern');
    if (status === 'filed' && source.entry) {
      expect(directions).toMatch(/W01.*C12.*Play Level 1.*R12 to C01/);
      const lift = prepareEarlierLevel(source, stable, 'spec001', loadIntroductionContent().registry);
      if (!lift.ok) throw Error(lift.message);
      const again = resume(lift.snapshot);
      expect(again.city.message).toMatch(/handover is filed.*Resume earlier adventure for R01.*Walk from R12 to C01/);
      const door = again.destination.roomId === 'spec007:W01' ? again :
        moveWilderness(again.snapshot, stable, 'atlas', 'spec007:W01');
      if (!door.ok) throw Error(door.reason);
      expect(preparePosternReturn(door.snapshot, stable)).toMatchObject({ ok: false, reason: 'anchor' });
    }
    if (name === 'maximum') expect(directions).toBeNull();
    expect(result.message).toContain(route);
    expect(resume(structuredClone(source), result.offer).snapshot).toEqual(source);
  });

  it('resumes all 24 rooms after the direct start has re-anchored in Level 1', () => {
    const { registry } = loadIntroductionContent();
    const hearing = sample('hearing');
    for (let n = 1; n <= 24; n++) {
      const roomId = 'spec007:W' + String(n).padStart(2, '0');
      const visit = moveWilderness(hearing, stable, 'atlas', roomId);
      if (!visit.ok) throw Error(visit.reason);
      const earlier = prepareEarlierLevel(visit.snapshot, stable, 'spec001', registry);
      if (!earlier.ok) throw Error(earlier.message);
      expect(earlier.snapshot.episodeId).toBe('spec001');
      const result = resume(earlier.snapshot);
      expect(result.destination.roomId).toBe(roomId);
      expect(result.origin.kind).toBe('direct');
      expect(active(result.snapshot)).toEqual(active(visit.snapshot));
      expect(result.snapshot.episodes.spec007).not.toHaveProperty('entry');
      expect(wildernessWayBack(result.snapshot)).toContain('Resume earlier adventure for R01');
    }
  }, 15_000);

  it.each(['returned', 'hearing'])('keeps the preparation anchor of %s', name => {
    const s = sample(name);
    Object.assign(active(s), { safeState: 'safe-preparation' });
    const result = resume(name === 'returned' ? atCity(s) : s);
    expect(result.destination.activity).toBe('safe-preparation');
    expect(result.message).toContain('preparation');
  });

  it('resumes the signed debrief without duplicating a reward or replaying a choice', () => {
    const s = atCity(sample('maximum'));
    const result = resume(s);
    expect(result.destination).toMatchObject({ roomId: 'spec007:W24', activity: 'safe-continue' });
    expect(result.message).toContain('debrief');
    expect(result.snapshot.episodes.spec007.collection.itemIds).toEqual(s.episodes.spec007.collection.itemIds);
    expect(result.snapshot.outcomeHistory).toEqual(s.outcomeHistory);
  });

  it.each(['minimum', 'postern', 'archive', 'compact'])('keeps %s through shutdown and another city replay', name => {
    const shutdown = atCity(sample(name === 'compact' ? 'compact' : 'archive'));
    const original = active(sample(name));
    const source = { ...shutdown, episodes: { ...shutdown.episodes,
      spec007: { ...shutdown.episodes.spec007, activeRun: original } } };
    const closed = resume(source);
    expect(closed.city).toMatchObject({ kind: 'shutdown', verdict: 'IC-E3' });
    expect(closed.city.message).toContain('both directions');
    expect(preparePosternReturn(closed.snapshot, stable)).toMatchObject({ ok: false, reason: 'shutdown' });

    const city = source.episodes.spec002;
    const { runId, journal, choices, achievementIds } = city.activeRun;
    const archivedRuns = [...city.archivedRuns, { runId, journal, choices, achievementIds }];
    const courier = records.courier.episodes.spec002.activeRun;
    const activeRun: CityRun = JSON.parse(JSON.stringify(courier).replaceAll(courier.runId, '00000072-0000-4000-8000-000000000001'));
    const next: WildernessSnapshot = { ...source, episodes: { ...source.episodes, spec002: { activeRun, archivedRuns } },
      outcomeHistory: [...source.outcomeHistory,
        { episodeId: 'spec002', runId: activeRun.runId, operationId: activeRun.choices['IC-B2']!.operationId }] };
    refused(next, prepareWildernessResume(next, stable, closed.offer), 'changed');
    const opened = resume(next);
    expect(opened.city).toMatchObject({ kind: 'filed', verdict: 'IC-E2' });
    expect(opened.origin).toEqual(original.origin);
    expect(opened.message).toBe(closed.message);
  });

  it.each([['missing', prior], ['unfiled', records.unfiled]] as const)(
    'does not require a new city filing to resume an earlier direct expedition (%s)', (reason, record) => {
      const migrated = reader.read(Buffer.from(JSON.stringify(record)));
      if (migrated.status !== 'ready') throw Error(migrated.status);
      const s = migrated.snapshot as WildernessSnapshot;
      const field = { ...s, episodes: { ...s.episodes, spec007: { ...s.episodes.spec007, activeRun: active(sample('minimum')) } } };
      const result = resume(field);
      expect(result.city.kind).toBe(reason);
      expect(result.origin.kind).toBe('direct');
      expect(preparePosternReturn(result.snapshot, stable)).toMatchObject({ ok: false, reason });
    });
});

describe('T063 · title refusal preserves the source', () => {
  it('refuses an absent expedition, an older version, malformed anchors, broken dispatches and cycles', () => {
    const empty = sample('unstarted');
    refused(empty, prepareWildernessResume(empty, stable), 'unstarted');
    const wrong = prior as unknown as WildernessSnapshot;
    const moved = sample('minimum'), unsigned = sample('hearing'), changed = sample('archive'), cycle = sample('replayed');
    Object.assign(active(moved), { roomId: 'spec007:W02', safePositionId: 'spec007:W02.entry' });
    Object.assign(active(unsigned), { safeState: 'safe-continue' });
    Object.assign(active(changed).origin, { leadId: null });
    Object.assign(cycle, { broken: cycle });
    for (const s of [wrong, moved, unsigned, changed, cycle]) refused(s, prepareWildernessResume(s, stable), 'invalid');
  });

  it.each(['dialogue-transaction', 'room-transition', 'active-encounter', 'terminal-failure', 'pending-effect',
    'safe-continue', 'safe-preparation'] as const)('checks live %s against the current realm', activity => {
    const source = atCity(sample('returned'));
    Object.assign(active(source), { safeState: 'safe-preparation' });
    const { offer } = resume(source);
    refused(source, prepareWildernessResume(source, activity, offer), 'unsafe');
  });

  it('rejects a copied offer and detects journal changes without relying on caller object identity', () => {
    const source = sample('postern');
    const { offer, snapshot } = resume(source);
    refused(source, prepareWildernessResume(source, stable, { ...offer }), 'changed');
    Object.assign(active(source).activeSegment.journal, { personalNotes: 'A new field note.' });
    refused(source, prepareWildernessResume(source, stable, offer), 'changed');
    expect(active(snapshot).activeSegment.journal.personalNotes).toBe('');
    expect(active(resume(source).snapshot).activeSegment.journal.personalNotes).toBe('A new field note.');
  });

  it.each(['return', 'replay'] as const)('cannot revive a retired selection after %s', kind => {
    const source = sample('maximum');
    const { offer } = resume(source);
    const preview = previewWildernessReplay(source, 'safe-continue', kind);
    if (!preview.ok) throw Error(preview.reason);
    const next = preview.decide(source, 'safe-continue', { kind: 'confirm',
      operationId: '00000072-0000-4000-8000-000000000003', segmentId: '00000072-0000-4000-8000-000000000004',
      ...(kind === 'replay' && { runId: '00000072-0000-4000-8000-000000000005' }) });
    if (!next.ok) throw Error(next.reason);
    refused(next.snapshot, prepareWildernessResume(next.snapshot, stable, offer), 'changed');
    const current = resume(next.snapshot);
    expect(current.destination.roomId).toBe(kind === 'return' ? 'spec007:W09' : 'spec007:W01');
    expect(current.offer.segmentId).not.toBe(offer.segmentId);
  });
});
