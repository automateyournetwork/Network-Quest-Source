// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import deck from '../fixtures/spec002/tree-stable.json';

const { profile, settledTree, observations } = deck;
const { portPriority, receivingCost } = profile.spanDefaults;
const bidRank = profile.bridges.map(bridge => {
  const priority = bridge.basePriority + profile.vlan;
  const bytes = Buffer.alloc(8);
  bytes.writeUInt16BE(priority);
  Buffer.from(bridge.mac.replaceAll(':', ''), 'hex').copy(bytes, 2);
  return { ...bridge, bytes, bid: priority + '/' + bridge.mac };
}).sort((left, right) => left.bytes.compare(right.bytes));
const root = bidRank[0]!;
const portId = (end: string) => portPriority + '.' + end.slice(1);

// In this triangle each nonroot has exactly two simple paths to the root.
// Count the receiving ports on those paths using only the supplied cables.
function paperBridge(id: string) {
  const bridge = bidRank.find(candidate => candidate.id === id)!;
  if (id === root.id) return { bid: bridge.bid, root: id, rootCost: 0, rootPort: null };
  const routes = profile.cables.filter(link => link.ends.some(end => end[0] === id)).map(link => {
    const local = link.ends.find(end => end[0] === id)!;
    const peer = link.ends.find(end => end !== local)!;
    const spans = peer[0] === root.id ? 1 : 2;
    return { local, cost: spans * receivingCost };
  }).sort((left, right) => left.cost - right.cost);
  return { bid: bridge.bid, root: root.id, rootCost: routes[0]!.cost, rootPort: routes[0]!.local };
}

describe('T010 settled VLAN 10 paper answers', () => {
  it('pins the DL06 source register, bridge configuration and six distinct ends', () => {
    const bytes = readFileSync(new URL('../../content/spec002/sources.json', import.meta.url));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(deck.sourceRegister.sha256);
    expect(profile.protocol).toBe('Cisco Rapid PVST+');
    expect(profile.vlan).toBe(10);
    expect(profile.phase).toBe('settled');
    expect(profile.spanDefaults).toEqual({
      medium: 'copper', linkUp: true, type: 'point-to-point', duplex: 'full', receivingCost: 4, portPriority: 128,
    });
    expect(profile.bridges.map(b => [b.id, b.name, b.basePriority, b.mac])).toEqual([
      ['A', 'Alder', 24576, '02:00:00:00:00:30'],
      ['B', 'Birch', 32768, '02:00:00:00:00:10'],
      ['C', 'Cedar', 32768, '02:00:00:00:00:20'],
    ]);
    expect(profile.cables.map(link => [link.id, ...link.ends.slice().sort()]).sort()).toEqual([
      ['AB', 'A1', 'B1'], ['AC', 'A2', 'C1'], ['BC', 'B2', 'C2'],
    ]);
    expect(Object.keys(settledTree.ends).sort()).toEqual(profile.cables.flatMap(link => link.ends).sort());
  });

  it('ranks the full eight-byte BIDs and counts the receiver costs to the root', () => {
    expect(bidRank.map(bridge => bridge.id)).toEqual(['A', 'B', 'C']);
    expect(settledTree.root).toBe(root.id);
    expect(settledTree.bridges).toEqual(Object.fromEntries(bidRank.map(b => [b.id, paperBridge(b.id)])));
  });

  it.each(profile.cables)('$id elects one designated end and advertises its own cost', cable => {
    const [sender, receiver] = cable.ends.slice().sort((a, b) => {
      const costDifference = paperBridge(a[0]!).rootCost - paperBridge(b[0]!).rootCost;
      const rank = (end: string) => bidRank.findIndex(bridge => bridge.id === end[0]);
      return costDifference || rank(a) - rank(b);
    }) as [string, string];
    for (const end of [sender, receiver]) {
      const bridge = paperBridge(end[0]!);
      const role = end === sender ? 'designated' : end === bridge.rootPort ? 'root' : 'alternate';
      const forwarding = role !== 'alternate';
      expect(settledTree.ends).toHaveProperty(end, {
        portId: portId(end), role, state: forwarding ? 'forwarding' : 'discarding',
        learnDataSource: forwarding, ordinaryDataEligible: forwarding,
      });
    }
    const bridge = paperBridge(sender[0]!);
    expect(settledTree.reports.filter(report => cable.ends.includes(report.from))).toEqual([{
      from: sender, to: receiver, rootBid: root.bid, advertisedCost: bridge.rootCost,
      senderBid: bridge.bid, senderPortId: portId(sender), costViaReceiver: bridge.rootCost + receivingCost,
    }]);
  });

  it('distinguishes the live BC span from the two ordinary transit paths', () => {
    expect(settledTree.reports).toHaveLength(profile.cables.length);
    const ends: Record<string, { state: string }> = settledTree.ends;
    const usable = profile.cables.filter(cable => cable.ends.every(end => ends[end]?.state === 'forwarding'));
    expect(settledTree.forwardingCables.slice().sort()).toEqual(usable.map(cable => cable.id).sort());
    expect(settledTree.forwardingCables.slice().sort()).toEqual(['AB', 'AC']);
  });

  it('refreshes the designated BPDU information on C2 while retaining C1 at cost 4', () => {
    const control = observations.quietControl;
    expect(control.action).toEqual({ kind: 'receive-bpdu', reportFrom: 'B2', ingress: 'C2' });
    const report = settledTree.reports.find(r => r.from === control.action.reportFrom && r.to === control.action.ingress)!;
    expect(report.costViaReceiver).toBe(8);
    expect(report.costViaReceiver).toBeGreaterThan(paperBridge('C').rootCost);
    expect(control.events).toEqual(['receive-bpdu', 'process-on-cedar', 'refresh-designated-information-on-C2', 'retain-root-port-C1']);
    expect([control.initialFdb, control.fdbAfter, control.ordinaryEgress]).toEqual([[], [], []]);
  });

  it('discards a good ordinary broadcast arriving at the same live C2 without learning', () => {
    const data = observations.quietData;
    expect(data.action).toEqual({
      kind: 'receive-ordinary', from: 'B2', ingress: 'C2', source: '02:00:00:00:10:44',
      destination: 'ff:ff:ff:ff:ff:ff', integrity: 'good', admittedVlan: profile.vlan,
    });
    expect(data.events).toEqual(['receive-ordinary', 'admit-vlan-10', 'discard-at-C2']);
    expect([data.initialFdb, data.fdbAfter, data.ordinaryEgress]).toEqual([[], [], []]);
  });

  it('delivers a learned Birch unicast locally and refreshes only the sending station', () => {
    const local = observations.birchLocal;
    const { ingress, source, destination, integrity, admittedVlan } = local.action;
    expect([local.action.kind, integrity, admittedVlan, ingress]).toEqual(['receive-ordinary', 'good', profile.vlan, 'B3']);
    expect(local.access).toEqual([
      { port: 'B3', vlan: profile.vlan, state: 'forwarding', station: source },
      { port: 'B4', vlan: profile.vlan, state: 'forwarding', station: destination },
    ]);
    expect(source).not.toBe(destination);
    expect(local.initialFdb).toEqual(local.access.map(station => ({
      mac: station.station, port: station.port, lastSeenStep: profile.virtualStep,
    })));
    const learnedPort = local.initialFdb.find(row => row.mac === destination)!.port;
    expect(local.events).toEqual(['receive-ordinary', 'admit-vlan-10', 'refresh-source-at-' + ingress,
      'destination-hit-' + learnedPort, 'forward-at-' + learnedPort, 'receive-at-station']);
    expect(local.ordinaryEgress).toEqual([learnedPort]);
    expect(local.bridgePath).toEqual(['B']);
    expect(local.fdbAfter).toEqual(local.initialFdb.map(row => row.mac === source
      ? { ...row, lastSeenStep: profile.virtualStep + 1 } : row));
  });
});
