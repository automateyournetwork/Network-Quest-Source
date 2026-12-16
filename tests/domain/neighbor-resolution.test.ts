// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import deck from '../fixtures/spec002/neighbor-resolution.json';
import { viewEthernetFrame } from '../../src/domain/ethernet-frame';
import { resolveQuayDelivery, type NeighborRow, type QuayDelivery } from '../../src/domain/neighbor-resolution';

const cards = deck.cases.filter(c => c.delivery !== 'peer6');
const local = (id: string) => id.replace(/^spec002:/, '');
const row = (id: string) => deck.cacheRows[id as keyof typeof deck.cacheRows] as NeighborRow;
function input(card = cards[0]!): QuayDelivery {
  const delivery = deck.deliveries[card.delivery as 'peer4' | 'remote4'];
  return { caseId: card.id, attempt: 1, configurationRevision: 1, ...delivery,
    decision: delivery.decision as QuayDelivery['decision'], initialCache: card.initialCache.map(row),
    targetAddressAssigned: card.targetAddressAssigned };
}
function run(data: QuayDelivery) {
  const result = resolveQuayDelivery(data);
  if (result.kind === 'authoring-error') throw Error(result.reason);
  return result;
}
function decode(bytes: Uint8Array) {
  const hex = (start: number, n: number) => Array.from(bytes.slice(start, start + n), x => x.toString(16).padStart(2, '0'));
  const mac = (start: number) => hex(start, 6).join(':');
  const ip = (start: number) => Array.from(bytes.slice(start, start + 4)).join('.');
  const ethernet = { type: '0x' + hex(12, 2).join(''), src: mac(6), dst: mac(0) };
  if (ethernet.type === '0x0806') {
    expect(hex(14, 6).join('')).toBe('000108000604');
    return { ethernet, arp: { operation: bytes[20]! * 256 + bytes[21]!, senderHardware: mac(22),
      senderProtocol: ip(28), targetHardware: mac(32), targetProtocol: ip(38) } };
  }
  expect(ethernet.type).toBe('0x0800');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sum = 0;
  for (let i = 14; i < 34; i += 2) sum += v.getUint16(i);
  while (sum >>> 16) sum = (sum & 0xffff) + (sum >>> 16);
  expect(sum).toBe(0xffff);
  expect(bytes.slice(42, 44)).toEqual(Uint8Array.of(0x4e, 0x51));
  return { ethernet, ip: { src: ip(26), dst: ip(30) } };
}

describe('ordinary ARP at the Seal’s Quay', () => {
  it.each(cards)('reproduces the independent $id observations', card => {
    const result = run(input(card));
    expect(result).toMatchObject({ profileId: deck.profileId, roomId: 'spec002:C04', attempt: 1, configurationRevision: 1,
      caseId: card.id, lookup: card.lookup, requestTarget: card.requestTarget, result: card.result, receipt: card.receipt });
    expect(result.trace).toHaveLength(card.trace.length);
    for (const [i, expected] of card.trace.entries()) {
      const step = result.trace[i]!;
      const wire = deck.wires[expected.wire as keyof typeof deck.wires];
      expect(step.wire).toEqual('arp' in wire ? { ...wire, arp: { ...deck.snapshot.commonArpFields, ...wire.arp } } : wire);
      expect(decode(step.bridge.capture!)).toEqual(wire);
      expect(step.acceptedAt).toEqual(expected.acceptedAt);
      expect(step.cacheWrites).toEqual(expected.cacheWrites.map(row));
      expect(step.bridge).toMatchObject({ tick: i + 1, observerId: 'spec002:quay', ingressPortId: 'spec002:' + expected.ingress,
        classifiedVlan: { vid: deck.snapshot.vlan }, reception: { outcome: 'accept' } });
      const decision = { broadcast: 'flood-broadcast', 'known-unicast': 'forward-unicast', 'unknown-unicast': 'flood-unknown-unicast' };
      expect(step.bridge.events).toContain(decision[expected.forwarding as keyof typeof decision]);
      expect(step.bridge.egress.map(copy => local(copy.portId))).toEqual(expected.egress);
      for (const copy of step.bridge.egress) expect(decode(copy.capture)).toEqual(wire);
      expect(step.bridge.payload).toHaveLength('arp' in wire ? 28 : 30);
    }
    expect(result.cacheAfter).toEqual(card.cacheAfter.map(row));
    expect(result.fdbAfter.rows.map(e => [e.vid, e.mac, local(e.portId)])).toEqual(card.fdbAfter);
  });

  it('accepts both request target hardware examples with identical resolution and local evidence', () => {
    const variants = [...deck.requestHardwareVariants.examples, '02:02:02:02:02:02'];
    for (const targetHardware of variants) {
      const result = run({ ...input(), requestTargetHardware: targetHardware });
      const request = result.trace[0]!.bridge.capture!;
      expect(decode(request)).toMatchObject({ ethernet: { dst: 'ff:ff:ff:ff:ff:ff' }, arp: { targetHardware } });
      expect(result.receipt).toEqual({ observer: 'peer', step: 3 });
      expect(viewEthernetFrame(request, 'included')).toMatchObject({ kind: 'authoring-error' });
      expect(viewEthernetFrame(request, 'included', 'quay').kind).toBe('frame-view');
      const malformed = request.slice(); malformed[18] = 8;
      expect(viewEthernetFrame(malformed, 'included', 'quay').kind).toBe('authoring-error');
    }
  });

  it('reuses the usable mapping from an actual prior exchange with an independently cold bridge', () => {
    const cold = run(input(cards[3]));
    const warm = run({ ...input(cards[3]), initialCache: cold.cacheAfter, attempt: 7 });
    expect(warm.lookup).toBe('hit');
    expect(warm.trace).toHaveLength(1);
    expect(warm.trace[0]!.bridge.databaseBefore.rows).toEqual([]);
    expect(warm.receipt).toEqual({ observer: 'gateway', step: 1 });
    expect(warm.destinationIp).toBe('198.51.100.7');
    expect(warm.attempt).toBe(7);
  });

  it('scopes lookup to owner, interface and IPv4, and refreshes an existing non-target ARP row', () => {
    const sender = row('sender-peer4');
    const foreign = [{ ...sender, interface: 'eth1' }, { ...sender, owner: 'gateway' as const },
      row('sender-gateway4'), { ...row('gateway-sender4'), mac: '02:00:00:00:00:22' }];
    const result = run({ ...input(), initialCache: foreign });
    expect(result.lookup).toBe('miss');
    expect(result.trace[0]!.cacheWrites).toEqual([row('peer-sender4'), row('gateway-sender4')]);
    expect(result.cacheAfter).toContainEqual(foreign[0]);
    expect(foreign.at(-1)!.mac).toBe('02:00:00:00:00:22');
  });

  it('requires the expected address holder to receive the outgoing data before recording a receipt', () => {
    const wrong = { ...row('sender-gateway4'), mac: row('sender-peer4').mac };
    const result = run({ ...input(cards[3]), initialCache: [wrong] });
    expect(result.trace[0]!.acceptedAt).toEqual(['peer']);
    expect(result.receipt).toBeNull();
    expect(result.trace[0]!.wire).toMatchObject({ ip: { dst: '198.51.100.7' } });
  });

  it('rejects missing or inconsistent route decisions and malformed exercise state without an observation', () => {
    for (const patch of [{ ...deck.invalidInput.delivery }, { nextHop: '198.51.100.7' }, { destinationIp: '999.4.3.2' },
      { ...deck.deliveries.remote4, destinationIp: '224.0.0.1' }, { attempt: -1 }, { caseId: '' }, { initialCache: [row('sender-peer4'), row('sender-peer4')] },
      { initialCache: [{ ...row('sender-peer4'), mac: 'ff:ff:ff:ff:ff:ff' }] }]) {
      expect(resolveQuayDelivery({ ...input(), ...patch } as QuayDelivery)).toMatchObject({ kind: 'authoring-error', trace: [], learnerVerdict: null });
    }
  });
});
