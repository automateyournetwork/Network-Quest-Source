// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import visitors from '../../assets-src/spec002/asset-manifest.json';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { residents, companionEvidence, residentPage, meeting, turnCityPage } from '../../src/state/city-companions';
import { mothId, sealId } from '../../src/state/party-roster';
import type { CampaignState, CityRun } from '../../src/state/types';
import type { QuayLetter } from '../../src/state/quay';
import { SaveValidator } from '../../src/services/save-validator';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';

const original = example as unknown as CampaignState;
const old = original.episodes.spec002.activeRun;
const [first, second] = original.player.activeAllyIds as readonly string[];
const moth = residents.find(r => r.id === mothId)!;
const seal = residents.find(r => r.id === sealId)!;
type Visit = ReturnType<typeof createGuestCityVisit>;
const validator = new SaveValidator([]);

function start(roomId = 'spec002:C03'): CampaignState {
  const activeRun: CityRun = { ...old, roomId, safePositionId: roomId + '.entry',
    safeState: 'stable-exploration', completedObjectiveIds: old.completedObjectiveIds.slice(0, 2),
    configurationRevision: 1, choices: { 'IC-B1': null, 'IC-B2': null },
    flags: {}, completedQuestIds: [], issuedInventory: [], recruits: [], dialogueEffectIds: [],
    journal: { ...old.journal, mapRoomIds: old.journal.mapRoomIds.slice(0, 4), factIds: [],
      evidence: old.journal.evidence.filter(e => e.roomId === 'spec002:C03') } };
  return { ...original, episodes: { ...original.episodes, spec002: { archivedRuns: [], activeRun } },
    outcomeHistory: original.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}
function valid(state: CampaignState) {
  const authority = { adventureId: state.adventureId, ...state.episodes.spec002 };
  return validator.validateCampaignChoices(Buffer.from(JSON.stringify(state)), authority);
}

function enlistMoth(visit: Visit) {
  const { clerk } = visit.instruments, book = visit.companions();
  const id = mothId;
  expect(book.act({ kind: 'talk', id: sealId })).toBe(false);
  expect(book.act({ kind: 'talk', id })).toBe(true);
  expect(book.act({ kind: 'invite', id })).toBe(false);
  clerk.choose('station-move');
  clerk.turn(1);
  expect(book.act({ kind: 'invite', id })).toBe(false);
  clerk.turn(1);
  const solo = residentPage(visit.capture(), moth);
  expect(solo.evidence.move?.before).toContainEqual(expect.objectContaining({ portId: 'spec002:p2' }));
  expect(solo.compare).toBe(false);
  expect(book.act({ kind: 'invite', id })).toBe(true);
  expect(book.act({ kind: 'invite', id })).toBe(false);
  expect(book.act({ kind: 'bookmark', id })).toBe(false);
  expect(book.act({ kind: 'travel', id })).toBe(false);
  expect(book.act({ kind: 'rest', id: first! })).toBe(true);
  expect(book.act({ kind: 'travel', id })).toBe(true);
  expect(book.act({ kind: 'travel', id })).toBe(false);
  expect(book.act({ kind: 'bookmark', id })).toBe(true);
  expect(book.act({ kind: 'upgrade', id })).toBe(false);
  clerk.turn(1);
  expect(book.act({ kind: 'upgrade', id })).toBe(false);
  clerk.turn(1);
  expect(book.act({ kind: 'upgrade', id })).toBe(true);
  const page = residentPage(visit.capture(), moth);
  expect(page.evidence.bookmarked).toBe(true);
  expect(page.evidence.move).toEqual(solo.evidence.move);
  expect(page.compare).toBe(true);
  expect(page.member?.abilityIds).toEqual(['spec002:ABILITY-compare-rows']);
  expect(visit.capture().player.activeAllyIds).toEqual([second, id]);
  expect(valid(visit.capture())).toMatchObject({ ok: true });
}

function file(visit: Visit, name: QuayLetter) {
  const desk = visit.station();
  if (desk?.kind !== 'quay') throw new Error('Quay expected');
  if (desk.view.phase === 'filed') desk.reset();
  const peer = name === 'peer', transfer = name === 'alternate';
  expect(desk.load(name, transfer ? 'hit' : 'miss', '00:00:00:00:00:00')).toBe(true);
  if (!transfer) {
    expect(desk.ask('ff:ff:ff:ff:ff:ff', peer ? '192.0.2.20' : '192.0.2.1')).toBe(true);
    expect(desk.listen()).toBe(true);
  }
  expect(desk.stamp(peer ? '00:00:5e:00:53:0b' : '00:00:5e:00:53:01',
    peer ? '192.0.2.20' : transfer ? '203.0.113.42' : '198.51.100.7')).toBe(true);
  expect(desk.file(peer ? 'peer' : 'gateway')).toBe(true);
}

function enlistSeal(visit: Visit) {
  const book = visit.companions(), id = sealId;
  expect(book.act({ kind: 'talk', id })).toBe(true);
  expect(book.act({ kind: 'invite', id })).toBe(false);
  file(visit, 'peer');
  expect(book.act({ kind: 'invite', id })).toBe(false);
  file(visit, 'remote');
  const solo = residentPage(visit.capture(), seal);
  const marking = solo.evidence.mappings.at(-1)!;
  expect(marking.station.address).toBe('192.0.2.1');
  expect(marking.card.destinationIp).toBe('198.51.100.7');
  expect(book.act({ kind: 'invite', id })).toBe(true);
  expect(book.act({ kind: 'annotate', id, observationId: marking.e.id })).toBe(false);
  expect(book.act({ kind: 'rest', id: second! })).toBe(true);
  expect(book.act({ kind: 'travel', id })).toBe(true);
  expect(book.act({ kind: 'annotate', id, observationId: crypto.randomUUID() })).toBe(false);
  expect(book.act({ kind: 'annotate', id, observationId: marking.e.id })).toBe(true);
  expect(book.act({ kind: 'upgrade', id })).toBe(false);
  file(visit, 'alternate');
  expect(book.act({ kind: 'upgrade', id })).toBe(true);
  expect(book.act({ kind: 'upgrade', id })).toBe(false);
  const page = residentPage(visit.capture(), seal);
  expect(page.compare).toBe(true);
  expect(page.evidence.annotated).toEqual(marking);
  expect(page.member?.abilityIds).toEqual(['spec002:ABILITY-compare-neighbours']);
  expect(valid(visit.capture())).toMatchObject({ ok: true });
}

describe('T093 · the city compendium', () => {
  it('ties each local conversation to one manifest resident and one repeatable discovery', () => {
    const expected = visitors.assets.filter(asset => ['T111', 'T112', 'T113', 'T114'].includes(asset.batch))
      .map(asset => ['spec002:CHAR-' + asset.source.split('/').at(-2), asset.roomId]);
    expect(residents.map(person => [person.id, person.roomId])).toEqual(expected);
    expect(new Set(residents.map(meeting)).size).toBe(25);
    for (const person of residents) {
      const state = start(person.roomId), visit = createGuestCityVisit(state);
      const book = visit.companions();
      expect(book.read()?.episodes.spec002.activeRun.journal.factIds).toEqual([]);
      for (let repeat = 0; repeat < 2; repeat++) expect(book.act({ kind: 'talk', id: person.id })).toBe(true);
      const run = visit.capture().episodes.spec002.activeRun;
      expect(run.journal.factIds).toEqual([meeting(person)]);
      expect(run.journal.assistance).toEqual(state.episodes.spec002.activeRun.journal.assistance);
      expect(run.completedObjectiveIds).toEqual(state.episodes.spec002.activeRun.completedObjectiveIds);
      expect(run.recruits).toEqual([]);
    }
  });

  it('carries both allies across walks and an exact single-slot round trip, then retires only city assignments', async () => {
    const visit = createGuestCityVisit(start()), earlier = visit.companions();
    enlistMoth(visit);
    expect(visit.walk('spec002:C04')).toBe(true);
    expect(earlier.read()).toBeNull();
    expect(earlier.act({ kind: 'rest', id: mothId })).toBe(false);
    enlistSeal(visit);
    const data = visit.capture();
    expect(data.player.activeAllyIds).toEqual([mothId, sealId]);
    expect(data.player.recruits).toEqual(original.player.recruits);
    const fixture = openTransferFixture(false, true), api = fixture.client(false);
    try {
      expect((await api.getSession()).ok).toBe(true);
      const bytes = JSON.stringify(data);
      const prepared = api.prepareSaveWrite({ requestId: crypto.randomUUID(), mode: 'manual',
        precondition: { header: 'If-None-Match', value: '*' }, confirmAdventureReplacement: false, bodyBytes: Buffer.from(bytes) });
      if (!prepared.ok) throw new Error('Could not prepare city fixture');
      expect(await api.putSave(prepared.request)).toMatchObject({ ok: true });
      const restored = await api.getSave();
      if (!restored.ok || !restored.snapshotJson) throw new Error('Could not read city fixture');
      expect(restored.snapshotJson).toBe(bytes);
      const next = createGuestCityVisit(JSON.parse(restored.snapshotJson));
      expect(next.capture()).toEqual(data);
      expect(residentPage(next.capture(), seal).compare).toBe(true);
      const pages = next.companions();
      expect(pages.act({ kind: 'rest', id: sealId })).toBe(true);
      expect(pages.act({ kind: 'travel', id: first! })).toBe(true);
      // T075 dispatch seam. Supply the reviewed unrelated court, districts and
      // Canopy check. A valid dispatch is required before replay becomes available.
      expect(next.reviewReplay()).toBeNull();
      const marked = next.capture(), active = marked.episodes.spec002.activeRun;
      const withCourt = createGuestCityVisit({ ...marked, episodes: { ...marked.episodes, spec002: { archivedRuns: [], activeRun: {
        ...active, roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry', configurationRevision: 2,
        completedObjectiveIds: [...active.completedObjectiveIds, 'spec002:O04', 'spec002:O05'],
        journal: { ...active.journal, mapRoomIds: old.journal.mapRoomIds.slice(0,9),
          evidence: [...active.journal.evidence, ...old.journal.evidence.filter(e => e.roomId === 'spec002:C09').map(e => ({ ...e, attempt: active.attempt }))] },
      } } } });
      const dispatch = withCourt.reviewSignature('span-works', null)!;
      expect(dispatch.beginWarning() && dispatch.confirm()).toBe(true);
      const retired = withCourt.companions();
      const journal = withCourt.capture().episodes.spec002.activeRun.journal;
      const replay = withCourt.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      expect(retired.read()).toBeNull();
      expect(withCourt.capture().player.activeAllyIds).toEqual([first]);
      expect(withCourt.ledger.activeRun.recruits).toEqual([]);
      expect(withCourt.ledger.activeRun.journal.evidence).toEqual([]);
      expect(withCourt.ledger.activeRun.flags).toEqual({});
      expect(withCourt.ledger.archivedRuns.at(-1)?.journal).toEqual(journal);
      expect(residentPage(withCourt.capture(), seal)).toMatchObject({ historical: [1], met: false, compare: false });
      expect(valid(withCourt.capture())).toMatchObject({ ok: true });
    } finally { api.dispose(); await fixture.close(); }
  });

  it('rejects stale, truncated, invented, job and archived readings and guards mounted visits', () => {
    let current = true;
    const visit = createGuestCityVisit(start(), { auth: () => { throw new Error('Unused'); },
      accountBacked: () => false, current: () => current });
    enlistMoth(visit);
    const run = visit.capture().episodes.spec002.activeRun;
    const source = companionEvidence(run).move!.e;
    for (const e of [{ ...source, stale: true }, { ...source, fields: {} }, { ...source, stepId: 'other-vlan' },
      { ...source, fields: { ...source.fields, after: source.fields['before'] } }]) {
      expect(companionEvidence({ ...run, journal: { ...run.journal, evidence: [e] } }).move).toBeUndefined();
    }
    visit.instruments.clerk.retry();
    expect(residentPage(visit.capture(), moth).compare).toBe(false);
    const pages = visit.companions();
    expect(pages.act({ kind: 'bookmark', id: mothId })).toBe(false);
    expect(visit.walk('spec002:C04')).toBe(true);
    file(visit, 'peer');
    const state = visit.capture();
    const trial = state.episodes.spec002.activeRun;
    const slip = companionEvidence(trial).mappings[0]!.e;
    for (const fields of [{}, { ...slip.fields, cache: [] }, { ...slip.fields, jobId: 'spec002:Q02' },
      { ...slip.fields, destinationIp: '203.0.113.42' }]) {
      expect(companionEvidence({ ...trial, journal: { ...trial.journal, evidence: [{ ...slip, fields }] } }).mappings).toEqual([]);
    }
    expect(turnCityPage(state, { kind: 'travel', id: 'spec002:CHAR-recursive' })).toBeNull();
    current = false;
    expect(visit.companions().act({ kind: 'talk', id: sealId })).toBe(false);
  });

  it('keeps earlier city levels intact, even before this edition’s portrait meeting', () => {
    const state = start();
    const ledger = { ...state.episodes.spec002, activeRun: { ...state.episodes.spec002.activeRun, recruits: old.recruits } };
    const legacy = { ...state, episodes: { ...state.episodes, spec002: ledger } };
    expect(valid(legacy)).toMatchObject({ ok: true });
    const visit = createGuestCityVisit(legacy);
    expect(visit.capture()).toEqual(legacy);
    expect(residentPage(visit.capture(), moth)).toMatchObject({ met: false, member: { level: 2 }, invite: false, compare: false });
    expect(visit.companions().act({ kind: 'invite', id: mothId })).toBe(false);
  });
});
