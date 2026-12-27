// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { buildIpv4Packet, decrementIpv4Ttl } from './ipv4-header.ts';
import { buildIpv6Packet, decrementIpv6HopLimit } from './ipv6-header.ts';
import { check, ipv4, ipv6, keys, list, server } from './nat64-model.ts';

export type Nat64Endpoint = readonly [address: string, port: number];
type Family = 'ipv4' | 'ipv6';
export type Nat64Packet = Readonly<{
  family: Family; src: Nat64Endpoint; dst: Nat64Endpoint; transport: 'UDP'; payloadHex: string;
  checksum: string; udpBytes: number; hopLimitOrTTL: number;
}>;
export const requestData = '4e512d3233';
export const replyData = '4f4b2d3233';
export const client = (): Nat64Endpoint => ['2001:db8:23:1::10', 50023];
export const remote = (): Nat64Endpoint => [server, 50230];
export const pool = (): Nat64Endpoint[] => [['192.0.2.64', 40023], ['192.0.2.64', 40017]];

export function same(a: Nat64Endpoint, b: Nat64Endpoint) {
  return a[0] === b[0] && a[1] === b[1];
}
export function endpoint(value: unknown, family: Family, field: string): Nat64Endpoint {
  check(list(value, 2) && value.length === 2, field);
  const [address, port] = value;
  check(typeof port === 'number' && Number.isInteger(port) && port > 0 && port <= 65535, field);
  return [(family === 'ipv4' ? ipv4 : ipv6)(address, field).address, port];
}

// RFC 768 and RFC 8200 §8.1. The fixed IP headers put both addresses
// immediately before UDP. For our short payloads the length fits one word.
function checksum(bytes: Uint8Array, family: Family, udpBytes: number) {
  let sum = 17 + udpBytes;
  for (let i = family === 'ipv4' ? 12 : 8; i < bytes.length; i += 2) {
    sum += (bytes[i]! << 8) + (bytes[i + 1] ?? 0);
  }
  while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
  return sum ^ 0xffff;
}

// NW23 v1. Direct links, no options, extension headers or fragments.
// Recompute the UDP checksum for each leg including the translated tuple.
export function datagram(family: Family, src: Nat64Endpoint, dst: Nat64Endpoint, payloadHex: string, limit: number) {
  const udpBytes = 8 + payloadHex.length / 2;
  const payload = new Uint8Array(udpBytes);
  const udp = new DataView(payload.buffer);
  udp.setUint16(0, src[1]);
  udp.setUint16(2, dst[1]);
  udp.setUint16(4, udpBytes);
  for (let i = 0; i < payloadHex.length; i += 2) payload[8 + i / 2] = Number.parseInt(payloadHex.slice(i, i + 2), 16);
  const ip = { source: src[0], destination: dst[0], payload };
  const image = family === 'ipv4'
    ? buildIpv4Packet({ ...ip, protocol: 17, ttl: limit, identification: 23 })
    : buildIpv6Packet({ ...ip, nextHeader: 17, hopLimit: limit });
  check(image.outcome === 'accepted' && image.bytes.length <= 1500, 'packet');
  const word = checksum(image.bytes, family, udpBytes) || 0xffff;
  new DataView(image.payload.buffer, image.payload.byteOffset).setUint16(6, word);
  check(checksum(image.bytes, family, udpBytes) === 0, 'packet.checksum');
  const packet: Nat64Packet = { family, src, dst, transport: 'UDP', payloadHex, checksum: word.toString(16).padStart(4, '0'),
    udpBytes, hopLimitOrTTL: limit };
  return { packet, bytes: image.bytes };
}

export function bridgeRequest(dnsAnswer: string) {
  const dst = ipv6(dnsAnswer, 'dnsAnswer').address;
  return datagram('ipv6', client(), [dst, remote()[1]], requestData, 64).packet;
}

export function bridgeReply(source: 'server' | 'other-port' | 'other-address' | 'other-binding' = 'server') {
  const src: Nat64Endpoint = source === 'other-address' ? ['198.51.100.8', 50230]
    : source === 'other-port' ? [server, 50231] : remote();
  return datagram('ipv4', src, pool()[source === 'other-binding' ? 1 : 0]!, replyData, 64).packet;
}

export function readPacket(input: unknown, family: Family) {
  const field = family === 'ipv6' ? 'action.request' : 'action.packet';
  check(keys(input, 'family', 'src', 'dst', 'transport', 'payloadHex', 'checksum', 'udpBytes', 'hopLimitOrTTL') &&
    input.family === family && input.transport === 'UDP' && input.hopLimitOrTTL === 64, field);
  const src = endpoint(input.src, family, field + '.src');
  const dst = endpoint(input.dst, family, field + '.dst');
  const payload = family === 'ipv6' ? requestData : replyData;
  const image = datagram(family, src, dst, payload, input.hopLimitOrTTL);
  check(typeof input.payloadHex === 'string' && input.payloadHex.toLowerCase() === payload &&
    input.udpBytes === image.packet.udpBytes, field, 'unexpected-udp-data');
  check(typeof input.checksum === 'string' && input.checksum.toLowerCase() === image.packet.checksum,
    field + '.checksum', 'invalid-udp-checksum');
  return image;
}

export function translatedLimit(image: ReturnType<typeof datagram>) {
  const hop = image.packet.family === 'ipv6' ? decrementIpv6HopLimit(image.bytes) : decrementIpv4Ttl(image.bytes);
  check(hop.outcome === 'accepted', 'packet.hopLimitOrTTL');
  return 'ttl' in hop.header ? hop.header.ttl : hop.header.hopLimit;
}
