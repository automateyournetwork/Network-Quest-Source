// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { escortLetter } from '../../src/domain/escorted-letter';
import { shortId } from '../../src/state/canopy-reading';

import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { SaveValidator } from '../../src/services/save-validator';
import { crewAccess } from '../../src/state/city-walk';
import { jobReceipt } from '../../src/state/crew-orders';
import type { CanopyPrediction } from '../../src/state/canopy-test';
import type { CampaignState } from '../../src/state/types';
import stable from '../fixtures/spec002/tree-stable.json';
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

describe('A working station on the surviving line', () => {
  it('transports all three fresh DL05 images across the DL07 bridge pairs with independent tables', () => {
    const result = escortLetter(5);
    const [ask, reply, letter] = result.trips;
    const route = [['C3','C2'],['B2','B1'],['A1','A3']];
    expect(result.trips.map(trip => trip.steps.map(s => [shortId(s.ingressPortId!),shortId(s.egress[0]!.portId)])))
      .toEqual([route,[['A3','A1'],['B1','B2'],['C2','C3']],route]);
    expect(result.trips.map(trip => shortId(trip.receivedAt))).toEqual(['A3','C3','A3']);
    expect(result.reply.senderHardware).toBe('00:00:5e:00:53:01');
    expect(result.reply.senderProtocol).toBe('192.0.2.1');
    expect(result.envelope.ethernet.dst).toBe(result.reply.senderHardware);
    expect(result.envelope.ip.dst).toBe('198.51.100.7');
    for (const [index,trip] of result.trips.entries()) {
      expect(trip.capture).toEqual(result.press.trace[index]!.bridge.capture);
      for (const step of trip.steps) {
        expect(step.classifiedVlan?.vid).toBe(10);
        expect(step.reception?.outcome).toBe('accept');
        expect(step.egress).toHaveLength(1);
      }
    }
    expect(ask!.steps.every(s=>!s.databaseBefore.rows.length)).toBe(true);
    expect(reply!.steps.every(s=>s.databaseBefore.rows.length===1)).toBe(true);
    expect(letter!.steps.every(s=>s.databaseBefore.rows.length===2)).toBe(true);
  });
});

type Visit = ReturnType<typeof createGuestCityVisit>;
const prediction: CanopyPrediction = {
  ends: Object.fromEntries(Object.entries(stable.settledTree.ends).map(([id,e])=>[id,e.role+' / '+e.state])),
  quiet:'reports', via:'C2', next:'root / forwarding', cost:'8',
};
function preparation() {
  const v = createGuestCityVisit(campaign());
  const c = court(v);
  c.judge('Alder','priority');
  c.choose('survivors');
  c.judge('Birch','mac');
  expect(v.walk('spec002:C09')).toBe(true);
  return v;
}
function deliver(v: Visit) {
  const {test} = v.orders();
  expect(test.start(prediction)).toBe('');
  for (let n=1; n<=4; ++n) expect(test.move(1)?.step).toBe(n);
  expect(test.confirm('reply')).toBe('');
  expect(v.prepareDispatch()?.kind).toBe('ready');
}
function valid(snapshot: CampaignState) {
  const check = new SaveValidator([]).validateCampaignChoices(Buffer.from(JSON.stringify(snapshot)),
    { adventureId:snapshot.adventureId, ...snapshot.episodes.spec002 });
  expect(check.ok || check).toBe(true);
}

describe('O05 field transfer', () => {
  it('requires both Court records on a first test and no scored work in rehearsal', () => {
    const v = createGuestCityVisit(campaign());
    court(v).judge('Alder','priority');
    expect(v.walk('spec002:C09')).toBe(true);
    const {test} = v.orders();
    expect(test.start(prediction)).toMatch(/both hearings/);
    expect(test.move(1)).toBeNull();
    expect(test.confirm('reply')).toBeTruthy();
    expect(v.prepareDispatch()).toBeNull();
  });
  it('keeps a first field test while other districts are unfinished', () => {
    const snapshot = preparation().capture();
    Object.assign(snapshot.episodes.spec002.activeRun,{completedObjectiveIds:['spec002:O01','spec002:O02']});
    const v = createGuestCityVisit(snapshot);
    const {test} = v.orders();
    expect(test.start(prediction)).toBe('');
    for (let i=0;i<4;i++) test.move(1);
    expect(test.confirm('reply')).toBe('');
    expect(test.needsDistricts()).toBe(true);
    expect(test.gate()).toContain('other stamps');
    expect(test.start(prediction)).toBeTruthy();
    expect(v.reviewSignature('span-works',null)).toBeNull();
    valid(v.capture());
  });
  for (const id of Object.keys(prediction.ends)) it('refuses another mark at '+id, () => {
    const v = preparation(), desk = v.orders();
    expect(desk.test.start({...prediction, ends:{ ...prediction.ends, [id]:'root / discarding' }})).toContain(id);
    expect(desk.test.reading).toBeNull();
    expect(v.prepareDispatch()).toBeNull();
  });
  for (const change of [{ via:'C1' },{ cost:'4' },{ quiet:'broken' },{ next:'alternate / discarding' }]) {
    it('rejects '+JSON.stringify(change), () => {
      const v = preparation(), desk=v.orders();
      expect(desk.test.start({...prediction,...change})).toBeTruthy();
      expect(v.prepareDispatch()).toBeNull();
    });
  }
  it('refuses the probe, replay, backstep, old controller and repeated receipt', () => {
    const v = preparation(), desk = v.orders(), {test} = desk;
    desk.hint(1); desk.hint(1); desk.hint(2); desk.hint(3);
    expect(test.start(prediction)).toBe('');
    expect(test.move(4)).toBeNull();
    for (const state of [1,2,3]) {
      expect(test.move(1)?.step).toBe(state);
      expect(test.confirm('reply')).toBeTruthy();
      expect(v.prepareDispatch()).toBeNull();
    }
    expect(test.move(1)?.confirmed).toBe(true);
    expect(test.confirm('probe')).toBeTruthy();
    expect(test.move(-1)?.confirmed).toBe(false);
    expect(test.confirm('reply')).toBeTruthy();
    test.cancel();
    expect(test.confirm('reply')).toBeTruthy();
    test.start(prediction);
    for (let i=0;i<4;i++) test.move(1);
    v.walk('spec002:C07'); v.walk('spec002:C09');
    expect(test.confirm('reply')).toBeTruthy();
    deliver(v);
    const proof = v.orders().test.receipt!;
    expect(proof.fields).toMatchObject({rootCost:8,returnReceived:true,receivedAt:'spec002:C3',
      out:['C3 → C2','B2 → B1','A1 → A3'],back:['A3 → A1','B1 → B2','C2 → C3']});
    const first = v.capture();
    valid(first);
    const active = first.episodes.spec002.activeRun;
    expect(active.journal.assistance.filter(h=>h.roomId==='spec002:C09')).toHaveLength(3);
    expect(active.completedObjectiveIds.filter(id=>id==='spec002:O05')).toHaveLength(1);
    const stale = structuredClone(first);
    const previous = stale.episodes.spec002.activeRun.journal.evidence.find(e=>e.id===proof.id)!;
    Object.assign(previous,{stale:true,staleReason:'Previous attempt'});
    const resumed = createGuestCityVisit(stale);
    expect(resumed.prepareDispatch()?.kind).toBe('retest');
    expect(resumed.reviewSignature('span-works',null)).toBeNull();
    deliver(resumed);
    const newer = resumed.orders().test.receipt!;
    expect(newer.id).not.toBe(proof.id);
    expect(newer.attempt).toBe(proof.attempt+1);
    valid(resumed.capture());
  });
});

for (const charter of ['span-works','courier-escort'] as const) {
  const span = charter === 'span-works', other = span ? 'courier-escort':'span-works';
  const target = span ? 'spec002:C07':'spec002:C04';
  function issue(v: Visit) {
    const offsite = v.orders();
    expect(offsite.escort('ask')).toBeTruthy();
    expect(offsite.match('A2','C1')).toBeTruthy();
    for (const id of ['C07','C06','C04']) {
      expect(v.walk('spec002:'+id)).toBe(true);
      if (id === 'C07') expect(court(v).judge('Alder','priority')?.ok).toBe(true);
      if (v.roomId!==target) {
        expect(crewAccess(v.ledger.activeRun)?.job).toBeNull();
        expect(v.orders().escort('ask')).toBeTruthy();
        expect(v.orders().match('A2','C1')).toBeTruthy();
      }
    }
    const q = v.station();
    if (q?.kind!=='quay') throw new Error('Expected Quay');
    q.load('remote','miss','00:00:00:00:00:00');
    q.ask('ff:ff:ff:ff:ff:ff','192.0.2.1'); q.listen();
    q.stamp('00:00:5e:00:53:01','198.51.100.7');
    expect(q.file('gateway')).toBe(true);
    expect(v.ledger.activeRun.completedQuestIds).toEqual([]);
    if (span) { v.walk('spec002:C06'); v.walk('spec002:C07'); }
    const desk = v.orders();
    desk.hint(1); desk.hint(3);
    if (span) {
      expect(desk.escort('ask')).toBeTruthy();
      for (const [a,c] of [['A1','C1'],['A2','C2'],['C1','A2'],['A2','A1']] as const) expect(desk.match(a,c)).toBeTruthy();
      expect(desk.match('A2','C1')).toBe('');
    } else {
      expect(desk.match('A2','C1')).toBeTruthy();
      expect(desk.escort('file','gateway')).toBeTruthy();
      expect(desk.escort('ask')).toBe('');
      expect(desk.escort('address','00:00:5e:00:53:01')).toBeTruthy();
      expect(desk.escort('listen')).toBe('');
      for (const mac of ['ff:ff:ff:ff:ff:ff','00:00:5e:00:53:0b','192.0.2.1']) expect(desk.escort('address',mac)).toBeTruthy();
      expect(desk.escort('address','0000.5E00.5301')).toBe('');
      expect(desk.escort('step')).toBe('');
      expect(desk.escort('file','gateway')).toBeTruthy();
      expect(desk.escort('step')).toBe('');
      expect(desk.escort('file','remote')).toBeTruthy();
      expect(desk.escort('file','gateway')).toBe('');
    }
    expect(desk.match('A2','C1')).toBeTruthy();
    expect(desk.escort('ask')).toBeTruthy();
    const candidate = v.capture();
    const run = candidate.episodes.spec002.activeRun;
    expect(run.completedQuestIds).toEqual(['spec002:QUEST-'+(span?'span-work-order':'courier-receipt')]);
    expect(run.completedObjectiveIds).not.toContain('spec002:O06');
    expect(run.flags['spec002:FLAG-span-restored']).not.toBe(true);
    expect(jobReceipt(run)?.fields).toMatchObject(span?{alder:'A2',cedar:'C1',installed:false}:
      {gateway:'00:00:5e:00:53:01',receivedAt:'spec002:A3',via:['C3 → C2','B2 → B1','A1 → A3']});
    expect(crewAccess(run)?.job).toBeNull();
    valid(candidate);
    const wrongRun = structuredClone(run);
    Object.assign(jobReceipt(wrongRun)!.fields,{dispatchId:crypto.randomUUID()});
    expect(jobReceipt(wrongRun)).toBeUndefined();
    const stale = structuredClone(run);
    Object.assign(jobReceipt(stale)!,{stale:true});
    expect(jobReceipt(stale)).toBeUndefined();
    if (!span) {
      q.reset();
      q.load('remote','miss','00:00:00:00:00:00');
      q.ask('ff:ff:ff:ff:ff:ff','192.0.2.1'); q.listen();
      q.stamp('00:00:5e:00:53:01','198.51.100.7');
      q.file('gateway');
      const latest = v.capture();
      const now = latest.episodes.spec002.activeRun;
      const letters = now.journal.evidence.filter(e=>e.caseId==='spec002:gateway-miss' && e.stepId==='ipv4-letter');
      expect(new Set(letters.map(e=>e.attempt)).size).toBe(3);
      expect(jobReceipt(now)?.id).toBe(jobReceipt(run)?.id);
      valid(latest);
    }
    return candidate;
  }
  it(charter+' is exclusive through cancel, confirmation, job, return and replay', () => {
    const v = preparation();
    deliver(v);
    const ready = v.capture();
    const canceled = v.reviewSignature(other,null)!;
    expect(canceled.beginWarning()).toBe(true);
    canceled.cancel();
    expect(canceled.confirm()).toBe(false);
    expect(v.capture()).toEqual(ready);
    const review = v.reviewSignature(charter,null)!;
    expect(review.beginWarning()).toBe(true);
    expect(review.confirm()).toBe(true);
    expect(review.confirm()).toBe(false);
    expect(v.reviewSignature(other,null)).toBeNull();
    expect(v.orders().test.start(prediction)).toBeTruthy();
    const after = issue(v), old = v.orders();
    const restore = createGuestCityVisit(after);
    expect(crewAccess(restore.ledger.activeRun)?.completed).toBe(true);
    expect(restore.orders().match('A2','C1')).toBeTruthy();
    expect(restore.orders().escort('ask')).toBeTruthy();
    const replay = v.reviewReplay()!;
    expect(replay.beginWarning() && replay.confirm()).toBe(true);
    expect(old.match('A2','C1')).toBeTruthy();
    expect(old.escort('ask')).toBeTruthy();
    expect(v.roomId).toBe('spec002:C01');
    expect(v.ledger.activeRun.completedQuestIds).toEqual([]);
    expect(jobReceipt(v.ledger.activeRun)).toBeUndefined();
    expect(v.archivedRuns[0]!.choices['IC-B1']?.option).toBe(charter);
    valid(v.capture());
  });
  it(charter+' uses a fresh transfer and local PHP authority, then reopens the filed job after a manual save',async () => {
    const fx=openTransferFixture(false,true), api=fx.client(false);
    try {
      await api.getSession();
      const v=preparation();
      const save = async (c:CampaignState,initial=false) => {
        const write=api.prepareSaveWrite({requestId:crypto.randomUUID(),mode:'manual',bodyBytes:Buffer.from(JSON.stringify(c)),
          precondition:initial?{header:'If-None-Match',value:'*'}:{header:'If-Match',value:'"save-1"'},confirmAdventureReplacement:false});
        if (!write.ok) throw new Error('Cannot prepare save');
        expect(await api.putSave(write.request)).toMatchObject({ok:true});
      };
      await save(v.capture(),true);
      deliver(v);
      const dispatch = v.reviewSignature(charter,null)!;
      expect(dispatch.beginWarning() && dispatch.confirm()).toBe(true);
      const signed=v.capture(), id=signed.episodes.spec002.activeRun.choices['IC-B1']!.operationId;
      expect(await api.cityChoice('IC-B1',id,signed)).toMatchObject({ok:true,data:{current:true}});
      const earlier=await api.getSave();
      if (!earlier.ok || !earlier.snapshotJson) throw new Error('Missing earlier slot');
      expect(JSON.parse(earlier.snapshotJson).episodes.spec002.activeRun.choices['IC-B1']).toBeNull();
      const candidate=issue(v);
      await save(candidate);
      const receipt=await api.getSave();
      if (!receipt.ok || !receipt.snapshotJson) throw new Error('Missing filed slot');
      const reopened=createGuestCityVisit(JSON.parse(receipt.snapshotJson));
      expect(jobReceipt(reopened.ledger.activeRun)?.fields['dispatchId']).toBe(id);
      expect(crewAccess(reopened.ledger.activeRun)?.completed).toBe(true);
      expect(reopened.reviewSignature(other,null)).toBeNull();
    } finally { api.dispose(); await fx.close(); }
  });
}
