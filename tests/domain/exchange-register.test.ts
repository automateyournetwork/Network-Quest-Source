// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import { createAddressExchange } from '../../src/domain/address-exchange';
import { readRegister, registerCases } from '../../src/domain/exchange-register';
import { createBellClerk } from '../../src/state/bell-clerk';
import { exchangeTrace, id, row } from '../fixtures/spec002/exchange';
import deck from '../fixtures/spec002/mac-learning.json';

// Rows are keyed by VLAN and MAC, while the live view retains insertion order.
const byKey = (a: ReturnType<typeof row>, b: ReturnType<typeof row>) => a.vid - b.vid || a.mac.localeCompare(b.mac);

for (const sample of deck.cases) {
  it('reads each ' + sample.id + ' stop against the independent DL03 sheet', () => {
    const plate = registerCases.find(c => c.id === sample.id)!;
    const issued = exchangeTrace(sample);
    expect(plate.steps).toHaveLength(sample.steps.length);
    for (const [i,{ id: stepId, tick, expected }] of sample.steps.entries()) {
      const trace = readRegister(plate, i+1, 3);
      expect(trace.steps).toHaveLength(i+1);
      expect(trace.caseId).toBe(id(sample.id));
      const actual = trace.steps.at(-1)!;
      const wire = issued.actions[i]!;
      expect(actual.stepId).toBe(stepId);
      expect(actual.tick).toBe(tick);
      expect(actual.capture && Buffer.from(actual.capture)).toEqual(wire.kind === 'receive' ? wire.capture : null);
      expect(actual.events).toEqual(expected.events);
      expect(actual.egress.map(copy => copy.portId)).toEqual(expected.egress.map(id));
      expect(actual.excluded).toEqual(Object.fromEntries(Object.entries(expected.excluded).map(([port,why]) => [id(port),why])));
      expect([...actual.databaseBefore.rows].sort(byKey)).toEqual((sample.steps[i-1]?.expected.fdbAfter ?? sample.initial.fdb).map(row).sort(byKey));
      expect([...actual.databaseAfter.rows].sort(byKey)).toEqual(expected.fdbAfter.map(row).sort(byKey));
      for (const copy of actual.egress) {
        const bytes = Buffer.from(copy.capture);
        expect(bytes.subarray(0,6).toString('hex')).toBe(expected.copyDestination!.replaceAll(':',''));
        expect(bytes.readUInt32LE(bytes.length - 4)).toBe(crc32(bytes.subarray(0,-4)));
      }
    }
  });
}

it('never credits a mirror, omitted prediction or a guessed explanation for the bell task', () => {
  const exchange = createAddressExchange(), clerk = createBellClerk(exchange);
  expect(clerk.identify('same-port')).toBe(false);
  for (let i=0; i<4; i++) clerk.turn(1);
  expect(clerk.identify('expired')).toBe(false);
  expect(clerk.identify('same-port')).toBe(true);
  expect(clerk.inspectReply()).toBeUndefined();
  expect(clerk.ticket()).toMatchObject({ inspected:false, cold:false, warm:false, identified:true, ready:false });
  clerk.turn(-1);
  clerk.turn(1);
  expect(clerk.receipts).toHaveLength(4);
  clerk.retry();
  expect(clerk.ticket().identified).toBe(false);
  exchange.send('A');
  exchange.send('B');
  exchange.send('A',[id('p2')]);
  clerk.inspectReply();
  expect(clerk.ticket()).toMatchObject({ cold:false, warm:true, inspected:true, ready:false });
  clerk.retry();
  exchange.send('A',[id('p2'),id('p2')]);
  exchange.send('B');
  exchange.send('A',[id('p2')]);
  expect(clerk.ticket()).toMatchObject({ cold:false, warm:true, inspected:false, ready:false });
});
