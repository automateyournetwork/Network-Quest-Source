// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { scenarioTopology } from '../content/schema-types.generated.ts';
import { forwardEthernetFrame } from './ethernet-egress.ts';
import { receiveEthernetFrame } from './ethernet-integrity.ts';
import { createForwardingDatabase, type ForwardingDatabase, type IngressState } from './forwarding-database.ts';
import { settleSpanningTree, type TreeBridgeConfig } from './spanning-tree.ts';

interface Station { bridgeId: string; portId: string; mac: string }
export interface CanopyOutage {
  caseId: string;
  change: { kind: string; targetId: string };
  observationPortId: string;
  requester: Station;
  responder: Station;
  probeId: string;
  probeCaptureHex: string;
  echoCaptureHex: string;
}
interface Profile { topologyId: string; vlanId: string; bridges: readonly TreeBridgeConfig[] }
type Tree = Extract<ReturnType<typeof settleSpanningTree>, { kind: 'settled-tree' }>;
interface Scope { caseId: string; attempt: number; configurationRevision: number; vlanId: string }

interface Receipt extends Scope {
  receivedAt: string;
  source: string;
  destination: string;
  message: string;
}
interface Transit {
  hops: { ingress: string; egress: string; decision: string }[];
  receipt: Receipt | null;
}
const error = (reason: string) => ({ kind: 'authoring-error', reason } as const);

/** A receipt is stamped only when the transmitted copy arrives at a station. */
export function confirmsCanopyDelivery(scope: Scope, exercise: CanopyOutage, probe: Receipt | null, reply: Receipt | null) {
  const fresh = (receipt: Receipt | null) => receipt?.caseId === scope.caseId && receipt.attempt === scope.attempt
    && receipt.configurationRevision === scope.configurationRevision && receipt.vlanId === scope.vlanId;
  const { requester, responder, probeId } = exercise;
  return scope.configurationRevision === 2 && exercise.caseId === scope.caseId && fresh(probe) && fresh(reply)
    && probe?.receivedAt === responder.portId && probe.source === requester.mac && probe.destination === responder.mac
    && probe.message === '?' + probeId && reply?.receivedAt === requester.portId && reply.source === responder.mac
    && reply.destination === requester.mac && reply.message === '!' + probeId;
}

function stationReceipt(scope: Scope, portId: string, capture: Uint8Array) {
  const read = receiveEthernetFrame(capture, 'included');
  if (read.kind !== 'reception' || read.outcome !== 'accept') return null;
  const fields = read.frame.fields;
  const ip = fields.find(field => field.id === 'ipv4')!;
  // The accepted frame reader has already validated the IPv4 and UDP header lengths.
  return { ...scope, receivedAt: portId, source: fields.find(f => f.id === 'source')!.value,
    destination: fields.find(f => f.id === 'destination')!.value,
    message: new TextDecoder().decode(capture.subarray(ip.offset + 28, ip.offset + ip.frameOctets)) };
}

/** Both outage diagnostics have exactly two active stations and one surviving line of bridges.
 * Each hop consumes the actual forwarded wire image and updates that bridge's own FDB.
 */
function diagnostic(topology: scenarioTopology, tree: Tree, exercise: CanopyOutage, scope: Scope, returnEcho: boolean) {
  const states = new Map<string, Record<string, IngressState>>();
  const databases = new Map<string, ForwardingDatabase>();
  for (const { bridgeId } of tree.bridges) {
    const seed = createForwardingDatabase(bridgeId, 0, 10);
    if (seed.kind === 'authoring-error') return seed;
    databases.set(bridgeId, seed);
    states.set(bridgeId, {});
  }
  const activePorts = new Set<string>();
  for (const port of tree.segments.flatMap(segment => segment.ports)) {
    activePorts.add(port.portId);
    states.get(port.bridgeId)![port.portId] = port.state;
  }
  // Project the surviving spans and the two diagnostic jacks. The stable Birch-only
  // exercise has its own access drops and station identities.
  const data: scenarioTopology = { ...topology,
    devices: topology.devices.filter(d => states.has(d.id)).map(d => ({ ...d, ports: d.ports.filter(p => activePorts.has(p.id)) })),
    links: topology.links.filter(link => link.ends.every(portId => activePorts.has(portId))),
    observationPortIds: [] };
  for (const station of [exercise.requester, exercise.responder]) {
    const bridge = data.devices.find(device => device.id === station.bridgeId);
    if (!bridge || data.devices.some(d => d.ports.some(p => p.id === station.portId))) return error('Invalid diagnostic jack ' + station.portId + '.');
    bridge.ports.push({ id: station.portId, medium: 'copper', membership: { mode: 'access', dataVlanId: tree.vlanId } });
    states.get(bridge.id)![station.portId] = 'forwarding';
    const nic = station.portId + '-nic';
    data.devices.push({ id: station.portId + '-station', kind: 'host', ports: [{ id: nic, medium: 'copper', membership: { mode: 'endpoint' } }] });
    data.links.push({ id: station.portId + '-drop', medium: 'copper', ends: [station.portId, nic] });
  }

  function transmit(from: Station, hex: string, tick: number) {
    if (!/^(?:[\da-f]{2} )*[\da-f]{2}$/i.test(hex)) return error('Invalid diagnostic capture.');
    let capture: Uint8Array = Uint8Array.from(hex.split(' '), byte => parseInt(byte, 16));
    let ingress = from.portId;
    const transit: Transit = { hops: [], receipt: null };
    const visited = new Set<string>();
    for (;;) {
      const bridge = data.devices.find(d => d.ports.some(p => p.id === ingress))!;
      if (visited.has(bridge.id)) return error('The settled diagnostic revisits ' + bridge.id + '.');
      visited.add(bridge.id);
      const receive = forwardEthernetFrame(data, databases.get(bridge.id)!, { [tree.vlanId]: states.get(bridge.id)! },
        { ingressPortId: ingress, tick, capture, captureFcs: 'included' });
      if (receive.kind === 'authoring-error') return receive;
      databases.set(bridge.id, receive.learning.database);
      if (receive.copies.length > 1) return error('The two-station outage diagnostic requires an unbranched surviving path.');
      const copy = receive.copies[0];
      if (!copy) break;
      transit.hops.push({ ingress, egress: copy.portId, decision: receive.selection.decision });
      const span = data.links.find(link => link.ends.includes(copy.portId))!;
      ingress = span.ends.find(port => port !== copy.portId)!;
      capture = copy.capture;
      if (data.devices.some(d => d.kind === 'host' && d.ports.some(p => p.id === ingress))) {
        transit.receipt = stationReceipt(scope, copy.portId, capture);
        break;
      }
    }
    return { kind: 'transit', ...transit } as const;
  }

  const probe = transmit(exercise.requester, exercise.probeCaptureHex, 3);
  if (probe.kind === 'authoring-error') return probe;
  let reply: Transit | null = null;
  if (returnEcho && probe.receipt?.receivedAt === exercise.responder.portId && probe.receipt.destination === exercise.responder.mac
    && probe.receipt.source === exercise.requester.mac && probe.receipt.message === '?' + exercise.probeId) {
    const echo = transmit(exercise.responder, exercise.echoCaptureHex, 4);
    if (echo.kind === 'authoring-error') return echo;
    reply = echo;
  }
  return { kind: 'diagnostic', probe, reply, databases: [...databases.values()] } as const;
}

/** Read one explicit virtual observation of an independent outage. Step 1 records
 * carrier loss, step 2 admits the new election, and steps 3 and 4 carry station data. */
export function readCanopyOutage(topology: scenarioTopology, profile: Profile, exercise: CanopyOutage, step: number, attempt = 1) {
  if (topology.id !== profile.topologyId || !Number.isSafeInteger(attempt) || attempt < 1
    || !Number.isInteger(step) || step < 0 || step > 4) return error('Select the Canopy profile, an attempt and a step from zero through four.');
  const initial = settleSpanningTree(topology, profile.vlanId, profile.bridges);
  if (initial.kind === 'authoring-error') return initial;
  const { kind, targetId } = exercise.change;
  const absent = kind === 'bridge' ? initial.bridges.filter(b => b.bridgeId === targetId).map(b => b.bridgeId) : [];
  const affected = initial.segments.filter(span => kind === 'link' ? span.linkId === targetId : span.ports.some(p => absent.includes(p.bridgeId)));
  if (!affected.length) return error('The outage must identify a participating cable or bridge.');
  const absentBridges = step > 0 ? absent : [];
  const down = new Set(step > 0 ? affected.flatMap(span => span.ports.map(p => p.portId)) : []);
  const isLive = (id: string) => !absentBridges.includes(id);
  const offlinePorts = topology.devices.filter(d => !isLive(d.id)).flatMap(d => d.ports.map(p => p.id));
  const live: scenarioTopology = { ...topology, devices: topology.devices.filter(d => isLive(d.id)),
    links: topology.links.filter(link => link.ends.every(end => !down.has(end) && !offlinePorts.includes(end))) };
  let readings = initial;
  if (step >= 2) {
    const config = profile.bridges.filter(b => isLive(b.bridgeId)).map(b => ({ ...b, ports: b.ports.filter(p => !down.has(p.portId)) }));
    const settled = settleSpanningTree(live, profile.vlanId, config);
    if (settled.kind === 'authoring-error') return settled;
    readings = settled;
  }
  const scope = { caseId: exercise.caseId, attempt, vlanId: profile.vlanId, configurationRevision: step === 0 ? 1 : 2 };
  const observed = readings.segments.find(segment => segment.report.to === exercise.observationPortId);
  if (!observed || down.has(exercise.observationPortId)) return error('The observation needs a surviving receiving port.');
  const currentPorts = readings.segments.flatMap(segment => segment.ports);
  const observedPort = currentPorts.find(p => p.portId === exercise.observationPortId)!;
  const ends = initial.segments.flatMap(span => span.ports.map(port => down.has(port.portId)
    ? { ...port, role: null, state: null, processesBpdu: false, ordinaryDataEligible: false, learnDataSource: false } as const
    : currentPorts.find(current => current.portId === port.portId)!));
  const traffic = step >= 3 ? diagnostic(live, readings, exercise, scope, step === 4) : null;
  if (traffic?.kind === 'authoring-error') return traffic;
  const confirmed = confirmsCanopyDelivery(scope, exercise, traffic?.probe.receipt ?? null, traffic?.reply?.receipt ?? null);
  return { kind: 'tree-observation', ...scope, step, phase: step === 1 ? 'converging' : 'settled',
    tree: step === 1 ? null : readings, absentBridges, downEnds: [...down], ends,
    forwardingCables: readings.segments.filter(span => span.forwarding && span.ports.every(p => !down.has(p.portId))).map(span => span.linkId),
    reading: { ...observed.report, rootBridgeId: readings.rootBridgeId, role: observedPort.role, state: observedPort.state,
      configurationRevision: step === 1 ? 1 : scope.configurationRevision },
    traffic, currentService: confirmed ? 'confirmed' : 'unconfirmed' } as const;
}
