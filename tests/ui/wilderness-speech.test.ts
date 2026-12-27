// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { addressGroups } from '../../src/ui/wilderness/address-groups.ts';
import { addressReading } from '../../src/ui/wilderness/console.ts';
import deck from '../fixtures/spec007/T023/cases.json' with { type: 'json' };

describe('EW-ACCESS · the Hall and the lanterns', () => {
  it.each([
    ['0.0.0.0/0', 'IPv4 octets · 0, 0, 0, 0 · prefix length 0'],
    ['198.51.100.0/25', 'IPv4 octets · 198, 51, 100, 0 · prefix length 25'],
    ['203.0.113.6', 'IPv4 octets · 203, 0, 113, 6'],
    ['203.0.113.6/32', 'IPv4 octets · 203, 0, 113, 6 · prefix length 32'],
    ['33:33:ff:cd:12:34', 'MAC bytes · 3 3, 3 3, f f, c d, 1 2, 3 4'],
    ['ff:ff:ff:ff:ff:ff', 'MAC bytes · f f, f f, f f, f f, f f, f f'],
  ])('distinguishes octets and link bytes in %s', (text, spoken) => {
    expect(addressGroups(text)).toEqual({ spoken });
    expect(addressReading(text)).toBe(spoken);
  });

  it.each([
    ['::', '0000:0000:0000:0000:0000:0000:0000:0000', ''],
    ['::/0', '0000:0000:0000:0000:0000:0000:0000:0000', '0'],
    ['::1/128', '0000:0000:0000:0000:0000:0000:0000:0001', '128'],
    ['2001:db8:21::/64', '2001:0db8:0021:0000:0000:0000:0000:0000', '64'],
    ['2001:db8:21::abcd:1234', '2001:0db8:0021:0000:0000:0000:abcd:1234', ''],
    ['ff02::1:ff00:0/104', 'ff02:0000:0000:0000:0000:0001:ff00:0000', '104'],
    ['ff02::1:ffcd:1234', 'ff02:0000:0000:0000:0000:0001:ffcd:1234', ''],
    ['FF02:0000:0000:0000:0000:0001:FFCD:1234', 'ff02:0000:0000:0000:0000:0001:ffcd:1234', ''],
    ['1:2:3:4:5:6::8', '0001:0002:0003:0004:0005:0006:0000:0008', ''],
  ])('spells all eight groups and retains the length in %s', (text, full, length) => {
    const expected = full.split(':').map(word => [...word].join(' ')).join(', ');
    const spoken = 'IPv6 hextets · ' + expected + (length ? ' · prefix length ' + length : '');
    const expanded = full + (length ? '/' + length : '');
    expect(addressGroups(text)).toEqual({ spoken, expanded });
    expect(addressGroups(expanded)).toEqual({ spoken, expanded });
    expect(addressReading(text)).toBe(full + '\n' + spoken);
  });

  it('preserves the 128-bit source and destination of each reviewed IPv6 capture, including DAD', () => {
    let count = 0;
    for (const frame of Object.values(deck.evidence.frames)) {
      if (!('ipv6' in frame)) continue;
      // Header offsets in the frozen Ethernet II frame. The fixture uses no VLAN tag.
      const bytes = frame.frameHex.replaceAll(' ', '');
      for (const [literal, offset] of [[frame.ipv6.src, 22], [frame.ipv6.dst, 38]] as const) {
        const groups = addressGroups(literal);
        const octets = bytes.slice(offset * 2, (offset + 16) * 2);
        expect(groups?.expanded?.replaceAll(':', '')).toBe(octets);
        const spoken = groups!.spoken.slice('IPv6 hextets · '.length).split(', ');
        expect(spoken).toHaveLength(8);
        for (const group of spoken) expect(group).toMatch(/^[0-9a-f]( [0-9a-f]){3}$/);
        expect(spoken.join('').replaceAll(' ', '')).toBe(octets);
        count++;
      }
    }
    expect(count).toBe(50);
  });

  it.each(['', '01.0.0.1', '256.0.0.1', '198.51.100.0/33', '::/129', '::/64/1', '::/', '::/x',
    '2001:db8::1::2', '2001:db8:21', '33:33', 'Gi0/1', '0x0806', 'Step 1', 'No match'])(
    'leaves non-address or malformed text %s alone', text => expect(addressGroups(text)).toBeNull());
});
