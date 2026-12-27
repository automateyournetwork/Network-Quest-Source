// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
  formatIpv4Address, ipv4Contains, ipv4Overlaps, parseIpv4Address, parseIpv4Prefix,
} from '../../../src/domain/network/ipv4.ts';
import deck from '../../fixtures/spec007/T009/cases.json' with { type: 'json' };

function prefix(text: string, mode: 'network' | 'interface' = 'network') {
  const result = parseIpv4Prefix(text, mode);
  if (result.outcome !== 'accepted') throw Error(text + ' failed with ' + result.reason);
  return result;
}

describe('NW02 IPv4 entry', () => {
  const entries = deck.cases.filter(card => card.profile === 'input');
  it.each(entries)('matches the reviewed $id reading and equivalents', ({ initial, action, expected }) => {
    const mode = initial.mode;
    if (mode !== 'address' && mode !== 'network' && mode !== 'interface') throw Error('Unknown input mode');
    const result = mode === 'address' ? parseIpv4Address(action.text) : parseIpv4Prefix(action.text, mode);
    expect(result.outcome).toBe(expected.outcome);
    if (result.outcome !== 'accepted') {
      const { outcome, ...diagnostic } = result;
      expect(outcome).toBe('rejected');
      expect({ type: 'submission.rejected', field: 'text', ...diagnostic }).toEqual(expected.events[0]);
      return;
    }
    expect(formatIpv4Address(result.value)).toBe(result.address);
    if (mode === 'address') {
      const { address, octets } = result;
      expect({ type: 'address.normalized', address, octets }).toEqual(expected.events[0]);
      expect(result).not.toHaveProperty('length');
      return;
    }
    if (!('length' in result && 'mask' in result && 'network' in result)) throw Error('Missing prefix fields');
    const { address, length, mask, network } = result;
    expect({ type: 'prefix.normalized', address, length, mask, network }).toEqual(expected.events[0]);
    const forms = [address + '/' + length, address + ' ' + mask, address + '/' + mask];
    expect([{ forms }]).toEqual(expected.alternatives);
    for (const form of forms) expect(parseIpv4Prefix(form, mode)).toEqual(result);
  });

  it('distinguishes an invalid authored parent from the same submitted answer', () => {
    const { initial, expected } = deck.cases.find(card => card.id === 'NW02.author.mask')!;
    const text = initial.definition!.parents![0];
    const { reason } = expected;
    expect(parseIpv4Prefix(text, 'network', 'author')).toEqual({ outcome: expected.outcome, reason });
    expect(parseIpv4Prefix(text)).toEqual({ outcome: 'rejected', reason });
    expect(parseIpv4Prefix('10.20.0.100/26', 'network', 'author')).toEqual({
      outcome: 'authoring-error', reason: 'host-bits-set', containing: '10.20.0.64/26',
    });
  });

  it('refuses unsupported modes and preserves malformed input without string coercion', () => {
    const input = Object.freeze(['192.0.2.0/24']);
    const invalid = { outcome: 'authoring-error', reason: 'invalid-form' };
    expect(parseIpv4Prefix(input, 'network', 'author')).toEqual(invalid);
    expect(parseIpv4Prefix(input)).toEqual({ outcome: 'rejected', reason: 'invalid-form' });
    // Simulate a bad mode in an untyped definition.
    expect(parseIpv4Prefix(input[0], 'unsupported' as 'network')).toEqual(invalid);
    expect(input).toEqual(['192.0.2.0/24']);
  });

  it.each([
    null, 0, 0xffff_ffff, ['192.0.2.31'], {}, '', '   ', '\t10.0.0.1', '10.0.0.1\n', '10.0.0.1\u00a0',
    '10.0.0.1/32', '10.0.0.01', '10. 0.0.1', '１０.０.０.１', '0x0a.0.0.1', '1e1.0.0.1', '-0.0.0.1',
    '10.0.+0.1', '10.0.0.1.', '::ffff:192.0.2.7',
  ].map(input => ({ input })))('rejects coercion or non-decimal address syntax ($input)', ({ input }) => {
    expect(parseIpv4Address(input)).toEqual({ outcome: 'rejected', reason: 'invalid-address' });
    expect(parseIpv4Address(input, 'author')).toEqual({ outcome: 'authoring-error', reason: 'invalid-address' });
  });

  it.each([
    ['10.0.0.0 /8', 'invalid-form'], ['10.0.0.0/8 255.0.0.0', 'invalid-form'],
    ['10.0.0.0/', 'invalid-length'], ['10.0.0.0/8\n', 'invalid-length'], ['10.0.0.0/0x08', 'invalid-length'],
    ['10.0.0.0 8', 'invalid-mask'], ['10.0.0.0/255.00.0.0', 'invalid-mask'],
    ['10.0.0.0/0.255.255.255', 'noncontiguous-mask'], ['10.0.0.0/255.254.0.1', 'noncontiguous-mask'],
  ])('reports the input fault for %s', (text, reason) => {
    expect(parseIpv4Prefix(text)).toEqual({ outcome: 'rejected', reason });
  });

  it('accepts ASCII spaces around entries and between an address and its dotted mask', () => {
    expect(parseIpv4Prefix('   10.0.0.0   255.0.0.0   ')).toEqual(prefix('10.0.0.0/8'));
    expect(parseIpv4Prefix(' 10.0.0.0/08 ')).toEqual(prefix('10.0.0.0/8'));
  });
});

describe('unsigned IPv4 values and prefix bounds', () => {
  it.each([
    [0, '0.0.0.0'], [1, '0.0.0.1'], [0x7fff_ffff, '127.255.255.255'], [0x8000_0000, '128.0.0.0'],
    [0xc000_021f, '192.0.2.31'], [0xc633_6407, '198.51.100.7'], [0xffff_ffff, '255.255.255.255'],
  ] as const)('round-trips %i in network byte order', (value, address) => {
    expect(formatIpv4Address(value)).toBe(address);
    expect(parseIpv4Address(address)).toEqual({ outcome: 'accepted', address, octets: address.split('.').map(Number), value });
  });

  it.each([-1, 2 ** 32, 3.5, NaN, Infinity])('does not wrap %s into the default route', value => {
    expect(formatIpv4Address(value)).toBeNull();
    expect(ipv4Contains(prefix('0.0.0.0/0'), value)).toBe(false);
  });

  it.each(Array.from({ length: 33 }, (_, n) => n))('checks every notation and the top block for /%i', length => {
    const bits = '1'.repeat(length).padEnd(32, '0');
    const mask = bits.match(/.{8}/g)!.map(byte => Number.parseInt(byte, 2)).join('.');
    const first = Number.parseInt(bits, 2);
    const last = 0xffff_ffff;
    const network = mask + '/' + length;
    const block = prefix(network);
    expect(block).toMatchObject({ network, mask, length, first, last, value: first });
    expect(prefix(mask + ' ' + mask)).toEqual(block);
    expect(prefix(mask + '/' + mask)).toEqual(block);
    expect(prefix('255.255.255.255/' + length, 'interface')).toMatchObject({ network, first, last, value: last });
    expect(ipv4Contains(block, first - 1)).toBe(false);
    expect(ipv4Contains(block, first)).toBe(true);
    expect(ipv4Contains(block, last)).toBe(true);
    expect(ipv4Contains(block, last + 1)).toBe(false);
  });

  it('distinguishes adjacent blocks from nested or identical ones without changing a reading', () => {
    const lower = Object.freeze(prefix('198.51.100.7/25', 'interface'));
    const upper = Object.freeze(prefix('198.51.100.128/25'));
    const link = Object.freeze(prefix('198.51.100.126/31'));
    const host = Object.freeze(prefix('198.51.100.127/32'));
    expect(ipv4Overlaps(lower, upper)).toBe(false);
    expect(ipv4Overlaps(upper, lower)).toBe(false);
    expect(ipv4Overlaps(lower, link)).toBe(true);
    expect(ipv4Overlaps(link, lower)).toBe(true);
    expect(ipv4Overlaps(link, host)).toBe(true);
    expect(ipv4Overlaps(host, host)).toBe(true);
    expect(ipv4Overlaps(host, upper)).toBe(false);
    expect(ipv4Overlaps(prefix('0.0.0.0/0'), upper)).toBe(true);
    expect(ipv4Contains(lower, host.value)).toBe(true);
    expect(ipv4Contains(lower, upper.first)).toBe(false);
    expect(ipv4Contains(upper, lower.value)).toBe(false);
  });
});
