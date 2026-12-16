// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { readCityIncident } from '../../src/state/city-incident';
import { retryCityPreparation } from '../../src/state/encounter';
import type { RuntimeState } from '../../src/state/types';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import { active, boundHall, move, reader, restored, walk } from './hall-walk';

const order = 'IC-E3', flag = 'spec002:FLAG-span-restored';
const charters = ['span-works','courier-escort'] as const;
const reason = 'Retry from Preparation';

for (const charter of charters) describe('The Closed Postern · ' + charter, () => {
  const span = charter === 'span-works', service = span ? 'IC-E1' : 'IC-E2';

  it('needs the signed job, bound docket and an actual change or trial for Retry', () => {
    for (const visit of [walk(charter,true),walk(charter)]) {
      expect(visit.reviewSignature(order,null)).toBeNull();
      expect(visit.retryPreparation()).toBe(false);
    }
    const visit = boundHall(charter), start = visit.capture();
    expect(visit.retryPreparation()).toBe(false);
    expect(visit.reviewSignature(order,'spare-jack')).toBeNull();
    const review = visit.reviewSignature(order,null)!;
    expect(review.confirm()).toBe(false);
    expect(review.beginWarning()).toBe(true);
    review.cancel();
    expect(review.confirm()).toBe(false);
    expect(visit.capture()).toEqual(start);
    const approved = visit.reviewSignature(order,null)!;
    expect(approved.beginWarning() && approved.confirm()).toBe(true);
    expect(active(visit).journal.evidence.at(-1)?.fields).toMatchObject({isolated:true,trialId:null});
  });

  it('dates the failed request, keeps the docket and every earlier discovery, and retires the old instrument', () => {
    const first = boundHall(charter).capture(), city = first.episodes.spec002, run = city.activeRun;
    const journal = { ...run.journal, personalNotes:'C5 heard it. Did the gateway?',
      factIds:['spec002:FACT-met-arp-seal'] };
    const visit = restored({ ...first, episodes:{ ...first.episodes, spec002:{ ...city, activeRun:{ ...run,journal } } } });
    const bench = reader(visit).incident;
    expect(bench.send()).toBe(true);
    const failed = bench.read()!.receipt!;
    expect(failed.fields).toMatchObject({out:['C3 → C5'],vlan20Copies:1,gatewayReply:false});
    const stale = visit.reviewSignature(order,null)!;
    expect(stale.beginWarning()).toBe(true);
    for (const level of [1,2,3] as const) expect(bench.hint(level)).toBeTruthy();
    expect(stale.confirm()).toBe(false);
    const warning = visit.reviewSignature(order,null)!;
    expect(warning.beginWarning()).toBe(true);
    const before = structuredClone(active(visit));
    expect(before.journal.assistance.slice(-3).map(h=>h.level)).toEqual([1,2,3]);
    expect(visit.retryPreparation()).toBe(true);
    expect(warning.confirm()).toBe(false);
    expect(bench.read()).toBeNull();
    expect(bench.send() || bench.change('spare-jack') || bench.span.install()).toBe(false);
    expect(visit.retryPreparation()).toBe(false);
    const current = active(visit);
    expect(current).toEqual({ ...before, safeState:'safe-preparation', attempt:before.attempt+1,
      configurationRevision:before.configurationRevision+1, journal:{ ...before.journal,
        evidence:before.journal.evidence.map(e=>e.id===failed.id ? { ...e,stale:true,staleReason:reason } : e) } });
    expect(visit.capture().episodes.spec001).toEqual(first.episodes.spec001);
    expect(visit.capture().player).toEqual(first.player);
    expect(visit.archivedRuns).toEqual([]);
    const reloaded = restored(visit.capture());
    expect(active(reloaded)).toEqual(current);
    move(reloaded,'C10','C11');
    const next = reader(reloaded).incident;
    expect(next.read()).toMatchObject({repair:null,receipt:null,proof:null,jacks:{messenger:{port:'C3',vid:20}}});
    expect(next.send() && reloaded.retryPreparation()).toBe(true);
    expect(active(reloaded).journal.evidence.filter(e=>e.staleReason===reason).map(e=>e.attempt))
      .toEqual([before.attempt,current.attempt]);
  });

  it('cannot reuse a working route after Retry, but a new test can still earn the charter ending', () => {
    const visit = boundHall(charter);
    function test(method: 'spare-jack' | 'port-reassignment') {
      const bench = reader(visit).incident;
      expect(bench.change(method)).toBe(true);
      if (span) expect(bench.span.install()).toBe(true);
      expect(bench.send()).toBe(true);
      if (span) expect(bench.span.rehearse() && bench.span.converge() && bench.span.send()).toBe(true);
      return visit.reviewSignature(service,method)!;
    }
    const review = test('spare-jack'), isolation = visit.reviewSignature(order,null)!;
    expect(review.beginWarning() && isolation.beginWarning()).toBe(true);
    const prior = active(visit);
    expect(visit.retryPreparation()).toBe(true);
    expect(review.confirm() || isolation.confirm()).toBe(false);
    expect(visit.reviewSignature(service,'spare-jack')).toBeNull();
    const next = active(visit), bench = reader(visit).incident;
    expect(next.flags[flag]).toBeUndefined();
    expect(next.choices).toEqual(prior.choices);
    expect(bench.read()).toMatchObject({repair:null,receipt:null,proof:null,link:{settingId:null}});
    expect(bench.span.read()).toEqual(span ? {phase:'fit'} : null);
    const trials = next.journal.evidence.filter(e=>e.caseId==='spec002:gateway-check');
    expect(trials.map(e=>e.stepId)).toContain('access-probe');
    if (span) expect(trials.map(e=>e.stepId)).toContain('gateway-return');
    expect(trials.every(e=>e.stale)).toBe(true);
    const approved = test('port-reassignment');
    expect(approved.beginWarning() && approved.confirm()).toBe(true);
    expect(visit.continueVerdict()).toBe(true);
    expect(active(restored(visit.capture())).choices['IC-B2']).toMatchObject({option:service,repair:'port-reassignment'});
  });

  it('binds one signed shutdown to its actual trial, closes the hearing on return and archives it only on Replay', () => {
    const visit = boundHall(charter), start = visit.capture(), before = active(visit);
    const bench = reader(visit).incident;
    expect(bench.send()).toBe(true);
    const old = visit.reviewSignature(order,null)!;
    expect(old.beginWarning()).toBe(true);
    move(visit,'C10');
    expect(visit.retryPreparation()).toBe(false);
    move(visit,'C11');
    expect(old.confirm()).toBe(false);
    const trial = reader(visit).incident.read()!, unsigned = visit.capture();
    const review = visit.reviewSignature(order,null)!;
    expect(review.beginWarning()).toBe(true);
    expect(visit.capture()).toEqual(unsigned);
    expect(review.confirm()).toBe(true);
    expect(review.confirm()).toBe(false);
    expect(visit.awaitingDebrief).toBe(true);
    expect(visit.walk('spec002:C10') || visit.retryPreparation() || visit.canReplay).toBe(false);
    expect(visit.continueVerdict()).toBe(true);
    expect(visit.continueVerdict()).toBe(false);
    const signed = active(visit), receipt = signed.journal.evidence.at(-1)!;
    expect(signed.safeState).toBe('safe-continue');
    expect(signed.completedObjectiveIds).toEqual([...before.completedObjectiveIds,'spec002:O07']);
    expect(signed.choices['IC-B1']).toEqual(before.choices['IC-B1']);
    expect(signed.choices['IC-B2']).toMatchObject({option:order,repair:null,caveatIds:[],evidenceIds:[receipt.id]});
    expect(receipt).toMatchObject({stepId:'isolate-segment',result:'deliberate-isolation',stale:false,
      attempt:trial.attempt,configurationRevision:trial.revision,
      fields:{...trial.link,isolated:true,trialId:trial.receipt!.id,jack:'C3',vid:20}});
    expect(visit.capture().outcomeHistory).toEqual([...start.outcomeHistory,
      {episodeId:'spec002',runId:before.runId,operationId:signed.choices['IC-B2']!.operationId}]);
    const back = restored(visit.capture());
    move(back,'C12','C11');
    expect(back.retryPreparation()).toBe(false);
    expect(back.reviewSignature(order,null)).toBeNull();
    expect(back.reviewSignature(service,'port-reassignment')).toBeNull();
    expect(reader(back).incident.read()).toBeNull();
    const replay = back.reviewReplay()!;
    expect(replay.beginWarning() && replay.confirm()).toBe(true);
    expect(back.archivedRuns).toMatchObject([{runId:signed.runId,choices:signed.choices}]);
    expect(active(back)).toMatchObject({roomId:'spec002:C01',completedObjectiveIds:[],issuedInventory:[],
      choices:{'IC-B1':null,'IC-B2':null},journal:{evidence:[]}});
    expect(back.capture().episodes.spec001).toEqual(start.episodes.spec001);
  });

  it('holds the unsigned setup on a lost reply and checks the same operation without writing the slot', async () => {
    const source = boundHall(charter).capture(), saved = JSON.stringify(source);
    const fixture = openTransferFixture(false,true), api = fixture.client(false);
    try {
      const session = await api.getSession();
      if (!session.ok || session.data.state !== 'authenticated') throw Error('Expected a synthetic account');
      const auth = { ...session.data,status:'authenticated',clientGeneration:session.generation } as unknown as RuntimeState['auth'];
      const write = api.prepareSaveWrite({mode:'manual',requestId:crypto.randomUUID(),bodyBytes:Buffer.from(saved),
        confirmAdventureReplacement:false,precondition:{header:'If-None-Match',value:'*'}});
      if (!write.ok || !(await api.putSave(write.request)).ok) throw Error('Expected an earlier unsigned save');
      const keys: string[] = [];
      const tab = () => createGuestCityVisit(source,{auth:()=>auth,accountBacked:()=>true,
        choice:(action,key,state)=>{keys.push(key);return api.cityChoice(action,key,state);} });
      const visit = tab(), other = tab().reviewSignature(order,null)!;
      const bench = reader(visit).incident;
      expect(bench.send()).toBe(true);
      const review = visit.reviewSignature(order,null)!;
      expect(await review.confirmAccount()).toBe('declined');
      expect(keys).toHaveLength(0);
      expect(review.beginWarning() && other.beginWarning()).toBe(true);
      fixture.controls.loseReply = '/city/choice';
      const waiting = review.confirmAccount();
      expect(await review.confirmAccount()).toBe('declined');
      expect(await waiting).toBe('pending');
      review.cancel();
      expect(visit.retryPreparation() || visit.walk('spec002:C10') || bench.change('spare-jack')).toBe(false);
      expect(visit.reviewReplay()).toBeNull();
      expect(visit.reviewSignature(order,null)).toBeNull();
      expect(active(visit).choices['IC-B2']).toBeNull();
      expect(await other.confirmAccount()).toBe('declined');
      expect(await review.confirmAccount()).toBe('confirmed');
      expect(keys).toHaveLength(3);
      expect(keys[2]).toBe(keys[0]);
      expect(keys[1]).not.toBe(keys[0]);
      expect(visit.continueVerdict()).toBe(true);
      expect(active(visit).choices['IC-B2']).toMatchObject({option:order,operationId:keys[0]});
      const slot = await api.getSave();
      expect(slot.ok && slot.cityReconciliationRequired && slot.snapshotJson).toBe(saved);
      expect(await fixture.call({kind:'record-counts'})).toEqual({city_runs:1,city_operations:1,write_receipts:1,saves:1});
    } finally {api.dispose();await fixture.close();}
  });
});

it('rewinds a fitted span before its first test without staling another C11 case or overflowing a counter', () => {
  const visit = boundHall('span-works');
  expect(reader(visit).incident.span.install()).toBe(true);
  const run = active(visit), view = readCityIncident(run)!;
  const unrelated = { ...run.journal.evidence.at(-1)!,id:crypto.randomUUID(),caseId:'spec002:other' };
  const withCase = { ...run,journal:{ ...run.journal,evidence:[...run.journal.evidence,unrelated] } };
  expect(retryCityPreparation(withCase,view)?.journal.evidence.at(-1)).toEqual(unrelated);
  expect(retryCityPreparation({...run,runId:crypto.randomUUID()},view)).toBeNull();
  for (const field of ['attempt','configurationRevision']) {
    const full = {...run,[field]:Number.MAX_SAFE_INTEGER};
    expect(retryCityPreparation(full,readCityIncident(full))).toBeNull();
  }
  expect(visit.retryPreparation()).toBe(true);
  expect(active(visit).journal.evidence.at(-1)).toMatchObject({stale:true,staleReason:reason});
  expect(reader(visit).incident.span.read()).toEqual({phase:'fit'});
});

it('leaves the Exchange draft, pinned hypothesis, comparison and assistance available after a Hall retry', () => {
  const visit = restored(boundHall('courier-escort').capture());
  move(visit,'C09','C07','C06','C05','C03');
  const { notebook,exchange,assistance } = visit.instruments;
  expect(notebook.pin('Which port will answer?')).toBe(true);
  exchange.send('A');
  notebook.comparisonKey = notebook.receipts().at(-1)!.key;
  notebook.draft = 'I should compare the reply with the first bell.';
  assistance.reveal('method',exchange.context.attempt);
  const saved = active(visit).journal;
  move(visit,'C05','C06','C07','C09','C11');
  const press = reader(visit), orders = visit.orders();
  expect(press.read()?.earned).toBe(true);
  expect(press.incident.send() && visit.retryPreparation()).toBe(true);
  expect(press.read()).toBeNull();
  expect(orders.current()).toBeNull();
  expect(reader(visit).read()?.earned).toBe(true);
  expect(active(visit).journal.hypotheses).toEqual(saved.hypotheses);
  expect(active(visit).journal.assistance).toEqual(saved.assistance);
  move(visit,'C09','C07','C06','C05','C03');
  const live = visit.instruments;
  expect(live.notebook.draft).toBe('I should compare the reply with the first bell.');
  expect(live.notebook.receipts().at(-1)?.key).toBe(live.notebook.comparisonKey);
  expect(live.assistance.history).toEqual(assistance.history);
  live.exchange.send('B');
  expect(live.notebook.assess(0,live.notebook.receipts().at(-1)!.key,'supports')).toBe(true);
  expect(active(restored(visit.capture())).journal.hypotheses[0]?.assessment?.interpretation).toBe('supports');
});
