// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import type { cityDevice, scenarioTopology } from '../../../src/content/schema-types.generated';
import { createForwardingDatabase, type FdbEntry, type IngressState } from '../../../src/domain/forwarding-database.ts';
import type { LinkTraceAction, LinkTraceScenario } from '../../../src/domain/link-trace';
import { admitVlanFrame } from '../../../src/domain/vlan-port.ts';
import deck from './mac-learning.json' with { type: 'json' };
import wires from './vlan-trunks.json' with { type: 'json' };

type Example = typeof deck.cases[number];
export type Step = Example['steps'][number];
export type Receive = Extract<Step['action'], { source: string }>;
type PaperEntry = Step['expected']['fdbAfter'][number];
export const ports: Record<string, typeof deck.profile.ports.p1> = deck.profile.ports;
export const bridgeId = deck.profile.bridge;
export const id = (label: string | number) => 'spec002:' + label;

export function portStates(portIds: readonly string[]) {
  const states: Record<string, Record<string, IngressState>> = {};
  for (const label of portIds) {
    const port = ports[label]!;
    for (const vid of port.memberVids) {
      const instance = states[id(vid)] ??= {};
      instance[id(label)] = port.state as IngressState;
    }
  }
  return states;
}

export function topology(portIds: readonly string[]): scenarioTopology {
  const bridge: cityDevice = { id: bridgeId, kind: 'bridge', ports: [] };
  const scenario: scenarioTopology = {
    id: id('exchange-topology'), roomId: id('C03'), vlans: [10, 20, 99].map(vid => ({ id: id(vid), vid })),
    devices: [bridge], links: [], observationPortIds: portIds.map(id),
  };
  for (const label of portIds) {
    const port = ports[label]!;
    const medium = port.medium === 'fiber' ? 'fiber' : 'copper';
    const peerNic = id(label + '-nic');
    bridge.ports.push({
      id: id(label), medium,
      membership: port.mode === 'trunk'
        ? { mode: 'trunk', allowedVlanIds: port.memberVids.map(id), nativeVlanId: id(port.untaggedVid), tagNative: false }
        : { mode: 'access', dataVlanId: id(port.untaggedVid) },
    });
    scenario.devices.push({
      id: id(label + '-peer'), kind: 'host', ports: [{ id: peerNic, medium, membership: { mode: 'endpoint' } }],
    });
    scenario.links.push({ id: id(label + '-link'), medium, ends: [id(label), peerNic] });
  }
  return scenario;
}

export function exchangeCapture(source: string, destination: string, tag: number | null, good = true) {
  const addresses = Buffer.from((destination + source).replaceAll(':', ''), 'hex');
  const tagBytes = tag === null ? Buffer.alloc(0) : Buffer.from([0x81, 0, tag >> 8, tag & 255]);
  const body = Buffer.from(wires.typePacketPadHex.replaceAll(' ', ''), 'hex');
  const capture = Buffer.concat([addresses, tagBytes, body, Buffer.alloc(4)]);
  const checksum = crc32(capture.subarray(0, -4));
  capture.writeUInt32LE(good ? checksum : (checksum ^ 1) >>> 0, capture.length - 4);
  return capture;
}

export function admission(scenario: scenarioTopology, source: string, destination: string, port: string, tag: number | null, good = true) {
  return admitVlanFrame(scenario, id(port), exchangeCapture(source, destination, tag, good), 'included');
}

export function row(paper: PaperEntry): FdbEntry {
  const key = { vid: paper.vlan, mac: paper.mac, portId: id(paper.port) };
  return paper.lastSeenTick === null ? { ...key, kind: 'static', lastSeenTick: null }
    : { ...key, kind: 'dynamic', lastSeenTick: paper.lastSeenTick };
}

export function initial(example: Example) {
  const result = createForwardingDatabase(bridgeId, example.initial.tick, deck.profile.dynamicLifetimeTicks, example.initial.fdb.map(row));
  if (result.kind === 'authoring-error') throw new Error(result.reason);
  return result;
}

export function exchangeTrace(example: Example) {
  const scenario: LinkTraceScenario = {
    profileId: deck.profileId, caseId: example.id, attempt: deck.profile.attempt, configurationRevision: deck.profile.configurationRevision,
    topology: topology(example.ports), bridges: [{ database: initial(example), states: portStates(example.ports) }],
  };
  const actions: LinkTraceAction[] = example.steps.map(({ id: stepId, tick, action }) => action.source === undefined
    ? { stepId, tick, kind: 'advance-clock', bridgeId }
    : { stepId, tick, kind: 'receive', ingressPortId: id(action.port), captureFcs: 'included',
      capture: exchangeCapture(action.source, action.destination, action.tagVid, action.integrity === 'good') });
  return { scenario, actions };
}
