// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { SaveValidator } from '../../src/services/save-validator';
import { flights, isFlight, openFlight, queueLetter, type Flight } from '../../src/domain/aviary';
import { findings, readings, type Aviary } from '../../src/state/aviary';
import type { CampaignState } from '../../src/state/types';
import reference from '../fixtures/spec002/lacp-wlan.json';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import room from '../../content/spec002/rooms/C08.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';

const sheet = reference.wlan;
function campaign(): CampaignState {
  const s = structuredClone(example as unknown as CampaignState);
  const run = s.episodes.spec002.activeRun;
  return { ...s, episodes: { ...s.episodes, spec002: { archivedRuns: [], activeRun: {
    ...run, roomId:room.id, safePositionId:room.id + '.entry', safeState:'safe-preparation',
    completedObjectiveIds:run.completedObjectiveIds.slice(0,2), choices:{ 'IC-B1':null,'IC-B2':null },
    issuedInventory:[], flags:{}, completedQuestIds:[], dialogueEffectIds:[], configurationRevision:1,
    journal:{ ...run.journal, mapRoomIds:run.journal.mapRoomIds.slice(0,9),
      evidence:run.journal.evidence.filter(e => e.roomId === 'spec002:C03'), assistance:[] },
  } } }, outcomeHistory:s.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}

function register(visit: ReturnType<typeof createGuestCityVisit>) {
  const station = visit.station();
  if (station?.kind !== 'aviary') throw new Error('Expected the Association Keeper');
  return station;
}
function testFlight(desk: Aviary, id: string) {
  expect(desk.choose(id)).toBe(true);
  for (const key of readings) expect(desk.read(key)).toBe(true);
  return desk.queue()!;
}

describe('DL09 · Beacons to the Perch desk', () => {
  it('uses T012 premises, complete registrations and distinct radio receivers', () => {
    expect(room.profileId).toBe(sheet.profile);
    expect(room.profile).toMatchObject({ station:sheet.station, desk:sheet.desk, beacons:sheet.beacons, sessions:sheet.registrations });
    expect([...flights].sort()).toEqual(sheet.cases.map(c => c.id).sort());
    for (const id of ['unknown','__proto__','toString','']) {
      expect(isFlight(id)).toBe(false);
      expect(() => openFlight(id as Flight)).toThrow('Unknown Aviary flight');
    }
  });
  for (const row of sheet.cases) {
    it('matches every air and wire observation · ' + row.id, () => {
      if (!isFlight(row.id)) throw new Error(row.id);
      const page = openFlight(row.id), trace = queueLetter(page), expected = row.expected;
      expect(page.register.map(entry => entry.key)).toEqual(row.associated);
      expect(Object.fromEntries(page.register.map(r => [r.key,r.admission]))).toEqual(row.admissions);
      expect(page).toMatchObject({ policyVid:row.policyVid, allowed:row.switchAllowed,
        association:expected.association, authorization:expected.authorization });
      expect(trace).toEqual({ ...{
        ack:expected.ack, admittedVid:expected.admittedVid, egress:expected.egress, receipt:expected.receipt, finding:expected.finding },
        air:expected.air ? sheet.airFrames[expected.air as keyof typeof sheet.airFrames] : null,
        uplink:expected.uplink ? sheet.uplinkFrames[expected.uplink as keyof typeof sheet.uplinkFrames] : null });
    });
    it('requires three matching inspections, dispatch and the correct finding · ' + row.id, () => {
      const station = register(createGuestCityVisit(campaign()));
      for (let i = 0; i < 7; i++) {
        expect(station.choose(row.id)).toBe(true);
        readings.forEach((key, j) => { if (i & (1 << j)) station.read(key); });
        expect(station.queue()).toBeNull();
        expect(station.file(row.expected.finding)?.ok).toBe(false);
      }
      expect(station.records()).toHaveLength(0);
      testFlight(station,row.id);
      for (const finding of [...Object.keys(findings),'','constructor']) {
        if (finding !== row.expected.finding) expect(station.file(finding)?.ok).toBe(false);
      }
      expect(station.records()).toHaveLength(0);
      expect(station.file(row.expected.finding)?.ok).toBe(true);
      expect(station.file(row.expected.finding)?.ok).toBe(true);
      expect(station.records().map(r => r.id)).toEqual([row.id]);
    });
  }
  it('keeps reels independent and both exits open, with no story credit for a comparison', () => {
    const visit = createGuestCityVisit(campaign()), desk = register(visit);
    const wrong = testFlight(desk,'wrong-district');
    expect(wrong.ack).toBe(true);
    expect(desk.choose('no-association')).toBe(true);
    expect(desk.readAlready('register')).toBe(false);
    expect(desk.trace).toBeNull();
    expect(desk.file(wrong.finding)?.ok).toBe(false);
    expect(desk.choose('none')).toBe(false);
    for (const id of ['spec002:C06','spec002:C09']) {
      testFlight(desk,'west-delivery');
      expect(visit.walk(id)).toBe(true);
      expect(desk.choose('east-delivery')).toBe(false);
      expect(desk.read('policy')).toBe(false);
      expect(desk.hint(1)).toBeUndefined();
      expect(desk.queue()).toBeNull();
      expect(desk.file('local-delivery')).toBeNull();
      expect(visit.walk(room.id)).toBe(true);
      expect(register(visit)).toBe(desk);
    }
    expect(desk.missing()).toEqual(['no-association','wrong-district']);
    expect(desk.newHints).toHaveLength(0);
    testFlight(desk,'no-association');
    desk.file('station-unassociated');
    const next = register(createGuestCityVisit(visit.capture()));
    expect(next.page.id).toBe('wrong-district');
    expect(next.trace).toBeNull();
    expect(next.missing()).toEqual(['wrong-district']);
  });
  it('ignores stale, mismatched and partial reports on restore', () => {
    const visit = createGuestCityVisit(campaign()), desk = register(visit);
    testFlight(desk,'wrong-district');
    desk.file('wrong-wlan-mapping');
    const snapshot = visit.capture();
    const entry = snapshot.episodes.spec002.activeRun.journal.evidence.at(-1)!;
    for (const patch of [{stale:true,staleReason:'expired'},{observerId:'spec002:visitor'},{roomId:'spec002:C09'},
      {configurationRevision:2},{result:'local-delivery'},{fields:{...entry.fields,tag:20}},{fields:{ack:true}}]) {
      const broken = structuredClone(snapshot);
      Object.assign(broken.episodes.spec002.activeRun.journal.evidence.at(-1)!,patch);
      expect(register(createGuestCityVisit(broken)).records()).toEqual([]);
    }
  });
  it('restores six filed reports and their separate hints in the existing synthetic slot', async () => {
    const start = campaign(), visit = createGuestCityVisit(start), desk = register(visit);
    for (const row of sheet.cases) {
      testFlight(desk,row.id);
      for (const level of [1,1,2,3] as const) expect(desk.hint(level)).toBeTruthy();
      expect(desk.file(row.expected.finding)?.ok).toBe(true);
      desk.file(row.expected.finding);
    }
    expect(desk.newHints).toHaveLength(18);
    expect(desk.missing()).toEqual([]);
    const saved = visit.capture(), run = saved.episodes.spec002.activeRun;
    expect(run.journal.evidence.filter(e => e.roomId === room.id)).toHaveLength(6);
    expect(run.completedObjectiveIds).toEqual(start.episodes.spec002.activeRun.completedObjectiveIds);
    expect(run.choices).toEqual(start.episodes.spec002.activeRun.choices);
    expect(run.completedQuestIds).toEqual([]);
    expect(visit.prepareDispatch()).toBeNull();
    const raw=Buffer.from(JSON.stringify(saved));
    const checked=new SaveValidator([]).validateCampaignChoices(raw,{adventureId:saved.adventureId,...saved.episodes.spec002});
    expect(checked.ok?true:checked).toBe(true);
    const fixture=openTransferFixture(false,true), api=fixture.client(false);
    try {
      await api.getSession();
      const write=api.prepareSaveWrite({requestId:crypto.randomUUID(),mode:'manual',bodyBytes:raw,
        precondition:{header:'If-None-Match',value:'*'},confirmAdventureReplacement:false});
      if (!write.ok) throw new Error('Expected valid campaign bytes');
      expect((await api.putSave(write.request)).ok).toBe(true);
      const restored=await api.getSave();
      if (!restored.ok || !restored.snapshotJson) throw new Error('Missing stored flight sheets');
      const again=register(createGuestCityVisit(JSON.parse(restored.snapshotJson) as CampaignState));
      expect(again.records()).toEqual(desk.records());
      expect(again.hints).toEqual(desk.hints);
      expect(again.missing()).toEqual([]);
      expect(again.queue()).toBeNull();
    } finally { api.dispose(); await fixture.close(); }
  });
});
