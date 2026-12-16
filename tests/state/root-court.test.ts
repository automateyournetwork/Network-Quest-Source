// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { SaveValidator } from '../../src/services/save-validator';
import { courtProof, courtSnapshot, planCourt } from '../../src/state/root-court';
import { shortId } from '../../src/state/canopy-reading';
import { crewAccess } from '../../src/state/city-walk';
import type { CampaignState } from '../../src/state/types';
import stable from '../fixtures/spec002/tree-stable.json';
import changed from '../fixtures/spec002/tree-events.json';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';

const original = example as unknown as CampaignState;
function campaign() {
  const s = structuredClone(original);
  const run = s.episodes.spec002.activeRun;
  return { ...s, episodes: { ...s.episodes, spec002: { archivedRuns: [], activeRun: {
    ...run, roomId: 'spec002:C07', safePositionId: 'spec002:C07.entry', safeState: 'safe-preparation' as const,
    completedObjectiveIds: run.completedObjectiveIds.slice(0,4), choices: { 'IC-B1': null, 'IC-B2': null },
    issuedInventory: [], flags: {}, completedQuestIds: [], dialogueEffectIds: [], configurationRevision: 1,
    journal: { ...run.journal, mapRoomIds: run.journal.mapRoomIds.slice(0,9), evidence: run.journal.evidence.filter(e => e.roomId === 'spec002:C03') },
  } } }, outcomeHistory: s.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}
function court(visit: ReturnType<typeof createGuestCityVisit>) {
  const desk = visit.station();
  if (desk?.kind !== 'court') throw new Error('Expected Root Court');
  return desk;
}

describe('C07 · the two hearings', () => {
  it('shows all T010 IDs, roots, configured costs and the three actual report senders at both ends', () => {
    const view = courtSnapshot('intact'), answer = stable.settledTree;
    expect(view.first.key).toBe(answer.root);
    expect(view.plaques).toHaveLength(3);
    for (const p of view.plaques) {
      const letter = p.key as keyof typeof answer.bridges;
      expect(p.bid).toBe(answer.bridges[letter].bid);
      expect(p.priority).toBe(p.base + 10);
      expect(p.root).toBe(answer.bridges.A.bid);
      expect(p.cost).toBe(answer.bridges[letter].rootCost);
      expect(p.leaves).toHaveLength(2);
      for (const {id,report,end,received} of p.leaves) {
        expect(end.receivingCost).toBe(4);
        expect(end.protocolPortId).toBe(answer.ends[id].portId);
        const reference = answer.reports.find(r=>r.from===id||r.to===id)!;
        expect({ ...report, from: shortId(report.from), to: shortId(report.to) }).toEqual(reference);
        expect(received).toBe(reference.to===id);
      }
    }
  });
  it('excludes Alder and withdrawn sender reports from the settled T011 second hearing', () => {
    const view = courtSnapshot('survivors'), expected = changed.rootLoss;
    expect(view.first.key).toBe(expected.settled.root);
    expect(view.plaques[0]).toMatchObject({online:false,root:null,cost:null});
    expect(view.plaques.map(p=>p.cost)).toEqual([null,0,4]);
    const live = view.plaques.flatMap(p=>p.leaves).filter(l=>l.up);
    expect(live.map(l=>l.id)).toEqual(['B2','C2']);
    expect({ ...live[1]!.report, from: shortId(live[1]!.report.from) }).toMatchObject(expected.advance.reportAtC2);
  });
  it('requires both a correct root and a correct cause in each hearing and never awards O05', () => {
    const visit = createGuestCityVisit(campaign()), desk = court(visit);
    expect(desk.choose('survivors')).toBe(false);
    for (const name of ['Alder','Birch','Cedar']) for (const why of ['cost','port','priority','mac']) {
      const result = desk.judge(name, why);
      expect(result?.ok).toBe(name === 'Alder' && why === 'priority');
    }
    expect(desk.proof()).toBeNull();
    expect(desk.choose('survivors')).toBe(true);
    for (const name of ['Alder','Birch','Cedar']) for (const why of ['cost','port','priority','mac']) {
      const result = desk.judge(name, why);
      expect(result?.ok).toBe(name === 'Birch' && why === 'mac');
    }
    expect(desk.proof()).toHaveLength(2);
    expect(visit.prepareDispatch()).toBeNull();
    expect(visit.capture().episodes.spec002.activeRun.completedObjectiveIds).toEqual(campaign().episodes.spec002.activeRun.completedObjectiveIds);
  });
  it('separates assistance, planning and attempts from the retained hearings', () => {
    const visit = createGuestCityVisit(campaign()), desk = court(visit);
    const originalIDs = desk.current().plaques.map(p=>p.bid);
    for (const a of ['Alder','Birch','Cedar']) for (const b of ['Alder','Birch','Cedar']) {
      if (a === b) expect(planCourt(a,b)).toBeNull();
      else {
        const plan = planCourt(a,b)!;
        expect(plan.map(p=>p.name).slice(0,2)).toEqual([a,b]);
        expect(plan.map(p=>p.priority)).toEqual([20490,24586,32778]);
      }
    }
    expect(desk.current().plaques.map(p=>p.bid)).toEqual(originalIDs);
    expect(desk.records()).toEqual([]);
    desk.hint(1); desk.hint(1); desk.hint(2); desk.hint(3);
    expect(desk.newHints).toHaveLength(3);
    expect(desk.proof()).toBeNull();
    expect(visit.walk('spec002:C09')).toBe(true);
    expect(desk.judge('Alder','priority')).toBeNull();
    expect(desk.hint(2)).toBeUndefined();
    expect(visit.walk('spec002:C07')).toBe(true);
    expect(court(visit)).toBe(desk);
    expect(desk.judge('Alder','priority')?.ok).toBe(true);
    const next = createGuestCityVisit(visit.capture());
    expect(court(next).current().hearing).toBe('survivors');
    expect(court(next).hints).toHaveLength(3);
  });
  it('retains each justified answer once through a real local slot, with no crew or delivery authority', async () => {
    const visit = createGuestCityVisit(campaign()), desk = court(visit);
    desk.hint(1); desk.judge('Alder','priority'); desk.choose('survivors'); desk.hint(2);
    desk.judge('Birch','mac'); desk.judge('Birch','mac');
    expect(visit.walk('spec002:C09')).toBe(true);
    const snapshot = visit.capture(), run = snapshot.episodes.spec002.activeRun;
    expect(crewAccess(run)).toBeNull();
    const evidence = run.journal.evidence.slice(-2);
    expect(courtProof(evidence)).toEqual(desk.proof());
    const second = evidence[1]!;
    for (const replacement of [{stale:true},{roomId:'spec002:C09'},{configurationRevision:1},{fields:{...second.fields,reason:'cost'}}]) {
      expect(courtProof([evidence[0]!,{...second,...replacement}])).toBeNull();
    }
    const reader = new SaveValidator([]);
    const bytes=Buffer.from(JSON.stringify(snapshot));
    const checked=reader.validateCampaignChoices(bytes,{adventureId:snapshot.adventureId,...snapshot.episodes.spec002});
    expect(checked.ok?true:checked).toBe(true);
    const fixture=openTransferFixture(false,true),api=fixture.client(false);
    try {
      await api.getSession();
      const write=api.prepareSaveWrite({requestId:crypto.randomUUID(),mode:'manual',bodyBytes:bytes,
        precondition:{header:'If-None-Match',value:'*'},confirmAdventureReplacement:false});
      if (!write.ok) throw new Error('Expected a valid save');
      expect((await api.putSave(write.request)).ok).toBe(true);
      const restored=await api.getSave();
      if (!restored.ok || !restored.snapshotJson) throw new Error('Missing saved hearing');
      const reopen=createGuestCityVisit(JSON.parse(restored.snapshotJson) as CampaignState);
      expect(reopen.walk('spec002:C07')).toBe(true);
      expect(court(reopen).proof()).toEqual(desk.proof());
      expect(court(reopen).records()).toHaveLength(2);
      expect(reopen.prepareDispatch()).toBeNull();
    } finally { api.dispose(); await fixture.close(); }
  });
});
