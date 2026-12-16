// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { readings } from '../../src/state/aviary';
import { createSurvey } from '../../src/state/well-heard-stranger';
import { SaveValidator } from '../../src/services/save-validator';
import { isSetup, receive, register } from '../../src/domain/well-heard-stranger';
import type { CityObservation } from '../../src/state/exchange-journal';
import type { CampaignState } from '../../src/state/types';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import deck from '../fixtures/spec002/cross-realm.json';
import ticket from '../../content/spec002/quests/well-heard-stranger.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';

function campaign():CampaignState {
  const start = structuredClone(example as unknown as CampaignState);
  const run = start.episodes.spec002.activeRun;
  return { ...start, episodes:{ ...start.episodes, spec002:{ archivedRuns:[], activeRun:{
    ...run, roomId:ticket.aviary, safePositionId:ticket.aviary + '.entry', safeState:'safe-preparation',
    completedObjectiveIds:run.completedObjectiveIds.slice(0,2), choices:{ 'IC-B1':null,'IC-B2':null },
    issuedInventory:[], flags:{}, completedQuestIds:[], dialogueEffectIds:[], configurationRevision:1,
    journal:{ ...run.journal, mapRoomIds:run.journal.mapRoomIds.slice(0,9),
      evidence:run.journal.evidence.filter(e => e.roomId === 'spec002:C03'), assistance:[] },
  } } }, outcomeHistory:start.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}

const live = (visit:ReturnType<typeof createGuestCityVisit>) => {
  const desk = visit.station();
  if (desk?.kind !== 'aviary') throw Error('Expected C08');
  return desk;
};
const start = campaign().episodes.spec002.activeRun;
const snapshots = deck.X3.snapshots;
function exercise(id:string, records:CityObservation[] = []) {
  const radio = createSurvey(start,records,r => r === ticket.aviary);
  expect(radio.issue('local-station',id)).toBe(true);
  for (const action of [radio.inspect,radio.measure,radio.check,radio.send]) expect(action()).toBe(true);
  return records;
}

describe('X3 · A well-heard stranger', () => {
  it('binds the five independent T014 inputs and the four changes without shipping answer keys', () => {
    expect(ticket.profile).toBe(deck.X3.profile);
    expect(Object.keys(ticket.setups)).toEqual(snapshots.map(s => s.id));
    for (const s of snapshots) {
      const { id, expected:_, ...facts } = s;
      if (!isSetup(id)) throw Error(id);
      expect(ticket.setups[id]).toMatchObject(facts);
      expect(ticket.setups[id]).not.toHaveProperty('expected');
    }
    for (const c of deck.changes.filter(c => c.ticket === 'X3')) {
      if (!isSetup(c.after)) throw Error(c.after);
      expect(ticket.setups[c.after].change).toBe(c.reason);
    }
    for (const id of ['toString','constructor','__proto__','west-delivery','']) {
      expect(isSetup(id)).toBe(false);
      expect(() => register(id as 'mapped')).toThrow();
      expect(() => receive(id as 'mapped','a')).toThrow();
    }
  });
  for (const path of deck.optionalAccess.paths.filter(p => p.ticket === 'X3')) {
    it.each(snapshots)(path.mode + ' $id keeps air ACK, tag and receipt distinct', s => {
      let where = path.issueAt;
      const pending:CityObservation[] = [], completed:string[] = [];
      const radio = createSurvey(start,pending,room => where === room,q => completed.push(q));
      expect(radio.issue('bad',s.id)).toBe(false);
      expect(radio.issue(path.mode,s.id)).toBe(true);
      expect(radio.file(s.expected.ticket)).toBe(false);
      expect(radio.send() || radio.check() || radio.measure()).toBe(false);
      const [well,storm = well!] = path.l1Rooms;
      if (path.mode === 'guest-loan') {
        expect(radio.inspect()).toBe(false);
        where = storm;
        expect(radio.measure()).toBe(false);
      }
      where = well!;
      expect(radio.inspect()).toBe(true);
      expect(radio.inspect()).toBe(false);
      if (path.mode === 'guest-loan') {
        expect(radio.measure()).toBe(false);
        expect(radio.close()).toBe(false);
        expect(radio.issue('local-station','mapped')).toBe(false);
      }
      where = storm;
      expect(radio.measure()).toBe(true);
      expect(radio.measure()).toBe(false);
      const reading = deck.physicalReadings[s.physical as 'rf-boundary' | 'rf-blocked'];
      expect(radio.view?.meter).toMatchObject(reading.expected);
      if (!reading.expected.pass) {
        expect(radio.view?.meter).toMatchObject({ signalDbm:null, noiseDbm:null, snrDb:null });
      } else expect(radio.view?.meter).toMatchObject({ signalDbm:reading.signalDbm, noiseDbm:reading.noiseDbm });
      if (path.mode === 'guest-loan') expect(radio.check()).toBe(false);
      where = ticket.aviary;
      expect(radio.send()).toBe(false);
      expect(radio.check()).toBe(true);
      expect(radio.check()).toBe(false);
      const { association, ticket:verdict, ...expected } = s.expected;
      const row = snapshots.find(r => r.revision === s.registerRevision)!;
      expect(radio.view?.association).toMatchObject({ association, station:deck.X3.station, bssid:deck.X3.bssid,
        registerRevision:row.revision, registerTick:row.tick + 3 });
      expect(radio.file(verdict)).toBe(false);
      expect(radio.send()).toBe(true);
      expect(radio.send()).toBe(false);
      expect(radio.view?.report).toMatchObject(expected);
      for (const other of Object.keys(ticket.findings).filter(v => v !== verdict)) expect(radio.file(other)).toBe(false);
      expect(radio.file(verdict)).toBe(true);
      expect(radio.file(verdict)).toBe(false);
      expect(completed).toEqual(expected.receipt ? [ticket.id] : []);
      expect(pending.map(e => e.tick)).toEqual([0,1,2,3,4,5].map(t => s.tick+t));
      expect(pending.map(e => e.roomId)).toEqual([ticket.aviary,well,storm,ticket.aviary,ticket.aviary,ticket.aviary]);
      expect(pending.every(e => e.fields['issued'] === pending[0]!.id)).toBe(true);
      expect(radio.close()).toBe(true);
      expect(radio.history().every(e => e.stale && !!e.staleReason)).toBe(true);
      expect(radio.view).toBeNull();
    });
  }

  it.each(deck.changes.filter(c => c.ticket === 'X3'))('$before → $after retests both layers and keeps the original reason', c => {
    const pending:CityObservation[] = [], radio = createSurvey(start,pending,() => true);
    function take(id:string) {
      expect(radio.issue('local-station',id)).toBe(true);
      for (const action of [radio.inspect,radio.measure,radio.check,radio.send]) expect(action()).toBe(true);
    }
    take(c.before);
    const old = structuredClone(pending);
    take(c.after);
    expect(radio.history().slice(0,5)).toEqual(old.map(e => ({ ...e, stale:true, staleReason:'Retest required · ' + c.reason })));
    const fresh = pending.slice(5);
    for (const pair of deck.retestExpectations.pairs) {
      const first = pair.physicalFrom === 'before' ? old : fresh;
      const second = pair.cityFrom === 'before' ? old : fresh;
      const mixed = createSurvey(start,[fresh[0]!, ...first.slice(1,3), ...second.slice(3)],() => true);
      const answer = snapshots.find(s => s.id === c.after)!.expected.ticket;
      expect(mixed.file(answer)).toBe(pair.report === 'use-current-verdict');
    }
  });

  it('requires a full fresh issue for repeated revisions, other runs, attempts, observers, orders and tampered results', () => {
    const records = exercise('mapped');
    const repeated = exercise('mapped');
    const restored = (rows:CityObservation[]) => createSurvey(start,rows,() => true);
    expect(restored([repeated[0]!,...records.slice(1)]).file('local-delivery')).toBe(false);
    const later = createSurvey({ ...start,attempt:start.attempt + 1 },records,() => true);
    expect(later.view).toBeNull();
    expect(later.history().every(e => e.stale && e.staleReason?.includes('Earlier attempt'))).toBe(true);
    expect(createSurvey({ ...start,runId:crypto.randomUUID() },records,() => true).view).toBeNull();
    for (const i of [0,1,2,3,4]) {
      const record = records[i]!;
      for (const patch of [{ roomId:ticket.well },{ observerId:'spec002:other' },{ stale:true,staleReason:'old' },
        { result:'invented' },{ configurationRevision:9 },{ profileId:'spec002:X2' },{ tick:200 },
        { fields:{ ...record.fields,access:'guest-loan' } },{ fields:{ ...record.fields,receipt:'invented' } }]) {
        const wrong = [...records];
        wrong[i] = { ...record,...patch };
        expect(restored(wrong).file('local-delivery')).toBe(false);
      }
    }
    expect(restored([records[0]!,records[2]!,records[1]!,...records.slice(3)]).file('local-delivery')).toBe(false);
  });

  it('retains the independent flight investigation, assistance, filed history and optional completion in the one synthetic slot', async () => {
    const original = campaign(), visit = createGuestCityVisit(original), desk = live(visit), radio = desk.radio;
    for (const r of readings) desk.read(r);
    expect(desk.queue()?.ack).toBe(false);
    expect(desk.file('station-unassociated')?.ok).toBe(true);
    expect(radio.view).toBeNull();
    for (const s of snapshots) {
      expect(radio.issue('local-station',s.id)).toBe(true);
      expect(radio.measure()).toBe(false);
      for (const action of [radio.inspect,radio.measure,radio.check,radio.send]) expect(action()).toBe(true);
      for (const level of [1,1,2,3] as const) expect(radio.hint(level)).toBeTruthy();
      expect(radio.file(s.expected.ticket)).toBe(true);
      expect(live(createGuestCityVisit(visit.capture())).radio.view).toEqual(radio.view);
    }
    expect(visit.walk('spec002:C06')).toBe(true);
    expect(radio.close()).toBe(false);
    expect(visit.walk('spec002:C08')).toBe(true);
    const saved = visit.capture(), run = saved.episodes.spec002.activeRun;
    expect(run.completedQuestIds).toEqual([ticket.id]);
    expect(run.completedObjectiveIds).toEqual(original.episodes.spec002.activeRun.completedObjectiveIds);
    expect(run.choices).toEqual(original.episodes.spec002.activeRun.choices);
    expect(saved.episodes.spec001).toEqual(original.episodes.spec001);
    expect(saved.player.inventory).toEqual(original.player.inventory);
    expect(saved.outcomeHistory).toEqual(original.outcomeHistory);
    expect(radio.history()).toHaveLength(30);
    expect(radio.assistance).toHaveLength(15);
    const raw = Buffer.from(JSON.stringify(saved));
    const checked = new SaveValidator([]).validateCampaignChoices(raw,{ adventureId:saved.adventureId,...saved.episodes.spec002 });
    expect(checked.ok ? true : checked).toBe(true);
    const fixture = openTransferFixture(false,true), api = fixture.client(false);
    try {
      await api.getSession();
      const write = api.prepareSaveWrite({ requestId:crypto.randomUUID(), mode:'manual', bodyBytes:raw,
        precondition:{ header:'If-None-Match',value:'*' }, confirmAdventureReplacement:false });
      if (!write.ok) throw Error('Invalid campaign');
      expect((await api.putSave(write.request)).ok).toBe(true);
      const restored = await api.getSave();
      if (!restored.ok || !restored.snapshotJson) throw Error('Missing campaign');
      const reopened = live(createGuestCityVisit(JSON.parse(restored.snapshotJson) as CampaignState));
      expect(reopened.radio.history()).toEqual(radio.history());
      expect(reopened.radio.assistance).toEqual(radio.assistance);
      expect(reopened.radio.view).toEqual(radio.view);
      expect(reopened.records()).toEqual(desk.records());
    } finally { api.dispose(); await fixture.close(); }
  });
});
