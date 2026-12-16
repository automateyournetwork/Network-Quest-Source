// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { crewAccess } from '../../src/state/city-walk';
import { jobReceipt } from '../../src/state/crew-orders';
import type { CityObservation } from '../../src/state/exchange-journal';
import { active, move, reader, restored, walk } from './hall-walk';

describe('O06 · three clips, one active charter', () => {
  it('shows an early visitor the missing papers without awarding anything', () => {
    const v = walk('span-works',true);
    const before = active(v);
    const press = reader(v), tray = press.begin();
    expect(press.read()).toMatchObject({ready:false,ids:{ports:null,address:null,job:null}});
    for (const key of ['ports','address','job'] as const) expect(tray.pin(key)).toBe(false);
    expect(tray.bind()).toBe(false);
    expect(active(v)).toEqual(before);
  });
  for (const crew of ['span-works','courier-escort'] as const) {
    it(crew + ' binds originals once, keeps one docket on Continue and archives it on Replay', () => {
      const v = restored(walk(crew).capture());
      const before = active(v), press = reader(v);
      expect(press.read()).toMatchObject({ready:true,earned:false});
      expect(crewAccess(before)?.hallAction).toBeNull();
      const a = press.begin(), b = press.begin();
      for (const level of [1,1,2,3] as const) expect(press.hint(level)).toBeTruthy();
      expect(active(v).journal.assistance.filter(h => h.roomId === 'spec002:C11')).toHaveLength(3);
      for (const tray of [a,b]) {
        expect(tray.pin('job')).toBe(true);
        expect(tray.pin('job')).toBe(false);
        expect(tray.pin('ports')).toBe(true);
        expect(tray.bind()).toBe(false);
        expect(tray.pin('address')).toBe(true);
      }
      expect(active(v).issuedInventory).toEqual([]);
      expect(a.bind()).toBe(true);
      expect(a.bind()).toBe(false);
      expect(b.bind()).toBe(false);
      const after = active(v);
      expect(after.completedObjectiveIds).toEqual([...before.completedObjectiveIds,'spec002:O06']);
      expect(after.issuedInventory).toEqual([{ itemId:'spec002:ITEM-hearing-docket',quantity:1 }]);
      expect(after.completedQuestIds).toEqual(before.completedQuestIds);
      expect(after.choices).toEqual(before.choices);
      const rows = after.journal.evidence.filter(e=>e.roomId==='spec002:C11');
      expect(rows).toHaveLength(1);
      const { fields } = rows[0]!;
      expect(fields).toMatchObject({charter:crew,commission:jobReceipt(before)!.id,dispatchId:before.choices['IC-B1']!.operationId,runId:before.runId});
      expect(fields['portLedger']).toHaveLength(8);
      expect(fields['addressSheet']).toHaveLength(2);
      const ids = [...fields['portLedger'] as string[],...fields['addressSheet'] as string[],fields['commission']];
      expect(new Set(ids).size).toBe(11);
      expect(ids.every(id=>before.journal.evidence.some(e=>e.id===id && !e.stale))).toBe(true);
      const next = restored(v.capture());
      const old = reader(next);
      expect(old.read()).toMatchObject({ready:false,earned:true});
      expect(old.begin().pin('ports')).toBe(false);
      expect(crewAccess(active(next))?.hallAction).toBeTruthy();
      const preview = next.reviewSignature('IC-E3',null)!;
      expect(preview.confirm()).toBe(false);
      expect(preview.beginWarning()).toBe(true);
      preview.cancel();
      expect(next.capture()).toEqual(v.capture());
      const replay = next.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      expect(old.read()).toBeNull();
      expect(next.archivedRuns).toHaveLength(1);
      expect(active(next).roomId).toBe('spec002:C01');
      expect(active(next).issuedInventory).toEqual([]);
      expect(active(next).completedQuestIds).toEqual([]);
      expect(active(next).journal.evidence).toEqual([]);
      restored(next.capture());
    });
    it(crew + ' keeps the original address sheet after a later trial on the same quay', () => {
      const v = walk(crew);
      const press = reader(v), original = press.read()!;
      const draft = press.begin();
      for (const key of ['address','ports','job'] as const) expect(draft.pin(key)).toBe(true);
      expect(draft.bind()).toBe(true);
      move(v,'C09','C07','C06','C04');
      const q = v.instruments.quay;
      const span = crew==='span-works';
      q.load(span?'remote':'alternate',span?'miss':'hit','00:00:00:00:00:00');
      if (span) {
        q.ask('ff:ff:ff:ff:ff:ff','192.0.2.1');
        q.listen();
      }
      q.stamp('00:00:5e:00:53:01',span?'198.51.100.7':'203.0.113.42');
      expect(q.file('gateway')).toBe(true);
      move(v,'C06','C07','C09','C11');
      const viewed = reader(restored(v.capture())).read()!;
      expect(viewed.ids).toEqual(original.ids);
      expect(viewed.gateway?.stale).toBe(true);
      expect(viewed.ready).toBe(false);
    });
    it(crew + ' drops drafts and old handles on close or when walking away', () => {
      const v = walk(crew), first = reader(v);
      const closed = first.begin(), left = first.begin();
      for (const tray of [closed,left]) for (const key of ['address','job','ports'] as const) expect(tray.pin(key)).toBe(true);
      closed.cancel();
      expect(closed.bind()).toBe(false);
      expect(restored(v.capture()).capture()).toEqual(v.capture());
      move(v,'C09','C11');
      expect(first.read()).toBeNull();
      expect(left.bind()).toBe(false);
      expect(reader(v).begin().bind()).toBe(false);
      expect(active(v).issuedInventory).toEqual([]);
    });
    it(crew + ' refuses the other charter and a same-charter paper from a prior run', () => {
      const here = active(walk(crew));
      const opposite = crew === 'span-works' ? 'courier-escort' : 'span-works';
      for (const other of [crew,opposite]) {
        const snapshot = walk(crew).capture(), next = snapshot.episodes.spec002.activeRun;
        const proof = jobReceipt(other === crew ? here : active(walk(opposite)))!;
        const original = jobReceipt(next)!;
        const copied = other === crew ? proof : { ...proof,fields:{...proof.fields,
          runId:next.runId, dispatchId:next.choices['IC-B1']!.operationId, jobId:original.fields['jobId'] } };
        Object.assign(next.journal,{evidence:next.journal.evidence.map(e=>e.id===original.id ? copied : e)});
        const v = createGuestCityVisit(snapshot), press = reader(v);
        expect(press.read()?.job).toBeNull();
        expect(press.begin().pin('job')).toBe(false);
      }
    });
    it(crew + ' cannot transfer a complete draft to a fresh run', () => {
      const v = walk(crew), press = reader(v), draft = press.begin();
      for (const key of ['address','ports','job'] as const) expect(draft.pin(key)).toBe(true);
      const prior = active(v).runId;
      const replay = v.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      expect(active(v).runId).not.toBe(prior);
      expect(draft.bind()).toBe(false);
      expect(press.read()).toBeNull();
      expect(active(v).issuedInventory).toEqual([]);
      expect(active(v).completedObjectiveIds).toEqual([]);
    });
    it(crew + ' rejects missing, guessed, stale and crossed evidence independently of the quest list', () => {
      const source = walk(crew).capture();
      const check = (match: (e: CityObservation) => boolean, patch?: Partial<CityObservation>) => {
        const snapshot = structuredClone(source), run = snapshot.episodes.spec002.activeRun;
        const i = run.journal.evidence.findIndex(match);
        expect(i).toBeGreaterThanOrEqual(0);
        const rows = [...run.journal.evidence];
        if (patch) rows[i] = { ...rows[i]!, ...patch };
        else rows.splice(i,1);
        Object.assign(run.journal,{evidence:rows});
        const v = createGuestCityVisit(snapshot), press = reader(v), tray = press.begin();
        expect(press.read()?.ready).toBe(false);
        for (const key of ['address','job','ports'] as const) tray.pin(key);
        expect(tray.bind()).toBe(false);
        expect(active(v).issuedInventory).toEqual([]);
      };
      const receipt = jobReceipt(source.episodes.spec002.activeRun)!;
      const assigned = (e: CityObservation) => e.id === receipt.id;
      check(assigned);
      check(assigned,{stale:true,staleReason:'Earlier trial'});
      for (const key of ['runId','dispatchId','jobId']) check(assigned,{fields:{...receipt.fields,[key]:crypto.randomUUID()}});
      check(assigned,{fields:{...receipt.fields,...(crew === 'span-works' ? {installed:true} : {receivedAt:'spec002:C3'})}});
      check(e=>e.stepId==='reply-arrived');
      check(e=>e.stepId==='reply-arrived',{tick:3});
      check(e=>e.stepId==='reply-arrived',{configurationRevision:1});
      check(e=>e.stepId==='A-to-B-0',{stale:true,staleReason:'Earlier Exchange attempt'});
      check(e=>e.fields['filed']==='peer',{stale:true,staleReason:'Earlier Quay trial'});
      check(e=>e.stepId==='A-to-B-0');
      check(e=>e.stepId==='B-to-A-1');
      check(e=>e.stepId==='A-to-B-2');
      check(e=>e.stepId==='read-east');
      check(e=>e.fields['filedVid']===20);
      check(e=>e.fields['filed']==='gateway');
      check(e=>e.fields['filed']==='peer');
    });
  }
});
