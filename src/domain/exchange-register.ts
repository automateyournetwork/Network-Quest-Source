// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C03.json';
import type { scenarioTopology } from '../content/schema-types.generated';
import { pressSpecimen } from './customs-ticket';
import { ethernetFcs } from './ethernet-integrity';
import { createForwardingDatabase, type FdbEntry, type VlanPortStates } from './forwarding-database';
import { replayLinkTrace, type LinkTraceAction } from './link-trace';

export const registerCases = room.register.cases;
export type RegisterCase = typeof registerCases[number];
type Receive = Extract<RegisterCase['steps'][number]['action'], { source: string }>;
const qualify = (label: string) => 'spec002:' + label;

/** Recorded mirror exercises use an invariant teaching payload. Change only the
 * Ethernet envelope. The free letter bells also reverse the reply's IP endpoints. */
function mirrorFrame(action: Receive) {
  const payload = pressSpecimen('intact').subarray(12, -4);
  const tag = action.tagVid;
  const capture = new Uint8Array(12 + (tag === null ? 0 : 4) + payload.length + 4);
  capture.set((action.destination + ':' + action.source).split(':').map(byte => Number.parseInt(byte, 16)));
  if (tag !== null) capture.set([0x81, 0, tag >> 8, tag & 255], 12);
  capture.set(payload, capture.length - payload.length - 4);
  const checksum = ethernetFcs(capture.subarray(0, -4));
  if (action.integrity === 'bad') checksum[0] = checksum[0]! ^ 1;
  capture.set(checksum, capture.length - 4);
  return capture;
}

/** Run just the requested prefix. Each plate has its own table and clock.
 * Stepping through a plate never injects a frame into the live bell exercise. */
export function readRegister(plate: RegisterCase, count: number, attempt: number) {
  if (count < 1 || count > plate.steps.length || !Number.isSafeInteger(count)) throw new RangeError('Invalid register position');
  const topology = structuredClone(room.topology) as scenarioTopology;
  const states = structuredClone(room.portStates) as VlanPortStates;
  const bridge = topology.devices.find(device => device.id === room.bridgeId)!;
  const access = { ...states['spec002:VLAN-10'] };
  for (const label of plate.ports) {
    const port = qualify(label);
    if (topology.observationPortIds.includes(port)) continue;
    const peer = qualify(label + '-nic');
    bridge.ports.push({ id: port, medium: 'copper', membership: { mode: 'access', dataVlanId: 'spec002:VLAN-10' } });
    topology.devices.push({ id: qualify(label + '-peer'), kind: 'host',
      ports: [{ id: peer, medium: 'copper', membership: { mode: 'endpoint' } }] });
    topology.links.push({ id: qualify(label + '-link'), medium: 'copper', ends: [port, peer] });
    topology.observationPortIds.push(port);
    access[port] = label === 'p7' ? 'learning' : 'forwarding';
  }
  const rows: FdbEntry[] = plate.initial.fdb.map(row => {
    const key = { vid: row.vlan, mac: row.mac, portId: qualify(row.port) };
    return row.lastSeenTick === null ? { ...key, kind: 'static', lastSeenTick: null }
      : { ...key, kind: 'dynamic', lastSeenTick: row.lastSeenTick };
  });
  const database = createForwardingDatabase(room.bridgeId, plate.initial.tick, room.dynamicLifetimeTicks, rows);
  if (database.kind === 'authoring-error') throw new Error(database.reason);
  const actions = plate.steps.slice(0, count).map<LinkTraceAction>(({ id: stepId, tick, action }) =>
    action.source === undefined ? { kind: 'advance-clock', stepId, tick, bridgeId: room.bridgeId }
      : { kind: 'receive', stepId, tick, ingressPortId: qualify(action.port), captureFcs: 'included', capture: mirrorFrame(action) });
  const trace = replayLinkTrace({
    profileId: room.register.profile, caseId: qualify(plate.id), configurationRevision: room.register.revision, attempt,
    topology, bridges: [{ database, states: { ...states, 'spec002:VLAN-10': access } }],
  }, actions);
  if (trace.kind === 'authoring-error') throw new Error(trace.reason);
  return trace;
}
