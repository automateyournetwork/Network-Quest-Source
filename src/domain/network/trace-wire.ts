// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { originatePacket, type ForwardContext, type ForwardInterface } from './forwarding.ts';
import { composeForwardFrames, inspectNetworkFrame, type NetworkFrame } from './frame.ts';
import { buildEchoRequest } from './icmp.ts';
import { buildIpv4Packet, posternCapture, readIpv4Packet, readPosternLetter } from './ipv4-header.ts';
import { readIpv6Packet } from './ipv6-header.ts';
import { datagram } from './nat64-packet.ts';
import type { RibCandidate, RibFamily } from './rib.ts';
import { endpoint, type TraceStyle, type WireSample, type WireStart } from './trace-model.ts';

// Atlas. Ordered endpoint pairs identify the two ends of each link.
// Intermediate MACs are local stand-ins. MG and LH use the issued pairs.
const links = {
  ipv4: [
    ['MG','192.0.2.0/24','192.0.2.31','192.0.2.1'],
    ['GL','203.0.113.0/30','203.0.113.1','203.0.113.2'],
    ['LH','198.51.100.0/24','198.51.100.1','198.51.100.7'],
    ['LR','203.0.113.4/30','203.0.113.5','203.0.113.6'],
    ['RG','203.0.113.8/30','203.0.113.9','203.0.113.10'],
  ],
  ipv6: [
    ['MG','2001:db8:1::/64','2001:db8:1::31','2001:db8:1::1'],
    ['GL','2001:db8:2::/64','2001:db8:2::1','2001:db8:2::2'],
    ['LH','2001:db8:24::/64','2001:db8:24::1','2001:db8:24::7'],
    ['LR','2001:db8:3::/64','2001:db8:3::1','2001:db8:3::2'],
    ['RG','2001:db8:4::/64','2001:db8:4::1','2001:db8:4::2'],
  ],
} as const;

const mac = (port: string) => '02:00:00:00:' + ({
  MG: '10:31', GM: '10:01', GL: '20:01', LG: '20:02', LH: '24:01', HL: '24:07',
  LR: '30:01', RL: '30:02', RG: '40:01', GR: '40:02',
} as Record<string,string>)[port];

export type Station = 'M' | 'G' | 'L' | 'H' | 'R';
export const home = Object.freeze({ H: 'L', L: 'R', R: 'G', G: 'M' } as const);
export const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2,'0')).join('');

// A settled single-next-hop projection. T143 selects G's actual route before
// opening the capture. Withdrawing the summary removes only L's path to M.
export function station(family: RibFamily, observer: Station, atMs: number, missing: boolean, wire?: WireStart): ForwardContext {
  const interfaces: Record<string,ForwardInterface> = {};
  const candidates: Record<string,RibCandidate> = {};
  const vrf = 'Atlas';
  for (const [ends,prefix,a,b] of links[family]) {
    if (!ends.includes(observer)) continue;
    const first = ends[0] === observer;
    const opposite = ends[1]! + ends[0]!;
    const name = first ? ends : opposite;
    interfaces[name] = {
      vrf, prefix, address: first ? a : b, peer: first ? b : a, link: 'up',
      mtuBytes: name === 'GL' && wire ? wire.linkMtuBytes : 1500, mac: mac(name), peerMac: mac(first ? opposite : ends),
    };
    candidates[name] = { source: 'connected', prefix, interface: name, nextHop: null, metric: null, unit: null };
  }
  function via(prefix: string, next: Station) {
    candidates[prefix] = { source: 'static', prefix, nextHop: interfaces[observer + next]!.peer, metric: null, unit: null };
  }
  const table = links[family];
  if (observer === 'M') via(table[2][1], 'G');
  if (observer === 'G' && wire?.routePresent !== false) via(table[2][1], 'L');
  if (observer === 'H' || observer === 'R' || observer === 'L' && !missing) via(table[0][1], home[observer]);
  return { observer, atMs, entryLifetimeMs: 60_000,
    cache: Object.entries(interfaces).map(([name, link]) => ({ family, vrf, interface: name,
      ip: link.peer, mac: link.peerMac!, learnedMs: 0, expiresMs: null })),
    router: { family, vrf, interfaces, candidates, ospfMaximumPaths: 1, maxNextHopLookups: 1 } };
}

// Reuse the NW23 UDP encoder including the pseudo-header and odd-byte sum.
// The distinct IPv4 identification and DF fields do not enter that sum.
function udp(family: RibFamily, limit: number, sourcePort: number, port: number, data: string,
  identification: number, reverse = false, df = false) {
  const { source, destination } = endpoint(family);
  const src = reverse ? destination : source, dst = reverse ? source : destination;
  const image = datagram(family, [src, sourcePort], [dst, port], data, limit);
  if (family === 'ipv6') return image.bytes;
  const packet = buildIpv4Packet({ source: src, destination: dst, identification, ttl: limit,
    flags: df ? 2 : 0, protocol: 17, payload: image.bytes.subarray(20) });
  if (packet.outcome !== 'accepted') throw Error(packet.reason);
  return packet.bytes;
}

export function probePacket(family: RibFamily, style: TraceStyle, limit: number) {
  const { source, destination } = endpoint(family);
  const identification = 400 + limit;
  if (style === 'udp') return udp(family, limit, 41000 + limit, 33433 + limit, '4e51', identification);
  const packet = buildEchoRequest({ family, source, destination, identifier: 0x2400, sequence: limit,
    data: Uint8Array.of(78,81), limit, ...family === 'ipv4' && { identification } });
  if (packet.outcome !== 'accepted') throw Error(packet.reason);
  return packet.bytes;
}

export function wirePacket(family: RibFamily, sample: WireSample, mtu: number) {
  const bytes = sample === 'oversize' ? 1500 : sample === 'no-route' ? 53 : mtu + Number(sample === 'one-over');
  const body = Uint8Array.from({ length: bytes - (family === 'ipv4' ? 28 : 48) }, (_,i) => i % 251);
  return udp(family, 64, 40002, 40001, hex(body), 501, false, true);
}

export function letterPacket(family: RibFamily, reverse: boolean) {
  // These are two independent supplied UDP observations, no transport
  // state machine. Preserve the Postern's original zero-checksum image.
  if (reverse) return udp(family, 64, 40001, 40000, '4f4b', 2, true);
  if (family === 'ipv6') return udp(family, 64, 40000, 40001, '4e51', 1);
  const packet = readPosternLetter(posternCapture().slice(14,44), 30);
  if (packet.outcome !== 'accepted') throw Error(packet.reason);
  return packet.bytes;
}

export function originate(family: RibFamily, sender: 'M' | 'H', ms: number, packet: Uint8Array) {
  const result = composeForwardFrames(originatePacket({ ...station(family, sender, ms, false), packet }));
  if (result.outcome !== 'sent') throw Error(result.reason);
  return result.frames[0]!;
}

export function receive(context: ForwardContext, ingress: 'MG' | 'HL', frame: NetworkFrame) {
  const arrived = inspectNetworkFrame(frame.bytes, context.router.interfaces[ingress]);
  const { family } = context.router;
  if (arrived.outcome !== 'accepted' || arrived.protocol !== family) throw Error('invalid-local-frame');
  const packet = family === 'ipv4' ? readIpv4Packet(arrived.payload) : readIpv6Packet(arrived.payload);
  if (packet.outcome !== 'accepted' || packet.header.destination !== context.router.interfaces[ingress]!.address) {
    throw Error('invalid-local-delivery');
  }
  return packet;
}
