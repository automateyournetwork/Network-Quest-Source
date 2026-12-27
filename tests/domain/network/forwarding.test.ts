// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ethernetFcs } from '../../../src/domain/ethernet-integrity.ts';
import { buildArpFrame, composeForwardFrames, inspectNetworkFrame } from '../../../src/domain/network/frame.ts';
import { forwardPacket, originatePacket, type ForwardInput, type ForwardInterface, type ForwardRouter } from '../../../src/domain/network/forwarding.ts';
import { buildIpv4Packet, readIpv4Packet } from '../../../src/domain/network/ipv4-header.ts';
import deck from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import hall from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import citadel from '../../fixtures/spec007/T024/cases.json' with { type: 'json' };
import harbor from '../../fixtures/spec007/T025/cases.json' with { type: 'json' };
import { hallInput } from './rib-fixture.ts';

const postern = deck.profiles.postern;
const { ingress, egress, messenger, localPeer } = postern.topology;
const scope = { family: 'ipv4', vrf: postern.vrf } as const;
const context = { atMs: 0, cache: [], entryLifetimeMs: postern.resolution.entryLifetimeMs };
const controls = { ospfMaximumPaths: 1, maxNextHopLookups: 1 };
const connected = (prefix: string, name: string) =>
  ({ prefix, interface: name, source: 'connected', metric: null, unit: null, nextHop: null } as const);
const via = (prefix: string, nextHop: string) =>
  ({ prefix, source: 'static', metric: null, unit: null, nextHop } as const);
const octets = (hex: string) => Uint8Array.from(Buffer.from(hex.replaceAll(/[ :]/g, ''), 'hex'));
const capture = (key: string) => octets(deck.evidence.frames[key as keyof typeof deck.evidence.frames]);
const card = (id: string) => deck.cases.find(item => item.id === 'NW01.' + id)!;
const cards = deck.cases.filter(row => ['hand-over', 'retest', 'predict-cache', 'observe-hop', 'open-fixture'].includes(row.action.type));

function posternInput(row = card('spare')): ForwardInput {
  const { initial, action } = row;
  const { peer, route, declaredIpBytes } = initial;
  const links = postern.tables.connected.map(link => [link.interface, connected(link.prefix, link.interface)] as const);
  const router: ForwardRouter = {
    ...scope, ...controls,
    interfaces: {
      [ingress.interface]: { vrf: scope.vrf, prefix: ingress.network, address: ingress.ip, link: 'up', mac: ingress.mac,
        mtuBytes: ingress.mtuBytes, peer: messenger.ip, peerMac: messenger.mac },
      [egress.interface]: { vrf: scope.vrf, prefix: egress.network, address: egress.ip, link: 'up', mac: egress.mac,
        mtuBytes: egress.mtuBytes, peer: peer?.ip ?? route!.nextHop, ...(peer && { peerMac: peer.mac }) },
    },
    candidates: { ...Object.fromEntries(links), ...(route && { remote: via(route.prefix, route.nextHop) }) },
  };
  return {
    ...context, router, observer: postern.topology.router, ingress: ingress.interface, frame: capture(initial.frameRef!),
    atMs: initial.atMs + ('advanceMs' in action ? action.advanceMs! : 0),
    cache: initial.arp!.map(binding => ({ ...scope, ...binding })),
    ...(initial.requires && { requires: 'C12-successful-hop', declaredIpBytes: declaredIpBytes! }),
  };
}

function patchLink(input: ForwardInput, name: string, fields: Partial<ForwardInterface>): ForwardInput {
  const { interfaces } = input.router;
  return { ...input, router: { ...input.router, interfaces: { ...interfaces, [name]: { ...interfaces[name]!, ...fields } } } };
}

// Independent ingress construction so reception is checked separately from the T041 encoder.
function wrap(packet: Uint8Array, dst = ingress.mac, src = messenger.mac) {
  const bytes = new Uint8Array(Math.max(64, packet.length + 18));
  bytes.set(octets(dst + src + (packet[0]! >>> 4 === 4 ? '0800' : '86dd')));
  bytes.set(packet, 14);
  bytes.set(ethernetFcs(bytes.subarray(0, -4)), bytes.length - 4);
  return bytes;
}

function withoutRefs(event: Record<string, unknown>) {
  const { frameRef: _frame, headerRef: _header, ...observations } = event;
  return observations;
}

describe('NW01 ordered reception through rewrite', () => {
  it.each(cards)('matches every in-scope event, reason and residual for $id', row => {
    const input = posternInput(row);
    const initial = structuredClone(input);
    const result = forwardPacket(input);
    const before = structuredClone(result);
    const departure = composeForwardFrames(result);
    expect(result).toEqual(before);
    expect(composeForwardFrames(result)).toEqual(departure);
    const { expected } = row;
    expect(input).toEqual(initial);
    expect(forwardPacket(input)).toEqual(result);
    if (expected.outcome === 'authoring-error') {
      expect(result).toEqual({ outcome: expected.outcome, reason: expected.reason, recoverable: true, events: expected.events });
      expect(departure).toEqual({ ...result, frames: [] });
      return;
    }
    const start = expected.events.findIndex(event => event.type === 'physical.received');
    const end = expected.events.findIndex(event => ['ethernet.built', 'icmp.eligible'].includes(event.type));
    const observed = expected.events.slice(start, end < 0 ? undefined : end).filter(event => event.type !== 'seal.refused');
    expect(result.events).toEqual(observed.map(withoutRefs));
    if (result.outcome === 'authoring-error') throw Error(result.reason);
    expect(result.events.filter(event => event.type === 'arp.request')).toHaveLength(expected.residual.farArpRequests!);
    expect(result.cache).toEqual(expected.residual.arp!.map(binding => ({ ...scope, ...binding })));
    if (end < 0 || row.id === 'NW01.ttl-one') {
      expect(result.outcome).toBe('drop');
      expect(departure).toEqual({ ...result, frames: [] });
      expect(result).not.toHaveProperty('rewrite');
      expect(result).not.toHaveProperty('packets');
      if (row.id === 'NW01.ttl-one') {
        expect(result).toMatchObject({ reason: 'ttl-expired', expired: { header: { ttl: 0, checksum: 'ce74' } },
          icmp: { family: 'ipv4', reason: 'ttl-expired', original: input.frame.slice(14, 44), mtuBytes: null } });
      } else expect(result).toMatchObject({ icmp: null });
      return;
    }
    if (result.outcome !== 'ready') throw Error(result.reason);
    if (departure.outcome !== 'sent') throw Error(departure.reason);
    expect(departure.events).toEqual([...observed, ...expected.events.slice(end, end + 2)].map(withoutRefs));
    expect(departure.frames.map(frame => frame.bytes)).toEqual([capture('departure')]);
    for (const event of result.events) {
      if (event.type === 'arp.request' || event.type === 'arp.reply') {
        expect(buildArpFrame(event)).toMatchObject({ outcome: 'accepted',
          bytes: capture(event.type === 'arp.request' ? 'farRequest' : 'farReply') });
      }
    }
    expect(result.packets).toHaveLength(1);
    expect(result.packets[0]!.bytes).toEqual(capture('departure').slice(14, 44));
    expect(result.received!.bytes).toEqual(input.frame.slice(14, 44));
    expect(result.rewrite).toEqual({ interface: egress.interface, nextHop: row.initial.route!.nextHop, src: egress.mac,
      dst: row.initial.peer!.mac, headerHex: Buffer.from(capture('departure').subarray(0, 14)).toString('hex') });
    expect(result.hop.connected).toBe(egress.network);
    expect(result.selection.destination).not.toBe(result.rewrite.nextHop);
  });

  it.each([true, false])('originates without decrement, on-link = %s', local => {
    const peer = local ? localPeer : ingress;
    const name = messenger.interface;
    const router: ForwardRouter = { ...scope, ...controls, interfaces: {
      [name]: { vrf: scope.vrf, prefix: ingress.network, address: messenger.ip, link: 'up', mac: messenger.mac,
        mtuBytes: ingress.mtuBytes, peer: peer.ip, peerMac: peer.mac },
    }, candidates: { local: connected(ingress.network, name), ...(!local && { gateway: via('0.0.0.0/0', messenger.gateway) }) } };
    const row = card(local ? 'on-link' : 'spare');
    const packet = local ? octets(row.initial.ipHex!) : capture('arrival').slice(14, 44);
    const result = originatePacket({ ...context, router, observer: 'Messenger', packet });
    if (result.outcome !== 'ready') throw Error(result.reason);
    const departure = composeForwardFrames(result);
    if (departure.outcome !== 'sent') throw Error(departure.reason);
    expect(departure.frames.map(frame => frame.bytes)).toEqual([capture(local ? 'onLink' : 'arrival')]);
    if (local) {
      expect(departure.events).toEqual(row.expected.events.slice(0, 7).map(withoutRefs));
      for (const event of result.events) {
        if (event.type === 'arp.request' || event.type === 'arp.reply') {
          expect(buildArpFrame(event)).toMatchObject({ outcome: 'accepted',
            bytes: capture(event.type === 'arp.request' ? 'localRequest' : 'localReply') });
        }
      }
    }
    expect(result.events[0]).toEqual(row.expected.events.find(event => event.type === 'host.selected'));
    if (local) expect(result.events).toEqual(row.expected.events.slice(0, 5).map(withoutRefs));
    expect(result.packets[0]!.bytes).toEqual(packet);
    expect(result.rewrite).toMatchObject({ src: messenger.mac, dst: peer.mac, nextHop: peer.ip });
    expect(result.events.some(event => event.observer === 'Gary')).toBe(false);
  });

  it('keeps a real no-route drop distinct from the failed C12 assertion and a silent ARP peer', () => {
    const input = posternInput(card('route-absent'));
    const { requires: _requires, ...observation } = input;
    expect(forwardPacket(observation)).toMatchObject({ outcome: 'drop', reason: 'no-route',
      icmp: { reason: 'no-route', original: input.frame.subarray(14, 44) } });
    const silent = forwardPacket(patchLink(posternInput(), egress.interface, { peerMac: null }));
    expect(silent).toMatchObject({ outcome: 'drop', reason: 'no-arp-reply', cache: [], icmp: null });
    expect(silent.events.at(-1)?.type).toBe('arp.request');
    expect(composeForwardFrames(silent)).toEqual({ ...silent, frames: [] });
  });

  it('refuses a rewrite inconsistent with the last observed binding, encoded header or routed hop', () => {
    const result = forwardPacket(posternInput());
    if (result.outcome !== 'ready') throw Error(result.reason);
    const { rewrite } = result;
    const forgedHeader = localPeer.mac.replaceAll(':', '') + rewrite.headerHex.slice(12);
    for (const change of [{ interface: ingress.interface }, { nextHop: messenger.ip }, { headerHex: forgedHeader },
      { dst: localPeer.mac, headerHex: forgedHeader }]) {
      const changed = composeForwardFrames({ ...result, rewrite: { ...rewrite, ...change } });
      expect(changed).toMatchObject({ outcome: 'authoring-error', reason: 'invalid-rewrite', recoverable: true, frames: [] });
      expect(changed.events.map(event => event.type)).toEqual(['fixture.refused']);
    }
    expect(composeForwardFrames({ ...result, packets: [...result.packets, ...result.packets] }))
      .toMatchObject({ outcome: 'authoring-error', reason: 'invalid-forwarded-fragment', frames: [] });
  });

  it('honors FCS before MAC and IP for every single-octet corruption, including EtherType and IHL', () => {
    const input = posternInput();
    for (let index = 0; index < input.frame.length; index++) {
      const frame = Uint8Array.from(input.frame);
      frame[index] = frame[index]! ^ 1;
      const result = forwardPacket({ ...input, frame });
      expect(result).toMatchObject({ outcome: 'drop', reason: 'bad-fcs' });
      expect(result.events).toHaveLength(2);
      expect(forwardPacket({ ...input, frame, requires: 'C12-successful-hop' })).toMatchObject({ outcome: 'authoring-error' });
    }
    expect(forwardPacket(patchLink(input, input.ingress, { link: 'down' }))).toMatchObject({ outcome: 'drop', reason: 'link-down' });
    for (const size of [0, 13, 14, 59, 63]) {
      expect(forwardPacket({ ...input, frame: input.frame.slice(0, size) })).toMatchObject({ outcome: 'authoring-error' });
    }
  });

  it('classifies subscribed groups, broadcast and equivalent own-address spellings before a damaged IP header', () => {
    const input = posternInput(card('corrupt-header'));
    const group = '01:00:5e:01:02:03';
    for (const [mac, reason] of [[group, 'subscribed-group'], ['ff:ff:ff:ff:ff:ff', 'broadcast'], [ingress.mac, 'own-unicast']] as const) {
      const frame = wrap(input.frame.subarray(14, 44), mac);
      const result = forwardPacket(patchLink({ ...input, frame }, input.ingress, { subscribedGroups: [group], mac: '0200.0000.1001' }));
      expect(result.events[2]).toMatchObject({ type: 'ethernet.accepted', reason });
      expect(result).toMatchObject({ outcome: 'drop', reason: 'invalid-ipv4-checksum' });
      if (mac === group) expect(forwardPacket({ ...input, frame })).toMatchObject({ reason: 'destination-mismatch' });
    }
  });
});

describe('bounded router policies and later path changes', () => {
  it('routes an outside reply by the translated destination and applies inside source NAT after MTU', () => {
    const input = posternInput();
    const remote = postern.topology.farHostDistractor.ip;
    const global = '203.0.113.20';
    const reply = buildIpv4Packet({ source: remote, destination: global, identification: 2, ttl: 64,
      protocol: 17, payload: input.frame.subarray(34, 44) });
    if (reply.outcome !== 'accepted') throw Error(reply.reason);
    const frame = wrap(reply.bytes, egress.mac, card('spare').initial.peer!.mac);
    const outside = { ...input, frame, ingress: egress.interface };
    expect(forwardPacket(outside)).toMatchObject({ outcome: 'drop', reason: 'no-route' });
    const result = forwardPacket({ ...outside, policy: { destinationNat: messenger.ip } });
    if (result.outcome !== 'ready') throw Error(result.reason);
    expect(result.selection).toMatchObject({ source: remote, destination: messenger.ip, prefix: ingress.network });
    expect(result.rewrite).toMatchObject({ src: ingress.mac, dst: messenger.mac, nextHop: messenger.ip });
    expect(readIpv4Packet(result.packets[0]!.bytes)).toMatchObject({ outcome: 'accepted', verify: '0000',
      header: { source: remote, destination: messenger.ip, ttl: 63 } });
    const inside = forwardPacket({ ...input, policy: { sourceNat: global } });
    if (inside.outcome !== 'ready') throw Error(inside.reason);
    expect(inside.selection.source).toBe(messenger.ip);
    expect(readIpv4Packet(inside.packets[0]!.bytes)).toMatchObject({ outcome: 'accepted', verify: '0000',
      header: { source: global, destination: remote, ttl: 63 } });
    expect(result.events.map(e => e.type).slice(6, 13)).toEqual(['ingress.checked', 'fib.selected', 'route.resolved',
      'ttl.decremented', 'checksum.updated', 'mtu.checked', 'egress.checked']);
    const rerouted = forwardPacket({ ...input, policy: { pbrNextHop: messenger.ip } });
    expect(rerouted).toMatchObject({ outcome: 'ready', rewrite: { nextHop: messenger.ip },
      packets: [{ bytes: capture('departure').subarray(14, 44) }] });
  });

  it.each([
    [{ ingressAcl: 'deny', urpf: 'deny' }, 'ingress-acl-denied', 'fib.selected'],
    [{ urpf: 'deny', destinationNat: messenger.ip }, 'urpf-denied', 'fib.selected'],
    [{ egressAcl: 'deny' }, 'egress-acl-denied', 'arp.request'],
  ] as const)('halts at the first policy denial %o', (policy, reason, excluded) => {
    const result = forwardPacket({ ...posternInput(), policy });
    expect(result).toMatchObject({ outcome: 'drop', reason, icmp: null });
    expect(result.events.map(event => event.type)).not.toContain(excluded);
  });

  it('selects the stable W05 pair and reroutes after both longer paths are withdrawn', () => {
    const { tables, topology } = hall.profiles.hall;
    const link = topology.interfaces['Gi0/2'];
    const frame = wrap(capture('arrival').slice(14, 44), link.mac, link.peerMac);
    const route = (name: string) => {
      const current = hallInput(name);
      const router = { ...current, interfaces: current.interfaces as ForwardRouter['interfaces'], pairs: tables.pairs };
      return forwardPacket({ ...context, observer: 'R5', ingress: 'Gi0/2', frame, router });
    };
    const first = route('base');
    expect(first).toEqual(route('base'));
    expect(first).toMatchObject({ outcome: 'ready', rewrite: hall.evidence.rack.a10 });
    expect(route('wide')).toMatchObject({ outcome: 'ready', rewrite: hall.evidence.rack.a6 });
  });
});

describe('authored profile checks', () => {
  const input = posternInput();
  const claimed = { ...input, requires: 'C12-successful-hop' as const, declaredIpBytes: 30 };

  it('requires the shipped envelope even if the author changes peer data or padding with a fresh FCS', () => {
    expect(forwardPacket(claimed).outcome).toBe('ready');
    const fake = wrap(input.frame.subarray(14, 44), ingress.mac, localPeer.mac);
    for (const peerMac of [localPeer.mac, null]) {
      const patch = patchLink({ ...claimed, frame: fake }, claimed.ingress, { peerMac });
      expect(forwardPacket(patch)).toMatchObject({ outcome: 'authoring-error', reason: 'wrong-c12-frame' });
    }
    const padded = capture('arrival');
    padded[44] = 1;
    padded.set(ethernetFcs(padded.subarray(0, -4)), 60);
    expect(forwardPacket({ ...claimed, frame: padded })).toMatchObject({ outcome: 'authoring-error', reason: 'wrong-c12-frame' });
    expect(forwardPacket({ ...input, frame: fake }).outcome).toBe('ready');
  });

  it('refuses translation, PBR and a return to the sender in a claimed C12 success', () => {
    for (const policy of [{ sourceNat: egress.ip }, { destinationNat: messenger.ip }, { pbrNextHop: messenger.ip }]) {
      expect(forwardPacket({ ...claimed, policy })).toMatchObject({ outcome: 'authoring-error', reason: 'invalid-c12-policy' });
    }
    const candidates = { ...input.router.candidates, remote: via(card('spare').initial.route!.prefix, messenger.ip) };
    const router = { ...input.router, candidates };
    expect(forwardPacket({ ...claimed, router })).toMatchObject({ outcome: 'authoring-error', reason: 'no-route-for-claimed-departure' });
  });

  it('fails malformed policy declarations before they can be mistaken for disabled policy', () => {
    for (const policy of [true, [], null, { nat: 'bad' }, { pbrNextHop: null }, { sourceNat: 1 }, { urpf: 'typo' },
      { pbrNextHop: 'not an IP' }, { sourceNat: 'fe80::1' }, { destinationNat: '1.2.3' }]) {
      expect(forwardPacket({ ...input, policy } as unknown as ForwardInput)).toMatchObject({
        outcome: 'authoring-error', reason: 'invalid-policy', recoverable: true,
      });
    }
  });
});

describe('MTU, quoting and fragmentation', () => {
  const { topology, inputsHex, resultsHex, vrf, observer } = citadel.profiles.mtu;
  const { S, D, east, west } = topology.addresses;
  const mac = (key: keyof typeof topology.mac) => topology.mac[key].match(/../g)!.join(':');
  const ingress6 = '2001:db8:22:a::/64';
  const egress6 = '2001:db8:22:b::/64';
  const router: ForwardRouter = { ...controls, family: 'ipv6', vrf, interfaces: {
    west: { vrf, prefix: ingress6, address: west, mac: mac('west'), peer: S, link: 'up', mtuBytes: topology.links['S-west'] },
    east: { vrf, prefix: egress6, address: east, mac: mac('east'), peer: D, link: 'up', mtuBytes: topology.links['east-D'] },
  }, candidates: { a: connected(ingress6, 'west'), b: connected(egress6, 'east') } };
  const input6 = {
    ...context, observer, router, ingress: topology.ingress,
    cache: [{ family: router.family, vrf, interface: 'east', ip: D, mac: mac('D'), learnedMs: 0, expiresMs: null }],
  };

  it.each(Object.entries(inputsHex))('applies the NW22 hop and MTU checks to %s', (key, hex) => {
    const packet = octets(hex);
    const frame = wrap(packet, mac('west'), mac('S'));
    const result = forwardPacket({ ...input6, frame });
    if (key === 'expired' || key === 'large') {
      const reason = key === 'large' ? 'packet-too-big' : 'hop-limit-exceeded';
      expect(result).toMatchObject({ outcome: 'drop', reason,
        icmp: { family: 'ipv6', reason, original: packet, mtuBytes: key === 'large' ? 1280 : null } });
      expect(result.events.some(event => event.type === 'mtu.checked')).toBe(key === 'large');
      expect(result.events.some(event => event.type.startsWith('ndp.'))).toBe(false);
      expect(result).not.toHaveProperty('packets');
      return;
    }
    if (result.outcome !== 'ready') throw Error(result.reason);
    expect(result.packets).toHaveLength(1);
    expect(result.packets[0]!.bytes).toEqual(octets(resultsHex[(key + 'Out') as keyof typeof resultsHex]));
    expect(result.rewrite).toMatchObject({ nextHop: D, src: mac('east'), dst: mac('D') });
    expect(result.events.at(-1)?.type).toBe('ndp.hit');
    const outgoing = composeForwardFrames(result);
    if (outgoing.outcome !== 'sent') throw Error(outgoing.reason);
    expect(outgoing.frames[0]).toMatchObject({ protocol: 'ipv6', payload: result.packets[0]!.bytes,
      src: mac('east'), dst: mac('D'), etherType: '86dd' });
    expect(inspectNetworkFrame(outgoing.frames[0]!.bytes, { mac: mac('D') })).toEqual(outgoing.frames[0]);
  });

  it('leaves an IPv6 miss pending and refuses an invalid link MTU without ARP', () => {
    const input = { ...input6, cache: [], frame: wrap(octets(inputsHex.fit), mac('west'), mac('S')) };
    const result = forwardPacket(input);
    expect(result).toMatchObject({ outcome: 'pending', reason: 'ndp-required' });
    expect(result.events.at(-1)?.type).toBe('ndp.miss');
    expect(result).not.toHaveProperty('rewrite');
    expect(composeForwardFrames(result)).toEqual({ ...result, frames: [] });
    expect(forwardPacket(patchLink(input, 'east', { mtuBytes: 1279 }))).toMatchObject({ outcome: 'authoring-error' });
  });

  it.each(['oversize', 'fits', 'one-over', 'no-route'] as const)('matches the NW24 DF boundary %s before ARP', key => {
    const { packets } = harbor.evidence;
    const packet = octets(packets[('v4.' + key) as keyof typeof packets]);
    const row = harbor.cases.find(entry => entry.id === 'NW24.v4.' + key)!;
    const { requires: _requires, declaredIpBytes: _unused, ...base } = posternInput(card(key === 'no-route' ? 'route-absent' : 'spare'));
    const input = patchLink({ ...base, frame: wrap(packet) }, egress.interface, { mtuBytes: 1476 });
    const result = forwardPacket(input);
    if (result.outcome === 'authoring-error') throw Error(result.reason);
    if (key !== 'no-route') expect(result.decremented?.bytes).toEqual(octets(packets[('v4.' + key + '.G') as keyof typeof packets]));
    if (key === 'fits') {
      expect(result).toMatchObject({ outcome: 'ready' });
      return;
    }
    const discard = row.expected.events.find(e => e.type === 'packet.discarded')!;
    if (!('reason' in discard)) throw Error(row.id);
    expect(result).toMatchObject({ outcome: 'drop', reason: discard.reason, icmp: { reason: discard.reason, original: packet } });
    expect(result.events.some(event => event.type.startsWith('arp.'))).toBe(false);
    if (key !== 'no-route') {
      const expired = buildIpv4Packet({ ...readV4(packet).header, ttl: 1, payload: packet.slice(20) });
      if (expired.outcome !== 'accepted') throw Error(expired.reason);
      const ttl = forwardPacket({ ...input, frame: wrap(expired.bytes) });
      expect(ttl).toMatchObject({ outcome: 'drop', reason: 'ttl-expired', icmp: { original: expired.bytes } });
      expect(ttl.events.some(event => event.type === 'mtu.checked')).toBe(false);
    }
  });

  function readV4(packet: Uint8Array) {
    const read = readIpv4Packet(packet);
    if (read.outcome !== 'accepted') throw Error(read.reason);
    return read;
  }

  it.each([68, 71, 1279, 1280, 1499])('preserves every payload byte and validates each fragment checksum at MTU %i', mtuBytes => {
    const prior = readV4(octets(harbor.evidence.packets['v4.oversize']));
    const whole = buildIpv4Packet({ ...prior.header, flags: 0, identification: 23, payload: prior.payload });
    if (whole.outcome !== 'accepted') throw Error(whole.reason);
    const input = patchLink({ ...posternInput(), frame: wrap(whole.bytes) }, egress.interface, { mtuBytes });
    const result = forwardPacket(input);
    if (result.outcome !== 'ready') throw Error(result.reason);
    const joined = new Uint8Array(prior.payload.length);
    const pieces = result.packets.map(({ header, bytes, payload }, i) => {
      if (!('ttl' in header)) throw Error('Unexpected IPv6 fragmentation');
      expect(header).toMatchObject({ ttl: 63, identification: 23, totalLength: bytes.length });
      expect(bytes.length).toBeLessThanOrEqual(mtuBytes);
      expect(header.flags).toBe(i + 1 < result.packets.length ? 1 : 0);
      if (header.flags) expect(payload.length % 8).toBe(0);
      const view = new DataView(bytes.buffer, bytes.byteOffset, 20);
      let sum = 0;
      for (let offset = 0; offset < 20; offset += 2) sum += view.getUint16(offset);
      expect(sum % 65535).toBe(0);
      expect(readIpv4Packet(bytes)).toMatchObject({ outcome: 'authoring-error', reason: 'unsupported-ipv4-flags-or-fragment' });
      joined.set(payload, header.fragmentOffset * 8);
      return { total: header.totalLength, offset8: header.fragmentOffset, mf: !!header.flags };
    });
    expect(joined).toEqual(prior.payload);
    const outgoing = composeForwardFrames(result);
    if (outgoing.outcome !== 'sent') throw Error(outgoing.reason);
    expect(outgoing.frames.map(frame => frame.payload)).toEqual(result.packets.map(packet => packet.bytes));
    for (const frame of outgoing.frames) expect(inspectNetworkFrame(frame.bytes)).toEqual(frame);
    if (mtuBytes === 1280) {
      const row = citadel.cases.find(entry => entry.id === 'NW23.gallery.fragment')!;
      expect(row.expected.events[0]).toEqual({ type: 'ipv4.router.fragments', id: 23, fragments: pieces });
    }
    expect(result.events.filter(event => event.type === 'arp.request')).toHaveLength(1);
  });
});
