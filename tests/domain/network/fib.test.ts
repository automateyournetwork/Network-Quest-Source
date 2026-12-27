// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
  deriveFib, lookupFib, selectFib, validateFibPairs, type FibPacket, type FibPair, type FibTable,
} from '../../../src/domain/network/fib.ts';
import { settleRib, type RibCandidate, type RibInput } from '../../../src/domain/network/rib.ts';
import deck from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import { hallInput } from './rib-fixture.ts';

const hall = deck.profiles.hall;
const { pairs } = hall.tables;
const { letter, partner, collision, other, outer, away } = hall.packets;
const packets: Record<string, FibPacket> = hall.packets;
const offers = hall.tables.candidates as Record<string, RibCandidate>;

function settled(input: RibInput) {
  const result = settleRib(input);
  if (result.outcome !== 'accepted') throw Error(JSON.stringify(result));
  return result;
}

function table(configuration: string) {
  return deriveFib(settled(hallInput(configuration)));
}

function selected(fib: FibTable, packet: FibPacket, mapping: readonly FibPair[] = pairs) {
  const result = selectFib(fib, packet, mapping);
  if (result.outcome !== 'selected') throw Error(JSON.stringify(result));
  return result;
}

describe('NW05 FIB observations', () => {
  it.each(Object.entries(deck.evidence.views))('projects every installed path and target for %s', (name, view) => {
    const rib = settled(hallInput(name));
    const before = structuredClone(rib);
    const fib = deriveFib(rib);
    expect(rib).toEqual(before);
    expect(deriveFib({ ...rib, installed: [...rib.installed].reverse() })).toEqual(fib);
    expect(fib.vrf).toBe(hall.vrf);
    expect(fib.family).toBe(hall.family);
    expect(fib.entries).toHaveLength(view.fib.length);
    for (const { nextHop, ...entry } of fib.entries) {
      expect(nextHop).toBe(offers[entry.route]!.nextHop);
      // The exhibit names a rack slot. Compare its actual link and IP, without consulting a cache.
      const { adjacency, ...expected } = view.fib.find(row => row.route === entry.route)!;
      expect(entry).toEqual(expected);
      if (adjacency !== null) {
        const slot = deck.evidence.rack[adjacency as keyof typeof deck.evidence.rack];
        expect(slot).toMatchObject({ interface: entry.interface, nextHop: entry.immediate });
      } else expect(entry.mode).toBe('attached');
    }
  });

  it('matches the ordered destination probes and packet choices, including failed predictions and changed offers', () => {
    let probes = 0;
    let selections = 0;
    for (const card of deck.cases) {
      if (card.action.type === 'open') continue;
      const input = hallInput(card.initial.configuration);
      const active = { ...input.candidates };
      const observations = [];
      for (const step of card.action.steps ?? []) {
        if (step.type === 'change' && 'withdraw' in step && 'offer' in step) {
          for (const id of step.withdraw!) delete active[id];
          for (const id of step.offer!) active[id] = offers[id]!;
          continue;
        }
        const fib = deriveFib(settled({ ...input, candidates: active }));
        if (step.type === 'lookup-prefix' && 'destination' in step) {
          const result = lookupFib(fib, step.destination!);
          if (result.outcome === 'authoring-error') throw Error(card.id);
          expect(result).not.toHaveProperty('entry');
          const { destination, matches, prefix } = result;
          observations.push({ type: 'prefix.shown', destination, matches, prefix, member: null,
            ...(result.outcome === 'no-match' ? { reason: result.reason } : {}) });
          probes++;
        }
        const released = step.type === 'release' && card.expected.events.some(e => e.type === 'dispatch.released');
        if ((step.type === 'predict-send' || released) && 'packet' in step) {
          const { matches, prefix, entry, memberKey, immediate } = selected(fib, packets[step.packet!]!);
          observations.push({ type: 'fib.selected', pbr: null, matches, prefix, route: entry.route, memberKey });
          observations.push({ type: 'next-hop.resolved', path: entry.resolution, immediate, interface: entry.interface });
          selections++;
        }
      }
      const expected = card.expected.events
        .filter(event => ['prefix.shown', 'fib.selected', 'next-hop.resolved'].includes(event.type))
        .map(({ atMs: _tick, ...observation }) => observation);
      expect(observations, card.id).toEqual(expected);
    }
    expect([probes, selections]).toEqual([7, 62]);
  });

  it('validates the complete profile before play and refuses the two malformed mappings', () => {
    const fib = table('base');
    const declared = Object.values(packets);
    expect(validateFibPairs(fib, pairs, declared)).toEqual({ outcome: 'accepted' });
    const malformed = {
      'NW05.invalid-mapping': pairs.slice(1),
      'NW05.invalid-nonmember': [{ ...pairs[0]!, nextHop: '203.0.113.6' }, ...pairs.slice(1)],
    };
    for (const [id, mapping] of Object.entries(malformed)) {
      const { expected } = deck.cases.find(card => card.id === id)!;
      const error = { outcome: expected.outcome, reason: expected.reason, recoverable: true };
      expect(validateFibPairs(fib, mapping, declared)).toEqual(error);
      expect(selectFib(fib, letter, mapping)).toEqual(error);
    }
  });
});

describe('NW05 longest match and pair controls', () => {
  it('checks every /25 boundary address without selecting an ECMP member or treating a probe as a send', () => {
    const fib = table('base');
    for (let n = 0; n < 256; n++) {
      const destination = '198.51.100.' + n;
      const result = lookupFib(fib, destination);
      if (result.outcome !== 'matched') throw Error(destination);
      expect(result.prefix).toBe(n < 128 ? '198.51.100.0/25' : '198.51.100.0/24');
      expect(result.matches).toEqual(n < 128 ? ['left', 'right', 's24', 's0'] : ['s24', 's0']);
      expect(result.members.map(row => row.route)).toEqual(n < 128 ? ['left', 'right'] : ['s24']);
      expect(result).not.toHaveProperty('memberKey');
    }
  });

  it('keeps packet pairs stable through reordering, including collisions and a destination-only change', () => {
    const fib = table('base');
    const mapping = structuredClone(pairs);
    const inputs = [letter, partner, collision, other, partner, letter];
    const before = structuredClone({ fib, mapping, inputs });
    expect(inputs.map(packet => selected(fib, packet, mapping).entry.route))
      .toEqual(['left', 'right', 'left', 'right', 'right', 'left']);
    expect({ fib, mapping, inputs }).toEqual(before);
    expect(inputs.map(packet => selected(fib, packet, [...mapping].reverse()).entry.route))
      .toEqual(['left', 'right', 'left', 'right', 'right', 'left']);
    expect(selected({ ...fib, entries: [...fib.entries].reverse() }, letter)).toEqual(selected(fib, letter));
    const moved = [{ ...mapping[0]!, nextHop: '203.0.113.26' }, ...mapping.slice(1)];
    expect(selected(fib, letter, moved).entry.route).toBe('right');
  });

  it('uses a singleton without a pair key after a cost change, host installation or withdrawal', () => {
    const input = hallInput('base');
    const left = { ...input.candidates['left']!, metric: 25 };
    const changed = deriveFib(settled({ ...input, candidates: { ...input.candidates, left } }));
    expect(selected(changed, letter)).toMatchObject({
      memberKey: null, entry: { route: 'right' }, matches: ['right', 's24', 's0'],
    });
    expect(selected(table('host'), letter, [])).toMatchObject({
      memberKey: null, entry: { route: 'last' }, matches: ['last', 'left', 'right', 's24', 's0'],
    });
    expect(selected(table('wide'), partner)).toMatchObject({ memberKey: null, entry: { route: 's24' } });
    expect(selected(table('base'), away, [])).toMatchObject({ memberKey: null, prefix: '0.0.0.0/0' });
  });

  it('distinguishes a genuine miss from absent, ambiguous or ineligible authored ECMP choices', () => {
    const fib = table('base');
    expect(selectFib(table('absent'), away)).toMatchObject({
      outcome: 'no-match', reason: 'no-installed-match', matches: [], members: [], prefix: null,
    });
    const packet = { ...letter, source: '192.0.2.34' };
    expect(selectFib(fib, packet, pairs)).toMatchObject({ outcome: 'authoring-error', reason: 'unmapped-pair' });
    expect(selectFib(fib, letter, [...pairs, pairs[0]!])).toMatchObject({
      outcome: 'authoring-error', reason: 'unmapped-pair',
    });
    expect(selectFib(fib, letter, [{ ...pairs[0]!, interface: 'Gi0/0' }])).toMatchObject({
      outcome: 'authoring-error', reason: 'invalid-pair-member',
    });
    const input = hallInput('base');
    const left = { ...input.candidates['left']!, nextHop: '203.0.113.14' };
    const changed = deriveFib(settled({ ...input, candidates: { ...input.candidates, left } }));
    expect(selectFib(changed, letter, pairs)).toMatchObject({
      outcome: 'authoring-error', reason: 'invalid-pair-member',
    });
    expect(selected(changed, letter, [{ ...pairs[0]!, nextHop: left.nextHop }]).immediate).toBe(left.nextHop);
  });

  it('looks up an attached destination itself and keeps a recursive intermediate out of the link target', () => {
    const fib = table('nested');
    const peer = '203.0.113.6';
    expect(selected(fib, { ...outer, destination: peer })).toMatchObject({
      entry: { mode: 'attached', route: 'c6', nextHop: null, immediate: null }, immediate: peer, memberKey: null,
    });
    expect(selected(fib, letter)).toMatchObject({
      destination: letter.destination, immediate: peer, memberKey: null,
      entry: { mode: 'forward', route: 'outer', nextHop: '192.0.2.88', resolution: ['outer', 'middle', 'inner', 'c6'] },
    });
  });
});

describe('FIB scope and supported address forms', () => {
  it('keeps identical destinations separate in renamed VRFs with different links and routes', () => {
    function makeTable(vrf: string, peer: string) {
      const prefix = peer.slice(0, -1) + '0/30';
      const local = peer.slice(0, -1) + '1';
      return deriveFib(settled({
        vrf, family: 'ipv4', ospfMaximumPaths: 2, maxNextHopLookups: 1,
        interfaces: { river: { vrf, prefix, address: local, peer, link: 'up' } },
        candidates: {
          upstream: { prefix, interface: 'river', source: 'connected', nextHop: null, metric: null, unit: null },
          lake: { prefix: '10.128.0.0 255.128.0.0', source: 'static', nextHop: peer, metric: null, unit: null },
        },
      }));
    }
    const packet = { source: '10.8.5.4', destination: '10.128.0.1' };
    const red = makeTable('RED', '10.0.1.2');
    const blue = makeTable('BLUE', '10.0.2.2');
    expect(selected(red, packet, [])).toMatchObject({ vrf: 'RED', prefix: '10.128.0.0/9', immediate: '10.0.1.2' });
    expect(selected(blue, packet, [])).toMatchObject({ vrf: 'BLUE', prefix: '10.128.0.0/9', immediate: '10.0.2.2' });
    expect(lookupFib(blue, '10.127.255.255')).toMatchObject({ outcome: 'no-match', reason: 'no-installed-match' });
  });

  it('keeps IPv6 next hops scoped even when two links use the same address', () => {
    const vrf = 'GLACIER';
    const link = { vrf, prefix: 'fe80::/64', address: 'fe80::1', peer: 'fe80::2', link: 'up' } as const;
    const attached = { prefix: link.prefix, source: 'connected', nextHop: null, metric: null, unit: null } as const;
    const path = { prefix: '2001:db8:22::/48', source: 'ospf', nextHop: 'fe80::2', metric: 9, unit: 'cost' } as const;
    const fib = deriveFib(settled({
      vrf, family: 'ipv6', maxNextHopLookups: 1, ospfMaximumPaths: 2, interfaces: { west: link, east: link },
      candidates: {
        westLink: { ...attached, interface: 'west' }, eastLink: { ...attached, interface: 'east' },
        one: { ...path, interface: 'west' }, two: { ...path, interface: 'east' },
        default: { prefix: '::/0', source: 'static', nextHop: 'FE80::2', interface: 'east', metric: null, unit: null },
      },
    }));
    const packet = { source: '2001:db8:5::4', destination: '2001:0DB8:0022::7' };
    const mapping = { ...packet, destination: '2001:db8:22::7', nextHop: 'FE80:0:0:0:0:0:0:2' };
    expect(selectFib(fib, packet, [mapping])).toMatchObject({
      outcome: 'authoring-error', reason: 'invalid-pair-member',
    });
    expect(selected(fib, packet, [{ ...mapping, interface: 'west' }])).toMatchObject({
      family: 'ipv6', prefix: path.prefix, matches: ['one', 'two', 'default'], immediate: link.peer,
      memberKey: [packet.source, mapping.destination], entry: { route: 'one', interface: 'west' },
    });
    expect(selected(fib, { ...packet, destination: '2001:db8:23::7' }, [])).toMatchObject({
      prefix: '::/0', immediate: link.peer, memberKey: null, entry: { interface: 'east', resolution: ['default', 'eastLink'] },
    });
    expect(lookupFib(fib, 'fe80::2')).toMatchObject({ outcome: 'authoring-error', reason: 'ambiguous-link-scope' });
    expect(lookupFib(fib, letter.destination)).toMatchObject({ outcome: 'authoring-error', reason: 'invalid-destination' });
  });

  it('rejects malformed addresses, even in a mapping made idle by a withdrawal', () => {
    const fib = table('base');
    expect(selectFib(fib, { ...outer, source: '192.0.2.256' })).toMatchObject({
      outcome: 'authoring-error', reason: 'invalid-source',
    });
    expect(selectFib(fib, { ...outer, destination: '2001:db8::1' })).toMatchObject({
      outcome: 'authoring-error', reason: 'invalid-destination',
    });
    expect(validateFibPairs(table('single'), [{ ...pairs[0]!, nextHop: 'bad' }], [letter])).toMatchObject({
      outcome: 'authoring-error', reason: 'invalid-pair-member',
    });
    expect(validateFibPairs(table('absent'), pairs, [away])).toEqual({ outcome: 'accepted' });
  });
});
