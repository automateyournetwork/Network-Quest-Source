// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import layouts from '../../../content/spec002/topologies.json';
import type { cityPortMembership } from '../../content/schema-types.generated';
import { crossLetter, fitLoom, type Crossing } from '../../domain/tagbridge';
import { readCanopy, shortId, type CanopyCase, type CanopyLeaf, type CanopyReading } from '../../state/canopy-reading';

export const exercises = {
  span: 'C09 · Lose A2–C1', root: 'C09 · Lose Alder', crossed: 'C09 · Crossed cables',
  vlan: 'C09 · Two VLANs', tagbridge: 'C06 · Tagbridge',
};
export type Exercise = keyof typeof exercises;
export const overlays = { cables: 'Physical cables', membership: 'VLAN membership', tree: 'Forwarding tree' };
export type Overlay = keyof typeof overlays;
const losses = ['Intact', 'Loss · paused', 'Settled', 'Probe', 'Reply'];
export const steps = {
  span: losses, root: losses, crossed: ['Two reports', 'Compare port IDs'], vlan: ['VLAN 10', 'VLAN 20'],
};
export const trials = {
  swatch: 'Desk · 20', spare: 'Spare jack · 20', omit: 'Omit 20 · try 20', control: 'Omit 20 · try 10',
  receiver: 'East omits 20', native: 'Registry · 99', inspect: 'Native mismatch',
} satisfies Record<Crossing | 'spare', string>;
export type Trial = keyof typeof trials;

function physical(leaf: CanopyLeaf, view: CanopyReading, secondary?: number) {
  const layout = layouts.find(t => t.id === (view.exercise === 'crossed' ? 'spec002:C09-crossed-ports' : 'spec002:TOPOLOGY-canopy'))!;
  const wire = layout.links.find(l => shortId(l.id) === leaf.spanId)!;
  const local = layout.devices.find(d => d.id === leaf.end.bridgeId)!.ports.find(p => p.id === leaf.end.portId)!;
  const vid = (id: string) => layout.vlans.find(v => v.id === id)!.vid;
  const m = local.membership as cityPortMembership;
  const native = vid(m.nativeVlanId!);
  const allowed = m.allowedVlanIds!.map(vid);
  // The two-instance comparison adds the second VLAN to the same trunks,
  // including while we are looking at its first instance.
  if (secondary) allowed.push(secondary);
  const treatment = native === view.vid && !m.tagNative ? 'untagged' : 'tagged';
  return { medium: wire.medium, ends: wire.ends.map(shortId), allowed, native, treatment };
}

function details(leaf: CanopyLeaf, view: CanopyReading, secondary?: number) {
  const { report, bridge, end } = leaf;
  const localAge = leaf.priorLocal ? 'Earlier · revision 1' : 'Current · revision ' + view.revision;
  const direction = leaf.received ? 'Received BPDU' : 'Advertised BPDU';
  const route = shortId(report.from) + ' → ' + shortId(report.to);
  const reportAge = (leaf.prior ? 'Earlier' : 'Current') + ' · revision ' + leaf.reportRevision;
  const sum = report.advertisedCost + ' + ' + (report.costViaReceiver - report.advertisedCost) + ' = ' + report.costViaReceiver;
  const rootPort = bridge.rootPort ? shortId(bridge.rootPort) : 'None';
  const carrier = leaf.up ? '● Carrier up' : '× Carrier down';
  const role = end.role ?? 'No role';
  const state = end.state ?? 'out of service';
  const gate = end.ordinaryDataEligible ? '▶' : leaf.up ? 'Ⅱ' : '—';
  const span = leaf.transits ? '↔ Eligible' : '— No transit';
  return { ...leaf, ...physical(leaf, view, secondary), localAge, direction, route, reportAge, sum, rootPort, carrier, role, state, gate, span };
}
export type End = ReturnType<typeof details>;

function journey(view: CanopyReading) {
  const trips = [];
  if (view.traffic) {
    for (const [name, leg] of [['Probe', view.traffic.probe], ['Reply', view.traffic.reply]] as const) {
      if (!leg) continue;
      const path = leg.hops.map(h => shortId(h.ingress) + ' → ' + shortId(h.egress)).join(' · ');
      const stations = leg.hops.map(h => view.leaves.find(l => l.end.portId === h.ingress || l.end.portId === h.egress)!.name);
      trips.push({ name, path, stations: stations.join(' → '), receipt: leg.receipt });
    }
  }
  return trips;
}

export function canopyObservation(exercise: CanopyCase, step: number) {
  const view = readCanopy(exercise, step);
  const secondary = exercise === 'vlan' ? step === 1 ? view.vid : readCanopy('vlan', 1).vid : undefined;
  const ends = view.leaves.map(l => details(l, view, secondary));
  const cables = ends.filter(e => e.id === e.ends[0]);
  const reply = view.traffic?.reply?.receipt;
  const service = view.confirmed && reply ? '✓ Reply confirmed at ' + shortId(reply.receivedAt) : '◇ No confirmed reply';
  const root = view.root ? 'Root · ' + view.root : 'Election unsettled';
  return { view, ends, cables, service, root, trips: journey(view) };
}
export type CanopyChart = ReturnType<typeof canopyObservation>;

export function tagbridgeObservation(trial: Trial) {
  const loom = fitLoom(trial === 'spare' ? 'swatch' : trial, trial === 'spare');
  const draw = crossLetter(loom, 1);
  const vid = draw?.measured[0]?.admitVid;
  const cable = (port: string) => loom.topology.links.find(l => l.ends.includes(port))!;
  const ends = [loom.west, loom.east].map((plate, i) => {
    const member = vid != null && plate.allowed.includes(vid);
    const treatment = !vid ? 'No send' : !member ? 'Excluded' : vid === plate.native && !plate.tagged ? 'Untagged' : 'Tagged';
    return { ...plate, id: shortId(plate.portId), name: i ? 'East' : 'West', member, treatment,
      access: plate.access.map((jack, j) => ({
        id: shortId(jack.portId), vid: jack.vid, member: jack.vid === vid, input: loom.ingress === jack.portId,
        copies: draw?.counts[i * 3 + j] ?? null, medium: cable(jack.portId).medium,
        peer: shortId(cable(jack.portId).ends.find(id => id !== jack.portId)!),
      })) };
  });
  const span = cable(loom.west.portId);
  const wire = !draw ? 'Inspection only' : !draw.span ? 'No span copy' : draw.span.tag ? 'Tag ' + draw.span.tag : 'Untagged span copy';
  const result = !draw ? 'Compare native settings without sending.' : !draw.span ? 'West withheld the frame. East saw no copy.'
    : !draw.landing ? 'East rejected the tag before learning.' : 'One untagged copy left ' + shortId(draw.edgePortId!) + '.';
  return { loom, draw, vid, ends, medium: span.medium, wire, result };
}
export type TagbridgeChart = ReturnType<typeof tagbridgeObservation>;
