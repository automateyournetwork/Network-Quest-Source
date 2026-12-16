// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { readCityIncident } from '../../src/state/city-incident';
import { readSpanWorks } from '../../src/state/city-outcomes';
import { proposeCitySignature, type AccessRepair } from '../../src/state/city-signature';
import type { CityObservation } from '../../src/state/exchange-journal';
import type { RuntimeState } from '../../src/state/types';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import { active, boundHall, move, reader, restored } from './hall-walk';

const verdict = 'IC-E1', flag = 'spec002:FLAG-span-restored';
function prepared(method: AccessRepair) {
  const visit = boundHall('span-works');
  const bench = reader(visit).incident;
  expect(bench.change(method)).toBe(true);
  expect(bench.span.install()).toBe(true);
  expect(bench.send()).toBe(true);
  expect(bench.span.rehearse()).toBe(true);
  expect(bench.span.converge()).toBe(true);
  expect(bench.span.send()).toBe(true);
  return visit;
}

describe('The Quiet Crown · Span Works', () => {
  for (const method of ['port-reassignment','spare-jack'] as const) {
    const pin = method === 'spare-jack' ? 'C4' : 'C3';
    it(method + ' verifies live and exercise copies separately, including Continue between steps', () => {
      const visit = boundHall('span-works'), initial = active(visit);
      const bench = reader(visit).incident;
      expect(bench.change(method)).toBe(true);
      expect(bench.send()).toBe(true);
      expect(bench.span.read()?.phase).toBe('fit');
      expect(bench.span.rehearse()).toBe(false);
      expect(visit.reviewSignature(verdict,method)).toBeNull();
      const first = bench.proof()!;
      expect(first.fields.treeStep).toBe(2);
      expect(bench.span.install()).toBe(true);
      expect(bench.span.install()).toBe(false);
      expect(bench.span.read()?.phase).toBe('test');
      expect(bench.span.rehearse()).toBe(false);
      expect(bench.proof()).toBeNull();
      expect(active(visit).journal.evidence.find(e=>e.id===first.receiptId)?.stale).toBe(true);
      expect(active(visit).flags[flag]).toBe(true);
      expect(active(visit).configurationRevision).toBe(first.revision+1);
      expect(visit.reviewSignature(verdict,method)).toBeNull();
      const open = restored(visit.capture()), trial = reader(open).incident;
      expect(trial.read()?.repair).toBe(method);
      expect(trial.send()).toBe(true);
      expect(trial.proof()?.fields).toMatchObject({treeStep:0,vid:10,excluded:true,vlan20Copies:0,
        out:[pin+' → C1','A2 → A3'],back:['A3 → A2','C1 → '+pin],receivedAt:pin});
      expect(trial.read()?.checked?.steps.some(s=>s.ingressPortId==='spec002:C2' &&
        s.events.includes('discard-ingress') && !s.egress.length && s.databaseAfter.rows.length===1)).toBe(true);
      const direct = trial.proof();
      expect(trial.span.converge()).toBe(false);
      expect(trial.span.send()).toBe(false);
      expect(open.reviewSignature(verdict,method)).toBeNull();
      expect(trial.span.rehearse()).toBe(true);
      expect(trial.span.rehearse()).toBe(false);
      expect(trial.span.read()).toMatchObject({phase:'step',tree:{step:1,root:null}});
      expect(trial.span.send()).toBe(false);
      expect(open.reviewSignature(verdict,method)).toBeNull();
      const pause = restored(open.capture()), second = reader(pause).incident;
      expect(second.span.converge()).toBe(true);
      expect(second.span.converge()).toBe(false);
      expect(second.span.read()).toMatchObject({phase:'send',tree:{step:2,root:'Alder'}});
      expect(pause.reviewSignature(verdict,method)).toBeNull();
      expect(second.span.send()).toBe(true);
      expect(second.span.send()).toBe(false);
      expect(second.proof()).toEqual(direct);
      const ready = restored(pause.capture()), final = reader(ready).incident;
      const review = final.span.read();
      expect(review).toMatchObject({phase:'review',test:{fields:{
        treeStep:2,vid:10,excluded:true,vlan20Copies:0,receivedAt:pin,
        out:[pin+' → C2','B2 → B1','A1 → A3'],back:['A3 → A1','B1 → B2','C2 → '+pin],
      }}});
      expect(ready.reviewSignature('IC-E2',method)).toBeNull();
      expect(ready.reviewSignature(verdict,method === 'spare-jack' ? 'port-reassignment' : 'spare-jack')).toBeNull();
      const reviewed = ready.capture();
      const cancel = ready.reviewSignature(verdict,method)!;
      expect(cancel.confirm()).toBe(false);
      expect(cancel.beginWarning()).toBe(true);
      cancel.cancel();
      expect(cancel.confirm()).toBe(false);
      expect(ready.capture()).toEqual(reviewed);
      const sign = ready.reviewSignature(verdict,method)!;
      expect(sign.beginWarning()).toBe(true);
      expect(sign.confirm()).toBe(true);
      expect(sign.confirm()).toBe(false);
      expect(final.span.read()).toBeNull();
      expect(ready.reviewSignature(verdict,method)).toBeNull();
      expect(ready.reviewReplay()).toBeNull();
      expect(ready.walk('spec002:C10')).toBe(false);
      expect(ready.continueVerdict()).toBe(true);
      expect(ready.continueVerdict()).toBe(false);
      const signed = active(ready);
      expect(signed.completedObjectiveIds).toEqual([...initial.completedObjectiveIds,'spec002:O07']);
      expect(signed.choices['IC-B2']).toMatchObject({ option:verdict,repair:method,caveatIds:[],
        evidenceIds:[review?.phase==='review' ? review.receiptId : 'missing'] });
      expect(signed.flags[flag]).toBe(true);
      expect(signed.safeState).toBe('safe-continue');
      expect(ready.capture().episodes.spec001).toEqual(reviewed.episodes.spec001);
      expect(ready.capture().outcomeHistory).toHaveLength(reviewed.outcomeHistory.length+1);
      const returned = restored(ready.capture());
      move(returned,'C10','C11');
      expect(reader(returned).incident.span.install()).toBe(false);
      expect(returned.reviewSignature(verdict,method)).toBeNull();
      expect(active(returned).choices).toEqual(signed.choices);
      const replay = returned.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      expect(active(returned).flags[flag]).toBeFalsy();
      expect(active(returned).roomId).toBe('spec002:C01');
      expect(returned.archivedRuns.at(-1)?.choices).toEqual(signed.choices);
    });
  }

  it('restoring only the span leaves the wrong jack and the comparison copy', () => {
    const visit = boundHall('span-works'), bench = reader(visit).incident;
    expect(bench.span.install()).toBe(true);
    expect(bench.send()).toBe(true);
    expect(bench.read()?.checked?.fields).toMatchObject({treeStep:0,vid:20,vlan20Copies:1,excluded:false,
      gatewayRequest:false,gatewayReply:false,out:['C3 → C5'],back:[]});
    expect(bench.span.rehearse()).toBe(false);
    expect(visit.reviewSignature(verdict,'port-reassignment')).toBeNull();
    expect(bench.change('spare-jack') && bench.send()).toBe(true);
    expect(bench.span.read()?.phase).toBe('loss');
    expect(bench.span.install()).toBe(false);
  });

  it('cannot start, rehearse or sign on a courier dispatch', () => {
    const visit = boundHall('courier-escort'), bench = reader(visit).incident;
    expect(bench.change('spare-jack') && bench.send()).toBe(true);
    const before = visit.capture();
    expect(bench.span.read()).toBeNull();
    for (const task of [bench.span.install,bench.span.rehearse,bench.span.converge,bench.span.send]) expect(task()).toBe(false);
    expect(visit.reviewSignature(verdict,'spare-jack')).toBeNull();
    expect(visit.capture()).toEqual(before);
  });

  it('validates each pinned reading against the current job, topology and directed frame', () => {
    const visit = prepared('spare-jack'), campaign = visit.capture(), run = active(visit);
    function edit(step: string, alter: (entry: CityObservation) => Partial<CityObservation>) {
      const evidence = run.journal.evidence.map(e=>e.stepId===step && !e.stale ? {...e,...alter(e)} : e);
      const activeRun = {...run,journal:{...run.journal,evidence}};
      const incident = readCityIncident(activeRun);
      expect(incident && readSpanWorks(activeRun,incident)?.phase,step).not.toBe('review');
      const changed = {...campaign,episodes:{...campaign.episodes,spec002:{...campaign.episodes.spec002,activeRun}}};
      expect(proposeCitySignature(changed,verdict,'spare-jack',crypto.randomUUID()),step).toBeNull();
    }
    for (const stage of ['bind-docket','span-installed','access-jack','access-probe','rehearse-loss','rehearsal-settled','gateway-return']) {
      edit(stage,()=>({stale:true,staleReason:'Earlier attempt'}));
      edit(stage,()=>({attempt:run.attempt+1}));
      edit(stage,e=>({fields:{...e.fields,dispatchId:'another'}}));
      edit(stage,()=>({id:crypto.randomUUID(),observerId:'spec002:other'}));
    }
    for (const changed of [{directId:'old'},{routeId:'old'},{lossId:'old'},{repair:'port-reassignment'},
      {installationId:'old'},{gatewayRequest:false},{replyHex:''},{back:[]},{vlan20Copies:1},{treeStep:0},{failover:false}]) {
      edit('gateway-return',e=>({fields:{...e.fields,...changed}}));
    }
    for (const patch of [{flags:{}},{attempt:run.attempt+1},{configurationRevision:run.configurationRevision+1}]) {
      const activeRun = {...run,...patch};
      expect(proposeCitySignature({...campaign,episodes:{...campaign.episodes,
        spec002:{...campaign.episodes.spec002,activeRun}}},verdict,'spare-jack',crypto.randomUUID())).toBeNull();
    }
  });

  it('retires the review and every exercise slip when the lead changes or the visitor departs', () => {
    const visit = prepared('spare-jack');
    const bench = reader(visit).incident;
    const review = visit.reviewSignature(verdict,'spare-jack')!;
    expect(review.beginWarning()).toBe(true);
    expect(bench.change('port-reassignment')).toBe(true);
    expect(review.confirm()).toBe(false);
    expect(active(visit).journal.evidence.filter(e=>['rehearse-loss','rehearsal-settled','gateway-return'].includes(e.stepId))
      .map(e=>e.stale)).toEqual([true,true,true]);
    expect(bench.send()).toBe(true);
    expect(bench.span.read()?.phase).toBe('loss');
    move(visit,'C10','C11');
    expect(bench.span.rehearse()).toBe(false);
    expect(reader(visit).incident.span.rehearse()).toBe(true);
    expect(visit.reviewSignature(verdict,'port-reassignment')).toBeNull();
  });

  it('writes nothing for a missing warning or changed scope and retries the same lost receipt once', async () => {
    const initial = prepared('spare-jack').capture();
    const fixture = openTransferFixture(false,true), api = fixture.client(false);
    try {
      const session = await api.getSession();
      if (!session.ok || session.data.state !== 'authenticated') throw Error('Expected an isolated account');
      const auth = { ...session.data,status:'authenticated',clientGeneration:session.generation } as unknown as RuntimeState['auth'];
      const write = api.prepareSaveWrite({ mode:'manual',requestId:crypto.randomUUID(),bodyBytes:Buffer.from(JSON.stringify(initial)),
        confirmAdventureReplacement:false,precondition:{header:'If-None-Match',value:'*'} });
      if (!write.ok || !(await api.putSave(write.request)).ok) throw Error('Expected an unsigned snapshot');
      const keys: string[] = [];
      let mounted = true;
      const visit = createGuestCityVisit(initial,{ auth:()=>auth, current:()=>mounted, accountBacked:()=>true,
        choice:(action,key,state) => { keys.push(key); return api.cityChoice(action,key,state); } });
      const retired = visit.reviewSignature(verdict,'spare-jack')!;
      expect(await retired.confirmAccount()).toBe('declined');
      expect(retired.beginWarning()).toBe(true);
      mounted = false;
      expect(await retired.confirmAccount()).toBe('declined');
      expect(keys).toHaveLength(0);
      mounted = true;
      const offer = visit.reviewSignature(verdict,'spare-jack')!;
      expect(offer.beginWarning()).toBe(true);
      fixture.controls.loseReply = '/city/choice';
      const result = offer.confirmAccount();
      expect(await offer.confirmAccount()).toBe('declined');
      expect(await result).toBe('pending');
      expect(active(visit).choices['IC-B2']).toBeNull();
      expect(await offer.confirmAccount()).toBe('confirmed');
      expect(await offer.confirmAccount()).toBe('declined');
      expect(keys).toHaveLength(2);
      expect(new Set(keys).size).toBe(1);
      const saved = await api.getSave();
      expect(saved.ok && saved.snapshotJson && JSON.parse(saved.snapshotJson)).toEqual(initial);
      expect(active(visit).choices['IC-B2']?.option).toBe(verdict);
    } finally {
      api.dispose();
      await fixture.close();
    }
  });
});

describe('One Good Branch · Courier Escort', () => {
  const ending = 'IC-E2';
  function preparedCourier(method: AccessRepair) {
    const visit = boundHall('courier-escort'), bench = reader(visit).incident;
    expect(bench.change(method) && bench.send()).toBe(true);
    return visit;
  }
  function assertClosed(visit: ReturnType<typeof boundHall>) {
    const snapshot = visit.capture(), bench = reader(visit).incident;
    expect(bench.read()).toBeNull();
    expect(bench.change('spare-jack')).toBe(false);
    for (const action of [bench.send,bench.span.install,bench.span.rehearse,bench.span.converge,bench.span.send]) {
      expect(action()).toBe(false);
    }
    for (const option of ['IC-E1',ending,'IC-E3','span-works'] as const) {
      expect(visit.reviewSignature(option,option === 'IC-E1' || option === ending ? 'spare-jack' : null)).toBeNull();
    }
    expect(visit.capture()).toEqual(snapshot);
  }
  for (const method of ['port-reassignment','spare-jack'] as const) {
    const jack = method === 'port-reassignment' ? 'C3' : 'C4';
    const other = method === 'port-reassignment' ? 'spare-jack' : 'port-reassignment';
    it(method + ' needs this messenger’s answer and the comparison tap, then a separate signature', () => {
      const first = boundHall('courier-escort'), bench = reader(first).incident;
      expect(first.reviewSignature(ending,method)).toBeNull();
      expect(bench.send()).toBe(true);
      expect(bench.read()?.checked?.fields).toMatchObject({vid:20,vlan20Copies:1,gatewayReply:false,excluded:false});
      expect(first.reviewSignature(ending,method)).toBeNull();
      expect(bench.change(method)).toBe(true);
      expect(first.reviewSignature(ending,method)).toBeNull();
      expect(bench.send()).toBe(true);
      const visit = restored(first.capture()), start = active(visit), original = visit.capture();
      const access = reader(visit).incident.proof()!;
      expect(visit.reviewSignature(verdict,method)).toBeNull();
      expect(visit.reviewSignature(ending,other)).toBeNull();
      const back = visit.reviewSignature(ending,method)!;
      expect(back.confirm()).toBe(false);
      expect(back.beginWarning()).toBe(true);
      back.cancel();
      expect(back.confirm()).toBe(false);
      expect(visit.capture()).toEqual(original);
      const sign = visit.reviewSignature(ending,method)!;
      const repeated = visit.reviewSignature(ending,method)!;
      expect(sign.beginWarning() && repeated.beginWarning()).toBe(true);
      expect(sign.confirm()).toBe(true);
      expect(sign.confirm() || repeated.confirm()).toBe(false);
      expect(visit.reviewReplay()).toBeNull();
      expect(visit.walk('spec002:C10')).toBe(false);
      expect(visit.continueVerdict()).toBe(true);
      expect(visit.continueVerdict()).toBe(false);
      const closed = active(visit), order = closed.choices['IC-B2']!;
      expect(order).toMatchObject({option:ending,repair:method,attempt:start.attempt,caveatIds:['spec002:FACT-unavailable-span']});
      expect(closed.journal.evidence.slice(0,-1)).toEqual(start.journal.evidence);
      const receipt = closed.journal.evidence.at(-1)!;
      expect(order.evidenceIds).toEqual([receipt.id]);
      expect(receipt).toMatchObject({stepId:'gateway-return',result:'local-service',tick:6,stale:false,
        configurationRevision:start.configurationRevision,attempt:start.attempt,fields:{
          runId:start.runId,dispatchId:start.choices['IC-B1']!.operationId,accessId:access.receiptId,
          docketId:access.docketId,settingId:access.settingId,repair:method,treeStep:2,failover:false,
          gatewayRequest:true,gatewayReply:true,receivedAt:jack,vid:10,vlan20Copies:0,excluded:true,
          out:[jack+' → C2','B2 → B1','A1 → A3'],back:['A3 → A1','B1 → B2','C2 → '+jack]}});
      expect(closed.flags[flag]).toBeFalsy();
      expect(closed.completedObjectiveIds).toEqual([...start.completedObjectiveIds,'spec002:O07']);
      expect(closed.issuedInventory).toEqual(start.issuedInventory);
      expect(closed.completedQuestIds).toEqual(start.completedQuestIds);
      expect(closed.choices['IC-B1']).toEqual(start.choices['IC-B1']);
      expect(visit.capture().outcomeHistory).toHaveLength(original.outcomeHistory.length+1);
      expect(visit.capture().episodes.spec001).toEqual(original.episodes.spec001);
      assertClosed(visit);
      const resumed = restored(visit.capture());
      move(resumed,'C09','C07');
      expect(resumed.orders().match('A2','C1')).toBe('No open replacement order here.');
      move(resumed,'C06','C04');
      expect(resumed.orders().escort('ask')).toBe('No open courier assignment here.');
      move(resumed,'C06','C07','C09','C11');
      assertClosed(resumed);
      const replay = resumed.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      expect(active(resumed)).toMatchObject({roomId:'spec002:C01',choices:{'IC-B1':null,'IC-B2':null}});
      expect(active(resumed).runId).not.toBe(start.runId);
      expect(resumed.archivedRuns.at(-1)?.choices).toEqual(closed.choices);
      expect(resumed.capture().episodes.spec001).toEqual(original.episodes.spec001);
    });
  }

  it('rejects a borrowed commission, stale controls, an edited trace or a pasted return', () => {
    const visit = preparedCourier('spare-jack'), snapshot = visit.capture(), run = active(visit);
    const cited = reader(visit).incident.proof()!;
    const propose = (changes: Partial<typeof run>) => proposeCitySignature({...snapshot,episodes:{...snapshot.episodes,
      spec002:{...snapshot.episodes.spec002,activeRun:{...run,...changes}}}},ending,'spare-jack',crypto.randomUUID(),crypto.randomUUID());
    const edit = (id: string, patch: Partial<CityObservation>) => {
      const evidence = run.journal.evidence.map(e => e.id === id ? {...e,...patch} : e);
      expect(propose({journal:{...run.journal,evidence}}),id).toBeNull();
    };
    const job = run.journal.evidence.find(e=>e.fields['jobId'])!;
    for (const id of [job.id,cited.docketId,cited.settingId!,cited.receiptId]) {
      const row = run.journal.evidence.find(e=>e.id === id)!;
      edit(id,{stale:true,staleReason:'Earlier exercise'});
      edit(id,{attempt:run.attempt+1});
      edit(id,{fields:{...row.fields,dispatchId:'mismatched'}});
      edit(id,{fields:{...row.fields,runId:'mismatched'}});
    }
    const probe = run.journal.evidence.find(e=>e.id === cited.receiptId)!;
    for (const altered of [{repair:'port-reassignment'},{settingId:null},{docketId:'stale'},{receivedAt:'C3'},{gatewayRequest:false},
      {gatewayReply:false},{treeStep:0},{back:[]},{out:[]},{replyHex:''},{vlan20Copies:1},{excluded:false},{failover:true}]) {
      edit(probe.id,{fields:{...probe.fields,...altered}});
    }
    for (const change of [{attempt:run.attempt+1},{configurationRevision:run.configurationRevision+1},
      {flags:{[flag]:true}},{completedQuestIds:[]},{issuedInventory:[]}]) expect(propose(change)).toBeNull();
    const staged = propose({})!.candidate.episodes.spec002.activeRun;
    expect(propose({journal:staged.journal})).toBeNull();
    expect(visit.capture()).toEqual(snapshot);
  });

  it('retires a warning across a walk or another jack test, even when the same jack is selected again', () => {
    const visit = preparedCourier('spare-jack');
    const away = visit.reviewSignature(ending,'spare-jack')!;
    expect(away.beginWarning()).toBe(true);
    move(visit,'C10','C11');
    expect(away.confirm()).toBe(false);
    const stale = visit.reviewSignature(ending,'spare-jack')!, bench = reader(visit).incident;
    expect(stale.beginWarning()).toBe(true);
    expect(bench.change('port-reassignment') && bench.change('spare-jack')).toBe(true);
    expect(visit.reviewSignature(ending,'spare-jack')).toBeNull();
    expect(bench.send()).toBe(true);
    expect(stale.confirm()).toBe(false);
    expect(active(visit).choices['IC-B2']).toBeNull();
    expect(active(visit).journal.evidence.some(e=>e.stepId==='gateway-return')).toBe(false);
  });

  it('checks a lost confirmation against the same operation, refuses a second tab and preserves the earlier slot', async () => {
    const first = boundHall('courier-escort').capture();
    const fixture = openTransferFixture(false,true), api = fixture.client(false);
    try {
      const session = await api.getSession();
      if (!session.ok || session.data.state !== 'authenticated') throw Error('Expected an isolated account');
      const auth = { ...session.data,status:'authenticated',clientGeneration:session.generation } as unknown as RuntimeState['auth'];
      const saved = JSON.stringify(first);
      const write = api.prepareSaveWrite({mode:'manual',requestId:crypto.randomUUID(),bodyBytes:Buffer.from(saved),
        confirmAdventureReplacement:false,precondition:{header:'If-None-Match',value:'*'}});
      if (!write.ok || !(await api.putSave(write.request)).ok) throw Error('Expected a bound unsigned docket');
      const keys: string[] = [];
      function tab(repair: AccessRepair) {
        const visit = createGuestCityVisit(first,{auth:()=>auth,accountBacked:()=>true,
          choice:(action,key,state)=>{keys.push(key);return api.cityChoice(action,key,state);} });
        const bench = reader(visit).incident;
        expect(bench.change(repair) && bench.send()).toBe(true);
        const offer = visit.reviewSignature(ending,repair)!;
        return {visit,offer};
      }
      const a = tab('spare-jack'), b = tab('port-reassignment');
      expect(await a.offer.confirmAccount()).toBe('declined');
      expect(keys).toHaveLength(0);
      expect(a.offer.beginWarning() && b.offer.beginWarning()).toBe(true);
      fixture.controls.loseReply = '/city/choice';
      const pending = a.offer.confirmAccount();
      expect(await a.offer.confirmAccount()).toBe('declined');
      expect(await pending).toBe('pending');
      expect(active(a.visit).choices['IC-B2']).toBeNull();
      expect(await b.offer.confirmAccount()).toBe('declined');
      expect(active(b.visit).choices['IC-B2']).toBeNull();
      expect(await a.offer.confirmAccount()).toBe('confirmed');
      expect(await a.offer.confirmAccount()).toBe('declined');
      expect(keys).toHaveLength(3);
      expect(keys[0]).toBe(keys[2]);
      expect(keys[0]).not.toBe(keys[1]);
      expect(a.visit.continueVerdict()).toBe(true);
      assertClosed(a.visit);
      const slot = await api.getSave();
      expect(slot.ok && slot.cityReconciliationRequired && slot.snapshotJson).toBe(saved);
      expect(active(a.visit).choices['IC-B2']).toMatchObject({option:ending,repair:'spare-jack',operationId:keys[0]});
      expect(await fixture.call({kind:'record-counts'})).toEqual({city_runs:1,city_operations:1,write_receipts:1,saves:1});
    } finally {api.dispose();await fixture.close();}
  });
});
