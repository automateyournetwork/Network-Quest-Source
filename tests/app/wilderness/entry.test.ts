// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createIntroductionRuntime, startIntroduction } from '../../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import {
  prepareDeadLetter, prepareEarlierLevel, prepareWildernessResume, prepareWildernessStart, wildernessStart,
} from '../../../src/app/wilderness/entry.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { AuthenticatedAuth, RuntimeState, SaveSummary } from '../../../src/state/types.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { inspectDeadLetter, preparePosternReturn } from '../../../src/state/wilderness/postern.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import letter from '../../../docs/evidence/spec002/T100/letter.json';

const { registry } = loadIntroductionContent();
const reader = createWildernessImageReader();
const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const here = (s: WildernessSnapshot) => worldLocation(s)!.safeState;
const ids = (s: WildernessSnapshot) => ({ runId: run(s).runId, segmentId: run(s).activeSegment.segmentId });
const first = ids(sample('minimum'));
const direct = (runtime = createIntroductionRuntime()) => prepareWildernessStart(runtime, registry, first);
const earlier = (s: WildernessSnapshot, target: 'spec001' | 'spec002') => prepareEarlierLevel(s, here(s), target, registry);
type Proposal = ReturnType<typeof direct | typeof prepareEarlierLevel | typeof prepareDeadLetter | typeof prepareWildernessResume>;

function admitted<T extends Proposal>(result: T) {
  if (!result.ok) throw Error(result.message);
  const { snapshot, destination } = result;
  const checked = reader.readNative(Buffer.from(JSON.stringify(snapshot)));
  if (checked.status !== 'ready') throw Error(checked.status);
  expect(checked.canAutosave || checked.canReplace).toBe(false);
  expect(checked.snapshot).toEqual(snapshot);
  expect(Object.isFrozen(run(snapshot).activeSegment.journal)).toBe(true);
  const { roomId, safePositionId, safeState } = worldLocation(snapshot)!;
  expect(destination).toEqual({ roomId, safePositionId, activity: safeState });
  expect(result.origin).toEqual(run(snapshot).origin);
  return snapshot;
}

function declined(result: Proposal, reason: string, source: WildernessSnapshot | null = null) {
  expect(result).toMatchObject({ ok: false, reason, message: expect.stringMatching(/\S/) });
  expect(result.snapshot).toBe(source);
  expect(result).not.toHaveProperty('destination');
  expect(result).not.toHaveProperty('letter');
}

describe('T063 · a direct expedition from the title', () => {
  it('starts with the Blank Atlas, an unstamped example and no earlier progress', () => {
    const runtime = createIntroductionRuntime();
    const result = direct(runtime);
    const snapshot = admitted(result);
    expect(runtime).toEqual(createIntroductionRuntime());
    expect(wildernessStart.label).toBe('Start Level 3 · The Endless Wilderness');
    expect(wildernessStart.recap).toMatch(/without playing or buying/);
    expect(result).toMatchObject({ letter: { kind: 'example', frame: letter.frame }, message: expect.stringMatching(/unstamped/) });
    // Compare the complete T056 minimum after substituting only the two
    // fresh IDs from startIntroduction and its initial city run reference.
    const expected = sample('minimum');
    const { adventureId, episodes } = snapshot;
    expect(snapshot).toEqual({ ...expected, adventureId, episodes: { ...expected.episodes,
      spec001: { ...expected.episodes.spec001, attemptId: episodes.spec001.attemptId },
      spec002: { ...expected.episodes.spec002, activeRun: { ...expected.episodes.spec002.activeRun, runId: adventureId } },
    } });
    expect(admitted(direct()).adventureId).not.toBe(adventureId);
  });

  it('reserves the load or replace decision and leaves pending work intact', () => {
    const runtime = createIntroductionRuntime();
    const auth = { status: 'authenticated', provider: 'github', clientGeneration: 0 } as unknown as AuthenticatedAuth;
    const slot = { revision: 7, etag: '"save-7"', episodeId: 'spec002' } as unknown as SaveSummary;
    const occupied: RuntimeState = { ...runtime, auth, persistence: { ...runtime.persistence, knownSlot: slot } };
    declined(direct(occupied), 'occupied');
    expect(occupied.persistence.knownSlot).toBe(slot);
    declined(direct({ ...runtime, auth }), 'occupied');
    const empty = { ...runtime, auth, persistence: { ...runtime.persistence, knownSlot: null } };
    expect(admitted(direct(empty)).episodes.spec007.entry).toBe('direct');
    declined(direct(startIntroduction(runtime, registry)), 'occupied');
    declined(direct({ ...runtime, auth: { status: 'logout-pending', previous: auth, clientGeneration: auth.clientGeneration } }), 'busy');
    declined(direct({ ...runtime, persistence: { ...runtime.persistence, status: 'saving' } }), 'busy');
    declined(direct({ ...runtime, cityDecisionPending: true }), 'busy');
  });

  it('declines a missing starting room and colliding or malformed IDs', () => {
    const runtime = createIntroductionRuntime();
    declined(prepareWildernessStart(runtime, { ...registry, record: () => undefined }, first), 'unavailable');
    declined(prepareWildernessStart(runtime, registry, { ...first, runId: first.segmentId }), 'identity');
    declined(prepareWildernessStart(runtime, registry, { ...first, runId: 'bad' }), 'identity');
  });
});

describe('T063 · L2-12 applied to the three-realm campaign', () => {
  it.each(['minimum', 'hearing', 'replayed'])('starts either earlier level once from %s, preserving allies and history', name => {
    const source = sample(name);
    const before = JSON.stringify(source);
    const { entry: _direct, ...ledger } = source.episodes.spec007;
    const one = admitted(earlier(source, 'spec001'));
    expect(one).toEqual({ ...source, episodeId: 'spec001', player: { ...source.player, compendiumIds: ['spec001:COMPENDIUM-CH01'] },
      episodes: { ...source.episodes, spec007: ledger } });
    const two = admitted(earlier(source, 'spec002'));
    const city = source.episodes.spec002.activeRun;
    expect(two).toEqual({ ...source, episodeId: 'spec002', entry: 'direct', episodes: { ...source.episodes,
      spec002: { activeRun: { ...city, journal: { ...city.journal, mapRoomIds: ['spec002:C01'] } }, archivedRuns: [] },
      spec007: { ...ledger, earlierEpisodeId: 'spec002' },
    } });
    const resumed = admitted(prepareWildernessResume(two, here(two)));
    expect(run(resumed)).toEqual(run(source));
    const later = admitted(earlier(resumed, 'spec001'));
    expect(later).toEqual({ ...one, episodes: { ...one.episodes, spec002: two.episodes.spec002 } });
    expect(admitted(earlier(two, 'spec001'))).toEqual(later);
    for (const target of ['spec001', 'spec002'] as const) declined(earlier(later, target), 'earlier', later);
    declined(earlier(two, 'spec002'), 'earlier', two);
    expect(JSON.stringify(source)).toBe(before);
  });

  it('keeps the city and its original signed history on later Level 1 play', () => {
    const source = sample('returned');
    const one = admitted(earlier(source, 'spec001'));
    expect(one.episodes.spec002).toEqual(source.episodes.spec002);
    expect(one.outcomeHistory).toEqual(source.outcomeHistory);
    expect(one.episodes.spec007).toEqual({ ...source.episodes.spec007, earlierEpisodeId: 'spec001' });
    expect(one.entry).toBeUndefined();
    expect(one.player.activeAllyIds).toEqual(source.player.activeAllyIds);
    expect(run(admitted(prepareWildernessResume(one, here(one))))).toEqual(run(source));
  });

  it('keeps the old anchor through an unsafe change, an invalid image or an unavailable start', () => {
    const source = sample('hearing');
    declined(prepareEarlierLevel(source, 'active-encounter', 'spec001', registry), 'unsafe', source);
    declined(prepareEarlierLevel(source, here(source), 'spec001', { ...registry, record: () => undefined }), 'unavailable', source);
    declined(prepareEarlierLevel(source, here(source), 'spec001', { ...registry, safePosition: () => undefined }), 'unavailable', source);
    const broken = { ...source, episodes: { ...source.episodes, spec007: { ...source.episodes.spec007,
      activeRun: { ...run(source), safePositionId: 'spec007:W01.entry' } } } };
    declined(earlier(broken, 'spec002'), 'invalid', broken);
    const prior = sample('maximum');
    declined(earlier(prior, 'spec001'), 'earlier', prior);
    const empty = sample('unstarted');
    declined(earlier(empty, 'spec001'), 'earlier', empty);
  });
});

function beforeArchive(name: string) {
  const expected = sample(name);
  const ledger = expected.episodes.spec007;
  const source = { ...expected, episodeId: ledger.earlierEpisodeId,
    episodes: { ...expected.episodes, spec007: { ...ledger, activeRun: null } } };
  const offered = inspectDeadLetter(source);
  if (!offered.ok) throw Error(offered.message);
  return { source, expected, offered, first: ids(expected) };
}

describe('T063 · taking the Dead Letter at the title', () => {
  it.each([['archive', 'copy'], ['compact', 'example']] as const)('rechecks %s and supplies a labelled %s', (name, kind) => {
    const { source, offered, expected, first } = beforeArchive(name);
    const before = JSON.stringify(source);
    const result = prepareDeadLetter(source, here(source), offered, first);
    const next = admitted(result);
    expect(result).toMatchObject({ letter: { kind, frame: letter.frame }, message: expect.stringContaining(offered.message) });
    // T056's archive examples already contain field observations. Entry
    // must match their origins but begin with the unearned W01 segment.
    const empty = run(sample('minimum')).activeSegment;
    const activeRun = { ...run(expected), activeSegment: { ...empty, segmentId: first.segmentId } };
    expect(next).toEqual({ ...expected, episodes: { ...expected.episodes, spec007: { ...expected.episodes.spec007, activeRun } } });
    expect(JSON.stringify(source)).toBe(before);
    declined(prepareDeadLetter(next, here(next), offered, first), 'resume', next);
    expect(preparePosternReturn(next, here(next))).toMatchObject({ ok: false, reason: 'shutdown' });
  });

  it('uses current notes, refuses a changed offer, wrong adventure, duplicate ID and interrupted selection', () => {
    const { source, offered, first } = beforeArchive('archive');
    const current = { ...source, notebook: { ...source.notebook, personalNotes: 'A new observation' } };
    const image = admitted(prepareDeadLetter(current, here(current), offered, first));
    expect(image.notebook).toEqual(current.notebook);
    const wrong = { ...offered, adventureId: sample('minimum').adventureId };
    declined(prepareDeadLetter(source, here(source), wrong, first), 'case-changed', source);
    const malformed = { ...offered, adventureId: 17 } as unknown as typeof offered;
    declined(prepareDeadLetter(source, here(source), malformed, first), 'case-changed', source);
    declined(prepareDeadLetter(source, here(source), beforeArchive('compact').offered, first), 'case-changed', source);
    declined(prepareDeadLetter(source, here(source), offered, { ...first, runId: source.adventureId }), 'identity', source);
    declined(prepareDeadLetter(source, 'room-transition', offered, first), 'unsafe', source);
    const noArchive = sample('unstarted');
    declined(prepareDeadLetter(noArchive, here(noArchive), offered, first), 'no-shutdown', noArchive);
  });
});
