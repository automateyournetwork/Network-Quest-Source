// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { viewEthernetFrame } from '../../../src/domain/ethernet-frame.ts';
import { buildArpFrame, buildNetworkFrame, inspectNetworkFrame, matchesFrameMac,
  type NetworkFrame, type NetworkFrameInput } from '../../../src/domain/network/frame.ts';
import { buildIpv4Packet, decrementIpv4Ttl, readIpv4Packet } from '../../../src/domain/network/ipv4-header.ts';
import { buildIpv6Packet } from '../../../src/domain/network/ipv6-header.ts';
import postern from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import temples from '../../fixtures/spec007/T017/cases.json' with { type: 'json' };
import express from '../../fixtures/spec007/T021/cases.json' with { type: 'json' };
import lanterns from '../../fixtures/spec007/T023/cases.json' with { type: 'json' };

const decode = (hex: string) => Uint8Array.from(Buffer.from(hex.replaceAll(' ', ''), 'hex'));
const captures = postern.evidence.frames;
const { ingress, localPeer, messenger } = postern.profiles.postern.topology;
const addresses = { src: messenger.mac, dst: ingress.mac };
const llc = temples.profiles.temples.frameExhibit;
const labels = express.cases.find(entry => entry.id === 'NW18.express.through')!.expected.events
  .flatMap(e => 'frame' in e && e.frame && 'stack' in e && e.stack && 'at' in e
    ? [{ at: e.at, stack: e.stack, frame: e.frame }] : []);
const recordings = lanterns.evidence.frames;

function accepted(result: ReturnType<typeof inspectNetworkFrame>) {
  if (result.outcome !== 'accepted') throw Error(result.reason);
  return result;
}

function seal(bytes: Uint8Array) {
  new DataView(bytes.buffer, bytes.byteOffset).setUint32(bytes.length - 4, crc32(bytes.subarray(0, -4)), true);
  return bytes;
}

function verify(frame: NetworkFrame, expected: Uint8Array) {
  expect(frame.bytes).toEqual(expected);
  expect(frame.bytes).toEqual(seal(expected.slice()));
  const offset = frame.fields.reduce((offset, field) => {
    expect(field.offset).toBe(offset);
    expect(field.frameOctets).toBe(field.capturedOctets);
    expect(decode(field.value.replaceAll(':', ' '))).toEqual(expected.subarray(offset, offset + field.frameOctets));
    return offset + field.frameOctets;
  }, 0);
  expect(offset).toBe(expected.length);
  expect(frame.fields.at(-1)).toMatchObject({ id: 'fcs', offset: expected.length - 4, frameOctets: 4, value: frame.fcs });
  expect(inspectNetworkFrame(frame.bytes)).toEqual(frame);
}

describe('NW01 untagged wire images and authoring', () => {
  it.each(Object.entries(captures))('checks %s at the correct layer', (name, hex) => {
    const bytes = decode(hex);
    const receipt = inspectNetworkFrame(bytes);
    if (name === 'badFcs') {
      expect(receipt).toEqual({ outcome: 'drop', reason: 'bad-fcs', supplied: 'b2 b9 48 2c', computed: 'b2 b9 48 2d' });
      return;
    }
    const { src, dst, protocol, payload } = accepted(receipt);
    const authored = buildNetworkFrame({ src, dst, protocol, payload });
    if (name === 'badChecksum') {
      expect(readIpv4Packet(payload, 'wire')).toMatchObject({ outcome: 'drop', reason: 'invalid-ipv4-checksum' });
      expect(authored).toEqual({ outcome: 'authoring-error', reason: 'invalid-ipv4-checksum', recoverable: true });
      return;
    }
    const frame = accepted(authored);
    verify(frame, bytes);
    if (name === 'otherMac') {
      expect(inspectNetworkFrame(bytes, ingress)).toMatchObject({ outcome: 'drop', reason: 'destination-mismatch' });
      expect(inspectNetworkFrame(bytes, localPeer)).toEqual(frame);
    }
    if (name === 'timeExceeded') {
      expect(viewEthernetFrame(bytes, 'included').kind).toBe('authoring-error');
      expect(frame).toMatchObject({ paddingBytes: 0, bytes: decode(captures.timeExceeded) });
    } else {
      const original = viewEthernetFrame(bytes, 'included', protocol === 'arp' ? 'quay' : 'foundry');
      expect(original).toMatchObject({ kind: 'frame-view', fields: frame.fields });
    }
  });

  it.each(['proxy', 'gateway'] as const)('encodes independent %s ARP messages from the declared addresses', kind => {
    const { host, ingress, remote } = postern.profiles.proxyLab.topology;
    const targetIp = kind === 'proxy' ? remote.ip : ingress.ip;
    const request = buildArpFrame({ type: 'arp.request', senderIp: host.ip, senderMac: host.mac, targetIp });
    const reply = buildArpFrame({ type: 'arp.reply', senderIp: targetIp, senderMac: ingress.mac, targetIp: host.ip, targetMac: host.mac });
    verify(accepted(request), decode(captures[`${kind}Request`]));
    verify(accepted(reply), decode(captures[`${kind}Reply`]));
  });

  it('keeps learner predictions separate from canonical fields and the unchanged wire bytes', () => {
    const frame = accepted(inspectNetworkFrame(decode(captures.departure)));
    expect(matchesFrameMac(frame, 'source', '0200.0000.3001')).toBe(true);
    expect(matchesFrameMac(frame, 'destination', '02-00-00-00-30-02')).toBe(true);
    for (const guess of [null, 0, {}, 'ff:ff:ff:ff:ff:ff', '020000003001', frame.dst]) {
      expect(matchesFrameMac(frame, 'source', guess)).toBe(false);
    }
    expect(frame.bytes).toEqual(decode(captures.departure));
  });
});

describe('NW12 LLC, NW18 MPLS and NW21 IPv6 use distinct link fields', () => {
  it('counts the LAN Hello plus LLC in Length, excludes pad, and rejects a truncated PDU with matching CRC', () => {
    const bytes = decode(llc.frameHex);
    const frame = accepted(buildNetworkFrame({ protocol: 'isis', src: llc.topology.mac,
      dst: '01:80:c2:00:00:14', payload: bytes.slice(17, 59) }));
    verify(frame, bytes);
    expect(frame).toMatchObject({ lengthBytes: 45, etherType: null, paddingBytes: 1, fcs: '3b 17 8e bc' });
    expect(frame.fields.slice(2, -2).map(f => [f.id, f.offset, f.frameOctets])).toEqual([
      ['length', 12, 2], ['llc', 14, 3], ['isis', 17, 42],
    ]);
    const truncated = temples.cases.find(entry => entry.id === 'NW12.llc.truncated')!;
    const short = decode(truncated.initial.frameHex!);
    expect(short).toEqual(seal(short.slice()));
    expect(inspectNetworkFrame(short)).toEqual({ outcome: 'authoring-error', reason: truncated.expected.reason, recoverable: true });
    for (const index of [14, 15, 16, 17, 18, 21, 34]) {
      const bad = bytes.slice();
      bad[index] = bad[index]! ^ 1;
      expect(inspectNetworkFrame(seal(bad)).outcome).toBe('authoring-error');
    }
    expect(viewEthernetFrame(bytes, 'included', 'quay').kind).toBe('authoring-error');
  });

  it.each(labels)('protects the exact MPLS stack at $at, including padding', event => {
    const { topology, packet } = express.profiles.express;
    const { src, dst } = topology.links.find(link => link.path[0] === event.at)!;
    const inner = decrementIpv4Ttl(decode(packet.ipHex));
    if (inner.outcome !== 'accepted') throw Error(inner.reason);
    const stack = event.stack;
    const octets = stack.length * 4;
    const payload = new Uint8Array(octets + inner.bytes.length);
    stack.forEach(([label, tc, bottom, ttl], i) =>
      new DataView(payload.buffer).setUint32(i * 4, label! << 12 | tc! << 9 | bottom! << 8 | ttl!));
    payload.set(inner.bytes, octets);
    const frame = accepted(buildNetworkFrame({ src, dst, protocol: 'mpls', payload }));
    verify(frame, decode(event.frame));
    expect(frame).toMatchObject({ etherType: '8847', paddingBytes: 16 - octets, payload });
    expect(frame.fields[3]).toMatchObject({ id: 'mpls', offset: 14, frameOctets: octets });
    expect(frame.fields[4]).toMatchObject({ id: 'ipv4', offset: 14 + octets, frameOctets: 30 });
    expect(viewEthernetFrame(frame.bytes, 'included', 'quay').kind).toBe('authoring-error');
    payload[octets - 2] = 0;
    expect(buildNetworkFrame({ src, dst, protocol: 'mpls', payload }).outcome).toBe('authoring-error');
    payload.set([0, 0, 0x31, 64], 0);
    expect(buildNetworkFrame({ src, dst, protocol: 'mpls', payload })).toMatchObject({ reason: 'invalid-mpls-stack' });
  });

  it.each(Object.entries(recordings))('encapsulates %s with the recorded FCS and no pseudo-header', (_name, record) => {
    const expected = decode(record.frameHex);
    const { src, dst, etherType, padBytes } = record.ethernet;
    let frame: NetworkFrame;
    if ('arp' in record) {
      const { sha: senderMac, spa: senderIp, tpa: targetIp, tha: targetMac, opcode } = record.arp;
      frame = accepted(buildArpFrame(opcode === 1 ? { type: 'arp.request', senderMac, senderIp, targetIp }
        : { type: 'arp.reply', senderMac, senderIp, targetIp, targetMac }));
    } else {
      const { src: source, dst: destination, nextHeader, hopLimit, payloadLength } = record.ipv6;
      const payload = expected.slice(54, 54 + payloadLength);
      const packet = buildIpv6Packet({ source, destination, nextHeader, hopLimit, payload });
      if (packet.outcome !== 'accepted') throw Error(packet.reason);
      frame = accepted(buildNetworkFrame({ protocol: 'ipv6', src, dst, payload: packet.bytes }));
      expect(frame.payload[6]).toBe(58);
      expect(frame.payload[40]).toBe(record.icmpv6.type);
      expect(viewEthernetFrame(frame.bytes, 'included', 'quay').kind).toBe('authoring-error');
    }
    verify(frame, expected);
    expect(frame).toMatchObject({ src, dst, etherType: etherType.slice(2), paddingBytes: padBytes });
    expect(frame.fcs.replaceAll(' ', '')).toBe(record.fcsHex);
    expect(frame.bytes.length).toBe(record.octets);
  });
});

describe('bounded link inputs, ordering and independent copies', () => {
  const arrival: NetworkFrameInput = { ...addresses, protocol: 'ipv4', payload: decode(captures.arrival).slice(14, 44) };
  const group = recordings['ns.lookup'].ethernet.dst;
  const control = { protocol: 'ipv6', src: messenger.mac, dst: group,
    payload: decode(recordings['ns.lookup'].frameHex).slice(14, -4) } as const;

  it('counts all distinct fixture images including the two intentionally damaged controls and truncated Hello', () => {
    const short = temples.cases.find(entry => entry.id === 'NW12.llc.truncated')!.initial.frameHex!;
    const images = [...Object.values(captures), llc.frameHex, short, ...labels.map(e => e.frame),
      ...Object.values(recordings).map(r => r.frameHex)];
    expect(new Set(images.map(hex => hex.replaceAll(' ', ''))).size).toBe(52);
  });

  it.each([20, 21, 44, 45, 46, 47, 48, 1499, 1500, 1501])('separates %i IPv4 bytes from Ethernet padding', total => {
    const packet = buildIpv4Packet({ source: messenger.ip, destination: localPeer.ip, identification: total, ttl: 7,
      protocol: 253, payload: new Uint8Array(total - 20).fill(0xab) });
    if (packet.outcome !== 'accepted') throw Error(packet.reason);
    const result = buildNetworkFrame({ ...arrival, payload: packet.bytes });
    if (total > 1500) {
      expect(result).toEqual({ outcome: 'authoring-error', reason: 'invalid-client-length', recoverable: true });
      return;
    }
    const frame = accepted(result);
    expect(frame.bytes.length).toBe(Math.max(64, 18 + total));
    expect(frame.paddingBytes).toBe(Math.max(0, 46 - total));
    expect(frame.bytes.slice(14 + total, -4)).toEqual(new Uint8Array(frame.paddingBytes));
    expect(frame.payload).toEqual(packet.bytes);
    expect(frame.bytes).toEqual(seal(frame.bytes.slice()));
    expect(inspectNetworkFrame(frame.bytes)).toEqual(frame);
  });

  it('takes independent copies from subarrays, emits fresh padding and refuses padding submitted as part of IP', () => {
    const bytes = new Uint8Array(99).subarray(8, 72);
    bytes.set(decode(captures.arrival));
    bytes.fill(0x5a, 44, 60);
    seal(bytes);
    const before = bytes.slice();
    const receipt = accepted(inspectNetworkFrame(bytes));
    expect(bytes).toEqual(before);
    expect(receipt.payload).toHaveLength(30);
    expect(buildNetworkFrame({ ...arrival, payload: bytes.subarray(14, 60) }).outcome).toBe('authoring-error');
    const input = { ...arrival, src: '0200.0000.1031', dst: '02-00-00-00-10-01', payload: receipt.payload };
    const frame = accepted(buildNetworkFrame(input));
    expect(frame).toEqual(buildNetworkFrame(input));
    bytes.fill(0);
    expect(receipt.bytes).toEqual(before);
    receipt.payload.fill(0);
    expect(frame.bytes).toEqual(decode(captures.arrival));
    expect(frame.payload).toEqual(arrival.payload);
  });

  it('checks every byte before destination, and only admits subscribed multicast, own unicast or broadcast', () => {
    const frame = accepted(buildNetworkFrame(control));
    const wrong = { mac: localPeer.mac };
    expect(inspectNetworkFrame(frame.bytes, wrong)).toMatchObject({ reason: 'destination-mismatch' });
    expect(inspectNetworkFrame(frame.bytes, { ...wrong, subscribedGroups: [group] })).toEqual(frame);
    expect(inspectNetworkFrame(decode(captures.farRequest), wrong).outcome).toBe('accepted');
    expect(inspectNetworkFrame(frame.bytes, { mac: group })).toMatchObject({ reason: 'invalid-interface-mac' });
    expect(inspectNetworkFrame(frame.bytes, { ...wrong, subscribedGroups: [wrong.mac] })).toMatchObject({ reason: 'invalid-subscription' });
    for (let index = 0; index < frame.bytes.length; index++) {
      const bad = frame.bytes.slice();
      bad[index] = bad[index]! ^ 1;
      expect(inspectNetworkFrame(bad, wrong)).toMatchObject({ outcome: 'drop', reason: 'bad-fcs' });
    }
  });

  it('rejects every group or zero source even for a multicast destination and a fresh FCS', () => {
    for (const src of [group, 'ff:ff:ff:ff:ff:ff', '00:00:00:00:00:00']) {
      const forged = decode(recordings['ns.lookup'].frameHex);
      forged.set(decode(src.replaceAll(':', '')), 6);
      const problem = { outcome: 'authoring-error', reason: 'invalid-source-mac', recoverable: true };
      expect(inspectNetworkFrame(seal(forged))).toEqual(problem);
      expect(buildNetworkFrame({ ...control, src })).toEqual(problem);
    }
  });

  it('refuses malformed addresses, bad body sizes, unsupported types and truncated captures before reading beyond the slice', () => {
    for (const bad of [{ src: null }, { dst: '' }, { protocol: 'constructor' }, { protocol: 'ipv6' }, { protocol: '802.1Q' },
      { protocol: 'arp' }, { payload: [] }, { payload: new Uint8Array(0) }, { payload: arrival.payload.slice(0, 19) },
      { payload: arrival.payload.slice(0, -1) }]) {
      expect(buildNetworkFrame({ ...arrival, ...bad } as NetworkFrameInput)).toMatchObject({ outcome: 'authoring-error', recoverable: true });
    }
    for (const size of [0, 1, 13, 14, 19, 59, 60, 63, 1519]) {
      expect(inspectNetworkFrame(new Uint8Array(size))).toMatchObject({ reason: 'invalid-ethernet-length' });
    }
    for (const type of [0x8100, 1501, 1535, 0xffff]) {
      const bytes = decode(captures.arrival);
      new DataView(bytes.buffer).setUint16(12, type);
      expect(inspectNetworkFrame(seal(bytes))).toMatchObject({ reason: 'unsupported-ether-type' });
    }
    const short = decode(recordings['ns.lookup'].frameHex).slice(0, -1);
    expect(inspectNetworkFrame(seal(short))).toMatchObject({ reason: 'invalid-client-length' });
    const req = { type: 'arp.request', senderIp: messenger.ip, senderMac: messenger.mac, targetIp: localPeer.ip } as const;
    expect(buildArpFrame({ ...req, targetIp: '192.0.2.256' })).toMatchObject({ reason: 'invalid-arp-address' });
    expect(buildArpFrame({ ...req, type: 'arp.reply', targetMac: group })).toMatchObject({ reason: 'invalid-arp-address' });
  });
});
