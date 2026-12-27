// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { WildernessScenario } from '../../content/wilderness-scenario.ts';

export type HallConfiguration = 'base' | 'unequal';

/** Authored transit traffic. The R5 arrivals are local exercises, independent of earlier play. */
export const petitions = {
  letter: { identification: 1, ingress: 'Gi0/2', source: '192.0.2.31', destination: '198.51.100.7' },
  outer: { identification: 2, ingress: 'Gi0/3', source: '192.0.2.31', destination: '198.51.100.200' },
  away: { identification: 3, ingress: 'Gi0/3', source: '203.0.113.26', destination: '192.0.2.99' },
  partner: { identification: 4, ingress: 'Gi0/2', source: '192.0.2.32', destination: '198.51.100.7' },
} as const;
export type Petition = keyof typeof petitions;

const mac = (host: number) => '02:00:00:05:00:' + host.toString(16).padStart(2, '0');
const ip = (host: number) => '203.0.113.' + host;

/** NW05 v1. Inputs only. No selections, forwarded bytes or proof live in the scenario. */
export function hallScene(configuration: HallConfiguration = 'base'): WildernessScenario {
  const interfaces = [6, 10, 14, 26].map((host, i) => ({
    name: 'Gi0/' + i, linkId: 'lane-' + host, prefix: ip(host - 2) + '/30',
    address: ip(host - 1), mac: mac(host - 1), peer: ip(host), peerMac: mac(host), link: 'up' as const, mtuBytes: 1500,
  }));
  const changed = configuration === 'unequal';
  const wide = '198.51.100.0/24', narrow = '198.51.100.0/25';
  return {
    schemaVersion: 1, id: 'spec007:hall-' + configuration, roomId: 'spec007:W05', modelId: 'spec007:NW05', modelVersion: 1,
    profileId: 'spec007:hall-v1', profileVersion: 1, scope: changed ? 'station' : 'core', observer: 'dais', atMs: 0,
    allowedActions: ['inspect', changed ? 'station' : 'tribunal'], allowedObservations: ['rib', 'fib', 'rack', 'packet', 'frame'],
    links: interfaces.map(port => port.linkId),
    snapshots: [{
      id: 'dais', node: 'R5', vrf: 'HALL', family: 'ipv4', interfaces,
      forwarding: {
        entryLifetimeMs: 60000, maxNextHopLookups: 3, ospfMaximumPaths: 2,
        candidates: [
          ...interfaces.map(({ name, prefix, peer }) => ({
            id: 'c' + peer.split('.').at(-1), interface: name, prefix, source: 'connected' as const,
            metric: null, unit: null, nextHop: null,
          })),
          { id: 's24', prefix: wide, source: 'static', nextHop: ip(6), metric: null, unit: null },
          { id: 'o24', prefix: wide, source: 'ospf', nextHop: ip(10), metric: 30, unit: 'cost' },
          { id: 'b24', prefix: wide, source: 'ebgp', nextHop: ip(14), metric: null, unit: null },
          { id: changed ? 'slow' : 'left', prefix: narrow, source: 'ospf', nextHop: ip(10), metric: changed ? 21 : 20, unit: 'cost' },
          { id: 'right', prefix: narrow, source: 'ospf', nextHop: ip(26), metric: 20, unit: 'cost' },
          { id: 's0', prefix: '0.0.0.0/0', source: 'static', nextHop: ip(14), metric: null, unit: null },
        ],
        cache: interfaces.map(port => ({
          interface: port.name, ip: port.peer, mac: port.peerMac, learnedMs: 0, expiresMs: null,
        })),
        // Illustrative per-destination assignments. No hardware hash or equal distribution is implied.
        pairs: [
          { source: '192.0.2.31', destination: '198.51.100.7', nextHop: ip(10) },
          { source: '192.0.2.32', destination: '198.51.100.7', nextHop: ip(26) },
          { source: '192.0.2.33', destination: '198.51.100.7', nextHop: ip(10) },
          { source: '192.0.2.31', destination: '198.51.100.8', nextHop: ip(26) },
        ],
        packets: Object.values(petitions).map(({ source, destination }) => ({ source, destination })),
      },
    }],
  };
}
