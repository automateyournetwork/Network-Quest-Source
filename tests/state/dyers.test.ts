// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import room from '../../content/spec002/rooms/C05.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { districtTopology, dyeLetter, type DyeRack } from '../../src/domain/district-dyers';
import { SaveValidator } from '../../src/services/save-validator';
import type { CampaignState } from '../../src/state/types';
import { validateTopologies } from '../../tools/validate-content';
import { capture, configured, portId } from '../fixtures/spec002/tagbridge';
import deck from '../fixtures/spec002/vlan-trunks.json';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';

const loaded = validateEpisodeCatalog([{ manifest:catalog }]);
if (!loaded.ok) throw new Error('Expected the city catalog');
const registry = loaded.registry;

describe('DL04 · Cold trial from either west socket', () => {
  const trials: [DyeRack,number,number[],string][] = [
    [{ lead:'desk', twenty:'office' },10,[0,0,0,0,1,0],''],
    [{ lead:'office', twenty:'desk' },10,[0,0,0,0,1,0],''],
    [{ lead:'desk', twenty:'desk' },20,[0,0,0,1,0,0],'allowed-20'],
    [{ lead:'office', twenty:'office' },20,[0,0,0,1,0,0],'spare-access-20'],
  ];
  for (const [rack,vid,counters,id] of trials) it('plugs ' + rack.lead + ' with 20 at ' + rack.twenty, () => {
    const map = districtTopology(rack);
    expect(validateTopologies([map],registry)).toEqual([]);
    expect(map.links.find(l => l.ends.includes('spec002:sender-nic'))!.ends).toContain(portId('west-' + rack.lead));
    const { trace, fields:f, delivered } = dyeLetter(rack,2,7);
    const west = trace.steps[0]!, east = trace.steps[1]!;
    expect(delivered).toBe(vid === 20);
    expect(trace).toMatchObject({ roomId:room.id, attempt:2, configurationRevision:7 });
    expect(Buffer.from(west.capture!)).toEqual(capture('plain'));
    expect(Buffer.from(west.egress[0]!.capture)).toEqual(capture('tag' + vid));
    expect(Buffer.from(east.capture!)).toEqual(capture('tag' + vid));
    expect(Buffer.from(east.egress[0]!.capture)).toEqual(capture('plain'));
    expect(f.before).toEqual([]); expect(f.eastBefore).toEqual([]);
    expect(f.after).toMatchObject([{ vid, portId:portId('west-' + rack.lead), mac:deck.initialState.source }]);
    expect(f.eastAfter).toMatchObject([{ vid, portId:portId('east-span'), mac:deck.initialState.source }]);
    const observed = [f.westDesk,f.westOffice,f.westRegistry,f.eastDesk,f.eastOffice,f.eastRegistry];
    expect(observed).toEqual(counters);
    if (!id) return;
    const card = deck.cases.find(c => c.id === id)!;
    const authored = configured(card.config);
    expect(observed).toEqual(card.edgeCopies);
    for (const bridge of map.devices.filter(d => d.kind === 'bridge')) {
      const reference = authored.devices.find(d => d.id === bridge.id)!;
      expect(bridge.ports).toHaveLength(reference.ports.length);
      expect(bridge.ports).toEqual(expect.arrayContaining(reference.ports));
    }
    for (const [i,step] of trace.steps.entries()) {
      const hop = card.hops[i]!;
      expect(step).toMatchObject({ ingressPortId:portId(hop.rx), classifiedVlan:{vid:hop.admitVid} });
      expect(step.egress.map(e => e.portId)).toEqual(Object.keys(hop.tx).map(portId));
    }
  });
});

const sample = example as unknown as CampaignState;
const original = sample.episodes.spec002.activeRun;
function start(first = false): CampaignState {
  const activeRun = { ...original, attempt:1, runId:sample.adventureId, roomId:room.id, safePositionId:room.id + '.entry',
    choices:{ 'IC-B1':null, 'IC-B2':null }, safeState:'stable-exploration' as const, configurationRevision:1, flags:{},
    completedObjectiveIds:original.completedObjectiveIds.slice(0, first ? 2 : 3),
    completedQuestIds:[], issuedInventory:[], dialogueEffectIds:[],
    journal:{ ...original.journal, mapRoomIds:original.journal.mapRoomIds.slice(0,5),
      evidence:original.journal.evidence.filter(e => e.roomId === 'spec002:C03') } };
  return { ...sample, episodes:{ ...sample.episodes, spec002:{ archivedRuns:[],activeRun } },
    outcomeHistory:sample.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}
const reader = new SaveValidator([]);
function check(data: CampaignState) {
  const result = reader.validateCampaignChoices(Buffer.from(JSON.stringify(data)), { adventureId:data.adventureId, ...data.episodes.spec002 });
  expect(result.ok ? true : result).toEqual(true);
  return data;
}
function bench(visit: ReturnType<typeof createGuestCityVisit>) {
  const station = visit.station();
  if (station?.kind !== 'dyers') throw new Error('Expected a dye rack');
  return station;
}
describe('IC-T077 · unrelated choice, capture and replay boundaries', () => {
  for (const move of ['keys','lead'] as const) {
    it('uses ' + move + ', files the observation across Continue and returns by both streets', () => {
      const initial = start(move === 'lead');
      const visit = createGuestCityVisit(initial);
      const rack = bench(visit);
      expect(rack.file('1','0')).toBe(false);
      rack.hint(1); rack.hint(1); rack.hint(2); rack.hint(3);
      expect(rack.hints).toHaveLength(3);
      expect(rack.send()).toBe(true);
      expect(rack.file('1','0')).toBe(false);
      expect(rack.file('0','1')).toBe(false);
      expect(rack.view.message).toMatch(/wrong district/);
      rack.adjust(move);
      expect(rack.view.sample).toBeUndefined();
      expect(rack.history[0]).toMatchObject({ stale:true, staleReason:'West rack changed' });
      expect(rack.send()).toBe(true);
      expect(rack.file('0','1')).toBe(false);
      const before = check(visit.capture());
      const reopened = createGuestCityVisit(before), working = bench(reopened);
      expect(working.proof()).toBeNull();
      expect(working.file('1','0')).toBe(true);
      expect(working.file('1','0')).toBe(false);
      expect(before.episodes.spec002.activeRun.journal.evidence.at(-1)!.fields).not.toHaveProperty('filedDesk');
      const expected = { lead:move === 'keys' ? 'desk' : 'office', admitVid:20, configurationRevision:2 };
      expect(working.proof()).toMatchObject(expected);
      expect(reopened.walk('spec002:C06')).toBe(true);
      expect(working.adjust('keys')).toBe(false);
      expect(working.send()).toBe(false);
      expect(working.hint(3)).toBeUndefined();
      expect(reopened.instruments.dyers.proof()).toMatchObject(expected);
      const atBridge = check(reopened.capture());
      expect(atBridge.episodes.spec002.activeRun.completedObjectiveIds).toEqual(initial.episodes.spec002.activeRun.completedObjectiveIds);
      const restored = createGuestCityVisit(atBridge);
      expect(restored.walk(room.id)).toBe(true);
      expect(bench(restored).proof()).toEqual(working.proof());
      expect(bench(restored).hints).toEqual(working.hints);
      expect(restored.walk('spec002:C03')).toBe(true);
      expect(restored.walk(room.id)).toBe(true);
      expect(bench(restored).proof()).toEqual(working.proof());
      expect(bench(restored).adjust(move === 'keys' ? 'lead' : 'keys')).toBe(true);
      expect(bench(restored).proof()).toBeNull();
      const back = createGuestCityVisit(check(restored.capture()));
      expect(bench(back).view.sample).toBeUndefined();
      expect(bench(back).send()).toBe(true);
      expect(bench(back).file('0','1')).toBe(false);
      expect(bench(back).proof()).toBeNull();
      check(back.capture());
    });

    it('keeps the ' + move + ' reading through the disposable PHP slot', async () => {
      const fixture = openTransferFixture(false,true), client = fixture.client(false);
      try {
        const visit = createGuestCityVisit(start()), rack = bench(visit);
        rack.adjust(move); rack.send(); rack.file('1','0');
        expect((await client.getSession()).ok).toBe(true);
        const write = client.prepareSaveWrite({ bodyBytes:Buffer.from(JSON.stringify(check(visit.capture()))),mode:'manual',
          requestId:crypto.randomUUID(),confirmAdventureReplacement:false, precondition:{ header:'If-None-Match', value:'*' } });
        if (!write.ok) throw new Error('Invalid C05 save');
        expect(await client.putSave(write.request)).toMatchObject({ ok:true });
        const result = await client.getSave();
        if (!result.ok) throw new Error('No C05 save');
        expect(result.snapshotJson).toBe(JSON.stringify(visit.capture()));
        expect(bench(createGuestCityVisit(JSON.parse(result.snapshotJson!))).proof()).toEqual(rack.proof());
      } finally { client.dispose(); await fixture.close(); }
    });
  }
  it('cannot change a filed Hall repair by practising at the other socket, even on replay', () => {
    const visit = createGuestCityVisit(structuredClone(sample));
    for (const floor of ['C11','C09','C07','C06','C05']) expect(visit.walk('spec002:' + floor)).toBe(true);
    const live = bench(visit);
    live.adjust('lead');
    live.send();
    expect(live.file('1','0')).toBe(true);
    expect(live.proof()?.lead).toBe('office');
    const candidate = check(visit.capture());
    expect(candidate.episodes.spec002.activeRun.choices).toEqual(original.choices);
    expect(candidate.episodes.spec002.activeRun.completedObjectiveIds).toEqual(original.completedObjectiveIds);
    const replay = visit.reviewReplay();
    expect(replay?.beginWarning()).toBe(true);
    expect(replay?.confirm()).toBe(true);
    expect(live.send()).toBe(false);
    expect(visit.instruments.dyers.proof()).toBeNull();
    expect(visit.ledger.activeRun.completedObjectiveIds).toEqual([]);
    expect(visit.ledger.archivedRuns.at(-1)!.choices).toEqual(original.choices);
    expect(visit.ledger.archivedRuns.at(-1)!.journal.evidence.at(-1)!.fields).toMatchObject({ filedDesk:1, filedOffice:0 });
    check(visit.capture());
  });
  it('drops stale or altered proof on resume and invalidates an earlier test on the same rack', () => {
    const visit = createGuestCityVisit(start()), rack = bench(visit);
    rack.adjust('lead'); rack.send(); rack.file('1','0');
    const candidate = check(visit.capture());
    rack.send();
    expect(rack.proof()).toBeNull();
    expect(rack.history.at(-2)!.staleReason).toBe('Earlier dye trial');
    expect(visit.capture().episodes.spec002.activeRun.attempt).toBe(2);
    check(visit.capture());
    for (const patch of [{ stale:true,staleReason:'Previous attempt' }, { fields:{ eastOffice:1 } }]) {
      const copy = structuredClone(candidate);
      const row = copy.episodes.spec002.activeRun.journal.evidence.at(-1)!;
      if (patch.fields) Object.assign(row.fields,patch.fields);
      else Object.assign(row,patch);
      expect(bench(createGuestCityVisit(copy)).proof()).toBeNull();
    }
  });
});
