// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import type { RoomId, SafePositionId } from '../../src/domain/types';
import { SaveValidator } from '../../src/services/save-validator';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import { arriveInCampaign } from '../../src/state/navigation';
import type { CampaignState } from '../../src/state/types';
import { balcony } from '../fixtures/migrations/spec001-cases';
import stable from '../fixtures/spec002/tree-stable.json';

type Visit = ReturnType<typeof createGuestCityVisit>;
export type Charter = 'span-works' | 'courier-escort';
export const active = (v: Visit) => v.capture().episodes.spec002.activeRun;
export const move = (v: Visit,...rooms: string[]) => {
  for (const room of rooms) expect(v.walk('spec002:' + room),room).toBe(true);
};
export function reader(v: Visit) {
  const press = v.station();
  if (press?.kind !== 'docket') throw Error('Expected the Hall press');
  return press;
}

export function walk(crew: Charter, open: boolean | 'canopy' = false) {
  const start = createCampaignSaveReader().read(Buffer.from(JSON.stringify(balcony.expected)));
  if (start.status !== 'ready') throw Error('Expected the balcony');
  const entry = arriveInCampaign(start.snapshot,{ kind:start.underworld.safeState },{ ok:true, kind:'arrival', message:'',
    destination:{ roomId:'spec002:C01' as RoomId, safePositionId:'spec002:C01.entry' as SafePositionId, activity:'stable-exploration' } });
  if (!entry) throw Error('Expected Customs');
  const v = createGuestCityVisit(entry);
  const { ticket, exchange, clerk, quay, dyers, loom, court } = v.instruments;
  ticket.configure('repaired');
  ticket.measure();
  ticket.lookCarrier();
  move(v,'C02');
  ticket.loadStrip();
  ticket.send('intact');
  ticket.send('damaged');
  ticket.compare();
  v.stamped();
  move(v,'C03');
  exchange.send('A',['spec002:p5','spec002:p2']);
  exchange.send('B');
  exchange.send('A',['spec002:p2']);
  clerk.inspectReply();
  clerk.choose('ageing');
  for (let i=0;i<3;i++) clerk.turn(1);
  expect(clerk.identify('expired')).toBe(true);
  expect(v.stampExchange(clerk)).toBeDefined();
  if (open === true) {
    move(v,'C05','C06','C07','C09','C11');
    return v;
  }
  const span = crew === 'span-works';
  move(v,'C04');
  for (const peer of [true,false]) {
    const hit = span === peer;
    expect(quay.load(peer ? 'peer' : span ? 'alternate' : 'remote',hit ? 'hit' : 'miss','00:00:00:00:00:00')).toBe(true);
    if (!hit) {
      expect(quay.ask('ff:ff:ff:ff:ff:ff', peer ? '192.0.2.20' : '192.0.2.1')).toBe(true);
      expect(quay.listen()).toBe(true);
    }
    expect(quay.stamp(peer ? '00:00:5e:00:53:0b' : '00:00:5e:00:53:01', peer ? '192.0.2.20' : span ? '203.0.113.42' : '198.51.100.7')).toBe(true);
    expect(quay.file(peer ? 'peer' : 'gateway')).toBe(true);
    quay.reset();
  }
  move(v,'C06','C05');
  expect(dyers.adjust(span ? 'keys' : 'lead')).toBe(true);
  dyers.send();
  expect(dyers.file('1','0')).toBe(true);
  move(v,'C06');
  loom.read('west');
  loom.read('east');
  loom.send();
  expect(loom.file('20','99','plain')).toBe(true);
  move(v,'C07');
  court.judge('Alder','priority');
  court.choose('survivors');
  court.judge('Birch','mac');
  move(v,'C09');
  const { test } = v.orders();
  expect(test.start({
    ends:Object.fromEntries(Object.entries(stable.settledTree.ends).map(([id,e])=>[id,e.role+' / '+e.state])),
    quiet:'reports',via:'C2',next:'root / forwarding',cost:'8',
  })).toBe('');
  for (let i=0;i<4;i++) test.move(1);
  expect(test.confirm('reply')).toBe('');
  if (open === 'canopy') return v;
  const dispatch = v.reviewSignature(crew,null)!;
  expect(dispatch.beginWarning()).toBe(true);
  expect(dispatch.confirm()).toBe(true);
  move(v,'C07');
  if (span) expect(v.orders().match('A2','C1')).toBe('');
  else {
    move(v,'C06','C04');
    const courier = v.orders();
    for (const action of ['ask','listen','address','step','step','file'] as const) {
      expect(courier.escort(action,action === 'address' ? '00:00:5e:00:53:01' : 'gateway')).toBe('');
    }
    move(v,'C06','C07');
  }
  move(v,'C09','C11');
  return v;
}

export function restored(state: CampaignState) {
  const bytes = Buffer.from(JSON.stringify(state));
  const validated = new SaveValidator([]).validateCampaignChoices(bytes,{adventureId:state.adventureId,...state.episodes.spec002});
  expect(validated.ok || validated).toBe(true);
  const next = createCampaignSaveReader().read(bytes);
  if (next.status !== 'ready') throw Error('Expected Continue');
  return createGuestCityVisit(next.snapshot);
}

/** Play O01–O06 with a real dispatch and its exclusive job. */
export function boundHall(crew: Charter) {
  const v = walk(crew), tray = reader(v).begin();
  for (const paper of ['ports','address','job'] as const) expect(tray.pin(paper)).toBe(true);
  expect(tray.bind()).toBe(true);
  return v;
}
