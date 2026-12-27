// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { originatePacket, type ForwardContext, type IcmpCandidate } from './forwarding.ts';
import { composeForwardFrames } from './frame.ts';
import { parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';
import { buildIpv4Packet, readIpv4Packet, type Ipv4Packet } from './ipv4-header.ts';
import { parseIpv6Address } from './ipv6.ts';
import { buildIpv6Packet, readIpv6Packet, type Ipv6Packet } from './ipv6-header.ts';
import type { RibFamily } from './rib.ts';

type Packet = Ipv4Packet | Ipv6Packet;
type TypeCode = readonly [number, number];

interface Envelope {
  readonly source: string;
  readonly limit: number;
  /** IPv4 only. The scenario supplies the ID and, optionally, the entire DS field. */
  readonly identification?: number;
  readonly tos?: number;
}

export interface EchoRequest extends Envelope {
  readonly family: RibFamily;
  readonly destination: string;
  readonly identifier: number;
  readonly sequence: number;
  readonly data: Uint8Array;
}

/** NW24 terminal delivery has no transit decrement. Only the supplied listener facts apply. */
export interface LocalIcmpInput extends Pick<IcmpCandidate, 'family' | 'original' | 'admission'> {
  readonly reason: 'local';
  readonly udpOpen: readonly number[];
}

export interface IcmpPolicy extends Envelope {
  readonly enabled?: boolean;
  /** Remaining errors at this node and virtual instant. One per isolated case by default. */
  readonly errorBudget?: number;
  /** IPv6 anycast cannot be inferred from the address bits. */
  readonly knownAnycastSource?: boolean;
}

function invalid(reason: string) {
  return { outcome: 'authoring-error', reason, recoverable: true,
    events: [{ type: 'fixture.refused', reason, recoverable: true }] } as const;
}

const unsigned = (value: unknown, max: number) => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const hex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
const quoteLimit = (v4: boolean) => v4 ? 576 - 20 - 8 : 1280 - 40 - 8;

// RFC 1071. Padding an odd last byte affects the sum only. For UDP and ICMPv6
// include both IP addresses, terminal protocol and length excluding extensions.
function checksum(packet: Packet, body: Uint8Array, protocol: number) {
  let sum = 0;
  if (protocol !== 1) {
    sum = protocol + body.length;
    const header = view(packet.bytes);
    const v4 = 'ttl' in packet.header;
    for (let i = v4 ? 12 : 8; i < (v4 ? 20 : 40); i += 2) sum += header.getUint16(i);
  }
  for (let i = 0; i < body.length; i += 2) sum += (body[i]! << 8) | (body[i + 1] ?? 0);
  while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
  return sum ^ 0xffff;
}

function validEnvelope(family: RibFamily, envelope: Envelope) {
  return family === 'ipv4'
    ? unsigned(envelope.identification, 65535) && (envelope.tos === undefined || unsigned(envelope.tos, 255))
    : family === 'ipv6' && envelope.identification === undefined && envelope.tos === undefined;
}

function encode(family: RibFamily, envelope: Envelope, destination: string, pair: TypeCode, field: number, data: Uint8Array) {
  const { source, limit, identification, tos = 0 } = envelope;
  const v4 = family === 'ipv4';
  if (!(data instanceof Uint8Array) || data.length + (v4 ? 28 : 48) > 1500) return invalid('invalid-icmp-length');
  const payload = new Uint8Array(8 + data.length);
  payload.set(pair);
  view(payload).setUint32(4, field);
  payload.set(data, 8);
  const packet = v4
    ? buildIpv4Packet({ source, destination, ttl: limit, identification: identification!, dscp: tos >>> 2, ecn: tos & 3, protocol: 1, payload })
    : buildIpv6Packet({ source, destination, hopLimit: limit, nextHeader: 58, payload });
  if (packet.outcome !== 'accepted') return invalid(packet.reason);
  // The builders own their bytes. Write only into the new packet's payload.
  view(packet.payload).setUint16(2, checksum(packet, packet.payload, v4 ? 1 : 58));
  return packet;
}

export function buildEchoRequest(input: EchoRequest) {
  if (!input || !unsigned(input.identifier, 65535) || !unsigned(input.sequence, 65535)) return invalid('invalid-echo-fields');
  if (!validEnvelope(input.family, input)) return invalid('invalid-icmp-envelope');
  return encode(input.family, input, input.destination, [input.family === 'ipv4' ? 8 : 128, 0],
    input.identifier * 65536 + input.sequence, input.data);
}

function upperLayer(packet: Packet) {
  return 'terminalProtocol' in packet
    ? { protocol: packet.terminalProtocol, body: packet.bytes.subarray(packet.upperLayerOffset ?? packet.bytes.length) }
    : { protocol: packet.header.protocol, body: packet.payload };
}

/** Only the drop reasons from the transit pipeline can produce router errors.
 * A missing route precedes the decrement. Expiry takes precedence over MTU. */
function transitCode(cause: IcmpCandidate, packet: Packet): TypeCode | null {
  const { reason, mtuBytes } = cause;
  const header = packet.header;
  const v4 = 'ttl' in header;
  const limit = v4 ? header.ttl : header.hopLimit;
  if (mtuBytes === null) {
    if (reason === 'no-route') return [v4 ? 3 : 1, 0];
    if (limit === 1 && reason === (v4 ? 'ttl-expired' : 'hop-limit-exceeded')) return [v4 ? 11 : 3, 0];
  } else if (limit > 1 && Number.isInteger(mtuBytes) && mtuBytes < packet.bytes.length) {
    if (v4 && reason === 'fragmentation-needed-df' && header.flags === 2 && mtuBytes >= 68) return [3, 4];
    if (!v4 && reason === 'packet-too-big' && mtuBytes >= 1280) return [2, 0];
  }
  return null;
}

function localResponse(input: LocalIcmpInput, packet: Packet) {
  const { protocol, body } = upperLayer(packet);
  const v4 = input.family === 'ipv4';
  if (!Array.isArray(input.udpOpen) || Array.from(input.udpOpen).some(port => !unsigned(port, 65535))) {
    return invalid('invalid-udp-listeners');
  }
  if ('fragment' in packet && packet.fragment) return invalid('local-fragment-needs-reassembly');
  if (body.length < 8) return invalid('incomplete-local-message');
  if (protocol === 17) {
    const udp = view(body);
    const port = udp.getUint16(2);
    if (udp.getUint16(4) !== body.length) return 'invalid-udp-length';
    if (udp.getUint16(6) ? checksum(packet, body, protocol) !== 0 : !v4) return 'invalid-udp-checksum';
    if (input.udpOpen.includes(port)) return 'udp-listener-present';
    return { pair: [v4 ? 3 : 1, v4 ? 3 : 4], reason: 'no-udp-listener-' + port, echo: false } as const;
  }
  if (protocol !== (v4 ? 1 : 58)) return invalid('unsupported-local-probe');
  if (body[0] !== (v4 ? 8 : 128) || body[1] !== 0) return 'not-echo-request';
  if (checksum(packet, body, protocol)) return 'invalid-icmp-checksum';
  return { pair: [v4 ? 0 : 129, 0], reason: 'echo-request', echo: true } as const;
}

/** A directed broadcast depends on the most specific declared network.
 * Neither endpoint of a /31 is its broadcast address. */
function ipv4Unicast(context: ForwardContext, ip: string) {
  const address = parseIpv4Address(ip, 'author');
  if (address.outcome !== 'accepted' || !address.octets[0] || address.octets[0] === 127 || address.octets[0] >= 224) return false;
  const { interfaces, candidates } = context.router;
  let length = 0;
  let broadcast = false;
  for (const link of [...Object.values(interfaces), ...Object.values(candidates ?? {})]) {
    const prefix = parseIpv4Prefix(link?.prefix, 'network', 'author');
    if (prefix.outcome !== 'accepted' || prefix.length <= length || address.value < prefix.first || address.value > prefix.last) continue;
    length = prefix.length;
    broadcast = length < 31 && address.value === prefix.last;
  }
  return !broadcast;
}

// RFC 1812 §4.3.2.7 and RFC 4443 §2.4(e). The IPv6 PTB exception is only
// for group delivery, never for an invalid sender, a Redirect or another error.
function prohibited(context: ForwardContext, input: IcmpCandidate | LocalIcmpInput, packet: Packet, policy: IcmpPolicy) {
  const { protocol, body } = upperLayer(packet);
  const { source, destination } = packet.header;
  const ptb = input.reason === 'packet-too-big';
  if (protocol === null) return 'unidentified-upper-layer';
  if (input.family === 'ipv4') {
    if (protocol === 1 && [3, 4, 5, 11, 12].includes(body[0]!)) return 'icmp-error';
    if (!ipv4Unicast(context, source)) return 'invalid-source';
    if (!ipv4Unicast(context, destination)) return 'non-unicast-destination';
  } else {
    if (protocol === 58 && body[0]! < 128) return 'icmp-error';
    if (protocol === 58 && body[0] === 137) return 'icmpv6-redirect';
    if (source === '::' || source === '::1' || packet.bytes[8] === 255 || policy.knownAnycastSource) return 'invalid-source';
    if (!ptb && packet.bytes[24] === 255) return 'non-unicast-destination';
  }
  if (!ptb && input.admission !== 'own-unicast') return 'non-unicast-link';
  return null;
}

function describeMessage(packet: Packet, typeCode: TypeCode, quotedBytes: number) {
  const { source, destination } = packet.header;
  const { payload } = packet;
  return { typeCode, checksum: hex(payload.subarray(2, 4)), fieldHex: hex(payload.subarray(4, 8)),
    quotedBytes, source, destination } as const;
}

type Origin = Exclude<ReturnType<typeof originatePacket>, { outcome: 'authoring-error' }>;

function returnEvents(context: ForwardContext, origin: Origin, packet: Packet) {
  const { observer, router } = context;
  const { header, bytes } = packet;
  const { source, destination } = header;
  const packetBytes = bytes.length;
  if (!origin.hop || !origin.selection) return [];
  const exit = origin.hop.interface;
  const mtuBytes = router.interfaces[exit]!.mtuBytes;
  const details = 'ttl' in header ? { ttl: header.ttl, protocol: header.protocol, checksum: header.checksum }
    : { hopLimit: header.hopLimit, nextHeader: header.nextHeader };
  return [
    { type: 'reply.routed', observer, destination, prefix: origin.selection.prefix, vrf: router.vrf, family: router.family, interface: exit },
    { type: 'reply.originated', observer, source, destination, ...details, packetBytes },
    { type: 'reply.mtu-checked', observer, packetBytes, mtuBytes, result: packetBytes <= mtuBytes ? 'fits' : 'too-big' },
    ...origin.events.slice(1).map(event => event.type === 'arp.hit' || event.type === 'ndp.hit'
      ? { ...event, type: 'reply.adjacency-hit' as const } : event),
  ] as const;
}

/** Generate at most one answer. A sent result ends at the departing frame.
 * Transit on a reverse link and receipt by the source require their own observations. */
export function respondIcmp(context: ForwardContext, input: IcmpCandidate | LocalIcmpInput, policy: IcmpPolicy) {
  if (!input || (input.family !== 'ipv4' && input.family !== 'ipv6') || input.family !== context?.router?.family
    || !context.router.interfaces || !Number.isSafeInteger(context.atMs) || context.atMs < 0
    || typeof context.observer !== 'string' || !context.observer.trim()
    || !['own-unicast', 'subscribed-group', 'broadcast'].includes(input.admission)
    || !(input.original instanceof Uint8Array) || input.original.length > 1500) return invalid('invalid-icmp-input');
  const v4 = input.family === 'ipv4';
  const { observer } = context;
  const { errorBudget = 1, enabled = true, knownAnycastSource = false } = policy ?? {};
  if (typeof enabled !== 'boolean' || typeof knownAnycastSource !== 'boolean' || v4 && knownAnycastSource
    || !unsigned(errorBudget, Number.MAX_SAFE_INTEGER) || !unsigned(policy?.limit, 255) || !policy.limit
    || !validEnvelope(input.family, policy)
    || Object.keys(policy).some(key => !['source', 'limit', 'identification', 'tos', 'errorBudget', 'enabled', 'knownAnycastSource'].includes(key))) {
    return invalid('invalid-icmp-policy');
  }
  const address = v4 ? parseIpv4Address(policy.source, 'author') : parseIpv6Address(policy.source, 'author');
  if (address.outcome !== 'accepted' || ('octets' in address ? !ipv4Unicast(context, address.address)
    : address.value <= 1n || address.hextets[0] >= 0xff00)) return invalid('invalid-icmp-source');
  function suppress(reason: string, typeCode?: TypeCode) {
    return { outcome: 'suppressed', reason, errorBudget,
      events: [{ type: 'error.suppressed', observer, ms: context.atMs, reason, ...(typeCode && { typeCode }) }] } as const;
  }
  const received = v4 ? readIpv4Packet(input.original) : readIpv6Packet(input.original);
  if (received.outcome !== 'accepted') return invalid(received.reason);
  const exclusion = prohibited(context, input, received, policy);
  if (exclusion) return suppress(exclusion);
  const { header } = received;
  const { protocol, body } = upperLayer(received);
  let pair: TypeCode | null;
  let echo = false;
  let reason = protocol === 17 ? 'valid-unicast-initial-udp' : 'eligible-transit-error';
  if (input.reason === 'local') {
    if (address.address !== header.destination) return invalid('wrong-local-destination');
    const response = localResponse(input, received);
    if (typeof response === 'string') return suppress(response);
    if ('outcome' in response) return response;
    ({ pair, reason, echo } = response);
  } else {
    pair = transitCode(input, received);
    if (!pair) return invalid('inconsistent-icmp-cause');
    if (input.reason === 'packet-too-big') reason = 'eligible-packet-too-big';
  }
  if (!enabled) return suppress('disabled', pair);
  if (!echo && !errorBudget) return suppress('rate-limit', pair);

  const field = echo ? view(body).getUint32(4) : input.reason === 'local' ? 0 : input.mtuBytes ?? 0;
  const data = echo ? body.subarray(8) : received.bytes.subarray(0, quoteLimit(v4));
  const packet = encode(input.family, policy, header.source, pair, field, data);
  if (packet.outcome !== 'accepted') return packet;
  const message = describeMessage(packet, pair, echo ? 0 : data.length);
  const [icmpType, code] = pair;
  const quote = echo ? { fieldHex: message.fieldHex } : { quoteOffset: 14, quoteBytes: message.quotedBytes,
    ...('ttl' in header ? { quoteTtl: header.ttl } : { quoteHopLimit: header.hopLimit }), ...(field && { mtu: field }) };
  const origin = originatePacket({ ...context, packet: packet.bytes });
  if (origin.outcome === 'authoring-error') return invalid(origin.reason);
  const events = [
    { type: 'icmp.eligible', observer, reason, rateLimited: false },
    { type: 'icmp.generated', observer, icmpType, code, checksum: message.checksum, ...quote },
    ...returnEvents(context, origin, packet),
  ] as const;
  const generated = { packet, message, errorBudget: echo ? errorBudget : errorBudget - 1 };
  if (origin.outcome !== 'ready') {
    const type = origin.outcome === 'pending' ? 'reply.pending' : 'reply.discarded';
    return { ...generated, outcome: origin.outcome, reason: origin.reason, cache: origin.cache,
      events: [...events, { type, observer, reason: origin.reason }] } as const;
  }
  const departure = composeForwardFrames(origin);
  if (departure.outcome !== 'sent') return invalid(departure.reason);
  const frame = departure.frames[0]!;
  return { ...generated, outcome: 'sent', origin, frame, cache: origin.cache,
    events: [...events, { type: 'reply.sent', observer, interface: origin.hop.interface, fcs: frame.fcs }] } as const;
}

export type IcmpResult = ReturnType<typeof respondIcmp>;

/** Compare an independently observed response with the actual ingress at the
 * replying node. The NW22 low-MTU control is valid on the wire but unusable
 * for reducing the path estimate. This inspection never simulates receipt. */
export function inspectIcmpReply(invoking: Uint8Array, observed: Uint8Array) {
  if (!(invoking instanceof Uint8Array) || invoking.length > 1500) return invalid('invalid-invoking-packet');
  const v4 = invoking[0]! >>> 4 === 4;
  const original = v4 ? readIpv4Packet(invoking) : readIpv6Packet(invoking);
  if (original.outcome !== 'accepted') return invalid(original.reason);
  const ignore = (reason: string) => ({ outcome: 'ignored', reason } as const);
  if (!(observed instanceof Uint8Array) || observed.length > 1500) return ignore('invalid-reply');
  const reply = v4 ? readIpv4Packet(observed, 'wire') : readIpv6Packet(observed, 'wire');
  if (reply.outcome !== 'accepted') return ignore(reply.reason);
  const { header, payload } = reply;
  const protocol = v4 ? 1 : 58;
  if (header.destination !== original.header.source || payload.length < 8
    || ('ttl' in header ? header.protocol : header.nextHeader) !== protocol) return ignore('wrong-reply');
  if (checksum(reply, payload, protocol)) return ignore('invalid-icmp-checksum');
  const type = payload[0]!, code = payload[1]!;
  const field = view(payload).getUint32(4);
  const request = upperLayer(original);
  const echo = type === (v4 ? 0 : 129) && code === 0;
  const oversized = v4 ? type === 3 && code === 4 : type === 2 && code === 0;
  const message = describeMessage(reply, [type, code], echo ? 0 : payload.length - 8);
  if (echo) {
    if (request.protocol !== protocol || request.body[0] !== (v4 ? 8 : 128) || request.body[1] !== 0
      || header.source !== original.header.destination || payload.length !== request.body.length
      || payload.subarray(4).some((octet, i) => octet !== request.body[i + 4])) return ignore('echo-mismatch');
  } else {
    const closed = type === (v4 ? 3 : 1) && code === (v4 ? 3 : 4);
    const limit = 'ttl' in original.header ? original.header.ttl : original.header.hopLimit;
    const expired = type === (v4 ? 11 : 3) && code === 0 && limit === 1;
    const unreachable = type === (v4 ? 3 : 1) && code === 0;
    if (closed ? request.protocol !== 17 || header.source !== original.header.destination
      : !oversized && !expired && !unreachable) return ignore('wrong-error');
    if (message.quotedBytes !== Math.min(quoteLimit(v4), invoking.length)
      || payload.subarray(8).some((octet, i) => octet !== invoking[i])) return ignore('quote-mismatch');
    if (oversized) {
      if (field < (v4 ? 68 : 1280)) return { ...ignore('below-minimum'), message, mtu: field };
      if (field >= invoking.length || limit <= 1 || ('flags' in original.header && original.header.flags !== 2)) {
        return ignore('inconsistent-mtu');
      }
    } else if (field) return ignore('unexpected-error-field');
  }
  return { outcome: 'accepted', message, mtu: oversized ? field : null } as const;
}
