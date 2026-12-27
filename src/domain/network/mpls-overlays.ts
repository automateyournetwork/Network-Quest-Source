// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseMacAddress } from '../mac-address.ts';
import { parseIpv4Address } from './ipv4.ts';

// NW18 v1. Independent, untagged teaching samples. W and E are the two
// VTEPs. The X4 station has a working IPv4 underlay and no VNI translation.
const vlan = 50, bridgeVni = 10050, remoteLabel2 = 50050, ttl = 64;
const minSample = 68, maxSample = 1500;
const bridgeMac = '02:00:00:00:50:20', bviMac = '02:00:00:00:50:01';
const routedHost = '10.60.0.20';
const headers = {
  innerEthernet: 14, outerEthernet: 14, crcCounted: false, tagCount: 0,
  outerIPv4: 20, udp: 8, vxlan: 8, udpDestination: 4789, vniBits: 24,
} as const;
const maxVni = 2 ** headers.vniBits - 1;
const carriers = ['L2TPv3/IP', 'AToM/MPLS'] as const;
const cards = [...carriers, 'bridgeDestination', 'routedDestination'] as const;
type Role = 'L2' | 'IP' | 'bridge' | 'BVI50';
type TenantTest = 'bridge' | 'bridge-and-route';
type Fields = Record<string, unknown>;
export type OverlayProfile = 'vex' | 'evan' | 'tenant' | 'perry';
export type TenantEdit = { node: 'W' | 'E'; vni: number } &
  ({ layer: 2; vlan: 50 } | { layer: 3; vrf: 'RED' });
export type OverlayAction =
  | { type: 'validate' | 'inspect' }
  | { type: 'predict'; delivered: boolean; udpDestination: number; vniBits: number }
  | ({ type: 'read-route'; ip: string | null; vni: number } & ({ mac: string } | { macHex: string }))
  | { type: 'repair'; steps: readonly ['measure', 'edit', 'retest']; edit: TenantEdit }
  | { type: 'classify'; roles: readonly [Role, Role, Role, Role] | Readonly<Record<typeof cards[number], Role>> };
export type OverlayEvent = Readonly<Fields & { type: string }>;
export interface OverlayResult {
  readonly outcome: 'accepted' | 'rejected' | 'observed' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly OverlayEvent[];
  readonly residual: Readonly<Fields & {
    objectiveProof: null; saveChanged: false; retry: boolean;
    delivered?: boolean; fragments?: 0; innerIpMtu?: number;
    remoteMac?: string; ip?: string | null; via?: 'E';
    l2?: readonly [number, number]; l3?: readonly [number | null, number]; epoch?: number;
    underlay?: true; bridged?: boolean; routed?: boolean | null; localEvidence?: boolean; combinedTicket?: false;
    customerIpLookupsInsidePseudowires?: 0; localBviLookups?: 1;
  }>;
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
}
class Invalid extends Error {
  readonly field: string;
  constructor(field: string, reason: string) { super(reason); this.field = field; }
}
function check(ok: unknown, field: string, reason = 'outside-overlay-profile'): asserts ok {
  if (!ok) throw new Invalid(field, reason);
}
function record(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function keys(value: unknown, ...names: string[]): value is Fields {
  return record(value) && Reflect.ownKeys(value).length === names.length && names.every(k => Object.hasOwn(value, k));
}
function list(value: unknown, length: number): value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype ||
      value.length !== length || Reflect.ownKeys(value).length !== length + 1) return false;
  for (let i = 0; i < length; i++) if (!Object.hasOwn(value, i)) return false;
  return true;
}
function integer(n: unknown, min: number, max: number): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
}
function vni(value: unknown, field: string) {
  check(integer(value, 0, maxVni), field, 'VNI-does-not-fit-24-bits');
  check(value !== 0, field);
  return value;
}
function host(value: unknown, subnet: number, field: string) {
  const ip = parseIpv4Address(value, 'author');
  check(ip.outcome === 'accepted' && ip.address === value && ip.octets[0] === 10 &&
    ip.octets[1] === subnet && ip.octets[2] === 0 && integer(ip.octets[3], 1, 254), field);
  return ip.address;
}
function result(outcome: OverlayResult['outcome'], events: OverlayEvent[], state: Fields): OverlayResult {
  return { outcome, events, residual: { ...state, objectiveProof: null, saveChanged: false, retry: outcome === 'rejected' } };
}
function validated() {
  return result('observed', [{ type: 'fixture.valid' }], { stateChanged: false });
}

type VxlanMeasurement = {
  readonly type: 'vxlan.measured';
  readonly wireAddends: readonly number[];
  readonly overhead: number;
  readonly innerFrame: number;
  readonly ipAddends: readonly number[];
  readonly minimumIpMtu: number;
  readonly outerFrameNoFcs: number;
};
/** Express and Vex share these two independent sums in octets. The inner
 * packet sizes on this bench need no Ethernet padding or jumbo frames. */
export function measureVxlan(): VxlanMeasurement;
export function measureVxlan(innerIp: number): VxlanMeasurement | null;
export function measureVxlan(innerIp = maxSample): VxlanMeasurement | null {
  if (!integer(innerIp, minSample, maxSample)) return null;
  const { innerEthernet, outerEthernet, outerIPv4, udp, vxlan } = headers;
  const wireAddends = [outerEthernet, outerIPv4, udp, vxlan];
  const overhead = wireAddends.reduce((sum, bytes) => sum + bytes, 0);
  const innerFrame = innerEthernet + innerIp;
  const ipAddends = [innerFrame, vxlan, udp, outerIPv4];
  const minimumIpMtu = ipAddends.reduce((sum, bytes) => sum + bytes, 0);
  return freeze({ type: 'vxlan.measured', wireAddends, overhead, innerFrame, ipAddends,
    minimumIpMtu, outerFrameNoFcs: outerEthernet + minimumIpMtu });
}

export function vexStart(egressIpMtu = measureVxlan().minimumIpMtu, innerIp = maxSample) {
  return { headers: { ...headers }, innerIp, egressIpMtu, outerDf: true } as const;
}
function vex(initial: Fields, action: OverlayAction) {
  check(keys(initial, 'headers', 'innerIp', 'egressIpMtu', 'outerDf'), 'initial');
  const { headers: supplied, innerIp, egressIpMtu, outerDf } = initial;
  check(record(supplied), 'headers', 'unspecified-header');
  for (const [name, width] of Object.entries(headers)) {
    check(Object.hasOwn(supplied, name) && supplied[name] != null, 'headers.' + name, 'unspecified-header');
    check(supplied[name] === width, 'headers.' + name);
  }
  check(keys(supplied, ...Object.keys(headers)), 'headers');
  check(outerDf === true, 'outerDf');
  check(typeof innerIp === 'number', 'innerIp');
  const measured = measureVxlan(innerIp);
  check(measured, 'innerIp');
  const encapsulation = measured.minimumIpMtu - innerIp;
  // The bench must admit at least its smallest sample, even when a larger one fails.
  check(integer(egressIpMtu, encapsulation + minSample, 65535), 'egressIpMtu');
  if (action.type === 'validate') return validated();
  check(action.type === 'predict' && keys(action, 'type', 'delivered', 'udpDestination', 'vniBits') &&
    typeof action.delivered === 'boolean' && integer(action.udpDestination, 1, 65535) && integer(action.vniBits, 1, 64), 'action');
  const { udpDestination, vniBits } = headers;
  const delivered = measured.minimumIpMtu <= egressIpMtu;
  const correct = action.delivered === delivered && action.udpDestination === udpDestination && action.vniBits === vniBits;
  // I flag, 24 reserved bits, the VLAN 50 VNI in network order and the final reserved octet.
  const headerHex = '08000000' + bridgeVni.toString(16).padStart(vniBits / 4, '0') + '00';
  return result(correct ? 'accepted' : 'rejected', [
    { type: 'vxlan.fields', udpDestination, vni: bridgeVni, vniBits, headerHex }, measured,
    delivered ? { type: 'vxlan.carried', at: 'E', innerIp }
      : { type: 'vxlan.refused', at: 'W', reason: 'egress-IP-MTU', required: measured.minimumIpMtu, available: egressIpMtu },
  ], { delivered, fragments: 0, innerIpMtu: egressIpMtu - encapsulation });
}

export function evanStart(ip: string | null = '10.50.0.20') {
  return { routeType: 2, mac: bridgeMac, macBits: 48, ipBits: ip === null ? 0 : 32, ip, label1: bridgeVni, via: 'E' } as const;
}
// Already imported into MAC-VRF RED-50. The optional IP is a binding only.
function evan(initial: Fields, action: OverlayAction) {
  check(keys(initial, 'routeType', 'mac', 'macBits', 'ipBits', 'ip', 'label1', 'via'), 'initial');
  const { routeType, macBits, ipBits, ip, label1, via } = initial;
  check(routeType === 2 && macBits === 48 && label1 === bridgeVni && via === 'E', 'initial');
  const mac = parseMacAddress(initial['mac'], 'source');
  check(mac.verdict === 'valid' && mac.canonical !== '00:00:00:00:00:00', 'mac');
  check(ipBits !== 0 || ip === null, 'ipBits', 'IP-present-with-zero-length');
  check(ipBits === (ip === null ? 0 : 32), 'ipBits');
  if (ip !== null) host(ip, 50, 'ip');
  if (action.type === 'validate') return validated();
  check(action.type === 'read-route', 'action');
  const hex = 'macHex' in action;
  check(keys(action, 'type', hex ? 'macHex' : 'mac', 'ip', 'vni') && integer(action.vni, 0, maxVni), 'action');
  if (hex) check(typeof action.macHex === 'string' && /^[0-9a-f]{12}$/i.test(action.macHex), 'macHex');
  const claimed = parseMacAddress(hex ? action.macHex.match(/../g)!.join(':') : action.mac, 'destination');
  check(claimed.verdict === 'valid', 'mac');
  let claimedIp: string | null = null;
  if (action.ip !== null) {
    const proposed = parseIpv4Address(action.ip);
    check(proposed.outcome === 'accepted', 'ip');
    claimedIp = proposed.address;
  }
  const correct = claimed.canonical === mac.canonical && claimedIp === ip && action.vni === label1;
  return result(correct ? 'accepted' : 'rejected', [
    { type: 'mac.learned', at: 'W', mac: mac.canonical, via, vni: label1 },
    ip === null ? { type: 'binding.absent', ipBits } : { type: 'binding.shown', ip },
  ], { remoteMac: mac.canonical, ip, via });
}

export function tenantStart(test: TenantTest = 'bridge') {
  const routed = test === 'bridge-and-route';
  return { l2: [bridgeVni, routed ? bridgeVni : 10051], l3: [routed ? null : remoteLabel2, remoteLabel2],
    test, epoch: 1 } as const;
}
// Independent bridge and symmetric IRB probes. A successful underlay ping
// says nothing about either tenant service. No IP probe in the L2 exercise.
function probe(events: OverlayEvent[], test: TenantTest, l2: number[], l3: (number | null)[]) {
  const [received, mapped] = l2;
  const bridged = received === mapped;
  events.push({ type: 'underlay.ping', path: ['W', 'E', 'W'], ok: true }, bridged
    ? { type: 'bridge.delivered', at: 'E', vlan, vni: received, ttl }
    : { type: 'bridge.dropped', at: 'E', received, mapped, reason: 'no-local-bridge-for-VNI' });
  if (test === 'bridge') return { bridged, routed: null };
  const routed = l3[0] === remoteLabel2 && l3[1] === remoteLabel2;
  if (routed) {
    events.push({ type: 'route.encapsulated', at: 'W', vrf: 'RED', l3Vni: l3[0], ttl: ttl - 1 },
      { type: 'route.delivered', at: 'E', vrf: 'RED', destination: routedHost, ttl: ttl - 2 });
  } else {
    events.push({ type: 'route.unusable', at: 'W', vrf: 'RED', remoteLabel2, reason: 'no-local-L3-VNI-association' });
  }
  return { bridged, routed };
}

function tenant(initial: Fields, action: OverlayAction) {
  check(keys(initial, 'l2', 'l3', 'test', 'epoch'), 'initial');
  const { l2: bridge, l3: route, test, epoch } = initial;
  check(test === 'bridge' || test === 'bridge-and-route', 'test');
  check(integer(epoch, 1, Number.MAX_SAFE_INTEGER - 1), 'epoch');
  check(list(bridge, 2) && list(route, 2), 'mappings');
  const l2 = bridge.map((n, i) => vni(n, 'l2.' + i));
  const l3 = route.map((n, i) => n === null ? null : vni(n, 'l3.' + i));
  check(!l2.includes(remoteLabel2), 'l2');
  check(test === 'bridge' ? l2[0] !== l2[1] : l2[0] === l2[1], 'l2');
  check(l3[0] === (test === 'bridge' ? remoteLabel2 : null) && l3[1] === remoteLabel2, 'l3');
  if (action.type === 'validate') return validated();
  const events: OverlayEvent[] = [];
  probe(events, test, l2, l3);
  if (action.type === 'inspect') return result('observed', events, {
    stateChanged: false, localEvidence: false, combinedTicket: false,
  });
  check(action.type === 'repair' && keys(action, 'type', 'steps', 'edit'), 'action');
  const { steps, edit } = action;
  check(list(steps, 3) && steps[0] === 'measure' && steps[1] === 'edit' && steps[2] === 'retest', 'steps');
  check(record(edit) && (edit.node === 'W' || edit.node === 'E'), 'edit');
  const value = vni(edit.vni, 'edit.vni');
  if (edit.layer === 2) {
    check(keys(edit, 'node', 'layer', 'vlan', 'vni') && edit.vlan === vlan && !l3.includes(value), 'edit');
  } else {
    check(edit.layer === 3 && keys(edit, 'node', 'layer', 'vrf', 'vni') && edit.vrf === 'RED' &&
      (edit.node === 'W' || value === remoteLabel2) && !l2.includes(value), 'edit');
  }
  const table = edit.layer === 2 ? l2 : l3;
  const column = edit.node === 'W' ? 0 : 1;
  const changed = table[column] !== value;
  table[column] = value;
  events.push({ type: changed ? 'mapping.changed' : 'mapping.unchanged', ...edit });
  if (changed) events.push({ type: 'readings.stale', epoch });
  const { bridged, routed } = probe(events, test, l2, l3);
  const localEvidence = changed && bridged && routed !== false;
  return result(localEvidence ? 'accepted' : 'rejected', events, {
    l2, l3, epoch: changed ? epoch + 1 : epoch, underlay: true, bridged, routed, localEvidence, combinedTicket: false,
  });
}

export function perryStart() {
  return { carriers: [...carriers], bridgeDestination: bridgeMac, routedDestination: bviMac, routedIp: routedHost, ttl } as const;
}
// Four separate customer packets. Neither pseudowire routes the customer's
// packet. The bridge table has a single remote destination on the east port.
function perry(initial: Fields, action: OverlayAction) {
  check(keys(initial, 'carriers', 'bridgeDestination', 'routedDestination', 'routedIp', 'ttl'), 'initial');
  const { carriers: pair, bridgeDestination, routedDestination, routedIp, ttl } = initial;
  check(list(pair, 2) && carriers.every(name => pair.includes(name)), 'carriers');
  check(parseMacAddress(bridgeDestination, 'destination').canonical === bridgeMac, 'bridgeDestination');
  check(parseMacAddress(routedDestination, 'destination').canonical === bviMac, 'routedDestination');
  const destination = host(routedIp, 60, 'routedIp');
  check(integer(ttl, 2, 255), 'ttl');
  if (action.type === 'validate') return validated();
  check(action.type === 'classify' && keys(action, 'type', 'roles'), 'action');
  const { roles } = action;
  const answers = list(roles, 4) ? roles : keys(roles, ...cards) ? cards.map(key => roles[key]) : null;
  check(answers && answers.every(r => r === 'L2' || r === 'IP' || r === 'bridge' || r === 'BVI50'), 'roles');
  const carried = pair.map(via => ({ type: 'frame.carried', via, service: 'L2', customerTtl: ttl }));
  const routed = { type: 'packet.routed', interface: 'BVI50', destination, ttl: ttl - 1 };
  const correct = carried.every((e, i) => answers[i] === e.service) &&
    answers[2] === 'bridge' && answers[3] === routed.interface;
  return result(correct ? 'accepted' : 'rejected', [
    ...carried, { type: 'frame.bridged', group: vlan, port: 'east', ttl }, routed,
  ], { customerIpLookupsInsidePseudowires: 0, localBviLookups: 1 });
}

/** Replay one optional station. Events are ordered at virtual time zero.
 * Even a successful local repair cannot file X4 or confer O18. */
export function runOverlayTrial(profile: OverlayProfile, initial: unknown, action: OverlayAction): OverlayResult {
  try {
    check(record(initial), 'initial');
    check(record(action) && Object.hasOwn(action, 'type'), 'action');
    if (action.type === 'validate' || action.type === 'inspect') check(keys(action, 'type'), 'action');
    switch (profile) {
      case 'vex': return freeze(vex(initial, action));
      case 'evan': return freeze(evan(initial, action));
      case 'tenant': return freeze(tenant(initial, action));
      case 'perry': return freeze(perry(initial, action));
      default: throw new Invalid('profile', 'unsupported-overlay-profile');
    }
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const reason = error.message;
    return freeze({ ...result('authoring-error', [{ type: 'fixture.refused', reason, field: error.field }],
      { learnerFailure: false, recovery: 'correct-fixture', stateChanged: false }), reason });
  }
}
