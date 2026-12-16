// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

export type MacField = 'source' | 'destination';

interface MacAddress {
  readonly canonical: string;
  readonly addressClass: 'individual' | 'multicast' | 'broadcast';
  readonly ulBit: 0 | 1;
}

export type MacReading =
  | (MacAddress & { readonly verdict: 'valid' })
  | (MacAddress & { readonly verdict: 'authoring-error'; readonly reason: 'group-source' })
  | {
    readonly verdict: 'authoring-error';
    readonly reason: 'malformed-address';
    readonly canonical: null;
    readonly addressClass: null;
    readonly ulBit: null;
  };

const notations = [
  /^(?:[0-9a-f]{2}:){5}[0-9a-f]{2}$/i,
  /^(?:[0-9a-f]{2}-){5}[0-9a-f]{2}$/i,
  /^(?:[0-9a-f]{4}\.){2}[0-9a-f]{4}$/i,
];

/** Format exactly one Ethernet address in capture order, retaining leading zeroes. */
export function formatMacAddress(octets: Uint8Array): string | null {
  if (octets.length !== 6) return null;
  return Array.from(octets, byte => byte.toString(16).padStart(2, '0')).join(':');
}

/** DL02 ordinary host-data field. A group source retains its reading for diagnosis. */
export function parseMacAddress(input: unknown, field: MacField): MacReading {
  if (typeof input !== 'string' || !notations.some(notation => notation.test(input))) {
    return { verdict: 'authoring-error', reason: 'malformed-address', canonical: null, addressClass: null, ulBit: null };
  }

  // Each accepted notation supplies exactly six complete hexadecimal pairs.
  const pairs = input.match(/[0-9a-f]{2}/gi)!;
  const octets = Uint8Array.from(pairs, pair => Number.parseInt(pair, 16));
  const canonical = formatMacAddress(octets)!;
  const first = octets[0]!;
  const group = (first & 1) !== 0;
  const ulBit = (first & 2) === 0 ? 0 : 1;
  let addressClass: MacAddress['addressClass'] = 'individual';
  if (canonical === 'ff:ff:ff:ff:ff:ff') addressClass = 'broadcast';
  else if (group) addressClass = 'multicast';

  if (field === 'source' && group) {
    return { verdict: 'authoring-error', reason: 'group-source', canonical, addressClass, ulBit };
  }
  return { verdict: 'valid', canonical, addressClass, ulBit };
}
