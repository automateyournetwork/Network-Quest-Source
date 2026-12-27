// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
  formatIpv6Address, ipv6Contains, ipv6Overlaps, parseIpv6Address, parseIpv6CanonicalReference,
  parseIpv6Prefix, parseScopedIpv6Address,
} from '../../../src/domain/network/ipv6.ts';
import deck from '../../fixtures/spec007/T022/cases.json' with { type: 'json' };

function address(input: unknown) {
  const result = parseIpv6Address(input);
  if (result.outcome !== 'accepted') throw Error(String(input) + ' failed with ' + result.reason);
  return result;
}

function prefix(input: unknown, mode: 'network' | 'interface' = 'network') {
  const result = parseIpv6Prefix(input, mode);
  if (result.outcome !== 'accepted') throw Error(String(input) + ' failed with ' + result.reason);
  return result;
}

describe('NW19 hexadecimal input and RFC 5952 display', () => {
  // A learner can correctly identify a malformed literal. Check the reading independently of that verdict.
  const readings = deck.cases.flatMap(({ id, expected }) => expected.events
    .map((event, index) => ({ id, index, event })).filter(({ event }) => event.type === 'address.read'));

  it('exercises all 58 valid and 10 invalid T022 readings', () => {
    expect(readings).toHaveLength(68);
    expect(readings.filter(({ event }) => 'valid' in event && event.valid)).toHaveLength(58);
  });

  it.each(readings)('reproduces $id event $index', ({ event }) => {
    if (!('text' in event) || typeof event.text !== 'string') throw Error('Missing T022 address input');
    const { text } = event;
    const result = parseIpv6Address(text);
    if (result.outcome !== 'accepted') {
      expect(result.outcome).toBe('rejected');
      expect({ type: 'address.read', text, valid: false, reason: result.reason }).toEqual(event);
      expect(parseIpv6Address(text, 'author')).toEqual({ outcome: 'authoring-error', reason: result.reason });
      return;
    }
    const { hex128, expanded, address: canonical, isCanonical } = result;
    expect({ type: 'address.read', text, valid: true, hex128, expanded, canonical, isCanonical }).toEqual(event);
    expect(result.mixed).toBe(false);
    expect(result.hextets).toEqual(expanded.split(':').map(word => Number.parseInt(word, 16)));
    expect(formatIpv6Address(result.value)).toBe(canonical);
    expect(address(canonical)).toEqual({ ...result, isCanonical: true });
    expect(address(expanded).value).toBe(result.value);
  });

  const equal = deck.cases.filter(row => row.variant === 'equal');
  it.each(equal)('compares $id by value', ({ initial, expected }) => {
    const same = address(initial.left).value === address(initial.right).value;
    expect({ type: 'bits.compared', equal: same }).toEqual(expected.events[2]);
  });

  const render = deck.cases.filter(row => row.initial.prompt === 'exact-canonical');
  it.each(render)('checks $id before judging exact output', ({ initial, action, expected }) => {
    const reference = parseIpv6CanonicalReference(initial.text, initial.referenceHex128);
    if (action.type === 'validate') {
      expect(reference).toEqual({ outcome: expected.outcome, reason: expected.reason });
      return;
    }
    if (reference.outcome !== 'accepted') throw Error(reference.reason);
    const attempt = parseIpv6Address(action.answer);
    const sameBits = attempt.outcome === 'accepted' && attempt.value === reference.value;
    const exact = sameBits && attempt.isCanonical;
    expect({ type: 'spelling.compared', sameBits, exact }).toEqual(expected.events[2]);
    expect(exact).toBe(expected.outcome === 'accepted');
  });

  const modified = deck.cases.filter(row => row.action.type === 'construct');
  it.each(modified)('retains the isolated zero for $id', ({ initial, action, expected }) => {
    const reference = prefix(initial.prefix).first | 0x0200_5eff_fe00_530an;
    expect(formatIpv6Address(reference)).toBe('2001:db8:19:0:200:5eff:fe00:530a');
    const attempt = address(action.address);
    const sameBits = attempt.value === reference;
    const exact = sameBits && attempt.isCanonical;
    expect({ type: 'spelling.compared', sameBits, exact }).toEqual(expected.events[4]);
  });

  const sizes = deck.cases.filter(row => row.action.type === 'count');
  it.each(sizes)('expands the prefix and counts bit patterns for $id', ({ initial, expected }) => {
    const block = prefix(initial.prefix);
    expect(expected.events[1]).toMatchObject({
      type: 'space.shown', expanded: block.expanded + '/' + block.length,
      prefixBits: block.length, iidBits: 128 - block.length, iids: String(block.last - block.first + 1n),
    });
  });

  it('agrees with native URL host rendering on every zero pattern and legal compression of it', () => {
    let compressed = 0;
    for (let mask = 0; mask < 256; mask++) {
      const words = Array.from({ length: 8 }, (_, i) => (mask & (1 << i)) ? 0 : 0xab0 + i);
      const fields = words.map(word => word.toString(16).toUpperCase().padStart(4, '0'));
      const expanded = fields.join(':');
      const canonical = new URL('http://[' + expanded + ']/').hostname.slice(1, -1);
      expect(address(expanded).address).toBe(canonical);
      for (let start = 0; start < 8; start++) {
        for (let stop = start + 1; stop <= 8 && words[stop - 1] === 0; stop++) {
          const text = fields.slice(0, start).join(':') + '::' + fields.slice(stop).join(':');
          const result = address(text);
          expect(result.address).toBe(canonical);
          expect(result.hextets).toEqual(words);
          compressed++;
        }
      }
    }
    expect(compressed).toBe(1793);
  });
});

describe('RFC 4291 literals and separate zone identifiers', () => {
  const { mixed, nextHop } = deck.evidence.parserOnly;
  it.each(mixed)('reads $input without assigning a mixed display grade', ({ input, valid, hexEquivalent }) => {
    const result = parseIpv6Address(input);
    expect(result.outcome).toBe(valid ? 'accepted' : 'rejected');
    if (result.outcome === 'accepted') {
      expect(result.mixed).toBe(true);
      expect(result.value).toBe(address(hexEquivalent).value);
      expect(parseIpv6CanonicalReference(input, result.hex128)).toEqual({
        outcome: 'authoring-error', reason: 'outside-hexadecimal-profile',
      });
    }
  });

  it.each([
    null, '', 1n, 0, {}, ['::1'], 'f'.repeat(1000), '::1 ', ' ::1', '::\n', '::\u00a0', '::１', '::+1',
    '::0x1', '[::1]', '::/0', ':::', '1:::2', '::1:', '1:2:3:4:5:6:7:8::', 'fe80::1%1',
    '192.0.2.1', '::ffff:192.00.2.1', '::ffff: 192.0.2.1', '::ffff:192.0.2.1 ', '::ffff:192.0.2.1\n',
    '::ffff:192.0.2.1:3', '192.0.2.1::', '1:2:3:4:5:192.0.2.1', '::192.0.2.1:198.51.100.7',
  ].map(input => ({ input })))('rejects malformed or non-bare $input without coercion', ({ input }) => {
    const bad = parseIpv6Address(input);
    expect(bad.outcome).toBe('rejected');
    expect(parseIpv6Address(input, 'author')).toEqual({ ...bad, outcome: 'authoring-error' });
  });

  it('allows both extremes of a 32-bit dotted tail', () => {
    expect(address('::0.0.0.0').value).toBe(0n);
    expect(address('ffff:ffff:ffff:ffff:ffff:ffff:255.255.255.255').value).toBe((1n << 128n) - 1n);
  });

  it('keeps the NW22 interface external to a bare next hop', () => {
    const hop = address(nextHop.address);
    expect(hop.value).toBe(address(nextHop.sameBits).value);
    expect(hop.hex128).toBe('fe800000000000000000000000000002');
    expect(hop.address.includes(nextHop.interface)).toBe(nextHop.zoneIsAddressBits);
    expect(parseIpv6Address(nextHop.address + '%' + nextHop.interface).outcome).toBe('rejected');
  });

  const zones = deck.cases.filter(row => row.action.type === 'select-peer');
  it.each(zones)('preserves the optional name or number in $id', ({ action, expected }) => {
    if (typeof action.literal !== 'string') throw Error('Missing T022 scoped literal');
    const scoped = parseScopedIpv6Address(action.literal);
    if (scoped.outcome !== 'accepted') throw Error(scoped.reason);
    const { zone, ...bare } = scoped;
    expect(bare).toEqual(address(action.literal.split('%')[0]));
    expect(zone).toBe(action.literal.split('%')[1] ?? null);
    const names = Object.entries(deck.profiles.island.topology.zoneIndex);
    const port = names.find(([name, index]) => zone === name || zone === String(index))?.[0] ?? null;
    expect({ type: 'zone.resolved', address: bare.address, interface: port, zoneIsAddressBits: false })
      .toEqual(expected.events[0]);
  });

  it.each(['fe80::1%', 'fe80::1%eth0%1', 'fe80::1%eth 0', 'fe80::1%eth0/64', '2001:db8::1%eth0'])(
    'rejects an invalid zone for the NW20 station (%s)', input => {
      expect(parseScopedIpv6Address(input)).toEqual({ outcome: 'rejected', reason: 'invalid-zone' });
      expect(parseScopedIpv6Address(input, 'author')).toEqual({ outcome: 'authoring-error', reason: 'invalid-zone' });
    },
  );
});

describe('IPv6 prefix bounds', () => {
  it('checks /0 through /128 without truncating the top or bottom bit', () => {
    const top = (1n << 128n) - 1n;
    expect(formatIpv6Address(top + 1n)).toBeNull();
    expect(formatIpv6Address(-1n)).toBeNull();
    for (let length = 0; length <= 128; length++) {
      const bits = '1'.repeat(length).padEnd(128, '0');
      const raw = bits.match(/.{16}/g)!.map(word => Number.parseInt(word, 2).toString(16)).join(':');
      const first = BigInt('0b' + bits);
      const block = prefix(raw + '/' + length);
      expect(block).toMatchObject({ first, last: top, length, value: first });
      expect(prefix(block.network)).toMatchObject({ first, last: top, length });
      expect(prefix('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff/' + length, 'interface')).toMatchObject({
        first, last: top, value: top, network: block.network,
      });
      expect(ipv6Contains(block, first - 1n)).toBe(false);
      expect(ipv6Contains(block, first)).toBe(true);
      expect(ipv6Contains(block, top)).toBe(true);
      expect(ipv6Contains(block, top + 1n)).toBe(false);
    }
  });

  it('distinguishes a host, a containing network and an adjacent network without changing them', () => {
    const lab = Object.freeze(prefix('2001:db8:23:64::/96'));
    const host = Object.freeze(prefix('2001:db8:23:64::198.51.100.7/128'));
    const adjacent = Object.freeze(prefix('2001:db8:23:64:0:1::/96'));
    expect(host.network).toBe('2001:db8:23:64::c633:6407/128');
    expect(ipv6Overlaps(lab, host)).toBe(true);
    expect(ipv6Overlaps(host, lab)).toBe(true);
    expect(ipv6Overlaps(lab, adjacent)).toBe(false);
    expect(ipv6Overlaps(adjacent, lab)).toBe(false);
    expect(ipv6Overlaps(prefix('::/0'), lab)).toBe(true);
    expect(ipv6Contains(host, host.first + 1n)).toBe(false);
    expect(parseIpv6Prefix(host.address + '/96', 'network', 'author')).toEqual({
      outcome: 'authoring-error', reason: 'host-bits-set', containing: lab.network,
    });
    expect(parseIpv6Prefix(host.address + '/96')).toEqual({
      outcome: 'rejected', reason: 'host-bits-set', containing: lab.network,
    });
  });

  it.each([null, '::', '::/', '::/-1', '::/129', '::/7.5', '::/1e2', '::/ 64', '::/64/1', '::/64\n', '::g/128'])(
    'rejects malformed prefix %s', input => {
      const bad = parseIpv6Prefix(input);
      expect(bad.outcome).toBe('rejected');
      expect(parseIpv6Prefix(input, 'interface', 'author')).toEqual({ ...bad, outcome: 'authoring-error' });
    },
  );
});
