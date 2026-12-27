// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';
import { expressDestination, expressEgress, expressLfib, traceExpressLabels } from './mpls-labels.ts';
import { measureVxlan } from './mpls-overlays.ts';
import type { Village } from './policy-packet.ts';

// NW18 v1. Two advertisements from E for the overlapping W15 prefix.
// VPNv4 identity includes the RD. Neither the RD nor the service label
// participates in the RT intersection at W (RFC 4364 §§4.1–4.3.1).
const villages = ['RED', 'BLUE'] as const;
const prefix = '10.1.1.0/24';
export const expressVpnv4 = freeze({
  RED: { prefix, rd: '64496:1', rt: ['64496:101', '64496:111'], label: 401, port: 'E-red' },
  BLUE: { prefix, rd: '64496:2', rt: ['64496:102', '64496:112'], label: 402, port: 'E-blue' },
} as const);
export const expressEgressRoutes = freeze({
  RED: { [prefix]: 'E-red' }, BLUE: { [prefix]: 'E-blue' },
} as const);
const routes = Object.values(expressVpnv4);
const targets = routes.flatMap(row => row.rt);
const roles = ['RD', 'RT'] as const;
const switching = ['top-label', 'destination-IP'] as const;
const operations = ['push', 'swap', 'PHP', 'service-pop'] as const;
const exposed = ['service-only', 'transport-only', 'implicit-null'] as const;
const envelope = ['inner-frame', 'VXLAN', 'UDP', 'IPv4'] as const;
const headers = [...envelope, 'inner-IP', 'outer-Ethernet'] as const;

type Row = typeof routes[number];
type Observer = keyof typeof expressLfib;
type Fields = Record<string, unknown>;
export type ExpressImports = Readonly<Record<Village, readonly string[]>>;
export interface ExpressPrediction {
  uniqueBy: typeof roles[number];
  importBy: typeof roles[number];
  switchBy: typeof switching[number];
  steps: readonly (typeof operations[number])[];
  afterPhp: readonly (typeof exposed[number])[];
  wireOverhead: number;
  minimumIpMtu: number;
  ipEnvelope: readonly (typeof headers[number])[];
}
export type ExpressAction =
  | { type: 'validate' }
  | { type: 'inspect'; nodes: readonly Observer[] }
  | { type: 'run'; imports: ExpressImports; order: readonly Village[]; prediction: ExpressPrediction };

type Trace = Extract<ReturnType<typeof traceExpressLabels>, { outcome: 'observed' }>;
type Keys = Readonly<Record<Village, readonly string[]>>;
type Measurement = NonNullable<ReturnType<typeof measureVxlan>>;
export type ExpressEvent = Readonly<Fields & (
  | { type: 'fixture.valid' | 'express.proved' }
  | { type: 'fixture.refused'; field: string; reason: string }
  | { type: 'card.shown'; command: string; observer: Observer; vrf: 'provider'; family: 'MPLS';
      virtualTimeMs: 0; rows: typeof expressLfib[Observer] }
  | { type: 'vpn.distinguished'; vpnv4: readonly string[] }
  | ({ type: 'imports.preview' } & Keys)
  | ({ type: 'imports.installed'; by: 'RT' } & Keys)
  | { type: 'proposal.refused'; vrf: Village; reason: 'cross-import'; foreignKey: string }
  | { type: 'proposal.refused'; vrf: Village; reason: 'missing-import' }
  | ({ type: 'vpn.lookup'; at: 'W'; vrf: Village; prefix: string; via: string; serviceLabel: number } & Trace['ingress'])
  | Trace['events'][number]
  | ({ type: 'village.reached'; at: 'E' } & Trace['egress'])
  | Measurement
  | { type: 'prediction.missed'; reason: string }
)>;
type Delivered = {
  installed: ExpressImports; arrivals: readonly Village[]; sent: number; isolated: true; stacksEmpty: true;
};
type Outcome<T extends string, S> = {
  readonly outcome: T;
  readonly reason?: string;
  readonly events: readonly ExpressEvent[];
  readonly residual: Readonly<Fields & S & { saveChanged: false; retry: T extends 'rejected' ? true : false }>;
};
export type ExpressResult =
  | Outcome<'accepted', Delivered & { objectiveProof: 'spec007:O18' }>
  | Outcome<'rejected', (Delivered | { installed: readonly []; arrivals: readonly []; sent: 0 }) & { objectiveProof: null }>
  | Outcome<'observed', { stateChanged: false; objectiveProof: null }>
  | Outcome<'authoring-error', { learnerFailure: false; recovery: 'correct-fixture'; stateChanged: false; objectiveProof: null }>;

export function expressStart() {
  return { installed: [], observations: [], objectiveProof: null } as const;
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
function check(ok: unknown, field: string, reason = 'outside-express-profile'): asserts ok {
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
function same(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}
function checkImports(value: unknown): asserts value is ExpressImports {
  for (const name of villages) {
    check(value && typeof value === 'object' && Object.hasOwn(value, name),
      'imports.' + name, 'unspecified-import-policy');
  }
  check(keys(value, ...villages), 'imports');
  for (const name of villages) {
    const selected = value[name];
    check(list(selected, 0, targets.length) && selected.every(rt => targets.some(t => t === rt)) &&
      new Set(selected).size === selected.length, 'imports.' + name);
  }
}
function checkPrediction(p: ExpressPrediction) {
  check(keys(p, 'uniqueBy', 'importBy', 'switchBy', 'steps', 'afterPhp', 'wireOverhead', 'minimumIpMtu', 'ipEnvelope'),
    'prediction');
  check(roles.includes(p.uniqueBy) && roles.includes(p.importBy) && switching.includes(p.switchBy), 'prediction');
  check(list(p.steps, 0, operations.length) && p.steps.every(s => operations.includes(s)), 'steps');
  check(list(p.afterPhp, 0, 2) && p.afterPhp.every(s => exposed.includes(s)), 'afterPhp');
  check(list(p.ipEnvelope, 0, headers.length) && p.ipEnvelope.every(h => headers.includes(h)), 'ipEnvelope');
  for (const field of ['wireOverhead', 'minimumIpMtu'] as const) {
    check(Number.isInteger(p[field]) && p[field] >= 0 && p[field] <= 65535, field);
  }
}

function vpnKey(row: Row) {
  return row.rd + '|' + row.prefix;
}
function select(imports: readonly string[]) {
  return routes.filter(row => row.rt.some(rt => imports.includes(rt)));
}
// Check both tables before installing either one. Surface a foreign
// route first, even when the other village is missing its own route.
function refusal(rows: Keys): ExpressEvent | null {
  for (const vrf of villages) {
    const own = vpnKey(expressVpnv4[vrf]);
    const foreignKey = rows[vrf].find(key => key !== own);
    if (foreignKey) return { type: 'proposal.refused', reason: 'cross-import', vrf, foreignKey };
  }
  const vrf = villages.find(name => !rows[name].length);
  return vrf ? { type: 'proposal.refused', reason: 'missing-import', vrf } : null;
}
function covers(network: string, destination: string) {
  const block = parseIpv4Prefix(network, 'network', 'author');
  const ip = parseIpv4Address(destination, 'author');
  return block.outcome === 'accepted' && ip.outcome === 'accepted' && ipv4Contains(block, ip.value);
}

// A guess never determines the observed packet or the measured envelope.
function missed(p: ExpressPrediction, measurement: Measurement) {
  if (p.uniqueBy !== 'RD') return 'RD-distinguishes-overlap';
  if (p.importBy !== 'RT') return 'RD-does-not-authorize-import';
  if (p.switchBy !== 'top-label') return 'transit-uses-label';
  if (!same(p.steps, operations)) return 'label-operation-order';
  if (!same(p.afterPhp, ['service-only'])) return 'customer-label-still-present';
  if (!p.ipEnvelope.includes('inner-frame') || p.ipEnvelope.includes('outer-Ethernet')) return 'wrong-Ethernet-header';
  if (!same(p.ipEnvelope, envelope)) return 'wrong-IP-envelope';
  if (p.wireOverhead !== measurement.overhead) return 'wrong-wire-overhead';
  if (p.minimumIpMtu !== measurement.minimumIpMtu) return 'wrong-IP-MTU';
  return null;
}

function run({ imports, order, prediction }: Extract<ExpressAction, { type: 'run' }>): ExpressResult {
  checkImports(imports);
  check(list(order, 2) && villages.every(name => order.includes(name)), 'order');
  checkPrediction(prediction);

  const vpnv4 = routes.map(vpnKey);
  check(new Set(vpnv4).size === routes.length, 'vpnv4', 'duplicate-VPNv4-key');
  const events: ExpressEvent[] = [{ type: 'vpn.distinguished', vpnv4 }];
  const selected = { RED: select(imports.RED), BLUE: select(imports.BLUE) };
  const rows = { RED: selected.RED.map(vpnKey), BLUE: selected.BLUE.map(vpnKey) };

  const refused = refusal(rows);
  if (refused) {
    events.push({ type: 'imports.preview', ...rows }, refused);
    return { outcome: 'rejected', events, residual: { installed: [], arrivals: [], sent: 0,
      objectiveProof: null, saveChanged: false, retry: true } };
  }
  events.push({ type: 'imports.installed', ...rows, by: 'RT' });
  const installed = { RED: [...imports.RED], BLUE: [...imports.BLUE] };
  const arrivals: Village[] = [];
  for (const vrf of order) {
    // Single imported /24 at W. At E the received label selects the
    // village table for a second IPv4 lookup after the service pop.
    const route = selected[vrf].find(row => covers(row.prefix, expressDestination));
    check(route, 'vpn.lookup', 'missing-authored-route');
    const trace = traceExpressLabels(route.label);
    if (trace.outcome === 'authoring-error') throw new Invalid(trace.field, trace.reason);
    const { ingress, egress } = trace;
    const [, , transportPop, servicePop] = trace.events;
    check(transportPop.stack[0][0] === route.label && servicePop.stack.length === 0 && servicePop.vrf === vrf,
      'stack', 'undefined-authored-transition');
    const table = expressEgressRoutes[egress.vrf];
    check(egress.vrf === vrf && ingress.destination === expressDestination && egress.destination === ingress.destination &&
      table[route.prefix] === egress.port && route.port === egress.port && covers(route.prefix, egress.destination),
      'egressRoutes', 'unexpected-village');
    events.push({ type: 'vpn.lookup', at: 'W', vrf, ...ingress, prefix: route.prefix,
      via: expressEgress, serviceLabel: route.label }, ...trace.events, { type: 'village.reached', at: 'E', ...egress });
    arrivals.push(egress.vrf);
  }

  const measurement = measureVxlan();
  events.push(measurement);
  const reason = missed(prediction, measurement);
  const delivered = { installed, arrivals, sent: arrivals.length, isolated: true, stacksEmpty: true, saveChanged: false } as const;
  if (reason) {
    events.push({ type: 'prediction.missed', reason });
    return { outcome: 'rejected', events, residual: { ...delivered, objectiveProof: null, retry: true } };
  }
  events.push({ type: 'express.proved' });
  return { outcome: 'accepted', events, residual: { ...delivered, objectiveProof: 'spec007:O18', retry: false } };
}

/** Start fresh at virtual time zero. Only the full run can supply O18 evidence. */
export function runExpressTrial(initial: unknown, action: ExpressAction): ExpressResult {
  try {
    check(action && typeof action === 'object' && Object.hasOwn(action, 'type'), 'action');
    const state = ['installed', 'observations', 'objectiveProof'] as const;
    if (action.type === 'validate' && keys(initial, ...state, 'imports')) checkImports(initial.imports);
    else check(keys(initial, ...state), 'initial');
    check(list(initial.installed, 0) && list(initial.observations, 0) && initial.objectiveProof === null, 'initial');

    if (action.type === 'run') {
      check(keys(action, 'type', 'imports', 'order', 'prediction'), 'action');
      return freeze(run(action));
    }
    const events: ExpressEvent[] = [];
    if (action.type === 'validate') {
      check(keys(action, 'type'), 'action');
      events.push({ type: 'fixture.valid' });
    } else {
      check(action.type === 'inspect' && keys(action, 'type', 'nodes'), 'action');
      const { nodes } = action;
      check(list(nodes, 1, Object.keys(expressLfib).length) && new Set(nodes).size === nodes.length, 'nodes');
      for (const observer of nodes) {
        check(typeof observer === 'string' && Object.hasOwn(expressLfib, observer), 'nodes');
        events.push({ type: 'card.shown', command: 'show mpls forwarding-table', observer, vrf: 'provider',
          family: 'MPLS', virtualTimeMs: 0, rows: expressLfib[observer] });
      }
    }
    return freeze({ outcome: 'observed', events,
      residual: { stateChanged: false, objectiveProof: null, saveChanged: false, retry: false } } as const);
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const reason = error.message;
    return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'fixture.refused', field: error.field, reason }],
      residual: { learnerFailure: false, recovery: 'correct-fixture', stateChanged: false,
        objectiveProof: null, saveChanged: false, retry: false } } as const);
  }
}
