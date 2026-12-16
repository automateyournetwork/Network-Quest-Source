// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import authored from '../../../content/spec002/topologies.json' with { type: 'json' };
import type { cityPortMembership, scenarioTopology } from '../../../src/content/schema-types.generated';
import { createForwardingDatabase } from '../../../src/domain/forwarding-database.ts';
import type { LinkTraceScenario } from '../../../src/domain/link-trace';
import deck from './vlan-trunks.json' with { type: 'json' };

export function entry<T extends object>(table: T, name: string): T[keyof T] {
  if (!Object.hasOwn(table, name)) throw new Error(`Missing fixture entry ${name}`);
  return table[name as keyof T];
}

export const portId = (name: string) => `spec002:${name}`;
export const vlanId = (vid: number) => `spec002:VLAN-${vid}`;
export const tagbridge = () => structuredClone(authored[0]) as scenarioTopology;
export function capture(name: string) {
  const wire = entry(deck.wires, name);
  return Buffer.from([deck.addressHex, wire.tagHex, deck.typePacketPadHex, wire.fcsHex].join('').replaceAll(' ', ''), 'hex');
}

function membership(name: string): cityPortMembership {
  const profile = entry(deck.portProfiles, name);
  if ('allowedVids' in profile) return {
    mode: 'trunk', allowedVlanIds: profile.allowedVids.map(vlanId),
    nativeVlanId: vlanId(profile.nativeVid), tagNative: profile.tagNative,
  };
  if ('voiceVid' in profile) return {
    mode: 'voice-access', dataVlanId: vlanId(profile.dataVid), voiceVlanId: vlanId(profile.voiceVid),
  };
  return { mode: 'access', dataVlanId: vlanId(profile.dataVid) };
}

// Translate only the T008 configuration inputs into T017 port records.
export function configured(name: string) {
  const topology = tagbridge();
  const ports = { ...deck.baselinePorts, ...entry(deck.configurations, name).replace };
  for (const bridge of topology.devices.filter(device => device.kind === 'bridge')) {
    const side = bridge.id === 'spec002:west-bridge' ? 'west-' : 'east-';
    bridge.ports = Object.entries(ports).filter(([id]) => id.startsWith(side)).map(([id, profile]) => ({
      id: portId(id), medium: id.endsWith('-span') ? 'fiber' : 'copper', membership: membership(profile),
    }));
  }
  // T008 declares every station-facing link up, including the office and registry jacks.
  for (const bridge of topology.devices.filter(device => device.kind === 'bridge')) {
    for (const port of bridge.ports) {
      if (topology.links.some(link => link.ends.includes(port.id))) continue;
      const peer = port.id + '-station';
      const nic = peer + '-nic';
      topology.devices.push({ id: peer, kind: 'host', ports: [{ id: nic, medium: port.medium, membership: { mode: 'endpoint' } }] });
      topology.links.push({ id: port.id + '-drop', medium: port.medium, ends: [port.id, nic] });
    }
  }
  return topology;
}

export function tagScenario(config: string, caseId: string): LinkTraceScenario {
  const topology = configured(config);
  const bridges = topology.devices.filter(device => device.kind === 'bridge').map(device => {
    const database = createForwardingDatabase(device.id, 0, 10);
    if (database.kind === 'authoring-error') throw new Error(database.reason);
    const states = Object.fromEntries(topology.vlans.map(vlan => [vlan.id, Object.fromEntries(
      device.ports.map(port => [port.id, 'forwarding' as const]),
    )]));
    return { database, states };
  });
  return { topology, bridges, profileId: deck.profileId, caseId, configurationRevision: entry(deck.configurations, config).revision, attempt: 1 };
}
