// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../../content/spec002/rooms/C11.json' with { type: 'json' };
import postern from '../../../content/spec002/rooms/C12.json' with { type: 'json' };
import type { WildernessScenario } from '../../content/wilderness-scenario.ts';

// The Blank Atlas supplies a local copy. No inherited receipt, authority or cached answer.
const { gateway, messenger } = hall.stations;
export const posternScene: WildernessScenario = {
  schemaVersion: 1, id: 'spec007:outer-postern', roomId: 'spec007:W01', modelId: 'spec007:NW01', modelVersion: 1,
  profileId: 'spec007:postern-v1', profileVersion: 1, scope: 'core', observer: 'counter', atMs: 0,
  allowedActions: ['hand-over', 'retest', 'inspect-frames', 'compare-frames'],
  allowedObservations: ['frame', 'packet', 'route', 'arp', 'seal.refused'], links: ['alder', 'road'],
  snapshots: [{
    id: 'counter', node: 'Gary', vrf: 'default', family: 'ipv4',
    interfaces: [
      { name: 'Gi0/0', linkId: 'alder', prefix: '192.0.2.0/24', address: gateway.address, mac: gateway.mac,
        link: 'up', mtuBytes: 1500, peer: messenger.address, peerMac: messenger.mac },
      { name: 'Gi0/1', linkId: 'road', prefix: '203.0.113.0/30', address: '203.0.113.1', mac: '02:00:00:00:30:01',
        link: 'up', mtuBytes: 1500, peer: '203.0.113.2', peerMac: '02:00:00:00:30:02' },
    ],
    forwarding: {
      ingress: 'Gi0/0', entryLifetimeMs: 60000, maxNextHopLookups: 1, ospfMaximumPaths: 1,
      candidates: [
        { id: 'near', source: 'connected', prefix: '192.0.2.0/24', interface: 'Gi0/0', nextHop: null, metric: null, unit: null },
        { id: 'far', source: 'connected', prefix: '203.0.113.0/30', interface: 'Gi0/1', nextHop: null, metric: null, unit: null },
        { id: 'road', source: 'static', prefix: '198.51.100.0/24', nextHop: '203.0.113.2', metric: null, unit: null },
      ],
      pairs: [], cache: [], packets: [{ source: messenger.address, destination: postern.letter.destinationIp }],
    },
  }],
};
