// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { formatMacAddress, parseMacAddress } from '../../src/domain/mac-address';
import captures from '../fixtures/spec002/ethernet-octets.json';
import deck from '../fixtures/spec002/mac-learning.json';

describe('DL02 ordinary Ethernet address fields', () => {
  it.each(deck.macCases)('matches the reviewed $id reading', ({ input, field, canonical, addressClass, ulBit, verdict }) => {
    if (field !== 'source' && field !== 'destination') throw new Error('Unknown fixture field');
    const reading = parseMacAddress(input, field);
    expect(reading).toMatchObject({ canonical, addressClass, ulBit, verdict });
    if (verdict === 'authoring-error') {
      expect(reading).toHaveProperty('reason', canonical === null ? 'malformed-address' : 'group-source');
    }
  });

  it.each(captures.cases)('formats the destination and source octets of $id', ({ captureHex }) => {
    const bytes = Buffer.from(captureHex.join(' ').replaceAll(' ', ''), 'hex');
    expect(formatMacAddress(bytes.subarray(0, 6))).toBe(deck.profile.addressLabels.B);
    expect(formatMacAddress(bytes.subarray(6, 12))).toBe(deck.profile.addressLabels.A);
  });

  it.each([0, 5, 7])('rejects a %i-octet slice', length => {
    expect(formatMacAddress(new Uint8Array(length))).toBeNull();
  });

  it.each([
    '', '00005e00530a', '00-00:5e-00-53-0a', '00.00.5e.00.53.0a', '0000.5e.00530a',
    ' 00:00:5e:00:53:0a', '00:00:5e:00:53:0a\n', '００:00:5e:00:53:0a',
    null, 0, ['00', '00', '5e', '00', '53', '0a'],
  ].map(input => ({ input })))('rejects malformed text or a non-string value ($input)', ({ input }) => {
    expect(parseMacAddress(input, 'destination')).toEqual({
      verdict: 'authoring-error', reason: 'malformed-address', canonical: null, addressClass: null, ulBit: null,
    });
  });

  it('retains all six distinct octets in capture order across formats', () => {
    const canonical = '82:03:40:05:af:06';
    expect(formatMacAddress(Uint8Array.of(0x82, 3, 0x40, 5, 0xaf, 6))).toBe(canonical);
    for (const input of [canonical, '82-03-40-05-AF-06', '8203.4005.Af06']) {
      expect(parseMacAddress(input, 'source')).toEqual({ verdict: 'valid', canonical, addressClass: 'individual', ulBit: 1 });
    }
  });

  it('reads both low bits from the first octet and checks all ones for broadcast', () => {
    expect(parseMacAddress('ffff.ffff.fffE', 'destination')).toEqual({
      verdict: 'valid', canonical: 'ff:ff:ff:ff:ff:fe', addressClass: 'multicast', ulBit: 1,
    });
    expect(parseMacAddress('fc-ff-ff-ff-ff-ff', 'source')).toEqual({
      verdict: 'valid', canonical: 'fc:ff:ff:ff:ff:ff', addressClass: 'individual', ulBit: 0,
    });
  });
});
