// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import deck from '../fixtures/spec002/neighbor-resolution.json';
import sample from '../../content/spec002/exhibits/ipv6-neighbor.json';
import room from '../../content/spec002/rooms/C04.json';
import station from '../../content/spec002/quay-neighbors.json';

// T009 is the independent paper capture. Never load that fixture in the game.
const lookup = deck.cases.find(entry => entry.id === 'ipv6-miss')!;
const { p1, p2, p3 } = deck.snapshot.ports;
const [ns, na, data] = sample.frames;

describe('IC-T076 · the Seal’s neighbor lantern', () => {
  it('is the recorded peer lookup on this VLAN, separate from the Quay objective', () => {
    expect(sample.roomId).toBe(room.id);
    expect(sample.ruleId).toBe(room.ruleId);
    expect(sample.profileId).toBe(deck.profileId);
    expect(sample.profileId).toBe(station.profileId);
    expect(sample.vlan).toBe(deck.snapshot.vlan);
    expect(sample.caseId).toBe(lookup.id);
    expect(sample).not.toHaveProperty('objectiveId');
    expect(sample.boundary).toContain('This link only');
    expect(sample.frames).toHaveLength(lookup.trace.length);
    expect(new Set(sample.frames.map(frame => frame.dial)).size).toBe(3);
  });

  for (const [i, step] of lookup.trace.entries()) {
    it('matches the ordered Ethernet, packet and control fields of ' + step.wire, () => {
      const expected = deck.wires[step.wire as keyof typeof deck.wires];
      const { wire, ethernet, ip, icmpv6, ingress, egress, acceptedAt } = sample.frames[i]!;
      expect(wire).toBe(step.wire);
      expect({ ethernet, ip, ...(icmpv6 ? {icmpv6} : {}) }).toStrictEqual(expected);
      expect({ ingress, egress, acceptedAt: [acceptedAt] }).toEqual({
        ingress:step.ingress, egress:step.egress, acceptedAt:step.acceptedAt,
      });
    });
  }

  it('takes the low 24 target bits and maps the resulting group to Ethernet multicast', () => {
    const [hi, lo] = p2.ipv6.split('::')[1]!.split(':') as [string, string];
    const suffix = hi.padStart(4, '0').slice(-2) + lo.padStart(4, '0');
    expect(ns!.icmpv6!.target).toBe(p2.ipv6);
    expect(ns!.ip.dst).toBe('ff02::1:ff' + suffix.slice(0, 2) + ':' + suffix.slice(2));
    expect(ns!.ethernet.dst).toBe('33:33:ff:' + suffix.match(/../g)!.join(':'));
    const trap = deck.incorrectPredictions.find(item => item.case === lookup.id)!;
    expect(ns!.ethernet.dst).not.toBe(trap.prediction);
    expect(ns!.ethernet.dst).toBe(trap.observed);
    expect(p3.ipv6).toBeNull();
    expect(ns!.egress).toEqual(['p2','p3']);
    expect(ns!.acceptedAt).toBe(p2.host);
  });

  it('pairs the solicitation with a solicited, directed answer and only then a local receipt', () => {
    expect(na!.icmpv6!.target).toBe(ns!.icmpv6!.target);
    expect(na!.icmpv6!.solicited).toBe(true);
    expect(na!.ip.dst).toBe(p1.ipv6);
    expect(na!.ethernet.dst).toBe(p1.mac);
    expect(ns!.receipt).toBeUndefined();
    expect(na!.receipt).toBeUndefined();
    expect(data!.receipt).toEqual(lookup.receipt);
    expect(data!.ethernet.dst).toBe(na!.icmpv6!.targetLinkLayer);
    expect(data!.ip.dst).toBe(deck.deliveries.peer6.destinationIp);
    expect(data!.icmpv6).toBeUndefined();
  });

  it('reflects the host cache changes after each wire event, including peer use on send', () => {
    const cache:Record<string,string> = { sender:'INCOMPLETE' };
    for (const [i, step] of lookup.trace.entries()) {
      for (const id of step.cacheWrites) {
        const entry = deck.cacheRows[id as keyof typeof deck.cacheRows];
        cache[entry.owner] = entry.state;
      }
      expect(sample.frames[i]!.cache).toEqual(cache);
    }
    expect(cache).toEqual({ sender:'REACHABLE', peer:'DELAY' });
  });

  it('uses three separate EtherTypes in the comparison', () => {
    expect(sample.comparison.map(card => [card.name,card.type])).toEqual([
      ['ARP', deck.wires['ask-peer'].ethernet.type],
      ['IPv4', deck.wires['peer-letter'].ethernet.type],
      ['IPv6', deck.wires.solicitation.ethernet.type],
    ]);
  });
});
