// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import sources from '../../content/spec001/sources.json';
import ticket from '../../content/spec002/quests/optical-gangway.json';
import { ferrySetup, shortName } from './ferry-watch';
import { observeFerry, type FerryConfiguration } from './lacp';
import { evaluateOptics, type OpticalProfile } from './optics';
import type { ActionId, WorldVersion } from './types';

export type Gangway = keyof typeof ticket.setups;
export type Finding = keyof typeof ticket.findings;
export function isGangway(value: unknown): value is Gangway {
  return typeof value === 'string' && Object.hasOwn(ticket.setups, value);
}

export function pairFor(id: Gangway) {
  if (!isGangway(id)) throw Error('Unknown optical exercise');
  const key = ticket.setups[id].physical;
  if (!Object.hasOwn(ticket.readings, key)) throw Error('Unknown optical specimen');
  return ticket.readings[key as keyof typeof ticket.readings];
}

/** The Quay meter supplies a signed level. Never derive carrier from it. */
export function measureGangway(id: Gangway, attemptId: string) {
  const { compatible, receiveDbm } = pairFor(id);
  const profile = sources.profiles.find(p => p.id === 'spec001:PROFILE-OPTICAL') as OpticalProfile;
  const { sensitivity, maximumReceive, requiredMargin, inclusiveBounds } = profile.parameters;
  const expectedVersion = { attemptId, configurationRevision: ticket.setups[id].revision } as WorldVersion;
  const reading = evaluateOptics({ kind:'optical-receive-range', compatible, sensitivity, maximumReceive,
    requiredMargin, inclusiveBounds, receive:{ unit:'dBm', value:receiveDbm } },
    { actionId:'spec002:measure-m2' as ActionId, expectedVersion, input:{ kind:'measure-optics' } }, expectedVersion);
  const [power] = reading.observations;
  if (power?.kind !== 'optical-power' && power?.kind !== 'optical-compatibility') throw Error('Unknown meter profile');
  return { compatible, receiveDbm, marginDb:power.kind === 'optical-power' ? power.margin.value : null,
    pass:reading.status === 'correct', reason:reading.reasonCode };
}

/** A fresh copy of the ordinary active/passive departure. Only the local end
 * at Dock can be misassigned. Quay still has an access member on VLAN 20. */
export function gangwaySetup(id: Gangway) {
  if (!isGangway(id)) throw Error('Unknown optical exercise');
  const { m2Carrier, m2AccessVid, minimum } = ticket.setups[id];
  if (![10,20].includes(m2AccessVid) || (minimum !== null && minimum !== 2)) throw Error('Unknown port assignment');
  const { topology, config, probes } = ferrySetup('dock-initiates');
  const fiber = topology.links.find(link => link.id === 'spec002:m2')!;
  fiber.medium = 'fiber';
  for (const port of topology.devices.flatMap(device => device.ports)) {
    if (fiber.ends.includes(port.id)) port.medium = 'fiber';
    if (port.id === 'spec002:Dock.d2') port.membership = { mode:'access', dataVlanId:'spec002:vid' + m2AccessVid };
  }
  const spans = config.spans.map(span => span.linkId !== fiber.id ? span : {
    linkId:fiber.id, carrier:m2Carrier, speedMbps:m2Carrier ? 100 : null, duplex:m2Carrier ? 'full' as const : null,
  });
  const probe = probes.find(p => p.mark === 'F2');
  if (!probe) throw Error('Missing F2 probe');
  const settings: FerryConfiguration = { ...config, spans, configuredMinimum:minimum };
  return { topology, config:settings, probe };
}

export function testGangway(id: Gangway) {
  const { topology, config, probe } = gangwaySetup(id);
  const result = observeFerry(topology, config, [probe]);
  if (result.kind === 'authoring-error') throw Error(result.reason);
  const { bundle, members, frames } = result;
  const span = members[1]!, frame = frames[0]!;
  return {
    m2:span.reason === 'wrong-access-vid' ? 'wrong-local-vid' : span.reason,
    m2Carrier:span.carrier, m2AccessVid:ticket.setups[id].m2AccessVid, minimum:bundle.minimum,
    eligible:bundle.eligible.map(shortName), carrying:bundle.dataMembers.map(shortName),
    po7:bundle.operational ? 'up' : 'down', nominalMbps:bundle.nominalMbps,
    egressF2:frame.dockEgress && shortName(frame.dockEgress.linkId),
    ingressF2:frame.peerIngress && shortName(frame.peerIngress.portId),
    receipt:frame.deskReceipt && shortName(frame.deskReceipt.portId) + '/' + frame.deskReceipt.mark,
    source:frame.source, destination:frame.destination,
  };
}

export function finding(meter: ReturnType<typeof measureGangway>, report: ReturnType<typeof testGangway>): Finding {
  if (report.po7 === 'down') return 'below-minimum';
  if (report.receipt !== 'desk/F2') throw Error('No desk observation on the supplied working drop');
  if (!meter.compatible) return 'degraded-incompatible-optics';
  if (!meter.pass) return report.egressF2 === 'm2' ? 'delivered-reserve-unmet' : 'degraded-optical-reserve';
  return report.m2 === 'eligible' ? 'repaired' : 'degraded-member-excluded';
}
