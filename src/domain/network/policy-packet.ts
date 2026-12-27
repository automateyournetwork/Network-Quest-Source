// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { lookupFib } from './fib.ts';
import { buildNetworkFrame, inspectNetworkFrame, type NetworkFrame } from './frame.ts';
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';
import { buildIpv4Packet, decrementIpv4Ttl, readIpv4Packet } from './ipv4-header.ts';
import { check, same, type Fields, type PolicyTrace } from './policy-trial.ts';

export type Endpoint = readonly [ip: string, port: number];
export type Village = 'RED' | 'BLUE';
export type PolicyRoute = { prefix: string; link: string; source: string; via: string | null };
export type PolicyLink = { vrf: string; prefix: string; mac: string; cache: Record<string, string>; mtuBytes: number };
export type PolicyPacket = {
  src: Endpoint; dst: Endpoint; protocol: 'udp'; id: number; payloadHex: string; ttl: number;
};
export type Translation = {
  vrf: Village; protocol: 'udp'; insideLocal: Endpoint; insideGlobal: Endpoint;
  outsideLocal: Endpoint; outsideGlobal: Endpoint;
};

export function prefix(text: unknown) {
  const block = parseIpv4Prefix(text, 'network', 'author');
  check(block.outcome === 'accepted' && block.network === text, 'prefix', 'invalid-prefix');
  return block;
}
export function contains(network: string, host: string) {
  const address = parseIpv4Address(host, 'author');
  check(address.outcome === 'accepted' && address.address === host, 'address', 'invalid-address');
  return ipv4Contains(prefix(network), address.value);
}

/** NW15 supplies already installed rows and one best path. Reuse the NW05 lookup for both directions. */
export function bestRoute(vrf: string, table: readonly PolicyRoute[], destination: string) {
  check(vrf && table, 'lookup', 'missing-vrf');
  const result = lookupFib({ vrf, family: 'ipv4', entries: table.map(({ link, prefix, via }, index) => ({
    route: String(index), prefix, interface: link, nextHop: via, immediate: via, resolution: [],
    mode: via === null ? 'attached' : 'forward',
  })) }, destination);
  if (result.outcome === 'no-match') return null;
  check(result.outcome === 'matched' && result.members.length === 1, 'lookup', 'invalid-single-path');
  return table[Number(result.members[0]!.route)]!;
}

/** NW15 excludes the default route in both modes, including on the ingress link. */
export function sourceRefusal(best: PolicyRoute | null, ingress: string, mode: 'strict' | 'loose') {
  if (!best) return 'no-reverse-route';
  if (best.prefix === '0.0.0.0/0') return 'default-excluded';
  return mode === 'strict' && best.link !== ingress ? 'best-exits-' + best.link : null;
}

export type PolicyEntry = { seq: number; verdict: 'permit' | 'deny'; match: {
  src?: string; dst?: string; protocol?: string; sport?: number; dport?: number;
} };
type Flow = { src: Endpoint; dst: Endpoint; protocol: string };

function matches(rule: PolicyEntry['match'], { src, dst, protocol }: Flow) {
  const test = (pattern: string | undefined, host: string) =>
    pattern === undefined || (pattern.includes('/') ? contains(pattern, host) : pattern === host);
  return test(rule.src, src[0]) && test(rule.dst, dst[0]) &&
    (rule.protocol === undefined || rule.protocol === protocol) &&
    (rule.sport === undefined || rule.sport === src[1]) && (rule.dport === undefined || rule.dport === dst[1]);
}

/** Each interface has its own list counters, including when the rules are identical. */
export class PolicyFilter {
  readonly name: string | number;
  readonly entries: PolicyEntry[];
  readonly hits: number[];
  misses = 0;
  constructor(name: string | number, entries: readonly PolicyEntry[]) {
    check(entries.length && new Set(entries.map(row => row.seq)).size === entries.length,
      'entries', 'duplicate-sequence-number');
    this.name = name;
    this.entries = [...entries].sort((a, b) => a.seq - b.seq);
    this.hits = entries.map(() => 0);
  }

  apply(packet: Flow) {
    const i = this.entries.findIndex(row => matches(row.match, packet));
    const row = this.entries[i];
    if (row) this.hits[i] = this.hits[i]! + 1;
    else this.misses++;
    return { list: this.name, seq: row?.seq ?? null, verdict: row?.verdict ?? 'deny' };
  }

  rows() {
    return this.entries.map((entry, i) => ({ ...entry, list: this.name, hits: this.hits[i]! }));
  }
}

export function reverseKeyMatches(row: Translation, protocol: string, global: Endpoint, outside: Endpoint) {
  return row.protocol === protocol && same(row.insideGlobal, global) && same(row.outsideGlobal, outside);
}

export interface PolicyDesk {
  links: Record<string, PolicyLink>;
  fib: Record<string, PolicyRoute[]>;
  pbr?: { vrf: string; link: string; src: string; nextHop: string };
  ministry?: {
    live: Translation[]; pools: Record<Village, Endpoint>; outside: string;
    input: Record<string, PolicyFilter>; output: Record<string, PolicyFilter>;
  };
}

function datagram(packet: PolicyPacket) {
  const payload = new Uint8Array(10);
  const udp = new DataView(payload.buffer);
  udp.setUint16(0, packet.src[1]);
  udp.setUint16(2, packet.dst[1]);
  udp.setUint16(4, payload.length);
  // T019 uses two payload bytes and the disabled IPv4 UDP checksum.
  udp.setUint16(8, Number.parseInt(packet.payloadHex, 16));
  const ip = buildIpv4Packet({ source: packet.src[0], destination: packet.dst[0],
    ttl: packet.ttl, identification: packet.id, protocol: 17, flags: 2, payload });
  check(ip.outcome === 'accepted', 'packet');
  return ip;
}
function frame(src: string, dst: string, payload: Uint8Array) {
  const wire = buildNetworkFrame({ src, dst, payload, protocol: 'ipv4' });
  check(wire.outcome === 'accepted', 'frame');
  return wire;
}
function capture({ src, dst, bytes }: NetworkFrame) {
  return { srcMac: src, dstMac: dst, bytesHex: Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('') };
}

/** One untagged warm-cache hop. A null return records a stop at the actual failing step. */
export function packetLeg(trace: PolicyTrace, desk: PolicyDesk, leg: string, ingress: string, arriving: PolicyPacket) {
  const step = (step: number, type: string, fields: Fields) => trace.add(type, { leg, step, ...fields });
  const port = desk.links[ingress]!;
  const wire = frame(port.cache[arriving.src[0]]!, port.mac, datagram(arriving).bytes);
  const received = inspectNetworkFrame(wire.bytes, { mac: port.mac });
  check(received.outcome === 'accepted' && received.dst === port.mac, 'frame');
  step(1, 'link.validated', { ingress, carrier: true, fcsValid: true, frame: capture(received) });
  step(2, 'frame.accepted', { match: 'interface-unicast', destination: received.dst });
  step(3, 'frame.stripped', { etherType: received.etherType, padBytes: received.paddingBytes });
  let ip = readIpv4Packet(received.payload);
  check(ip.outcome === 'accepted', 'packet');
  let packet = arriving;
  step(4, 'ipv4.validated', { packet, headerHex: ip.headerHex.replaceAll(' ', '') });
  let vrf = port.vrf;
  step(5, 'vrf.selected', { vrf });

  const policy = desk.ministry;
  const acl = policy ? policy.input[ingress]!.apply(packet) : null;
  let reverse = null, destinationTranslation = null;
  if (policy) {
    if (acl?.verdict === 'deny') {
      step(6, 'ingress.drop', { acl, reverse, reason: acl.seq === null ? 'implicit-deny' : 'explicit-deny' });
      return null;
    }
    const back = bestRoute(vrf, desk.fib[vrf]!, packet.src[0]);
    const passed = sourceRefusal(back, ingress, 'strict') === null;
    reverse = { mode: 'strict', best: back?.prefix ?? null, link: back?.link ?? null, passed };
    if (!passed) {
      step(6, 'ingress.drop', { acl, reverse, reason: 'strict-urpf' });
      return null;
    }
    if (ingress === policy.outside) {
      const matches = policy.live.filter(row => reverseKeyMatches(row, packet.protocol, packet.dst, packet.src));
      check(matches.length <= 1, 'live', 'ambiguous-return-key');
      if (!matches.length) {
        step(6, 'ingress.drop', { acl, reverse, reason: 'no-return-binding' });
        return null;
      }
      destinationTranslation = matches[0]!;
      vrf = destinationTranslation.vrf;
      packet = { ...packet, dst: destinationTranslation.insideLocal };
      ip = datagram(packet);
    }
  }
  step(6, 'ingress.passed', { acl, reverse, destinationTranslation, lookupVrf: vrf,
    packet, headerHex: ip.headerHex.replaceAll(' ', '') });

  const destination = packet.dst[0];
  const table = desk.fib[vrf]!;
  const rule = desk.pbr;
  const applies = rule && rule.vrf === vrf && rule.link === ingress;
  const setNextHop = applies && rule.src === packet.src[0] ? rule.nextHop : null;
  const pbr = applies ? { matched: setNextHop !== null, setNextHop } : null;
  const fib = setNextHop ? null : bestRoute(vrf, table, destination);
  if (!fib && !setNextHop) {
    step(7, 'route.drop', { vrf, destination, reason: 'missing-library-route' });
    return null;
  }
  step(7, 'route.selected', { vrf, destination, pbr, fib });
  // On a policy hit resolve only the assigned peer. Polly requires a directly attached path.
  const route = setNextHop ? bestRoute(vrf, table, setNextHop) : fib;
  check(route && (!setNextHop || route.source === 'connected'), 'pbr', 'not-directly-connected');
  const nextHop = setNextHop ?? route.via ?? destination;
  const link = route.link;
  const out = desk.links[link]!;
  if (route.source === 'leak-from-SHARED') vrf = 'SHARED';
  check(out.vrf === vrf && contains(out.prefix, nextHop), 'nextHop', 'not-directly-connected');
  step(8, 'next-hop.resolved', { vrf, link, connected: out.prefix, nextHop });
  const transit = decrementIpv4Ttl(ip.bytes);
  check(transit.outcome === 'accepted', 'ttl');
  packet = { ...packet, ttl: transit.header.ttl };
  step(9, 'ttl.decremented', { ttl: packet.ttl, headerHex: transit.headerHex.replaceAll(' ', '') });
  check(transit.bytes.length <= out.mtuBytes, 'mtu');
  step(10, 'mtu.passed', { lengthBytes: transit.bytes.length, df: !!(transit.header.flags & 2), mtuBytes: out.mtuBytes });

  ip = transit;
  let sourceTranslation: Translation | null = null;
  if (policy && link === policy.outside) {
    const inside = port.vrf;
    check(inside === 'RED' || inside === 'BLUE', 'vrf');
    const global = policy.pools[inside];
    check(!policy.live.some(row => reverseKeyMatches(row, packet.protocol, global, packet.dst)),
      'live', 'ambiguous-return-key');
    sourceTranslation = { vrf: inside, protocol: packet.protocol, insideLocal: packet.src,
      insideGlobal: global, outsideLocal: packet.dst, outsideGlobal: packet.dst };
    policy.live.push(sourceTranslation);
    packet = { ...packet, src: global };
    ip = datagram(packet);
  }
  const output = policy ? policy.output[link]!.apply(packet) : null;
  const deny = output?.verdict === 'deny';
  step(11, deny ? 'egress.drop' : 'egress.passed', { sourceTranslation, packet,
    headerHex: ip.headerHex.replaceAll(' ', ''), acl: output, reason: deny ? 'implicit-output-deny' : null });
  if (deny) return null;
  const sent = frame(out.mac, out.cache[nextHop]!, ip.bytes);
  step(12, 'frame.sent', { link, adjacency: 'cached', nextHop, frame: capture(sent) });
  return { vrf, link, nextHop, packet };
}
