// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quay from '../../content/spec002/quay-neighbors.json' with { type: 'json' };
import type { scenarioTopology } from '../content/schema-types.generated.ts';
import { ethernetFcs } from './ethernet-integrity.ts';
import { createForwardingDatabase } from './forwarding-database.ts';
import { replayLinkTrace, type LinkTraceAction, type LinkTraceStep } from './link-trace.ts';
import { parseMacAddress } from './mac-address.ts';

type Host = keyof typeof quay.stations;
const hosts: readonly Host[] = ['sender', 'peer', 'gateway'];
const { stations, bridgeId, vid } = quay;
const broadcast = 'ff:ff:ff:ff:ff:ff', allZero = '00:00:00:00:00:00';
const vlan = 'spec002:VLAN-' + vid;
const id = (name: string) => 'spec002:' + name;
const topology: scenarioTopology = {
  id: 'spec002:TOPOLOGY-quay', roomId: quay.roomId,
  vlans: [{ id: vlan, vid }],
  devices: [
    { id: bridgeId, kind: 'bridge', ports: hosts.map(host => ({
      id: id(stations[host].port), medium: 'copper', membership: { mode: 'access', dataVlanId: vlan },
    })) },
    ...hosts.map(host => ({
      id: id(host), kind: 'host' as const,
      ports: [{ id: id(host + '-nic'), medium: 'copper' as const, membership: { mode: 'endpoint' as const } }],
    })),
  ],
  links: hosts.map(host => ({ id: id(host + '-drop'), medium: 'copper', ends: [id(stations[host].port), id(host + '-nic')] })),
  observationPortIds: hosts.map(host => id(stations[host].port)),
};
const states = { [vlan]: Object.fromEntries(hosts.map(host => [id(stations[host].port), 'forwarding' as const])) };

export interface NeighborRow {
  readonly owner: Host;
  readonly interface: string;
  readonly address: string;
  readonly mac: string;
  readonly state: 'usable';
}
export interface QuayDelivery {
  readonly caseId: string;
  readonly attempt: number;
  readonly configurationRevision: number;
  readonly decision: 'on-link' | 'via-gateway';
  readonly nextHop: string | null;
  readonly destinationIp: string;
  readonly targetAddressAssigned: boolean;
  readonly initialCache: readonly NeighborRow[];
  /** Display the supplied octets. RFC 826 leaves this request field unspecified. */
  readonly requestTargetHardware?: string;
}
interface Arp {
  readonly hardwareType: 1;
  readonly protocolType: '0x0800';
  readonly hardwareLength: 6;
  readonly protocolLength: 4;
  readonly operation: 1 | 2;
  readonly senderHardware: string;
  readonly senderProtocol: string;
  readonly targetHardware: string;
  readonly targetProtocol: string;
}
const arpFormat = { hardwareType: 1, protocolType: '0x0800', hardwareLength: 6, protocolLength: 4 } as const;
type Wire = { readonly ethernet: { readonly type: '0x0806'; readonly src: string; readonly dst: string }; readonly arp: Arp }
  | { readonly ethernet: { readonly type: '0x0800'; readonly src: string; readonly dst: string }; readonly ip: { readonly src: string; readonly dst: string } };
interface Observation {
  readonly wire: Wire;
  readonly bridge: LinkTraceStep;
  readonly acceptedAt: readonly Host[];
  readonly cacheWrites: readonly NeighborRow[];
}

function unicastIpv4(address: unknown): address is string {
  if (typeof address !== 'string') return false;
  const parts = address.split('.'), first = Number(parts[0]);
  return parts.length === 4 && first > 0 && first !== 127 && first < 224
    && parts.every(octet => /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255);
}
const octets = (ip: string) => ip.split('.').map(Number);
const macOctets = (mac: string) => mac.split(':').map(byte => Number.parseInt(byte, 16));

export function isQuayRemoteDestination(address: unknown): address is string {
  return unicastIpv4(address) && hosts.every(host => stations[host].address !== address);
}

/** The Quay letter has an untagged Ethernet header and a 20-octet IPv4 header. */
export function setQuayLetterDestination(frame: Uint8Array, address: string): void {
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  frame.set(octets(address), 30);
  view.setUint16(24, 0);
  let sum = 0;
  for (let offset = 14; offset < 34; offset += 2) sum += view.getUint16(offset);
  while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
  view.setUint16(24, ~sum);
}

/** Finite untagged images for the local Quay trace. IP data carries the two-byte NQ letter. */
export function encodeNeighborFrame(wire: Wire) {
  const frame = new Uint8Array(64), view = new DataView(frame.buffer);
  frame.set(macOctets(wire.ethernet.dst)); frame.set(macOctets(wire.ethernet.src), 6);
  if ('arp' in wire) {
    view.setUint16(12, 0x0806);
    frame.set([0, 1, 8, 0, 6, 4, 0, wire.arp.operation], 14);
    frame.set(macOctets(wire.arp.senderHardware), 22);
    frame.set(octets(wire.arp.senderProtocol), 28);
    frame.set(macOctets(wire.arp.targetHardware), 32);
    frame.set(octets(wire.arp.targetProtocol), 38);
  } else {
    view.setUint16(12, 0x0800);
    frame.set([0x45, 0, 0, 30, 0, 1, 0, 0, 64, 17], 14);
    frame.set(octets(wire.ip.src), 26);
    setQuayLetterDestination(frame, wire.ip.dst);
    frame.set([0x9c, 0x40, 0x9c, 0x41, 0, 10, 0, 0, 0x4e, 0x51], 34);
  }
  frame.set(ethernetFcs(frame.subarray(0, 60)), 60);
  return frame;
}
function invalid(reason: string) {
  return { kind: 'authoring-error', reason, trace: [], learnerVerdict: null } as const;
}

/** Run one authored lookup from the supplied route decision. Every run starts with a cold
 * bridge, independently of the contents of the hosts' neighbor caches. */
export function resolveQuayDelivery(input: QuayDelivery) {
  const { decision, destinationIp, nextHop, targetAddressAssigned } = input;
  const holder: Host = decision === 'on-link' ? 'peer' : 'gateway';
  if (!['on-link', 'via-gateway'].includes(decision) || !unicastIpv4(nextHop)
    || nextHop !== stations[holder].address || (decision === 'on-link' ? nextHop !== destinationIp : !isQuayRemoteDestination(destinationIp))) {
    return invalid('Supply the Quay peer or gateway next hop and its matching destination card.');
  }
  const requestHardware = parseMacAddress(input.requestTargetHardware === undefined ? allZero : input.requestTargetHardware, 'destination');
  if (typeof targetAddressAssigned !== 'boolean' || !Array.isArray(input.initialCache) || requestHardware.verdict !== 'valid') {
    return invalid('Declare the target assignment, starting neighbor cache and six octets for request target hardware.');
  }
  const cache: NeighborRow[] = [];
  const find = (owner: Host, iface: string, addr: string) =>
    cache.findIndex(row => row.owner === owner && row.interface === iface && row.address === addr);
  for (const row of input.initialCache) {
    if (!row || !hosts.includes(row.owner) || typeof row.interface !== 'string' || !row.interface.trim() || !unicastIpv4(row.address)
      || row.state !== 'usable' || find(row.owner, row.interface, row.address) !== -1) return invalid('Invalid or repeated neighbor-cache row.');
    const reading = parseMacAddress(row.mac, 'source');
    if (reading.verdict !== 'valid' || reading.canonical === allZero) return invalid('A usable neighbor entry needs an individual hardware address.');
    cache.push({ ...row, mac: reading.canonical });
  }
  const database = createForwardingDatabase(bridgeId, 0, 300);
  if (database.kind === 'authoring-error') return invalid(database.reason);
  const scenario = { topology, bridges: [{ database, states }], profileId: quay.profileId, frameProfile: 'quay' as const,
    caseId: input.caseId, attempt: input.attempt, configurationRevision: input.configurationRevision };
  const actions: LinkTraceAction[] = [];
  const observations: Observation[] = [];
  function send(host: Host, stepId: string, wire: Wire) {
    const tick = actions.length + 1;
    actions.push({ kind: 'receive', tick, stepId, ingressPortId: id(stations[host].port), captureFcs: 'included', capture: encodeNeighborFrame(wire) });
    const trace = replayLinkTrace(scenario, actions);
    if (trace.kind === 'authoring-error') return invalid(trace.reason);
    const bridge = trace.steps.at(-1)!;
    const acceptedAt = hosts.filter(h => bridge.egress.some(copy => copy.portId === id(stations[h].port))
      && (wire.ethernet.dst === broadcast || wire.ethernet.dst === stations[h].mac));
    const cacheWrites: NeighborRow[] = [];
    if ('arp' in wire) {
      // RFC 826 first merges an existing sender mapping. Only the address holder
      // creates a previously absent row. A tap receiving a broadcast is not itself a reply.
      for (const owner of acceptedAt) {
        const iface = stations[owner].interface;
        const index = find(owner, iface, wire.arp.senderProtocol);
        const assigned = owner !== holder || targetAddressAssigned;
        if (index < 0 && !(assigned && stations[owner].address === wire.arp.targetProtocol)) continue;
        const entry = { owner, interface: iface, address: wire.arp.senderProtocol, mac: wire.arp.senderHardware, state: 'usable' } as const;
        if (index < 0) cache.push(entry);
        else cache[index] = entry;
        cacheWrites.push(entry);
      }
    }
    observations.push({ wire, bridge, acceptedAt, cacheWrites });
    return { kind: 'observed', acceptedAt } as const;
  }

  const sender = stations.sender;
  const lookup = () => cache[find('sender', sender.interface, nextHop)];
  const warm = !!lookup();
  if (!warm) {
    const request = send('sender', 'arp-request', { ethernet: { type: '0x0806', src: sender.mac, dst: broadcast },
      arp: { ...arpFormat, operation: 1, senderHardware: sender.mac, senderProtocol: sender.address,
        targetHardware: requestHardware.canonical, targetProtocol: nextHop } });
    if (request.kind === 'authoring-error') return request;
    if (targetAddressAssigned && request.acceptedAt.includes(holder)) {
      const target = stations[holder];
      const reply = send(holder, 'arp-reply', { ethernet: { type: '0x0806', src: target.mac, dst: sender.mac },
        arp: { ...arpFormat, operation: 2, senderHardware: target.mac, senderProtocol: target.address,
          targetHardware: sender.mac, targetProtocol: sender.address } });
      if (reply.kind === 'authoring-error') return reply;
    }
  }
  const mapping = lookup();
  let receipt: { observer: Host; step: number } | null = null;
  if (mapping) {
    const data = send('sender', 'ipv4-letter', { ethernet: { type: '0x0800', src: sender.mac, dst: mapping.mac },
      ip: { src: sender.address, dst: destinationIp } });
    if (data.kind === 'authoring-error') return data;
    if (targetAddressAssigned && data.acceptedAt.includes(holder)) receipt = { observer: holder, step: observations.length };
  }
  return { kind: 'neighbor-resolution', roomId: topology.roomId, profileId: scenario.profileId, caseId: input.caseId,
    attempt: input.attempt, configurationRevision: input.configurationRevision, lookup: warm ? 'hit' : 'miss',
    requestTarget: warm ? null : nextHop, decision, nextHop, destinationIp, trace: observations, receipt,
    result: warm ? 'used-cache' : mapping ? 'resolved-by-reply' : 'unresolved-at-timeout',
    cacheAfter: cache, fdbAfter: observations.at(-1)!.bridge.databaseAfter } as const;
}
