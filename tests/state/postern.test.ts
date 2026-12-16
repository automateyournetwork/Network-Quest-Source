// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import compact from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { readCanopy } from '../../src/state/canopy-reading';
import type { AccessRepair } from '../../src/state/city-signature';
import { deliverToGateway } from '../../src/state/hall-gateway';
import { posternReading } from '../../src/state/postern';
import type { CityObservation } from '../../src/state/exchange-journal';
import type { CampaignState } from '../../src/state/types';
import { active, boundHall, move, reader, restored, walk, type Charter } from './hall-walk';

const stamp = 'spec002:O08';
const room = 'spec002:C12';
// Ethernet II, IPv4, UDP, NQ. IPv4 header checksum by one's-complement
// arithmetic, frame checksum from an independent zlib CRC32 in wire order.
const frame = '02000000100102000000103108004500001e0001000040118e74c000021fc63364079c409c41000a00004e51'
  + '00'.repeat(16) + 'b2b9482d';

function sign(charter: Charter, repair: AccessRepair | null) {
  const visit = boundHall(charter), incident = reader(visit).incident;
  const span = charter === 'span-works';
  if (repair) {
    expect(incident.change(repair)).toBe(true);
    if (span) expect(incident.span.install()).toBe(true);
    expect(incident.send()).toBe(true);
    if (span) expect(incident.span.rehearse() && incident.span.converge() && incident.span.send()).toBe(true);
  }
  const review = visit.reviewSignature(!repair ? 'IC-E3' : span ? 'IC-E1' : 'IC-E2',repair)!;
  expect(review.beginWarning() && review.confirm()).toBe(true);
  expect(visit.postern().hearShutdown() || visit.postern().send()).toBe(false);
  expect(visit.continueVerdict()).toBe(true);
  expect(active(visit).completedObjectiveIds).toHaveLength(7);
  return visit;
}
function desk(v: ReturnType<typeof sign>) {
  const press = v.station();
  if (press?.kind !== 'postern') throw Error('Expected the Postern desk');
  return press;
}

describe('Wilderness Postern · O08', () => {

  it('projects the unsaved letter during arrival without admitting a desk action', () => {
    const source = sign('courier-escort','spare-jack').capture();
    let mounted = false;
    const visit = createGuestCityVisit(source,{current:()=>mounted, accountBacked:()=>false,
      auth:()=>{ throw Error('The desk must not request identity'); }});
    move(visit,'C12');
    const first = desk(visit);
    expect(first.send()).toBe(false);
    mounted = true;
    expect(first.send()).toBe(true);
    const letter = active(visit).journal.evidence.at(-1)!;
    expect(letter.stepId).toBe('gateway-received');
    for (const filed of [false,true]) {
      move(visit,'C11','C12');
      mounted = false;
      const press = desk(visit);
      const arrival = visit.capture();
      expect(posternReading(arrival.episodes.spec002.activeRun)).toMatchObject({lead:letter,earned:filed});
      expect(press.read()).toBeNull();
      expect(press.send() || press.file() || press.hearShutdown() || first.file()).toBe(false);
      expect(visit.capture()).toEqual(arrival);
      mounted = true;
      expect(press.read()).toMatchObject({lead:letter,earned:filed});
      expect(press.file()).toBe(!filed);
    }
    expect(active(visit).journal.evidence.filter(e => e.stepId === 'gateway-received')).toEqual([letter]);
  });
  for (const charter of ['span-works','courier-escort'] as const) {
    const span = charter === 'span-works';
    for (const repair of ['spare-jack','port-reassignment'] as const) {
      it(charter + ' · ' + repair + ' files the observed local handoff and never awards a remote receipt', () => {
        const v = sign(charter,repair);
        const prior = v.capture();
        const pin = repair === 'spare-jack' ? 'C4' : 'C3';
        expect(v.postern().send() || v.postern().file() || v.postern().hearShutdown()).toBe(false);
        move(v,'C12');
        const press = desk(v);
        expect(press.read()).toMatchObject({kind:'service',lead:null,earned:false});
        expect(press.file() || press.hearShutdown()).toBe(false);
        expect(press.send()).toBe(true);
        expect(press.send()).toBe(false);
        const reading = active(v).journal.evidence.at(-1)!;
        expect(reading).toMatchObject({roomId:room,observerId:'spec002:alder-gateway',stepId:'gateway-received',
          result:'local-receipt',stale:false,fields:{runId:active(v).runId, verdictId:active(v).choices['IC-B2']!.operationId,
            gatewayMac:'02:00:00:00:10:01', remoteIp:'198.51.100.7', nextHop:'192.0.2.1', vlan:10, lastHop:'A3', nextObserver:null,
            route:span ? [pin+' → C1','A2 → A3'] : [pin+' → C2','B2 → B1','A1 → A3'],
            status:'Gateway received locally; onward route unknown.'}});
        expect(String(reading.fields['frame']).replaceAll(' ','')).toBe(frame);
        expect(active(v).completedObjectiveIds).not.toContain(stamp);
        const later = restored(v.capture()), open = desk(later);
        move(v,'C11','C12');
        expect(press.file() || press.send()).toBe(false);
        expect(open.file()).toBe(true);
        expect(open.send() || open.file() || open.hearShutdown()).toBe(false);
        move(later,'C11');
        expect(reader(later).incident.read()).toBeNull();
        expect(later.postern().read()).toMatchObject({kind:'service',lead:reading,earned:true});
        move(later,'C12');
        const saved = later.capture();
        expect(saved.episodes.spec001).toEqual(prior.episodes.spec001);
        expect(saved.outcomeHistory).toEqual(prior.outcomeHistory);
        expect(active(later).completedObjectiveIds).toEqual([...active(v).completedObjectiveIds,stamp]);
        expect(later.walk('spec003:C01')).toBe(false);
        const back = restored(saved);
        expect(desk(back).read()).toMatchObject({kind:'service',lead:reading,earned:true});
        const cancel = back.reviewReplay()!;
        expect(cancel.completedObjectives).toBe(8);
        cancel.beginWarning();
        cancel.cancel();
        expect(back.capture()).toEqual(saved);
        const replay = back.reviewReplay()!, old = desk(back);
        expect(replay.beginWarning() && replay.confirm()).toBe(true);
        expect(old.read()).toBeNull();
        expect(old.send() || old.file() || old.hearShutdown()).toBe(false);
        expect(active(back)).toMatchObject({roomId:'spec002:C01',choices:{'IC-B1':null,'IC-B2':null},
          completedObjectiveIds:[],journal:{evidence:[]}});
        expect(back.archivedRuns[0]?.journal.evidence.at(-1)).toEqual(reading);
        expect(restored(back.capture()).capture().episodes.spec001).toEqual(prior.episodes.spec001);
      });
    }

    it(charter + ' hearing the shutdown in C11 requires no C12 visit or service request', () => {
      const v = sign(charter,null), prior = v.capture();
      const debrief = v.postern();
      expect(debrief.hearShutdown()).toBe(true);
      expect(debrief.hearShutdown()).toBe(false);
      expect(active(v).journal.mapRoomIds).not.toContain(room);
      expect(active(v).completedObjectiveIds).toHaveLength(8);
      const back = restored(v.capture());
      expect(back.postern().read()).toEqual({kind:'shutdown',earned:true});
      move(back,'C12');
      expect(desk(back).send() || desk(back).file() || desk(back).hearShutdown()).toBe(false);
      expect(active(back).journal.evidence).toEqual(prior.episodes.spec002.activeRun.journal.evidence);
      expect(back.canReplay).toBe(true);
      const older = restored(prior);
      move(older,'C12');
      expect(desk(older).hearShutdown()).toBe(true);
      move(older,'C11');
      expect(older.postern().hearShutdown()).toBe(false);
      expect(active(restored(older.capture())).completedObjectiveIds).toHaveLength(8);
    });

    it(charter + ' with an unsigned Hall can inspect the road and return but cannot send or file', () => {
      for (const v of [walk(charter,true),boundHall(charter)]) {
        move(v,'C12');
        const before = v.capture(), press = desk(v);
        expect(press.read()).toEqual({kind:'waiting',earned:false});
        expect(press.send() || press.file() || press.hearShutdown()).toBe(false);
        expect(v.capture()).toEqual(before);
        expect(v.canReplay).toBe(!!active(v).choices['IC-B1']);
        move(v,'C11');
        expect(press.read()).toBeNull();
      }
    });
  }

  it('rejects a stale, altered, or substituted lead and allows a fresh send', () => {
    const v = sign('courier-escort','spare-jack');
    move(v,'C12');
    expect(desk(v).send()).toBe(true);
    const saved = v.capture(), run = active(v), evidence = run.journal.evidence, row = evidence.at(-1)!;
    const patches: Partial<CityObservation>[] = [{stale:true,staleReason:'Observed in an earlier attempt'}, {tick:row.tick+1},
      {attempt:row.attempt+1}, {configurationRevision:row.configurationRevision+1}, {observerId:'spec002:messenger'},
      ...[{runId:'retired'}, {verdictId:'other'}, {gatewayMac:'00:00:5e:00:53:01'}, {remoteIp:'203.0.113.42'},
        {nextObserver:'remote'}, {lastHop:'remote'}, {route:['C4 → C1','A2 → A3']}, {frame:'00'}]
        .map(patch=>({fields:{...row.fields,...patch}}))];
    for (const patch of patches) {
      const activeRun = {...run,journal:{...run.journal,evidence:[...evidence.slice(0,-1),{...row,...patch}]}};
      const resumed = createGuestCityVisit({...saved,episodes:{...saved.episodes,spec002:{...saved.episodes.spec002,activeRun}}});
      expect(desk(resumed).file()).toBe(false);
      expect(desk(resumed).send() && desk(resumed).file()).toBe(true);
    }
    const unsigned = {...run, choices:{...run.choices,'IC-B2':null}};
    expect(posternReading(unsigned)).toEqual({kind:'waiting',earned:false});
    const stripped = {...run, journal:{...run.journal,evidence:[row]}};
    expect(posternReading(stripped)).toEqual({kind:'waiting',earned:false});
  });

  it('retains compact O08 history without assuming a local data receipt', () => {
    const old = createGuestCityVisit(structuredClone(compact) as unknown as CampaignState);
    expect(desk(old).read()).toMatchObject({kind:'service',earned:true,lead:null});
    expect(desk(old).send()).toBe(true);
    expect(desk(old).file()).toBe(false);
    expect(active(old).completedObjectiveIds.filter(id=>id===stamp)).toHaveLength(1);
  });

  it('a mismatched supplied next hop cannot earn a letter receipt', () => {
    const tree = readCanopy('span',2,1);
    expect(deliverToGateway(tree,'port-reassignment',1,{nextHop:'192.0.2.20',destinationIp:'198.51.100.7'})).toBeNull();
  });
});
