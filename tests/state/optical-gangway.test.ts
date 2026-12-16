// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { gangwaySetup, isGangway, measureGangway, testGangway } from '../../src/domain/optical-gangway';
import { SaveValidator } from '../../src/services/save-validator';
import { createGangway } from '../../src/state/optical-gangway';
import type { CityObservation } from '../../src/state/exchange-journal';
import type { CampaignState } from '../../src/state/types';
import { validateTopologies } from '../../tools/validate-content';
import ticket from '../../content/spec002/quests/optical-gangway.json';
import manifest from '../../content/spec002/catalog.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import deck from '../fixtures/spec002/cross-realm.json';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';

const catalog = validateEpisodeCatalog([{ manifest }]);
if (!catalog.ok) throw Error('Missing Iron City');
const registry = catalog.registry;

function campaign(): CampaignState {
  const s = structuredClone(example as unknown as CampaignState);
  const run = s.episodes.spec002.activeRun;
  return { ...s, episodes: { ...s.episodes, spec002: { archivedRuns: [], activeRun: {
    ...run, roomId:ticket.ferry, safePositionId:ticket.ferry + '.entry', safeState:'safe-preparation',
    completedObjectiveIds:run.completedObjectiveIds.slice(0,2), choices:{ 'IC-B1':null,'IC-B2':null },
    issuedInventory:[], flags:{}, completedQuestIds:[], dialogueEffectIds:[], configurationRevision:1,
    journal:{ ...run.journal, mapRoomIds:run.journal.mapRoomIds.slice(0,10),
      evidence:run.journal.evidence.filter(e => e.roomId === 'spec002:C03'), assistance:[] },
  } } }, outcomeHistory:s.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}

function station(visit:ReturnType<typeof createGuestCityVisit>) {
  const controller = visit.station();
  if (controller?.kind !== 'ferry') throw Error('Missing capstans');
  return controller.optical;
}
const snapshots = deck.X2.snapshots;

describe('X2 · One gangway short', () => {
  it('uses every approved optical setup and no speculative readings', () => {
    expect(ticket.profile).toBe(deck.X2.profile);
    expect(Object.keys(ticket.setups)).toEqual(snapshots.map(s => s.id));
    for (const bad of ['constructor','__proto__','X1','']) expect(isGangway(bad)).toBe(false);
  });
  it.each(snapshots)('replays both stops and the exact F2 mark · $id', row => {
    const { id, physical, expected, ...premise } = row;
    if (!isGangway(id)) throw Error(id);
    expect(ticket.setups[id]).toMatchObject({physical,...premise});
    const { topology } = gangwaySetup(id);
    expect(validateTopologies([topology],registry)).toEqual([]);
    expect(topology.links[1]?.medium).toBe('fiber');
    const meter = deck.physicalReadings[physical as keyof typeof deck.physicalReadings];
    expect(measureGangway(id,'ticket')).toMatchObject(meter.expected);
    const { ticket:answer,...layerTwo } = expected;
    expect(testGangway(id)).toMatchObject(layerTwo);
    for (const mode of ['guest-loan','local-station']) {
      const start = campaign();
      let visit = createGuestCityVisit(start);
      let desk = station(visit);
      expect(desk.issue(mode,id)).toBe(true);
      expect(desk.send()).toBe(false);
      expect(desk.file(answer)).toBe(false);
      expect(desk.measure()).toBe(false);
      if (mode === 'guest-loan') {
        expect(desk.inspect()).toBe(false);
        const snapshot = visit.capture();
        const run = snapshot.episodes.spec002.activeRun;
        const notes: CityObservation[] = [];
        const loan = createGangway(run,notes,room => room === ticket.vault);
        expect(loan.issue(mode,id)).toBe(false);
        expect(loan.inspect()).toBe(true);
        expect(loan.measure()).toBe(true);
        expect(loan.send()).toBe(false);
        expect(loan.close()).toBe(false);
        expect(notes.map(n => n.roomId)).toEqual([ticket.vault,ticket.vault]);
        Object.assign(run.journal,{evidence:[...run.journal.evidence,...notes]});
        visit = createGuestCityVisit(snapshot);
        desk = station(visit);
      } else {
        expect(desk.inspect()).toBe(true);
        expect(desk.inspect()).toBe(false);
        expect(desk.measure()).toBe(true);
        expect(desk.measure()).toBe(false);
      }
      expect(desk.view?.meter).toMatchObject(meter.expected);
      expect(desk.file(answer)).toBe(false);
      expect(desk.send()).toBe(true);
      expect(desk.view?.report).toMatchObject(layerTwo);
      for (const wrong of Object.keys(ticket.findings)) if (wrong !== answer) expect(desk.file(wrong)).toBe(false);
      expect(desk.file(answer)).toBe(true);
      expect(desk.file(answer)).toBe(false);
      expect(desk.history().map(e => e.tick)).toEqual([0,1,2,3,4,5].map(n => n+row.tick));
      const saved = visit.capture();
      expect(saved.player).toEqual(start.player);
      expect(saved.episodes.spec001).toEqual(start.episodes.spec001);
      expect(saved.episodes.spec002.activeRun.completedQuestIds).toEqual(expected.receipt ? [ticket.id] : []);
      expect(station(createGuestCityVisit(saved)).view).toEqual(desk.view);
      expect(desk.close()).toBe(true);
      expect(desk.view).toBeNull();
      expect(desk.history().every(e => e.stale && e.staleReason)).toBe(true);
    }
  });

  it.each(deck.changes.filter(c => c.ticket === 'X2'))('requires a fresh pair from $before to $after', edge => {
    const visit = createGuestCityVisit(campaign()), desk = station(visit);
    for (const id of [edge.before,edge.after]) {
      expect(desk.issue('local-station',id)).toBe(true);
      expect(desk.view?.report).toBeNull();
      expect(desk.send()).toBe(false);
      desk.inspect();
      desk.measure();
      expect(desk.file(desk.view?.verdict ?? '')).toBe(false);
      desk.send();
      expect(desk.view?.verdict).toBe(snapshots.find(s => s.id === id)!.expected.ticket);
    }
    const rows = desk.history();
    expect(rows.slice(0,5).every(e => e.stale && e.staleReason)).toBe(true);
    expect(rows.slice(5).every(e => !e.stale && !e.staleReason)).toBe(true);
    const snapshot = visit.capture();
    for (const step of ['measure-m2','read-Po7','send-F2']) {
      for (const bad of [{stale:true,staleReason:'Old test'},{configurationRevision:80},{roomId:ticket.vault},
        {observerId:ticket.loan},{attempt:80},{profileId:'spec002:X1-customs-v1'},{fields:{}}]) {
        const copy = structuredClone(snapshot);
        Object.assign(copy.episodes.spec002.activeRun.journal.evidence.find(e => e.stepId === step && !e.stale)!,bad);
        const restored = station(createGuestCityVisit(copy));
        expect(restored.view?.verdict).toBeNull();
        expect(restored.file(desk.view?.verdict ?? '')).toBe(false);
      }
    }
  });

  it('expires the previous attempt even when both setups and meters are identical', () => {
    const visit = createGuestCityVisit(campaign()), desk = station(visit);
    for (let i=0;i<2;i++) {
      desk.issue('local-station','rejoined');
      desk.inspect();
      desk.measure();
      desk.send();
      expect(desk.view?.verdict).toBe('repaired');
    }
    const same = visit.capture();
    const saved = same.episodes.spec002.activeRun;
    const rows = saved.journal.evidence.filter(e => e.profileId === ticket.profile);
    expect(rows[0]!.id).not.toBe(rows[5]!.id);
    for (const step of ['inspect-pair','measure-m2','read-Po7','send-F2']) {
      const copy = structuredClone(same);
      const reading = copy.episodes.spec002.activeRun.journal.evidence.find(e => e.stepId === step && !e.stale)!;
      Object.assign(reading,{fields:{...reading.fields,issued:rows[0]!.id}});
      const fresh = station(createGuestCityVisit(copy));
      expect(fresh.view?.verdict).toBeNull();
      expect(fresh.file('repaired')).toBe(false);
    }
    Object.assign(saved,{attempt:saved.attempt+1});
    const restored = station(createGuestCityVisit(same));
    expect(restored.history().every(e => e.stale && e.staleReason)).toBe(true);
    expect(restored.view).toBeNull();
    expect(restored.file('repaired')).toBe(false);
    expect(restored.issue('guest-loan','rejoined')).toBe(true);
    expect(restored.history().at(-1)?.attempt).toBe(saved.attempt);
    expect(restored.view?.meter).toBeNull();
  });

  it('expires an open loan in memory as soon as another attempt starts', () => {
    const run = campaign().episodes.spec002.activeRun;
    let attempt = run.attempt;
    const desk = createGangway(run,[],room => room === ticket.ferry,undefined,()=>attempt);
    desk.issue('guest-loan','rejoined');
    attempt++;
    expect(desk.view).toBeNull();
    expect(desk.history()[0]?.stale).toBe(true);
    desk.issue('local-station','rejoined');
    desk.inspect();
    desk.measure();
    attempt++;
    expect(desk.send()).toBe(false);
    expect(desk.view).toBeNull();
  });

  it('preserves the unsigned story, keeps each retest and reloads a complete ticket from one isolated slot', async () => {
    const start = campaign(), visit = createGuestCityVisit(start), desk = station(visit);
    for (const row of snapshots) {
      desk.issue('local-station',row.id);
      desk.inspect();
      desk.measure();
      desk.send();
      for (const level of [1,2,3] as const) expect(desk.hint(level)).toBeTruthy();
      expect(desk.file(row.expected.ticket)).toBe(true);
    }
    expect(visit.walk('spec002:C09')).toBe(true);
    expect(desk.issue('local-station','weak-member')).toBe(false);
    expect(desk.close()).toBe(false);
    expect(visit.walk(ticket.ferry)).toBe(true);
    const saved = visit.capture(), run = saved.episodes.spec002.activeRun;
    expect(run.completedQuestIds).toEqual([ticket.id]);
    expect(run.completedObjectiveIds).toEqual(start.episodes.spec002.activeRun.completedObjectiveIds);
    expect(run.choices).toEqual(start.episodes.spec002.activeRun.choices);
    const raw = Buffer.from(JSON.stringify(saved));
    const checked = new SaveValidator([]).validateCampaignChoices(raw,{adventureId:saved.adventureId,...saved.episodes.spec002});
    expect(checked.ok ? true : checked).toBe(true);
    const fixture = openTransferFixture(false,true), api = fixture.client(false);
    try {
      await api.getSession();
      const write = api.prepareSaveWrite({requestId:crypto.randomUUID(),mode:'manual',bodyBytes:raw,
        precondition:{header:'If-None-Match',value:'*'},confirmAdventureReplacement:false});
      if (!write.ok) throw Error('Expected valid campaign bytes');
      expect((await api.putSave(write.request)).ok).toBe(true);
      const restored = await api.getSave();
      if (!restored.ok || !restored.snapshotJson) throw Error('Missing stored work orders');
      const again = station(createGuestCityVisit(JSON.parse(restored.snapshotJson) as CampaignState));
      expect(again.view).toEqual(desk.view);
      expect(again.history()).toEqual(desk.history());
    } finally { api.dispose(); await fixture.close(); }
  });
});
