// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { forwardPacket, type ForwardContext } from './forwarding.ts';
import { buildNetworkFrame, composeForwardFrames, inspectNetworkFrame, type NetworkFrame } from './frame.ts';
import { inspectIcmpReply, respondIcmp } from './icmp.ts';
import { buildIpv6Packet, readIpv6Packet, type Ipv6Packet } from './ipv6-header.ts';

// NW22 v1. One router with two connected networks and warm neighbor caches.
// Only S originates application data. R forwards or returns an eligible error.
const source = '2001:db8:22:a::1', destination = '2001:db8:22:b::2';
const west = '2001:db8:22:a::fe', east = '2001:db8:22:b::fe';
const mac = { S: '02:00:00:00:22:01', west: '02:00:00:00:22:02', east: '02:00:00:00:22:03', D: '02:00:00:00:22:04' };
const scope = { family: 'ipv6', vrf: 'crystal' } as const;
const attached = (port: string, prefix: string) =>
  ({ source: 'connected', interface: port, prefix, nextHop: null, metric: null, unit: null } as const);
const candidates = { west: attached('west', '2001:db8:22:a::/64'), east: attached('east', '2001:db8:22:b::/64') };
const initialPMTU = 1500;
export const eastMtu = 1280;
export const fragmentID = 0x22c1aade;
const router: ForwardContext = {
  observer: 'R', atMs: 0, entryLifetimeMs: 60000,
  router: { ...scope, ospfMaximumPaths: 1, maxNextHopLookups: 1, candidates, interfaces: {
    west: { vrf: scope.vrf, prefix: candidates.west.prefix, address: west, link: 'up', mac: mac.west, peer: source, mtuBytes: initialPMTU },
    east: { vrf: scope.vrf, prefix: candidates.east.prefix, address: east, link: 'up', mac: mac.east, peer: destination, mtuBytes: eastMtu },
  } },
  cache: [
    { ...scope, interface: 'west', ip: source, mac: mac.S, learnedMs: 0, expiresMs: null },
    { ...scope, interface: 'east', ip: destination, mac: mac.D, learnedMs: 0, expiresMs: null },
  ],
};

export type Datagram = 'fit' | 'tail' | 'half1' | 'half2';
type Request = Datagram | 'large' | 'expired' | 'chain' | 'first' | 'last';
type Reply = 'ptb' | 'timeup';
type Frame = Readonly<{ src: string; dst: string; etherType: string; fcsLE: string }>;
type Piece = Readonly<{ packet: 'first' | 'last'; totalBytes: number; offset8: number; more: boolean; fragmentableBytes: number }>;
export type Mtu6Event = Readonly<
  | { type: 'link.received'; interface: 'west'; packet: Request; frame: Frame }
  | { type: 'link.accepted'; physical: true; fcs: true; destination: true }
  | { type: 'link.stripped' }
  | ({ type: 'ipv6.checked' } & Ipv6Packet['header'])
  | { type: 'vrf.classified'; vrf: string }
  | { type: 'ingress.permitted'; acl: null; urpf: null; dnat: null }
  | { type: 'fib.match'; prefix: string }
  | { type: 'route.resolved'; interface: string; direct: string }
  | { type: 'hop.decrement'; before: number; after: number }
  | { type: 'mtu.checked'; size: number; limit: number }
  | { type: 'packet.dropped'; reason: 'packet-too-big' | 'hop-limit-exceeded' }
  | { type: 'icmpv6.generated'; packet: Reply; messageType: number; code: number; checksum: string; mtu: number | null;
      source: string; destination: string; quotedPacket: Request; quotedBytes: number; totalBytes: number }
  | { type: 'return.route'; vrf: string; prefix: string; interface: string; neighbor: string; ndp: 'cached' }
  | { type: 'return.sent'; packet: Reply; frame: Frame }
  | { type: 'source.validated'; packet: Reply | 'low'; pseudoChecksum: true; quotedFlow: true }
  | { type: 'source.pmtu'; destination: string; before: number; after: number }
  | { type: 'feedback.ignored'; reason: 'below-minimum'; mtu: number }
  | { type: 'egress.permitted'; snat: null; acl: null }
  | { type: 'neighbor.cached'; interface: string; neighbor: string }
  | { type: 'link.sent'; packet: string; frame: Frame }
  | { type: 'destination.received'; host: 'D'; packet: string }
  | { type: 'application.joined'; host: 'D'; payloadBytes: number }
  | { type: 'chain.decoded'; headers: Ipv6Packet['chain'] }
  | { type: 'source.fragmented'; by: 'S'; identification: number; fragmentNextHeader: number; pieces: readonly Piece[] }
  | { type: 'reassembled'; by: 'D'; udpBytes: number; payloadBytes: number; checksum: true }
  | { type: 'prediction.rejected'; reason: string }
>;

export class InvalidTrial extends Error {
  readonly field: string;
  constructor(field: string, reason: string) { super(reason); this.field = field; }
}
export function check(valid: unknown, field: string, reason = 'outside-crystal-profile'): asserts valid {
  if (!valid) throw new InvalidTrial(field, reason);
}
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const data = Uint8Array.from({ length: 1233 }, (_, i) => i % 251);
const base = { source, destination, trafficClass: 42, flowLabel: 0x12345, hopLimit: 2 };
const capacity = eastMtu - 40 - 8;
const half = Math.floor(data.length / 2);

// RFC 8200 §8.1. Exclude all extension headers. An odd final octet is
// high-order in the last word. A computed UDP zero is transmitted as 0xffff.
function checksum(packet: Ipv6Packet, body: Uint8Array, protocol: 17 | 58) {
  let sum = body.length + protocol;
  const ip = view(packet.bytes);
  for (let i = 8; i < 40; i += 2) sum += ip.getUint16(i);
  for (let i = 0; i < body.length; i += 2) sum += (body[i]! << 8) + (body[i + 1] ?? 0);
  while (sum > 65535) sum = (sum & 65535) + (sum >>> 16);
  return sum ^ 65535;
}

function datagram(key: Exclude<Request, 'first' | 'last'>) {
  const chain = key === 'chain';
  const payload = {
    large: data, expired: data, fit: data.subarray(0, capacity), tail: data.subarray(capacity),
    half1: data.subarray(0, half), half2: data.subarray(half), chain: new TextEncoder().encode('Citadel!'),
  }[key];
  const options = chain ? [60, 0, 1, 4, 0, 0, 0, 0, 17, 0, 1, 4, 0, 0, 0, 0] : [];
  const body = new Uint8Array(options.length + 8 + payload.length);
  body.set(options);
  const udp = view(body.subarray(options.length));
  udp.setUint16(0, 50022);
  udp.setUint16(2, 50222);
  udp.setUint16(4, 8 + payload.length);
  body.set(payload, options.length + 8);
  const packet = buildIpv6Packet({ ...base, hopLimit: chain ? 4 : key === 'expired' ? 1 : base.hopLimit,
    nextHeader: chain ? 0 : 17, payload: body });
  check(packet.outcome === 'accepted' && packet.upperLayerOffset !== null, 'packet');
  const segment = packet.bytes.subarray(packet.upperLayerOffset);
  view(segment).setUint16(6, checksum(packet, segment, 17) || 65535);
  return packet;
}

function verifyUdp(packet: Ipv6Packet, segment: Uint8Array) {
  const udp = view(segment);
  check(udp.getUint16(0) === 50022 && udp.getUint16(2) === 50222 && udp.getUint16(4) === segment.length &&
    udp.getUint16(6) !== 0 && checksum(packet, segment, 17) === 0, 'destination.udp');
  return segment.subarray(8);
}

// RFC 8200 §4.5. Split the entire checksummed UDP segment at the source.
// The Fragment offset counts eight-byte units from the start of that segment.
function fragments() {
  const original = datagram('large');
  const cut = Math.floor(capacity / 8) * 8;
  function piece(start: number, end: number, more: boolean) {
    const body = new Uint8Array(8 + end - start);
    body[0] = original.header.nextHeader;
    view(body).setUint16(2, ((start / 8) << 3) | Number(more));
    view(body).setUint32(4, fragmentID);
    body.set(original.payload.subarray(start, end), 8);
    const packet = buildIpv6Packet({ ...base, nextHeader: 44, payload: body });
    check(packet.outcome === 'accepted' && packet.fragment, 'source.fragment');
    return packet;
  }
  return { first: piece(0, cut, true), last: piece(cut, original.payload.length, false) };
}

export function validateImage(key: 'first' | 'chain', value: unknown) {
  const field = 'inputsHex.' + key;
  check(typeof value === 'string' && value.length <= 3000 && /^(?:[a-f0-9]{2})+$/i.test(value), field);
  const packet = readIpv6Packet(Uint8Array.from(value.match(/../g)!, pair => Number.parseInt(pair, 16)));
  if (packet.outcome !== 'accepted') throw new InvalidTrial(field, packet.reason);
  const original = key === 'first' ? fragments().first : datagram('chain');
  check(hex(packet.bytes) === hex(original.bytes), field, 'unreviewed-packet');
}

function frameFields(frame: NetworkFrame): Frame {
  check(frame.etherType === '86dd', 'frame');
  return { src: frame.src.replaceAll(':', ''), dst: frame.dst.replaceAll(':', ''),
    etherType: frame.etherType, fcsLE: frame.fcs.replaceAll(' ', '') };
}

function receive(frame: NetworkFrame, host: 'S' | 'D') {
  const link = inspectNetworkFrame(frame.bytes, { mac: mac[host] });
  check(link.outcome === 'accepted', 'receiver.frame');
  const packet = readIpv6Packet(link.payload, 'wire');
  check(packet.outcome === 'accepted' && packet.header.destination === (host === 'S' ? source : destination), 'receiver.packet');
  return packet;
}

/** One fresh virtual snapshot. No packet, cache or path estimate survives a retry. */
export function mtu6Experiment() {
  const events: Mtu6Event[] = [];
  const packets: Record<string, string> = {};
  const delivered: string[] = [];
  let pmtu = initialPMTU;

  function send(key: Request, input: Ipv6Packet) {
    const frame = buildNetworkFrame({ protocol: 'ipv6', src: mac.S, dst: mac.west, payload: input.bytes });
    check(frame.outcome === 'accepted', 'ingress.frame');
    const transit = forwardPacket({ ...router, ingress: 'west', frame: frame.bytes });
    check((transit.outcome === 'ready' || transit.outcome === 'drop') && transit.selection && transit.hop &&
      transit.received && 'fragment' in transit.received, 'router.transit');
    const { selection, hop, received } = transit;
    packets[key] = hex(received.bytes);
    const changed = transit.decremented ?? transit.expired;
    check(changed && 'hopLimit' in changed.header, 'router.hopLimit');
    events.push(
      { type: 'link.received', interface: 'west', packet: key, frame: frameFields(frame) },
      { type: 'link.accepted', physical: true, fcs: true, destination: true },
      { type: 'link.stripped' },
      { type: 'ipv6.checked', ...received.header },
      { type: 'vrf.classified', vrf: hop.vrf },
      { type: 'ingress.permitted', acl: null, urpf: null, dnat: null },
      { type: 'fib.match', prefix: selection.prefix },
      { type: 'route.resolved', interface: hop.interface, direct: hop.immediate },
      { type: 'hop.decrement', before: received.header.hopLimit, after: changed.header.hopLimit },
    );
    const mtu = transit.events.find(event => event.type === 'mtu.checked');
    if (mtu) events.push({ type: 'mtu.checked', size: mtu.packetBytes, limit: mtu.mtuBytes });

    if (transit.outcome === 'drop') {
      const { icmp } = transit;
      check(icmp && (icmp.reason === 'hop-limit-exceeded' || icmp.reason === 'packet-too-big'), 'router.icmp');
      const feedback = respondIcmp(router, icmp, { source: west, limit: 64 });
      check(feedback.outcome === 'sent', 'return');
      const { origin, message, frame: reply } = feedback;
      const packet = icmp.reason === 'packet-too-big' ? 'ptb' : 'timeup';
      const [messageType, code] = message.typeCode;
      events.push({ type: 'packet.dropped', reason: icmp.reason },
        { type: 'icmpv6.generated', packet, messageType, code, checksum: message.checksum, mtu: icmp.mtuBytes,
          source: message.source, destination: message.destination, quotedPacket: key, quotedBytes: message.quotedBytes,
          totalBytes: reply.payload.length },
        { type: 'return.route', vrf: origin.hop.vrf, prefix: origin.selection.prefix, interface: origin.hop.interface,
          neighbor: origin.hop.immediate, ndp: 'cached' },
        { type: 'return.sent', packet, frame: frameFields(reply) });
      const answer = receive(reply, 'S');
      packets[packet] = hex(answer.bytes);
      const verified = inspectIcmpReply(received.bytes, answer.bytes);
      check(verified.outcome === 'accepted', 'source.feedback');
      events.push({ type: 'source.validated', packet, pseudoChecksum: true, quotedFlow: true });
      if (verified.mtu !== null && verified.mtu < pmtu) {
        events.push({ type: 'source.pmtu', destination, before: pmtu, after: verified.mtu });
        pmtu = verified.mtu;
      }
      return { outcome: packet } as const;
    }

    const departure = composeForwardFrames(transit);
    check(departure.outcome === 'sent' && departure.frames.length === 1, 'egress.frame');
    const outgoing = departure.frames[0]!;
    const packet = key + 'Out';
    const arrival = receive(outgoing, 'D');
    packets[packet] = hex(arrival.bytes);
    delivered.push(packet);
    events.push({ type: 'egress.permitted', snat: null, acl: null },
      { type: 'neighbor.cached', interface: hop.interface, neighbor: hop.immediate },
      { type: 'link.sent', packet, frame: frameFields(outgoing) },
      { type: 'destination.received', host: 'D', packet });
    const payload = arrival.fragment ? null : verifyUdp(arrival, arrival.bytes.subarray(arrival.upperLayerOffset!));
    return { outcome: 'forward', arrival, payload } as const;
  }

  function probe(input: 'large' | 'fit' | 'expired') {
    return send(input, datagram(input)).outcome;
  }

  function retry(keys: readonly Datagram[]) {
    const joined: number[] = [];
    for (const key of keys) {
      const input = datagram(key);
      check(input.bytes.length <= pmtu, 'source.pmtu');
      const result = send(key, input);
      check(result.outcome === 'forward' && result.payload, 'destination.udp');
      joined.push(...result.payload);
    }
    const matches = data.length === joined.length && data.every((byte, i) => byte === joined[i]);
    if (matches) events.push({ type: 'application.joined', host: 'D', payloadBytes: joined.length });
    return matches;
  }

  function extensions() {
    const packet = datagram('chain');
    events.push({ type: 'chain.decoded', headers: packet.chain });
    const result = send('chain', packet);
    check(result.outcome === 'forward', 'chain');
    return { delivered, hopLimit: result.arrival.header.hopLimit };
  }

  function sourceFragments() {
    const parts = fragments();
    const names = ['first', 'last'] as const;
    const pieces = names.map(packet => {
      const { bytes, fragment, payload } = parts[packet];
      const { offset8, more } = fragment!;
      return { packet, totalBytes: bytes.length, offset8, more, fragmentableBytes: payload.length - 8 };
    });
    events.push({ type: 'source.fragmented', by: 'S', identification: fragmentID,
      fragmentNextHeader: parts.first.fragment!.nextHeader, pieces });
    const assembled: number[] = [];
    for (const name of names) {
      const result = send(name, parts[name]);
      check(result.outcome === 'forward', 'fragment.delivery');
      const { fragment, payload, header } = result.arrival;
      check(fragment && header.source === source && fragment.identification === fragmentID && fragment.nextHeader === 17 &&
        fragment.more === (name === 'first') && fragment.offset8 * 8 === assembled.length, 'destination.fragment');
      assembled.push(...payload.subarray(fragment.bytes));
      if (!fragment.more) {
        const bytes = verifyUdp(result.arrival, Uint8Array.from(assembled));
        check(bytes.length === data.length && bytes.every((byte, i) => byte === data[i]), 'destination.payload');
        events.push({ type: 'reassembled', by: 'D', udpBytes: assembled.length, payloadBytes: bytes.length, checksum: true });
      }
    }
    return { delivered, pmtu: eastMtu, sourceFragments: pieces.length, routerFragments: 0 } as const;
  }

  // A separate received image tests the source's lower bound. This does
  // not configure a sub-minimum IPv6 link on R.
  function lowFeedback() {
    const original = datagram('large');
    const body = new Uint8Array(1280 - 40);
    body[0] = 2;
    view(body).setUint32(4, 1279);
    body.set(original.bytes.subarray(0, body.length - 8), 8);
    const answer = buildIpv6Packet({ source: west, destination: source, nextHeader: 58, hopLimit: 64, payload: body });
    check(answer.outcome === 'accepted', 'feedback');
    view(answer.payload).setUint16(2, checksum(answer, answer.payload, 58));
    packets['large'] = hex(original.bytes);
    packets['low'] = hex(answer.bytes);
    const reading = inspectIcmpReply(original.bytes, answer.bytes);
    check(reading.outcome === 'ignored' && reading.reason === 'below-minimum' && 'mtu' in reading, 'feedback');
    events.push({ type: 'source.validated', packet: 'low', pseudoChecksum: true, quotedFlow: true },
      { type: 'feedback.ignored', reason: 'below-minimum', mtu: reading.mtu });
    return { pmtu };
  }

  return { events, packets, delivered, get pmtu() { return pmtu; }, probe, retry, extensions, sourceFragments, lowFeedback };
}
