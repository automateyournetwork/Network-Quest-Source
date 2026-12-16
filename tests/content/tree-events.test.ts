// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import deck from '../fixtures/spec002/tree-events.json';
import stable from '../fixtures/spec002/tree-stable.json';

const { profile, settledTree } = stable;
const { linkLoss, rootLoss, crossedPorts, secondVlan } = deck;
const cost = profile.spanDefaults.receivingCost;
type Cable = { id: string; ends: string[] };
type EndTable = Record<string, (string | null)[]>;

interface PaperTree {
  root: string;
  rootCosts: Record<string, number>;
  rootPorts: Record<string, string | null>;
  ends: EndTable;
  forwardingCables: string[];
}

// The paths and designated ends are hand-derived below for each case. Each path
// lists the local port used at every bridge on the way to the elected root.
function checkTree(tree: PaperTree, cables: Cable[], paths: Record<string, string[]>,
  designated: string[], downEnds: string[] = []) {
  const roots = Object.keys(paths).filter(bridge => paths[bridge]!.length === 0);
  expect(roots).toEqual([tree.root]);
  expect(tree.rootCosts).toEqual(Object.fromEntries(Object.entries(paths).map(
    ([bridge, path]) => [bridge, path.length * cost])));
  const rootPorts = Object.fromEntries(Object.entries(paths).map(([bridge, path]) => [bridge, path[0] ?? null]));
  expect(tree.rootPorts).toEqual(rootPorts);

  const ends = cables.flatMap(cable => cable.ends);
  expect(new Set(ends).size).toBe(ends.length);
  expect(Object.keys(tree.ends).sort()).toEqual(ends.sort());
  for (const [bridge, path] of Object.entries(paths)) {
    let current = bridge;
    for (const port of path) {
      expect(port[0]).toBe(current);
      const cable = cables.find(span => span.ends.includes(port))!;
      current = cable.ends.find(end => end !== port)![0]!;
    }
    expect(current).toBe(tree.root);
  }
  for (const end of ends) {
    if (downEnds.includes(end)) {
      expect(tree.ends[end]).toEqual([null, null]);
    } else {
      const role = designated.includes(end) ? 'designated' : end === rootPorts[end[0]!] ? 'root' : 'alternate';
      expect(tree.ends[end]).toEqual([role, role === 'alternate' ? 'discarding' : 'forwarding']);
    }
  }
  const forwarding = cables.filter(span => span.ends.every(end => tree.ends[end]![1] === 'forwarding'));
  expect(tree.forwardingCables.slice().sort()).toEqual(forwarding.map(span => span.id).sort());
}

describe('T011 authored Rapid PVST+ changes and transfers', () => {
  it('uses the accepted VLAN 10 tree and source editions as inputs', () => {
    for (const record of [deck.baseline, deck.sourceRegister]) {
      const bytes = readFileSync(new URL('../../' + record.path, import.meta.url));
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(record.sha256);
    }
    expect(deck.baseline.profileId).toBe(stable.profileId);
    expect(deck.baseline.initialTree).toBe('settledTree');
    expect(deck.sourceRegister.sha256).toBe(stable.sourceRegister.sha256);
    expect(profile.spanDefaults.portPriority).toBe(128);
    expect(cost).toBe(4);
  });

  it('withdraws both ends of AC and retains the two-span path to Alder', () => {
    expect(linkLoss.change).toMatchObject({ action: 'lose-cable', cable: 'AC' });
    expect(linkLoss.paused.absentBridges).toEqual([]);
    expect(linkLoss.paused.downEnds).toEqual(profile.cables.find(span => span.id === 'AC')!.ends);
    checkTree(linkLoss.settled, profile.cables, { A: [], B: ['B1'], C: ['C2', 'B1'] },
      ['A1', 'B2'], ['A2', 'C1']);
  });

  it('withdraws both spans incident to Alder and elects Birch by its lower MAC', () => {
    expect(rootLoss.change).toMatchObject({ action: 'lose-bridge', bridge: 'A' });
    expect(rootLoss.paused.absentBridges).toEqual(['A']);
    const incident = profile.cables.filter(span => span.ends.some(end => end.startsWith('A')));
    expect(rootLoss.paused.downEnds.slice().sort()).toEqual(incident.flatMap(span => span.ends).sort());
    const { B, C } = settledTree.bridges;
    expect(B.bid.split('/')[0]).toBe(C.bid.split('/')[0]);
    const macBytes = (bid: string) => Buffer.from(bid.split('/')[1]!.replaceAll(':', ''), 'hex');
    expect(macBytes(B.bid).compare(macBytes(C.bid))).toBeLessThan(0);
    checkTree(rootLoss.settled, profile.cables, { B: [], C: ['C2'] }, ['B2'], ['A1', 'B1', 'A2', 'C1']);
  });

  for (const scenario of [linkLoss, rootLoss]) {
    it(scenario.id + ' distinguishes the paused reading from the settled BPDU at C2', () => {
      const { paused, advance, settled } = scenario;
      const before = settledTree.reports.find(report => report.to === 'C2')!;
      expect(paused.phase).toBe('converging');
      expect(paused.ends).toEqual(Object.fromEntries(Object.entries(settledTree.ends).map(
        ([end, reading]) => [end, paused.downEnds.includes(end) ? [null, null] : [reading.role, reading.state]])));
      expect(paused.lastReadingAtC2).toEqual({
        configurationRevision: profile.configurationRevision,
        role: settledTree.ends.C2.role, state: settledTree.ends.C2.state,
        reportFrom: before.from, root: settledTree.root, advertisedCost: before.advertisedCost,
      });
      const bids = settledTree.bridges;
      const root = scenario === linkLoss ? bids.A : bids.B;
      expect(advance.reportAtC2).toEqual({
        from: 'B2', rootBid: root.bid, advertisedCost: settled.rootCosts.B,
        senderBid: bids.B.bid, senderPortId: settledTree.ends.B2.portId,
      });
      expect(advance.reportAtC2.advertisedCost + cost).toBe(settled.rootCosts.C);
    });

    it(scenario.id + ' traces the fresh probe and its learned return before confirming', () => {
      const { change, paused, advance, settled, probe, reply, stations } = scenario;
      expect([scenario.vlan, scenario.attempt]).toEqual([profile.vlan, profile.attempt]);
      expect([change.step, advance.step, probe.step, reply.step]).toEqual([1, 2, 3, 4]);
      expect([advance.action, probe.action, reply.action]).toEqual(['step-to-settled', 'send-probe', 'return-echo']);
      expect([change.configurationRevision, reply.configurationRevision]).toEqual([2, 2]);
      expect([paused.currentService, settled.currentService, probe.currentService, reply.currentService])
        .toEqual(['unconfirmed', 'unconfirmed', 'unconfirmed', 'confirmed']);
      expect(reply.echoOf).toBe(probe.id);
      expect(linkLoss.probe.id).not.toBe(rootLoss.probe.id);
      const target = scenario === linkLoss ? 'A3' : 'B3';
      expect([stations.requester.port, stations.responder.port]).toEqual(['C3', target]);
      expect(stations.requester.mac).not.toBe(stations.responder.mac);
      expect([probe.receivedAt, reply.receivedAt]).toEqual([target, 'C3']);
      const transit = profile.cables.filter(cable => settled.forwardingCables.includes(cable.id));
      const available = [...transit.flatMap(cable => cable.ends), 'C3', target];
      let arrival = 'C3';
      const requesterRows: Record<string, string> = {};
      const responderRows: Record<string, string> = {};
      for (const hop of probe.hops) {
        const [ingress, egress] = hop as [string, string];
        expect(ingress).toBe(arrival);
        const bridge = ingress[0]!;
        expect(requesterRows[bridge]).toBeUndefined();
        requesterRows[bridge] = ingress;
        expect(available.filter(port => port[0] === bridge && port !== ingress)).toEqual([egress]);
        const cable = transit.find(span => span.ends.includes(egress));
        arrival = cable ? cable.ends.find(end => end !== egress)! : egress;
      }
      expect(arrival).toBe(probe.receivedAt);
      expect(reply.hops).toEqual(probe.hops.slice().reverse().map(([ingress, egress]) => [egress, ingress]));
      for (const [ingress, egress] of reply.hops as [string, string][]) {
        const bridge = ingress[0]!;
        responderRows[bridge] = ingress;
        expect(egress).toBe(requesterRows[bridge]);
      }
      expect(scenario.finalFdbByStation).toEqual({ requester: requesterRows, responder: responderRows });
    });
  }

  it('compares the two received vectors through the first unequal field', () => {
    const { initial, compare, settled } = crossedPorts;
    expect([crossedPorts.vlan, initial.bridges, initial.bundle]).toEqual([10, ['A', 'C'], false]);
    expect(initial.cables.map(cable => cable.ends)).toEqual([['A1', 'C2'], ['A2', 'C1']]);
    expect(compare.order).toEqual(['rootBid', 'totalRootCost', 'senderBid', 'senderPortId', 'receiverPortId']);
    expect(initial.reportsAtCedar).toHaveLength(2);
    for (const { ends: [sender, receiver] } of initial.cables) {
      const report = initial.reportsAtCedar.find(row => row.receiver === receiver);
      expect(report).toEqual({
        receiver, sender, rootBid: settledTree.bridges.A.bid, advertisedCost: 0, senderBid: settledTree.bridges.A.bid,
        senderPortId: '128.' + sender!.slice(1), receiverPortId: '128.' + receiver!.slice(1),
      });
    }
    const [better, other] = initial.reportsAtCedar.slice().sort((left, right) =>
      Number(left.senderPortId.split('.')[1]) - Number(right.senderPortId.split('.')[1]));
    expect(better!.receiverPortId).toBe('128.2');
    expect(other!.receiverPortId).toBe('128.1');
    expect([compare.decidingField, compare.winner]).toEqual(['senderPortId', better!.receiver]);
    checkTree(settled, initial.cables, { A: [], C: ['C2'] }, ['A1', 'A2']);
  });

  it('derives two simultaneous trees from the same three live cables', () => {
    const { initial, compare, settledVlan20: tree } = secondVlan;
    expect(initial.cables).toEqual(profile.cables.map(cable => cable.id));
    expect(initial.vlansOnEveryCable).toEqual([10, 20]);
    expect(secondVlan.settledVlan10).toBe('baseline.initialTree');
    expect(initial.basePriorityByVlan[10]).toEqual(Object.fromEntries(profile.bridges.map(b => [b.id, b.basePriority])));
    const priorities: Record<string, number> = initial.basePriorityByVlan[20];
    expect(priorities).toEqual({ A: 24576, B: 32768, C: 20480 });
    expect(tree.vlan).toBe(20);
    expect(tree.bids).toEqual(Object.fromEntries(profile.bridges.map(b =>
      [b.id, (priorities[b.id]! + tree.vlan) + '/' + b.mac])));
    checkTree(tree, profile.cables, { A: ['A2'], B: ['B2'], C: [] }, ['A1', 'C1', 'C2']);
    expect(compare.observationsAtC2).toEqual([
      { vlan: 10, role: settledTree.ends.C2.role, state: settledTree.ends.C2.state,
        ordinaryTransit: settledTree.forwardingCables.includes('BC') },
      { vlan: 20, role: tree.ends.C2[0], state: tree.ends.C2[1], ordinaryTransit: tree.forwardingCables.includes('BC') },
    ]);
  });
});
