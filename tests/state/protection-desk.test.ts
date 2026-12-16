// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import quest from '../../content/spec002/quests/protection-desk.json';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import type { ProtectionDesk } from '../../src/state/protection-desk';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import { active, boundHall, move, reader, restored, walk } from './hall-walk';
import { admission, inspection, witnesses } from '../fixtures/spec002/discovery-guards.json';

const records = [...admission.cases,...inspection.cases,{ id:witnesses.id, expected:{
  trail:'tap-fdb-cache', inputErrorDelta:String(witnesses.expected.inputErrorDelta),
  destinationReceipt:witnesses.expected.destinationReceipt, cause:witnesses.expected.cause,
} }];
const first = records[0]!;
const file = (desk: ProtectionDesk, cases = records) => {
  for (const slip of cases) expect(desk.file(slip.id,slip.expected),slip.id).toEqual({ok:true});
};
const filed = (desk: ProtectionDesk) => desk.read()!.filter(card=>card.attempt);
const saved = (v: ReturnType<typeof walk>) => active(v).journal.evidence.filter(e=>e.stepId==='file-protection');

describe('IC-A04 · independent casework at the Hall', () => {
  it('keeps mistakes out of the journal, preserves hints separately and records one filing per slip', () => {
    const v = walk('span-works',true), desk = reader(v).protection, initial = active(v);
    expect(desk.read()).toHaveLength(14);
    expect(desk.file('missing',{})).toBeNull();
    expect(desk.hint('missing',1)).toBe(false);
    for (const slip of records) expect(desk.file(slip.id,{})).toMatchObject({ok:false});
    expect(active(v)).toEqual(initial);
    const copy = desk.read()![0]!.card;
    if (copy.kind==='admission') copy.answer.source='wrong';
    expect(desk.file(first.id,copy.answer)).toMatchObject({ok:false});
    for (const level of [1,1,2,3] as const) expect(desk.hint(first.id,level)).toBe(true);
    expect(active(v).journal.assistance.filter(h=>h.objectiveId===quest.id).map(h=>h.level)).toEqual([1,2,3]);
    expect(saved(v)).toEqual([]);
    file(desk,records.slice(1).reverse());
    file(reader(v).protection,records.slice(1));
    expect(filed(desk)).toHaveLength(13);
    expect(active(v).completedQuestIds).not.toContain(quest.id);
    file(desk,[first,first]);
    const after = active(v);
    expect(after.completedQuestIds).toEqual([quest.id]);
    expect(saved(v)).toHaveLength(14);
    expect(new Set(saved(v).map(e=>e.caseId)).size).toBe(14);
    expect(after).toMatchObject({completedObjectiveIds:initial.completedObjectiveIds, choices:initial.choices,
      issuedInventory:initial.issuedInventory, configurationRevision:initial.configurationRevision});
    expect(reader(v).begin().bind()).toBe(false);
    expect(reader(v).incident.proof()).toBeNull();
    file(desk);
    expect(active(v)).toEqual(after);
    move(v,'C10','C11');
    expect(desk.file(first.id,first.expected)).toBeNull();
    expect(desk.hint(first.id,2)).toBe(false);
    expect(desk.read()).toBeNull();
    expect(filed(reader(v).protection)).toHaveLength(14);
    expect(filed(reader(restored(v.capture())).protection)).toHaveLength(14);
  });

  it('rechecks prior observations including the unknown policy, current run and clock', () => {
    const v = walk('span-works',true);
    file(reader(v).protection);
    const snapshot = v.capture(), missing = saved(v)[11]!;
    expect(missing.fields['permits']).toBeNull();
    for (const patch of [
      {stale:true,staleReason:'Previously filed'}, {roomId:'spec002:C10'}, {observerId:'spec002:Quay'},
      {tick:0}, {configurationRevision:2}, {stepId:'gateway-return'}, {result:'permit'},
      {fields:{...missing.fields,permits:[]}}, {fields:{...missing.fields,runId:crypto.randomUUID()}},
      {fields:{...missing.fields,trust:'trusted'}}, {fields:{...missing.fields,response:'record-local-check'}},
    ]) {
      const changed = structuredClone(snapshot);
      Object.assign(changed.episodes.spec002.activeRun.journal.evidence.find(e=>e.id===missing.id)!,patch);
      const desk = reader(createGuestCityVisit(changed)).protection;
      expect(filed(desk)).toHaveLength(13);
      expect(desk.read()![11]!.attempt).toBeUndefined();
    }
  });

  for (const charter of ['span-works','courier-escort'] as const) {
    it(charter + ' keeps the job, original hearing papers and service decision across optional play and replay', () => {
      const v = boundHall(charter), before = active(v), {protection:desk,incident} = reader(v);
      const papers = reader(v).read()!.ids;
      desk.hint(first.id,1);
      file(desk);
      const after = active(v);
      expect(after.completedQuestIds).toEqual([...before.completedQuestIds,quest.id]);
      expect(after.choices).toEqual(before.choices);
      expect(reader(v).read()!.ids).toEqual(papers);
      const span = charter==='span-works', option = span ? 'IC-E1' : 'IC-E2';
      expect(v.reviewSignature(option,'spare-jack')).toBeNull();
      expect(incident.change('spare-jack')).toBe(true);
      if (span) expect(incident.span.install()).toBe(true);
      expect(incident.send()).toBe(true);
      if (span) expect(incident.span.rehearse() && incident.span.converge() && incident.span.send()).toBe(true);
      expect(saved(v)).toHaveLength(14);
      expect(saved(v).some(e=>e.stale)).toBe(false);
      const decision = v.reviewSignature(option,'spare-jack')!;
      expect(decision.beginWarning() && decision.confirm()).toBe(true);
      expect(desk.read()).toBeNull();
      expect(v.continueVerdict()).toBe(true);
      const closed = restored(v.capture()), prior = closed.capture();
      const again = reader(closed).protection;
      file(again);
      expect(closed.capture()).toEqual(prior);
      const replay = closed.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      expect(again.file(first.id,first.expected)).toBeNull();
      expect(active(closed).roomId).toBe('spec002:C01');
      expect(active(closed).completedQuestIds).toEqual([]);
      expect(saved(closed)).toHaveLength(0);
      const history = closed.archivedRuns.at(-1)!;
      expect(history.journal.evidence.filter(e=>e.stepId==='file-protection')).toHaveLength(14);
      expect(history.journal.assistance.some(h=>h.objectiveId===quest.id)).toBe(true);
      expect(history.choices['IC-B2']!.option).toBe(option);
      restored(closed.capture());
    });
  }

  it('continues partial then complete casework through two manual revisions of one PHP slot', async () => {
    const fixture = openTransferFixture(false,true), api = fixture.client(false);
    let v = walk('span-works',true);
    try {
      await api.getSession();
      for (const rev of [1,2]) {
        const desk = reader(v).protection;
        desk.hint(first.id,2);
        file(desk,rev===1 ? records.slice(0,5) : records.slice(5));
        const raw = JSON.stringify(v.capture());
        const prepared = api.prepareSaveWrite({ requestId:crypto.randomUUID(), mode:'manual',
          precondition:rev===1 ? {header:'If-None-Match',value:'*'} : {header:'If-Match',value:'"save-1"'},
          confirmAdventureReplacement:false, bodyBytes:Buffer.from(raw) });
        if (!prepared.ok) throw Error('Invalid campaign');
        expect((await api.putSave(prepared.request)).ok).toBe(true);
        const slot = await api.getSave();
        if (!slot.ok || !slot.snapshotJson) throw Error('No snapshot');
        expect(slot.snapshotJson).toBe(raw);
        expect(slot.data.summary.revision).toBe(rev);
        v = restored(JSON.parse(raw));
        expect(filed(reader(v).protection)).toHaveLength(rev===1 ? 5 : 14);
        expect(active(v).completedQuestIds.includes(quest.id)).toBe(rev===2);
        expect(active(v).journal.assistance.filter(h=>h.objectiveId===quest.id)).toHaveLength(1);
      }
    } finally { api.dispose(); await fixture.close(); }
  });
});
