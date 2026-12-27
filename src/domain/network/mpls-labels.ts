// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { buildNetworkFrame, inspectNetworkFrame } from './frame.ts';
import { buildIpv4Packet, decrementIpv4Ttl, readIpv4Packet, type Ipv4Packet } from './ipv4-header.ts';

// NW18 v1. A single top-first, uniform-TTL LSP with one service label.
// No live signaling, label allocation or general control-plane simulation.
export type LabelEntry = readonly [label: number, tc: number, bottom: 0 | 1, ttl: number];
type Stack = readonly LabelEntry[];
type Pair = readonly [transport: LabelEntry, service: LabelEntry];
const widths = [20, 3, 1, 8] as const;
const labelLimit = (1 << widths[0]) - 1;
const shimOctets = 4;
const nulls = { ipv4Explicit: 0, ipv6Explicit: 2, implicit: 3, implicitOnWire: false } as const;
const methods = ['LDP', 'RSVP-TE', 'SR-MPLS'] as const;
type Method = typeof methods[number];
export type LabelProfile = 'shim' | 'sid';
export type LabelAction =
  | { type: 'validate' }
  | { type: 'predict'; stack: Stack }
  | { type: 'predict'; bytesHex: string }
  | { type: 'identify'; ipv4Explicit: number; ipv6Explicit: number; implicit: number; implicitOnWire: boolean }
  | { type: 'predict'; methods: readonly Method[]; label: number | string };

type Fields = Record<string, unknown>;
export type LabelEvent = Readonly<Fields & { type: string }>;
export interface LabelResult {
  readonly outcome: 'observed' | 'accepted' | 'rejected' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly LabelEvent[];
  readonly residual: Readonly<Fields & {
    objectiveProof: null; saveChanged: false; retry: boolean;
    onWire?: Stack; payloadLookup?: false; outgoing?: number; ipv6Proof?: false;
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
function check(ok: unknown, field: string, reason = 'outside-label-profile'): asserts ok {
  if (!ok) throw new Invalid(field, reason);
}
function keys<K extends string>(value: unknown, ...names: K[]): value is Record<K, unknown> {
  return !!value && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Reflect.ownKeys(value).length === names.length && names.every(k => Object.hasOwn(value, k));
}
function list(value: unknown, min: number, max = min): value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype ||
    value.length < min || value.length > max || Reflect.ownKeys(value).length !== value.length + 1) return false;
  for (let i = 0; i < value.length; i++) if (!Object.hasOwn(value, i)) return false;
  return true;
}
function unsigned(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
}
function result(outcome: LabelResult['outcome'], events: LabelEvent[], state: Fields): LabelResult {
  return { outcome, events, residual: { ...state, objectiveProof: null, saveChanged: false, retry: outcome === 'rejected' } };
}
function validated() {
  return result('observed', [{ type: 'fixture.valid' }], { stateChanged: false });
}

export const expressEgress = '192.0.2.18';
export const expressDestination = '10.1.1.10';
export const expressLfib = freeze({
  W: [{ fec: expressEgress + '/32', operation: 'push', outLabel: 160, next: 'Pine' }],
  Pine: [{ inLabel: 160, operation: 'swap', outLabel: 240, next: 'Ridge' }],
  Ridge: [{ inLabel: 240, operation: 'pop', outLabel: null, next: 'E', advertised: nulls.implicit }],
  E: [
    { inLabel: 401, operation: 'pop', vrf: 'RED', next: 'E-red' },
    { inLabel: 402, operation: 'pop', vrf: 'BLUE', next: 'E-blue' },
  ],
} as const);
const links = {
  W: { src: '02:00:00:00:11:01', dst: '02:00:00:00:11:02' },
  Pine: { src: '02:00:00:00:12:01', dst: '02:00:00:00:12:02' },
  Ridge: { src: '02:00:00:00:13:01', dst: '02:00:00:00:13:02' },
} as const;
const hex = (bytes: Uint8Array) => Array.from(bytes, v => v.toString(16).padStart(2, '0')).join('');

function encode(stack: Stack) {
  const view = new DataView(new ArrayBuffer(stack.length * shimOctets));
  stack.forEach(([label, tc, bottom, ttl], i) => {
    view.setUint32(i * shimOctets, label << 12 | tc << 9 | bottom << 8 | ttl);
  });
  return new Uint8Array(view.buffer);
}

function decode(payload: Uint8Array, index: number): LabelEntry {
  const word = new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getUint32(index * shimOctets);
  return [word >>> 12, word >>> 9 & 7, (word & 256) ? 1 : 0, word & 255];
}

function validEntry(entry: unknown): entry is LabelEntry {
  return list(entry, 4) && unsigned(entry[0], labelLimit) && unsigned(entry[1], 7) &&
    unsigned(entry[2], 1) && unsigned(entry[3], 255);
}

function serviceRow(label: number) {
  const row = expressLfib.E.find(r => r.inLabel === label);
  check(row, 'stack.1.label', 'undefined-authored-transition');
  return row;
}

// RFC 3443 uniform propagation. Only the outer TTL advances in transit.
// PHP copies the result onto the exposed service entry, retaining its TC.
function popTransport(stack: Pair) {
  const [[transport, , , ttl], [service, tc, bottom]] = stack;
  const row = expressLfib.Ridge.find(r => r.inLabel === transport);
  check(row && row.advertised === nulls.implicit, 'stack.0.label', 'undefined-authored-transition');
  check(ttl > 1, 'stack.0.ttl', 'outside-forwarding-sample');
  return { row, stack: [[service, tc, bottom, ttl - 1]] as const };
}

/** Build and receive the untagged link image before the next label lookup. */
function send(at: keyof typeof links, stack: Stack, ip: Uint8Array) {
  const link = links[at];
  const payload = new Uint8Array(stack.length * shimOctets + ip.length);
  payload.set(encode(stack));
  payload.set(ip, stack.length * shimOctets);
  const frame = buildNetworkFrame({ ...link, protocol: 'mpls', payload });
  if (frame.outcome !== 'accepted') throw new Invalid(at, frame.reason);
  const received = inspectNetworkFrame(frame.bytes, { mac: link.dst });
  if (received.outcome !== 'accepted') throw new Invalid(at, received.reason);
  return { frame: hex(frame.bytes), payload: received.payload, ip: received.payload.subarray(stack.length * shimOctets) };
}

function sample() {
  const payload = new Uint8Array(10);
  const udp = new DataView(payload.buffer);
  udp.setUint16(0, 50000);
  udp.setUint16(2, 50001);
  udp.setUint16(4, payload.length);
  // IPv4 UDP checksum omitted. The two payload octets spell NQ.
  payload.set([0x4e, 0x51], 8);
  const packet = buildIpv4Packet({ source: '10.9.9.9', destination: expressDestination, identification: 18,
    flags: 2, ttl: 64, protocol: 17, payload });
  if (packet.outcome !== 'accepted') throw new Invalid('packet', packet.reason);
  return packet;
}

function summary({ header }: Ipv4Packet) {
  return { destination: header.destination, ipTtl: header.ttl, ipChecksum: header.checksum };
}

/** Trace one route already selected at W. E determines the VRF from the
 * actual label on the last link. Import policy and delivery checks belong
 * to the VPN caller. A partial trace cannot award proof. */
export function traceExpressLabels(serviceLabel: number) {
  try {
    check(expressLfib.E.some(r => r.inLabel === serviceLabel), 'serviceLabel', 'undefined-authored-transition');
    const push = expressLfib.W.find(r => r.fec === expressEgress + '/32');
    check(push, 'W', 'undefined-authored-transition');
    const ingress = decrementIpv4Ttl(sample().bytes);
    if (ingress.outcome !== 'accepted') throw new Invalid('packet', ingress.reason);
    const { ttl } = ingress.header;
    const stack: Pair = [[push.outLabel, 0, 0, ttl], [serviceLabel, 0, 1, ttl]];
    const west = send('W', stack, ingress.bytes);

    const [incoming, tc, bottom, topTtl] = decode(west.payload, 0);
    const swap = expressLfib[push.next].find(r => r.inLabel === incoming);
    check(swap, 'Pine', 'undefined-authored-transition');
    const swapped: Pair = [[swap.outLabel, tc, bottom, topTtl - 1], decode(west.payload, 1)];
    const pine = send(push.next, swapped, west.ip);

    const php = popTransport([decode(pine.payload, 0), decode(pine.payload, 1)]);
    const ridge = send(swap.next, php.stack, pine.ip);
    const [service, , last, serviceTtl] = decode(ridge.payload, 0);
    const pop = serviceRow(service);
    check(last && serviceTtl > 1, 'service');
    const inner = readIpv4Packet(ridge.ip);
    if (inner.outcome !== 'accepted') throw new Invalid('packet', inner.reason);
    const egress = buildIpv4Packet({ ...inner.header, payload: inner.payload, ttl: serviceTtl - 1 });
    if (egress.outcome !== 'accepted') throw new Invalid('packet', egress.reason);
    return freeze({
      outcome: 'observed', ingress: summary(ingress),
      events: [
        { type: 'labels.pushed', at: 'W', pushOrder: [serviceLabel, push.outLabel], stack, frame: west.frame },
        { type: 'label.swapped', at: push.next, inLabel: incoming, stack: swapped, ipLookup: false, frame: pine.frame },
        { type: 'transport.popped', at: swap.next, inLabel: php.row.inLabel, advertised: php.row.advertised,
          stack: php.stack, ipLookup: false, frame: ridge.frame },
        { type: 'service.popped', at: php.row.next, inLabel: service, vrf: pop.vrf, stack: [] },
      ],
      egress: { ...summary(egress), vrf: pop.vrf, port: pop.next },
    } as const);
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    return Object.freeze({ outcome: 'authoring-error', field: error.field, reason: error.message } as const);
  }
}

export function shimStart(serviceLabel: number = expressLfib.E[0].inLabel) {
  return { stack: [[expressLfib.Ridge[0].inLabel, 0, 0, 62], [serviceLabel, 0, 1, 63]] } as const;
}
export function nullLegendStart() {
  return { legend: [nulls.ipv4Explicit, nulls.ipv6Explicit, nulls.implicit] } as const;
}

function legend(initial: unknown[], action: LabelAction) {
  check(list(initial, 3) && nullLegendStart().legend.every((n, i) => initial[i] === n), 'legend');
  if (action.type === 'validate') return validated();
  check(action.type === 'identify' && keys(action, 'type', 'ipv4Explicit', 'ipv6Explicit', 'implicit', 'implicitOnWire') &&
    unsigned(action.ipv4Explicit, labelLimit) && unsigned(action.ipv6Explicit, labelLimit) &&
    unsigned(action.implicit, labelLimit) && typeof action.implicitOnWire === 'boolean', 'action');
  const correct = action.ipv4Explicit === nulls.ipv4Explicit && action.ipv6Explicit === nulls.ipv6Explicit &&
    action.implicit === nulls.implicit && action.implicitOnWire === nulls.implicitOnWire;
  return result(correct ? 'accepted' : 'rejected', [{ type: 'legend.shown', ...nulls }],
    { stateChanged: false, ipv6Proof: false });
}

function shim(initial: unknown, action: LabelAction) {
  if (keys(initial, 'legend') && Array.isArray(initial.legend)) return legend(initial.legend, action);
  check(keys(initial, 'stack') && list(initial.stack, 2), 'stack');
  const [outer, service] = initial.stack;
  check(validEntry(outer) && validEntry(service), 'stack');
  check(!outer[2], 'stack.0.s', 'premature-bottom');
  check(service[2], 'stack.1.s', 'missing-bottom');
  check(outer[0] !== nulls.implicit, 'stack.0.label', 'implicit-null-on-wire');
  check(service[0] !== nulls.implicit, 'stack.1.label', 'implicit-null-on-wire');
  check(service[3] > 0, 'stack.1.ttl');
  serviceRow(service[0]);
  const packet = encode([outer, service]);
  const stack: Pair = [decode(packet, 0), decode(packet, 1)];
  const { row, stack: onWire } = popTransport(stack);
  if (action.type === 'validate') return validated();

  // A proposed stack can be empty or contain label 3. Only the authored
  // input is forwarded, so those guesses remain retryable misses.
  const bytesHex = hex(encode(onWire));
  check(action.type === 'predict', 'action');
  let correct: boolean;
  if (keys(action, 'type', 'bytesHex')) {
    check(typeof action.bytesHex === 'string' && /^[0-9a-f]{8}$/i.test(action.bytesHex), 'bytesHex');
    correct = action.bytesHex.toLowerCase() === bytesHex;
  } else {
    check(keys(action, 'type', 'stack') && list(action.stack, 0, 2) && action.stack.every(validEntry), 'action.stack');
    correct = hex(encode(action.stack)) === bytesHex;
  }
  return result(correct ? 'accepted' : 'rejected', [
    { type: 'entry.decoded', stack, shimOctets, widths },
    { type: 'null.signaled', fromRouter: row.next, advertised: row.advertised },
    { type: 'transport.popped', at: 'Ridge', stack: onWire, bytesHex },
  ], { onWire, payloadLookup: false });
}

export const labelBlocks = freeze({ Pine: [18000, 25999], Ridge: [16000, 23999] } as const);
export function sidStart(index = 1) {
  return { index, nextHop: 'Ridge' } as const;
}

// Digits alone mean decimal. Keep 0x available to disambiguate a digit-only
// hexadecimal label, and read e.g. 3e81 as hex without exponent coercion.
function proposedLabel(value: number | string) {
  let label = value;
  if (typeof value === 'string') {
    if (/^[0-9]{1,7}$/.test(value)) label = Number(value);
    else {
      check(/^(?:0x)?[0-9a-f]{1,5}$/i.test(value), 'label');
      label = Number.parseInt(value, 16);
    }
  }
  check(unsigned(label, labelLimit), 'label');
  return label;
}

// RFC 8660 §2.4. The outgoing label is in the next hop's advertised block.
function sid(initial: unknown, action: LabelAction) {
  check(keys(initial, 'index', 'nextHop') && initial.nextHop === 'Ridge', 'nextHop');
  const { index, nextHop } = initial;
  const [base, last] = labelBlocks[nextHop];
  check(unsigned(index, last - base), 'index', 'unmappable-authored-index');
  if (action.type === 'validate') return validated();
  check(action.type === 'predict' && keys(action, 'type', 'methods', 'label') &&
    list(action.methods, 3) && action.methods.every(m => methods.includes(m)), 'methods');
  const label = base + index;
  const correct = proposedLabel(action.label) === label && methods.every((m, i) => action.methods[i] === m);
  return result(correct ? 'accepted' : 'rejected', [
    { type: 'ldp.mapped', purpose: 'label-to-FEC' },
    { type: 'rsvp.reserved', path: 'engineered' },
    { type: 'sid.mapped', node: nextHop, index, base, label },
  ], { outgoing: label });
}

/** Independent resets at virtual time zero. Neither station files O18. */
export function runLabelTrial(profile: LabelProfile, initial: unknown, action: LabelAction): LabelResult {
  try {
    check(action && typeof action === 'object' && Object.hasOwn(action, 'type'), 'action');
    if (action.type === 'validate') check(keys(action, 'type'), 'action');
    switch (profile) {
      case 'shim': return freeze(shim(initial, action));
      case 'sid': return freeze(sid(initial, action));
      default: throw new Invalid('profile', 'unsupported-label-profile');
    }
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const reason = error.message;
    return freeze({ ...result('authoring-error', [{ type: 'fixture.refused', reason, field: error.field }],
      { stateChanged: false, learnerFailure: false, recovery: 'correct-fixture' }), reason });
  }
}
