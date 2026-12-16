// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import room from '../../content/spec002/rooms/C03.json';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { createAddressExchange } from '../../src/domain/address-exchange';
import { validateTopologies } from '../../tools/validate-content';
import deck from '../fixtures/spec002/mac-learning.json';

it('places all five observed doors on physical links in the city room', () => {
  const registry = validateEpisodeCatalog([{ manifest: catalog }]);
  if (!registry.ok) throw Error('Expected city catalog');
  expect(validateTopologies([room.topology], registry.registry)).toEqual([]);
  expect(Object.keys(room.doors)).toEqual(room.topology.observationPortIds);
  for (const port of Object.keys(room.doors)) expect(room.topology.links.filter(l => l.ends.includes(port))).toHaveLength(1);
});

it('matches the paper cold, reply and learned receipts including copies and before/after registers', () => {
  const exchange = createAddressExchange();
  const steps = deck.cases.find(c => c.id === 'opening')!.steps;
  for (const [index, sender] of (['A', 'B', 'A'] as const).entries()) {
    const expected = steps[index]!;
    const trace = exchange.send(sender);
    if (trace.kind !== 'link-trace') throw Error(trace.reason);
    const actual = trace.steps.at(-1)!;
    expect(actual.tick).toBe(expected.tick);
    expect(actual.observerId).toBe(deck.profile.bridge);
    expect(actual.classifiedVlan?.vid).toBe(10);
    expect(actual.events).toEqual(expected.expected.events);
    expect(actual.egress.map(c => c.portId)).toEqual(expected.expected.egress.map(p => 'spec002:' + p));
    expect(actual.excluded).toEqual(Object.fromEntries(Object.entries(expected.expected.excluded).map(([p, reason]) => ['spec002:' + p, reason])));
    for (const [database, rows] of [[actual.databaseBefore, steps[index - 1]?.expected.fdbAfter ?? []], [actual.databaseAfter, expected.expected.fdbAfter]] as const) {
      expect(database.rows).toEqual(rows.map(r => ({ vid: r.vlan, mac: r.mac, portId: 'spec002:' + r.port, kind: r.kind, lastSeenTick: r.lastSeenTick })));
    }
    for (const copy of actual.egress) {
      const frame = Buffer.from(copy.capture);
      expect(frame.subarray(0, 6).toString('hex')).toBe(expected.expected.copyDestination!.replaceAll(':', ''));
      expect(frame.readUInt16BE(12)).toBe(copy.portId === 'spec002:p5' ? 0x8100 : 0x0800);
      if (copy.portId === 'spec002:p5') expect(frame.readUInt16BE(14)).toBe(10);
      expect(frame.readUInt32LE(frame.length - 4)).toBe(crc32(frame.subarray(0, -4)));
    }
  }
});

it('keeps predictions, FDB snapshots and captured bytes independent across sends, fresh attempts and reads', () => {
  const exchange = createAddressExchange(), predicted = ['spec002:p2'];
  const first = exchange.send('A', predicted);
  if (first.kind !== 'link-trace') throw Error(first.reason);
  predicted[0] = 'spec002:p1';
  const observed = exchange.current;
  first.steps[0]!.capture!.fill(0);
  observed.trace!.steps[0]!.egress[0]!.capture.fill(0);
  const original = exchange.current;
  expect(original.predictions).toEqual([['spec002:p2']]);
  expect(original.trace!.steps[0]!.egress[0]!.capture.some(b => b > 0)).toBe(true);
  expect(original.trace!.steps[0]!.capture!.some(b => b > 0)).toBe(true);
  exchange.send('B');
  const complete = exchange.current;
  exchange.retry();
  expect(exchange.current.trace).toBeUndefined();
  expect(exchange.current.attempt).toBe(2);
  exchange.send('A', ['spec002:p2', 'spec002:p5']);
  const history = exchange.attempts;
  expect(history[0]).toEqual(complete);
  expect(history[1]!.trace!.steps[0]!.databaseBefore.rows).toEqual([]);
  expect(history[1]!.trace!.steps[0]!.egress.map(c => c.portId)).toEqual(['spec002:p2', 'spec002:p5']);
  expect(history[0]!.predictions).toEqual([['spec002:p2'], null]);
});
