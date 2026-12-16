// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { cityPortMembership, scenarioTopology } from '../content/schema-types.generated.ts';
import { compareBridgeIds, compareRootPortCandidates, type RootPortCandidate } from './bridge-priority.ts';
import { parseMacAddress } from './mac-address.ts';

/** Per-instance configuration for participating interbridge ports on up, full-duplex spans. */
export interface TreeBridgeConfig {
  readonly bridgeId: string;
  readonly basePriority: number;
  readonly mac: string;
  readonly ports: readonly {
    readonly portId: string;
    readonly priority: number;
    readonly number: number;
    readonly receivingCost: number;
  }[];
}

interface Bridge {
  id: string;
  bid: string;
  priority: number;
  mac: string;
  rootCost: number;
  rootPort: string | null;
}

interface End {
  bridge: Bridge;
  id: string;
  protocolId: string;
  portId: RootPortCandidate['senderPortId'];
  cost: number;
}

interface Span { linkId: string; first: End; second: End }

function error(reason: string) {
  return { kind: 'authoring-error', reason } as const;
}

function compareAdvertisers(left: Bridge, right: Bridge) {
  return left.rootCost - right.rootCost || compareBridgeIds(left, right);
}

function wireTreatment(port: cityPortMembership, vlanId: string) {
  if (port.mode === 'trunk' && port.allowedVlanIds?.includes(vlanId)) {
    return port.nativeVlanId === vlanId && !port.tagNative ? 'untagged' : 'tagged';
  }
  if (port.dataVlanId === vlanId) return 'untagged';
  if (port.voiceVlanId === vlanId) return 'tagged';
  return null;
}

function endReading(end: End, designated: boolean) {
  const role = designated ? 'designated' : end.bridge.rootPort === end.id ? 'root' : 'alternate';
  const forwards = role !== 'alternate';
  return {
    portId: end.id, bridgeId: end.bridge.id, protocolPortId: end.protocolId, receivingCost: end.cost,
    role, state: forwards ? 'forwarding' : 'discarding', processesBpdu: true,
    learnDataSource: forwards, ordinaryDataEligible: forwards,
  } as const;
}

/** Settle one connected Rapid PVST+ instance on a T017-validated physical topology.
 * Inputs describe participating bridges and their interbridge ports for this VLAN.
 * Edge-port behavior is supplied separately by the data exercise.
 */
export function settleSpanningTree(topology: scenarioTopology, vlanId: string, config: readonly TreeBridgeConfig[]) {
  const vlan = topology.vlans.find(v => v.id === vlanId);
  if (!vlan) return error('Unknown tree VLAN ' + vlanId + '.');
  if (!config.length) return error('The instance needs a participating bridge.');

  const bridges = new Map<string, Bridge>();
  const ends = new Map<string, End>();
  const bids = new Set<string>();
  for (const settings of config) {
    const device = topology.devices.find(candidate => candidate.id === settings.bridgeId);
    if (device?.kind !== 'bridge' || bridges.has(device.id)) return error('Missing or repeated tree bridge ' + settings.bridgeId + '.');
    if (device.bundles?.length) return error('Tree profile requires unbundled ports on ' + device.id + '.');
    const mac = parseMacAddress(settings.mac, 'source');
    const base = settings.basePriority;
    if (!Number.isInteger(base) || base < 0 || base > 61440 || base % 4096 || mac.verdict !== 'valid') {
      return error('Invalid bridge priority or individual MAC on ' + device.id + '.');
    }
    const priority = base + vlan.vid;
    const bid = priority + '/' + mac.canonical;
    if (bids.has(bid)) return error('Duplicate bridge identifier ' + bid + '.');
    bids.add(bid);
    const bridge: Bridge = { id: device.id, bid, priority, mac: mac.canonical, rootCost: Infinity, rootPort: null };
    bridges.set(device.id, bridge);
    const portNumbers = new Set<number>();
    for (const p of settings.ports) {
      const port = device.ports.find(candidate => candidate.id === p.portId);
      if (!port || ends.has(p.portId) || !wireTreatment(port.membership, vlanId)) return error('Invalid or repeated tree port ' + p.portId + ' on ' + device.id + '.');
      if (!Number.isInteger(p.priority) || p.priority < 0 || p.priority > 240 || p.priority % 16
        || !Number.isInteger(p.number) || p.number < 1 || p.number > 4095 || portNumbers.has(p.number)
        || !Number.isInteger(p.receivingCost) || p.receivingCost < 1 || p.receivingCost > 200_000_000) {
        return error('Invalid port ID or receiving cost at ' + p.portId + '.');
      }
      portNumbers.add(p.number);
      ends.set(p.portId, { bridge, id: p.portId, protocolId: p.priority + '.' + p.number,
        portId: p, cost: p.receivingCost });
    }
  }

  const physical = new Map(topology.devices.flatMap(device => device.ports.map(port => [port.id, { device, port }] as const)));
  const attached = new Set<string>();
  const spans: Span[] = [];
  for (const link of topology.links) {
    const [leftId, rightId] = link.ends;
    const left = physical.get(leftId!), right = physical.get(rightId!);
    if (link.ends.length !== 2 || !left || !right) return error('Unresolved end on ' + link.id + '.');
    const first = ends.get(left.port.id), second = ends.get(right.port.id);
    if (left.device.kind === 'bridge' && right.device.kind === 'bridge' && (bridges.has(left.device.id) || bridges.has(right.device.id))) {
      const treatment = wireTreatment(left.port.membership, vlanId);
      if (treatment !== wireTreatment(right.port.membership, vlanId)) return error('Inconsistent tree VLAN on ' + link.id + '.');
      if (treatment && (!first || !second)) return error('Missing tree settings for participating span ' + link.id + '.');
    }
    if (!first && !second) {
      continue;
    }
    if (!first || !second || first.bridge === second.bridge || link.medium === 'radio'
      || attached.has(first.id) || attached.has(second.id)) return error('Invalid point-to-point span ' + link.id + '.');
    attached.add(first.id);
    attached.add(second.id);
    spans.push({ linkId: link.id, first, second });
  }
  for (const port of ends.keys()) if (!attached.has(port)) return error('Missing physical link for tree port ' + port + '.');

  const ranked = [...bridges.values()].sort(compareBridgeIds);
  const root = ranked[0]!;
  root.rootCost = 0;
  // A best path with positive receiving costs is simple and has at most N-1 spans.
  // Only the receiving end adds its cost to the peer's advertised root cost.
  for (let pass = 1; pass < ranked.length; pass++) {
    for (const { first, second } of spans) {
      first.bridge.rootCost = Math.min(first.bridge.rootCost, second.bridge.rootCost + first.cost);
      second.bridge.rootCost = Math.min(second.bridge.rootCost, first.bridge.rootCost + second.cost);
    }
  }
  const rootPortComparisons = [];
  for (const bridge of ranked.slice(1)) {
    if (!Number.isFinite(bridge.rootCost)) return error('No participating path to the root from ' + bridge.id + '.');
    const candidates = spans.flatMap(({ first, second }) => {
      const [local, sender] = first.bridge === bridge ? [first, second] : [second, first];
      // Only the designated peer supplies a settled report on this segment.
      if (local.bridge !== bridge || compareAdvertisers(sender.bridge, bridge) >= 0) return [];
      const priority: RootPortCandidate = { rootBid: root, totalRootCost: sender.bridge.rootCost + local.cost,
        senderBid: sender.bridge, senderPortId: sender.portId, receiverPortId: local.portId };
      return [{ local, priority }];
    });
    candidates.sort((a, b) => compareRootPortCandidates(a.priority, b.priority).order);
    const best = candidates[0]!;
    bridge.rootPort = best.local.id;
    for (const other of candidates.slice(1)) {
      const { decidingField } = compareRootPortCandidates(best.priority, other.priority);
      rootPortComparisons.push({ bridgeId: bridge.id, selectedPortId: best.local.id, otherPortId: other.local.id, decidingField });
    }
  }
  const segments = spans.map(({ linkId, first, second }) => {
    const order = compareAdvertisers(first.bridge, second.bridge);
    const [sender, receiver] = order < 0 ? [first, second] : [second, first];
    const ports = [endReading(sender, true), endReading(receiver, false)];
    return {
      linkId, ports, forwarding: ports.every(port => port.ordinaryDataEligible),
      report: { from: sender.id, to: receiver.id, rootBid: root.bid, advertisedCost: sender.bridge.rootCost,
        senderBid: sender.bridge.bid, senderPortId: sender.protocolId, costViaReceiver: sender.bridge.rootCost + receiver.cost },
    };
  });
  return { kind: 'settled-tree', topologyId: topology.id, vlanId, vid: vlan.vid, rootBridgeId: root.id,
    bridges: ranked.map(({ id, bid, rootCost, rootPort }) => ({ bridgeId: id, bid, rootCost, rootPort })), segments, rootPortComparisons } as const;
}
