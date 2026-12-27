// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv4Address } from './ipv4.ts';

type Source = 'learner' | 'author';
type Hextets = readonly [number, number, number, number, number, number, number, number];
type Failure = { readonly outcome: 'rejected' | 'authoring-error' } & (
  | { readonly reason: 'invalid-address' | 'multiple-compression' | 'empty-compression' | 'empty-field'
    | 'field-width' | 'non-hex' | 'field-count' | 'invalid-ipv4-tail' | 'invalid-form' | 'invalid-length'
    | 'invalid-zone' | 'outside-hexadecimal-profile' | 'reference-width' | 'reference-disagrees' }
  | { readonly reason: 'host-bits-set'; readonly containing: string }
);

/** The bigint is for local arithmetic. Use hex128 or address at a JSON boundary. */
export interface Ipv6Address {
  readonly outcome: 'accepted';
  readonly address: string;
  readonly hextets: Hextets;
  readonly value: bigint;
  readonly hex128: string;
  readonly expanded: string;
  /** Exact hexadecimal spelling of the address alone, excluding a prefix length or zone. */
  readonly isCanonical: boolean;
  readonly mixed: boolean;
}

export interface Ipv6Prefix extends Ipv6Address {
  readonly length: number;
  readonly network: string;
  readonly first: bigint;
  readonly last: bigint;
}

/** RFC 5952 §4. A strictly longer run wins, retaining the first tie and every isolated zero. */
function canonical(words: Hextets): string {
  const fields = words.map(word => word.toString(16));
  let start = -1;
  let longest = 1;
  let run = 0;
  for (let i = 0; i < words.length; i++) {
    run = words[i] === 0 ? run + 1 : 0;
    if (run > longest) {
      start = i - run + 1;
      longest = run;
    }
  }
  if (start < 0) return fields.join(':');
  return fields.slice(0, start).join(':') + '::' + fields.slice(start + longest).join(':');
}

function hextets(value: bigint): Hextets {
  const word = (shift: bigint) => Number((value >> shift) & 0xffffn);
  return [word(112n), word(96n), word(80n), word(64n), word(48n), word(32n), word(16n), word(0n)];
}

/** Hexadecimal display only. A mixed address can require another display profile under §5. */
export function formatIpv6Address(value: bigint): string | null {
  if (typeof value !== 'bigint' || value < 0n || value >= (1n << 128n)) return null;
  return canonical(hextets(value));
}

/** RFC 4291 §2.2. Read the supplied literal exactly, independent of any answer prompt. */
export function parseIpv6Address(input: unknown, source: Source = 'learner'): Ipv6Address | Failure {
  const outcome = source === 'learner' ? 'rejected' : 'authoring-error';
  // At most six four-digit fields and a 15-character dotted tail, with six separators.
  if (typeof input !== 'string' || input.length > 45) return { outcome, reason: 'invalid-address' };
  let text = input;
  const mixed = text.includes('.');
  if (mixed) {
    const colon = text.lastIndexOf(':');
    const tail = text.slice(colon + 1);
    if (colon < 0 || !/^[0-9.]+$/.test(tail)) return { outcome, reason: 'invalid-ipv4-tail' };
    const ipv4 = parseIpv4Address(tail, source);
    if (ipv4.outcome !== 'accepted') return { outcome, reason: 'invalid-ipv4-tail' };
    text = text.slice(0, colon + 1) + (ipv4.value >>> 16).toString(16) + ':' + (ipv4.value & 0xffff).toString(16);
  }

  const [head, tail, extra] = text.split('::', 3);
  if (extra !== undefined) return { outcome, reason: 'multiple-compression' };
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  for (const field of [...left, ...right]) {
    if (!field) return { outcome, reason: 'empty-field' };
    if (field.length > 4) return { outcome, reason: 'field-width' };
    if (!/^[0-9a-fA-F]+$/.test(field)) return { outcome, reason: 'non-hex' };
  }
  const omitted = 8 - left.length - right.length;
  if (tail !== undefined && omitted < 1) return { outcome, reason: 'empty-compression' };
  if (tail === undefined && omitted !== 0) return { outcome, reason: 'field-count' };

  const fields = [...left, ...Array<string>(omitted).fill('0'), ...right];
  const padded = fields.map(field => field.toLowerCase().padStart(4, '0'));
  const hex128 = padded.join('');
  const value = BigInt('0x' + hex128);
  const words = hextets(value);
  const address = canonical(words);
  return {
    outcome: 'accepted', address, hextets: words, value, hex128,
    expanded: padded.join(':'), isCanonical: input === address, mixed,
  };
}

/** NW19 exact-output prompts require a sound, hexadecimal-only reference before grading. */
export function parseIpv6CanonicalReference(input: unknown, referenceHex128: unknown): Ipv6Address | Failure {
  const address = parseIpv6Address(input, 'author');
  if (address.outcome !== 'accepted') return address;
  if (address.mixed) return { outcome: 'authoring-error', reason: 'outside-hexadecimal-profile' };
  if (typeof referenceHex128 !== 'string' || !/^[0-9a-fA-F]{32}$/.test(referenceHex128)) {
    return { outcome: 'authoring-error', reason: 'reference-width' };
  }
  if (referenceHex128.toLowerCase() !== address.hex128) {
    return { outcome: 'authoring-error', reason: 'reference-disagrees' };
  }
  return address;
}

/** NW20 link-local unicast literals. The scenario resolves the zone and any ambiguity. */
export function parseScopedIpv6Address(
  input: unknown, source: Source = 'learner',
): (Ipv6Address & { readonly zone: string | null }) | Failure {
  const [literal, zone, extra] = typeof input === 'string' ? input.split('%', 3) : [];
  const address = parseIpv6Address(literal, source);
  if (address.outcome !== 'accepted') return address;
  if (zone !== undefined && (extra !== undefined || !/^[A-Za-z0-9_.-]+$/.test(zone)
    || (address.hextets[0] & 0xffc0) !== 0xfe80)) {
    return { outcome: source === 'learner' ? 'rejected' : 'authoring-error', reason: 'invalid-zone' };
  }
  return { ...address, zone: zone ?? null };
}

/** RFC 4291 §2.3. Preserve an interface address while finding its containing network. */
export function parseIpv6Prefix(
  input: unknown, mode: 'network' | 'interface' = 'network', source: Source = 'learner',
): Ipv6Prefix | Failure {
  if (mode !== 'network' && mode !== 'interface') return { outcome: 'authoring-error', reason: 'invalid-form' };
  const outcome = source === 'learner' ? 'rejected' : 'authoring-error';
  const [raw, suffix, extra] = typeof input === 'string' ? input.split('/', 3) : [];
  if (suffix === undefined || extra !== undefined) return { outcome, reason: 'invalid-form' };
  const address = parseIpv6Address(raw, source);
  if (address.outcome !== 'accepted') return address;
  const length = Number(suffix);
  if (!/^[0-9]+$/.test(suffix) || length > 128) return { outcome, reason: 'invalid-length' };
  const hostMask = (1n << BigInt(128 - length)) - 1n;
  const first = address.value & ~hostMask;
  const last = first | hostMask;
  const network = formatIpv6Address(first) + '/' + length;
  if (mode === 'network' && address.value !== first) return { outcome, reason: 'host-bits-set', containing: network };
  return { ...address, length, network, first, last };
}

export function ipv6Contains(prefix: Ipv6Prefix, value: bigint): boolean {
  return typeof value === 'bigint' && prefix.first <= value && value <= prefix.last;
}

export function ipv6Overlaps(a: Ipv6Prefix, b: Ipv6Prefix): boolean {
  return a.first <= b.last && b.first <= a.last;
}
