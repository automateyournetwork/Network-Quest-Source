// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playLevelOneFromDirect } from '../../../src/app/level-two-access.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { CampaignState, CityRun } from '../../../src/state/types.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { preparePostern, preparePosternReturn } from '../../../src/state/wilderness/postern.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import { boundHall, move, restored } from '../hall-walk.ts';
import letter from '../../../docs/evidence/spec002/T100/letter.json';
import maximum from '../../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import records from '../../fixtures/spec007/T052/records.json';

const { span, courier, isolation, unfiled } = records as unknown as Record<keyof typeof records, CampaignState>;
const reader = createWildernessImageReader();
const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const ids = { runId: '00000056-0000-4000-8000-000000000003', segmentId: '00000056-0000-4000-8000-000000000004' };
const here = 'stable-exploration';
const activity = (s: WildernessSnapshot) => worldLocation(s)!.safeState;
const run = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!;
const city = (s: WildernessSnapshot | CampaignState) => s.episodes.spec002.activeRun;
const atCity = (s: WildernessSnapshot): WildernessSnapshot => ({ ...s, episodeId: 'spec002' });
const cross = (s: WildernessSnapshot) => preparePostern(s, activity(s), ids);
const back = (s: WildernessSnapshot) => preparePosternReturn(s, activity(s));
type Proposal = ReturnType<typeof cross | typeof back>;

function read(image: CampaignState | WildernessSnapshot) {
  const result = reader.read(Buffer.from(JSON.stringify(image)));
  if (result.status !== 'ready') throw Error(result.status === 'invalid' ? result.code + result.path : result.status);
  expect(result.canAutosave || result.canReplace).toBe(false);
  return result.snapshot as WildernessSnapshot;
}

function admitted(proposal: Proposal) {
  if (!proposal.ok) throw Error(proposal.message);
  expect(read(proposal.snapshot)).toEqual(proposal.snapshot);
  expect(Object.isFrozen(proposal.snapshot)).toBe(true);
  expect(Object.isFrozen(run(proposal.snapshot).activeSegment.journal.mapRoomIds)).toBe(true);
  const { roomId, safePositionId, safeState } = worldLocation(proposal.snapshot)!;
  expect(proposal.destination).toEqual({ roomId, safePositionId, activity: safeState });
  return proposal.snapshot;
}

function blocked(source: WildernessSnapshot, result: Proposal, reason: string) {
  expect(result).toMatchObject({ ok: false, reason, message: expect.stringMatching(/\S/) });
  expect(result.snapshot).toBe(source);
  expect(result).not.toHaveProperty('trip');
  expect(result).not.toHaveProperty('destination');
}

function adjust(source: WildernessSnapshot, edit: Partial<CityRun>): WildernessSnapshot {
  const { episodes } = source;
  return { ...source, episodes: { ...episodes, spec002: { ...episodes.spec002, activeRun: { ...city(source), ...edit } } } };
}

describe('T062 · current service and first expedition', () => {
  it.each([['IC-E1', span], ['IC-E2', courier]] as const)('binds %s to the actual lead without granting a proof', (kind, v2) => {
    const source = read(v2);
    const result = cross(source);
    const next = admitted(result);
    const current = city(v2);
    const leadId = current.journal.evidence.at(-1)!.id;
    const verdictId = current.choices['IC-B2']!.operationId;
    expect(result).toMatchObject({ trip: { origin: kind, runId: current.runId, verdictId, leadId, frame: letter.frame } });
    expect(next.episodeId).toBe('spec007');
    expect(run(next).origin).toEqual({ kind, sourceRunId: current.runId, verdictId, leadId });
    expect(run(next).activeSegment).toEqual(run(sample('postern')).activeSegment);
    if (kind === 'IC-E1') expect(next).toEqual(sample('postern'));
    else expect(city(next).choices['IC-B2']!.caveatIds).toContain('spec002:FACT-unavailable-span');
    expect(source.episodes.spec007.activeRun).toBeNull();
    const again = admitted(back(next));
    expect(again).toEqual({ ...source, episodes: { ...source.episodes, spec007: next.episodes.spec007 } });
    expect(admitted(preparePostern(again, here))).toEqual(next);
  });

  it('keeps the old O08 and debrief after an actual resend of the legacy maximum', () => {
    const v2 = maximum as unknown as CampaignState;
    const source = read(v2);
    blocked(source, cross(source), 'missing');
    const visit = restored(v2);
    expect(visit.postern().send()).toBe(true);
    expect(visit.postern().file()).toBe(false);
    const current = read(visit.capture());
    const again = admitted(back(admitted(cross(current))));
    expect(city(again)).toEqual(city(current));
    expect(city(again).completedObjectiveIds).toEqual(city(v2).completedObjectiveIds);
    expect(activity(again)).toBe('safe-continue');
    expect(again.episodes.spec001).toEqual(v2.episodes.spec001);
    expect(again.outcomeHistory).toEqual(v2.outcomeHistory);
  });

  it('distinguishes unfinished, sent and locked cases, even with earlier service', () => {
    const visit = boundHall('span-works');
    move(visit, 'C12');
    const unsigned = read(visit.capture()), pending = read(unfiled);
    blocked(unsigned, cross(unsigned), 'unsigned');
    blocked(pending, cross(pending), 'unfiled');
    const shutdown = read(isolation);
    const alone = read({ ...shutdown, outcomeHistory: shutdown.outcomeHistory.slice(1),
      episodes: { ...shutdown.episodes, spec002: { activeRun: city(shutdown), archivedRuns: [] } } });
    for (const source of [alone, shutdown]) blocked(source, cross(source), 'shutdown');
  });

  it('rechecks the real desk, Hall repair and transmitted data after an earlier successful check', () => {
    const source = structuredClone(read(span));
    admitted(cross(source));
    const away = read(adjust(source, { roomId: 'spec002:C11', safePositionId: 'spec002:C11.entry' }));
    blocked(away, cross(away), 'away');
    const run = city(source);
    const hall = run.journal.evidence.find(row => row.id === run.choices['IC-B2']!.evidenceIds[0])!;
    const lead = run.journal.evidence.at(-1)!;
    Object.assign(lead.fields, { frame: '00' });
    blocked(source, cross(source), 'missing');
    Object.assign(lead.fields, { frame: letter.frame });
    Object.assign(hall.fields, { repair: 'port-reassignment' });
    blocked(source, cross(source), 'invalid');
  });

  it('requires fresh identifiers and valid native images', () => {
    const source = read(courier);
    for (const first of [undefined, { ...ids, runId: 'invalid' }, { ...ids, runId: ids.segmentId },
      { ...ids, runId: source.adventureId.toUpperCase() }, { ...ids, segmentId: city(source).journal.evidence.at(-1)!.id }]) {
      blocked(source, preparePostern(source, here, first), 'identity');
    }
    const wrong = courier as unknown as WildernessSnapshot;
    blocked(wrong, preparePostern(wrong, here, ids), 'invalid');
    const altered = adjust(source, { safePositionId: 'spec002:C11.entry' });
    blocked(altered, cross(altered), 'invalid');
    const cycle = structuredClone(source);
    Object.assign(cycle, { broken: cycle });
    blocked(cycle, cross(cycle), 'invalid');
  });
});

describe('T062 · current door and existing expedition', () => {
  it.each(['active-encounter', 'room-transition', 'safe-continue', 'safe-preparation', 'pending-effect'] as const)(
    'rejects mismatched activity on both legs during %s', live => {
      const source = read(span), field = sample('postern');
      blocked(source, preparePostern(source, live, ids), 'unsafe');
      blocked(field, preparePosternReturn(field, live), 'unsafe');
    });

  it('checks the active episode and W01 before the return, including a city suspended elsewhere', () => {
    const field = sample('postern'), citySide = atCity(field), remote = sample('returned');
    blocked(citySide, back(citySide), 'outside');
    blocked(field, cross(field), 'away');
    blocked(remote, back(remote), 'outside');
    const away = read(adjust(field, { roomId: 'spec002:C11', safePositionId: 'spec002:C11.entry' }));
    expect(admitted(back(away))).toEqual(citySide);
    const direct = sample('minimum');
    blocked(direct, back(direct), 'unsigned');
  });

  it('cannot replace a later Level 1 start or invent a direct city marker to restore C12', () => {
    const earlier = read(playLevelOneFromDirect(span)!);
    const field = read({ ...earlier, episodeId: 'spec007', episodes: { ...earlier.episodes,
      spec007: { ...earlier.episodes.spec007, activeRun: run(sample('postern')) } } });
    blocked(field, back(field), 'anchor');
    expect(field.episodes.spec007.earlierEpisodeId).toBe('spec001');
    expect(field).not.toHaveProperty('entry');
  });

  it('checks filing and the actual frame again on return from an independent expedition', () => {
    for (const v2 of [unfiled, courier]) {
      const source = read(v2);
      const field = structuredClone(read({ ...source, episodeId: 'spec007', episodes: { ...source.episodes,
        spec007: { ...source.episodes.spec007, activeRun: run(sample('minimum')) } } }));
      if (v2 === unfiled) blocked(field, back(field), 'unfiled');
      else admitted(back(field));
      Object.assign(city(field).journal.evidence.at(-1)!.fields, { frame: '00' });
      blocked(field, back(field), 'missing');
    }
  });

  it.each(['returned', 'maximum'])('retains every signed segment, ally, caveat and outcome of %s', name => {
    const source = atCity(sample(name));
    const next = admitted(preparePostern(source, activity(source)));
    const current = run(source);
    const { journal } = current.activeSegment;
    const activeRun = { ...current, roomId: 'spec007:W01', safePositionId: 'spec007:W01.entry', safeState: here,
      activeSegment: { ...current.activeSegment, journal: { ...journal, mapRoomIds: [...journal.mapRoomIds, 'spec007:W01'] } } };
    expect(next).toEqual({ ...source, episodeId: 'spec007',
      episodes: { ...source.episodes, spec007: { ...source.episodes.spec007, activeRun } } });
    expect(admitted(cross(admitted(back(next))))).toEqual(next);
  });

  it.each(['archive', 'compact', 'postern', 'minimum'])('keeps %s while a later city replay changes the gate', name => {
    const shutdown = sample(name === 'compact' ? 'compact' : 'archive');
    const original = sample(name);
    const field = read({ ...shutdown, episodes: { ...shutdown.episodes,
      spec007: { ...shutdown.episodes.spec007, activeRun: run(original) } } });
    blocked(field, back(field), 'shutdown');
    // Start a fresh synthetic city run, retiring the shutdown with its full
    // history. The current courier's records have this new run identity.
    const { runId, journal, choices, achievementIds } = city(shutdown);
    const archivedRuns = [...shutdown.episodes.spec002.archivedRuns, { runId, journal, choices, achievementIds }];
    const activeRun: CityRun = JSON.parse(JSON.stringify(city(courier)).replaceAll(city(courier).runId, '00000067-0000-4000-8000-000000000001'));
    const source = read({ ...atCity(field), episodes: { ...field.episodes, spec002: { activeRun, archivedRuns } },
      outcomeHistory: [...field.outcomeHistory,
        { episodeId: 'spec002', runId: activeRun.runId, operationId: activeRun.choices['IC-B2']!.operationId }] });
    const proposal = cross(source);
    expect(proposal).toMatchObject({ ok: true, trip: { origin: 'IC-E2', runId: activeRun.runId } });
    const next = admitted(proposal);
    expect(run(next)).toEqual(run(original));
    expect(admitted(back(next))).toEqual(source);
  });
});
