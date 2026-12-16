// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import compact from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { cityEpilogue } from '../../src/state/city-epilogue';
import type { AccessRepair } from '../../src/state/city-signature';
import { captureOutcomeContext } from '../../src/state/outcomes';
import { ironThresholdHandover } from '../../src/state/repair-handover';
import type { CampaignState, CityRunHistory } from '../../src/state/types';
import { active, boundHall, move, reader, restored, type Charter } from './hall-walk';
import { classify } from './iron-threshold-fixture';

function sign(crew: Charter, method: AccessRepair | null) {
  const visit = boundHall(crew), bench = reader(visit).incident, span = crew === 'span-works';
  expect(cityEpilogue(active(visit),1,visit.handover)).toBeNull();
  if (method) {
    expect(bench.change(method)).toBe(true);
    if (span) expect(bench.span.install()).toBe(true);
    expect(bench.send()).toBe(true);
    if (span) expect(bench.span.rehearse() && bench.span.converge() && bench.span.send()).toBe(true);
  }
  const sign = visit.reviewSignature(!method ? 'IC-E3' : span ? 'IC-E1' : 'IC-E2',method)!;
  expect(sign.beginWarning() && sign.confirm()).toBe(true);
  expect(sign.confirm()).toBe(false);
  expect(visit.continueVerdict()).toBe(true);
  if (method) {
    move(visit,'C12');
    expect(visit.postern().send() && visit.postern().file()).toBe(true);
  } else expect(visit.postern().hearShutdown()).toBe(true);
  return visit;
}

describe('The Evening Dispatch · one signed ending per completed city run', () => {
  for (const charter of ['span-works','courier-escort'] as const) {
    const span = charter === 'span-works';
    for (const repair of ['port-reassignment','spare-jack',null] as const) {
      it(charter + ' · ' + (repair ?? 'shutdown') + ' retains one ruling through filing, Continue and replay', () => {
        const visit = sign(charter,repair);
        const original = visit.capture(), current = active(visit);
        const first = cityEpilogue(current,1,visit.handover)!;
        expect(first).toMatchObject({runId:current.runId,number:1,charter,
          option:!repair ? 'IC-E3' : span ? 'IC-E1' : 'IC-E2',physical:{outcome:'E02',route:'copper'}});
        expect(first.physical?.note).toMatch(/borrowed.*permanent replacement.*validate/i);
        expect(first.journey).toContain(span ? 'Root Court (C07)' : 'Seal’s Quay (C04)');
        if (repair) expect(first.repair).toContain(repair === 'spare-jack' ? 'spare jack C4' : 'reassigned C3');
        else {
          expect(first.repair).toBeNull();
          expect(first.scene).toContain(span ? 'Bailiff' : 'Seal');
          expect(current.journal.mapRoomIds).not.toContain('spec002:C12');
        }
        expect(current.completedObjectiveIds).toHaveLength(8);
        const signed = [{episodeId:'spec002',runId:current.runId,operationId:current.choices['IC-B2']!.operationId}];
        expect(original.outcomeHistory.filter(e=>e.episodeId==='spec002')).toEqual(signed);
        expect(visit.capture()).toEqual(original);
        const resumed = restored(original);
        expect(cityEpilogue(active(resumed),1,resumed.handover)).toEqual(first);
        const replay = resumed.reviewReplay()!;
        expect(replay.beginWarning() && replay.confirm()).toBe(true);
        const archived = restored(resumed.capture());
        expect(cityEpilogue(archived.archivedRuns[0]!,1,archived.handover)).toEqual(first);
        expect(cityEpilogue(active(archived),2,archived.handover)).toBeNull();
        expect(archived.capture().outcomeHistory.filter(e=>e.episodeId==='spec002')).toEqual(signed);
      });
    }
    it(charter + ' · retiring before a verdict creates no ending', () => {
      const visit = boundHall(charter);
      const replay = visit.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      const returned = restored(visit.capture());
      expect(cityEpilogue(returned.archivedRuns[0]!,1,returned.handover)).toBeNull();
      expect(returned.capture().outcomeHistory.some(e=>e.episodeId==='spec002')).toBe(false);
    });
  }

  it('reads the older courier and current span independently from compact signed slips', () => {
    const visit = restored(compact as unknown as CampaignState);
    const [earlier] = visit.archivedRuns;
    const now = active(visit);
    expect(cityEpilogue(earlier!,1,visit.handover)).toMatchObject({
      runId:earlier!.runId,number:1,charter:'courier-escort',option:'IC-E2',repair:expect.stringContaining('C4')});
    expect(cityEpilogue(now,2,visit.handover)).toMatchObject({
      runId:now.runId,number:2,charter:'span-works',option:'IC-E1',repair:expect.stringContaining('C3')});
    expect(cityEpilogue({...now,flags:{}},2,visit.handover)).toBeNull();
    expect(cityEpilogue({...now,completedObjectiveIds:[]},2,visit.handover)).toBeNull();
    expect(visit.postern().read()).toMatchObject({kind:'service',earned:true,lead:null});
    expect(visit.capture().outcomeHistory.filter(e=>e.episodeId==='spec002')).toHaveLength(2);
  });

  it('rejects unrelated, missing, stale and contradictory evidence instead of inferring a repair', () => {
    const v = sign('courier-escort','spare-jack'), run = active(v);
    const ids = ['IC-B1','IC-B2'].flatMap(k=>run.choices[k as keyof typeof run.choices]!.evidenceIds);
    const read = (evidence:CityRunHistory['journal']['evidence']) =>
      cityEpilogue({...run,journal:{...run.journal,evidence}},1,v.handover);
    const cited = run.journal.evidence.filter(e=>ids.includes(e.id));
    expect(cited).toHaveLength(2);
    expect(read(cited)?.repair).toContain('C4');
    for (const one of cited) {
      expect(read(cited.filter(e=>e!==one))).toBeNull();
      expect(read(cited.map(e=>e===one ? {...e,stale:true,staleReason:'Earlier reading'} : e))).toBeNull();
    }
    for (const fields of [{runId:'another'}, {dispatchId:'another'}, {repair:'port-reassignment'},
      {receivedAt:'C3'}, {gatewayReply:false}, {vid:20}, {vlan20Copies:1}, {failover:true}]) {
      expect(read(cited.map(e=>e.roomId==='spec002:C11' ? {...e,fields:{...e.fields,...fields}} : e))).toBeNull();
    }
    const wrong = {...run.choices['IC-B2']!,option:'IC-E1'};
    expect(cityEpilogue({...run,choices:{...run.choices,'IC-B2':wrong}},1,v.handover)).toBeNull();
  });

  for (const route of ['copper','fiber','radio'] as const) {
    it(route + ' · keeps the verified physical classification separate from the Hall signature', () => {
      const { activeRun } = (compact as unknown as CampaignState).episodes.spec002;
      expect(cityEpilogue(activeRun,2)?.physical).toBeNull();
      for (const selection of ['permanent','temporary'] as const) {
        const { f, outcomes } = classify(route,selection);
        const dismissal = outcomes.prepareDismissal(f.state(),captureOutcomeContext(f.state())!);
        if (!dismissal.ok) throw Error(dismissal.reason);
        expect(outcomes.commit(f.store,dismissal.change).ok).toBe(true);
        const handover = ironThresholdHandover(f.game().world,f.game().outcomeHistory);
        const story = cityEpilogue(activeRun,2,handover)!;
        expect(story.option).toBe('IC-E1');
        expect(story.physical).toMatchObject({route,outcome:selection==='permanent'?'E01':'E02'});
        expect(story.physical?.note.includes('borrowed')).toBe(selection==='temporary');
      }
    });
  }
});
