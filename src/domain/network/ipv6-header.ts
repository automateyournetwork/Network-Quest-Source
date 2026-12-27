// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { formatIpv6Address, parseIpv6Address } from './ipv6.ts';

/** NW22 v1, RFC 8200 §§3–5. Offsets start at the IP field, inside the link envelope. */
const baseBytes = 40;
export const ipv6FieldOrder = Object.freeze([
  'version', 'trafficClass', 'flowLabel', 'payloadBytes', 'nextHeader', 'hopLimit', 'source', 'destination',
] as const);

export interface Ipv6PacketInput {
  readonly trafficClass?: number;
  readonly flowLabel?: number;
  readonly payloadBytes?: number;
  readonly nextHeader: number;
  readonly hopLimit: number;
  readonly source: string;
  readonly destination: string;
  /** All bytes after the fixed header, including any source-supplied extensions. */
  readonly payload: Uint8Array;
}

interface Span { readonly offset: number; readonly bytes: number }
export interface Ipv6Fragment extends Span {
  readonly name: 'Fragment';
  readonly nextHeader: number;
  readonly reserved: number;
  readonly offset8: number;
  readonly reservedBits: number;
  readonly more: boolean;
  readonly identification: number;
}

type ChainEntry = Span & (
  | { readonly name: 'IPv6'; readonly nextHeader: number }
  | { readonly name: 'Hop-by-Hop' | 'Destination'; readonly nextHeader: number; readonly padN: number }
  | Ipv6Fragment
  | { readonly name: 'TCP' | 'UDP' | 'ICMPv6' | 'Fragment data' }
);

type WireFault = 'invalid-ipv6-version' | 'invalid-ipv6-length' | 'hop-limit-exceeded'
  | 'extension-exceeds-payload' | 'invalid-option-length' | 'misplaced-hop-by-hop'
  | 'nonfinal-fragment-not-aligned' | 'fragment-too-large' | 'incomplete-header-chain';
type Problem = WireFault | 'authored-extension-exceeds-payload' | 'authored-nonfinal-fragment-not-aligned'
  | 'invalid-ipv6-input' | 'declared-ip-length-conflicts-with-header' | 'unsupported-ipv6-jumbogram'
  | 'unsupported-ipv6-next-header' | 'unsupported-ipv6-option' | 'unsupported-ipv6-chain'
  | 'invalid-fragment-reserved-fields';

function invalid(reason: Problem) {
  return { outcome: 'authoring-error', reason, recoverable: true } as const;
}
type Invalid = ReturnType<typeof invalid>;
type WireDrop = { readonly outcome: 'drop'; readonly reason: WireFault };

function readBase(view: DataView) {
  const word = view.getUint32(0);
  const address = (i: number) => formatIpv6Address((view.getBigUint64(i) << 64n) | view.getBigUint64(i + 8))!;
  return {
    version: word >>> 28, trafficClass: (word >>> 20) & 255, flowLabel: word & 0xfffff,
    payloadBytes: view.getUint16(4), nextHeader: view.getUint8(6), hopLimit: view.getUint8(7),
    source: address(8), destination: address(24),
  } as const;
}

function headerHex(bytes: Uint8Array) {
  return Array.from(bytes.subarray(0, baseBytes), byte => byte.toString(16).padStart(2, '0')).join(' ');
}

export interface Ipv6HeaderView {
  readonly header: ReturnType<typeof readBase>;
  readonly headerHex: string;
  readonly chain: readonly ChainEntry[];
  readonly fragment: Ipv6Fragment | null;
  /** Both null on a continuation. Only the first piece contains the upper-layer header. */
  readonly terminalProtocol: 6 | 17 | 58 | null;
  readonly upperLayerOffset: number | null;
}

export interface Ipv6Packet extends Ipv6HeaderView {
  readonly outcome: 'accepted';
  readonly bytes: Uint8Array;
  readonly payload: Uint8Array;
}

/** Only padding options are modeled. Report the sum of PadN data octets, excluding type and length. */
function readPadding(view: DataView, start: number, end: number) {
  let padN = 0;
  for (let i = start; i < end;) {
    const type = view.getUint8(i++);
    if (type === 0) continue; // Pad1
    if (i === end) return 'invalid-option-length';
    const length = view.getUint8(i++);
    if (i + length > end) return 'invalid-option-length';
    if (type !== 1) return 'unsupported-ipv6-option';
    padN += length;
    for (let j = 0; j < length; j++) if (view.getUint8(i++) !== 0) return 'unsupported-ipv6-option';
  }
  return padN;
}

/** Inspect exactly one IP image. Use wire mode for a declared router ingress observation.
 * Unsupported exhibits stay recoverable in both modes. This is not a host delivery policy. */
export function readIpv6Packet(bytes: Uint8Array, mode?: 'author'): Ipv6Packet | Invalid;
export function readIpv6Packet(bytes: Uint8Array, mode: 'author' | 'wire'): Ipv6Packet | Invalid | WireDrop;
export function readIpv6Packet(bytes: Uint8Array, mode: 'author' | 'wire' = 'author'): Ipv6Packet | Invalid | WireDrop {
  if (!(bytes instanceof Uint8Array) || (mode !== 'author' && mode !== 'wire')) return invalid('invalid-ipv6-input');
  function malformed(reason: WireFault): Invalid | WireDrop {
    if (mode === 'wire') return { outcome: 'drop', reason };
    if (reason === 'extension-exceeds-payload') return invalid('authored-extension-exceeds-payload');
    if (reason === 'nonfinal-fragment-not-aligned') return invalid('authored-nonfinal-fragment-not-aligned');
    return invalid(reason);
  }
  if (bytes.length < baseBytes) return malformed('invalid-ipv6-length');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const header = readBase(view);
  if (header.version !== 6) return malformed('invalid-ipv6-version');
  if (header.payloadBytes + baseBytes > bytes.length) return malformed('invalid-ipv6-length');
  if (header.payloadBytes + baseBytes !== bytes.length) {
    return invalid(header.payloadBytes === 0 && header.nextHeader === 0
      ? 'unsupported-ipv6-jumbogram' : 'declared-ip-length-conflicts-with-header');
  }

  let next = header.nextHeader;
  let offset = baseBytes;
  let destinations = 0;
  let fragment: Ipv6Fragment | null = null;
  const chain: ChainEntry[] = [{ name: 'IPv6', offset: 0, bytes: baseBytes, nextHeader: next }];
  while (next === 0 || next === 60 || next === 44) {
    // Hop-by-Hop must come first. RFC 8200 §4.1 otherwise recommends an order.
    if (next === 0 && offset !== baseBytes) return malformed('misplaced-hop-by-hop');
    if (offset + 8 > bytes.length) return malformed('extension-exceeds-payload');
    const nextHeader = view.getUint8(offset);
    if (next === 44) {
      if (fragment) return invalid('unsupported-ipv6-chain');
      const field = view.getUint16(offset + 2);
      fragment = {
        name: 'Fragment', offset, bytes: 8, nextHeader, reserved: view.getUint8(offset + 1),
        offset8: field >>> 3, reservedBits: (field >>> 1) & 3, more: !!(field & 1),
        identification: view.getUint32(offset + 4),
      };
      const size = bytes.length - offset - 8;
      if (fragment.more && size % 8) return malformed('nonfinal-fragment-not-aligned');
      if (offset - baseBytes + fragment.offset8 * 8 + size > 0xffff) return malformed('fragment-too-large');
      chain.push(fragment);
      offset += 8;
      next = nextHeader;
      // Later data may resemble extension or transport headers. Never walk into it.
      if (fragment.offset8 !== 0) break;
    } else {
      if (next === 60 && ++destinations > 2) return invalid('unsupported-ipv6-chain');
      const length = (view.getUint8(offset + 1) + 1) * 8;
      if (offset + length > bytes.length) return malformed('extension-exceeds-payload');
      const padN = readPadding(view, offset + 2, offset + length);
      if (padN === 'unsupported-ipv6-option') return invalid(padN);
      if (padN === 'invalid-option-length') return malformed(padN);
      chain.push({ name: next === 0 ? 'Hop-by-Hop' : 'Destination', offset, bytes: length, nextHeader, padN });
      offset += length;
      next = nextHeader;
    }
  }

  const remaining = bytes.length - offset;
  let terminalProtocol: Ipv6HeaderView['terminalProtocol'] = null;
  if (fragment?.offset8) {
    chain.push({ name: 'Fragment data', offset, bytes: remaining });
  } else {
    if (next !== 6 && next !== 17 && next !== 58) return invalid('unsupported-ipv6-next-header');
    const minimum = next === 6 ? 20 : next === 17 ? 8 : 4;
    if (remaining < minimum) return malformed('incomplete-header-chain');
    if (next === 6) {
      const tcpBytes = (view.getUint8(offset + 12) >>> 4) * 4;
      if (tcpBytes < minimum || tcpBytes > remaining) return malformed('incomplete-header-chain');
    }
    terminalProtocol = next;
    chain.push({ name: next === 6 ? 'TCP' : next === 17 ? 'UDP' : 'ICMPv6', offset, bytes: remaining });
  }
  if (!header.hopLimit) return malformed('hop-limit-exceeded');
  const copy = Uint8Array.from(bytes);
  return {
    outcome: 'accepted', header, headerHex: headerHex(copy), bytes: copy, payload: copy.subarray(baseBytes),
    chain, fragment, terminalProtocol, upperLayerOffset: terminalProtocol === null ? null : offset,
  };
}

/** Originate one image. A source supplies any Fragment header and the corresponding piece. */
export function buildIpv6Packet(input: Ipv6PacketInput): Ipv6Packet | Invalid {
  if (!input || !(input.payload instanceof Uint8Array)) return invalid('invalid-ipv6-input');
  const { trafficClass = 0, flowLabel = 0, nextHeader, hopLimit, payload } = input;
  const source = parseIpv6Address(input.source, 'author');
  const destination = parseIpv6Address(input.destination, 'author');
  const unsigned = (value: number, max: number) => Number.isInteger(value) && value >= 0 && value <= max;
  if (source.outcome !== 'accepted' || destination.outcome !== 'accepted' || !unsigned(trafficClass, 255)
    || !unsigned(flowLabel, 0xfffff) || !unsigned(nextHeader, 255) || !unsigned(hopLimit, 255) || !hopLimit) {
    return invalid('invalid-ipv6-input');
  }
  if (payload.length > 0xffff) return invalid('invalid-ipv6-length');
  if (input.payloadBytes !== undefined && input.payloadBytes !== payload.length) {
    return invalid('declared-ip-length-conflicts-with-header');
  }
  const bytes = new Uint8Array(baseBytes + payload.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x60000000 | (trafficClass << 20) | flowLabel);
  view.setUint16(4, payload.length);
  bytes.set([nextHeader, hopLimit], 6);
  source.hextets.forEach((word, i) => view.setUint16(8 + i * 2, word));
  destination.hextets.forEach((word, i) => view.setUint16(24 + i * 2, word));
  bytes.set(payload, baseBytes);
  const result = readIpv6Packet(bytes);
  // RFC 8200 §4.5. Senders zero reserved fields. Receivers ignore them.
  if (result.outcome === 'accepted' && (result.fragment?.reserved || result.fragment?.reservedBits)) {
    return invalid('invalid-fragment-reserved-fields');
  }
  return result;
}

/** Transit after route resolution, before MTU handling. Keep the received image for ICMPv6. */
export function decrementIpv6HopLimit(bytes: Uint8Array) {
  const received = readIpv6Packet(bytes);
  if (received.outcome !== 'accepted') return received;
  const { chain, fragment, terminalProtocol, upperLayerOffset } = received;
  const header = { ...received.header, hopLimit: received.header.hopLimit - 1 };
  received.bytes[7] = header.hopLimit;
  const after = { header, headerHex: headerHex(received.bytes), chain, fragment, terminalProtocol, upperLayerOffset };
  if (!header.hopLimit) return { outcome: 'drop', reason: 'hop-limit-exceeded', expired: after } as const;
  return { ...received, ...after };
}
