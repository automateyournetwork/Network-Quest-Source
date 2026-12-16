// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import room from '../../content/spec002/rooms/C06.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { crossLetter, fitLoom, type Crossing } from '../../src/domain/tagbridge';
import { SaveValidator } from '../../src/services/save-validator';
import { nativeFinding } from '../../src/state/tagbridge';
import type { CampaignState } from '../../src/state/types';
import { validateTopologies } from '../../tools/validate-content';
import { capture, configured, portId } from '../fixtures/spec002/tagbridge';
import deck from '../fixtures/spec002/vlan-trunks.json';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';

const loaded = validateEpisodeCatalog([{ manifest:catalog }]);
if (!loaded.ok) throw new Error('Expected a valid city catalog');
const registry = loaded.registry;
describe('IC-T078 · the two landing plates and their actual captures', () => {
  const cases: [Crossing,boolean,string][] = [
    ['swatch',false,'allowed-20'], ['swatch',true,'spare-access-20'], ['omit',false,'omitted-20'],
    ['control',false,'still-allowed-10'], ['receiver',false,'omitted-at-receiver'], ['native',false,'native-99'],
  ];
  for (const [trial,spare,id] of cases) it('reproduces ' + id + ' on both bridges', () => {
    const card = deck.cases.find(c => c.id === id)!;
    const loom = fitLoom(trial,spare);
    expect(validateTopologies([loom.topology],registry)).toEqual([]);
    const comparison = configured(card.config);
    for (const bridge of loom.topology.devices.filter(d => d.kind === 'bridge')) {
      const reference = comparison.devices.find(d => d.id === bridge.id)!;
      expect(bridge.ports).toHaveLength(reference.ports.length);
      expect(bridge.ports).toEqual(expect.arrayContaining(reference.ports));
    }
    const draw = crossLetter(loom,2)!;
    const { trace } = draw;
    expect(trace).toMatchObject({ roomId:room.id, profileId:deck.profileId, caseId:portId(id),
      attempt:2, configurationRevision:deck.configurations[card.config as keyof typeof deck.configurations].revision });
    expect(trace.steps).toHaveLength(card.hops.length);
    expect(draw.counts).toEqual(card.edgeCopies);
    expect(draw.delivered).toBe(trial === 'swatch');
    for (const [i,step] of trace.steps.entries()) {
      const hop = card.hops[i]!;
      expect(step.ingressPortId).toBe(portId(hop.rx));
      expect(Buffer.from(step.capture!)).toEqual(capture(hop.wire));
      expect(step.classifiedVlan?.vid ?? null).toBe(hop.admitVid);
      expect(step.databaseBefore.rows).toEqual([]);
      const rows = card.fdbAfter.filter(row => row[0] === hop.rx.split('-')[0]);
      expect(step.databaseAfter.rows).toHaveLength(rows.length);
      if (rows.length) expect(step.databaseAfter.rows[0]).toMatchObject({ vid:rows[0]![1],
        mac:deck.initialState.source,portId:portId(String(rows[0]![2])) });
      expect(step.egress.map(e => e.portId)).toEqual(Object.keys(hop.tx).map(portId));
      for (const [jack,wire] of Object.entries(hop.tx)) expect(Buffer.from(
        step.egress.find(e => e.portId === portId(jack))!.capture)).toEqual(capture(wire!));
      if (i) expect(step.fromCopy).toEqual({ stepId:'west-in',portId:'spec002:west-span' });
    }
    if (id === 'omitted-20') expect(draw.span).toBeNull();
    if (id === 'omitted-at-receiver') {
      expect(draw.span?.vid).toBe(20);
      expect(draw.landing).toBeNull();
    }
    if (id === 'native-99') expect(draw.span).toMatchObject({ tag:null, vid:null, pcp:null, dei:null, nqOffset:42, length:64 });
    if (trial === 'swatch') {
      expect(draw.span).toMatchObject({ vid:20, pcp:0, dei:0, nqOffset:46, length:68, tag:deck.wires.tag20.tagHex });
      expect(draw.access).toEqual(draw.landing);
      expect(draw.span?.packet).toBe(draw.access.packet);
    }
  });
  it('refuses a missing port as an authoring error and never runs a frame through the inspection', () => {
    expect(() => crossLetter({ ...fitLoom('swatch'),ingress:'spec002:missing-port' },1)).toThrow(/bridge.*own/i);
    expect(crossLetter(fitLoom('inspect'),1)).toBeNull();
  });
});

const campaign = example as unknown as CampaignState;
const original = campaign.episodes.spec002.activeRun;
const validator = new SaveValidator([]);
function check(data: CampaignState) {
  const result = validator.validateCampaignChoices(Buffer.from(JSON.stringify(data)), { adventureId:data.adventureId, ...data.episodes.spec002 });
  expect(result.ok ? true : result).toEqual(true);
  return data;
}
function start(first = 'C05'): CampaignState {
  const roomId = portId(first);
  const activeRun = { ...original, attempt:1, runId:campaign.adventureId, roomId, safePositionId:roomId + '.entry',
    choices:{ 'IC-B1':null, 'IC-B2':null }, safeState:'stable-exploration' as const, configurationRevision:1, flags:{},
    completedObjectiveIds:original.completedObjectiveIds.slice(0,2), completedQuestIds:[], issuedInventory:[], dialogueEffectIds:[],
    journal:{ ...original.journal, mapRoomIds:original.journal.mapRoomIds.slice(0,6),
      evidence:original.journal.evidence.filter(e => e.roomId === 'spec002:C03') } };
  return { ...campaign, episodes:{ ...campaign.episodes, spec002:{ archivedRuns:[],activeRun } },
    outcomeHistory:campaign.outcomeHistory.filter(e => e.episodeId === 'spec001') };
}
type Visit = ReturnType<typeof createGuestCityVisit>;
function quay(visit: Visit) {
  const press = visit.instruments.quay;
  for (const letter of ['peer','remote'] as const) {
    const peer = letter === 'peer';
    expect(press.load(letter,'miss','00:00:00:00:00:00')).toBe(true);
    expect(press.ask('ff:ff:ff:ff:ff:ff',peer ? '192.0.2.20' : '192.0.2.1')).toBe(true);
    expect(press.listen()).toBe(true);
    expect(press.stamp(peer ? '00:00:5e:00:53:0b' : '00:00:5e:00:53:01',peer ? '192.0.2.20' : '198.51.100.7')).toBe(true);
    expect(press.file(peer ? 'peer' : 'gateway')).toBe(true);
    press.reset();
  }
}
function dye(visit: Visit, repair: 'lead' | 'keys' = 'keys') {
  const { loom, dyers } = visit.instruments;
  expect(loom.send()).toBe(false);
  expect(loom.file('20','99','plain')).toBe(false);
  expect(dyers.adjust(repair)).toBe(true);
  expect(dyers.send()).toBe(true);
  expect(dyers.file('1','0')).toBe(true);
  expect(visit.walk(room.id)).toBe(true);
  expect(visit.station()).toBe(loom);
  return loom;
}
describe('DL04 · the field ticket in the shared visit', () => {
  for (const repair of ['keys','lead'] as const) for (const first of [true,false]) {
    it('credits ' + repair + (first ? ' before' : ' after') + ' the Quay with a mid-trace Continue', () => {
      const visit = createGuestCityVisit(start(first ? 'C05' : 'C04'));
      if (!first) {
        quay(visit);
        expect(visit.walk(room.id)).toBe(true);
        expect(visit.walk('spec002:C05')).toBe(true);
      }
      const initial = dye(visit,repair);
      expect(initial.file('20','99','plain')).toBe(false);
      initial.hint(1); initial.hint(1); initial.hint(2); initial.hint(3);
      expect(initial.hints).toHaveLength(3);
      initial.read(first ? 'east' : 'west');
      initial.send();
      expect(initial.file('20','99','plain')).toBe(false);
      const snapshot = check(visit.capture());
      const next = createGuestCityVisit(snapshot);
      const { loom } = next.instruments;
      expect(loom.hints).toHaveLength(3);
      expect(loom.view.spindle.result?.span?.vid).toBe(20);
      expect(loom.file('20','99','plain')).toBe(false);
      loom.read(first ? 'west' : 'east');
      expect(nativeFinding(loom.view.spindle)).toMatch(/Both ends agree/);
      for (const bad of ['20.0','0b10100','0x140','10','20x','']) expect(loom.file(bad,'99','plain')).toBe(false);
      expect(loom.file('20','10','plain')).toBe(false);
      expect(loom.file('20','99','tagged')).toBe(false);
      expect(loom.proof()).toBeNull();
      expect(loom.file(first ? '20' : ' 0x014 ','99','plain')).toBe(true);
      expect(loom.file('20','99','plain')).toBe(false);
      expect(loom.proof()?.caseId).toBe(portId(repair === 'lead' ? 'spare-access-20' : 'allowed-20'));
      expect(snapshot.episodes.spec002.activeRun.journal.evidence.at(-1)!.fields).not.toHaveProperty('filedVid');
      if (first) {
        expect(next.walk('spec002:C04')).toBe(true);
        quay(next);
        expect(next.walk(room.id)).toBe(true);
      }
      expect(next.ledger.activeRun.completedObjectiveIds).toEqual(['spec002:O01','spec002:O02',
        ...(first ? ['spec002:O04','spec002:O03'] : ['spec002:O03','spec002:O04'])]);
      const restored = createGuestCityVisit(check(next.capture()));
      expect(restored.instruments.loom.proof()).toEqual(loom.proof());
      expect(restored.instruments.loom.view.earned).toBe(true);
      expect(restored.ledger.activeRun.choices).toEqual({ 'IC-B1':null,'IC-B2':null });
    });
  }
  it('does not combine plaques, assumes nothing about an unread end and sends nothing in the inspection', () => {
    const visit = createGuestCityVisit(start('C06')), { loom } = visit.instruments;
    loom.read('west'); loom.read('east'); loom.send();
    expect(loom.file('20','99','plain')).toBe(false);
    expect(loom.choose('invented')).toBe(false);
    const rows = loom.history.length;
    for (const side of ['west','east'] as const) {
      loom.choose('inspect');
      loom.read(side);
      if (side === 'west') expect(nativeFinding(loom.view.spindle)).toMatch(/both ends before/);
      expect(loom.send()).toBe(false);
      expect(loom.view.spindle.result).toBeUndefined();
    }
    expect(nativeFinding(loom.view.spindle)).toMatch(/mismatch.*99.*10/);
    expect(loom.history).toHaveLength(rows+2);
    for (const e of loom.history.slice(rows)) expect(e.fields).not.toHaveProperty('before');
    for (const c of ['omit','control','receiver','native']) {
      expect(loom.choose(c)).toBe(true);
      expect(loom.view.spindle.east).toBeUndefined();
      loom.read('east'); loom.read('west');
      expect(loom.send()).toBe(true);
      expect(loom.file('20','99','plain')).toBe(false);
    }
    expect(loom.proof()).toBeNull();
    check(visit.capture());
  });
  it('retires both ends and the letter when the Dyer changes the rack, even back to the same position', () => {
    const visit = createGuestCityVisit(start()), loom = dye(visit);
    loom.read('west'); loom.read('east'); loom.send();
    visit.walk('spec002:C05');
    expect(loom.read('east')).toBe(false);
    const rack = visit.instruments.dyers;
    rack.adjust('lead'); rack.adjust('lead'); rack.send(); rack.file('1','0');
    expect(loom.history.every(e => e.stale)).toBe(true);
    visit.walk(room.id);
    expect(loom.file('20','99','plain')).toBe(false);
    expect(loom.view.spindle.result).toBeUndefined();
    loom.read('west'); loom.read('east');
    expect(loom.file('20','99','plain')).toBe(false);
    loom.send();
    expect(loom.file('20','99','plain')).toBe(true);
    const old = loom.proof();
    loom.choose('omit'); loom.send();
    expect(loom.proof()).toEqual(old);
    loom.choose('swatch'); loom.send();
    expect(loom.proof()).toBeNull();
    expect(loom.history.filter(e => e.stale)).toHaveLength(6);
    expect(loom.file('20','99','plain')).toBe(true);
    expect(visit.ledger.activeRun.completedObjectiveIds.filter(id => id === room.objectiveId)).toHaveLength(1);
    check(visit.capture());
  });
  it('rejects a partial, changed, stale or crossed receipt after reopening', () => {
    const visit = createGuestCityVisit(start()), loom = dye(visit);
    loom.read('west'); loom.read('east'); loom.send();
    for (const edit of ['delete','change','age','swap']) {
      const snap = check(visit.capture());
      const rows = [...snap.episodes.spec002.activeRun.journal.evidence];
      const last = rows.at(-1)!;
      if (edit === 'delete') rows.pop();
      if (edit === 'change') rows[rows.length-1] = { ...last, fields:{ ...last.fields, counts:[0,0,0,1,1,0] } };
      if (edit === 'age') rows[rows.length-1] = { ...last, stale:true, staleReason:'Old' };
      if (edit === 'swap') rows[rows.length-1] = { ...last, fields:{ ...last.fields, seal:crypto.randomUUID() } };
      const city = snap.episodes.spec002, run = city.activeRun;
      const restored = createGuestCityVisit({ ...snap, episodes:{ ...snap.episodes,
        spec002:{ ...city, activeRun:{ ...run, journal:{ ...run.journal, evidence:rows } } } } }).instruments.loom;
      expect(restored.file('20','99','plain')).toBe(false);
      expect(restored.proof()).toBeNull();
    }
  });
});

describe('T078 · persisted receipts and signed runs', () => {
  for (const repair of ['keys','lead'] as const) it('round-trips all inspection types and ' + repair + ' in the existing PHP slot', async () => {
    const fixture = openTransferFixture(false,true), api = fixture.client(false);
    try {
      const visit = createGuestCityVisit(start()), loom = dye(visit,repair);
      for (const c of Object.keys(room.trials)) {
        loom.choose(c); loom.read('east'); loom.read('west');
        if (c === 'inspect') continue;
        loom.send();
        if (c === 'swatch') expect(loom.file('20','99','plain')).toBe(true);
      }
      expect((await api.getSession()).ok).toBe(true);
      const saved = check(visit.capture());
      const write = api.prepareSaveWrite({ bodyBytes:Buffer.from(JSON.stringify(saved)), mode:'manual',
        requestId:crypto.randomUUID(), confirmAdventureReplacement:false, precondition:{ header:'If-None-Match', value:'*' } });
      if (!write.ok) throw new Error('Invalid Tagbridge save');
      expect(await api.putSave(write.request)).toMatchObject({ ok:true });
      const read = await api.getSave();
      if (!read.ok) throw new Error('No Tagbridge save');
      expect(read.snapshotJson).toBe(JSON.stringify(saved));
      const next = createGuestCityVisit(JSON.parse(read.snapshotJson!)).instruments.loom;
      expect(next.proof()).toEqual(loom.proof());
      expect(next.history).toEqual(loom.history);
      next.choose('inspect');
      expect(nativeFinding(next.view.spindle)).toMatch(/mismatch.*99.*10/);
      next.choose('omit');
      expect(next.view.spindle.result?.span).toBeNull();
      next.choose('control');
      expect(next.view.spindle.result?.span?.vid).toBe(10);
    } finally { api.dispose(); await fixture.close(); }
  });
  it('preserves a signed ending and retires the instrument and its proof at replay', () => {
    const visit = createGuestCityVisit(structuredClone(campaign));
    for (const floor of ['C11','C09','C07','C06','C05']) expect(visit.walk(portId(floor))).toBe(true);
    const loom = dye(visit,'lead');
    loom.read('east'); loom.read('west'); loom.send();
    expect(loom.file('20','99','plain')).toBe(true);
    const signed = check(visit.capture()).episodes.spec002.activeRun;
    expect(signed.choices).toEqual(original.choices);
    expect(signed.completedObjectiveIds).toEqual(original.completedObjectiveIds);
    const replay = visit.reviewReplay();
    expect(replay?.beginWarning()).toBe(true);
    expect(replay?.confirm()).toBe(true);
    expect(loom.send()).toBe(false);
    expect(visit.ledger.archivedRuns.at(-1)!.choices).toEqual(original.choices);
    expect(visit.instruments.loom.proof()).toBeNull();
    expect(visit.instruments.loom.history).toHaveLength(0);
    check(visit.capture());
  });
});
