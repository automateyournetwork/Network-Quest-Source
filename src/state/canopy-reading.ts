// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import layouts from '../../content/spec002/topologies.json' with { type: 'json' };
import profile from '../../content/spec002/canopy-tree.json' with { type: 'json' };
import outages from '../../content/spec002/canopy-outages.json' with { type: 'json' };
import type { scenarioTopology } from '../content/schema-types.generated';
import { settleSpanningTree } from '../domain/spanning-tree';
import { readCanopyOutage } from '../domain/tree-events';

export type CanopyCase = 'span' | 'root' | 'crossed' | 'vlan';
export const leafOrder = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type Leaf = typeof leafOrder[number];
export const shortId = (id: string) => id.replace(/^spec002:/, '');
export const bridgeName = (id: string) => profile.bridges.find(b => b.bridgeId === id)!.name;

const triangle = layouts.find(l => l.id === profile.topologyId) as scenarioTopology;
const crossed = layouts.find(l => l.id === 'spec002:C09-crossed-ports') as scenarioTopology;
const comparison = structuredClone(triangle);
const secondVlan = 'spec002:VLAN-20';
// T011's independent second instance shares the three spans. Only its
// participating trunks and Cedar's per-instance priority differ from VLAN 10.
comparison.vlans.push({ id: secondVlan, vid: 20 });
for (const device of comparison.devices) {
  for (const port of device.ports) port.membership.allowedVlanIds?.push(secondVlan);
}
const second = profile.bridges.map(bridge => bridge.bridgeId === 'spec002:C'
  ? { ...bridge, basePriority: 20480 } : bridge);
const pair = profile.bridges.filter(b => crossed.devices.some(d => d.id === b.bridgeId));

export function lastStep(exercise: CanopyCase) {
  return exercise === 'span' || exercise === 'root' ? 4 : 1;
}

/** A single observation feeds the leaves, field notebook and text.
 * A step is a recorded event, never a clock tick or a save/dispatch operation.
 * Keep the direction of the designated BPDU separate from local port readings. */
export function readCanopy(exercise: CanopyCase, step: number, attempt = 1) {
  if (!Number.isSafeInteger(attempt) || attempt < 1 || !Number.isInteger(step) || step < 0 || step > lastStep(exercise)) {
    throw new RangeError('Invalid Canopy observation.');
  }
  const outage = exercise === 'span' || exercise === 'root'
    ? readCanopyOutage(triangle, profile, outages.find(o => o.change.kind === (exercise === 'span' ? 'link' : 'bridge'))!, step, attempt)
    : null;
  if (outage?.kind === 'authoring-error') throw Error(outage.reason);

  // T057 leaves the tree unsettled during loss. Only prior reports survive
  // then. Disconnected ends can still be inspected, including their last BPDU.
  const base = exercise === 'crossed' ? settleSpanningTree(crossed, profile.vlanId, pair)
    : exercise === 'vlan' ? settleSpanningTree(comparison, step ? secondVlan : profile.vlanId, step ? second : profile.bridges)
    : settleSpanningTree(triangle, profile.vlanId, profile.bridges);
  if (base.kind === 'authoring-error') throw Error(base.reason);
  const tree = outage?.tree ?? base;
  const paused = outage?.phase === 'converging';
  const ends = outage?.ends ?? tree.segments.flatMap(span => span.ports);
  const leaves = leafOrder.flatMap(id => {
    const end = ends.find(e => shortId(e.portId) === id);
    if (!end) return []; // The unbundled transfer explicitly excludes Birch.
    const { bridgeId, portId } = end;
    const up = !outage?.downEnds.includes(portId);
    const span = (up ? tree : base).segments.find(s => s.ports.some(p => p.portId === portId))!;
    // A lost link has only its old report. A powered bridge at that same end
    // still has a current local root and cost after the new election.
    const online = !outage?.absentBridges.includes(bridgeId);
    const local = online ? tree : base;
    const bridge = local.bridges.find(b => b.bridgeId === bridgeId)!;
    const root = local.bridges.find(b => b.bridgeId === local.rootBridgeId)!;
    const peer = span.ports.find(p => p.portId !== portId)!;
    const prior = paused || !up;
    return [{
      id, end, bridge, name: bridgeName(bridgeId), online, priorLocal: paused || !online,
      up, spanId: shortId(span.linkId), peerId: shortId(peer.portId), transits: up && span.forwarding,
      report: span.report, received: span.report.to === portId, prior,
      root: bridgeName(root.bridgeId), rootBid: root.bid, reportRevision: prior ? 1 : outage?.configurationRevision ?? 1,
    }];
  });
  return {
    exercise, step, attempt, vid: tree.vid, vlanId: tree.vlanId, revision: outage?.configurationRevision ?? 1,
    root: paused ? null : bridgeName(tree.rootBridgeId), leaves, comparisons: paused ? [] : tree.rootPortComparisons,
    traffic: outage?.traffic ?? null, confirmed: outage?.currentService === 'confirmed',
  };
}

export type CanopyReading = ReturnType<typeof readCanopy>;
export type CanopyLeaf = CanopyReading['leaves'][number];
