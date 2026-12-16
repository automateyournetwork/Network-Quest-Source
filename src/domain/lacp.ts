// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { cityDevice, cityPortMembership, scenarioTopology } from '../content/schema-types.generated.ts';
import { parseMacAddress } from './mac-address.ts';

type Mode = 'active' | 'passive';
interface SpanReading {
  readonly linkId: string;
  readonly carrier: boolean;
  readonly speedMbps: number | null;
  readonly duplex: 'half' | 'full' | null;
}

/** The two ends share the configured minimum and the operational speed/duplex of each span. */
export interface FerryConfiguration {
  readonly dockBundleId: string;
  readonly quayBundleId: string;
  readonly dockMode: Mode;
  readonly quayMode: Mode;
  readonly configuredMinimum: null | 1 | 2;
  readonly spans: readonly SpanReading[];
  readonly deskNicId: string;
  readonly deskMac: string;
  readonly deskLinkUp: boolean;
}

export interface FerryProbe {
  readonly mark: string;
  readonly source: string;
  readonly destination: string;
}

const error = (reason: string) => ({ kind: 'authoring-error', reason }) as const;

function bundleOwner(devices: cityDevice[], id: string) {
  for (const device of devices) {
    const bundle = device.bundles?.find(candidate => candidate.id === id);
    if (device.kind === 'bridge' && bundle) return { device, bundle };
  }
  return null;
}

function accessMatches(membership: cityPortMembership, vlan: string) {
  return membership.mode === 'access' && membership.dataVlanId === vlan;
}

function otherEnd(topology: scenarioTopology, portId: string) {
  const link = topology.links.find(candidate => candidate.ends.includes(portId));
  const farId = link?.ends.find(id => id !== portId);
  const device = topology.devices.find(candidate => candidate.ports.some(port => port.id === farId));
  const port = device?.ports.find(candidate => candidate.id === farId);
  return link && device && port ? { link, device, port } : null;
}

function validReading(span: SpanReading) {
  if (span.carrier === false) return span.speedMbps === null && span.duplex === null;
  return span.carrier === true && span.speedMbps !== null && Number.isSafeInteger(span.speedMbps) &&
    span.speedMbps > 0 && (span.duplex === 'full' || span.duplex === 'half');
}

function memberReason(span: SpanReading, initiated: boolean, peerMatches: boolean, accessCompatible: boolean) {
  if (!span.carrier) return 'no-carrier';
  if (!initiated) return 'no-initiator';
  if (!peerMatches) return 'wrong-peer';
  if (span.speedMbps !== 100) return 'wrong-speed';
  if (span.duplex !== 'full') return 'wrong-duplex';
  if (!accessCompatible) return 'wrong-access-vid';
  return 'eligible';
}

/** DL08, C10-lacp-v1. Start fresh, observe settled two-member service, then send each
 * marked frame on Dock's static desk route in a T017-validated topology. The approved fixture supplies good frames,
 * no independent forwarding on excluded members, and no alternate path to the desk.
 */
export function observeFerry(topology: scenarioTopology, config: FerryConfiguration, probes: readonly FerryProbe[]) {
  const dock = bundleOwner(topology.devices, config.dockBundleId);
  const quay = bundleOwner(topology.devices, config.quayBundleId);
  const vlan = topology.vlans.find(entry => entry.vid === 20);
  if (!dock || !quay || dock.device.id === quay.device.id || !vlan ||
      [dock, quay].some(end => end.bundle.memberPortIds.length !== 2 || !accessMatches(end.bundle.membership, vlan.id))) {
    return error('The ferry needs two distinct bridges with two-member VLAN 20 access bundles.');
  }
  if (![config.dockMode, config.quayMode].every(mode => mode === 'active' || mode === 'passive') ||
      ![null, 1, 2].includes(config.configuredMinimum)) return error('Unsupported LACP mode or minimum.');
  const readings = new Map(config.spans.map(span => [span.linkId, span]));
  if (config.spans.length !== 2 || readings.size !== 2) return error('Supply a reading for each of two distinct spans.');

  const initiated = config.dockMode === 'active' || config.quayMode === 'active';
  const members = [];
  for (const portId of dock.bundle.memberPortIds) {
    const port = dock.device.ports.find(candidate => candidate.id === portId);
    const far = otherEnd(topology, portId);
    const span = far && readings.get(far.link.id);
    if (!port || !far || !span || far.link.medium === 'radio') return error('Missing wired span, port or span reading at ' + portId);
    if (!validReading(span)) return error('Inconsistent operational reading at ' + portId);
    const peerMatches = far.device.id === quay.device.id && quay.bundle.memberPortIds.includes(far.port.id);
    const accessCompatible = accessMatches(port.membership, vlan.id) && accessMatches(far.port.membership, vlan.id);
    members.push({
      linkId: far.link.id, medium: far.link.medium, dockPortId: port.id, peerId: far.device.id, peerPortId: far.port.id,
      carrier: span.carrier, speedMbps: span.speedMbps, duplex: span.duplex,
      dockAccessVlanId: port.membership.dataVlanId ?? null, peerAccessVlanId: far.port.membership.dataVlanId ?? null,
      reason: memberReason(span, initiated, peerMatches, accessCompatible),
    });
  }
  if (members[0]!.linkId === members[1]!.linkId) return error('Both members resolve to the same physical span.');
  const eligible = members.filter(member => member.reason === 'eligible');
  const minimum = config.configuredMinimum ?? 1;
  const operational = eligible.length >= minimum;
  const usable = operational ? eligible : [];
  const bundle = {
    portId: dock.bundle.id, vlanId: vlan.id, minimum, operational,
    eligible: eligible.map(member => member.linkId), dataMembers: usable.map(member => member.linkId),
    stpPorts: operational ? [dock.bundle.id] : [],
    nominalMbps: usable.length * 100,
  };

  const desk = topology.devices.find(device => device.kind === 'host' && device.ports.some(port => port.id === config.deskNicId));
  const drop = otherEnd(topology, config.deskNicId);
  const deskAddress = parseMacAddress(config.deskMac, 'destination');
  if (!desk || drop?.device.id !== quay.device.id || !accessMatches(drop.port.membership, vlan.id) ||
      quay.device.bundles?.some(group => group.memberPortIds.includes(drop.port.id)) ||
      deskAddress.verdict !== 'valid' || deskAddress.addressClass !== 'individual' || typeof config.deskLinkUp !== 'boolean') {
    return error('The static destination must name the desk on a separate VLAN 20 access port at Quay.');
  }
  const seen = new Set<string>();
  const frames = [];
  for (const probe of probes) {
    const source = parseMacAddress(probe.source, 'source');
    const destination = parseMacAddress(probe.destination, 'destination');
    if (typeof probe.mark !== 'string' || !probe.mark.trim() || seen.has(probe.mark) || source.verdict !== 'valid' ||
        destination.canonical !== deskAddress.canonical) return error('Invalid mark, source or static desk destination for ' + probe.mark);
    seen.add(probe.mark);
    const lastOctet = Number.parseInt(source.canonical.slice(-2), 16);
    const member = usable.length ? usable[lastOctet % usable.length] : undefined;
    frames.push({
      mark: probe.mark, source: source.canonical, destination: deskAddress.canonical,
      dockEgress: member ? { linkId: member.linkId, portId: member.dockPortId } : null,
      peerIngress: member ? { bridgeId: member.peerId, portId: member.peerPortId, mark: probe.mark } : null,
      deskReceipt: member && config.deskLinkUp ? { portId: config.deskNicId, mark: probe.mark } : null,
    });
  }
  return { kind: 'ferry-observation', members, bundle, frames } as const;
}
