// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playLevelOneFromDirect } from '../../../src/app/level-two-access.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { CampaignState, CityRunHistory } from '../../../src/state/types.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { inspectDeadLetter, preparePostern, preparePosternReturn } from '../../../src/state/wilderness/postern.ts';
import records from '../../fixtures/spec007/T052/records.json';

const { span, courier, isolation, unfiled } = records as unknown as Record<keyof typeof records, CampaignState>;
const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const reader = createWildernessImageReader();
const city = isolation.episodes.spec002;
const service = city.archivedRuns[0]!;
const compact = sample('compact').episodes.spec002.archivedRuns[0]!;
const active = city.activeRun;
const key = '00000069-0000-4000-8000-000000000001';

function migrated(old: CampaignState) {
  const read = reader.read(Buffer.from(JSON.stringify(old)));
  if (read.status !== 'ready') throw Error(read.status === 'invalid' ? read.code + read.path : read.status);
  return read.snapshot as WildernessSnapshot;
}

function shutdown(...archivedRuns: CityRunHistory[]) {
  return migrated({ ...isolation, episodes: { ...isolation.episodes, spec002: { ...city, archivedRuns } },
    outcomeHistory: [...archivedRuns, active].map(run => ({
      episodeId: 'spec002', runId: run.runId, operationId: run.choices['IC-B2']!.operationId,
    })) });
}

function offer(source: WildernessSnapshot) {
  const before = JSON.stringify(source);
  const result = inspectDeadLetter(source);
  if (!result.ok) throw Error(result.reason);
  expect(result.adventureId).toBe(source.adventureId);
  expect(result.snapshot).toEqual(source);
  expect(result.snapshot.episodes.spec007.activeRun).toBeNull();
  expect(result).not.toHaveProperty('trip');
  expect(result).not.toHaveProperty('destination');
  for (const value of [result, result.snapshot, result.origin, result.snapshot.episodes.spec002.archivedRuns]) {
    expect(Object.isFrozen(value)).toBe(true);
  }
  expect(inspectDeadLetter(source, result)).toEqual(result);
  expect(JSON.stringify(source)).toBe(before);
  return result;
}

function declined(source: WildernessSnapshot, reason: string, offered?: Parameters<typeof inspectDeadLetter>[1]) {
  const result = inspectDeadLetter(source, offered);
  expect(result).toMatchObject({ ok: false, reason, message: expect.stringMatching(/\S/) });
  expect(result.snapshot).toBe(source);
  expect(result).not.toHaveProperty('origin');
}

describe('T062 · the Postmistress’s archive', () => {
  it.each([['archive', service], ['compact', compact]] as const)('checks %s without making a crossing', (name, prior) => {
    const source = shutdown(prior);
    const result = offer(source);
    const field = sample(name);
    expect(result.origin).toEqual(field.episodes.spec007.activeRun!.origin);
    expect(result.message).toContain(name === 'archive' ? 'Archived copy' : 'Supplied example');
    expect(result.message).toContain('sealed');
    expect(preparePostern(source, active.safeState)).toMatchObject({ ok: false, reason: 'shutdown' });
    expect(preparePosternReturn(field, field.episodes.spec007.activeRun!.safeState))
      .toMatchObject({ ok: false, reason: 'shutdown' });
  });

  it('reads the archived service from the title even after a later Level 1 start', () => {
    const source = migrated(playLevelOneFromDirect(isolation)!);
    expect(source.episodeId).toBe('spec001');
    expect(offer(source).origin).toEqual(sample('archive').episodes.spec007.activeRun!.origin);
  });

  it('requires current shutdown, signed service history and a surviving Hall slip', () => {
    for (const source of [sample('unstarted'), ...[span, courier, unfiled].map(migrated)]) declined(source, 'no-shutdown');
    expect(active.completedObjectiveIds).toContain('spec002:O08');
    declined(shutdown(), 'no-archive');
    const stale = structuredClone(service);
    const slip = stale.journal.evidence.find(row => row.id === stale.choices['IC-B2']!.evidenceIds[0])!;
    Object.assign(slip, { stale: true, staleReason: 'earlier attempt' });
    declined(shutdown(stale), 'no-archive');
    const current = structuredClone(shutdown(service));
    Object.assign(current.episodes.spec002.activeRun.journal.evidence.at(-1)!, { stale: true, staleReason: 'earlier attempt' });
    declined(current, 'no-shutdown');
  });

  it('takes the latest eligible service even when an older receipt is more complete', () => {
    const { runId, journal, choices, achievementIds } = courier.episodes.spec002.activeRun;
    const later: CityRunHistory = JSON.parse(JSON.stringify({ runId, journal, choices, achievementIds }).replaceAll(runId, key));
    const copy = offer(shutdown(service, later));
    expect(copy.origin).toEqual({ kind: 'dead-letter', sourceRunId: key, verdictId: choices['IC-B2']!.operationId,
      shutdownRunId: active.runId, shutdownVerdictId: active.choices['IC-B2']!.operationId,
      letter: 'copy', leadId: journal.evidence.at(-1)!.id });
    const newer = { ...later, journal: { ...later.journal, evidence: later.journal.evidence.slice(0, -1) } };
    const changed = shutdown(service, newer);
    expect(offer(changed).origin).toEqual({ ...copy.origin, letter: 'example', leadId: null });
    declined(changed, 'case-changed', copy);
  });

  it('skips a retired shutdown even if it is the most recent ruling', () => {
    const { runId, journal, choices, achievementIds } = active;
    const prior: CityRunHistory = JSON.parse(JSON.stringify({ runId, journal, choices, achievementIds })
      .replaceAll('00000052-', '00000069-'));
    declined(shutdown(prior), 'no-archive');
    expect(offer(shutdown(service, prior)).origin).toEqual(sample('archive').episodes.spec007.activeRun!.origin);
  });

  it('rechecks the archive on selection and never promotes a substituted or stale frame', () => {
    const source = structuredClone(migrated(isolation));
    const copy = offer(source);
    const lead = source.episodes.spec002.archivedRuns[0]!.journal.evidence.at(-1)!;
    Object.assign(lead.fields, { frame: '00' });
    declined(source, 'case-changed', copy);
    expect(offer(source).origin).toEqual({ ...copy.origin, letter: 'example', leadId: null });
    expect(copy.snapshot.episodes.spec002.archivedRuns[0]!.journal.evidence.at(-1)!.fields['frame']).not.toBe('00');
    Object.assign(lead, { stale: true, staleReason: 'earlier attempt', fields: service.journal.evidence.at(-1)!.fields });
    expect(offer(source).origin).toMatchObject({ letter: 'example', leadId: null });
  });

  it('refuses an offer from another adventure, source, shutdown or verdict', () => {
    const source = shutdown(service);
    const checked = offer(source);
    declined({ ...source, adventureId: sample('unstarted').adventureId }, 'case-changed', checked);
    for (const field of ['sourceRunId', 'shutdownRunId', 'verdictId', 'shutdownVerdictId', 'leadId']) {
      declined(source, 'case-changed', { ...checked, origin: { ...checked.origin, [field]: key } });
    }
    const changedCase = { ...checked, adventureId: checked.adventureId.toUpperCase(),
      origin: { ...checked.origin, sourceRunId: checked.origin.sourceRunId.toUpperCase() } };
    expect(inspectDeadLetter(source, changedCase)).toEqual(checked);
    declined(shutdown(), 'no-archive', checked);
  });

  it('validates the whole campaign before offering an investigation or a resume', () => {
    const source = shutdown(service);
    const checked = offer(source);
    declined({ ...source, outcomeHistory: source.outcomeHistory.slice(1) }, 'invalid', checked);
    declined({ ...source, outcomeHistory: [...source.outcomeHistory].reverse() }, 'invalid');
    const field = sample('archive');
    Object.assign(field.episodes.spec007.activeRun!.origin, { shutdownRunId: key });
    declined(field, 'invalid');
    declined(isolation as unknown as WildernessSnapshot, 'invalid');
  });

  it.each(['minimum', 'postern', 'archive'])('keeps the original %s expedition after a shutdown', name => {
    const field = sample('archive');
    const prior = sample(name).episodes.spec007.activeRun!;
    const source = { ...field, episodes: { ...field.episodes, spec007: { ...field.episodes.spec007, activeRun: prior } } };
    const before = JSON.stringify(source);
    declined(source, 'resume');
    declined({ ...source, episodeId: 'spec002' }, 'resume');
    expect(JSON.stringify(source)).toBe(before);
  });
});
