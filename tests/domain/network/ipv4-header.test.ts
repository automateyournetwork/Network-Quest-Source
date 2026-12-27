// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { receiveEthernetFrame } from '../../../src/domain/ethernet-integrity.ts';
import {
  buildIpv4Packet, decrementIpv4Ttl, ipv4FieldOrder, readIpv4Packet, readPosternLetter,
  type Ipv4HeaderView, type Ipv4PacketInput,
} from '../../../src/domain/network/ipv4-header.ts';
import letter from '../../../docs/evidence/spec002/T100/letter.json' with { type: 'json' };
import deck from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };

const { frames, headers, udp } = deck.evidence;
const { messenger, ingress } = deck.profiles.postern.topology;
const octets = (hex: string) => Uint8Array.from(hex.split(' '), byte => Number.parseInt(byte, 16));

/** Obtain the exact IP field with its original nonzero byte offset, excluding pad and trailer. */
function datagram(name: keyof typeof frames) {
  const capture = octets(frames[name]);
  const reception = receiveEthernetFrame(capture, 'included', 'quay');
  if (reception.kind !== 'reception' || reception.outcome !== 'accept') throw Error('Unexpected link result for ' + name);
  const field = reception.frame.fields.find(part => part.id === 'ipv4')!;
  return capture.subarray(field.offset, field.offset + field.capturedOctets);
}

function expectHeader(view: Ipv4HeaderView, name: keyof typeof headers) {
  expect(ipv4FieldOrder).toEqual(deck.evidence.fieldOrder);
  const fields = ipv4FieldOrder.map(field => view.header[field]);
  expect({ fields, headerHex: view.headerHex, verify: view.verify }).toEqual(headers[name]);
  expect(view.computed).toBe(view.header.checksum);
}

describe('NW01 ordered IPv4 evidence', () => {
  it('preserves the C12 arrival and recomputes the one-hop departure', () => {
    expect(frames.arrival).toEqual(letter.frame);
    const input = datagram('arrival');
    const arrival = readPosternLetter(input, 30);
    if (arrival.outcome !== 'accepted') throw Error(arrival.reason);
    expectHeader(arrival, 'arrival');
    expect(arrival.header.checksum).toBe(letter.headerChecksum);
    expect(arrival.payload).toHaveLength(udp.lengthBytes);
    const body = new DataView(arrival.payload.buffer, arrival.payload.byteOffset);
    expect([0, 2, 4, 6].map(offset => body.getUint16(offset))).toEqual([
      udp.sourcePort, udp.destinationPort, udp.lengthBytes, Number.parseInt(udp.checksum, 16),
    ]);
    expect(arrival.payload.subarray(8)).toEqual(octets(udp.payloadHex));
    const after = decrementIpv4Ttl(arrival.bytes);
    if (after.outcome !== 'accepted') throw Error(after.reason);
    expectHeader(after, 'departure');
    expect(after.bytes).toEqual(datagram('departure'));
    expect(after.payload).toEqual(arrival.payload);
    expect(after.bytes).toHaveLength(30);
    expect(after.bytes.reduce<number[]>((differences, byte, i) =>
      byte === input[i] ? differences : [...differences, i], [])).toEqual([8, 10]);
    expect(readIpv4Packet(after.bytes, 'wire')).toEqual(after);
    const step = deck.cases.find(card => card.id === 'NW01.ttl-kept')!.action.steps!.at(-1)!;
    expect(after.header.ttl).not.toBe(step.prediction!.ttl);
    after.payload.fill(0);
    input.fill(0);
    expect(arrival.bytes).toEqual(datagram('arrival'));
  });

  it('keeps delivery to the on-link host at TTL 64 without a transit step', () => {
    const { initial } = deck.cases.find(card => card.id === 'NW01.on-link')!;
    const input = octets(initial.ipHex!);
    expect(input).toEqual(datagram('onLink'));
    const local = readIpv4Packet(input, 'wire');
    if (local.outcome !== 'accepted') throw Error(local.reason);
    expectHeader(local, 'onLink');
    expect(local.header.destination).toEqual(initial.destination);
    expect(buildIpv4Packet({
      source: messenger.ip, destination: initial.destination!, identification: 1, ttl: 64, protocol: 17,
      payload: datagram('arrival').subarray(20),
    })).toEqual(local);
  });

  it('expires after validation, exposing a header alone and preserving the TTL-1 quote', () => {
    const arrival = readIpv4Packet(datagram('ttl1'), 'wire');
    if (arrival.outcome !== 'accepted') throw Error(arrival.reason);
    expectHeader(arrival, 'ttl1');
    const result = decrementIpv4Ttl(arrival.bytes);
    if (result.outcome !== 'drop') throw Error('Expected TTL expiry');
    expect(result.reason).toBe(deck.cases.find(card => card.id === 'NW01.ttl-one')!.expected.residual.drop);
    expectHeader(result.expired, 'expired');
    expect(Object.keys(result)).toEqual(['outcome', 'reason', 'expired']);
    expect(result.expired).not.toHaveProperty('bytes');
    expect(result.expired).not.toHaveProperty('payload');
    expect(arrival.bytes).toEqual(datagram('ttl1'));
    const zero = Uint8Array.from([...octets(result.expired.headerHex), ...arrival.payload]);
    expect(readIpv4Packet(zero, 'wire')).toEqual({ outcome: 'drop', reason: 'ttl-expired' });
    expect(decrementIpv4Ttl(zero).outcome).toBe('authoring-error');
  });

  it('can wrap the independent Time Exceeded body without widening the earlier UDP link validator', () => {
    const frame = octets(frames.timeExceeded);
    expect(receiveEthernetFrame(frame, 'included', 'quay').kind).toBe('authoring-error');
    const payload = frame.subarray(14 + 20, -4);
    expect(payload.subarray(8)).toEqual(datagram('ttl1'));
    const { ttl, identification, dscp, ecn, flags, options } = deck.profiles.postern.icmp;
    const reply = buildIpv4Packet({ source: ingress.ip, destination: messenger.ip, ttl, protocol: 1,
      identification, dscp, ecn, flags, options, payload });
    if (reply.outcome !== 'accepted') throw Error(reply.reason);
    expect(reply.bytes).toEqual(frame.subarray(14, -4));
    expect(reply).toEqual(readIpv4Packet(reply.bytes, 'wire'));
    expect(reply.header).toMatchObject({ checksum: 'f6a0', totalLength: 58 });
  });
});

describe('NW01 authored profiles and declared wire faults', () => {
  it('keeps FCS reception separate from the deliberate checksum error', () => {
    expect(receiveEthernetFrame(octets(frames.badFcs), 'included')).toMatchObject({ outcome: 'drop' });
    const bad = datagram('badChecksum');
    const { expected } = deck.cases.find(card => card.id === 'NW01.corrupt-header')!;
    const { outcome, ...diagnosis } = readIpv4Packet(bad, 'wire');
    expect(outcome).toBe('drop');
    expect({ type: 'ipv4.discarded', observer: 'Gary', ...diagnosis }).toEqual(expected.events.at(-1));
    for (const reading of [readIpv4Packet(bad), readPosternLetter(bad, 30), decrementIpv4Ttl(bad)]) {
      expect(reading).toEqual({ outcome: 'authoring-error', reason: 'invalid-ipv4-checksum', recoverable: true });
    }
  });

  it.each(['length-conflict', 'historical-40'])('refuses the unsupported %s example before a trial', id => {
    const { initial, expected } = deck.cases.find(card => card.id === 'NW01.' + id)!;
    const input = datagram(initial.frameRef as keyof typeof frames);
    expect(readIpv4Packet(input, 'wire').outcome).toBe('accepted');
    const { outcome, ...diagnosis } = readPosternLetter(input, initial.declaredIpBytes!);
    expect(outcome).toBe(expected.outcome);
    expect({ type: 'fixture.refused', ...diagnosis }).toEqual(expected.events[0]);
  });

  it('does not count Ethernet padding as IP or silently ignore trailing octets', () => {
    const padded = octets(frames.arrival).subarray(14, -4);
    const guess = deck.cases.find(card => card.id === 'NW01.padding-in-ip')!.action.prediction!;
    expect(padded.length).toBe(guess.totalLength);
    for (const mode of ['wire', 'author'] as const) {
      expect(readIpv4Packet(padded, mode)).toEqual({
        outcome: 'authoring-error', reason: 'declared-ip-length-conflicts-with-header', recoverable: true,
      });
    }
  });

  it('recognizes a payload-only change despite a valid IPv4 header checksum', () => {
    const input = datagram('arrival');
    input[29] = 0;
    expect(readIpv4Packet(input, 'wire').outcome).toBe('accepted');
    expect(readPosternLetter(input, 30)).toEqual({
      outcome: 'authoring-error', reason: 'wrong-c12-datagram', recoverable: true,
    });
  });

  it.each([
    [0, 0x65, 'invalid-ipv4-version'], [0, 0x44, 'invalid-ipv4-ihl'],
    [3, 19, 'invalid-ipv4-length'], [3, 31, 'invalid-ipv4-length'],
  ] as const)('reports wire damage at byte %i set to %i only in a declared observation', (offset, value, reason) => {
    const bytes = datagram('arrival');
    bytes[offset] = value;
    expect(readIpv4Packet(bytes, 'wire')).toEqual({ outcome: 'drop', reason });
    expect(readIpv4Packet(bytes)).toEqual({ outcome: 'authoring-error', reason, recoverable: true });
  });

  it('keeps short, ill-typed or unsupported inputs out of transit', () => {
    for (let length = 0; length < 30; length++) {
      const bytes = datagram('arrival').subarray(0, length);
      expect(readIpv4Packet(bytes, 'wire')).toEqual({ outcome: 'drop', reason: 'invalid-ipv4-length' });
      expect(decrementIpv4Ttl(bytes).outcome).toBe('authoring-error');
    }
    expect(readIpv4Packet([] as unknown as Uint8Array, 'wire').outcome).toBe('authoring-error');
    expect(readIpv4Packet(datagram('arrival'), 'other' as 'wire').outcome).toBe('authoring-error');
    for (const [offset, value] of [[0, 0x46], [6, 0x80], [6, 0x20], [7, 1]] as const) {
      const bytes = datagram('arrival');
      bytes[offset] = value;
      expect(readIpv4Packet(bytes, 'wire').outcome).toBe('authoring-error');
    }
  });
});

describe('IPv4 word and length boundaries', () => {
  const input: Ipv4PacketInput = Object.freeze({
    source: messenger.ip, destination: letter.remoteIp, identification: 1, ttl: 64, protocol: 17,
    payload: datagram('arrival').subarray(20),
  });

  it('uses RFC 1624 equation 3 at positive zero and on the following decrement', () => {
    // ID 8f75 makes the TTL-63 header sum (excluding checksum) a positive multiple of ffff.
    const bytes = datagram('arrival');
    bytes.set([0x8f, 0x75], 4);
    bytes.set([0xfe, 0xff], 10);
    const zero = decrementIpv4Ttl(bytes);
    if (zero.outcome !== 'accepted') throw Error(zero.reason);
    expect(zero.header.checksum).toBe('0000');
    expect(zero).toMatchObject({ computed: '0000', verify: '0000' });
    expect(zero.bytes.subarray(10, 12)).toEqual(Uint8Array.of(0, 0));
    expect(zero).toEqual(buildIpv4Packet({ ...input, identification: 0x8f75, ttl: 63 }));
    expect(decrementIpv4Ttl(zero.bytes)).toMatchObject({
      header: { ttl: 62, checksum: '0100' }, computed: '0100', verify: '0000',
    });
  });

  it('preserves DF, DSCP, ECN, protocol and a maximum odd-length body with trailing zeroes', () => {
    const payload = new Uint8Array(65535 - 20);
    payload.set([0x4e, 0x51], payload.length - 4);
    const fields = { ttl: 255, identification: 65535, protocol: 255, flags: 2, dscp: 63, ecn: 3 };
    const built = buildIpv4Packet({ ...input, ...fields, payload });
    if (built.outcome !== 'accepted') throw Error(built.reason);
    expect(built.header).toMatchObject({ ...fields, totalLength: 65535, fragmentOffset: 0 });
    expect(built.bytes.subarray(0, 10)).toEqual(octets('45 ff ff ff ff ff 40 00 ff ff'));
    const result = decrementIpv4Ttl(built.bytes);
    if (result.outcome !== 'accepted') throw Error(result.reason);
    expect(result.header).toMatchObject({ ...fields, ttl: 254 });
    expect(result.payload).toHaveLength(payload.length);
    expect(result.payload.every((byte, i) => byte === payload[i])).toBe(true);
    payload.fill(0);
    expect(built.payload.subarray(-4)).toEqual(octets('4e 51 00 00'));
  });

  it.each([
    { identification: 65536 }, { ttl: 0 }, { ttl: 256 }, { ttl: 1.1 }, { dscp: 64 }, { ecn: -1 },
    { flags: 1 }, { flags: 4 }, { protocol: 256 }, { source: '192.0.2.256' }, { destination: '::1' },
    { payload: new Uint8Array(65536 - 20) }, { options: [1, 1, 1, 0] }, { fragmentOffset: 1 }, { totalLength: 46 },
  ])('rejects invalid or unsupported authored fields (#$#) before writing', patch => {
    expect(buildIpv4Packet({ ...input, ...patch })).toMatchObject({ outcome: 'authoring-error', recoverable: true });
  });
});
