// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import deck from '../fixtures/spec002/neighbor-resolution.json';

function lookup<T extends object>(table: T, key: string): T[keyof T] {
  if (!Object.hasOwn(table, key)) throw new Error(`Missing fixture record ${key}`);
  return table[key as keyof T];
}

const { p1: sender, p2: peer, p3: gateway } = deck.snapshot.ports;
const broadcast = 'ff:ff:ff:ff:ff:ff';
const cases = new Map(deck.cases.map(card => [card.id, card]));

const paths = [
  { host: 'peer', target: peer, port: 'p2', delivery: 'peer4', destination: '192.0.2.20', letter: 'peer-letter' },
  { host: 'gateway', target: gateway, port: 'p3', delivery: 'remote4', destination: '198.51.100.7', letter: 'remote-letter' },
];

describe('T009 authored neighbor observations', () => {
  it('uses the specified addresses, supplied decisions and fresh VLAN-10 switch for every send', () => {
    expect([deck.snapshot.bridge, deck.snapshot.vlan, deck.snapshot.ipv4Prefix]).toEqual(['quay', 10, '192.0.2.0/24']);
    expect([sender.ipv4, peer.ipv4, gateway.ipv4]).toEqual(['192.0.2.10', '192.0.2.20', '192.0.2.1']);
    expect([sender.mac, peer.mac, gateway.mac]).toEqual(['00:00:5e:00:53:0a', '00:00:5e:00:53:0b', '00:00:5e:00:53:01']);
    expect(deck.deliveries.peer4).toEqual({ decision: 'on-link', nextHop: peer.ipv4, destinationIp: peer.ipv4 });
    expect(deck.deliveries.remote4).toEqual({ decision: 'via-gateway', nextHop: gateway.ipv4, destinationIp: '198.51.100.7' });
    expect(deck.snapshot.initialFdb).toEqual([]);
    expect(deck.snapshot.initialDataReceipts).toEqual([]);
    expect(deck.snapshot.commonArpFields).toEqual({
      hardwareType: 1, protocolType: '0x0800', hardwareLength: 6, protocolLength: 4,
    });
    expect(deck.cases.map(c => c.id).sort()).toEqual([
      'gateway-hit', 'gateway-miss', 'gateway-unanswered', 'ipv6-miss', 'peer-hit', 'peer-miss', 'peer-unanswered',
    ]);
  });

  for (const { host, target, port, delivery, destination, letter } of paths) {
    const ask = `ask-${host}`;
    const reply = `${host}-reply`;
    const mapping = `sender-${host}4`;
    const reverse = `${host}-sender4`;
    it(`addresses each IPv4 and ARP envelope for the supplied ${host} decision`, () => {
      const request = lookup(deck.wires, ask);
      expect(request.ethernet).toEqual({ type: '0x0806', src: sender.mac, dst: broadcast });
      expect(request).not.toHaveProperty('ip');
      expect(request).toHaveProperty('arp', expect.objectContaining({
        operation: 1, senderHardware: sender.mac, senderProtocol: sender.ipv4, targetProtocol: target.ipv4,
      }));
      expect(lookup(deck.wires, reply)).toEqual({
        ethernet: { type: '0x0806', src: target.mac, dst: sender.mac },
        arp: { operation: 2, senderHardware: target.mac, senderProtocol: target.ipv4,
          targetHardware: sender.mac, targetProtocol: sender.ipv4 },
      });
      expect(lookup(deck.wires, letter)).toEqual({
        ethernet: { type: '0x0800', src: sender.mac, dst: target.mac },
        ip: { src: sender.ipv4, dst: destination },
      });
      expect(lookup(deck.cacheRows, mapping)).toEqual({
        owner: sender.host, interface: sender.interface, address: target.ipv4, mac: target.mac, state: 'usable',
      });
      expect(lookup(deck.cacheRows, reverse)).toEqual({
        owner: host, interface: target.interface, address: sender.ipv4, mac: sender.mac, state: 'usable',
      });
    });

    it.each(['miss', 'hit', 'unanswered'])(`${host} %s has the predicted exchange and last receipt`, mode => {
      const card = cases.get(`${host}-${mode}`)!;
      const hit = mode === 'hit';
      const unanswered = mode === 'unanswered';
      expect(card.delivery).toBe(delivery);
      expect(card.initialCache).toEqual(hit ? [mapping] : []);
      expect(card.targetAddressAssigned).toBe(!unanswered);
      expect(card.lookup).toBe(hit ? 'hit' : 'miss');
      expect(card.requestTarget).toBe(hit ? null : target.ipv4);
      const request = { wire: ask, ingress: 'p1', egress: ['p2', 'p3'], forwarding: 'broadcast',
        acceptedAt: ['peer', 'gateway'], cacheWrites: unanswered ? [] : [reverse] };
      const response = { wire: reply, ingress: port, egress: ['p1'], forwarding: 'known-unicast',
        acceptedAt: ['sender'], cacheWrites: [mapping] };
      const data = { wire: letter, ingress: 'p1', egress: hit ? ['p2', 'p3'] : [port],
        forwarding: hit ? 'unknown-unicast' : 'known-unicast', acceptedAt: [host], cacheWrites: [] };
      if (unanswered) {
        expect(card.trace).toEqual([request]);
        expect(card.result).toBe('unresolved-at-timeout');
        expect(card.receipt).toBeNull();
        expect(card.cacheAfter).toEqual([]);
      } else if (hit) {
        expect(card.trace).toEqual([data]);
        expect(card.result).toBe('used-cache');
        expect(card.receipt).toEqual({ observer: host, step: 1 });
        expect(card.cacheAfter).toEqual([mapping]);
      } else {
        expect(card.trace).toEqual([request, response, data]);
        expect(card.result).toBe('resolved-by-reply');
        expect(card.receipt).toEqual({ observer: host, step: 3 });
        expect([...card.cacheAfter].sort()).toEqual([reverse, mapping].sort());
      }
    });
  }

  it('maps the IPv6 target to its solicited-node group and Ethernet multicast destination', () => {
    expect(deck.deliveries.peer6).toEqual({ decision: 'on-link', nextHop: peer.ipv6, destinationIp: peer.ipv6 });
    const { solicitation } = deck.wires;
    // The peer address ends in two explicit hextets. Take their low 24 bits.
    const tail = peer.ipv6.split(':').slice(-2).map(h => h.padStart(4, '0')).join('').slice(-6);
    expect(tail).toBe('123456');
    expect(solicitation.ethernet).toEqual({ type: '0x86dd', src: sender.mac,
      dst: ['33:33:ff', ...tail.match(/../g)!].join(':') });
    expect(solicitation.ip).toEqual({ src: sender.ipv6, dst: `ff02::1:ff${tail.slice(0, 2)}:${tail.slice(2)}`,
      nextHeader: 58, hopLimit: 255 });
    expect(solicitation.icmpv6).toEqual({ type: 135, code: 0, target: peer.ipv6, sourceLinkLayer: sender.mac });
  });

  it('returns a solicited advertisement to the individual requester, then delivers the local IPv6 letter', () => {
    expect(deck.wires.advertisement).toEqual({
      ethernet: { type: '0x86dd', src: peer.mac, dst: sender.mac },
      ip: { src: peer.ipv6, dst: sender.ipv6, nextHeader: 58, hopLimit: 255 },
      icmpv6: { type: 136, code: 0, target: peer.ipv6, targetLinkLayer: peer.mac,
        router: false, solicited: true, override: true },
    });
    expect(deck.wires['ipv6-letter']).toEqual({
      ethernet: { type: '0x86dd', src: sender.mac, dst: peer.mac }, ip: { src: sender.ipv6, dst: peer.ipv6 },
    });
    expect(cases.get('ipv6-miss')).toMatchObject({
      delivery: 'peer6', initialCache: [], targetAddressAssigned: true, lookup: 'miss', requestTarget: null,
      trace: [
        { wire: 'solicitation', ingress: 'p1', egress: ['p2', 'p3'], forwarding: 'multicast', acceptedAt: ['peer'] },
        { wire: 'advertisement', ingress: 'p2', egress: ['p1'], forwarding: 'known-unicast', acceptedAt: ['sender'] },
        { wire: 'ipv6-letter', ingress: 'p1', egress: ['p2'], forwarding: 'known-unicast', acceptedAt: ['peer'] },
      ],
      result: 'resolved-by-advertisement', receipt: { observer: 'peer', step: 3 },
    });
  });

  it('changes the peer entry from STALE on solicitation receipt to DELAY on advertisement send', () => {
    const card = cases.get('ipv6-miss')!;
    const peerEntry = { owner: peer.host, interface: peer.interface, address: sender.ipv6, mac: sender.mac };
    const delayed = { ...peerEntry, state: 'DELAY' };
    const reachable = { owner: sender.host, interface: sender.interface, address: peer.ipv6, mac: peer.mac, state: 'REACHABLE' };
    const rows = (ids: string[]) => ids.map(id => lookup(deck.cacheRows, id));
    expect(card.trace.map(step => rows(step.cacheWrites))).toEqual([
      [{ ...peerEntry, state: 'STALE' }], [delayed, reachable], [],
    ]);
    expect(rows(card.cacheAfter)).toHaveLength(2);
    expect(rows(card.cacheAfter)).toEqual(expect.arrayContaining([delayed, reachable]));
  });

  it.each(deck.cases)('$id leaves only rows justified by their owners’ observations', card => {
    const learned = new Map<string, string>();
    const mappings = new Map<string, string>();
    function writeMapping(id: string) {
      const row = lookup(deck.cacheRows, id);
      mappings.set(`${row.owner}/${row.interface}/${row.address}`, id);
    }
    card.initialCache.forEach(writeMapping);
    for (const step of card.trace) {
      const { ethernet } = lookup(deck.wires, step.wire);
      const transmitter = lookup(deck.snapshot.ports, step.ingress);
      expect(transmitter.mac).toBe(ethernet.src);
      learned.set(ethernet.src, step.ingress);
      for (const change of step.cacheWrites) {
        expect([transmitter.host, ...step.acceptedAt]).toContain(lookup(deck.cacheRows, change).owner);
        writeMapping(change);
      }
    }
    expect(card.fdbAfter).toEqual(Array.from(learned, ([mac, port]) => [deck.snapshot.vlan, mac, port]));
    expect([...card.cacheAfter].sort()).toEqual([...mappings.values()].sort());
  });

  it('keeps the Ethernet broadcast and leaves the request target-hardware value ungraded', () => {
    const variant = deck.requestHardwareVariants;
    expect(variant).toEqual({
      baseWire: 'ask-peer', replaceOnly: 'arp.targetHardware', examples: ['00:00:00:00:00:00', broadcast],
      graded: false, expectedCaseForBoth: 'peer-miss',
    });
    const card = cases.get(variant.expectedCaseForBoth)!;
    expect(card.trace[0]?.wire).toBe(variant.baseWire);
    expect(card.requestTarget).toBe(peer.ipv4);
    expect(deck.wires['ask-peer'].arp.targetHardware).toBe(variant.examples[0]);
    expect(deck.wires['ask-peer'].ethernet.dst).toBe(broadcast);
  });

  it.each(deck.incorrectPredictions)('refutes $case $field at the named observation', answer => {
    const card = cases.get(answer.case)!;
    expect(answer.prediction).not.toEqual(answer.observed);
    if (answer.step === undefined) {
      expect(card).toHaveProperty(answer.field, answer.observed);
    } else {
      const step = card.trace[answer.step - 1]!;
      expect(lookup(deck.wires, step.wire)).toHaveProperty(answer.field, answer.observed);
    }
  });

  it('records the missing supplied gateway as an input error before any learner verdict', () => {
    expect(deck.invalidInput.delivery).toEqual({ ...deck.deliveries.remote4, nextHop: null });
    expect(deck.invalidInput).toMatchObject({ result: 'authoring-error', trace: [], learnerVerdict: null });
  });

  it('compares a supplied second envelope with the last observed city receipt', () => {
    const comparison = deck.posternComparison;
    const card = cases.get(comparison.observedCase)!;
    expect(card.receipt).toEqual({ observer: 'gateway', step: comparison.observedStep });
    expect(card.trace[comparison.observedStep - 1]?.wire).toBe('remote-letter');
    const observed = deck.wires['remote-letter'];
    expect(comparison.illustrativeEgress.ip).toEqual(observed.ip);
    expect(comparison.illustrativeEgress.ethernet.type).toBe(observed.ethernet.type);
    const macs = [observed.ethernet.src, observed.ethernet.dst,
      comparison.illustrativeEgress.ethernet.src, comparison.illustrativeEgress.ethernet.dst];
    expect(new Set(macs).size).toBe(4);
    expect([comparison.lastVerifiedHop, comparison.nextObserver, comparison.onwardStatus]).toEqual(['gateway', null, 'unknown']);
  });
});
