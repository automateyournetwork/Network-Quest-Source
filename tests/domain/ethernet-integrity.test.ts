// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { CaptureFcs } from '../../src/domain/ethernet-frame';
import { receiveEthernetFrame } from '../../src/domain/ethernet-integrity';
import deck from '../fixtures/spec002/ethernet-octets.json';

function decode(rows: string[]) {
  return Buffer.from(rows.join(' ').replaceAll(' ', ''), 'hex');
}

function capture(id: string) {
  const entry = deck.cases.find(specimen => specimen.id === id);
  if (!entry) throw new Error(`Missing specimen ${id}`);
  return decode(entry.captureHex);
}

function receive(bytes: Uint8Array, status: CaptureFcs) {
  const result = receiveEthernetFrame(bytes, status);
  if (result.kind === 'authoring-error') throw new Error(result.reason);
  return result;
}

describe('DL01 store-and-forward reception', () => {
  it.each(deck.cases)('$id reproduces the reviewed FCS, outcome and events', ({ captureHex, captureFcs, expected }) => {
    if (captureFcs !== 'included' && captureFcs !== 'omitted') throw new Error('Unknown capture format');
    const bytes = decode(captureHex);
    const before = Buffer.from(bytes);
    const result = receive(bytes, captureFcs);
    expect(result.outcome).toBe(expected.outcome);
    expect(result.events).toEqual(deck.outcomes[result.outcome].events);
    expect(result.computedFcs).toEqual(Uint8Array.from(decode([expected.computedFcsHex])));
    expect(result.suppliedFcs).toEqual(expected.suppliedFcsHex === null
      ? null : Uint8Array.from(decode([expected.suppliedFcsHex])));
    expect(result.frame.highlight).toEqual({ label: 'NQ', offset: expected.nqOffset, octets: 2 });
    expect(bytes.subarray(expected.nqOffset, expected.nqOffset + 2).toString('hex')).toBe('4e51');
    expect(bytes).toEqual(before);
  });

  it('checks the supplied slice and keeps the observation after the capture buffer is reused', () => {
    const bytes = new Uint8Array(80).fill(0xa5).subarray(9, 73);
    bytes.set(capture('c02-good'));
    const original = receive(bytes, 'included');
    expect(original.outcome).toBe('accept');
    bytes.fill(0, 60);
    expect(receive(bytes, 'included').outcome).toBe('drop');
    expect(original.suppliedFcs).toEqual(original.computedFcs);
  });

  it.each([0, 1, 2, 3])('detects a change confined to supplied FCS octet %i', index => {
    const bytes = capture('c02-good');
    const offset = bytes.length - 4 + index;
    bytes[offset] = bytes[offset]! ^ 0x01;
    expect(receive(bytes, 'included').outcome).toBe('drop');
  });

  it('can receive a different application letter when its FCS matches', () => {
    const bytes = capture('c02-good');
    bytes[42] = 0x4f;
    const stale = receive(bytes, 'included');
    expect(stale.frame.highlight).toBeNull();
    expect(stale.outcome).toBe('drop');
    const protectedLength = bytes.length - 4;
    bytes.writeUInt32LE(crc32(bytes.subarray(0, protectedLength)), protectedLength);
    expect(receive(bytes, 'included')).toMatchObject({ outcome: 'accept', frame: { highlight: null } });
  });

  it('leaves integrity unobserved for a tagged capture as long as a complete untagged frame', () => {
    const bytes = capture('c02-tagged-stale-fcs').subarray(0, -4);
    expect(bytes.length).toBe(64);
    expect(receive(bytes, 'omitted')).toMatchObject({
      outcome: 'unobserved', suppliedFcs: null, frame: { capturedOctets: 64, protectedOctets: 64 },
    });
  });

  it('returns an authoring error for a truncated or unsupported envelope', () => {
    const bytes = capture('c02-good');
    expect(receiveEthernetFrame(bytes.subarray(0, -1), 'included').kind).toBe('authoring-error');
    bytes.writeUInt16BE(0x86dd, 12);
    expect(receiveEthernetFrame(bytes, 'included').kind).toBe('authoring-error');
  });
});
