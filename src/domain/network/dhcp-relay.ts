// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { scenarioTopology } from '../../content/schema-types.generated.ts';
import { forwardEthernetFrame } from '../ethernet-egress.ts';
import { ethernetFcs } from '../ethernet-integrity.ts';
import { createForwardingDatabase, type ForwardingDatabase } from '../forwarding-database.ts';
import { encodeNeighborFrame } from '../neighbor-resolution.ts';
import { evaluateOptics } from '../optics.ts';
import type { ActionId, WorldVersion } from '../types.ts';
import { parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';

const home = 'spec007:W04', bridge = 'spec002:C06', server = '192.0.2.9';
const broadcast = '255.255.255.255', zero = '0.0.0.0';
const optical = 'spec001:PROFILE-OPTICAL';
const gateway = '10.40.0.1';
const old = { ip: '10.40.0.30', mac: '02:00:00:00:40:30', requestedAtS: -600, expiresAtS: 6600 };
const clientMac = '02:00:00:00:40:31';
const options = (dns: string, seconds: number) =>
  [[1, '255.255.255.0'], [3, gateway], [6, dns], [51, seconds]] as const;

/** NW04 v1. One settled span, one server, one fresh client. The only clock is
 * the exercise's virtual seconds. No renewals, retries on the wire or option 82. */
const rift = {
  model: 'NW04', version: 1, ticket: 'spec007:X1', family: 'ipv4', vrf: 'default',
  topology: {
    W: { trunk: [10, 40], ports: { control: 10, old: 40, fresh: 40, static: 40, peer: 40 },
      trusted: ['t', 'peer'], untrusted: ['old', 'fresh', 'static'], snooping: [40], dai: [40] },
    G: { svi10: '10.10.0.1/24', svi40: gateway + '/24', serverPort: '192.0.2.1/24',
      ospf: { peerId: '192.0.2.2', peerIP: '10.40.0.2', vlan: 40, area: 0, roles: ['G BDR', 'peer DR'] } },
    server: { address: server + '/24', routeToClients: ['10.40.0.0/24', '192.0.2.1'], dhcpEnabled: true },
    hosts: { control: ['10.10.0.10', '02:00:00:00:10:10'], old: [old.ip, old.mac],
      fresh: [null, clientMac], static: ['10.40.0.90', '02:00:00:00:40:90'] },
    gatewayMac: { 10: '02:00:00:00:10:01', 40: '02:00:00:00:40:01' }, fdbAgeS: 300,
  },
  meter: { profile: optical, sensitivityDbm: -14, maximumDbm: -1, requiredMarginDb: 2,
    inclusive: true, compatible: true, kind: 'optical-receive-range', action: 'measure-optics' },
  fixtures: { cut: { rxDbm: -15, carrier: false }, restored: { rxDbm: -12, carrier: true } },
  tables: { oldServer: old, oldSnoop: [40, 'old', old.ip, old.mac, old.expiresAtS], arpAcl: [],
    poolMap: { [gateway]: '10.40.0.0/24' } as Record<string, string>, available: ['10.40.0.31'],
    exclusions: [gateway, '10.40.0.2', '10.40.0.90'], oldOptions: options('192.0.2.53', 7200),
    offerOptions: options('192.0.2.54', 3600), noOtherDhcp: true },
  packet: { transport: 'UDP', htype: 1, hlen: 6, chaddr: clientMac, ciaddr: zero, flags: '0x8000',
    initialGiaddr: zero, initialHops: 0, option82: false, serverId: server },
  submission: [{ layer: 1, observer: 'prism-and-rift' }, { layer: 2, observer: 'W' }, { layer: 3, observer: 'G-and-S' }],
} as const;

export type RelayProfile = typeof rift;
export function dhcpRelayProfile(): RelayProfile { return structuredClone(rift); }

type Lease = Readonly<typeof old>;
type Configuration = { readonly span: 'cut' | 'restored'; readonly allowedAtG: readonly number[]; readonly helper: string | null };
type Stamp = { readonly atS: number; readonly revision: number };
type Station = typeof home | typeof bridge;
const broken: Configuration = { span: 'cut', allowedAtG: [10], helper: null };
const intact: Configuration = { span: 'restored', allowedAtG: [10, 40], helper: server };
const noWrites = { earlierWrites: 0, saveWrites: 0, rightsChanges: 0, assistanceChanges: 0 } as const;

export function relayStart(path: 'loan' | 'visits' = 'loan',
  identity = { attempt: 1, run: 1, segment: 1, ticketIssue: 'bridge-A' }) {
  const visit = path === 'visits';
  return { ...identity, atS: 0, revision: 0, configuration: structuredClone(broken),
    stations: { span: visit ? 'spec001:R11' : home, meter: visit ? 'spec001:R06' : home,
      bridge: visit ? bridge : home, routing: home },
    path, eligibleVisits: visit, leased: ['old'], currentProofs: [], history: [], objective: 'open' } as const;
}
type Start = ReturnType<typeof relayStart>;
type Inspection = Stamp & {
  readonly configuration: Configuration;
  readonly sender: { vlan: number; port: 'static' | 'fresh'; ip: string; mac: string; target: string };
  readonly assignment: 'static' | 'dhcp';
  readonly trust: 'untrusted';
  readonly inspection: true;
  readonly serverBindings: readonly Lease[];
  readonly snoopingClients: readonly string[];
  readonly policyView: 'open' | 'unread';
  readonly localArpPermits: readonly (readonly [number, string, string])[];
  readonly observed: 'permit' | 'drop';
};
type OptionPair = { atS: number; observer: 'S'; leases: readonly Lease[];
  orderedOptionSets: readonly ReturnType<typeof options>[] };
type Meter = { atS: number; profile: string; rxDbm: number; carrier: boolean };
type Snapshot = Stamp & { configuration: Configuration; serverBindings: readonly Lease[]; currentProofs: readonly number[] };
export type RelayInitial = Start | Inspection | OptionPair | Meter | Snapshot | { atS: number; scenario: string };

export const relayRepairs = {
  fiber: ['restore-fiber', 'W.t-G.t'], trunk: ['allow-vlan', 'G.t', 40], helper: ['set-helper', 'G.Vlan40', server],
} as const;
type Repair = typeof relayRepairs[keyof typeof relayRepairs];
type Report = { finding: string; sample?: number; layers?: readonly number[]; giaddr?: string; pool?: string };
export type RelayStep = { readonly atS: number } & (
  | { readonly repair: Repair }
  | { readonly probe: 'bottom-up'; readonly stopAfter: 'sample' | 'OFFER' }
  | { readonly submit: Report }
);
export type RelayAction =
  | { type: 'repair-and-test'; steps: readonly RelayStep[] }
  | { type: 'read-cards'; requests: readonly (readonly [string, string])[] }
  | { type: 'classify-meter'; finding: string }
  | { type: 'investigate-arp'; finding: string; testOnCopy: 'exact-arp-permit' | 'approved-binding' | 'restore-approved-binding' | null }
  | { type: 'compare-options'; answer: { mask: string; router: string; dns: readonly string[];
      durationS?: readonly number[]; durationMinutes?: readonly number[] } }
  | { type: 'load' };

export interface RelayEvent {
  readonly type: string;
  readonly atS: number;
  readonly revision?: number;
  readonly layer?: number;
  readonly station?: string;
  readonly observer?: string;
  readonly [field: string]: unknown;
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
freeze(relayRepairs);

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return false;
  return Object.keys(a).length === Object.keys(b).length
    && Object.keys(b).every(key => Object.hasOwn(a, key) && same(Reflect.get(a, key), Reflect.get(b, key)));
}

class InvalidExercise extends Error {}
function requireInput(valid: unknown, reason: string): asserts valid {
  if (!valid) throw new InvalidExercise(reason);
}

function refused(reason: string) {
  return { outcome: 'authoring-error', reason,
    events: [{ type: 'content.refused', atS: 0, reason, recoverable: true }],
    residual: { snapshot: 'unchanged', ticketCredit: false, learnerFailures: 0, completions: 0, ...noWrites } } as const;
}

// Clone before freezing. Replay uses the caller's evidence only as input.
function checked<T>(run: () => T) {
  try { return freeze(structuredClone(run())); }
  catch (error) {
    if (error instanceof InvalidExercise) return freeze(refused(error.message));
    throw error;
  }
}

function svi(vlan: 10 | 40) {
  const prefix = parseIpv4Prefix(rift.topology.G[`svi${vlan}`], 'interface', 'author');
  requireInput(prefix.outcome === 'accepted', 'invalid-svi');
  return prefix;
}

function selectPool(giaddr: string, tables: RelayProfile['tables']) {
  const prefix = tables?.poolMap?.[giaddr];
  requireInput(prefix === svi(40).network, 'no-relay-to-pool-mapping');
  const ip: string = tables.available?.[0];
  const block = parseIpv4Prefix(prefix, 'network', 'author');
  const lease = parseIpv4Address(ip, 'author');
  requireInput(block.outcome === 'accepted' && lease.outcome === 'accepted'
    && block.first < lease.value && lease.value < block.last && ip !== old.ip
    && Array.isArray(tables.exclusions) && !tables.exclusions.some(address => address === ip), 'invalid-pool-address');
  return { prefix, offer: ip };
}

function validateProfile(profile: RelayProfile) {
  requireInput(profile?.meter?.profile === optical, 'missing-inherited-optical-profile');
  selectPool(svi(40).address, profile.tables);
  requireInput(same(profile.submission, rift.submission), 'anonymous-combined-evidence');
  requireInput(parseIpv4Address(profile.tables.offerOptions?.[2]?.[1], 'author').outcome === 'accepted', 'malformed-dns-option');
  requireInput(same(profile, rift), 'unsupported-relay-profile');
}

type Probe = Stamp & { readonly carrier: boolean; readonly vlan40: boolean;
  readonly helper: string | null; readonly station: Station; readonly stopAfter?: 'sample' | 'OFFER' };

/** RFC 1542 §4.1 and RFC 2131 §§3.1, 4.1, 4.3. A probe owns just the
 * fresh transaction. The caller owns the retained lease and switch tables. */
function exchange({ atS, revision, carrier, vlan40, helper, station, stopAfter = 'sample' }: Probe) {
  requireInput(Number.isSafeInteger(atS) && atS >= 0 && atS <= 240 && Number.isSafeInteger(revision)
    && revision >= 0 && revision <= 3 && typeof carrier === 'boolean' && typeof vlan40 === 'boolean'
    && (station === bridge || station === home) && (helper === null || helper === server)
    && (stopAfter === 'sample' || stopAfter === 'OFFER'), 'unsupported-probe');
  const { packet, tables } = rift;
  const l3 = { atS, revision, layer: 3, station: home };
  const l2 = { atS, revision, layer: 2, station };
  const events: RelayEvent[] = [{ ...l3, type: 'helper.checked', observer: 'G', svi: 'Vlan40', target: helper }];
  const xid = 4000 + revision;
  const id = { xid, chaddr: packet.chaddr };
  const giaddr = svi(40).address;
  function fromClient(message: 'DISCOVER' | 'REQUEST', offered?: string) {
    const fields = { ...l3, ...id, message, ...(offered ? { requestedIP: offered, serverId: server } : {}) };
    events.push({ ...fields, type: 'dhcp.broadcast', observer: 'fresh', src: packet.ciaddr, dst: broadcast,
      ports: [68, 67], giaddr: packet.initialGiaddr, hops: packet.initialHops });
    if (carrier && vlan40 && helper) events.push({ ...fields, type: 'dhcp.relay', observer: 'G',
      src: giaddr, dst: helper, ports: [67, 67], giaddr, hops: packet.initialHops + 1 });
  }

  fromClient('DISCOVER');
  if (!carrier || !vlan40 || !helper) {
    const reason = !carrier ? 'no-carrier' : !vlan40 ? 'vid-omitted-on-ingress' : 'no-helper';
    const location = !carrier ? { ...l2, observer: 'W' } : !vlan40 ? { ...l2, observer: 'G.t' }
      : { ...l3, observer: 'G.Vlan40' };
    events.push({ ...location, type: 'dhcp.stopped', reason, relayObserved: false, offers: 0 });
    return { outcome: 'stopped', reason, events, binding: null, pendingOffer: null } as const;
  }

  const { prefix, offer } = selectPool(giaddr, tables);
  events.push({ ...l3, type: 'pool.selected', observer: 'S', giaddr, prefix, offer });
  function reply(message: 'OFFER' | 'ACK') {
    const fields = { ...l3, ...id, message, giaddr, hops: 0, src: packet.serverId,
      yiaddr: offer, serverId: packet.serverId, options: tables.offerOptions };
    events.push({ ...fields, type: 'dhcp.to-relay', observer: 'S', dst: giaddr, ports: [67, 67] },
      { ...fields, type: 'dhcp.to-client', observer: 'G', dst: broadcast, ports: [67, 68] });
  }
  reply('OFFER');
  if (stopAfter === 'OFFER') {
    events.push({ ...l3, type: 'capture.paused', observer: 'fresh', before: 'REQUEST', bound: false });
    return { outcome: 'offered', events, giaddr, pool: prefix, binding: null, pendingOffer: offer } as const;
  }

  fromClient('REQUEST', offer);
  const expiresAtS = atS + tables.offerOptions[3][1];
  const binding = { ip: offer, mac: packet.chaddr, requestedAtS: atS, expiresAtS };
  events.push({ ...l3, type: 'binding.committed', observer: 'S', row: binding });
  reply('ACK');
  events.push({ ...l2, type: 'snooping.installed', observer: 'W', ingress: 't',
    row: [40, 'fresh', offer, packet.chaddr, expiresAtS] },
  { ...l3, type: 'lease.bound', observer: 'fresh', ip: offer, xid, conflict: false, expiresAtS });
  return { outcome: 'bound', events, giaddr, pool: prefix, binding, pendingOffer: null } as const;
}

export function traceDhcp(input: Probe) {
  return checked(() => {
    requireInput(input && typeof input === 'object'
      && Object.keys(input).every(key => ['atS', 'revision', 'carrier', 'vlan40', 'helper', 'station', 'stopAfter'].includes(key)),
    'unsupported-probe');
    return exchange(input);
  });
}

function meterReading(rxDbm: number, attempt: number, revision: number) {
  const meter = rift.meter;
  const version = { attemptId: 'spec007:X1-' + attempt, configurationRevision: revision } as WorldVersion;
  const reading = evaluateOptics({
    kind: meter.kind, compatible: meter.compatible, inclusiveBounds: meter.inclusive,
    sensitivity: { value: meter.sensitivityDbm, unit: 'dBm' }, maximumReceive: { value: meter.maximumDbm, unit: 'dBm' },
    requiredMargin: { value: meter.requiredMarginDb, unit: 'dB' }, receive: { value: rxDbm, unit: 'dBm' },
  }, { actionId: 'spec007:X1-meter' as ActionId, expectedVersion: version, input: { kind: meter.action } }, version);
  const power = reading.observations[0];
  requireInput(power?.kind === 'optical-power', 'invalid-optical-reading');
  const result = power.overload ? 'above-maximum' : !power.sensitivityMet ? 'below-receiver-sensitivity'
    : !power.reserveMet ? 'reserve-shortfall' : 'pass';
  return { rxDbm, marginDb: power.margin.value, result };
}

const vlanId = (vlan: number) => 'spec002:VLAN-' + vlan;
const west = 'spec002:West', east = 'spec002:East', wt = 'spec002:west-span', gt = 'spec002:east-span';
const tap = (name: string) => 'spec002:' + name;

/** Filter to the two ARP probes before DISCOVER. G.t is G's only bridge port.
 * A missing span has no egress. Local SVI replies enter W as tagged frames. */
function switches(carrier: boolean, allowed: readonly number[]): scenarioTopology {
  const access = ['control', 'old'] as const;
  const trunk = (id: string, vlans: readonly number[]) => ({ id, medium: 'fiber' as const,
    membership: { mode: 'trunk' as const, tagNative: false, nativeVlanId: vlanId(99), allowedVlanIds: vlans.map(vlanId) } });
  return {
    id: tap('TOPOLOGY-X1'), roomId: bridge, vlans: [10, 40, 99].map(vid => ({ id: vlanId(vid), vid })),
    devices: [
      { kind: 'bridge', id: west, ports: [
        ...access.map(name => ({ id: tap(name), medium: 'copper' as const, membership: {
          mode: 'access' as const, dataVlanId: vlanId(rift.topology.W.ports[name]),
        } })), trunk(wt, rift.topology.W.trunk),
      ] },
      { kind: 'bridge', id: east, ports: [trunk(gt, allowed)] },
      ...access.map(name => ({ kind: 'host' as const, id: tap(name + '-host'),
        ports: [{ id: tap(name + '-nic'), medium: 'copper' as const, membership: { mode: 'endpoint' as const } }] })),
    ],
    links: [
      ...access.map(name => ({ id: tap(name + '-drop'), medium: 'copper' as const, ends: [tap(name), tap(name + '-nic')] })),
      ...(carrier ? [{ id: tap('span'), medium: 'fiber' as const, ends: [wt, gt] }] : []),
    ],
    observationPortIds: [wt, gt, ...access.map(tap)],
  };
}

function arpFrame(ingress: 'control' | 'old', reply: boolean) {
  const { hosts, W, gatewayMac } = rift.topology;
  const vlan = W.ports[ingress], [ip, mac] = hosts[ingress];
  const src = reply ? gatewayMac[vlan] : mac;
  const image = encodeNeighborFrame({
    ethernet: { type: '0x0806', src, dst: reply ? mac : 'ff:ff:ff:ff:ff:ff' },
    arp: { hardwareType: 1, protocolType: '0x0800', hardwareLength: 6, protocolLength: 4, operation: reply ? 2 : 1,
      senderHardware: src, senderProtocol: reply ? svi(vlan).address : ip,
      targetHardware: reply ? mac : '00:00:00:00:00:00', targetProtocol: reply ? ip : svi(vlan).address },
  });
  if (!reply) return image;
  const tagged = new Uint8Array(image.length + 4);
  tagged.set(image.subarray(0, 12));
  tagged.set([0x81, 0, 0, vlan], 12);
  tagged.set(image.subarray(12, -4), 16);
  tagged.set(ethernetFcs(tagged.subarray(0, -4)), tagged.length - 4);
  return tagged;
}

function card(stamp: Stamp, station: Station, layer: 2 | 3, observer: string,
  command: string, filter: string, rows: readonly unknown[]) {
  return { type: 'card', ...stamp, station, layer, observer, command, filter, rows,
    family: rift.family, vrf: rift.vrf } as const;
}

function observeSwitches(stamp: Stamp, station: Station, carrier: boolean, allowed: readonly number[]) {
  const { W, hosts, gatewayMac, fdbAgeS } = rift.topology;
  const topology = switches(carrier, allowed);
  const westForwarding = carrier ? W.trunk : [];
  const eastForwarding = carrier ? allowed : [];
  const l2 = { ...stamp, station, layer: 2 };
  const trunk = (observer: string, configured: readonly number[], active: readonly number[]) =>
    card(stamp, station, 2, observer, 'show interfaces trunk', 'port, configured VLANs, forwarding VLANs', [['t', configured, active]]);
  const events: RelayEvent[] = [
    { ...l2, type: 'tree.settled', observer: 'W', westForwarding, eastForwarding, status: carrier ? 'settled' : 'link-down' },
    trunk('W', W.trunk, westForwarding), trunk('G', allowed, eastForwarding),
  ];
  function receiver(id: string) {
    const fdb = createForwardingDatabase(id, 0, fdbAgeS);
    requireInput(fdb.kind === 'forwarding-database', 'invalid-bridge');
    let database: ForwardingDatabase = fdb;
    const ports = topology.devices.find(device => device.id === id)!.ports;
    const states = Object.fromEntries(W.trunk.map(vlan => [vlanId(vlan),
      Object.fromEntries(ports.map(port => [port.id, 'forwarding' as const]))]));
    return {
      receive(ingressPortId: string, capture: Uint8Array) {
        const result = forwardEthernetFrame(topology, database, states,
          { ingressPortId, capture, captureFcs: 'included', tick: stamp.atS }, 'quay');
        requireInput(result.kind === 'bridge-receive', 'invalid-bridge-reception');
        database = result.learning.database;
        return result;
      },
      table(observer: string) {
        const rows = database.rows.map(({ vid, mac, portId }) => [vid, mac,
          portId === gt || portId === wt ? 't' : portId.slice('spec002:'.length)]);
        return card(stamp, station, 2, observer, 'show mac address-table',
          'dynamic rows for control, old and their gateways before DISCOVER', rows);
      },
    };
  }
  const w = receiver(west), g = receiver(east);
  const gatewayArp: Record<'control' | 'old', string | null> = { control: null, old: null };
  for (const ingress of ['control', 'old'] as const) {
    const vlan = W.ports[ingress], sender = hosts[ingress][1], target = svi(vlan).address;
    const info = { ...l2, vlan };
    const local = w.receive(tap(ingress), arpFrame(ingress, false));
    requireInput(local.admission.kind === 'admitted' && local.admission.vid === vlan, 'invalid-access-vlan');
    events.push({ ...info, type: 'arp.request', observer: 'W', sender, target, ingress, learnedOn: ingress,
      guard: vlan === 40 ? 'old-binding-match' : 'outside-inspection' });
    const copy = local.copies.find(frame => frame.portId === wt);
    if (!copy) {
      requireInput(!carrier, 'missing-trunk-copy');
      events.push({ ...info, type: 'arp.blocked', observer: 'W', reason: 'no-carrier', emitted: false, reply: false });
      continue;
    }
    events.push({ ...info, type: 'arp.tagged', observer: 'W', egress: 't' });
    const { admission } = g.receive(gt, copy.capture);
    if (admission.kind === 'rejected') {
      events.push({ ...info, type: 'arp.blocked', observer: 'G', reason: admission.code, learned: false, reply: false });
      continue;
    }
    requireInput(admission.kind === 'admitted' && admission.wireTag?.vid === vlan, 'invalid-tag');
    const reply = w.receive(wt, arpFrame(ingress, true));
    requireInput(reply.selection.decision === 'forward-unicast' && reply.copies[0]?.portId === tap(ingress), 'invalid-return');
    gatewayArp[ingress] = gatewayMac[vlan];
    events.push({ ...info, type: 'arp.received', observer: 'G', ingress: 't', learned: sender, acceptedBy: 'Vlan' + vlan },
      { ...info, type: 'arp.reply', observer: 'G', source: gatewayMac[vlan], destination: sender, tagged: true },
      { ...info, type: 'arp.delivered', observer: 'W', learned: gatewayMac[vlan], ingress: 't', egress: ingress,
        tagged: false, cache: [target, gatewayMac[vlan]] });
  }
  const oldReachable = gatewayArp.old !== null;
  events.push(w.table('W'), g.table('G'), { ...l2, type: 'gateways.checked', observer: 'W',
    controlReachable: gatewayArp.control !== null, oldLease: old, oldGatewayReachable: oldReachable });
  return { events, gatewayArp, oldReachable, eastForwarding };
}

function routeCards(stamp: Stamp, forwarding: readonly number[]) {
  const { peerId, peerIP, vlan } = rift.topology.G.ospf;
  const interfaces = rift.topology.W.trunk.map(id => ['Vlan' + id, svi(id).address, forwarding.includes(id) ? 'up' : 'down']);
  const connected = rift.topology.W.trunk.filter(id => forwarding.includes(id)).map(id => [svi(id).network, 'Vlan' + id]);
  // A settled adjacency is supplied only on this matching, connected segment.
  const neighbors = forwarding.includes(vlan) ? [[peerId, peerIP, 'FULL/DR', 'Vlan' + vlan]] : [];
  return [
    card(stamp, home, 3, 'G', 'show ip interface brief', 'SVI, IP, line protocol', interfaces),
    card(stamp, home, 3, 'G', 'show ip route', 'connected client prefixes', connected),
    card(stamp, home, 3, 'G', 'show ip ospf neighbor', 'Vlan40', neighbors),
  ];
}

function leaseCard(stamp: Stamp, leases: readonly Lease[]) {
  return card(stamp, home, 3, 'S', 'show ip dhcp binding', 'VLAN 40 leases', leases);
}

function observe(start: Start, stamp: Stamp, config: Configuration, stopAfter: 'sample' | 'OFFER') {
  const { stations } = start;
  const { rxDbm, carrier } = rift.fixtures[config.span];
  const meter = meterReading(rxDbm, start.attempt, stamp.revision);
  const link = observeSwitches(stamp, stations.bridge, carrier, config.allowedAtG);
  const { oldReachable, gatewayArp, eastForwarding } = link;
  const trace = exchange({ ...stamp, carrier, vlan40: eastForwarding.includes(40), helper: config.helper,
    station: stations.bridge, stopAfter });
  const serverBindings = trace.binding ? [old, trace.binding] : [old];
  const proofLayers: number[] = [];
  if (meter.result === 'pass' && carrier) {
    proofLayers.push(1);
    if (oldReachable && gatewayArp.control) {
      proofLayers.push(2);
      if (trace.outcome === 'bound') proofLayers.push(3);
    }
  }
  const sample = { revision: stamp.revision, proofLayers, oldReachable, freshLease: trace.binding?.ip ?? null,
    pendingOffer: trace.pendingOffer, serverBindings, gatewayArp, snoopingClients: trace.binding ? ['old', 'fresh'] : ['old'] };
  const events: RelayEvent[] = [
    { ...stamp, type: 'meter.read', layer: 1, observer: 'prism', station: stations.meter, profile: optical, ...meter },
    { ...stamp, type: 'carrier.read', layer: 1, observer: 'rift', station: stations.span, up: carrier },
    ...link.events, ...routeCards(stamp, eastForwarding), ...trace.events, leaseCard(stamp, serverBindings),
    { type: 'sample.closed', atS: stamp.atS, ...sample },
  ];
  return { events, sample, trace };
}

const faults = ['fiber', 'trunk', 'helper'] as const;
function outstanding(settings: Configuration) {
  return faults.filter(name => name === 'fiber' ? settings.span === 'cut'
    : name === 'trunk' ? !settings.allowedAtG.includes(40) : !settings.helper);
}

type Observation = ReturnType<typeof observe>;
function checkReport(report: Report, current: Observation | null, config: Configuration,
  history: readonly number[], lastRepair: Repair | null) {
  if (report.sample !== undefined && history.includes(report.sample)) {
    return lastRepair?.[0] === 'set-helper' ? 'sample-retired-by-helper-change' : 'sample-retired-by-change';
  }
  if (!current) return 'no-observations';
  const { sample, trace } = current;
  if (report.sample !== sample.revision) return 'missing-current-sample';
  if (report.finding === 'substitute-manual-address-for-dhcp') return 'manual-address-cannot-prove-relay';
  if (trace.outcome === 'stopped') {
    if (sample.oldReachable && trace.reason === 'no-helper') return 'old-lease-survived-no-relay';
    const issues = { fiber: 'cut', trunk: 'vlan40-omitted', helper: 'helper-absent' };
    return outstanding(config).map(key => issues[key]).join('-and-');
  }
  if (trace.outcome === 'offered') return 'no-request-ack-or-new-binding';
  if (report.finding === 'pool-from-server-link' || (report.giaddr !== undefined && report.giaddr !== trace.giaddr)
    || (report.pool !== undefined && report.pool !== trace.pool)) return 'receiving-svi-selects-client-pool';
  if (report.finding !== 'repaired' || !same(sample.proofLayers, [1, 2, 3])
    || !same(report.layers, sample.proofLayers)) return 'require-three-current-proofs';
  return 'current-three-layer-proof';
}

/** A partial action list can show settings and observations, but it cannot
 * complete the exercise. Only the final submission can use this attempt's sample. */
function runSteps(steps: readonly RelayStep[], initial: Start) {
  requireInput(initial && typeof initial === 'object', 'missing-ticket');
  const { attempt, run, segment, ticketIssue, path, stations } = initial;
  requireInput((path === 'loan' || path === 'visits') && [attempt, run, segment].every(n => Number.isSafeInteger(n) && n > 0)
    && typeof ticketIssue === 'string' && ticketIssue.trim() && same(initial, relayStart(path, { attempt, run, segment, ticketIssue })),
  'invalid-ticket-start');
  requireInput(Array.isArray(steps), 'invalid-steps');
  const history: number[] = [];
  const events: RelayEvent[] = [];
  let configuration = broken, revision = 0, time = 0;
  let lastRepair: Repair | null = null, current: Observation | null = null;
  let outcome: 'accepted' | 'rejected' | 'observed' = 'observed';
  for (const step of steps) {
    requireInput(step && typeof step === 'object' && outcome === 'observed', 'invalid-step');
    const { atS } = step;
    requireInput(Number.isSafeInteger(atS) && atS >= time && atS <= 240, 'invalid-clock');
    time = atS;
    if ('repair' in step) {
      const change = faults.find(name => same(step.repair, relayRepairs[name]));
      requireInput(change && same(step, { atS, repair: step.repair }) && outstanding(configuration).includes(change)
        && atS === revision * 60 + 1, 'unsupported-repair');
      const retiredSample = current?.sample.revision ?? null;
      if (retiredSample !== null) history.push(retiredSample);
      current = null;
      revision++;
      lastRepair = step.repair;
      configuration = { ...configuration, ...(change === 'fiber' ? { span: intact.span }
        : change === 'trunk' ? { allowedAtG: intact.allowedAtG } : { helper: intact.helper }) };
      events.push({ type: 'configuration.changed', atS, revision, repair: step.repair, configuration, retiredSample, proofLayers: [] });
      if (configuration.span === 'restored' && change !== 'helper') {
        events.push({ type: 'tree.reconverging', atS, revision, layer: 2, observer: 'W-G', station: stations.bridge,
          pendingAtG: change === 'fiber' ? configuration.allowedAtG : [40] });
      }
      continue;
    }
    requireInput(atS === revision * 60, 'unsettled-observation');
    if ('probe' in step) {
      requireInput(same(step, { atS, probe: 'bottom-up', stopAfter: step.stopAfter })
        && (step.stopAfter === 'sample' || step.stopAfter === 'OFFER'), 'unsupported-probe');
      current = observe(initial, { atS, revision }, configuration, step.stopAfter);
      events.push(...current.events);
    } else {
      requireInput('submit' in step && typeof step.submit?.finding === 'string'
        && Object.keys(step.submit).every(key => ['finding', 'sample', 'layers', 'giaddr', 'pool'].includes(key))
        && same(step, { atS, submit: step.submit }), 'unsupported-report');
      const reason = checkReport(step.submit, current, configuration, history, lastRepair);
      outcome = reason === 'current-three-layer-proof' ? 'accepted' : 'rejected';
      events.push({ type: 'report.' + outcome, atS, revision, reason,
        proofLayers: current?.sample.proofLayers ?? [], retry: outcome === 'rejected' });
    }
  }
  const accepted = outcome === 'accepted';
  return { outcome, events, identity: { attempt, run, segment, ticketIssue, ticket: rift.ticket, family: rift.family, path },
    residual: { configuration, revision, currentSample: current?.sample ?? null, history,
      ...(current ? {} : { serverBindings: [old], snoopingClients: ['old'], leaseProven: false }),
      retry: outcome === 'rejected', X1: accepted, O04: accepted, W05Open: accepted, ...noWrites } } as const;
}

export function replayRelay(steps: readonly RelayStep[], initial = relayStart()) {
  return checked(() => runSteps(steps, initial));
}

function stationResult(retry: boolean, events: RelayEvent[], extra: object = {}) {
  return { outcome: retry ? 'rejected' : 'accepted', events,
    residual: { snapshot: 'unchanged', ticketCredit: false, retry, ...extra, ...noWrites } } as const;
}

function classifyMeter(input: Meter, finding: string) {
  const { atS, profile, rxDbm, carrier } = input;
  requireInput(profile === optical, 'missing-inherited-optical-profile');
  requireInput(typeof carrier === 'boolean' && atS === 0, 'invalid-meter');
  const observation = meterReading(rxDbm, 1, 0);
  const retry = finding !== observation.result;
  return stationResult(retry, [
    { type: 'meter.read', atS, layer: 1, observer: 'prism', ...observation },
    { type: 'carrier.read', atS, layer: 1, observer: 'rift', up: carrier },
    { type: 'finding.checked', atS, result: observation.result, retry },
  ], { cutProven: false });
}

function freshLease(requestedAtS: number): Lease {
  return { ip: rift.tables.available[0], mac: clientMac, requestedAtS,
    expiresAtS: requestedAtS + rift.tables.offerOptions[3][1] };
}

function inspectArp(input: Inspection, action: Extract<RelayAction, { type: 'investigate-arp' }>) {
  const { atS, revision, sender, serverBindings, configuration, snoopingClients, localArpPermits, policyView } = input;
  const recent = freshLease(180);
  const fresh = sender?.port === 'fresh';
  const [ip, mac] = rift.topology.hosts.static;
  requireInput(input.trust === 'untrusted' && input.inspection === true && (policyView === 'open' || policyView === 'unread')
    && ((revision === 0 && atS === 0 && same(configuration, broken) && same(serverBindings, [old]))
      || (revision === 3 && atS === 181 && same(configuration, intact) && same(serverBindings, [old, recent])))
    && (same(snoopingClients, ['old']) || (revision === 3 && same(snoopingClients, ['old', 'fresh'])))
    && input.assignment === (fresh ? 'dhcp' : 'static')
    && same(sender, { vlan: 40, port: fresh ? 'fresh' : 'static', ip: fresh ? recent.ip : ip,
      mac: fresh ? recent.mac : mac, target: gateway }) && Array.isArray(localArpPermits), 'invalid-inspection');
  const match = serverBindings.some(row => row.ip === sender.ip && row.mac === sender.mac && row.expiresAtS > atS);
  requireInput(fresh === match, 'unsupported-sender');
  const snoopMatch = match && snoopingClients.includes(sender.port);
  const acl = [sender.vlan, sender.ip, sender.mac];
  const policyRead = policyView === 'open';
  requireInput(same(localArpPermits, []) || (!fresh && same(localArpPermits, [acl])), 'unsupported-arp-acl');
  const permitted = localArpPermits.some(row => same(row, acl));
  const inspect = (approved: boolean, permit: boolean) => approved || permit ? 'permit' : 'drop';
  const decision = inspect(snoopMatch, permitted);
  requireInput(decision === input.observed, 'inconsistent-inspection');
  const reason = !policyRead ? 'basis-unknown' : permitted ? 'exact-arp-permit'
    : snoopMatch ? 'matching-binding' : 'no-binding-or-arp-permit';
  const answer = !policyRead ? 'inspect-policy-first' : permitted ? 'acl-permits-static-without-snoop-entry'
    : snoopMatch ? 'snooped-client-permitted' : fresh ? 'valid-new-lease-missing-local-snoop-entry-inspection-working'
    : 'static-host-needs-arp-acl-or-approved-binding-unrelated-to-bridge';
  const atW = { atS, observer: 'W', layer: 2 };
  const events: RelayEvent[] = [
    { type: 'arp.ingress', ...atW, sender, trust: input.trust },
    { type: 'inspection.evidence', ...atW, snoopMatch, arpAcl: policyRead ? localArpPermits : null, policyRead },
    { type: 'inspection.result', ...atW, action: decision, reason },
  ];
  const change = action.testOnCopy;
  if (change !== null) {
    requireInput(policyRead && decision === 'drop' && (fresh ? change === 'restore-approved-binding'
      : change === 'exact-arp-permit' || change === 'approved-binding'), 'unsupported-local-test');
    const replay = inspect(snoopMatch || change !== 'exact-arp-permit', permitted || change === 'exact-arp-permit');
    events.push({ type: 'diagnostic.replay', ...atW, change, match: sender, decision: replay, changesServerLease: false });
  }
  const retry = action.finding !== answer;
  events.push({ type: 'finding.checked', atS, answer, retry, bridgeFaults: faults, outstanding: outstanding(configuration) });
  return stationResult(retry, events, { snoopingClients, oldLease: old });
}

function compareOptions(input: OptionPair, answer: Extract<RelayAction, { type: 'compare-options' }>['answer']) {
  const { observer, atS, orderedOptionSets: sets, leases } = input;
  requireInput(observer === 'S' && atS === 180 && same(leases, [old, freshLease(atS)])
    && same(sets, [rift.tables.oldOptions, rift.tables.offerOptions]), 'invalid-lease-data');
  const mask = sets[0]![0][1], router = sets[0]![1][1];
  const dns = sets.map(row => row[2][1]), durationS = sets.map(row => row[3][1]);
  const seconds = leases.map(row => row.expiresAtS - atS);
  const duration = answer.durationS ?? (Array.isArray(answer.durationMinutes)
    && answer.durationMinutes.every(Number.isFinite) ? answer.durationMinutes.map(minutes => minutes * 60) : null);
  const result = answer.router !== router && dns.includes(answer.router) ? 'dns-is-not-router'
    : !same(duration, durationS) && same(duration, seconds) ? 'duration-differs-from-remaining'
    : answer.mask === mask && answer.router === router && same(answer.dns, dns) && same(duration, durationS)
      && (answer.durationS === undefined || answer.durationMinutes === undefined) ? 'match' : 'options-differ';
  const retry = result !== 'match';
  return stationResult(retry, [
    { type: 'options.decoded', atS, observer, mask, router, dns, durationS },
    { type: 'lease.remaining', atS, observer, seconds },
    { type: 'finding.checked', atS, result, retry },
  ]);
}

function readCards(snapshot: Snapshot, requests: Extract<RelayAction, { type: 'read-cards' }>['requests']) {
  const { atS, revision, serverBindings, configuration, currentProofs } = snapshot;
  requireInput(atS === 180 && revision === 3 && same(configuration, intact) && same(serverBindings, [old, freshLease(atS)])
    && same(currentProofs, []) && Array.isArray(requests), 'invalid-card-snapshot');
  const stamp = { atS, revision };
  const cards = [...routeCards(stamp, configuration.allowedAtG), leaseCard(stamp, serverBindings)];
  const events = requests.map(request => {
    const match = cards.find(row => same(request, [row.observer, row.command]));
    requireInput(match, 'unsupported-card');
    return match;
  });
  return { outcome: 'observed', events, residual: { snapshot: 'unchanged', currentProofs, probes: 0,
    O04: false, X1: false, W05Open: false, ...noWrites } } as const;
}

/** Authoring errors are recoverable and produce no learner score or side effects. */
export function evaluateDhcpRelay(action: RelayAction, initial: RelayInitial, profile: RelayProfile = rift) {
  return checked(() => {
    validateProfile(profile);
    requireInput(initial && typeof initial === 'object' && action, 'missing-input');
    switch (action.type) {
      case 'repair-and-test':
        requireInput('ticketIssue' in initial, 'missing-ticket');
        return runSteps(action.steps, initial);
      case 'read-cards':
        requireInput('currentProofs' in initial && 'serverBindings' in initial, 'missing-card-snapshot');
        return readCards(initial, action.requests);
      case 'classify-meter':
        requireInput('rxDbm' in initial, 'missing-meter');
        return classifyMeter(initial, action.finding);
      case 'investigate-arp':
        requireInput('sender' in initial, 'missing-arp');
        return inspectArp(initial, action);
      case 'compare-options':
        requireInput('leases' in initial && action.answer, 'missing-leases');
        return compareOptions(initial, action.answer);
      case 'load':
        return { outcome: 'observed', events: [], residual: { snapshot: 'unchanged', ...noWrites } } as const;
      default: throw new InvalidExercise('unsupported-exercise');
    }
  });
}
