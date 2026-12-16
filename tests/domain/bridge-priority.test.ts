// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import topologies from '../../content/spec002/topologies.json';
import profile from '../../content/spec002/canopy-tree.json';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import { compareRootPortCandidates, type RootPortCandidate } from '../../src/domain/bridge-priority';
import { settleSpanningTree } from '../../src/domain/spanning-tree';
import events from '../fixtures/spec002/tree-events.json';

const crossed = events.crossedPorts;
const label = (id: string) => id.replace(/^spec002:/, '');
const fields = ['rootBid', 'totalRootCost', 'senderBid', 'senderPortId', 'receiverPortId'] as const;

// Each priority wins even with the largest MAC or port number behind it.
const low: RootPortCandidate = {
  rootBid: { priority: 24586, mac: '02:00:00:00:00:ff' }, totalRootCost: 4,
  senderBid: { priority: 32778, mac: '02:00:00:00:00:ff' },
  senderPortId: { priority: 112, number: 4095 }, receiverPortId: { priority: 112, number: 4095 },
};
const high: RootPortCandidate = {
  rootBid: { priority: 28682, mac: '02:00:00:00:00:01' }, totalRootCost: 8,
  senderBid: { priority: 36874, mac: '02:00:00:00:00:01' },
  senderPortId: { priority: 128, number: 1 }, receiverPortId: { priority: 128, number: 1 },
};

describe('Rapid PVST+ root-port priority comparison', () => {
  it.each(fields)('decides on %s when all earlier fields tie and every later field favors the other report', field => {
    expect(fields).toEqual(crossed.compare.order);
    const ties = Object.fromEntries(fields.slice(0, fields.indexOf(field)).map(key => [key, low[key]]));
    const left = { ...high, ...ties, [field]: low[field] };
    const right = { ...low, ...ties, [field]: high[field] };
    expect(compareRootPortCandidates(left, right)).toEqual({ decidingField: field, order: -1 });
    expect(compareRootPortCandidates(right, left)).toEqual({ decidingField: field, order: 1 });
  });

  it.each(['rootBid', 'senderBid'] as const)('compares all MAC octets on equal %s priority', field => {
    const first = { ...low, [field]: { priority: low[field].priority, mac: '02:00:00:01:00:ff' } };
    const second = { ...low, [field]: { priority: low[field].priority, mac: '02:00:00:02:00:01' } };
    expect(compareRootPortCandidates(first, second)).toEqual({ decidingField: field, order: -1 });
  });

  it.each(['senderPortId', 'receiverPortId'] as const)('compares numeric port numbers on equal %s priority', field => {
    const first = { ...low, [field]: { priority: 128, number: 9 } };
    const second = { ...low, [field]: { priority: 128, number: 10 } };
    expect(compareRootPortCandidates(first, second)).toEqual({ decidingField: field, order: -1 });
  });

  it('reports a complete tie for equal decoded fields', () => {
    expect(compareRootPortCandidates(low, structuredClone(low))).toEqual({ decidingField: null, order: 0 });
  });

  it('compares only designated peers’ settled reports in the original triangle', () => {
    const physical = topologies.find(t => t.id === profile.topologyId) as scenarioTopology;
    const tree = settleSpanningTree(physical, profile.vlanId, profile.bridges);
    if (tree.kind === 'authoring-error') throw Error(tree.reason);
    expect(tree.rootPortComparisons).toEqual([{ bridgeId: 'spec002:C', selectedPortId: 'spec002:C1',
      otherPortId: 'spec002:C2', decidingField: 'totalRootCost' }]);
  });

  it.each([false, true])('settles the authored crossed cables against the four-end T011 sheet (reverse input %s)', reversed => {
    const topology = structuredClone(topologies.find(t => t.id === crossed.id)) as scenarioTopology;
    const settings = structuredClone(profile.bridges).filter(b => topology.devices.some(d => d.id === b.bridgeId));
    if (reversed) {
      topology.links.reverse().forEach(span => span.ends.reverse());
      settings.reverse().forEach(b => b.ports.reverse());
    }
    const tree = settleSpanningTree(topology, profile.vlanId, settings);
    if (tree.kind === 'authoring-error') throw Error(tree.reason);
    expect(tree.vid).toBe(crossed.vlan);
    expect(label(tree.rootBridgeId)).toBe(crossed.settled.root);
    expect(Object.fromEntries(tree.bridges.map(b => [label(b.bridgeId), b.rootCost]))).toEqual(crossed.settled.rootCosts);
    expect(Object.fromEntries(tree.bridges.map(b => [label(b.bridgeId), b.rootPort && label(b.rootPort)]))).toEqual(crossed.settled.rootPorts);
    expect(Object.fromEntries(tree.segments.flatMap(s => s.ports.map(p => [label(p.portId), [p.role, p.state]])))).toEqual(crossed.settled.ends);
    expect(tree.segments.filter(s => s.forwarding).map(s => label(s.linkId))).toEqual(crossed.settled.forwardingCables);
    expect(tree.rootPortComparisons).toEqual([{ bridgeId: 'spec002:C', selectedPortId: 'spec002:' + crossed.compare.winner,
      otherPortId: 'spec002:C1', decidingField: crossed.compare.decidingField }]);
    const reports = tree.segments.map(({ report, ports }) => {
      const receiver = ports.find(p => p.portId === report.to)!;
      expect(report.costViaReceiver).toBe(4);
      return { sender: label(report.from), receiver: label(report.to), rootBid: report.rootBid, senderBid: report.senderBid,
        senderPortId: report.senderPortId, receiverPortId: receiver.protocolPortId, advertisedCost: report.advertisedCost };
    });
    expect(reports).toHaveLength(crossed.initial.reportsAtCedar.length);
    expect(reports).toEqual(expect.arrayContaining(crossed.initial.reportsAtCedar));
  });
});
