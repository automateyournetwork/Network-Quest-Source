// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { cityDevice, scenarioTopology } from '../content/schema-types.generated.ts';
import { parseMacAddress } from './mac-address.ts';
import type { admitVlanFrame } from './vlan-port.ts';

export type FdbEntry = {
  readonly vid: number;
  readonly mac: string;
  readonly portId: string;
} & (
  | { readonly kind: 'static'; readonly lastSeenTick: null }
  | { readonly kind: 'dynamic'; readonly lastSeenTick: number }
);

export interface ForwardingDatabase {
  readonly kind: 'forwarding-database';
  readonly bridgeId: string;
  readonly tick: number;
  readonly dynamicLifetimeTicks: number;
  readonly rows: readonly FdbEntry[];
}

export type IngressState = 'discarding' | 'learning' | 'forwarding';
/** States for the observed bridge, keyed by topology VLAN ID and local port ID. */
export type VlanPortStates = Readonly<Record<string, Readonly<Record<string, IngressState>>>>;
type FdbEvent = 'advance-clock' | 'expire-dynamic' | 'learn-source' | 'move-source' | 'refresh-source' | 'retain-static-source';
type AuthoringError = { readonly kind: 'authoring-error'; readonly reason: string };

function error(reason: string): AuthoringError {
  return { kind: 'authoring-error', reason };
}

/** FDB rows use numeric VIDs. Port states use the topology's VLAN identities. */
export function resolveForwardingBridge(topology: scenarioTopology, database: ForwardingDatabase, states: VlanPortStates) {
  const { bridgeId } = database;
  const bridge = topology.devices.find(device => device.id === bridgeId);
  if (bridge?.kind !== 'bridge') return error(`The FDB refers to missing bridge ${bridgeId}.`);

  const localPorts = new Set(bridge.ports.map(port => port.id));
  const vids = new Set(topology.vlans.map(vlan => vlan.vid));
  for (const row of database.rows) {
    if (!localPorts.has(row.portId)) return error(`The FDB refers to missing port ${row.portId} on ${bridgeId}.`);
    if (!vids.has(row.vid)) return error(`The FDB on ${bridgeId} refers to undeclared VID ${row.vid}.`);
  }
  for (const [vlanId, instance] of Object.entries(states)) {
    if (!topology.vlans.some(vlan => vlan.id === vlanId)) return error(`Port state on ${bridgeId} refers to undeclared VLAN ${vlanId}.`);
    for (const portId of Object.keys(instance)) {
      if (!localPorts.has(portId)) return error(`Port state for ${vlanId} refers to missing port ${portId} on ${bridgeId}.`);
    }
  }
  return bridge;
}

/** Every link listed in the ordinary-data topology is up. An uncabled spare cannot receive a frame. */
export function resolveLinkedIngress(topology: scenarioTopology, bridge: cityDevice, portId: string) {
  const port = bridge.ports.find(candidate => candidate.id === portId);
  if (!port) return error(`The observed ingress ${portId} is missing from ${bridge.id}.`);
  if (!topology.links.some(link => link.ends.includes(portId))) {
    return error(`The observed ingress ${portId} has no physical link.`);
  }
  return port;
}

/** Seed one bridge from its scenario's declared rows and explicit virtual-time profile. */
export function createForwardingDatabase(
  bridgeId: string, tick: number, dynamicLifetimeTicks: number, initialRows: readonly FdbEntry[] = [],
): ForwardingDatabase | AuthoringError {
  if (!bridgeId || !Number.isSafeInteger(tick) || tick < 0 || !Number.isSafeInteger(dynamicLifetimeTicks) || dynamicLifetimeTicks < 1) {
    return error('Declare a bridge, a nonnegative starting tick and a positive lifetime in whole ticks.');
  }
  const rows: FdbEntry[] = [];
  for (const entry of initialRows) {
    const mac = parseMacAddress(entry.mac, 'source');
    if (mac.verdict !== 'valid' || !Number.isInteger(entry.vid) || entry.vid < 1 || entry.vid > 4094 || !entry.portId) {
      return error('Each initial row requires an individual MAC, an ordinary VLAN and a port.');
    }
    if (rows.some(row => row.vid === entry.vid && row.mac === mac.canonical)) {
      return error('The initial table repeats a VLAN and individual MAC on the same bridge.');
    }
    const seen = entry.lastSeenTick;
    if (entry.kind === 'dynamic') {
      if (seen === null || !Number.isSafeInteger(seen) || seen < 0 || seen > tick || tick - seen >= dynamicLifetimeTicks) {
        return error('An initial dynamic row must have a live source observation at or before the starting tick.');
      }
    } else if (entry.kind !== 'static' || seen !== null) {
      return error('A configured static row requires a null observation tick.');
    }
    rows.push({ ...entry, mac: mac.canonical });
  }
  return { kind: 'forwarding-database', bridgeId, tick, dynamicLifetimeTicks, rows };
}

/** Advance one explicit clock or ordinary host-data step, after dispatch of protocol control traffic.
 * Use the same topology and port states for learning and egress. Prior snapshots remain available for replay.
 */
export function stepForwardingDatabase(
  topology: scenarioTopology, database: ForwardingDatabase, tick: number, states: VlanPortStates = {},
  arrival?: ReturnType<typeof admitVlanFrame>,
) {
  if (!Number.isSafeInteger(tick) || tick < database.tick) return error('The next virtual tick must be a whole tick at or after the current one.');
  if (arrival?.kind === 'authoring-error') return error(arrival.reason);
  if (arrival && arrival.bridgeId !== database.bridgeId) return error('The receiving bridge must own the observed forwarding database.');
  // Expiry and source movement can erase a dangling authored reference.
  const bridge = resolveForwardingBridge(topology, database, states);
  if (bridge.kind === 'authoring-error') return bridge;
  if (arrival) {
    const ingress = resolveLinkedIngress(topology, bridge, arrival.ingressPortId);
    if ('reason' in ingress) return ingress;
  }

  const events: FdbEvent[] = [];
  if (!arrival) events.push('advance-clock');
  const rows = database.rows.filter(row => row.kind === 'static' || tick - row.lastSeenTick < database.dynamicLifetimeTicks);
  if (rows.length < database.rows.length) events.push('expire-dynamic');

  if (arrival?.kind === 'admitted') {
    const { fields } = arrival.reception.frame;
    // The accepted receiver supplies canonical MACs and has already validated the individual source.
    const destination = fields.find(field => field.id === 'destination')!.value;
    if (parseMacAddress(destination, 'destination').addressClass === 'multicast') {
      return error('This ordinary-data exercise needs a separate control or multicast profile for that group destination.');
    }
    const state = states[arrival.vlanId]?.[arrival.ingressPortId];
    if (state === 'forwarding' || state === 'learning') {
      const source = fields.find(field => field.id === 'source')!.value;
      const index = rows.findIndex(row => row.vid === arrival.vid && row.mac === source);
      const previous = rows[index];
      if (previous?.kind === 'static') {
        events.push('retain-static-source');
      } else {
        const learned: FdbEntry = { vid: arrival.vid, mac: source, portId: arrival.ingressPortId, kind: 'dynamic', lastSeenTick: tick };
        if (previous) {
          rows[index] = learned;
          events.push(previous.portId === learned.portId ? 'refresh-source' : 'move-source');
        } else {
          rows.push(learned);
          events.push('learn-source');
        }
      }
    } else if (state !== 'discarding') {
      return error(`Declare the state of ${arrival.ingressPortId} in VLAN ${arrival.vid}.`);
    }
  }
  return { kind: 'updated', database: { ...database, tick, rows }, events } as const;
}
