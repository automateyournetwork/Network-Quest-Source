// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
  buildIpv6Packet, decrementIpv6HopLimit, ipv6FieldOrder, readIpv6Packet, type Ipv6PacketInput,
} from '../../../src/domain/network/ipv6-header.ts';
import lanterns from '../../fixtures/spec007/T023/cases.json' with { type: 'json' };
import deck from '../../fixtures/spec007/T024/cases.json' with { type: 'json' };

const { inputsHex, resultsHex, topology } = deck.profiles.mtu;
const images = { ...inputsHex, ...resultsHex };
const octets = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));
const image = (name: keyof typeof images) => octets(images[name]);
const card = (id: string) => deck.cases.find(row => row.id === 'NW22.mtu.' + id)!;

function read(bytes: Uint8Array) {
  const packet = readIpv6Packet(bytes, 'wire');
  if (packet.outcome !== 'accepted') throw Error(packet.reason);
  return packet;
}

describe('NW22 fixed header and bounded inspection', () => {
  it.each(Object.entries(images))('reads and originates the complete %s image', (name, hex) => {
    const bytes = octets(hex);
    const packet = read(bytes);
    const { header, payload, chain } = packet;
    expect(Object.keys(header)).toEqual(ipv6FieldOrder);
    expect(packet.headerHex.replaceAll(' ', '')).toEqual(hex.slice(0, 80));
    expect(header.payloadBytes).toBe(bytes.length - 40);
    expect(payload).toEqual(bytes.subarray(40));
    expect(chain.reduce((start, part) => {
      expect(part.offset).toBe(start);
      return start + part.bytes;
    }, 0)).toBe(bytes.length);
    const { S, west, D } = topology.addresses;
    if (['ptb', 'timeup', 'low'].includes(name)) {
      expect(ipv6FieldOrder.map(key => header[key])).toEqual([6, 0, 0, 1240, 58, 64, west, S]);
      expect(payload.subarray(8)).toEqual(image(name === 'timeup' ? 'expired' : 'large').subarray(0, 1232));
    } else {
      expect(header).toMatchObject({ version: 6, trafficClass: 42, flowLabel: 0x12345, source: S, destination: D });
    }
    expect(buildIpv6Packet({ ...header, payload })).toEqual(packet);
    bytes.fill(0);
    expect(packet.bytes).toEqual(octets(hex));
  });

  it('matches each ordered header and transit event, including both application splits', () => {
    const observed = new Set<string>();
    for (const row of deck.cases.filter(row => row.profile === 'mtu')) {
      const events = row.expected.events;
      for (const [i, event] of events.entries()) {
        if (event.type !== 'link.received' || !('packet' in event)) continue;
        const name = event.packet as keyof typeof inputsHex;
        observed.add(name);
        const input = image(name);
        const { header } = read(input);
        expect({ type: 'ipv6.checked', ...header }).toEqual(events[i + 3]);
        const next = decrementIpv6HopLimit(input);
        if (next.outcome === 'authoring-error') throw Error(next.reason);
        const after = next.outcome === 'drop' ? next.expired.header.hopLimit : next.header.hopLimit;
        expect({ type: 'hop.decrement', before: header.hopLimit, after }).toEqual(events[i + 8]);
        if (next.outcome === 'drop') {
          expect({ type: 'packet.dropped', reason: next.reason }).toEqual(events[i + 9]);
          expect(next).not.toHaveProperty('bytes');
          expect(next.expired).not.toHaveProperty('payload');
          expect(next.expired.headerHex.split(' ')[7]).toBe('00');
        } else if (name === 'large') {
          expect(next.bytes.length).toBe(topology.links['east-D'] + 1);
          expect(next.fragment).toBeNull();
          expect(next.bytes.subarray(8)).toEqual(input.subarray(8));
        } else {
          expect(next.bytes).toEqual(image((name + 'Out') as keyof typeof resultsHex));
          expect(read(next.bytes)).toEqual(next);
        }
        expect(input).toEqual(image(name));
      }
    }
    expect(observed).toEqual(new Set(Object.keys(inputsHex)));
    expect(card('router').expected.events.at(-1)).toEqual({
      type: 'prediction.rejected', reason: 'router-cannot-fragment-ipv6',
    });
  });

  it('decodes the path to UDP including both PadN options and every byte span', () => {
    const packet = read(image('chain'));
    expect({ type: 'chain.decoded', headers: packet.chain }).toEqual(card('extensions').expected.events[0]);
    expect(packet).toMatchObject({ header: { payloadBytes: 32, nextHeader: 0 }, terminalProtocol: 17, upperLayerOffset: 56 });
    expect(new TextDecoder().decode(packet.bytes.subarray(64))).toBe('Citadel!');
  });

  it('reads the ICMPv6 fields inside all NW21 captures without enforcing NDP host policy', () => {
    let count = 0;
    for (const frame of Object.values(lanterns.evidence.frames)) {
      if (!('ipv6' in frame)) continue;
      const { payloadLength, src, dst, ...fields } = frame.ipv6;
      const bytes = octets(frame.frameHex).subarray(14, -4);
      const packet = read(bytes);
      expect(packet.header).toEqual({ ...fields, source: src, destination: dst, payloadBytes: payloadLength });
      expect(packet).toMatchObject({ terminalProtocol: 58, upperLayerOffset: 40 });
      expect(packet.payload[0]).toBe(frame.icmpv6.type);
      expect(bytes.byteOffset).toBe(14);
      count++;
    }
    expect(count).toBe(25);
  });
});

describe('source Fragment headers', () => {
  it('keeps the UDP header in the first piece and the remaining data at offset 154 × 8', () => {
    const first = read(image('first'));
    const last = read(image('last'));
    expect(first).toMatchObject({ terminalProtocol: 17, upperLayerOffset: 48 });
    expect(last).toMatchObject({ terminalProtocol: null, upperLayerOffset: null });
    expect(last.chain.at(-1)).toEqual({ name: 'Fragment data', offset: 48, bytes: 9 });
    const { identification, nextHeader } = first.fragment!;
    const pieces = [first, last].map(({ bytes, fragment }, i) => {
      expect(fragment).toMatchObject({ name: 'Fragment', offset: 40, bytes: 8, reserved: 0, reservedBits: 0,
        nextHeader, identification });
      const { offset8, more } = fragment!;
      return { packet: i ? 'last' : 'first', totalBytes: bytes.length, offset8, more, fragmentableBytes: bytes.length - 48 };
    });
    expect({ type: 'source.fragmented', by: 'S', identification, fragmentNextHeader: nextHeader, pieces })
      .toEqual(card('source').expected.events[0]);
    const joined = new Uint8Array(1241);
    for (const { bytes, fragment } of [first, last]) joined.set(bytes.subarray(48), fragment!.offset8 * 8);
    expect(joined).toEqual(image('large').subarray(40));
  });

  it('never parses continuation data as a new extension, even if the fragment points to Destination', () => {
    const bytes = image('last');
    bytes[40] = 60;
    bytes.set([17, 255], 48);
    const observed = read(bytes);
    expect(observed.fragment?.nextHeader).toBe(60);
    expect(observed.upperLayerOffset).toBeNull();
    expect(observed.chain.at(-1)?.name).toBe('Fragment data');
  });

  it('bounds the reassembled payload by 65535 with the maximum offset and unsigned identification', () => {
    const bytes = image('last');
    bytes.set([0xff, 0xf8, 0xff, 0xff, 0xff, 0xff], 42);
    bytes[5] = 15;
    expect(read(bytes.subarray(0, 55)).fragment).toMatchObject({ offset8: 8191, more: false, identification: 0xffffffff });
    bytes[5] = 16;
    const over = bytes.subarray(0, 56);
    expect(readIpv6Packet(over, 'wire')).toEqual({ outcome: 'drop', reason: 'fragment-too-large' });
    expect(readIpv6Packet(over)).toEqual({ outcome: 'authoring-error', reason: 'fragment-too-large', recoverable: true });
  });

  it('distinguishes recommended order from a mandatory Hop-by-Hop position', () => {
    const bytes = image('chain');
    const fragment = image('first').subarray(40, 48);
    bytes[6] = 60;
    bytes[40] = 44;
    bytes.set(fragment, 48);
    expect(read(bytes).chain.map(row => row.name)).toEqual(['IPv6', 'Destination', 'Fragment', 'UDP']);
    bytes[6] = 44;
    bytes.set(fragment, 40);
    bytes[40] = 60;
    bytes.set(octets('1100010400000000'), 48);
    expect(read(bytes).chain.map(row => row.name)).toEqual(['IPv6', 'Fragment', 'Destination', 'UDP']);
    bytes[40] = 44;
    expect(readIpv6Packet(bytes, 'wire')).toMatchObject({ outcome: 'authoring-error', reason: 'unsupported-ipv6-chain' });
  });

  it('keeps the reserved fields visible on receipt and requires zeroes at origination', () => {
    const bytes = image('first');
    bytes[41] = 255;
    bytes[43] = 7;
    const { header, fragment, payload } = read(bytes);
    expect(fragment).toMatchObject({ reserved: 255, reservedBits: 3, offset8: 0, more: true });
    expect(buildIpv6Packet({ ...header, payload })).toMatchObject({ reason: 'invalid-fragment-reserved-fields' });
    expect(decrementIpv6HopLimit(bytes)).toMatchObject({ outcome: 'accepted', fragment });
  });
});

describe('invalid exhibits and observed packet errors', () => {
  it.each(['unaligned', 'truncated'])('refuses the authored %s control with the independent reason', id => {
    const { initial, expected } = card(id);
    if (!('withValue' in initial) || typeof initial.withValue !== 'string') throw Error('Missing control');
    const bytes = octets(initial.withValue);
    const result = readIpv6Packet(bytes);
    if (result.outcome !== 'authoring-error') throw Error('Expected authored error');
    expect(result.recoverable).toBe(true);
    expect({ type: 'scenario.refused', field: initial.replacePath, reason: result.reason }).toEqual(expected.events[0]);
    expect(readIpv6Packet(bytes, 'wire')).toEqual({ outcome: 'drop', reason: result.reason.replace('authored-', '') });
    expect(decrementIpv6HopLimit(bytes)).toEqual(result);
  });

  it.each([
    ['large', 0, 0x52, 'invalid-ipv6-version'], ['large', 7, 0, 'hop-limit-exceeded'],
    ['chain', 40, 0, 'misplaced-hop-by-hop'], ['chain', 43, 5, 'invalid-option-length'],
    ['chain', 49, 1, 'invalid-option-length'], ['first', 40, 0, 'misplaced-hop-by-hop'],
    ['chain', 48, 6, 'incomplete-header-chain'],
  ] as const)('separates a %s wire fault at byte %i from an authoring problem', (name, offset, value, reason) => {
    const bytes = image(name);
    bytes[offset] = value;
    expect(readIpv6Packet(bytes, 'wire')).toEqual({ outcome: 'drop', reason });
    expect(readIpv6Packet(bytes)).toEqual({ outcome: 'authoring-error', reason, recoverable: true });
  });

  it('rejects every truncated chain, including declared short extensions and an incomplete first fragment', () => {
    const chain = image('chain');
    for (let i = 0; i < chain.length; i++) {
      expect(readIpv6Packet(chain.subarray(0, i), 'wire')).toEqual({ outcome: 'drop', reason: 'invalid-ipv6-length' });
    }
    for (const name of ['chain', 'first'] as const) {
      const bytes = image(name);
      for (let i = 0; i < 8; i++) {
        bytes.set([0, i], 4);
        expect(readIpv6Packet(bytes.subarray(0, 40 + i), 'wire')).toEqual({
          outcome: 'drop', reason: 'extension-exceeds-payload',
        });
      }
    }
    const short = image('first').subarray(0, 48);
    short.set([0, 8], 4);
    expect(readIpv6Packet(short, 'wire')).toEqual({ outcome: 'drop', reason: 'incomplete-header-chain' });
  });

  it('keeps unsupported profiles recoverable even for declared captures', () => {
    for (const [offset, value] of [[5, 31], [6, 43], [6, 50], [6, 51], [6, 253], [42, 5], [44, 1]] as const) {
      const bytes = image('chain');
      bytes[offset] = value;
      expect(readIpv6Packet(bytes, 'wire')).toMatchObject({ outcome: 'authoring-error', recoverable: true });
    }
    expect(readIpv6Packet([] as unknown as Uint8Array, 'wire').outcome).toBe('authoring-error');
    expect(readIpv6Packet(image('fit'), 'other' as 'wire').outcome).toBe('authoring-error');
  });
});

describe('IPv6 source boundaries', () => {
  const input: Ipv6PacketInput = Object.freeze({
    source: '2001:0DB8:0022:A:0:0:0:1', destination: topology.addresses.D, nextHeader: 17, hopLimit: 255,
    payload: image('tail').subarray(40),
  });

  it('preserves the largest regular payload, traffic class and flow label', () => {
    const payload = new Uint8Array(65535);
    const packet = buildIpv6Packet({ ...input, nextHeader: 58, trafficClass: 255, flowLabel: 0xfffff, payload });
    if (packet.outcome !== 'accepted') throw Error(packet.reason);
    expect(packet.bytes.length).toBe(65575);
    expect(packet.bytes.subarray(0, 8)).toEqual(octets('6fffffffffff3aff'));
    expect(packet.header.source).toBe(topology.addresses.S);
    payload.fill(1);
    expect(packet.payload.every(byte => !byte)).toBe(true);
  });

  it('follows a two-unit Destination header to TCP and rejects a truncated TCP header', () => {
    const payload = new Uint8Array(16 + 20);
    payload.set([6, 1, 1, 11]); // PadN with 11 zeroes and one final Pad1
    payload[16 + 12] = 0x50;
    expect(buildIpv6Packet({ ...input, nextHeader: 60, payload })).toMatchObject({
      outcome: 'accepted', upperLayerOffset: 56, terminalProtocol: 6, chain: [
        { name: 'IPv6', nextHeader: 60 }, { name: 'Destination', offset: 40, bytes: 16, padN: 11 },
        { name: 'TCP', offset: 56, bytes: 20 },
      ],
    });
    payload[16 + 12] = 0x60;
    expect(buildIpv6Packet({ ...input, nextHeader: 60, payload })).toMatchObject({
      outcome: 'authoring-error', reason: 'incomplete-header-chain',
    });
  });

  it.each([
    { trafficClass: 256 }, { flowLabel: 0x100000 }, { flowLabel: -1 }, { hopLimit: 0 }, { hopLimit: 1.2 },
    { hopLimit: 256 }, { nextHeader: -1 }, { nextHeader: 256 }, { payloadBytes: 10 }, { source: '::1::2' },
    { destination: 'fe80::1%eth0' }, { payload: new Uint8Array(65536) },
  ])('refuses an out-of-profile source field %o', patch => {
    expect(buildIpv6Packet({ ...input, ...patch })).toMatchObject({ outcome: 'authoring-error', recoverable: true });
  });
});
