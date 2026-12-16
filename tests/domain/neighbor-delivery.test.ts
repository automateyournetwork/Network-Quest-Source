// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { checkLabel, readDelivery } from '../../src/domain/neighbor-delivery';
import quest from '../../content/spec002/quests/neighbor-delivery.json';
import fixture from '../fixtures/spec002/discovery-guards.json';

const { cases, profile, observer, records } = fixture.discovery;

describe('DL10 · Exchange register at the virtual second on each T013 slip', () => {
  it('uses the approved sources, port fields and case order without shipping the answer key', () => {
    expect(quest).toMatchObject({ roomId:'spec002:C03', revision:1, profile, observer, records });
    expect(quest.cases.map(({id,target,atSec,records}) => ({id,target,atSec,records})))
      .toEqual(cases.map(({expected:_,...card}) => card));
    expect(JSON.stringify(quest)).not.toContain('"expected"');
  });
  it.each(cases)('$id · reads the retained advertisements in order', ({id,expected}) => {
    const card = readDelivery(quest.cases.find(c=>c.id===id)!)!;
    expect(card).not.toBeNull();
    const { readings, lead } = card;
    expect(readings.map(r=>r.ageSec)).toEqual(expected.ageSec);
    expect(readings.map(r=>r.remainingSec)).toEqual(expected.remainingSec);
    expect(card.expired).toEqual(expected.expired);
    expect(lead ? [[observer,lead.localPort,lead.neighborId,lead.remotePort]] : []).toEqual(expected.leads);
    for (const { key, ...r } of readings) expect(r).toMatchObject(records[key as keyof typeof records]);
  });
  it.each(cases)('$id · only the reviewed decision passes across the full set of label choices', ({id,expected}) => {
    const card = readDelivery(quest.cases.find(c=>c.id===id)!)!;
    const accepted = [];
    for (const expired of ['', 'none',...Object.keys(records)]) {
      for (const local of ['','hold','brass-2','brass-3','brass-6','bell-5','leaf-7','bell-1']) {
        for (const remote of ['','brass-2','brass-3','brass-6','bell-5','leaf-7','bell-1','insufficient-evidence','delivered','cable-removed']) {
          if (!checkLabel(card,{expired,local,remote})) accepted.push({expired,local,remote});
        }
      }
    }
    const lead = expected.leads[0];
    expect(accepted).toEqual([{expired:expected.expired[0] ?? 'none',local:lead?.[1] ?? 'hold',remote:lead?.[3] ?? expected.finding}]);
  });
  it('uses the clock and fields, including exact CDP expiry, independently of the case name', () => {
    const slip = quest.cases[3]!;
    expect(readDelivery({...slip,atSec:89})!.lead?.remainingSec).toBe(1);
    expect(readDelivery({...slip,atSec:90})!.expired).toEqual(['bell']);
    expect(readDelivery({...slip,atSec:50})!.lead?.remainingSec).toBe(40);
    expect(readDelivery({...slip,atSec:50,target:'Canopy'})!.lead).toBeUndefined();
  });
  it('separates an empty register from a broken or ambiguous exhibit', () => {
    const card = quest.cases[0]!;
    expect(readDelivery({...card,records:[]})).toMatchObject({readings:[],expired:[],lead:undefined});
    for (const records of [['missing'],['__proto__'],['constructor'],['bell','bell']]) expect(readDelivery({...card,records})).toBeNull();
    for (const atSec of [-1,49,49.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]) expect(readDelivery({...card,atSec})).toBeNull();
    for (const patch of [{revision:2},{observer:'Canopy'},{profile:'unreviewed'}]) {
      expect(readDelivery(card,{...quest,...patch})).toBeNull();
    }
    for (const patch of [{protocol:'ARP'},{localPort:'brass-2'},{remotePort:''},{neighborId:'Canopy'},
      {lastReceivedSec:-1},{lastReceivedSec:88},{holdSecAtReceipt:0},{holdSecAtReceipt:NaN}]) {
      expect(readDelivery(card,{...quest,records:{...records,bell:{...records.bell,...patch}}})).toBeNull();
    }
  });
});
