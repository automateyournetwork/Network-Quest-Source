// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { ForwardRouter } from '../../../src/domain/network/forwarding.ts';
import { buildNetworkFrame } from '../../../src/domain/network/frame.ts';
import { recordTranscript, type TranscriptInput } from '../../../src/domain/network/transcript.ts';
import { hallInput } from '../../domain/network/rib-fixture.ts';
import postern from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import hall from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import citadel from '../../fixtures/spec007/T024/cases.json' with { type: 'json' };

const bytes = (hex: string) => Uint8Array.from(Buffer.from(hex.replaceAll(' ', ''), 'hex'));
const connected = (name: string, prefix: string) =>
  ({ interface: name, source: 'connected', prefix, metric: null, unit: null, nextHop: null } as const);
const limits = { ospfMaximumPaths: 1, maxNextHopLookups: 1 };
const identity = { configuration: 'base', attempt: 1, atMs: 0, entryLifetimeMs: 60000 };

function record(input: TranscriptInput) {
  const result = recordTranscript(input);
  if (result.outcome !== 'recorded') throw Error(result.reason);
  return result;
}

export function posternRide(name = 'spare', unanswered = false) {
  const { topology, vrf, icmp } = postern.profiles.postern;
  const { messenger, ingress, egress } = topology;
  const { initial, id } = postern.cases.find(row => row.id === 'NW01.' + name)!;
  const scope = { family: 'ipv4', vrf } as const;
  const router: ForwardRouter = { ...limits, ...scope, interfaces: {
    [ingress.interface]: { address: ingress.ip, prefix: ingress.network, mac: ingress.mac, peer: messenger.ip,
      peerMac: messenger.mac, link: 'up', vrf, mtuBytes: ingress.mtuBytes },
    [egress.interface]: { address: egress.ip, prefix: egress.network, mac: egress.mac, peer: initial.peer!.ip,
      peerMac: unanswered ? null : initial.peer!.mac, link: 'up', vrf, mtuBytes: egress.mtuBytes },
  }, candidates: { near: connected(ingress.interface, ingress.network), far: connected(egress.interface, egress.network),
    remote: { ...initial.route!, source: 'static', metric: null, unit: null } } };
  return record({ ...identity, id, room: 'spec007:W01', profile: 'postern', observer: topology.router, router,
    ingress: ingress.interface, frame: bytes(postern.evidence.frames[initial.frameRef as keyof typeof postern.evidence.frames]),
    cache: initial.arp!.map(row => ({ ...scope, ...row })), atMs: initial.atMs,
    icmp: { source: ingress.ip, identification: icmp.identification, limit: icmp.ttl } });
}

export function tribunalRide(key: keyof typeof hall.profiles.hall.packets) {
  const { router, vrf, tables, packets } = hall.profiles.hall;
  const current = hallInput('base');
  const packet = packets[key];
  return record({ ...identity, room: 'spec007:W05', profile: 'hall', id: 'NW05.' + key, observer: router,
    ingress: packet.ingress, frame: bytes(packet.arrival.frameHex),
    router: { ...current, interfaces: current.interfaces as ForwardRouter['interfaces'], pairs: tables.pairs },
    cache: Object.entries(tables.cache).map(([ip, row]) => ({ family: 'ipv4', vrf, ip, mac: row.mac,
      interface: row.interface, learnedMs: 0, expiresMs: null })) });
}

export function citadelRide(key: keyof typeof citadel.profiles.mtu.inputsHex, cold = false) {
  const { topology, tables, observer, vrf, inputsHex } = citadel.profiles.mtu;
  const { S, D, east, west } = topology.addresses;
  const mac = (key: keyof typeof topology.mac) => topology.mac[key].match(/../g)!.join(':');
  const [a, b] = Object.keys(tables.connected) as [string, string];
  const frame = buildNetworkFrame({ protocol: 'ipv6', src: mac('S'), dst: mac('west'), payload: bytes(inputsHex[key]) });
  if (frame.outcome !== 'accepted') throw Error(frame.reason);
  return record({ ...identity, room: 'spec007:W22', profile: 'mtu', id: 'NW22.' + key, observer,
    ingress: topology.ingress, frame: frame.bytes, icmp: { source: west, limit: 64 },
    router: { ...limits, family: 'ipv6', vrf, interfaces: {
      west: { vrf, address: west, prefix: a, mac: mac('west'), peer: S, link: 'up', mtuBytes: topology.links['S-west'] },
      east: { vrf, address: east, prefix: b, mac: mac('east'), peer: D, link: 'up', mtuBytes: topology.links['east-D'] },
    }, candidates: { west: connected('west', a), east: connected('east', b) } },
    cache: cold ? [] : Object.entries(tables.ndp).map(([ip, peer]) => ({ family: 'ipv6', vrf, ip, learnedMs: 0, expiresMs: null,
      interface: peer === 'S' ? 'west' : 'east', mac: mac(peer as 'S' | 'D') })) });
}
