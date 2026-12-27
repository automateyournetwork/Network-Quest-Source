// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { traceNextHop, type NeighborBinding } from '../../../src/domain/network/adjacency.ts';
import { deriveFib, selectFib } from '../../../src/domain/network/fib.ts';
import { forwardPacket, originatePacket, type ForwardInterface, type ForwardResult,
  type ForwardRouter } from '../../../src/domain/network/forwarding.ts';
import { composeForwardFrames } from '../../../src/domain/network/frame.ts';
import { runScopeTrial } from '../../../src/domain/network/ipv6-scope.ts';
import { solicitedNode } from '../../../src/domain/network/ndp.ts';
import { runOspfSpf } from '../../../src/domain/network/ospf.ts';
import { settleRib, type RibCandidate, type RibFamily } from '../../../src/domain/network/rib.ts';

// EW-T219. Separate from the locked lesson decks. Calculation and scope in docs/evidence/spec007/T219.
// A — H — K — Z, with a second exit H — R. Each direction is a separate UDP datagram.
// These are fixed wire images including the FCS, computed outside the game.
const wire = {
  ipv4: {
    ah: '02b73918010202b7391801010800450000210b5940000311ad0aac1cd68dcb0071be9efdb933000d0a974f4c49564500000000000000000000000000f6969bad',
    hk: '02b73918020202b7391802010800450000210b5940000211ae0aac1cd68dcb0071be9efdb933000d0a974f4c49564500000000000000000000000000c1086e35',
    kz: '02b73918030202b7391803010800450000210b5940000111af0aac1cd68dcb0071be9efdb933000d0a974f4c4956450000000000000000000000000015d65274',
    hr: '02b73918040202b7391804010800450000210b5940000211ae0aac1cd68dcb0071be9efdb933000d0a974f4c49564500000000000000000000000000973854d6',
    expired: '02b73918010202b7391801010800450000210b5940000111af0aac1cd68dcb0071be9efdb933000d0a974f4c4956450000000000000000000000000018c46b9c',
    zk: '02b73918030102b7391803020800450000210b5940000311ad0acb0071beac1cd68db9339efd000deca75245504c590000000000000000000000000050532c0a',
    kh: '02b73918020102b7391802020800450000210b5940000211ae0acb0071beac1cd68db9339efd000deca75245504c59000000000000000000000000006adfe07a',
    ha: '02b73918010102b7391801020800450000210b5940000111af0acb0071beac1cd68db9339efd000deca75245504c5900000000000000000000000000b313e5d3',
  },
  ipv6: {
    ah: '02b73918010202b73918010186dd6000a719000d110320010db86e31000a000000000000008b20010db86e31bda700000000001c5ee19efdb933000d74f14f4c495645f6810124',
    hk: '02b73918020202b73918020186dd6000a719000d110220010db86e31000a000000000000008b20010db86e31bda700000000001c5ee19efdb933000d74f14f4c495645add3e283',
    kz: '02b73918030202b73918030186dd6000a719000d110120010db86e31000a000000000000008b20010db86e31bda700000000001c5ee19efdb933000d74f14f4c495645a0c7a14b',
    hr: '02b73918040202b73918040186dd6000a719000d110220010db86e31000a000000000000008b20010db86e31bda700000000001c5ee19efdb933000d74f14f4c4956457c46c6e8',
    expired: '02b73918010202b73918010186dd6000a719000d110120010db86e31000a000000000000008b20010db86e31bda700000000001c5ee19efdb933000d74f14f4c495645d0b692db',
    zk: '02b73918030102b73918030286dd6000a719000d110320010db86e31bda700000000001c5ee120010db86e31000a000000000000008bb9339efd000d57025245504c596562b496',
    kh: '02b73918020102b73918020286dd6000a719000d110220010db86e31bda700000000001c5ee120010db86e31000a000000000000008bb9339efd000d57025245504c594e4164a1',
    ha: '02b73918010102b73918010286dd6000a719000d110120010db86e31bda700000000001c5ee120010db86e31000a000000000000008bb9339efd000d57025245504c59332414f9',
  },
};

const vrf = 'orchard';
const octets = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));
const mac = (link: number, side: number) => '02:b7:39:18:0' + link + ':0' + side;
function link(id: number, prefix: string, address: string, peer: string) {
  return { vrf, prefix, address, peer, link: 'up', mac: mac(id, 1), peerMac: mac(id, 2), mtuBytes: 1500 } as const;
}
function opposite(port: ReturnType<typeof link>) {
  return { ...port, address: port.peer, peer: port.address, mac: port.peerMac, peerMac: port.mac };
}

const sites = {
  ipv4: {
    lan: link(1, '172.28.214.128/28', '172.28.214.141', '172.28.214.129'),
    kiln: link(2, '10.247.61.200/31', '10.247.61.200', '10.247.61.201'),
    orchard: link(3, '203.0.113.184/29', '203.0.113.185', '203.0.113.190'),
    reed: link(4, '10.247.61.202/31', '10.247.61.202', '10.247.61.203'),
    specific: '203.0.113.184/29', aggregate: '203.0.113.128/25', fallback: '0.0.0.0/0',
    exception: '203.0.113.188/32', other: '172.28.214.135',
    probes: [
      ['203.0.113.127', 'fallback'], ['203.0.113.128', 'aggregate'], ['203.0.113.183', 'aggregate'],
      ['203.0.113.184', 'primary'], ['203.0.113.188', 'exception'], ['203.0.113.191', 'primary'],
      ['203.0.113.192', 'aggregate'], ['203.0.113.255', 'aggregate'],
    ],
  },
  ipv6: {
    lan: link(1, '2001:db8:6e31:a::/64', '2001:db8:6e31:a::8b', '2001:db8:6e31:a::1'),
    // Same peer bits on two separate links. Only an interface-qualified next hop is unambiguous.
    kiln: link(2, 'fe80::/64', 'fe80::854', 'fe80::a:5678'),
    orchard: link(3, '2001:db8:6e31:bda7::/64', '2001:db8:6e31:bda7::1', '2001:db8:6e31:bda7::1c:5ee1'),
    reed: link(4, 'fe80::/64', 'fe80::687', 'fe80::a:5678'),
    specific: '2001:db8:6e31:bc00::/55', aggregate: '2001:db8:6e31:b000::/52', fallback: '::/0',
    exception: '2001:db8:6e31:bda7::1c:5ee7/128', other: '2001:db8:6e31:a::9b',
    probes: [
      ['2001:db8:6e31:afff:ffff:ffff:ffff:ffff', 'fallback'], ['2001:db8:6e31:b000::', 'aggregate'],
      ['2001:db8:6e31:bbff:ffff:ffff:ffff:ffff', 'aggregate'], ['2001:db8:6e31:bc00::', 'primary'],
      ['2001:db8:6e31:bda7::1c:5ee7', 'exception'], ['2001:db8:6e31:bdff:ffff:ffff:ffff:ffff', 'primary'],
      ['2001:db8:6e31:be00::', 'aggregate'], ['2001:db8:6e31:c000::', 'fallback'],
    ],
  },
} as const;

function router(family: RibFamily, interfaces: Record<string, ForwardInterface>,
  offers: Record<string, RibCandidate> = {}): ForwardRouter {
  const candidates: Record<string, RibCandidate> = {};
  for (const [name, port] of Object.entries(interfaces)) {
    candidates[name] = { source: 'connected', interface: name, prefix: port.prefix, nextHop: null, metric: null, unit: null };
  }
  return { family, vrf, interfaces, candidates: { ...candidates, ...offers }, ospfMaximumPaths: 2, maxNextHopLookups: 3 };
}

function via(prefix: string, exit: string, nextHop: string): RibCandidate {
  return { prefix, source: 'static', interface: exit, nextHop, metric: null, unit: null };
}
function table(input: ForwardRouter) {
  const rib = settleRib(input);
  if (rib.outcome !== 'accepted') throw new Error(JSON.stringify(rib));
  return deriveFib(rib);
}
function binding(family: RibFamily, exit: string, port: ReturnType<typeof link>): NeighborBinding {
  return { family, vrf, interface: exit, ip: port.peer, mac: port.peerMac, learnedMs: 0, expiresMs: null };
}
function context(observer: string, router: ForwardRouter, cache: readonly NeighborBinding[] = []) {
  return { observer, router, cache, atMs: 250, entryLifetimeMs: 45000 };
}
function sent(result: ForwardResult, expected: string, nextHop: string, source: string, destination: string) {
  expect(result).toMatchObject({ outcome: 'ready', rewrite: { nextHop }, packets: [{ header: { source, destination } }] });
  const output = composeForwardFrames(result);
  expect(output.outcome).toBe('sent');
  expect(output.frames).toHaveLength(1);
  const image = output.frames[0]!.bytes;
  expect(Buffer.from(image).toString('hex')).toBe(expected);
  return image;
}

for (const family of ['ipv4', 'ipv6'] as const) describe('EW-A12 transfer · ' + family, () => {
  const { lan, kiln, reed, orchard, specific, aggregate, fallback, exception, other, probes } = sites[family];
  const source = lan.address, destination = orchard.peer;
  const packet = { source, destination };
  const frames = wire[family];
  const limit = family === 'ipv4' ? 'ttl.decremented' : 'hop.decremented';
  const ports = { lan: opposite(lan), kiln, reed };
  const primary: RibCandidate = { source: 'ospf', prefix: specific, interface: 'kiln', nextHop: kiln.peer,
    metric: 7, unit: 'cost' };
  const offers = { primary, reserve: { ...via(specific, 'reed', reed.peer), distanceOverride: 233 },
    fallback: via(fallback, 'reed', reed.peer), aggregate: via(aggregate, 'reed', reed.peer),
    exception: via(exception, 'reed', reed.peer) };
  const hub = router(family, ports, offers);
  const down = router(family, { ...ports, kiln: { ...kiln, link: 'down' } }, offers);
  const kPorts = { hub: opposite(kiln), orchard };
  const k = router(family, kPorts, { back: via(lan.prefix, 'hub', kiln.address) });
  const warm = (exit: string, port: ReturnType<typeof link>) => [binding(family, exit, port)];
  const neighbors = [...warm('reed', reed), ...warm('kiln', kiln)];
  const transit = (router = hub, cache: readonly NeighborBinding[] = neighbors) =>
    ({ ...context('H', router, cache), ingress: 'lan', frame: octets(frames.ah) });
  const datagram = (image: string) => octets(image).slice(14, 14 + (family === 'ipv4' ? 33 : 53));

  it('predicts the exit at both edges of a non-octet prefix and preserves the host exception', () => {
    // Pure lookup probes. Network and broadcast endpoints do not imply unicast delivery.
    const fib = table(hub);
    for (const [destination, route] of probes) {
      expect(selectFib(fib, { source, destination }), destination).toMatchObject({ outcome: 'selected',
        entry: { route, interface: route === 'primary' ? 'kiln' : 'reed' } });
    }
    expect(settleRib(hub)).toMatchObject({ excluded: [{ route: 'reserve', reason: 'higher-ad', path: ['primary'] }] });
    expect(selectFib(fib, packet)).toMatchObject({ matches: ['primary', 'aggregate', 'fallback'], prefix: specific,
      immediate: kiln.peer, entry: { resolution: ['primary', 'kiln'] } });
  });

  it('keeps the end addresses while each link addresses its own peer and only routers spend a hop', () => {
    const a = router(family, { lan }, { gateway: via(fallback, 'lan', lan.peer) });
    const start = originatePacket({ ...context('A', a, warm('lan', lan)), packet: datagram(frames.ah) });
    expect(start.events).toContainEqual(expect.objectContaining({ type: 'host.selected', onLink: false, nextHop: lan.peer }));
    const ah = sent(start, frames.ah, lan.peer, source, destination);
    const first = forwardPacket({ ...transit(), frame: ah });
    expect(first.events).toContainEqual(expect.objectContaining({ type: limit, before: 3, after: 2 }));
    const hk = sent(first, frames.hk, kiln.peer, source, destination);
    const last = forwardPacket({ ...context('K', k, warm('orchard', orchard)), ingress: 'hub', frame: hk });
    expect(last.events).toContainEqual(expect.objectContaining({ type: limit, before: 2, after: 1 }));
    expect(last).toMatchObject({ selection: { entry: { mode: 'attached', interface: 'orchard' } } });
    sent(last, frames.kz, destination, source, destination);
  });

  it('requires a separately routed reply even after a successful outward path', () => {
    const z = router(family, { z: opposite(orchard) }, { gateway: via(fallback, 'z', orchard.address) });
    const reply = originatePacket({ ...context('Z', z, warm('z', opposite(orchard))), packet: datagram(frames.zk) });
    const zk = sent(reply, frames.zk, orchard.address, destination, source);
    const reverse = { ...context('K', k, warm('hub', kPorts.hub)), ingress: 'orchard', frame: zk };
    const absent = forwardPacket({ ...reverse, router: router(family, kPorts) });
    expect(composeForwardFrames(absent)).toMatchObject({ outcome: 'drop', reason: 'no-route', frames: [] });
    const kh = sent(forwardPacket(reverse), frames.kh, kiln.address, destination, source);
    const back = forwardPacket({ ...context('H', hub, warm('lan', ports.lan)), ingress: 'kiln', frame: kh });
    sent(back, frames.ha, source, destination, source);
  });

  it('refuses a stale path, uses the floating route over a broader static, then returns to K', () => {
    const before = selectFib(table(hub), packet);
    if (before.outcome !== 'selected') throw new Error(JSON.stringify(before));
    expect(traceNextHop(down, before)).toMatchObject({ outcome: 'unresolved', reason: 'stale-selection',
      exclusion: { route: 'primary', reason: 'interface-down' } });
    const changed = forwardPacket(transit(down));
    expect(changed).toMatchObject({ selection: { prefix: specific, entry: { route: 'reserve', interface: 'reed' } } });
    sent(changed, frames.hr, reed.peer, source, destination);
    sent(forwardPacket(transit()), frames.hk, kiln.peer, source, destination);
  });

  it('drops a valid one-hop probe before neighbor discovery and quotes the original for ICMP eligibility', () => {
    const result = forwardPacket({ ...transit(hub, []), frame: octets(frames.expired) });
    const reason = family === 'ipv4' ? 'ttl-expired' : 'hop-limit-exceeded';
    expect(composeForwardFrames(result)).toMatchObject({ outcome: 'drop', reason, frames: [],
      icmp: { reason, original: datagram(frames.expired) } });
    expect(result.events.some(event => /^(arp|ndp)\./.test(event.type))).toBe(false);
  });

  it('discards a changed destination byte at Ethernet before trusting the prefix', () => {
    const input = transit();
    const index = family === 'ipv4' ? 33 : 53;
    input.frame[index] = input.frame[index]! ^ 1;
    const result = composeForwardFrames(forwardPacket(input));
    expect(result).toMatchObject({ outcome: 'drop', reason: 'bad-fcs', icmp: null, frames: [] });
    expect(result.events.map(event => event.type)).toEqual(['physical.received', 'ethernet.discarded']);
  });

  it('keeps illustrative equal-cost assignments stable by address pair and exit, independent of order', () => {
    const equal = { ...primary, interface: 'reed', nextHop: reed.peer };
    const fib = table(router(family, ports, { equal, ...offers }));
    const pairs = [{ ...packet, nextHop: kiln.peer, interface: 'kiln' },
      { source: other, destination, nextHop: reed.peer, interface: 'reed' }];
    for (const order of [pairs, [...pairs].reverse()]) {
      for (const pair of pairs) {
        expect(selectFib(fib, pair, order)).toMatchObject({ outcome: 'selected', memberKey: [pair.source, destination],
          immediate: pair.nextHop, entry: { interface: pair.interface } });
      }
    }
    expect(selectFib(fib, packet)).toMatchObject({ outcome: 'authoring-error', reason: 'unmapped-pair' });
    expect(selectFib(fib, packet, [{ ...packet, nextHop: kiln.peer, interface: 'lan' }]))
      .toMatchObject({ outcome: 'authoring-error', reason: 'invalid-pair-member' });
    if (family === 'ipv6') expect(selectFib(fib, packet, [{ ...packet, nextHop: kiln.peer }]))
      .toMatchObject({ outcome: 'authoring-error', reason: 'invalid-pair-member' });
  });

  it('requires the correct interface, VRF and unexpired neighbor before sending', () => {
    const valid = binding(family, 'kiln', kiln);
    const cache = [{ ...valid, vrf: 'quarry' }, { ...valid, interface: 'reed' }, { ...valid, expiresMs: 250 }];
    const cold = forwardPacket(transit(hub, cache));
    if (family === 'ipv6') {
      expect(composeForwardFrames(cold)).toMatchObject({ outcome: 'pending', reason: 'ndp-required', frames: [] });
      expect(cold.events.at(-1)).toMatchObject({ type: 'ndp.miss', interface: 'kiln', ip: kiln.peer });
      return;
    }
    expect(cold.events).toContainEqual(expect.objectContaining({ type: 'arp.request', interface: 'kiln',
      senderIp: kiln.address, targetIp: kiln.peer }));
    sent(cold, frames.hk, kiln.peer, source, destination);
    if (cold.outcome !== 'ready') throw new Error(cold.reason);
    const hit = forwardPacket({ ...transit(hub, cold.cache), atMs: 45249 });
    expect(hit.events.at(-1)).toMatchObject({ type: 'arp.hit', ip: kiln.peer, expiresMs: 45250 });
    const expired = forwardPacket({ ...transit(hub, cold.cache), atMs: 45250 });
    expect(expired.events.at(-1)).toMatchObject({ type: 'arp.learned', ip: kiln.peer, learnedMs: 45250 });
  });
});

describe('EW-A12 transfer · alternate topology', () => {
  // NW09's synchronized graph, a separate topology from the packet traces.
  const graph = { root: 'H', routers: ['T', 'R', 'P', 'K', 'S', 'H'] };
  const core = { HK: 3, HR: 4, KR: 10, PS: 11, RS: 1 };
  const links = { ...core, KP: 2, PT: 2, ST: 2 };
  it('finds both seven-cost paths without preferring the first input or the cheapest first link', () => {
    const result = runOspfSpf({ ...graph, links });
    expect(result).toMatchObject({ outcome: 'observed', costs: { H: 0, K: 3, R: 4, P: 5, S: 5, T: 7 },
      paths: { T: ['HKPT', 'HRST'] }, firstHops: { T: ['K', 'R'] }, unreachable: [] });
    expect(runOspfSpf({ ...graph, routers: [...graph.routers].reverse(),
      links: Object.fromEntries(Object.entries(links).reverse()) })).toEqual(result);
  });

  it('recomputes the remaining path, separates isolation from zero cost and rejects an invalid metric', () => {
    expect(runOspfSpf({ ...graph, links: { ...core, PT: 2, ST: 2 } })).toMatchObject({ outcome: 'observed',
      costs: { T: 7, P: 9 }, paths: { T: ['HRST'], P: ['HRSTP'] }, firstHops: { T: ['R'] }, unreachable: [] });
    const isolated = runOspfSpf({ ...graph, links: { ...core, KP: 2 } });
    expect(isolated).toMatchObject({ outcome: 'observed', unreachable: ['T'] });
    expect(isolated).not.toHaveProperty('costs.T');
    expect(isolated).not.toHaveProperty('firstHops.T');
    expect(runOspfSpf({ ...graph, links: { ...links, ST: 0 } })).toMatchObject({
      outcome: 'authoring-error', reason: 'nonpositive-cost' });
  });
});

describe('EW-A12 transfer · IPv6 scope', () => {
  it('distinguishes an off-link source candidate from the link-local next hop and public reachability', () => {
    const identify = (address: string, facts: object) => runScopeTrial({ prompt: 'identify-role-and-limits',
      address, exhibit: 'address-roles', fields: Object.keys(facts) }, { type: 'identify', facts });
    const source = sites.ipv6.lan.address, peer = sites.ipv6.kiln.peer;
    const example = { kind: 'documentation-gua-example', block: '2000::/3', reservation: '2001:db8::/32',
      publicReachabilityProved: false };
    const local = { kind: 'link-local', block: 'fe80::/10', assignedFormat: 'fe80::/64', forwardBeyondLink: false };
    expect(identify(source, example)).toMatchObject({ outcome: 'accepted', residual: { proof: 'role' } });
    expect(identify(peer, local)).toMatchObject({ outcome: 'accepted', residual: { proof: 'role' } });
    expect(identify(source, { ...example, publicReachabilityProved: true }).outcome).toBe('rejected');
    expect(identify(peer, { ...local, forwardBeyondLink: true }).outcome).toBe('rejected');
  });

  it('requires a link for a link-local gateway and keeps same-group targets distinct', () => {
    const { kiln, reed, specific } = sites.ipv6;
    const incomplete: RibCandidate = { source: 'static', prefix: specific, nextHop: kiln.peer, metric: null, unit: null };
    expect(settleRib(router('ipv6', { kiln, reed }, { incomplete }))).toMatchObject({
      outcome: 'authoring-error', reason: 'missing-exit-interface', id: 'incomplete' });
    for (const target of [kiln.peer, 'fe80::3a0a:5678']) {
      expect(solicitedNode(target)).toMatchObject({ target, low24Hex: '0a5678',
        group: 'ff02::1:ff0a:5678', mac: '33:33:ff:0a:56:78' });
    }
  });

  // NW20's chooser is deliberately limited to its assigned island. Exercise that boundary separately.
  it('separates a scoped drop, missing return and unassigned source from a successful round trip', () => {
    const choose = (source: string) => runScopeTrial({ prompt: 'choose-and-test', trip: 'routed',
      sitePolicy: 'tables.sitePolicy', probeCount: 0 }, { type: 'choose', interface: 'eth0', source });
    const ok = choose('2001:0DB8:0020:0001:0000:0000:0000:00E2');
    expect(ok).toEqual(choose('2001:db8:20:1::e2'));
    expect(ok).toMatchObject({ outcome: 'accepted', residual: { echoReply: true, keptLinkLocal: 'fe80::e1',
      forwardedRequest: true, proof: 'routed', interfaceAddressesChanged: false, saveWrites: 0 } });
    const blocked = choose('fe80::e1');
    expect(blocked).toMatchObject({ outcome: 'rejected', residual: { scopeError: true, forwardedRequest: false,
      echoReply: false, probeCount: 1, proof: null } });
    expect(blocked.events).toContainEqual(expect.objectContaining({ type: 'error.received', icmpType: 1, code: 2 }));
    const missing = choose('2001:db8:20:3::e1');
    expect(missing).toMatchObject({ outcome: 'rejected', residual: { scopeError: false, forwardedRequest: true,
      arrived: true, echoReply: false, proof: null } });
    expect(missing.events.at(-1)).toMatchObject({ reason: 'no-return-route' });
    const outside = choose(sites.ipv6.lan.address);
    expect(outside).toMatchObject({ outcome: 'rejected', residual: { probeCount: 0, proof: null, saveWrites: 0 } });
    expect(outside.events.at(-1)).toMatchObject({ reason: 'unassigned-on-interface' });
  });
});
