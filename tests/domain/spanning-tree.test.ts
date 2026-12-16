// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import topologies from '../../content/spec002/topologies.json';
import profile from '../../content/spec002/canopy-tree.json';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import { createForwardingDatabase } from '../../src/domain/forwarding-database';
import { replayLinkTrace } from '../../src/domain/link-trace';
import { settleSpanningTree } from '../../src/domain/spanning-tree';
import { exchangeCapture, id } from '../fixtures/spec002/exchange';
import stable from '../fixtures/spec002/tree-stable.json';
import events from '../fixtures/spec002/tree-events.json';

const topology = topologies.find(t => t.id === profile.topologyId) as scenarioTopology;
const label = (value: string) => value.replace(/^spec002:/, '');
const oracle = stable.settledTree;

function settle(physical = topology, settings = profile.bridges, vlan = profile.vlanId) {
  const result = settleSpanningTree(physical, vlan, settings);
  if (result.kind === 'authoring-error') throw Error(result.reason);
  return result;
}

describe('Canopy Rapid PVST+ settled instance', () => {
  it('derives three BIDs, three path costs, six endpoint readings and three advertisements from the exercise', () => {
    const tree = settle();
    expect([profile.profileId, topology.roomId, tree.vid]).toEqual([stable.profileId, stable.profile.room, stable.profile.vlan]);
    expect(label(tree.rootBridgeId)).toBe(oracle.root);
    expect(Object.fromEntries(tree.bridges.map(b => [label(b.bridgeId), {
      bid: b.bid, root: label(tree.rootBridgeId), rootCost: b.rootCost, rootPort: b.rootPort && label(b.rootPort),
    }]))).toEqual(oracle.bridges);
    const ends = tree.segments.flatMap(span => span.ports);
    expect(ends.every(end => end.processesBpdu)).toBe(true);
    expect(Object.fromEntries(ends.map(end => [label(end.portId), {
      portId: end.protocolPortId, role: end.role, state: end.state, learnDataSource: end.learnDataSource,
      ordinaryDataEligible: end.ordinaryDataEligible,
    }]))).toEqual(oracle.ends);
    expect(tree.segments.map(({ report }) => ({ ...report, from: label(report.from), to: label(report.to) }))).toEqual(oracle.reports);
    expect(tree.segments.filter(span => span.forwarding).map(span => label(span.linkId))).toEqual(oracle.forwardingCables);
  });

  it('retains the same designated sender and all six roles when links, ends, devices and settings are reordered', () => {
    const physical = structuredClone(topology);
    physical.devices.reverse();
    physical.links.reverse().forEach(link => link.ends.reverse());
    const settings = structuredClone(profile.bridges).reverse();
    settings.forEach(b => b.ports.reverse());
    const baseline = settle();
    const reversed = settle(physical, settings);
    expect(reversed.bridges).toEqual(baseline.bridges);
    expect(reversed.segments.reverse()).toEqual(baseline.segments);
  });

  it('adds the receiving cost to the sender report and selects a lower-cost indirect path', () => {
    const settings = structuredClone(profile.bridges);
    settings[2]!.ports[0]!.receivingCost = 12;
    settings[2]!.ports[1]!.receivingCost = 3;
    const result = settle(topology, settings);
    expect(result.bridges.find(b => b.bridgeId === id('C'))).toMatchObject({ rootCost: 7, rootPort: id('C2') });
    expect(result.segments.find(s => s.linkId === id('BC'))?.report).toMatchObject({ advertisedCost: 4, costViaReceiver: 7 });
    expect(result.segments.find(s => s.linkId === id('AC'))?.report).toMatchObject({ advertisedCost: 0, costViaReceiver: 12 });
    expect(result.segments.filter(s => s.forwarding).map(s => label(s.linkId))).toEqual(['AB', 'BC']);
  });

  it('breaks equal received costs by the sender BID before comparing port IDs', () => {
    const settings = structuredClone(profile.bridges);
    settings[2]!.ports[0]!.receivingCost = 8;
    settings[2]!.ports[1]!.priority = 0;
    const result = settle(topology, settings);
    expect(result.bridges.find(b => b.bridgeId === id('C'))).toMatchObject({ rootCost: 8, rootPort: id('C1') });
  });

  it('compares sending port IDs before crossed receiving port IDs on parallel spans', () => {
    const physical = structuredClone(topology);
    const settings = structuredClone(profile.bridges).filter(b => b.bridgeId !== id('B'));
    physical.devices = physical.devices.filter(d => settings.some(s => s.bridgeId === d.id));
    physical.links = [
      { id: id('first'), medium: 'copper', ends: [id('A1'), id('C2')] },
      { id: id('second'), medium: 'copper', ends: [id('A2'), id('C1')] },
    ];
    expect(settle(physical, settings).bridges[1]).toMatchObject({ rootPort: id('C2'), rootCost: 4 });
    settings[0]!.ports[1]!.priority = 16;
    expect(settle(physical, settings).bridges[1]).toMatchObject({ rootPort: id('C1'), rootCost: 4 });
  });

  it('derives the independent VLAN 20 answers over the same three cables and preserves VLAN 10', () => {
    const physical = structuredClone(topology);
    const vlan20 = id('VLAN-20');
    physical.vlans.push({ id: vlan20, vid: 20 });
    physical.devices.flatMap(device => device.ports).forEach(port => port.membership.allowedVlanIds?.push(vlan20));
    const settings = structuredClone(profile.bridges);
    settings[2]!.basePriority = events.secondVlan.initial.basePriorityByVlan[20].C;
    const before = settle(physical);
    const result = settle(physical, settings, vlan20);
    const expected = events.secondVlan.settledVlan20;
    expect(label(result.rootBridgeId)).toBe(expected.root);
    expect(Object.fromEntries(result.bridges.map(b => [label(b.bridgeId), b.bid]))).toEqual(expected.bids);
    expect(Object.fromEntries(result.bridges.map(b => [label(b.bridgeId), b.rootPort && label(b.rootPort)]))).toEqual(expected.rootPorts);
    expect(Object.fromEntries(result.bridges.map(b => [label(b.bridgeId), b.rootCost]))).toEqual(expected.rootCosts);
    expect(Object.fromEntries(result.segments.flatMap(s => s.ports.map(p => [label(p.portId), [p.role, p.state]])))).toEqual(expected.ends);
    expect(result.segments.filter(s => s.forwarding).map(s => label(s.linkId))).toEqual(expected.forwardingCables);
    expect(settle(physical)).toEqual(before);
  });

  it('processes B2’s control report at C2 while discarding ordinary broadcast there and forwarding learned Birch traffic locally', () => {
    const tree = settle();
    const { quietControl, quietData, birchLocal } = stable.observations;
    const bc = tree.segments.find(s => s.linkId === id('BC'))!;
    expect(bc.report).toMatchObject({ from: id(quietControl.action.reportFrom), to: id(quietControl.action.ingress) });
    expect(bc.ports.find(p => p.portId === bc.report.to)).toMatchObject({ processesBpdu: true, ordinaryDataEligible: false });
    const fdbRow = (row: typeof birchLocal.initialFdb[number]) => ({
      kind: 'dynamic' as const, portId: id(row.port), vid: tree.vid, mac: row.mac, lastSeenTick: row.lastSeenStep,
    });
    const bridges = tree.bridges.map(b => {
      const local = b.bridgeId === id('B');
      const database = createForwardingDatabase(b.bridgeId, 0, 10, local ? birchLocal.initialFdb.map(fdbRow) : []);
      if (database.kind === 'authoring-error') throw Error(database.reason);
      const ports = tree.segments.flatMap(s => s.ports.filter(p => p.bridgeId === b.bridgeId).map(p => [p.portId, p.state] as const));
      if (local) for (const access of birchLocal.access) ports.push([id(access.port), 'forwarding']);
      return { database, states: { [tree.vlanId]: Object.fromEntries(ports) } };
    });
    const scenario = { profileId: profile.profileId, topology, caseId: 'stable-data', configurationRevision: 1, attempt: 1, bridges };
    for (const [example, bridge, expectedRows] of [[quietData, 'C', []], [birchLocal, 'B', birchLocal.fdbAfter]] as const) {
      const action = example.action;
      const trace = replayLinkTrace(scenario, [{ kind: 'receive', stepId: 'observe', tick: 1, ingressPortId: id(action.ingress),
        capture: exchangeCapture(action.source, action.destination, null), captureFcs: 'included' }]);
      if (trace.kind === 'authoring-error') throw Error(trace.reason);
      expect(trace.steps).toHaveLength(1);
      const step = trace.steps[0]!;
      expect(step).toMatchObject({ observerId: id(bridge), classifiedVlan: { id: tree.vlanId, vid: tree.vid } });
      expect(step.egress.map(copy => label(copy.portId))).toEqual(example.ordinaryEgress);
      expect(step.databaseAfter.rows).toEqual(expectedRows.map(fdbRow));
      expect(step.events).toContain(bridge === 'C' ? 'discard-ingress' : 'forward-unicast');
    }
    expect(settle()).toEqual(tree);
  });

  it.each(['missing connection', 'port used twice', 'missing config', 'group bridge MAC', 'duplicate BID',
    'repeated port number', 'invalid priority', 'invalid cost', 'tag mismatch', 'disconnected bridge'])('rejects %s', defect => {
    const physical = structuredClone(topology);
    const settings = structuredClone(profile.bridges);
    switch (defect) {
      case 'missing connection': physical.links.shift(); break;
      case 'port used twice': physical.links[1]!.ends[0] = id('A1'); break;
      case 'missing config': settings[0]!.ports.pop(); break;
      case 'group bridge MAC': settings[0]!.mac = '01:00:5e:00:00:01'; break;
      case 'duplicate BID': settings[1]!.mac = settings[2]!.mac; break;
      case 'repeated port number': settings[0]!.ports[1]!.number = 1; break;
      case 'invalid priority': settings[0]!.basePriority = 4097; break;
      case 'invalid cost': settings[0]!.ports[0]!.receivingCost = 0; break;
      case 'tag mismatch': physical.devices[0]!.ports[0]!.membership.tagNative = true; break;
      case 'disconnected bridge':
        physical.devices.push({ id: id('D'), kind: 'bridge', ports: [] });
        settings.push({ bridgeId: id('D'), name: 'D', mac: '02:00:00:00:00:40', basePriority: 32768, ports: [] });
        break;
    }
    expect(settleSpanningTree(physical, profile.vlanId, settings).kind).toBe('authoring-error');
  });
});
