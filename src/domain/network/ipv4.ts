// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

export interface Ipv4Address {
  readonly outcome: 'accepted';
  readonly address: string;
  readonly octets: readonly [number, number, number, number];
  readonly value: number;
}

/** Inclusive bounds describe the whole block, independent of host assignment rules. */
export interface Ipv4Prefix extends Ipv4Address {
  readonly length: number;
  readonly mask: string;
  readonly network: string;
  readonly first: number;
  readonly last: number;
}

type Source = 'learner' | 'author';
type Failure = { readonly outcome: 'rejected' | 'authoring-error' } & (
  | { readonly reason: 'invalid-form' | 'invalid-address' | 'invalid-length' | 'invalid-mask' | 'noncontiguous-mask' }
  | { readonly reason: 'host-bits-set'; readonly containing: string }
);

const maxAddress = 0xffff_ffff;

/** NW02 entry controls allow only ASCII spaces as padding. */
function unpad(input: unknown): string {
  if (typeof input !== 'string') return '';
  let start = 0;
  let end = input.length;
  while (input[start] === ' ') start++;
  while (end > start && input[end - 1] === ' ') end--;
  return input.slice(start, end);
}

function dottedQuad(text: string): Ipv4Address | null {
  const parts = text.split('.', 5);
  if (parts.length !== 4 || parts.some(part => !/^(?:0|[1-9][0-9]{0,2})$/.test(part) || Number(part) > 255)) {
    return null;
  }
  const octets = parts.map(Number) as [number, number, number, number];
  const value = octets.reduce((total, octet) => total * 256 + octet, 0);
  return { outcome: 'accepted', address: text, octets, value };
}

export function parseIpv4Address(input: unknown, source: Source = 'learner'): Ipv4Address | Failure {
  return dottedQuad(unpad(input)) ?? {
    outcome: source === 'learner' ? 'rejected' : 'authoring-error', reason: 'invalid-address',
  };
}

/** Format a network-order unsigned integer without wrapping out-of-range input. */
export function formatIpv4Address(value: number): string | null {
  if (!Number.isInteger(value) || value < 0 || value > maxAddress) return null;
  return [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.');
}

function maskForLength(length: number): number {
  // A shift by 32 would wrap to a shift by zero for the default route.
  return 2 ** 32 - 2 ** (32 - length);
}

/** NW02 v1 accepts /length, /netmask or a space followed by a netmask. */
export function parseIpv4Prefix(
  input: unknown, mode: 'network' | 'interface' = 'network', source: Source = 'learner',
): Ipv4Prefix | Failure {
  if (mode !== 'network' && mode !== 'interface') return { outcome: 'authoring-error', reason: 'invalid-form' };
  const outcome = source === 'learner' ? 'rejected' : 'authoring-error';
  const text = unpad(input);
  const [raw, suffix, extra] = text.split(/\/| +/, 3);
  if (raw === undefined || suffix === undefined || extra !== undefined) return { outcome, reason: 'invalid-form' };
  const address = dottedQuad(raw);
  if (!address) return { outcome, reason: 'invalid-address' };

  let length: number;
  // With a slash, only three dots select the mask form. A fraction like /24.5 is an invalid length.
  if (!text.includes('/') || suffix.split('.', 5).length === 4) {
    const mask = dottedQuad(suffix);
    if (!mask) return { outcome, reason: 'invalid-mask' };
    // Count leading ones, then reject any further ones after the first zero.
    length = Math.clz32(~mask.value);
    if (mask.value !== maskForLength(length)) return { outcome, reason: 'noncontiguous-mask' };
  } else {
    length = Number(suffix);
    if (!/^[0-9]+$/.test(suffix) || length > 32) return { outcome, reason: 'invalid-length' };
  }

  const mask = maskForLength(length);
  const first = (address.value & mask) >>> 0;
  const last = first + (maxAddress - mask);
  const network = formatIpv4Address(first) + '/' + length;
  if (mode === 'network' && address.value !== first) return { outcome, reason: 'host-bits-set', containing: network };
  return { ...address, length, mask: formatIpv4Address(mask)!, network, first, last };
}

export function ipv4Contains(prefix: Ipv4Prefix, value: number): boolean {
  return Number.isInteger(value) && prefix.first <= value && value <= prefix.last;
}

export function ipv4Overlaps(a: Ipv4Prefix, b: Ipv4Prefix): boolean {
  return a.first <= b.last && b.first <= a.last;
}
