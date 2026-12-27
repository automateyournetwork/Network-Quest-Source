// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../../content/spec002/rooms/C11.json' with { type: 'json' };
import postern from '../../../content/spec002/rooms/C12.json' with { type: 'json' };
import { encodeNeighborFrame } from '../neighbor-resolution.ts';
import { formatIpv4Address, parseIpv4Address } from './ipv4.ts';

/** NW01 v1, RFC 791 §3.1. Fixed header, no received fragments or options. */
const headerBytes = 20;
export const ipv4FieldOrder = Object.freeze([
  'version', 'ihlWords', 'dscp', 'ecn', 'totalLength', 'identification', 'flags', 'fragmentOffset',
  'ttl', 'protocol', 'checksum', 'source', 'destination', 'options',
] as const);

export interface Ipv4PacketInput {
  readonly source: string;
  readonly destination: string;
  readonly identification: number;
  readonly ttl: number;
  readonly protocol: number;
  readonly dscp?: number;
  readonly ecn?: number;
  readonly flags?: number;
  readonly fragmentOffset?: number;
  readonly options?: readonly number[];
  readonly totalLength?: number;
  readonly payload: Uint8Array;
}

type WireFault = 'invalid-ipv4-version' | 'invalid-ipv4-ihl' | 'invalid-ipv4-length' | 'ttl-expired';
type Problem = WireFault | 'invalid-ipv4-checksum' | 'invalid-ipv4-input' | 'unsupported-ipv4-options'
  | 'unsupported-ipv4-flags-or-fragment' | 'declared-ip-length-conflicts-with-header'
  | 'wrong-c12-datagram' | 'ipv4-checksum-update-mismatch' | 'invalid-ipv4-mtu';

function invalid(reason: Problem) {
  return { outcome: 'authoring-error', reason, recoverable: true } as const;
}

type Invalid = ReturnType<typeof invalid>;
type WireDrop =
  | { readonly outcome: 'drop'; readonly reason: WireFault }
  | { readonly outcome: 'drop'; readonly reason: 'invalid-ipv4-checksum'; readonly supplied: string; readonly computed: string };

const wordHex = (word: number) => word.toString(16).padStart(4, '0');
const unsigned = (value: number, max: number) => Number.isInteger(value) && value >= 0 && value <= max;

function complementSum(sum: number): number {
  while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
  return sum ^ 0xffff;
}

function checksum(view: DataView, includeChecksum: boolean): number {
  let sum = 0;
  for (let offset = 0; offset < headerBytes; offset += 2) {
    if (includeChecksum || offset !== 10) sum += view.getUint16(offset);
  }
  return complementSum(sum);
}

function inspectHeader(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, headerBytes);
  const header = {
    version: view.getUint8(0) >>> 4, ihlWords: view.getUint8(0) & 15,
    dscp: view.getUint8(1) >>> 2, ecn: view.getUint8(1) & 3,
    totalLength: view.getUint16(2), identification: view.getUint16(4),
    flags: view.getUint16(6) >>> 13, fragmentOffset: view.getUint16(6) & 0x1fff,
    ttl: view.getUint8(8), protocol: view.getUint8(9), checksum: wordHex(view.getUint16(10)),
    source: formatIpv4Address(view.getUint32(12))!, destination: formatIpv4Address(view.getUint32(16))!,
    options: [],
  } as const;
  const headerHex = Array.from(bytes.subarray(0, headerBytes), octet => octet.toString(16).padStart(2, '0')).join(' ');
  return { header, headerHex, computed: wordHex(checksum(view, false)), verify: wordHex(checksum(view, true)) } as const;
}

export type Ipv4HeaderView = ReturnType<typeof inspectHeader>;
export interface Ipv4Packet extends Ipv4HeaderView {
  readonly outcome: 'accepted';
  readonly bytes: Uint8Array;
  readonly payload: Uint8Array;
}

function packet(bytes: Uint8Array, reading: Ipv4HeaderView): Ipv4Packet {
  return { outcome: 'accepted', ...reading, bytes, payload: bytes.subarray(headerBytes) };
}

/** Supply exactly the IP field from the link view. Only an explicit wire observation
 * can describe a malformed received header. Extra octets are never silently trimmed. */
export function readIpv4Packet(bytes: Uint8Array, mode?: 'author'): Ipv4Packet | Invalid;
export function readIpv4Packet(bytes: Uint8Array, mode: 'wire' | 'author'): Ipv4Packet | Invalid | WireDrop;
export function readIpv4Packet(bytes: Uint8Array, mode: 'author' | 'wire' = 'author'): Ipv4Packet | Invalid | WireDrop {
  if (!(bytes instanceof Uint8Array) || (mode !== 'author' && mode !== 'wire')) return invalid('invalid-ipv4-input');
  function malformed(reason: WireFault): Invalid | WireDrop {
    return mode === 'wire' ? { outcome: 'drop', reason } : invalid(reason);
  }
  if (bytes.length < headerBytes) return malformed('invalid-ipv4-length');
  const reading = inspectHeader(bytes);
  const { header, verify, computed } = reading;
  if (header.version !== 4) return malformed('invalid-ipv4-version');
  if (header.ihlWords < 5) return malformed('invalid-ipv4-ihl');
  if (header.ihlWords > 5) return invalid('unsupported-ipv4-options');
  if (header.totalLength < headerBytes || header.totalLength > bytes.length) return malformed('invalid-ipv4-length');
  if (header.totalLength !== bytes.length) return invalid('declared-ip-length-conflicts-with-header');
  if (header.fragmentOffset || (header.flags & ~2)) return invalid('unsupported-ipv4-flags-or-fragment');
  if (verify !== '0000') {
    return mode === 'wire'
      ? { outcome: 'drop', reason: 'invalid-ipv4-checksum', supplied: header.checksum, computed }
      : invalid('invalid-ipv4-checksum');
  }
  if (!header.ttl) return malformed('ttl-expired');
  return packet(Uint8Array.from(bytes), reading);
}

/** Reconstruct a fresh copy using the shipped sender, gateway and evaluator. */
export function posternCapture() {
  const { messenger, gateway } = hall.stations;
  return encodeNeighborFrame({
    ethernet: { type: '0x0800', src: messenger.mac, dst: gateway.mac },
    ip: { src: messenger.address, dst: postern.letter.destinationIp },
  });
}

/** Preflight only the claimed C12 arrival. Identical bytes alone establish no receipt. */
export function readPosternLetter(bytes: Uint8Array, declaredIpBytes: number): Ipv4Packet | Invalid {
  const reading = readIpv4Packet(bytes);
  if (reading.outcome !== 'accepted') return reading;
  if (declaredIpBytes !== reading.header.totalLength) return invalid('declared-ip-length-conflicts-with-header');
  const original = posternCapture();
  return bytes.length === 30 && bytes.every((byte, index) => byte === original[14 + index])
    ? reading : invalid('wrong-c12-datagram');
}

/** Originate a single datagram. The caller supplies the entire upper-layer message. */
export function buildIpv4Packet(input: Ipv4PacketInput): Ipv4Packet | Invalid {
  if (!input || !(input.payload instanceof Uint8Array)) return invalid('invalid-ipv4-input');
  const { ttl, identification, protocol, dscp = 0, ecn = 0, flags = 0, fragmentOffset = 0, options = [], payload } = input;
  const source = parseIpv4Address(input.source, 'author');
  const destination = parseIpv4Address(input.destination, 'author');
  if (source.outcome !== 'accepted' || destination.outcome !== 'accepted' || !unsigned(identification, 0xffff)
    || !unsigned(ttl, 255) || !ttl || !unsigned(protocol, 255) || !unsigned(dscp, 63) || !unsigned(ecn, 3)) {
    return invalid('invalid-ipv4-input');
  }
  if (!Array.isArray(options) || options.length) return invalid('unsupported-ipv4-options');
  if (fragmentOffset !== 0 || (flags !== 0 && flags !== 2)) return invalid('unsupported-ipv4-flags-or-fragment');
  if (payload.length > 0xffff - headerBytes) return invalid('invalid-ipv4-length');
  if (input.totalLength !== undefined && input.totalLength !== headerBytes + payload.length) {
    return invalid('declared-ip-length-conflicts-with-header');
  }
  const bytes = new Uint8Array(headerBytes + payload.length);
  const view = new DataView(bytes.buffer);
  bytes.set([0x45, dscp << 2 | ecn]);
  view.setUint16(2, bytes.length);
  view.setUint16(4, identification);
  view.setUint16(6, flags << 13);
  bytes.set([ttl, protocol], 8);
  bytes.set(source.octets, 12);
  bytes.set(destination.octets, 16);
  view.setUint16(10, checksum(view, false));
  bytes.set(payload, headerBytes);
  return packet(bytes, inspectHeader(bytes));
}

/** Transit after route resolution only. Preserve the received bytes for any ICMP quote. */
export function decrementIpv4Ttl(bytes: Uint8Array) {
  const received = readIpv4Packet(bytes);
  if (received.outcome !== 'accepted') return received;
  const view = new DataView(received.bytes.buffer);
  const oldWord = view.getUint16(8);
  const oldChecksum = view.getUint16(10);
  view.setUint8(8, received.header.ttl - 1);
  // RFC 1624 §3, equation 3. Complement after folding to produce +0 at the boundary.
  const updated = complementSum((oldChecksum ^ 0xffff) + (oldWord ^ 0xffff) + view.getUint16(8));
  view.setUint16(10, updated);
  const after = inspectHeader(received.bytes);
  if (after.header.checksum !== after.computed || after.verify !== '0000') return invalid('ipv4-checksum-update-mismatch');
  if (after.header.ttl === 0) return { outcome: 'drop', reason: 'ttl-expired', expired: after } as const;
  return packet(received.bytes, after);
}

/** RFC 791 §3.2. Split one already decremented image. Only nonfinal pieces
 * require alignment. This does not admit fragments into the Postern reader. */
export function fragmentIpv4Packet(bytes: Uint8Array, mtuBytes: number) {
  if (!Number.isInteger(mtuBytes) || mtuBytes < 68 || mtuBytes > 0xffff) return invalid('invalid-ipv4-mtu');
  const input = readIpv4Packet(bytes);
  if (input.outcome !== 'accepted') return input;
  if (bytes.length <= mtuBytes) return { outcome: 'accepted', packets: [input] } as const;
  if (input.header.flags & 2) return { outcome: 'drop', reason: 'fragmentation-needed-df' } as const;
  const capacity = mtuBytes - headerBytes;
  const packets: Ipv4Packet[] = [];
  for (let offset = 0; offset < input.payload.length;) {
    const remaining = input.payload.length - offset;
    const more = remaining > capacity;
    const count = more ? capacity - capacity % 8 : remaining;
    const piece = new Uint8Array(headerBytes + count);
    piece.set(input.bytes.subarray(0, headerBytes));
    piece.set(input.payload.subarray(offset, offset + count), headerBytes);
    const view = new DataView(piece.buffer);
    view.setUint16(2, piece.length);
    view.setUint16(6, (more ? 0x2000 : 0) | (offset / 8));
    view.setUint16(10, checksum(view, false));
    packets.push(packet(piece, inspectHeader(piece)));
    offset += count;
  }
  return { outcome: 'accepted', packets } as const;
}
