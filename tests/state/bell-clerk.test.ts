// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { registerCases } from '../../src/domain/exchange-register';
import type { RoomId, SafePositionId } from '../../src/domain/types';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import { arriveInCampaign } from '../../src/state/navigation';
import { balcony } from '../fixtures/migrations/spec001-cases';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';

function arrive() {
  const read = createCampaignSaveReader().read(Buffer.from(JSON.stringify(balcony.expected)));
  if (read.status !== 'ready') throw Error('Expected balcony fixture');
  const entry = arriveInCampaign(read.snapshot, { kind: read.underworld.safeState }, { ok:true, kind:'arrival', message:'',
    destination:{ roomId:'spec002:C01' as RoomId, safePositionId:'spec002:C01.entry' as SafePositionId, activity:'stable-exploration' } });
  if (!entry) throw Error('Expected admission');
  const visit = createGuestCityVisit(entry);
  const { ticket } = visit.instruments;
  ticket.configure('repaired');
  ticket.measure();
  ticket.lookCarrier();
  expect(visit.walk('spec002:C02')).toBe(true);
  ticket.loadStrip();
  ticket.send('intact');
  ticket.send('damaged');
  ticket.compare();
  visit.stamped();
  expect(visit.walk('spec002:C03')).toBe(true);
  return visit;
}

it('gives O02 once only in C03 and restores the two district walks from the existing slot', async () => {
  const visit = arrive();
  const { clerk, exchange } = visit.instruments;
  expect(visit.walk('spec002:C04')).toBe(false);
  exchange.send('A',['spec002:p5','spec002:p2']);
  exchange.send('B');
  exchange.send('A',['spec002:p2']);
  expect(visit.stampExchange(clerk)).toBeUndefined();
  clerk.inspectReply();
  expect(visit.stampExchange(clerk)).toBeUndefined();
  expect(visit.walk('spec002:C05')).toBe(false);
  clerk.choose('ageing');
  for (let i=0; i<3; i++) clerk.turn(1);
  expect(clerk.identify('expired')).toBe(true);
  expect(visit.walk('spec002:C02')).toBe(true);
  expect(visit.stampExchange(clerk)).toBeUndefined();
  expect(visit.walk('spec002:C03')).toBe(true);
  expect(visit.stampExchange(clerk)?.completedObjectiveIds).toEqual(['spec002:O01','spec002:O02']);
  expect(visit.stampExchange(clerk)).toBeUndefined();
  for (const plate of registerCases) {
    clerk.choose(plate.id);
    for (const _ of plate.steps) clerk.turn(1);
  }
  expect(clerk.receipts).toHaveLength(22);
  const bytes = Buffer.from(JSON.stringify(visit.capture()));
  const read = createCampaignSaveReader().read(bytes);
  expect(read.status).toBe('ready');
  if (read.status !== 'ready') throw Error('Expected a valid snapshot');
  const restored = createGuestCityVisit(read.snapshot);
  expect(restored.instruments.notebook.receipts()).toHaveLength(25);
  expect(restored.walk('spec002:C04')).toBe(true);
  expect(restored.walk('spec002:C03')).toBe(true);
  expect(restored.walk('spec002:C05')).toBe(true);
  const fixture = openTransferFixture(false,true), api = fixture.client(false);
  try {
    await api.getSession();
    const prepared = api.prepareSaveWrite({ requestId:crypto.randomUUID(), mode:'manual', bodyBytes:bytes,
      precondition:{header:'If-None-Match',value:'*'}, confirmAdventureReplacement:false });
    if (!prepared.ok) throw Error('Expected a valid request');
    expect((await api.putSave(prepared.request)).ok).toBe(true);
  } finally { api.dispose(); await fixture.close(); }
});
