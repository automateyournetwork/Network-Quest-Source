// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
//
// T144 · City network transfer suite.
//
// Every case here uses stations, VLANs, bridge identifiers or destinations that no authored room,
// scripted solution or frozen oracle uses. Each expected value was derived on paper from the
// 802.1D/802.1Q/RFC 826 rule it names, before the evaluator was run, and is written out
// literally below. Nothing is read from content/spec002 answers or the scripted solutions
// except the Quay station table (fixed hardware of the room, not an answer).
import { describe, expect, it } from 'vitest';
import quay from '../../content/spec002/quay-neighbors.json';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import { selectOrdinaryEgress, type VlanPortStates } from '../../src/domain/bridge-forwarding';
import { compareBridgeIds, compareRootPortCandidates } from '../../src/domain/bridge-priority';
import { createForwardingDatabase, stepForwardingDatabase, type ForwardingDatabase } from '../../src/domain/forwarding-database';
import { resolveQuayDelivery, setQuayLetterDestination, type NeighborRow } from '../../src/domain/neighbor-resolution';
import { settleSpanningTree, type TreeBridgeConfig } from '../../src/domain/spanning-tree';
import { admitVlanFrame } from '../../src/domain/vlan-port';
import { exchangeCapture } from '../fixtures/spec002/exchange';

const id = (label: string | number) => 'spec002:' + label;
const copper = 'copper' as const;

// Locally administered, individual addresses that no deck uses.
const M = {
  a: '02:7e:00:00:00:a1', b: '02:7e:00:00:00:b2', c: '02:7e:00:00:00:c3',
  d: '02:7e:00:00:00:d4', e: '02:7e:00:00:00:e5', f: '02:7e:00:00:00:f6',
} as const;
const BROADCAST = 'ff:ff:ff:ff:ff:ff';

function access(port: string, vlan: number) {
  return { id: id(port), medium: copper, membership: { mode: 'access' as const, dataVlanId: id('VLAN-' + vlan) } };
}
function trunk(port: string, allowed: number[], native: number) {
  return { id: id(port), medium: copper, membership: {
    mode: 'trunk' as const, allowedVlanIds: allowed.map(v => id('VLAN-' + v)), nativeVlanId: id('VLAN-' + native), tagNative: false,
  } };
}
function nic(port: string) {
  return { id: id(port + '-host'), kind: 'host' as const, ports: [{ id: id(port + '-nic'), medium: copper, membership: { mode: 'endpoint' as const } }] };
}

/** One learning bridge, four access ports, all VLAN 70 (a VLAN no authored room uses). */
function singleBridge(): scenarioTopology {
  const names = ['q1', 'q2', 'q3', 'q4'];
  return {
    id: id('transfer-single'), roomId: id('C03'), vlans: [{ id: id('VLAN-70'), vid: 70 }],
    devices: [{ id: id('QB'), kind: 'bridge', ports: names.map(n => access(n, 70)) }, ...names.map(nic)],
    links: names.map(n => ({ id: id(n + '-cable'), medium: copper, ends: [id(n), id(n + '-nic')] })),
    observationPortIds: names.map(id),
  };
}
const singleStates = (): VlanPortStates => ({ [id('VLAN-70')]: Object.fromEntries(['q1', 'q2', 'q3', 'q4'].map(n => [id(n), 'forwarding' as const])) });

function fresh(bridge: string, lifetime = 10): ForwardingDatabase {
  const db = createForwardingDatabase(id(bridge), 0, lifetime, []);
  if (db.kind === 'authoring-error') throw new Error(db.reason);
  return db;
}

/** Deliver one frame to a bridge, apply learning, then select egress. */
function receive(scenario: scenarioTopology, states: VlanPortStates, db: ForwardingDatabase, tick: number,
  port: string, src: string, dst: string, tag: number | null) {
  const arrival = admitVlanFrame(scenario, id(port), exchangeCapture(src, dst, tag), 'included');
  const update = stepForwardingDatabase(scenario, db, tick, states, arrival);
  if (update.kind === 'authoring-error') throw new Error(update.reason);
  const selection = selectOrdinaryEgress(scenario, update.database, arrival, states);
  if (selection.kind === 'authoring-error') throw new Error(selection.reason);
  return { arrival, database: update.database, selection };
}
const ports = (...labels: string[]) => labels.map(id);
const rows = (db: ForwardingDatabase) => db.rows.map(r => [r.mac, r.portId, r.vid, r.lastSeenTick]).sort();

describe('novel MAC locations on a four-port bridge in VLAN 70', () => {
  const scenario = singleBridge();
  const states = singleStates();

  it('learns, unicasts, relearns a moved station, filters on the learned side and ages out', () => {
    let db = fresh('QB');
    // t1: A speaks from q1 to an unlearned B. Unknown unicast floods every other port.
    let step = receive(scenario, states, db, 1, 'q1', M.a, M.b, null);
    expect(step.selection).toMatchObject({ decision: 'flood-unknown-unicast', egress: ports('q2', 'q3', 'q4') });
    expect(rows(step.database)).toEqual([[M.a, id('q1'), 70, 1]]);
    db = step.database;

    // t2: B answers from q2. A is known on q1, so the reply goes to q1 only.
    step = receive(scenario, states, db, 2, 'q2', M.b, M.a, null);
    expect(step.selection).toMatchObject({ decision: 'forward-unicast', egress: ports('q1') });
    expect(rows(step.database)).toEqual([[M.a, id('q1'), 70, 1], [M.b, id('q2'), 70, 2]]);
    db = step.database;

    // t3: the station A is replugged at q3. The same source address now names q3, one row only.
    step = receive(scenario, states, db, 3, 'q3', M.a, M.b, null);
    expect(step.selection).toMatchObject({ decision: 'forward-unicast', egress: ports('q2') });
    expect(rows(step.database)).toEqual([[M.a, id('q3'), 70, 3], [M.b, id('q2'), 70, 2]]);
    db = step.database;

    // t4: a broadcast from C is flooded and still teaches its source.
    step = receive(scenario, states, db, 4, 'q4', M.c, BROADCAST, null);
    expect(step.selection).toMatchObject({ decision: 'flood-broadcast', egress: ports('q1', 'q2', 'q3') });
    expect(rows(step.database)).toContainEqual([M.c, id('q4'), 70, 4]);
    db = step.database;

    // t5: D, then E, speak from the same port q3 (a hub behind it). E to D must be filtered.
    step = receive(scenario, states, db, 5, 'q3', M.d, M.b, null);
    db = step.database;
    step = receive(scenario, states, db, 6, 'q3', M.e, M.d, null);
    expect(step.selection).toMatchObject({ decision: 'filter-same-ingress', egress: [] });
    db = step.database;

    // t30: far beyond the ten-tick lifetime of every row, the old B location is gone.
    const aged = stepForwardingDatabase(scenario, db, 30, states);
    if (aged.kind === 'authoring-error') throw new Error(aged.reason);
    expect(aged.database.rows).toEqual([]);
    step = receive(scenario, states, aged.database, 30, 'q1', M.f, M.b, null);
    expect(step.selection).toMatchObject({ decision: 'flood-unknown-unicast', egress: ports('q2', 'q3', 'q4') });
    expect(rows(step.database)).toEqual([[M.f, id('q1'), 70, 30]]);
  });

  it('keeps the same station in two VLANs as two independent locations', () => {
    const topo: scenarioTopology = {
      id: id('transfer-twovlan'), roomId: id('C03'),
      vlans: [{ id: id('VLAN-71'), vid: 71 }, { id: id('VLAN-72'), vid: 72 }],
      devices: [{ id: id('TB'), kind: 'bridge', ports: [trunk('t1', [71, 72], 71), access('t2', 71), access('t3', 72)] },
        ...['t1', 't2', 't3'].map(nic)],
      links: ['t1', 't2', 't3'].map(n => ({ id: id(n + '-cable'), medium: copper, ends: [id(n), id(n + '-nic')] })),
      observationPortIds: ports('t1', 't2', 't3'),
    };
    const st: VlanPortStates = {
      [id('VLAN-71')]: { [id('t1')]: 'forwarding', [id('t2')]: 'forwarding' },
      [id('VLAN-72')]: { [id('t1')]: 'forwarding', [id('t3')]: 'forwarding' },
    };
    // A is heard at t2 in VLAN 71 and (tagged 72) at the trunk in VLAN 72.
    let db = fresh('TB');
    let step = receive(topo, st, db, 1, 't2', M.a, M.b, null);
    expect(step.arrival).toMatchObject({ kind: 'admitted', vid: 71 });
    expect(step.selection).toMatchObject({ decision: 'flood-unknown-unicast', egress: ports('t1') });
    db = step.database;
    step = receive(topo, st, db, 2, 't1', M.a, M.b, 72);
    expect(step.arrival).toMatchObject({ kind: 'admitted', vid: 72 });
    // The VLAN 72 view has no entry for B, so it floods inside VLAN 72 only (t3), never t2.
    expect(step.selection).toMatchObject({ decision: 'flood-unknown-unicast', egress: ports('t3'), excluded: { [id('t2')]: 'outside-vlan' } });
    expect(rows(step.database)).toEqual([[M.a, id('t1'), 72, 2], [M.a, id('t2'), 71, 1]]);
  });
});

describe('a novel VLAN path across two bridges and a trunk', () => {
  // S1: s1a (VLAN 81), s1b (VLAN 82), trunk s1t (allowed 81 and 82, native 82).
  // S2: trunk s2t (same), s2x and s2z (VLAN 81), s2y (VLAN 82).
  const topo: scenarioTopology = {
    id: id('transfer-path'), roomId: id('C03'),
    vlans: [{ id: id('VLAN-81'), vid: 81 }, { id: id('VLAN-82'), vid: 82 }, { id: id('VLAN-83'), vid: 83 }],
    devices: [
      { id: id('S1'), kind: 'bridge', ports: [access('s1a', 81), access('s1b', 82), trunk('s1t', [81, 82], 82)] },
      { id: id('S2'), kind: 'bridge', ports: [trunk('s2t', [81, 82], 82), access('s2x', 81), access('s2y', 82), access('s2z', 81)] },
      ...['s1a', 's1b', 's2x', 's2y', 's2z'].map(nic),
    ],
    links: [
      { id: id('trunk-cable'), medium: copper, ends: [id('s1t'), id('s2t')] },
      ...['s1a', 's1b', 's2x', 's2y', 's2z'].map(n => ({ id: id(n + '-cable'), medium: copper, ends: [id(n), id(n + '-nic')] })),
    ],
    observationPortIds: ports('s1a', 's1b', 's1t', 's2t', 's2x', 's2y', 's2z'),
  };
  const v81 = id('VLAN-81'), v82 = id('VLAN-82');
  const s1: VlanPortStates = { [v81]: { [id('s1a')]: 'forwarding', [id('s1t')]: 'forwarding' }, [v82]: { [id('s1b')]: 'forwarding', [id('s1t')]: 'forwarding' } };
  const s2: VlanPortStates = {
    [v81]: { [id('s2t')]: 'forwarding', [id('s2x')]: 'forwarding', [id('s2z')]: 'forwarding' },
    [v82]: { [id('s2t')]: 'forwarding', [id('s2y')]: 'forwarding' },
  };

  it('carries VLAN 81 tagged and VLAN 82 untagged, and confines each to its members', () => {
    // A (s1a, VLAN 81) calls an unknown B. Only the trunk is a VLAN 81 neighbor at S1; s1b is outside.
    let d1 = fresh('S1'), d2 = fresh('S2');
    const out1 = receive(topo, s1, d1, 1, 's1a', M.a, M.b, null);
    expect(out1.selection).toMatchObject({ decision: 'flood-unknown-unicast', egress: ports('s1t'), excluded: { [id('s1b')]: 'outside-vlan' } });
    d1 = out1.database;

    // On the wire VLAN 81 is not the native VLAN, so it crosses the trunk with a tag of 81.
    const in2 = receive(topo, s2, d2, 1, 's2t', M.a, M.b, 81);
    expect(in2.arrival).toMatchObject({ kind: 'admitted', vid: 81, bridgeId: id('S2') });
    expect(in2.selection).toMatchObject({ decision: 'flood-unknown-unicast', egress: ports('s2x', 's2z'), excluded: { [id('s2y')]: 'outside-vlan' } });
    d2 = in2.database;
    expect(rows(d2)).toEqual([[M.a, id('s2t'), 81, 1]]);

    // B answers from s2z. S2 knows A behind the trunk, so the reply uses the trunk only.
    const back2 = receive(topo, s2, d2, 2, 's2z', M.b, M.a, null);
    expect(back2.selection).toMatchObject({ decision: 'forward-unicast', egress: ports('s2t') });
    d2 = back2.database;
    // At S1 it arrives tagged 81 on the trunk and is delivered to A at s1a only.
    const back1 = receive(topo, s1, d1, 2, 's1t', M.b, M.a, 81);
    expect(back1.selection).toMatchObject({ decision: 'forward-unicast', egress: ports('s1a') });
    expect(rows(back1.database)).toEqual([[M.a, id('s1a'), 81, 1], [M.b, id('s1t'), 81, 2]]);

    // The native VLAN 82 crosses untagged and lands in VLAN 82, never VLAN 81.
    const native = receive(topo, s2, fresh('S2'), 3, 's2t', M.c, M.d, null);
    expect(native.arrival).toMatchObject({ kind: 'admitted', vid: 82 });
    expect(native.selection).toMatchObject({ egress: ports('s2y') });
  });

  it('refuses a VLAN the trunk does not carry and a tag equal to an untagged-only native', () => {
    // VLAN 83 is defined in the topology but allowed on no port: it must not be admitted at the trunk.
    const refused = receive(topo, s2, fresh('S2'), 1, 's2t', M.e, M.f, 83);
    expect(refused.arrival.kind).toBe('rejected');
    expect(refused.selection).toMatchObject({ egress: [], excluded: {} });
    // A tagged frame at an access port is not a legal access frame in this profile.
    const tagged = receive(topo, s2, fresh('S2'), 1, 's2x', M.e, M.f, 81);
    expect(tagged.arrival.kind).not.toBe('admitted');
    expect(tagged.selection.egress).toEqual([]);
  });
});

describe('novel root elections on a four-bridge square', () => {
  // Cables: P-Q, Q-R, R-S, S-P. Every inter-bridge port has receiving cost 4.
  const topo: scenarioTopology = {
    id: id('transfer-square'), roomId: id('C09'), vlans: [{ id: id('VLAN-90'), vid: 90 }],
    devices: [
      { id: id('P'), kind: 'bridge', ports: [trunk('Pq', [90], 90), trunk('Ps', [90], 90)] },
      { id: id('Q'), kind: 'bridge', ports: [trunk('Qp', [90], 90), trunk('Qr', [90], 90)] },
      { id: id('R'), kind: 'bridge', ports: [trunk('Rq', [90], 90), trunk('Rs', [90], 90)] },
      { id: id('S'), kind: 'bridge', ports: [trunk('Sr', [90], 90), trunk('Sp', [90], 90)] },
    ],
    links: [
      { id: id('PQ'), medium: copper, ends: [id('Pq'), id('Qp')] },
      { id: id('QR'), medium: copper, ends: [id('Qr'), id('Rq')] },
      { id: id('RS'), medium: copper, ends: [id('Rs'), id('Sr')] },
      { id: id('SP'), medium: copper, ends: [id('Sp'), id('Ps')] },
    ],
    observationPortIds: [],
  };
  function config(spec: Record<string, { mac: string; base: number }>): TreeBridgeConfig[] {
    const wiring: Record<string, string[]> = { P: ['Pq', 'Ps'], Q: ['Qp', 'Qr'], R: ['Rq', 'Rs'], S: ['Sr', 'Sp'] };
    return Object.entries(spec).map(([bridge, { mac, base }]) => ({
      bridgeId: id(bridge), basePriority: base, mac,
      ports: wiring[bridge]!.map((port, index) => ({ portId: id(port), priority: 128, number: index + 1, receivingCost: 4 })),
    }));
  }
  const settle = (spec: Record<string, { mac: string; base: number }>) => {
    const result = settleSpanningTree(topo, id('VLAN-90'), config(spec));
    if (result.kind === 'authoring-error') throw new Error(result.reason);
    return result;
  };
  const strip = (value: string) => value.replace('spec002:', '');
  const summary = (tree: ReturnType<typeof settle>) => ({
    root: strip(tree.rootBridgeId),
    rootPorts: Object.fromEntries(tree.bridges.map(b => [strip(b.bridgeId), b.rootPort && strip(b.rootPort)])),
    costs: Object.fromEntries(tree.bridges.map(b => [strip(b.bridgeId), b.rootCost])),
    forwarding: tree.segments.filter(s => s.forwarding).map(s => strip(s.linkId)).sort(),
  });

  it('with equal priority the lowest MAC is root, and an equal-cost tie is broken by the sender BID', () => {
    // MACs: P 5a, Q 1f, R 3c, S 2d. Equal base priority 32768, so Q (1f) is root.
    // P and R sit one cable away (cost 4). S is two cables away by either side: via P (BID 5a)
    // or via R (BID 3c), both at cost 8. R has the lower sender BID, so S's root port faces R.
    // The S-P cable then has P (cost 4) designated and S's port discarding.
    const tree = settle({
      P: { mac: '02:00:00:00:00:5a', base: 32768 }, Q: { mac: '02:00:00:00:00:1f', base: 32768 },
      R: { mac: '02:00:00:00:00:3c', base: 32768 }, S: { mac: '02:00:00:00:00:2d', base: 32768 },
    });
    expect(summary(tree)).toEqual({
      root: 'Q', rootPorts: { P: 'Pq', Q: null, R: 'Rq', S: 'Sr' }, costs: { P: 4, Q: 0, R: 4, S: 8 },
      forwarding: ['PQ', 'QR', 'RS'],
    });
    const sp = tree.segments.find(s => s.linkId === id('SP'))!;
    expect(sp.forwarding).toBe(false);
    expect(Object.fromEntries(sp.ports.map(p => [strip(p.portId), [p.role, p.state]]))).toEqual({
      Ps: ['designated', 'forwarding'], Sp: ['alternate', 'discarding'],
    });
  });

  it('a lower priority beats a lower MAC, and the election does not depend on bridge order', () => {
    // S has the numerically highest MAC (ee) but the lowest priority value, so it is root.
    const spec = {
      P: { mac: '02:00:00:00:00:01', base: 32768 }, Q: { mac: '02:00:00:00:00:02', base: 32768 },
      R: { mac: '02:00:00:00:00:03', base: 32768 }, S: { mac: '02:00:00:00:00:ee', base: 28672 },
    };
    // Root S. P and R are one cable away. Q is two away via P or R at cost 8; P has the lower BID
    // (priority equal, MAC 01 < 03), so Q's root port faces P. The Q-R cable is blocked at Q.
    const expected = {
      root: 'S', rootPorts: { P: 'Ps', Q: 'Qp', R: 'Rs', S: null }, costs: { P: 4, Q: 8, R: 4, S: 0 },
      forwarding: ['PQ', 'RS', 'SP'],
    };
    expect(summary(settle(spec))).toEqual(expected);
    expect(summary(settle(Object.fromEntries(Object.entries(spec).reverse()) as typeof spec))).toEqual(expected);
  });

  it('compares complete bridge and port candidates field by field', () => {
    const low = { priority: 32768 + 90, mac: '02:00:00:00:00:0a' }, high = { priority: 32768 + 90, mac: '02:00:00:00:00:a0' };
    expect(compareBridgeIds(low, high)).toBeLessThan(0);
    expect(compareBridgeIds({ priority: 4096 + 90, mac: 'ff:ff:ff:ff:ff:fe' }, low)).toBeLessThan(0);
    const base = { rootBid: low, totalRootCost: 8, senderBid: high, senderPortId: { priority: 128, number: 2 }, receiverPortId: { priority: 128, number: 3 } };
    expect(compareRootPortCandidates(base, { ...base })).toEqual({ decidingField: null, order: 0 });
    expect(compareRootPortCandidates(base, { ...base, totalRootCost: 7 })).toEqual({ decidingField: 'totalRootCost', order: 1 });
    expect(compareRootPortCandidates(base, { ...base, senderBid: low })).toEqual({ decidingField: 'senderBid', order: 1 });
    expect(compareRootPortCandidates(base, { ...base, senderPortId: { priority: 128, number: 1 } })).toEqual({ decidingField: 'senderPortId', order: 1 });
    expect(compareRootPortCandidates(base, { ...base, receiverPortId: { priority: 112, number: 9 } })).toEqual({ decidingField: 'receiverPortId', order: 1 });
  });
});

describe('novel gateway destinations at the Quay', () => {
  const { sender, gateway, peer } = quay.stations;
  const run = (destinationIp: string, initialCache: readonly NeighborRow[] = [], extra: object = {}) => {
    const result = resolveQuayDelivery({
      caseId: 'transfer', attempt: 1, configurationRevision: 1, decision: 'via-gateway', nextHop: gateway.address,
      destinationIp, targetAddressAssigned: true, initialCache, ...extra,
    });
    if (result.kind !== 'neighbor-resolution') throw new Error(result.reason);
    return result;
  };
  const checksumOk = (frame: Uint8Array) => {
    // An IPv4 header with a correct checksum sums, in ones complement, to 0xffff.
    let sum = 0;
    for (let i = 14; i < 34; i += 2) sum += (frame[i]! << 8) | frame[i + 1]!;
    while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
    return sum === 0xffff;
  };

  it.each(['203.0.113.99', '100.64.7.9', '8.8.4.4', '172.16.200.3'])('%s is reached by ARPing the gateway, never the destination', destination => {
    const result = run(destination);
    expect(result).toMatchObject({ lookup: 'miss', requestTarget: gateway.address, result: 'resolved-by-reply', destinationIp: destination });
    const [request, reply, letter] = result.trace;
    expect(request!.wire).toMatchObject({ ethernet: { dst: BROADCAST }, arp: { operation: 1, targetProtocol: gateway.address } });
    expect(request!.acceptedAt).toEqual(['peer', 'gateway']);
    expect(reply!.wire).toMatchObject({ ethernet: { src: gateway.mac, dst: sender.mac }, arp: { operation: 2, senderProtocol: gateway.address } });
    // The data frame carries the remote IP but the gateway's link-layer address.
    expect(letter!.wire).toMatchObject({ ethernet: { type: '0x0800', dst: gateway.mac }, ip: { dst: destination } });
    expect(letter!.acceptedAt).toEqual(['gateway']);
    expect(result.receipt).toEqual({ observer: 'gateway', step: 3 });
    expect(result.cacheAfter).toContainEqual({ owner: 'sender', interface: sender.interface, address: gateway.address, mac: gateway.mac, state: 'usable' });
    expect(result.cacheAfter.some(row => row.address === destination)).toBe(false);
  });

  it('writes the remote destination into the IPv4 header with a valid checksum', () => {
    const frame = new Uint8Array(64);
    frame.set([0x45, 0, 0, 30, 0, 1, 0, 0, 64, 17], 14);
    setQuayLetterDestination(frame, '203.0.113.99');
    expect([...frame.subarray(30, 34)]).toEqual([203, 0, 113, 99]);
    expect(checksumOk(frame)).toBe(true);
    setQuayLetterDestination(frame, '8.8.4.4');
    expect(checksumOk(frame)).toBe(true);
  });

  it('a warm gateway row skips ARP, while a warm row for another host does not help', () => {
    const warm = run('203.0.113.99', [{ owner: 'sender', interface: sender.interface, address: gateway.address, mac: gateway.mac.toUpperCase(), state: 'usable' }]);
    expect(warm).toMatchObject({ lookup: 'hit', requestTarget: null, result: 'used-cache' });
    expect(warm.trace).toHaveLength(1);
    expect(warm.trace[0]!.wire).toMatchObject({ ethernet: { dst: gateway.mac }, ip: { dst: '203.0.113.99' } });
    const wrong = run('203.0.113.99', [{ owner: 'sender', interface: sender.interface, address: peer.address, mac: peer.mac, state: 'usable' }]);
    expect(wrong).toMatchObject({ lookup: 'miss', requestTarget: gateway.address, result: 'resolved-by-reply' });
  });

  it('an unassigned gateway never answers, so nothing is sent toward the remote host', () => {
    const lost = run('203.0.113.99', [], { targetAddressAssigned: false });
    expect(lost).toMatchObject({ result: 'unresolved-at-timeout', receipt: null });
    expect(lost.trace).toHaveLength(1);
    expect(lost.trace[0]!.wire).toMatchObject({ arp: { operation: 1 } });
  });

  it('rejects an on-link ARP of a remote destination and a gateway route to a local station', () => {
    expect(resolveQuayDelivery({ caseId: 't', attempt: 1, configurationRevision: 1, decision: 'on-link', nextHop: '203.0.113.99',
      destinationIp: '203.0.113.99', targetAddressAssigned: true, initialCache: [] }).kind).toBe('authoring-error');
    expect(resolveQuayDelivery({ caseId: 't', attempt: 1, configurationRevision: 1, decision: 'via-gateway', nextHop: gateway.address,
      destinationIp: peer.address, targetAddressAssigned: true, initialCache: [] }).kind).toBe('authoring-error');
    expect(resolveQuayDelivery({ caseId: 't', attempt: 1, configurationRevision: 1, decision: 'via-gateway', nextHop: '203.0.113.99',
      destinationIp: '203.0.113.99', targetAddressAssigned: true, initialCache: [] }).kind).toBe('authoring-error');
  });
});
