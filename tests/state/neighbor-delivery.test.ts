// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { SaveValidator } from '../../src/services/save-validator';
import type { NeighborDelivery } from '../../src/state/neighbor-delivery';
import type { CampaignState } from '../../src/state/types';
import quest from '../../content/spec002/quests/neighbor-delivery.json';
import exchangeRoom from '../../content/spec002/rooms/C03.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import fixture from '../fixtures/spec002/discovery-guards.json';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import { active, move, reader, restored, walk } from './hall-walk';

const slips = fixture.discovery.cases;
function start() {
  const s = structuredClone(example as unknown as CampaignState);
  const run = s.episodes.spec002.activeRun;
  return createGuestCityVisit({ ...s, episodes:{ ...s.episodes, spec002:{ archivedRuns:[], activeRun:{
    ...run, roomId:quest.roomId, safePositionId:quest.roomId + '.entry', safeState:'safe-preparation',
    completedObjectiveIds:['spec002:O01'], choices:{'IC-B1':null,'IC-B2':null}, configurationRevision:1,
    issuedInventory:[], flags:{}, completedQuestIds:[], dialogueEffectIds:[],
    journal:{...run.journal,mapRoomIds:run.journal.mapRoomIds.slice(0,3),hypotheses:[],evidence:[],assistance:[]},
  } } }, outcomeHistory:s.outcomeHistory.filter(e=>e.episodeId==='spec001') });
}
function answer(i:number) {
  const { expected } = slips[i]!;
  return {expired:expected.expired[0] ?? 'none',local:expected.leads[0]?.[1] ?? 'hold',remote:expected.leads[0]?.[3] ?? expected.finding};
}
function stamp(desk:NeighborDelivery, ...indices:number[]) {
  for (const i of indices) {
    expect(desk.select(slips[i]!.id)).toBe(true);
    expect(desk.stamp(answer(i))?.ok).toBe(true);
  }
}

describe('IC-A04 · C03 optional delivery', () => {
  it('keeps guesses and requests for help separate from evidence and the bell checklist', () => {
    const v = start(), { delivery, clerk, exchange } = v.instruments;
    const before = active(v);
    expect(delivery.select('missing')).toBe(false);
    const copy = delivery.current!;
    copy.readings[0]!.remotePort = 'iris';
    expect(delivery.current?.readings[0]!.remotePort).toBe('leaf-7');
    expect(delivery.stamp(answer(1))?.ok).toBe(false);
    expect(delivery.stamp({...answer(0),remote:'bell-5'})?.ok).toBe(false);
    expect(active(v)).toEqual(before);
    for (const level of [1,2,2,3] as const) expect(delivery.hint(level)).toBeTruthy();
    expect(delivery.hints.map(h=>h.level)).toEqual([1,2,3]);
    expect(active(v).journal.evidence).toEqual([]);
    expect(active(v).completedQuestIds).toEqual([]);
    stamp(delivery,2,4,1,1,3);
    expect(active(v).completedQuestIds).toEqual([]);
    stamp(delivery,0,0,2);
    const after = active(v);
    expect(after.journal.evidence).toHaveLength(5);
    expect(after.completedQuestIds).toEqual([quest.id]);
    expect(after.completedObjectiveIds).toEqual(before.completedObjectiveIds);
    expect(after.choices).toEqual(before.choices);
    expect(clerk.ticket().ready).toBe(false);
    expect(exchange.current.trace).toBeFalsy();
    expect(v.stampExchange(clerk)).toBeUndefined();
    expect(v.walk('spec002:C04')).toBe(false);
    expect(v.walk('spec002:C05')).toBe(false);
    move(v,'C02');
    expect(delivery.select(slips[0]!.id)).toBe(false);
    expect(delivery.stamp(answer(0))).toBeNull();
    expect(delivery.hint(1)).toBeUndefined();
    move(v,'C03');
    const again = restored(v.capture());
    expect(again.instruments.delivery.filed).toHaveLength(5);
    expect(again.instruments.assistance.history).toEqual([]);
    expect(again.instruments.delivery.hints).toEqual(delivery.hints);
    expect(again.instruments.exchange.context.attempt).toEqual(exchange.context.attempt);
    stamp(again.instruments.delivery,0,1,2,3,4);
    expect(again.capture()).toEqual(v.capture());
  });

  it('restores only complete matching summaries, independent of a quest flag or partial observation', () => {
    const v = start();
    stamp(v.instruments.delivery,0,1,2,3,4);
    const original = v.capture(), first = active(v).journal.evidence[0]!;
    for (const patch of [
      {stale:true,staleReason:'An earlier reading'}, {observerId:'spec002:elsewhere'}, {configurationRevision:2},
      {stepId:'inspect-leaf'}, {tick:70}, {result:'delivered'}, {fields:{ageSec:[29,19]}},
      {fields:{...first.fields,runId:crypto.randomUUID()}}, {fields:{...first.fields,remainingSec:[0,21]}},
      {fields:{...first.fields,leads:[]}}, {fields:{...first.fields,records:['bell','leaf']}},
      {fields:{...first.fields,expired:['leaf']}}, {fields:{...first.fields,target:'Quay'}},
    ]) {
      const changed = structuredClone(original);
      Object.assign(changed.episodes.spec002.activeRun.journal.evidence[0]!,patch);
      const desk = createGuestCityVisit(changed).instruments.delivery;
      expect(desk.filed).toHaveLength(4);
      expect(desk.current?.id).toBe(slips[0]!.id);
    }
  });

  for (const charter of ['span-works','courier-escort'] as const) {
    it(charter + ' requires its original evidence, preserves the job on Continue and retires the slips on replay', () => {
      const v = walk(charter);
      const original = active(v), ids = reader(v).read()!.ids;
      move(v,'C09','C07','C06','C04','C03');
      const { delivery } = v.instruments;
      stamp(delivery,0,1,2,3);
      delivery.hint(1);
      stamp(delivery,4);
      move(v,'C04','C06','C07','C09','C11');
      const withJob = restored(v.capture());
      expect(active(withJob).completedQuestIds).toEqual([...original.completedQuestIds,quest.id]);
      expect(active(withJob).choices).toEqual(original.choices);
      expect(reader(withJob).read()!.ids).toEqual(ids);
      const lackingBells = structuredClone(withJob.capture()), journal = lackingBells.episodes.spec002.activeRun.journal;
      Object.assign(journal,{evidence:journal.evidence.filter(e=>e.profileId!==exchangeRoom.profile)});
      const unearned = reader(createGuestCityVisit(lackingBells));
      expect(unearned.read()?.ids.ports).toBeNull();
      expect(unearned.begin().bind()).toBe(false);
      const tray = reader(withJob).begin();
      for (const key of ['ports','address','job'] as const) expect(tray.pin(key)).toBe(true);
      expect(tray.bind()).toBe(true);
      move(withJob,'C09','C07','C06','C04','C03');
      const old = withJob.instruments.delivery;
      const replay = withJob.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      expect(active(withJob).roomId).toBe('spec002:C01');
      expect(active(withJob).completedQuestIds).toEqual([]);
      expect(withJob.instruments.delivery.filed).toEqual([]);
      expect(withJob.instruments.delivery.hints).toEqual([]);
      expect(old.stamp(answer(0))).toBeNull();
      const history = withJob.archivedRuns[0]!.journal;
      expect(history.evidence.filter(e=>e.profileId===quest.profile)).toHaveLength(5);
      expect(history.assistance.some(h=>h.objectiveId===quest.id)).toBe(true);
      restored(withJob.capture());
    });
  }

  it('writes partial then complete work through the shared PHP slot and rechecks stale and crossed fields', async () => {
    const account = openTransferFixture(false,true), api = account.client(false);
    let v = start();
    try {
      await api.getSession();
      for (const rev of [1,2]) {
        const desk = v.instruments.delivery;
        if (rev===1) { desk.hint(1); stamp(desk,0,1); }
        else { expect(desk.current?.id).toBe(slips[2]!.id); stamp(desk,2,3,4); }
        const raw = JSON.stringify(v.capture());
        const prepared = api.prepareSaveWrite({requestId:crypto.randomUUID(),mode:'manual',bodyBytes:Buffer.from(raw),
          precondition:rev===1 ? {header:'If-None-Match',value:'*'} : {header:'If-Match',value:'"save-1"'},
          confirmAdventureReplacement:false});
        if (!prepared.ok) throw Error('Expected a valid manual campaign');
        expect((await api.putSave(prepared.request)).ok).toBe(true);
        const saved = await api.getSave();
        if (!saved.ok || !saved.snapshotJson) throw Error('Expected the saved register');
        expect(saved.snapshotJson).toBe(raw);
        expect(saved.data.summary.revision).toBe(rev);
        v = restored(JSON.parse(saved.snapshotJson) as CampaignState);
        expect(v.instruments.delivery.filed).toHaveLength(rev===1 ? 2 : 5);
        expect(v.instruments.delivery.hints).toHaveLength(1);
      }
      for (const field of [{remainingSec:[0,21]}, {leads:[{observer:'Exchange',localPort:'leaf-7',neighborId:'Canopy',remotePort:'brass-2'}]}]) {
        const wrong = structuredClone(v.capture());
        Object.assign(wrong.episodes.spec002.activeRun.journal.evidence[0]!.fields,field);
        const checked = new SaveValidator([]).validateCampaignChoices(Buffer.from(JSON.stringify(wrong)),{adventureId:wrong.adventureId,...wrong.episodes.spec002});
        expect(checked.ok).toBe(false);
      }
    } finally { api.dispose(); await account.close(); }
  });
});
