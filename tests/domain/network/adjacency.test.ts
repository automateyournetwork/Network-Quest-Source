// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
  inspectNeighborCache, lookupAdjacency, resolveAdjacency, traceNextHop,
  type AdjacencyInput, type AdjacencyInterface, type NeighborBinding,
} from '../../../src/domain/network/adjacency.ts';
import { deriveFib, lookupFib, selectFib, type FibPacket, type FibSelection } from '../../../src/domain/network/fib.ts';
import { settleRib, type RibCandidate } from '../../../src/domain/network/rib.ts';
import letterDeck from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import deck from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import { hallInput } from './rib-fixture.ts';

const hall = deck.profiles.hall;
const { letter, outer, away } = hall.packets;
const packets: Record<string, FibPacket> = hall.packets;
const offers = hall.tables.candidates as Record<string, RibCandidate>;
const rack = Object.values(deck.evidence.rack);
const fixed: NeighborBinding[] = Object.entries(hall.tables.cache).map(([ip, row]) => ({
  family: 'ipv4', vrf: hall.vrf, interface: row.interface, ip, mac: row.mac, learnedMs: 0, expiresMs: null,
}));

function scenario(name: string): AdjacencyInput {
  const input = hallInput(name);
  return { ...input, interfaces: input.interfaces as AdjacencyInput['interfaces'], pairs: hall.tables.pairs };
}

function selected(input: AdjacencyInput, packet: FibPacket) {
  const rib = settleRib(input);
  if (rib.outcome !== 'accepted') throw Error(JSON.stringify(rib));
  const selection = selectFib(deriveFib(rib), packet, input.pairs);
  if (selection.outcome !== 'selected') throw Error(JSON.stringify(selection));
  return selection;
}

function changeLink(input: AdjacencyInput, name: string, fields: Partial<AdjacencyInterface>): AdjacencyInput {
  return { ...input, interfaces: { ...input.interfaces, [name]: { ...input.interfaces[name]!, ...fields } } };
}

describe('NW05 recursive paths and Ethernet rewrites', () => {
  it('refuses a prefix probe supplied in place of a packet choice without a request', () => {
    const input = scenario('base');
    const rib = settleRib(input);
    if (rib.outcome !== 'accepted') throw Error(rib.reason);
    const probe = lookupFib(deriveFib(rib), '198.51.100.127');
    expect(resolveAdjacency(input, probe as unknown as FibSelection, [], 0, 60))
      .toEqual({ outcome: 'authoring-error', reason: 'invalid-selection', recoverable: true });
  });

  it.each(Object.entries(deck.evidence.views))('reaches the correct rack slots in %s', (name, view) => {
    const current = scenario(name);
    for (const { route, adjacency, resolution, prefix, interface: exit } of view.fib) {
      const link = current.interfaces[exit]!;
      const packet = !adjacency ? { ...letter, destination: link.peer }
        : prefix.endsWith('/32') ? { ...letter, destination: prefix.split('/')[0]! }
        : prefix.endsWith('/24') ? outer : prefix.endsWith('/0') ? away : hall.packets.other;
      // Exercise both ECMP exits even when a more specific host prefix shadows the usual test pair.
      const input = prefix.endsWith('/25') ? { ...current, pairs: [{ ...packet, nextHop: link.peer }] } : current;
      const selection = selected(input, packet);
      expect(selection.entry.route).toBe(route);
      const hop = traceNextHop(input, selection);
      expect(hop).toMatchObject({ outcome: 'resolved', path: resolution, connected: link.prefix,
        interface: exit, immediate: link.peer, local: link.address });
      expect(hop).not.toHaveProperty('rewrite');
      expect(hop).not.toHaveProperty('request');
      const hit = lookupAdjacency(input, selection, fixed, 6);
      const slot = adjacency ? deck.evidence.rack[adjacency as keyof typeof deck.evidence.rack]
        : rack.find(row => row.interface === exit)!;
      expect(hit).toMatchObject({ outcome: 'hit', rewrite: slot });
      expect(hit).not.toHaveProperty('request');
    }
  });

  it('matches all 62 observed rewrites through offer changes, including incorrect predictions', () => {
    let count = 0;
    for (const card of deck.cases) {
      if (card.action.type === 'open') continue;
      const current = scenario(card.initial.configuration);
      const candidates = { ...current.candidates };
      const headers = [];
      for (const step of card.action.steps ?? []) {
        if (step.type === 'change' && 'withdraw' in step && 'offer' in step) {
          for (const id of step.withdraw!) delete candidates[id];
          for (const id of step.offer!) candidates[id] = offers[id]!;
        }
        const release = step.type === 'release' && card.expected.events.some(row => row.type === 'dispatch.released');
        if (!(step.type === 'predict-send' || release) || !('packet' in step)) continue;
        const input = { ...current, candidates };
        const selection = selected(input, packets[step.packet!]!);
        const hit = lookupAdjacency(input, selection, fixed, 0);
        if (hit.outcome !== 'hit') throw Error(card.id);
        expect(hit.cache).toEqual(fixed);
        const { nextHop, headerHex } = hit.rewrite;
        headers.push({ nextHop, headerHex });
        count++;
      }
      expect(headers, card.id).toEqual(card.expected.events.flatMap(row =>
        row.type === 'adjacency.hit' && 'headerHex' in row && 'nextHop' in row
          ? [{ nextHop: row.nextHop, headerHex: row.headerHex }] : []));
    }
    expect(count).toBe(62);
  });

  it.each(['unresolved', 'cyclic', 'limit'] as const)('blocks an old nested path in %s with its exclusion', name => {
    const old = selected(scenario('nested'), letter);
    const current = scenario(name);
    const exclusion = deck.evidence.views[name].excluded.find(row => row.route === 'outer')!;
    expect(resolveAdjacency(current, old, fixed, 0, 10)).toEqual({
      outcome: 'unresolved', reason: 'stale-selection', exclusion,
    });
    expect(lookupAdjacency(current, selected(current, letter), fixed, 0)).toMatchObject({
      outcome: 'hit', rewrite: deck.evidence.rack.a10,
    });
  });

  it('blocks a newly self-referential route even with the old connected peer cached', () => {
    const current = scenario('self');
    const input = { ...current, candidates: { ...current.candidates, self: { ...offers['self']!, nextHop: fixed[0]!.ip } } };
    const old = selected(input, { ...letter, destination: offers['self']!.nextHop! });
    expect(lookupAdjacency(current, old, fixed, 0)).toMatchObject({
      outcome: 'unresolved', exclusion: deck.evidence.views.self.excluded.find(row => row.route === 'self'),
    });
  });

  it('rechecks the longest prefix, path, metric, flow assignment and link before any request', () => {
    const input = scenario('base');
    const old = selected(input, letter);
    const exit = old.entry.interface;
    const left = { ...offers['left']!, metric: 23 };
    const changed = { ...input, candidates: { ...input.candidates, left } };
    const moved = { ...input, pairs: [{ ...letter, nextHop: offers['right']!.nextHop! }] };
    for (const current of [changed, moved, scenario('host'), scenario('wide'), changeLink(input, exit, { link: 'down' })]) {
      const result = resolveAdjacency(current, old, [], 0, 100);
      expect(result).toMatchObject({ outcome: 'unresolved', reason: 'stale-selection' });
      expect(result).not.toHaveProperty('request');
    }
    expect(traceNextHop(scenario('absent'), selected(input, away))).toMatchObject({ reason: 'stale-selection' });
    expect(traceNextHop(input, { ...old, immediate: letter.destination })).toMatchObject({ reason: 'stale-selection' });
    expect(traceNextHop(input, { ...old, vrf: 'RIVER' })).toMatchObject({ reason: 'stale-selection' });
    expect(traceNextHop(input, { ...old, family: 'ipv6' })).toMatchObject({ reason: 'stale-selection' });
    expect(traceNextHop(input, selected(input, { ...letter, destination: input.interfaces[exit]!.address })))
      .toEqual({ outcome: 'unresolved', reason: 'not-connected-peer' });
    expect(traceNextHop({ ...input, maxNextHopLookups: 0 }, old)).toMatchObject({
      outcome: 'authoring-error', reason: 'missing-termination-rule', recoverable: true,
    });
  });
});

const postern = letterDeck.profiles.postern;
const { messenger, ingress, egress, farHostDistractor } = postern.topology;
const lifetime = postern.resolution.entryLifetimeMs;
const outbound = { source: messenger.ip, destination: farHostDistractor.ip };
const scope = { family: 'ipv4', vrf: postern.vrf } as const;
const connected = { source: 'connected', nextHop: null, metric: null, unit: null } as const;
type Arp = Omit<NeighborBinding, 'vrf' | 'family'>;

function router(route: { prefix: string; nextHop: string }, peer?: { ip: string; mac: string } | null): AdjacencyInput {
  return {
    ...scope, maxNextHopLookups: 1, ospfMaximumPaths: 1,
    interfaces: {
      [egress.interface]: {
        vrf: scope.vrf, address: egress.ip, prefix: egress.network, link: 'up', mac: egress.mac,
        peer: peer?.ip ?? route.nextHop, ...(peer && { peerMac: peer.mac }),
      },
      [ingress.interface]: {
        vrf: scope.vrf, address: ingress.ip, prefix: ingress.network, link: 'up', mac: ingress.mac,
        peer: messenger.ip, peerMac: messenger.mac,
      },
    },
    candidates: {
      ...Object.fromEntries(postern.tables.connected.map(row => [row.interface, { ...row, ...connected }])),
      remote: { source: 'static', metric: null, unit: null, ...route },
    },
  };
}

function scoped(arp: readonly Arp[]): NeighborBinding[] {
  return arp.map(row => ({ ...scope, ...row }));
}

describe('NW01 cache boundaries and explicit ARP', () => {
  const cards = letterDeck.cases.filter(card => ['hand-over', 'retest', 'predict-cache'].includes(card.action.type));
  it.each(cards)('matches the actual hop and cache for $id regardless of the prediction', card => {
    const { initial, action, expected } = card;
    const current = router(initial.route!, initial.peer);
    const cache = scoped(initial.arp!);
    const atMs = initial.atMs + ('advanceMs' in action ? action.advanceMs! : 0);
    const choice = selected(current, outbound);
    const before = structuredClone({ current, cache, choice });
    const trace = traceNextHop(current, choice);
    expect(trace).toMatchObject({ outcome: 'resolved', connected: egress.network, immediate: initial.route!.nextHop });
    expect(trace).not.toHaveProperty('request');
    const read = lookupAdjacency(current, choice, cache, atMs);
    expect(read).not.toHaveProperty('request');
    const result = resolveAdjacency(current, choice, cache, atMs, lifetime);
    if (result.outcome !== 'hit' && result.outcome !== 'learned') throw Error(JSON.stringify(result));
    expect(result.cache).toEqual(scoped(expected.residual.arp!));
    expect(result.binding).toEqual(result.cache[0]);
    const event = (type: string) => expected.events.find(row => row.type === type);
    expect(event('ethernet.built')).toMatchObject({
      sourceMac: result.rewrite.src, destinationMac: result.rewrite.dst, interface: result.rewrite.interface,
      etherType: result.rewrite.headerHex.slice(-4),
    });
    if (result.outcome === 'hit') {
      expect(result).toEqual(read);
      expect(event('arp.hit')).toMatchObject(initial.arp![0]!);
      expect(event('arp.request')).toBeUndefined();
      expect(result).not.toHaveProperty('request');
    } else {
      expect(read).toMatchObject({ outcome: 'miss', reason: cache.length ? 'expired' : 'absent' });
      expect(read).not.toHaveProperty('rewrite');
      expect(event('arp.request')).toMatchObject(result.request);
      expect(event('arp.reply')).toMatchObject(result.reply);
      expect(event('arp.learned')).toMatchObject(expected.residual.arp![0]!);
      if (cache.length) expect(event('arp.expired')).toMatchObject(initial.arp![0]!);
    }
    expect({ current, cache, choice }).toEqual(before);
  });

  it('does not refresh on inspection and expires exactly at the exclusive deadline', () => {
    const card = letterDeck.cases.find(row => row.id === 'NW01.read-cache')!;
    const cache = scoped(card.initial.arp!);
    expect(inspectNeighborCache(cache, card.initial.atMs)).toEqual({ outcome: 'accepted', live: cache, expired: [] });
    expect(inspectNeighborCache(cache, lifetime)).toEqual({ outcome: 'accepted', live: [], expired: cache });
    expect(cache).toEqual(scoped(card.expected.residual.arp!));
  });

  it('traces a TTL-one packet without resolving outward and checks the separate attached return path', () => {
    const { initial } = letterDeck.cases.find(row => row.id === 'NW01.ttl-one')!;
    const current = router(initial.route!, initial.peer);
    const forward = traceNextHop(current, selected(current, outbound));
    expect(forward).toMatchObject({ outcome: 'resolved', immediate: initial.route!.nextHop });
    expect(forward).not.toHaveProperty('request');
    const reply = selected(current, { source: ingress.ip, destination: messenger.ip });
    expect(resolveAdjacency(current, reply, scoped(initial.arp!), 0, lifetime)).toMatchObject({
      outcome: 'hit', rewrite: { interface: ingress.interface, src: ingress.mac, dst: messenger.mac, nextHop: messenger.ip },
    });
  });

  it('distinguishes absent authored reply data from an explicitly silent peer', () => {
    const { initial, expected } = letterDeck.cases.find(row => row.id === 'NW01.rewrite-absent')!;
    const current = router(initial.route!, initial.peer);
    const selection = selected(current, outbound);
    expect(resolveAdjacency(current, selection, [], 0, lifetime)).toEqual({
      outcome: expected.outcome, reason: expected.reason, recoverable: true,
    });
    const silent = changeLink(current, egress.interface, { peerMac: null });
    const loss = resolveAdjacency(silent, selection, [], 0, lifetime);
    expect(loss).toMatchObject({
      outcome: 'unresolved', reason: 'no-arp-reply', request: { targetIp: initial.route!.nextHop }, cache: [],
    });
    expect(loss).not.toHaveProperty('rewrite');
  });
});

describe('Scoped bindings and malformed inputs', () => {
  const input = scenario('base');
  const choice = selected(input, letter);
  const exit = choice.entry.interface;
  const target = fixed.find(row => row.interface === exit)!;

  it('rechecks the link, VRF and IP and preserves unrelated rows on replacement', () => {
    const others = [
      { ...target, interface: 'other' }, { ...target, vrf: 'OTHER' }, { ...target, ip: '192.0.2.1' },
      { ...target, family: 'ipv6' as const, ip: 'fe80::2' },
    ];
    const miss = lookupAdjacency(input, choice, others, 0);
    expect(miss).toMatchObject({ outcome: 'miss', protocol: 'arp', reason: 'absent', cache: others });
    const old = { ...target, mac: '02:aa:bb:cc:dd:ee' };
    expect(lookupAdjacency(input, choice, [...others, old], 0)).toMatchObject({ outcome: 'miss', reason: 'peer-changed' });
    const live = { ...target, learnedMs: 127, expiresMs: 177 };
    const learned = resolveAdjacency(input, choice, [...others, old], 127, 50);
    expect(learned).toMatchObject({ outcome: 'learned', binding: live, cache: [...others, live] });
    const vrf = 'OTHER';
    const renamed = { ...input, vrf, interfaces: Object.fromEntries(
      Object.entries(input.interfaces).map(([id, row]) => [id, { ...row, vrf }])) };
    expect(lookupAdjacency(renamed, selected(renamed, letter), others, 0)).toMatchObject({
      outcome: 'hit', binding: { vrf },
    });
  });

  it('uses canonical cached octets with the live source MAC regardless of input order', () => {
    const changed = changeLink(input, exit, { mac: '02-AB-CD-EF-00-01', peerMac: '0200.0005.000A' });
    const cache = fixed.map(row => row === target ? { ...row, mac: '02-00-00-05-00-0A' } : row);
    const reverse = {
      ...changed, candidates: Object.fromEntries(Object.entries(changed.candidates).reverse()),
      interfaces: Object.fromEntries(Object.entries(changed.interfaces).reverse()), pairs: [...hall.tables.pairs].reverse(),
    };
    for (const [current, rows] of [[changed, cache], [reverse, [...cache].reverse()]] as const) {
      expect(lookupAdjacency(current, choice, rows, 0)).toMatchObject({
        outcome: 'hit', binding: target, rewrite: { src: '02:ab:cd:ef:00:01', dst: target.mac,
          headerHex: '02000005000a02abcdef00010800' },
      });
    }
  });

  it('refuses malformed, all-zero and group MACs with a cold or warm cache', () => {
    for (const value of ['01:23:45:67:89:ab', 'ff:ff:ff:ff:ff:ff', '00:00:00:00:00:00', '02:03', 1234, {}]) {
      const mac = value as string;
      for (const rows of [[], fixed]) {
        const peer = resolveAdjacency(changeLink(input, exit, { peerMac: mac }), choice, rows, 0, lifetime);
        expect(peer).toEqual({ outcome: 'authoring-error', reason: 'invalid-peer-mac', recoverable: true });
        expect(lookupAdjacency(changeLink(input, exit, { mac }), choice, rows, 0)).toMatchObject({
          outcome: 'authoring-error', reason: 'invalid-interface-mac',
        });
      }
      expect(inspectNeighborCache([{ ...target, mac }], 0)).toMatchObject({ reason: 'invalid-binding' });
    }
    expect(lookupAdjacency(changeLink(input, exit, { mac: target.mac }), choice, fixed, 0))
      .toMatchObject({ reason: 'invalid-peer-mac' });
  });

  it('refuses invalid times, duplicate keys and malformed records without creating any rewrite', () => {
    for (const row of [
      { ...target, expiresMs: 0 }, { ...target, learnedMs: 1 }, { ...target, expiresMs: NaN },
      { ...target, vrf: '' }, { ...target, interface: ' ' }, { ...target, ip: 'fe80::2' },
    ]) {
      expect(lookupAdjacency(input, choice, [row], 0))
        .toEqual({ outcome: 'authoring-error', reason: 'invalid-binding', recoverable: true });
    }
    expect(inspectNeighborCache([...fixed, target], 0)).toMatchObject({ reason: 'duplicate-binding' });
    expect(inspectNeighborCache(fixed, -1)).toMatchObject({ reason: 'invalid-clock' });
    for (const ms of [0, -1, 1.5, Number.MAX_SAFE_INTEGER]) {
      expect(resolveAdjacency(input, choice, [], 1, ms)).toMatchObject({ reason: 'invalid-lifetime' });
    }
  });

  it('keeps identical IPv6 link-local peers distinct and returns an NDP miss without an ARP exchange', () => {
    const vrf = 'ICE';
    const link = { prefix: 'fe80::/64', address: 'fe80::1', peer: 'fe80::2', vrf, link: 'up' } as const;
    const east = { ...link, mac: '02:10:00:00:00:01', peerMac: '02:10:00:00:00:02' };
    const west = { ...link, mac: '02:20:00:00:00:01', peerMac: '02:20:00:00:00:02' };
    const current: AdjacencyInput = {
      family: 'ipv6', vrf, interfaces: { east, west }, maxNextHopLookups: 1, ospfMaximumPaths: 1,
      candidates: {
        ice: { ...connected, interface: 'east', prefix: link.prefix },
        snow: { ...connected, interface: 'west', prefix: link.prefix },
        coastal: { ...connected, source: 'static', interface: 'west', nextHop: 'FE80::2', prefix: '2001:db8:7::/48' },
      },
    };
    const packet = { source: '2001:db8::1', destination: '2001:db8:7::8' };
    const choice = selected(current, packet);
    const row: NeighborBinding = {
      ...target, family: 'ipv6', vrf, ip: 'FE80:0:0:0:0:0:0:2', interface: 'east', mac: east.peerMac,
    };
    const miss = resolveAdjacency(current, choice, [row], 0, lifetime);
    expect(miss).toMatchObject({ outcome: 'miss', protocol: 'ndp', hop: { path: ['coastal', 'snow'] } });
    expect(miss).not.toHaveProperty('request');
    const other = { ...row, interface: 'west', mac: west.peerMac };
    expect(lookupAdjacency(current, choice, [row, other], 0)).toMatchObject({
      outcome: 'hit', rewrite: { interface: 'west', nextHop: link.peer, headerHex: '02200000000202200000000186dd' },
    });
    expect(inspectNeighborCache([row, { ...row, ip: link.peer }], 0)).toMatchObject({ reason: 'duplicate-binding' });
  });
});
