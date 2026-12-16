// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { viewEthernetFrame } from '../../src/domain/ethernet-frame';
import type { CaptureFcs } from '../../src/domain/ethernet-frame';
import deck from '../fixtures/spec002/ethernet-octets.json';

function decode(rows: string[]) {
  return Buffer.from(rows.join(' ').replaceAll(' ', ''), 'hex');
}

function reference() {
  return decode(deck.cases.find(entry => entry.id === 'c02-good')!.captureHex);
}

function inspect(bytes: Uint8Array, status: CaptureFcs) {
  const view = viewEthernetFrame(bytes, status);
  if (view.kind === 'authoring-error') throw new Error(view.reason);
  return view;
}

describe('DL01 Ethernet II field view', () => {
  it.each(deck.cases)('displays every captured octet of $id at its reviewed boundary', ({ captureHex, captureFcs, expected }) => {
    if (captureFcs !== 'included' && captureFcs !== 'omitted') throw new Error('Unknown capture format');
    const view = inspect(decode(captureHex), captureFcs);
    expect(view).toMatchObject({
      captureFcs, frameOctets: expected.frameOctets, protectedOctets: expected.protectedOctets,
      capturedOctets: expected.capturedOctets, highlight: { label: 'NQ', offset: expected.nqOffset, octets: 2 },
    });

    const tagged = expected.vlanId !== null;
    const ipStart = tagged ? 18 : 14;
    const layout = [
      ['destination', 0, 6, 6], ['source', 6, 6, 6],
      ...(tagged ? [['tpid', 12, 2, 2], ['tci', 14, 2, 2]] : []),
      ['etherType', ipStart - 2, 2, 2], ['ipv4', ipStart, expected.ipv4Octets, expected.ipv4Octets],
      ['padding', ipStart + expected.ipv4Octets, expected.paddingOctets, expected.paddingOctets],
      ['fcs', expected.protectedOctets, 4, captureFcs === 'included' ? 4 : 0],
    ];
    expect(view.fields.map(f => [f.id, f.offset, f.frameOctets, f.capturedOctets])).toEqual(layout);
    expect(view.fields.every(f => f.label.length > 0)).toBe(true);
    const values = Object.fromEntries(view.fields.map(f => [f.id, f.value]));
    expect(values).toMatchObject({
      destination: '00:00:5e:00:53:0b', source: '00:00:5e:00:53:0a', etherType: '08 00',
      fcs: expected.suppliedFcsHex ?? 'Omitted from capture. Integrity unobserved.',
    });
    if (tagged) expect(values).toMatchObject({ tpid: '81 00', tci: '00 14' });
    const displayedBytes = view.fields.filter(f => f.capturedOctets > 0).map(f => f.value.replaceAll(':', ' '));
    expect(displayedBytes.join(' ')).toBe(captureHex.join(' '));
  });

  it('reads MACs and the application prefix from the supplied slice', () => {
    const bytes = new Uint8Array(100).subarray(7, 71);
    bytes.set(reference());
    bytes.set([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02], 0);
    // A second occurrence elsewhere in the packet cannot identify the letter.
    bytes.set([0x50, 0x51, 0x4e, 0x51], 42);
    const before = Uint8Array.from(bytes);
    const view = inspect(bytes, 'included');
    expect(view.fields.slice(0, 2).map(f => f.value)).toEqual(['ff:ff:ff:ff:ff:ff', '02:00:5e:00:53:0a']);
    expect(view.highlight).toBeNull();
    expect(bytes).toEqual(before);
  });

  it('keeps a letter in Ethernet padding outside the application highlight', () => {
    const bytes = reference();
    bytes.writeUInt16BE(28, 16); // Only the fixed IPv4 and UDP headers belong to this packet.
    bytes.writeUInt16BE(8, 38);
    const view = inspect(bytes, 'included');
    expect(view.highlight).toBeNull();
    expect(view.fields.find(f => f.id === 'padding')?.value).toMatch(/^4e 51 /);
  });

  it('uses the instrument declaration for two 64-octet captures with different trailers', () => {
    const tagged = decode(deck.cases.find(entry => entry.id === 'c02-tagged')!.captureHex);
    const withFcs = inspect(reference(), 'included');
    const withoutFcs = inspect(tagged.subarray(0, -4), 'omitted');
    expect(withFcs.capturedOctets).toBe(64);
    expect(withoutFcs).toMatchObject({ capturedOctets: 64, protectedOctets: 64, frameOctets: 68 });
    expect(withFcs.fields.at(-1)).toMatchObject({ offset: 60, capturedOctets: 4, value: 'f2 a2 5e 6b' });
    expect(withoutFcs.fields.at(-1)).toMatchObject({ offset: 64, capturedOctets: 0, value: 'Omitted from capture. Integrity unobserved.' });
  });

  it.each([
    ['group source', 6, 0x01],
    ['unsupported EtherType', 12, 0x86],
    ['unsupported IPv4 header', 14, 0x46],
    ['packet extending into the FCS', 17, 0x30],
    ['packet shorter than its headers', 17, 0x1b],
    ['fragmented datagram', 20, 0x20],
    ['unsupported transport envelope', 23, 0x06],
    ['inconsistent UDP length', 39, 0x13],
  ] as const)('returns an authoring error for %s', (_issue, offset, octet) => {
    const bytes = reference();
    bytes[offset] = octet;
    expect(viewEthernetFrame(bytes, 'included').kind).toBe('authoring-error');
  });

  it('requires an explicit FCS observation and a complete supported capture', () => {
    const bytes = reference();
    expect(viewEthernetFrame(bytes.subarray(0, 60), 'included').kind).toBe('authoring-error');
    expect(viewEthernetFrame(bytes, 'omitted').kind).toBe('authoring-error');
    // @ts-expect-error Exercise the JavaScript boundary for missing instrument metadata.
    expect(viewEthernetFrame(bytes).kind).toBe('authoring-error');
    // @ts-expect-error Authored JSON must be decoded before inspection.
    expect(viewEthernetFrame([], 'included').kind).toBe('authoring-error');
  });
});
