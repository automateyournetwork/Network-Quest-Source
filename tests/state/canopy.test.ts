// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { lastStep, readCanopy } from '../../src/state/canopy-reading';
import type { CampaignState, CityRun } from '../../src/state/types';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';

const sample = example as unknown as CampaignState;
const run = sample.episodes.spec002.activeRun;
const proof = run.journal.evidence.find(e => e.roomId === 'spec002:C09')!;

function preparation(changes: Partial<CityRun> = {}): CampaignState {
  const activeRun: CityRun = {
    ...run, roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry',
    safeState: 'safe-preparation', configurationRevision: 2,
    completedObjectiveIds: run.completedObjectiveIds.slice(0, 5), issuedInventory: [], completedQuestIds: [],
    flags: {}, dialogueEffectIds: [], choices: { 'IC-B1': null, 'IC-B2': null },
    journal: { ...run.journal, evidence: run.journal.evidence.filter(e => e.roomId !== 'spec002:C11') },
    ...changes,
  };
  return { ...sample, episodes: { ...sample.episodes, spec002: { activeRun, archivedRuns: [] } },
    outcomeHistory: sample.outcomeHistory.filter(row => row.episodeId === 'spec001') };
}

it('does not offer a crew before O05 even with a matching reading and a complete rehearsal', () => {
  const initial = preparation({ completedObjectiveIds: run.completedObjectiveIds.slice(0, 4) });
  const city = createGuestCityVisit(initial);
  for (const exercise of ['span', 'root', 'crossed', 'vlan'] as const) {
    readCanopy(exercise, lastStep(exercise));
    readCanopy(exercise, 0, 2);
    expect(city.prepareDispatch()).toBeNull();
    expect(city.reviewSignature('span-works', null)).toBeNull();
    expect(city.reviewSignature('courier-escort', null)).toBeNull();
    expect(city.capture()).toEqual(initial);
  }
});

it.each([
  ['missing reading', null],
  ['earlier attempt', { ...proof, attempt: proof.attempt + 1 }],
  ['stale', { ...proof, stale: true, staleReason: 'Discarded attempt' }],
  ['old setup', { ...proof, configurationRevision: 1 }],
  ['wrong observer', { ...proof, observerId: 'spec002:Alder' }],
  ['probe only', { ...proof, stepId: 'probe-sent', result: 'probe-forwarded' }],
  ['carrier alone', { ...proof, fields: { rootCost: 8, returnReceived: false } }],
  ['different tree', { ...proof, fields: { rootCost: 4, returnReceived: true } }],
] as const)('requires current proof after O05 · %s', (_, reading) => {
  const initial = preparation({ journal: { ...run.journal, evidence: [
    ...run.journal.evidence.filter(e => e.roomId === 'spec002:C03'), ...(reading ? [reading] : []),
  ] } });
  const city = createGuestCityVisit(initial);
  expect(readCanopy('span', 4).confirmed).toBe(true);
  expect(city.prepareDispatch()).toEqual({ kind: 'retest' });
  expect(city.reviewSignature('span-works', null)).toBeNull();
  expect(city.reviewSignature('courier-escort', null)).toBeNull();
  expect(city.capture()).toEqual(initial);
});

for (const [choice, other, name, destination] of [
  ['span-works', 'courier-escort', 'Span Works', 'Root Court (C07)'],
  ['courier-escort', 'span-works', 'Courier Escort', 'Seal’s Quay (C04)'],
] as const) {
  it('preserves preparation on Back, then dispatches exactly once · ' + name, () => {
    const initial = preparation();
    const city = createGuestCityVisit(initial);
    expect(city.prepareDispatch()).toMatchObject({ kind: 'ready', assignments: [
      { option: 'span-works' }, { option: 'courier-escort' },
    ] });
    const previous = city.reviewSignature(other, null)!;
    expect(previous.beginWarning()).toBe(true);
    previous.cancel();
    expect(previous.confirm()).toBe(false);
    expect(city.capture()).toEqual(initial);

    const stale = city.reviewSignature(other, null)!;
    const warning = city.reviewSignature(choice, null)!;
    expect(warning.beginWarning()).toBe(true);
    expect(city.capture()).toEqual(initial);
    expect(warning.confirm()).toBe(true);
    expect(warning.confirm()).toBe(false);
    expect(stale.beginWarning()).toBe(false);
    expect(stale.confirm()).toBe(false);
    const signed = city.capture(), active = signed.episodes.spec002.activeRun;
    const signature = active.choices['IC-B1']!;
    expect(signature).toEqual({ option: choice, attempt: proof.attempt, evidenceIds: [proof.id],
      warningVersion: '1.0.0', operationId: expect.stringMatching(/^[a-f0-9-]{36}$/) });
    expect({ ...active, choices: initial.episodes.spec002.activeRun.choices }).toEqual(initial.episodes.spec002.activeRun);
    expect({ ...signed, episodes: { ...signed.episodes, spec002: initial.episodes.spec002 } }).toEqual(initial);

    const restored = createGuestCityVisit(signed);
    expect(restored.prepareDispatch()).toEqual({ kind: 'signed', job: expect.objectContaining({ option: choice, name, destination }) });
    expect(restored.reviewSignature(choice, null)).toBeNull();
    expect(restored.reviewSignature(other, null)).toBeNull();
    const restart = restored.reviewReplay()!;
    expect(restart.beginWarning()).toBe(true);
    restart.cancel();
    expect(restored.capture()).toEqual(signed);
    const replay = restored.reviewReplay()!;
    expect(replay.beginWarning()).toBe(true);
    expect(replay.confirm()).toBe(true);
    expect(restored.roomId).toBe('spec002:C01');
    expect(restored.prepareDispatch()).toBeNull();
    expect(restored.archivedRuns[0]?.choices['IC-B1']).toEqual(signature);
    expect(restored.capture().episodes.spec001).toEqual(initial.episodes.spec001);
  });
}
