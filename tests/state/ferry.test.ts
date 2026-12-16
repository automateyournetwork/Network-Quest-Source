// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { SaveValidator } from '../../src/services/save-validator';
import { crossings, ferrySetup, isCrossing, shortName } from '../../src/domain/ferry-watch';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { validateTopologies } from '../../tools/validate-content';
import manifest from '../../content/spec002/catalog.json';
import type { CampaignState } from '../../src/state/types';
import reference from '../fixtures/spec002/lacp-wlan.json';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import room from '../../content/spec002/rooms/C10.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';

const sheet = reference.lacp;
function campaign(): CampaignState {
  const s = structuredClone(example as unknown as CampaignState);
  const run = s.episodes.spec002.activeRun;
  return { ...s, episodes: { ...s.episodes, spec002: { archivedRuns: [], activeRun: {
    ...run, roomId:room.id, safePositionId:room.id + '.entry', safeState:'safe-preparation',
    completedObjectiveIds:run.completedObjectiveIds.slice(0,2), choices:{ 'IC-B1':null,'IC-B2':null },
    issuedInventory:[], flags:{}, completedQuestIds:[], dialogueEffectIds:[], configurationRevision:1,
    journal:{ ...run.journal, mapRoomIds:run.journal.mapRoomIds.slice(0,10),
      evidence:run.journal.evidence.filter(e => e.roomId === 'spec002:C03'), assistance:[] },
  } } }, outcomeHistory:s.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}

function register(visit: ReturnType<typeof createGuestCityVisit>) {
  const station = visit.station();
  if (station?.kind !== 'ferry') throw new Error('Expected the Chainwright');
  return station;
}
const catalog = validateEpisodeCatalog([{ manifest }]);
if (!catalog.ok) throw Error('Missing Iron City');
const registry = catalog.registry;

describe('DL08 · Chain Ferry at the twin capstans', () => {
  it('owns the complete set of crossings and reads the supplied physical configurations', () => {
    expect([...crossings].sort()).toEqual(sheet.cases.map(r => r.id).sort());
    expect(room.readings).toEqual(sheet.readings);
    for (const bad of ['','constructor','__proto__','unknown']) expect(isCrossing(bad)).toBe(false);
  });

  it.each(sheet.cases)('runs the approved configuration and requires the actual result · $id', row => {
    if (!isCrossing(row.id)) throw Error(row.id);
    const { topology, config, probes } = ferrySetup(row.id);
    expect(validateTopologies([topology],registry)).toEqual([]);
    const { m1, m2 } = room.crossings[row.id];
    expect([m1,m2]).toEqual(row.members);
    expect([config.dockMode,config.quayMode]).toEqual(row.modes);
    expect(config.configuredMinimum).toBe(row.configuredMinimum);
    expect(config.deskLinkUp).toBe(row.deskLinkUp);
    expect(probes).toEqual(sheet.frames.map(f => ({ mark:f.id, source:f.src, destination:f.dst })));
    const desk = register(createGuestCityVisit(campaign()));
    const expected = sheet.bundleTables[row.expected.bundle as keyof typeof sheet.bundleTables];
    const trace = sheet.probeTraces[row.expected.trace as keyof typeof sheet.probeTraces];
    const rate = String(expected.nominalMbps);
    const count = String(trace.filter(line => line[2]).length);
    expect(desk.choose(row.id)).toBe(true);
    expect(desk.reading).toBeUndefined();
    expect(desk.inspect(2)).toBe(false);
    expect(desk.inspect(1)).toBe(true);
    expect(desk.inspect(3)).toBe(false);
    expect(desk.inspect(2)).toBe(true);
    expect(desk.file(rate,count)?.ok).toBe(false);
    expect(desk.inspect(3)).toBe(true);
    const { members, bundle, frames } = desk.reading!;
    expect(members.map(m => m.reason)).toEqual(row.expected.memberReasons);
    expect({operational:bundle.operational, nominalMbps:bundle.nominalMbps, eligible:bundle.eligible.map(shortName),
      dataMembers:bundle.dataMembers.map(shortName), stpPorts:bundle.stpPorts.map(shortName)}).toEqual(expected);
    expect(frames.map(f => [
      f.dockEgress && shortName(f.dockEgress.linkId), f.peerIngress && shortName(f.peerIngress.portId),
      f.deskReceipt && shortName(f.deskReceipt.portId) + '/' + f.deskReceipt.mark,
    ])).toEqual(trace);
    for (const wrong of ['','0','100','200','0100']) if (wrong !== rate) expect(desk.file(wrong,count)?.ok).toBe(false);
    for (const wrong of ['','0','1','2','3']) if (wrong !== count) expect(desk.file(rate,wrong)?.ok).toBe(false);
    expect(desk.records()).toEqual([]);
    expect(desk.file(rate,count)?.ok).toBe(true);
    expect(desk.file(rate,count)?.ok).toBe(true);
    expect(desk.records().map(w => w.id)).toEqual([row.id]);
  });

  it('leaves both exits open, invalidates the old crossing and ignores stale or damaged slips', () => {
    const visit = createGuestCityVisit(campaign()), desk = register(visit);
    for (const id of ['spec002:C09','spec002:C11']) {
      expect(visit.walk(id)).toBe(true);
      expect(desk.choose('lose-second')).toBe(false);
      expect(desk.inspect(1)).toBe(false);
      expect(desk.file('200','3')).toBeNull();
      expect(desk.hint(1)).toBeUndefined();
      expect(visit.walk(room.id)).toBe(true);
      expect(register(visit)).toBe(desk);
    }
    for (const step of [1,2,3] as const) desk.inspect(step);
    expect(desk.file('200','3')?.ok).toBe(true);
    expect(desk.choose('lose-second')).toBe(true);
    expect(desk.stage).toBe(0);
    expect(desk.file('100','3')?.ok).toBe(false);
    const snapshot = visit.capture();
    expect(register(createGuestCityVisit(snapshot)).crossing).toBe('lose-second');
    const entry = snapshot.episodes.spec002.activeRun.journal.evidence.at(-1)!;
    for (const patch of [{stale:true,staleReason:'expired'},{observerId:'spec002:visitor'},{roomId:'spec002:C09'},
      {configurationRevision:2},{result:'bundle-down'},{fields:{...entry.fields,receipts:0}},{fields:{m1:'eligible'}}]) {
      const broken = structuredClone(snapshot);
      Object.assign(broken.episodes.spec002.activeRun.journal.evidence.at(-1)!,patch);
      expect(register(createGuestCityVisit(broken)).records()).toEqual([]);
    }
  });

  it('restores all thirteen comparisons and 39 distinct hint uses without story credit in the synthetic slot', async () => {
    const start = campaign(), visit = createGuestCityVisit(start), desk = register(visit);
    for (const id of crossings) {
      expect(desk.choose(id)).toBe(true);
      for (const step of [1,2,3] as const) desk.inspect(step);
      const { bundle, receipts } = desk.reading!;
      for (const level of [1,1,2,3] as const) expect(desk.hint(level)).toBeTruthy();
      for (let i=0; i<2; i++) expect(desk.file(String(bundle.nominalMbps),String(receipts))?.ok).toBe(true);
    }
    expect(desk.newHints).toHaveLength(39);
    expect(desk.remaining()).toEqual([]);
    const saved = visit.capture(), run = saved.episodes.spec002.activeRun;
    expect(run.journal.evidence.filter(e => e.roomId === room.id)).toHaveLength(13);
    expect(run.completedObjectiveIds).toEqual(start.episodes.spec002.activeRun.completedObjectiveIds);
    expect(run.choices).toEqual(start.episodes.spec002.activeRun.choices);
    expect(run.completedQuestIds).toEqual([]);
    expect(visit.prepareDispatch()).toBeNull();
    const raw=Buffer.from(JSON.stringify(saved));
    const checked=new SaveValidator([]).validateCampaignChoices(raw,{adventureId:saved.adventureId,...saved.episodes.spec002});
    expect(checked.ok?true:checked).toBe(true);
    const fixture=openTransferFixture(false,true), api=fixture.client(false);
    try {
      await api.getSession();
      const write=api.prepareSaveWrite({requestId:crypto.randomUUID(),mode:'manual',bodyBytes:raw,
        precondition:{header:'If-None-Match',value:'*'},confirmAdventureReplacement:false});
      if (!write.ok) throw new Error('Expected valid campaign bytes');
      expect((await api.putSave(write.request)).ok).toBe(true);
      const restored=await api.getSave();
      if (!restored.ok || !restored.snapshotJson) throw new Error('Missing stored crossing slips');
      const again=register(createGuestCityVisit(JSON.parse(restored.snapshotJson) as CampaignState));
      expect(again.records()).toEqual(desk.records());
      expect(again.hints).toEqual(desk.hints);
      expect(again.remaining()).toEqual([]);
      expect(again.stage).toBe(0);
      expect(again.reading).toBeUndefined();
    } finally { api.dispose(); await fixture.close(); }
  });
});
