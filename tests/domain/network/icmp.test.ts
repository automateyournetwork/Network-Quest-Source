// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { forwardPacket, type ForwardInput } from '../../../src/domain/network/forwarding.ts';
import { buildNetworkFrame } from '../../../src/domain/network/frame.ts';
import { inspectIcmpReply, respondIcmp } from '../../../src/domain/network/icmp.ts';
import { buildIpv4Packet, readIpv4Packet } from '../../../src/domain/network/ipv4-header.ts';
import { buildIpv6Packet } from '../../../src/domain/network/ipv6-header.ts';
import postern from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import citadel from '../../fixtures/spec007/T024/cases.json' with { type: 'json' };

const bytes = (text: string) => Uint8Array.from(Buffer.from(text.replaceAll(' ', ''), 'hex'));
const controls = { ospfMaximumPaths: 1, maxNextHopLookups: 1 };
const connected = (name: string, prefix: string) =>
  ({ source: 'connected', interface: name, prefix, nextHop: null, metric: null, unit: null } as const);
const ttl = postern.cases.find(row => row.id === 'NW01.ttl-one')!;
const { topology, vrf, resolution, icmp } = postern.profiles.postern;
const { ingress, egress, messenger } = topology;
const policy = { source: ingress.ip, limit: icmp.ttl, identification: icmp.identification, enabled: icmp.enabled };

function gary(): ForwardInput {
  const { initial } = ttl;
  const scope = { family: 'ipv4', vrf } as const;
  return {
    router: { ...scope, ...controls, interfaces: {
      [ingress.interface]: { address: ingress.ip, prefix: ingress.network, mac: ingress.mac, mtuBytes: ingress.mtuBytes,
        link: 'up', vrf, peer: messenger.ip, peerMac: messenger.mac },
      [egress.interface]: { address: egress.ip, prefix: egress.network, mac: egress.mac, mtuBytes: egress.mtuBytes,
        link: 'up', vrf, peer: initial.peer!.ip, peerMac: initial.peer!.mac },
    }, candidates: { west: connected(ingress.interface, ingress.network), east: connected(egress.interface, egress.network),
      onward: { ...initial.route!, source: 'static', metric: null, unit: null } } },
    observer: topology.router, ingress: ingress.interface, frame: bytes(postern.evidence.frames.ttl1),
    atMs: initial.atMs, entryLifetimeMs: resolution.entryLifetimeMs,
    cache: initial.arp!.map(row => ({ ...scope, ...row })),
  };
}

function candidate(input: ForwardInput) {
  const result = forwardPacket(input);
  if (result.outcome !== 'drop' || !result.icmp) throw Error(result.outcome);
  expect(result.events.some(event => /^(arp|ndp)\./.test(event.type))).toBe(false);
  return result.icmp;
}

describe('NW01 TTL 1', () => {
  it('returns a separate unmodified quote, exact departure and ordered events without assuming receipt', () => {
    const input = gary();
    const cause = candidate(input);
    const before = structuredClone({ input, cause });
    const answer = respondIcmp(input, cause, policy);
    if (answer.outcome !== 'sent') throw Error(answer.reason);
    const observed = ttl.expected.events.slice(ttl.expected.events.findIndex(event => event.type === 'icmp.eligible'));
    expect(answer.events).toEqual(observed.map(event => {
      const { frameRef: _frame, quoteFrame: _quote, ...values } = event as Record<string, unknown>;
      return values;
    }));
    expect(answer.frame.bytes).toEqual(bytes(postern.evidence.frames.timeExceeded));
    expect(answer.packet.payload.slice(8)).toEqual(input.frame.slice(14, 44));
    expect(inspectIcmpReply(cause.original, answer.packet.bytes)).toEqual({ outcome: 'accepted', message: answer.message, mtu: null });
    expect(answer.cache).toEqual(input.cache);
    expect(respondIcmp(input, cause, policy)).toEqual(answer);
    answer.packet.bytes.fill(0);
    answer.frame.bytes.fill(0);
    expect({ input, cause }).toEqual(before);
    expect(answer.origin.packets[0]!.bytes).toEqual(bytes(postern.evidence.frames.timeExceeded).slice(14, -4));
    expect(respondIcmp(input, cause, { ...policy, source: egress.ip })).toMatchObject({
      outcome: 'authoring-error', reason: 'invalid-origin-source', recoverable: true,
    });
  });

  it('uses only the return peer when its cached entry expires and handles ARP silence', () => {
    const context = gary();
    const cause = candidate(context);
    const atMs = resolution.entryLifetimeMs;
    const input = { ...context, atMs };
    const answer = respondIcmp(input, cause, policy);
    if (answer.outcome !== 'sent') throw Error(answer.reason);
    expect(answer.frame.bytes).toEqual(bytes(postern.evidence.frames.timeExceeded));
    expect(answer.events.filter(event => event.type === 'arp.request')).toMatchObject([
      { interface: ingress.interface, targetIp: messenger.ip },
    ]);
    expect(answer.cache).toMatchObject([{ learnedMs: atMs, expiresMs: 2 * atMs }]);
    const { router } = input;
    const interfaces = { ...router.interfaces, [ingress.interface]: { ...router.interfaces[ingress.interface]!, peerMac: null } };
    const silent = respondIcmp({ ...input, router: { ...router, interfaces } }, cause, policy);
    expect(silent).toMatchObject({ outcome: 'drop', reason: 'no-arp-reply', message: answer.message });
    expect(silent).not.toHaveProperty('frame');
    expect(silent.events.at(-1)).toMatchObject({ type: 'reply.discarded' });
  });

  it('does not issue an error for the error when the new packet lacks a return route', () => {
    const input = gary();
    const { router } = input;
    const cause = candidate(input);
    const missing = respondIcmp({ ...input, router: { ...router, candidates: {} } }, cause, policy);
    expect(missing).toMatchObject({ outcome: 'drop', reason: 'no-route', message: { typeCode: [11, 0] } });
    expect(missing).not.toHaveProperty('icmp');
    expect(missing).not.toHaveProperty('frame');
    expect(missing.events.map(event => event.type)).toEqual(['icmp.eligible', 'icmp.generated', 'reply.discarded']);
  });
});

const { topology: crystal, tables, inputsHex, resultsHex, observer, vrf: zone } = citadel.profiles.mtu;
const { S, west, D, east } = crystal.addresses;
const ipv6Policy = { source: west, limit: 64, enabled: tables.icmpAllowed };
const mac = (key: keyof typeof crystal.mac) => crystal.mac[key].match(/../g)!.join(':');
function crystalRouter(key: 'large' | 'expired'): ForwardInput {
  const zoneScope = { family: 'ipv6', vrf: zone } as const;
  const [a, b] = Object.keys(tables.connected) as [string, string];
  const packet = buildNetworkFrame({ protocol: 'ipv6', src: mac('S'), dst: mac('west'), payload: bytes(inputsHex[key]) });
  if (packet.outcome !== 'accepted') throw Error(packet.reason);
  return {
    observer, ingress: crystal.ingress, frame: packet.bytes, atMs: 0, entryLifetimeMs: 60000,
    router: { ...zoneScope, ...controls, interfaces: {
      west: { vrf: zone, prefix: a, address: west, mac: mac('west'), peer: S, link: 'up', mtuBytes: crystal.links['S-west'] },
      east: { vrf: zone, prefix: b, address: east, mac: mac('east'), peer: D, link: 'up', mtuBytes: crystal.links['east-D'] },
    }, candidates: { west: connected('west', a), east: connected('east', b) } },
    cache: [{ ...zoneScope, interface: 'west', ip: S, mac: mac('S'), learnedMs: 0, expiresMs: null }],
  };
}

describe('NW22 one byte over the IPv6 minimum', () => {
  it('ignores low feedback only after checking the pseudo-header checksum and quoted packet', () => {
    const original = bytes(inputsHex.large);
    const feedback = bytes(resultsHex.low);
    expect(inspectIcmpReply(original, feedback)).toMatchObject({
      outcome: 'ignored', reason: 'below-minimum', message: { checksum: 'ff81', quotedBytes: 1232 }, mtu: 1279,
    });
    expect(inspectIcmpReply(bytes(inputsHex.expired), feedback)).toEqual({ outcome: 'ignored', reason: 'quote-mismatch' });
    for (const i of [23, 42, 47, 1279]) {
      const damaged = feedback.slice();
      damaged[i] = damaged[i]! ^ 1;
      expect(inspectIcmpReply(original, damaged)).toEqual({ outcome: 'ignored', reason: 'invalid-icmp-checksum' });
    }
    const input = crystalRouter('large');
    expect(respondIcmp(input, { ...candidate(input), mtuBytes: 1279 }, ipv6Policy)).toMatchObject({
      outcome: 'authoring-error', reason: 'inconsistent-icmp-cause', recoverable: true,
    });
  });
  it.each([['large', 'ptb', 'resize'], ['expired', 'timeup', 'expired']] as const)(
    'quotes the original Hop Limit from %s and verifies the whole %s reply and return FCS', (key, expected, id) => {
      const input = crystalRouter(key);
      const cause = candidate(input);
      const response = respondIcmp(input, cause, { ...ipv6Policy, source: '2001:0DB8:22:A:0:0:0:00FE' });
      if (response.outcome !== 'sent') throw Error(response.reason);
      expect(response.packet.bytes).toEqual(bytes(resultsHex[expected]));
      expect(inspectIcmpReply(cause.original, response.packet.bytes)).toEqual({
        outcome: 'accepted', message: response.message, mtu: cause.mtuBytes,
      });
      expect(response.packet.payload.slice(8)).toEqual(input.frame.slice(14, 14 + 1232));
      const returned = citadel.cases.find(row => row.id === 'NW22.mtu.' + id)!.expected.events.find(event => event.type === 'return.sent')!;
      if (!('frame' in returned) || !returned.frame) throw Error('Missing return frame');
      expect(response.frame).toMatchObject({ src: mac('west'), dst: mac('S'), payload: response.packet.bytes,
        fcs: returned.frame.fcsLE.match(/../g)!.join(' ') });
      expect(response.origin.hop).toMatchObject({ interface: 'west', immediate: S, vrf: zone });
      const miss = respondIcmp({ ...input, cache: [] }, cause, ipv6Policy);
      expect(miss).toMatchObject({ outcome: 'pending', reason: 'ndp-required', message: response.message });
      expect(miss).not.toHaveProperty('frame');
    });
});

describe('eligibility and model errors', () => {
  const input4 = gary();
  const input6 = crystalRouter('large');
  const cause4 = candidate(input4);
  const cause6 = candidate(input6);

  it.each(['broadcast', 'subscribed-group'] as const)('allows only PTB on a %s frame', admission => {
    const expired = candidate(crystalRouter('expired'));
    expect(respondIcmp(input4, { ...cause4, admission }, policy)).toMatchObject({ outcome: 'suppressed', reason: 'non-unicast-link' });
    expect(respondIcmp(input6, { ...expired, admission }, ipv6Policy)).toMatchObject({ outcome: 'suppressed', reason: 'non-unicast-link' });
    const allowed = respondIcmp(input6, { ...cause6, admission }, ipv6Policy);
    if (allowed.outcome !== 'sent') throw Error(allowed.reason);
    expect(allowed.packet.bytes).toEqual(bytes(resultsHex.ptb));
  });

  it('allows IPv6 multicast PTB but never replies to an error, Redirect, multicast, unspecified or known anycast sender', () => {
    function image(nextHeader: number, source: string, type = 0, hopLimit = 2) {
      const payload = new Uint8Array(1241);
      payload[0] = type;
      const packet = buildIpv6Packet({ nextHeader, hopLimit, source, destination: 'ff05::22', payload });
      if (packet.outcome !== 'accepted') throw Error(packet.reason);
      return packet.bytes;
    }
    const group = { ...cause6, admission: 'subscribed-group', original: image(17, S) } as const;
    expect(respondIcmp(input6, group, ipv6Policy)).toMatchObject({ outcome: 'sent', message: { destination: S, typeCode: [2, 0] } });
    expect(respondIcmp(input6, { ...group, original: image(17, S, 0, 1), reason: 'hop-limit-exceeded', mtuBytes: null }, ipv6Policy))
      .toMatchObject({ outcome: 'suppressed', reason: 'non-unicast-destination' });
    for (const source of ['::', '::1', 'ff02::1']) {
      expect(respondIcmp(input6, { ...group, original: image(17, source) }, ipv6Policy))
        .toMatchObject({ outcome: 'suppressed', reason: 'invalid-source', errorBudget: 1 });
    }
    expect(respondIcmp(input6, group, { ...ipv6Policy, knownAnycastSource: true })).toMatchObject({
      outcome: 'suppressed', reason: 'invalid-source',
    });
    for (const type of [1, 2, 3, 4, 127, 137]) {
      const suppressed = respondIcmp(input6, { ...group, original: image(58, S, type) }, ipv6Policy);
      expect(suppressed).toMatchObject({ outcome: 'suppressed', reason: type === 137 ? 'icmpv6-redirect' : 'icmp-error' });
      expect(suppressed).not.toHaveProperty('packet');
    }
    const option = image(0, S, 58);
    option[48] = 137;
    expect(respondIcmp(input6, { ...group, original: option }, ipv6Policy)).toMatchObject({
      outcome: 'suppressed', reason: 'icmpv6-redirect',
    });
  });

  it('suppresses unsuitable IPv4 endpoints and recursive errors before neighbor lookup', () => {
    const read = readIpv4Packet(cause4.original);
    if (read.outcome !== 'accepted') throw Error(read.reason);
    const { header, payload } = read;
    function check(change: { source?: string; destination?: string; protocol?: number; payload?: Uint8Array }, reason: string) {
      const packet = buildIpv4Packet({ ...header, payload, ...change });
      if (packet.outcome !== 'accepted') throw Error(packet.reason);
      const answer = respondIcmp(input4, { ...cause4, original: packet.bytes }, policy);
      expect(answer).toMatchObject({ outcome: 'suppressed', reason });
      expect(answer.events).toHaveLength(1);
      expect(answer).not.toHaveProperty('packet');
    }
    for (const ip of ['0.0.0.0', '0.1.2.3', '127.0.0.1', '224.0.0.1', '255.255.255.255', '192.0.2.255', '198.51.100.255']) {
      check({ source: ip }, 'invalid-source');
      check({ destination: ip }, 'non-unicast-destination');
    }
    for (const type of [3, 4, 5, 11, 12]) {
      const payload = read.payload.slice();
      payload[0] = type;
      check({ protocol: 1, payload }, 'icmp-error');
    }
    const packet = buildIpv4Packet({ ...header, payload, destination: '198.51.100.255' });
    if (packet.outcome !== 'accepted') throw Error(packet.reason);
    const router = input4.router;
    const candidates = { ...router.candidates, point: {
      ...router.candidates['onward']!, prefix: '198.51.100.254/31',
    } };
    const point = respondIcmp({ ...input4, router: { ...router, candidates } }, { ...cause4, original: packet.bytes }, policy);
    expect(point).toMatchObject({ outcome: 'sent', message: { typeCode: [11, 0] } });
  });

  it('checks policy and invoking packet declarations separately from enabled and spent controls', () => {
    for (const change of [{ enabled: 0 }, { enabled: null }, { limit: 0 }, { limit: 256 }, { identification: 65536 },
      { errorBudget: -1 }, { errorBudget: 0.5 }, { tos: 256 }, { enable: false }, { knownAnycastSource: true }]) {
      const invalid = respondIcmp(input4, cause4, { ...policy, ...change } as typeof policy);
      expect(invalid).toMatchObject({ outcome: 'authoring-error', recoverable: true });
      expect(invalid.events[0]?.type).toBe('fixture.refused');
    }
    for (const change of [{ family: 'ipv6' }, { reason: 'packet-too-big', mtuBytes: 1 }, { admission: 'miss' },
      { original: cause4.original.slice(1) }, { original: bytes(postern.evidence.frames.arrival).slice(14, 44) }]) {
      expect(respondIcmp(input4, { ...cause4, ...change } as typeof cause4, policy)).toMatchObject({
        outcome: 'authoring-error', recoverable: true,
      });
    }
    expect(respondIcmp(input6, cause6, { ...ipv6Policy, identification: 0 })).toMatchObject({ outcome: 'authoring-error' });
    expect(respondIcmp(input6, cause6, { ...ipv6Policy, source: 'ff02::1' })).toMatchObject({ reason: 'invalid-icmp-source' });
    expect(respondIcmp(input4, cause4, { ...policy, source: '192.0.2.255' })).toMatchObject({ reason: 'invalid-icmp-source' });
    expect(respondIcmp(input6, cause6, { ...ipv6Policy, enabled: false })).toMatchObject({
      outcome: 'suppressed', reason: 'disabled', errorBudget: 1,
    });
    const answer = respondIcmp(input6, cause6, { ...ipv6Policy, errorBudget: 2 });
    expect(answer).toMatchObject({ outcome: 'sent', errorBudget: 1 });
  });
});
