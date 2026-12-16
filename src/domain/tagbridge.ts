// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C06.json';
import { pressSpecimen } from './customs-ticket';
import { districtTopology } from './district-dyers';
import { createForwardingDatabase } from './forwarding-database';
import { replayLinkTrace, type LinkTraceAction } from './link-trace';
import { viewEthernetFrame } from './ethernet-frame';

export type Crossing = keyof typeof room.trials;
export type Landing = 'west' | 'east';
const port = (name: string) => 'spec002:' + name;
const hex = (capture: Uint8Array) => Array.from(capture, b => b.toString(16).padStart(2,'0')).join(' ');

/** The swatch uses the Dyer’s exact west jack. Each comparison has its own
 * fixed rack. A plaque inspection never starts a transmission. */
export function fitLoom(trial: Crossing, spare = false) {
  const moved = trial === 'swatch' && spare;
  const card = moved ? room.spare : room.trials[trial];
  const twenty = moved ? 'office' : 'desk';
  const topology = districtTopology({ lead:card.jack === 'office' ? 'office' : 'desk', twenty });
  topology.roomId = room.id;
  topology.id = 'spec002:TOPOLOGY-tagbridge';
  const vid = (id: string) => topology.vlans.find(v => v.id === id)!.vid;
  function plate(side: Landing) {
    const bridge = topology.devices.find(d => d.id === port(side + '-bridge'))!;
    const span = bridge.ports.find(p => p.id === port(side + '-span'))!;
    const m = span.membership;
    if (m.mode !== 'trunk' || !m.allowedVlanIds || !m.nativeVlanId || m.tagNative !== false) {
      throw new Error('Tagbridge requires an untagged-native trunk at ' + span.id);
    }
    if (trial === 'omit' || trial === 'control' || trial === 'receiver' && side === 'east') {
      m.allowedVlanIds = m.allowedVlanIds.filter(id => vid(id) !== 20);
    }
    if (trial === 'inspect' && side === 'east') m.nativeVlanId = port('VLAN-10');
    return { portId:span.id, allowed:m.allowedVlanIds.map(vid), native:vid(m.nativeVlanId), tagged:m.tagNative,
      access:bridge.ports.filter(p => p.membership.mode === 'access').map(p => ({ portId:p.id, vid:vid(p.membership.dataVlanId!) })) };
  }
  return { trial, topology, west:plate('west'), east:plate('east'), caseId:port(card.case),
    configurationRevision:card.revision, ingress:card.jack ? port('west-' + card.jack) : null };
}
export type Loom = ReturnType<typeof fitLoom>;

/** Wire order, including the changing check bytes. An empty tap is different
 * from a present, untagged frame. This exercise admits at most one C-tag. */
export function inspectLetter(capture: Uint8Array) {
  const frame = viewEthernetFrame(capture,'included');
  if (frame.kind === 'authoring-error') throw new Error(frame.reason);
  const part = (id: string) => frame.fields.find(f => f.id === id)!.value;
  const tci = frame.fields.find(f => f.id === 'tci');
  const field = tci ? new DataView(capture.buffer,capture.byteOffset).getUint16(tci.offset) : 0;
  return { destination:part('destination'), source:part('source'), length:frame.frameOctets,
    tag:tci ? part('tpid') + ' ' + tci.value : null, pcp:tci ? field >> 13 : null,
    dei:tci ? (field >> 12) & 1 : null, vid:tci ? field & 0xfff : null,
    etherType:part('etherType'), packet:part('ipv4'), padding:part('padding'), fcs:part('fcs'),
    nqOffset:frame.highlight?.offset ?? null };
}

export function crossLetter(loom: Loom, attempt: number) {
  const { topology, caseId, configurationRevision, ingress } = loom;
  if (!ingress) return null;
  const bridges = topology.devices.filter(d => d.kind === 'bridge').map(device => {
    const database = createForwardingDatabase(device.id,0,10);
    if (database.kind === 'authoring-error') throw new Error(database.reason);
    return { database, states:Object.fromEntries(topology.vlans.map(v => [v.id,
      Object.fromEntries(device.ports.map(p => [p.id,'forwarding' as const]))])) };
  });
  const scenario = { topology, bridges, caseId, configurationRevision, attempt, profileId:room.profileId };
  const first: LinkTraceAction = { kind:'receive', stepId:'west-in', tick:1,
    ingressPortId:ingress, capture:pressSpecimen('intact'), captureFcs:'included' };
  let trace = replayLinkTrace(scenario,[first]);
  if (trace.kind === 'authoring-error') throw new Error(trace.reason);
  // Never inject a synthetic second receive after West withholds a copy.
  if (trace.steps[0]!.egress.some(copy => copy.portId === loom.west.portId)) {
    trace = replayLinkTrace(scenario,[first,{ kind:'receive-copy', stepId:'east-in', tick:2,
      fromStepId:first.stepId, egressPortId:loom.west.portId }]);
    if (trace.kind === 'authoring-error') throw new Error(trace.reason);
  }
  const west = trace.steps[0]!, east = trace.steps[1];
  const access = inspectLetter(west.capture!);
  const span = east?.capture ? inspectLetter(east.capture) : null;
  const edge = east?.egress[0];
  const landing = edge ? inspectLetter(edge.capture) : null;
  const counts = [west,east].flatMap(step => ['desk','office','registry'].map(jack =>
    step?.egress.filter(c => c.portId === port((step === west ? 'west-' : 'east-') + jack)).length ?? 0));
  const measured = trace.steps.map(step => {
    const rx = step.reception!;
    if (rx.outcome !== 'accept') throw new Error('Invalid Tagbridge specimen at ' + step.stepId);
    const wire = inspectLetter(step.capture!);
    return { ingressPortId:step.ingressPortId, admitVid:step.classifiedVlan?.vid ?? null,
      source:wire.source, destination:wire.destination, observedEgress:step.egress.map(copy => copy.portId),
      before:step.databaseBefore.rows, after:step.databaseAfter.rows, suppliedFcsHex:hex(rx.suppliedFcs),
      computedFcsHex:hex(rx.computedFcs), receivedTag:wire.tag, receivedOctets:wire.length,
      sent:step.egress.map(copy => ({ portId:copy.portId, ...inspectLetter(copy.capture) })) };
  });
  const delivered = loom.trial === 'swatch' && access.tag === null && west.classifiedVlan?.vid === 20
    && span?.vid === 20 && east?.classifiedVlan?.vid === 20 && landing?.tag === null
    && counts.every((n,i) => n === (i === 3 ? 1 : 0));
  return { trace, measured, access, span, landing, counts, edgePortId:edge?.portId, delivered };
}
export type CrossingResult = NonNullable<ReturnType<typeof crossLetter>>;
