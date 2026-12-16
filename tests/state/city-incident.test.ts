// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { readCanopy } from '../../src/state/canopy-reading';
import { accessEntry, readCityIncident } from '../../src/state/city-incident';
import type { CityObservation } from '../../src/state/exchange-journal';
import { testHallGateway } from '../../src/state/hall-gateway';
import { active, boundHall, move, reader, restored, walk } from './hall-walk';

const fixes = ['port-reassignment','spare-jack'] as const;
const index = (value: string) => 'spec002:' + value;
const request = 'ffffffffffff02000000103108060001080006040001020000001031c000021f000000000000c0000201' + '00'.repeat(18) + '6972a9ce';
const reply = '02000000103102000000100108060001080006040002020000001001c0000201020000001031c000021f' + '00'.repeat(18) + '4a9cdefa';

describe('C11 · physical sockets, VLAN boundary and directed return', () => {
  for (const step of [0,2]) {
    it('keeps the failure when changing only the span at step '+step, () => {
      const trace = testHallGateway(readCanopy('span',step),null,42);
      expect(trace.fields).toMatchObject({ ingress:'C3', vid:20, repair:null, vlan20Copies:1, excluded:false,
        gatewayRequest:false, gatewayReply:false, gateway:null, replyHex:null, out:['C3 → C5'],back:[] });
      expect(trace.fields.requestHex.replaceAll(' ','')).toBe(request);
      expect(trace.steps).toHaveLength(1);
      expect(trace.steps[0]!.databaseAfter.rows).toEqual([
        {kind:'dynamic',portId:'spec002:C3',mac:'02:00:00:00:10:31',vid:20,lastSeenTick:1},
      ]);
    });
    for (const repair of fixes) {
      const pin = repair === 'spare-jack' ? 'C4' : 'C3';
      it(repair+' inspects all copies on tree step '+step, () => {
        const trace = testHallGateway(readCanopy('span',step),repair,57);
        const { fields, steps, topology } = trace;
        expect(fields).toMatchObject({ repair, ingress:pin, vid:10, gatewayRequest:true, gatewayReply:true,
          receivedAt:pin, sender:'02:00:00:00:10:31', targetIp:'192.0.2.1',gateway:'02:00:00:00:10:01',
          excluded:true, vlan20Copies:0,
          out:step ? [pin+' → C2','B2 → B1','A1 → A3'] : [pin+' → C1','A2 → A3'],
          back:step ? ['A3 → A1','B1 → B2','C2 → '+pin] : ['A3 → A2','C1 → '+pin] });
        expect(fields.requestHex.replaceAll(' ','')).toBe(request);
        expect(fields.replyHex!.replaceAll(' ','')).toBe(reply);
        expect(steps.every(s => s.reception?.outcome==='accept' && s.classifiedVlan?.vid===10)).toBe(true);
        expect(steps[0]!.excluded['spec002:C5']).toBe('outside-vlan');
        expect(steps[0]!.excluded[pin==='C4'?'spec002:C3':'spec002:C4']).toBe('no-physical-link');
        const jacks = topology.devices.flatMap(d=>d.ports).filter(p=>p.membership.mode==='access');
        expect(Object.fromEntries(jacks.map(p=>[p.id,p.membership.dataVlanId]))).toEqual({
          'spec002:A3':index('VLAN-10'), 'spec002:C3':index(pin==='C4'?'VLAN-20':'VLAN-10'),
          'spec002:C4':index('VLAN-10'), 'spec002:C5':index('VLAN-20'),
        });
        if (!step) {
          expect(steps.some(s=>s.ingressPortId===index('C2') && s.events.includes('discard-ingress') && !s.egress.length)).toBe(true);
        } else {
          expect(steps.map(s=>s.ingressPortId)).toEqual([pin,'B2','A1','A3','B1','C2'].map(index));
          expect(steps.map(s=>s.egress[0]!.portId)).toEqual(['C2','B1','A3','A1','B2',pin].map(index));
          expect(steps.map(s=>s.events.at(-1))).toEqual([...Array(3).fill('flood-broadcast'),...Array(3).fill('forward-unicast')]);
          for (const [i,s] of steps.slice(3).entries()) {
            expect(s.databaseBefore.rows).toEqual([expect.objectContaining({
              vid:10,mac:'02:00:00:00:10:31',portId:index(['A1','B2',pin][i]!),
            })]);
            expect(s.databaseAfter.rows).toContainEqual(expect.objectContaining({
              vid:10,mac:'02:00:00:00:10:01',portId:s.ingressPortId,
            }));
          }
        }
      });
    }
  }
  it('rejects an unauthored jack setting before sending', () => {
    expect(()=>testHallGateway(readCanopy('span',2),'C5' as never,1)).toThrow('Unknown Hall jack');
  });
  for (const [view,n] of [['span',1],['span',4],['root',2],['vlan',1]] as const) {
    it('rejects foreign or unsettled inputs '+view+' '+n, () => {
      expect(()=>testHallGateway(readCanopy(view,n),'spare-jack',1)).toThrow('settled Hall');
    });
  }
});

for (const charter of ['span-works','courier-escort'] as const) {
  describe('Unsigned hearing · '+charter, () => {
    for (const method of fixes) {
      it(method+' dates earlier trials and survives Save, Continue and both walks', () => {
        const v = boundHall(charter), start = active(v);
        const press = reader(v).incident;
        expect(press.read()?.repair).toBeNull();
        expect(press.send()).toBe(true);
        expect(press.read()?.checked?.fields.vlan20Copies).toBe(1);
        expect(press.proof()).toBeNull();
        expect(press.change(method)).toBe(true);
        expect(press.change(method)).toBe(false);
        expect(press.proof()).toBeNull();
        const pending = restored(v.capture()), station = reader(pending).incident;
        expect(station.read()).toMatchObject({ repair:method, checked:null, revision:start.configurationRevision+1 });
        expect(station.send()).toBe(true);
        const checked = station.proof();
        expect(checked).toMatchObject({repair:method, runId:start.runId, dispatchId:start.choices['IC-B1']!.operationId,
          fields:{gatewayReply:true,excluded:true,vlan20Copies:0}});
        const snapshot = pending.capture();
        expect(station.send()).toBe(false);
        expect(pending.capture()).toEqual(snapshot);
        expect(active(pending).journal.evidence.filter(accessEntry).map(e=>e.stale)).toEqual([true,false,false]);
        for (const outcome of ['IC-E1','IC-E2','IC-E3'] as const) {
          const review = pending.reviewSignature(outcome,outcome==='IC-E3'?null:method);
          if (outcome === 'IC-E3' || charter === 'courier-escort' && outcome === 'IC-E2') {
            expect(review?.beginWarning()).toBe(true);
            review!.cancel();
            expect(pending.capture()).toEqual(snapshot);
          } else expect(review).toBeNull();
        }
        move(pending,'C10','C11');
        expect(station.read()).toBeNull();
        expect(station.change(null)).toBe(false);
        expect(station.send()).toBe(false);
        expect(reader(pending).incident.proof()).toEqual(checked);
        const again = restored(snapshot), bench = reader(again).incident;
        expect(bench.proof()).toEqual(checked);
        expect(bench.change(method===fixes[0]?fixes[1]:fixes[0])).toBe(true);
        expect(bench.proof()).toBeNull();
        expect(bench.send()).toBe(true);
        expect(bench.proof()!.receiptId).not.toBe(checked!.receiptId);
        expect(bench.change(null)).toBe(true);
        expect(bench.proof()).toBeNull();
        expect(bench.send()).toBe(true);
        expect(bench.read()?.checked?.fields.excluded).toBe(false);
        expect(active(again)).toMatchObject({choices:start.choices, completedObjectiveIds:start.completedObjectiveIds,
          completedQuestIds:start.completedQuestIds, issuedInventory:start.issuedInventory,flags:start.flags});
        expect(active(again).journal.evidence.slice(0,start.journal.evidence.length)).toEqual(start.journal.evidence);
        expect(again.capture().outcomeHistory).toEqual(snapshot.outcomeHistory);
        expect(restored(again.capture()).capture()).toEqual(again.capture());
      });
    }
    it('rejects borrowed or modified evidence, altered return and repeat input', () => {
      const v = boundHall(charter), bench = reader(v).incident;
      expect(bench.change('C5' as never)).toBe(false);
      bench.change('spare-jack');bench.send();
      const run = active(v), witness = bench.proof()!;
      const edit = (patch:Partial<CityObservation>) => readCityIncident({...run,journal:{...run.journal,
        evidence:run.journal.evidence.map(e=>e.id===witness.receiptId ? {...e,...patch} : e)}})?.proof;
      const original = run.journal.evidence.find(e=>e.id===witness.receiptId)!;
      for (const change of [{runId:'another'},{dispatchId:'old'},{charter:'unassigned'},{docketId:'copied'},
        {settingId:null},{gatewayReply:false},{vlan20Copies:1},{gateway:'00:00:5e:00:53:01'},
        {repair:'port-reassignment'},{ingress:'C3'},{replyHex:request},{back:[]},{frames:[]},{excluded:false}]) {
        expect(edit({fields:{ ...original.fields, ...change }})).toBeNull();
      }
      for (const change of [{stale:true,staleReason:'reset'},{attempt:0},{configurationRevision:0},{caseId:'spec002:foreign'},
        {tick:5},{observerId:'spec002:other'},{stepId:'gateway-return'},{result:'local-service'}]) {
        expect(edit(change)).toBeNull();
      }
      for (const change of [{attempt:run.attempt+1},{stale:true,staleReason:'Replaced'},{caseId:'spec002:unrelated'}]) {
        expect(readCityIncident({...run,journal:{...run.journal,
          evidence:run.journal.evidence.map(e=>e.id===witness.docketId ? {...e,...change} : e)}})).toBeNull();
      }
      expect(readCityIncident({...run,attempt:run.attempt+1})?.proof).toBeNull();
      expect(readCityIncident({...run,runId:'unrelated'})).toBeNull();
      expect(readCityIncident({...run,issuedInventory:[]})).toBeNull();
      expect(readCityIncident({...run,completedQuestIds:[]})).toBeNull();
      expect(readCityIncident({...run,choices:{...run.choices,'IC-B2':{} as never}})).toBeNull();
    });
    it('requires an admitted current visit and records hints separately', () => {
      const early = walk(charter), old = early.capture(), unavailable = reader(early).incident;
      expect(unavailable.send()).toBe(false); expect(unavailable.change('spare-jack')).toBe(false);
      expect(early.capture()).toEqual(old);
      const snapshot = boundHall(charter).capture();
      let mounted = true;
      const visit = createGuestCityVisit(snapshot,{current:()=>mounted,auth:()=>{ throw Error('No identity needed'); },accountBacked:()=>false});
      const bench = reader(visit).incident, before = active(visit);
      for (const n of [1,2,3,1,3] as const) expect(bench.hint(n)).toBeTruthy();
      const after = active(visit);
      expect(after.journal.assistance.slice(before.journal.assistance.length).map(h=>h.level)).toEqual([1,2,3]);
      expect(after.journal.evidence).toEqual(before.journal.evidence);
      mounted=false;
      expect(bench.hint(2)).toBeUndefined();
      expect(bench.change('spare-jack')).toBe(false);
      expect(bench.send()).toBe(false);
      expect(active(visit)).toEqual(after);
    });
  });
}
