// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import deck from '../fixtures/spec002/ethernet-octets.json';

function octets(rows: string[]) {
  const hex = rows.join(' ');
  expect(hex).toMatch(/^[\da-f]{2}(?: [\da-f]{2})*$/);
  return Buffer.from(hex.replaceAll(' ', ''), 'hex');
}

// Independent of the library CRC and the game. Bit zero of each protected octet enters first.
function bitwiseCrc32(body: Buffer) {
  let remainder = 0xffffffff;
  for (const octet of body) {
    remainder ^= octet;
    for (let bit = 0; bit < 8; bit++) {
      const polynomial = (remainder & 1) === 1 ? 0xedb88320 : 0;
      remainder = (remainder >>> 1) ^ polynomial;
    }
  }
  return ~remainder >>> 0;
}

function capture(id: string) {
  const specimen = deck.cases.find(entry => entry.id === id);
  if (!specimen) throw new Error(`Missing capture ${id}`);
  return octets(specimen.captureHex);
}

describe('T006 authored Ethernet II octets', () => {
  it.each(deck.cases)('$id matches the field counts, both FCS calculations and the integrity outcome', ({ captureHex, captureFcs, expected }) => {
    const bytes = octets(captureHex);
    const tagged = bytes.readUInt16BE(12) === 0x8100;
    const ipStart = tagged ? 18 : 14;
    const ipLength = bytes.readUInt16BE(ipStart + 2);
    const ipEnd = ipStart + ipLength;
    expect(bytes.subarray(0, 12).toString('hex')).toBe('00005e00530b00005e00530a');
    expect(tagged ? bytes.readUInt16BE(14) : null).toBe(expected.vlanId); // PCP and DEI are zero here.
    expect(bytes.readUInt16BE(ipStart - 2)).toBe(0x0800);
    expect(bytes[ipStart]).toBe(0x45);
    expect(bytes[ipStart + 9]).toBe(17);
    expect(ipLength).toBe(expected.ipv4Octets);
    expect(ipLength).toBeLessThanOrEqual(deck.initialState.mtuOctets);
    expect(bytes.readUInt16BE(ipStart + 20 + 4)).toBe(ipLength - 20); // UDP length
    expect(ipStart + 20 + 8).toBe(expected.nqOffset);
    expect(bytes.subarray(expected.nqOffset, expected.nqOffset + 2).toString('hex')).toBe('4e51');

    expect(['included', 'omitted']).toContain(captureFcs);
    const capturedFcsOctets = captureFcs === 'included' ? 4 : 0;
    const body = bytes.subarray(0, bytes.length - capturedFcsOctets);
    expect(bytes.length).toBe(expected.capturedOctets);
    expect(body.length).toBe(expected.protectedOctets);
    expect(body.length - ipEnd).toBe(expected.paddingOctets);
    expect(body.length + 4).toBe(expected.frameOctets);

    const checksum = bitwiseCrc32(body);
    expect(checksum).toBe(crc32(body));
    const computedFcs = Buffer.alloc(4);
    computedFcs.writeUInt32LE(checksum);
    expect(octets([expected.computedFcsHex])).toEqual(computedFcs);
    if (captureFcs === 'omitted') {
      expect(expected.suppliedFcsHex).toBeNull();
      expect(expected.outcome).toBe('unobserved');
    } else {
      const supplied = bytes.subarray(body.length);
      expect(expected.suppliedFcsHex?.replaceAll(' ', '')).toBe(supplied.toString('hex'));
      expect(expected.outcome).toBe(supplied.equals(computedFcs) ? 'accept' : 'drop');
    }
  });

  it('preserves the complete plan vector, changes only pad octet 59 in its twin and strips only the trailer in the omitted view', () => {
    const reference = octets([
      '00 00 5e 00 53 0b 00 00 5e 00 53 0a 08 00',
      '45 00 00 28 00 01 00 00 40 11 f6 a5 c0 00 02 0a c0 00 02 14',
      '9c 40 9c 41 00 14 00 00 4e 51 2d 49 52 4f 4e 2d 43 49 54 59',
      '00 00 00 00 00 00 f2 a2 5e 6b',
    ]);
    expect(capture('c02-good')).toEqual(reference);
    expect(capture('c02-fcs-omitted')).toEqual(reference.subarray(0, 60));
    const twin = Buffer.from(reference);
    twin[59] = 1;
    expect(capture('c02-corrupt-pad')).toEqual(twin);
    expect(crc32(twin.subarray(0, 60))).toBe(0x1c599264);
  });

  it.each([
    ['c02-good', 'c02-tagged', 64, 68],
    ['c02-mtu', 'c02-mtu-tagged', 1518, 1522],
  ] as const)('preserves the packet and pad when inserting the VID 20 tag into %s', (plainId, taggedId, plainSize, taggedSize) => {
    const plain = capture(plainId);
    const tagged = capture(taggedId);
    expect(plain.length).toBe(plainSize);
    expect(tagged.length).toBe(taggedSize);
    expect(tagged.subarray(0, -4)).toEqual(Buffer.concat([
      plain.subarray(0, 12), octets(['81 00 00 14']), plain.subarray(12, -4),
    ]));
    expect(tagged.subarray(-4)).not.toEqual(plain.subarray(-4));
  });

  it('detects a pre-tag FCS reused on the tagged body', () => {
    expect(capture('c02-tagged-stale-fcs')).toEqual(Buffer.concat([
      capture('c02-tagged').subarray(0, -4), capture('c02-good').subarray(-4),
    ]));
  });

  it('counts a minimum-size untagged frame with zero pad independently of the padded letter', () => {
    const bytes = capture('c02-pad-boundary');
    expect(bytes.readUInt16BE(16)).toBe(46);
    expect(bytes.length).toBe(6 + 6 + 2 + 46 + 4);
  });
});
