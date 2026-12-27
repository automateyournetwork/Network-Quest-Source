// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';

// NW09 v1. Single-area, symmetric links. Seconds are authored checkpoints.
// The broadcast station starts with existing roles on a separate network.
const wire = { version: 1, family: 'ipv4', vrf: 'default', protocol: 'OSPFv2', ipProtocol: 89 } as const;
const neighborClock = { helloS: [1, 11], ddS: 12, exchangeDoneS: 13, requestsSatisfiedS: 14, endS: 14 } as const;
const common = { helloS: 10, deadS: 40, authProfile: 'off', externalCapability: true, mtuB: 1500 } as const;
const routers = ['A', 'B', 'C', 'D', 'E'] as const;
const versions = (revision: number) => Object.fromEntries(routers.map(r => [r, revision]));

export const ospfProfiles = freeze({
  web: {
    ...wire, observer: 'A',
    topology: {
      area: 0, root: 'A', routers, links: { AB: 10, AC: 5, CB: 3, BD: 1, CD: 9, DE: 4, CE: 2 },
      kind: 'point-to-point', symmetric: true, cost: 'configured', target: 'AC',
      endpoints: {
        A: { ...common, rid: '10.9.0.1', ip: '10.9.10.1/30', area: 0, interface: 'ac' },
        C: { ...common, rid: '10.9.0.3', ip: '10.9.10.2/30', area: 1, interface: 'ca' },
      },
      otherPairs: 'Full', mtuOverride: false, requestsAtExchangeDone: 1,
    },
    tables: { lsdbByRouter: [versions(1), versions(2)], ecmpLimit: 2, failure: 'CB' },
    clock: { neighborAfterEdit: neighborClock, syncS: [15, 22], removeS: 20, endS: 22 },
  },
  pair: {
    ...wire, observer: 'M',
    topology: {
      kind: 'broadcast', target: ['M', 'N'], editable: 'N',
      M: { ...common, rid: '10.9.0.9', ip: '10.9.1.9/24', area: 1, interface: 'lan', priority: 1 },
      N: { ...common, rid: '10.9.0.2', ip: '10.9.1.2/24', area: 1, interface: 'lan', priority: 1 },
      dr: 'M', bdr: 'Y', otherMembers: { X: '10.9.1.7/24', Y: '10.9.1.8/24' },
      mtuOverride: false, requestsAtExchangeDone: 1,
    },
    tables: { helloListsObserver: true, ddLeader: 'M', authProfileValues: ['off', 'enabled'], vendorDefaults: 'xe' },
    clock: neighborClock,
  },
  'router-id': { ...wire, observer: 'M', topology: { device: 'M', when: 'process initialization', addressFamily: 'ipv4' } },
  cost: {
    ...wire, observer: 'M',
    topology: { kind: 'point-to-point', symmetric: true, mbps: { Gi1: 1000, Te1: 10000 }, manualCost: null },
    tables: { vendorProfile: 'xe', referenceMbpsDefault: 100, referenceMbpsConfigured: 100000, minimum: 1, unit: 'decimal Mb/s' },
  },
} as const);

const { web, pair, cost } = ospfProfiles;
type Fields = Record<string, unknown>;
type Costs = Readonly<Record<string, number>>;
type AreaEdit = { 'C.area': number };
export type OspfState = 'Down' | 'Init' | '2-Way' | 'ExStart' | 'Exchange' | 'Loading' | 'Full';
export type OspfProfile = keyof typeof ospfProfiles;
export type OspfPrediction = { costs: Costs; pathsToD: readonly string[] };
export type OspfAction =
  | { type: 'validate' }
  | { type: 'inspect'; command: 'show ip ospf interface' }
  | { type: 'step'; edit: AreaEdit; count: number }
  | { type: 'repair-and-predict'; edit: AreaEdit; before: OspfPrediction; after: OspfPrediction }
  | { type: 'test-pair'; predictLocal: OspfState; reason: string | null }
  | { type: 'repair-pair'; edit: { 'N.mtuB': number }; restartPair: true }
  | { type: 'select-id'; rid: string }
  | { type: 'compare-costs'; keys: 'interface' | 'Mbps'; before: Costs; after: Costs };
type PathSets = Readonly<Record<string, readonly string[]>>;
export type OspfEvent = Readonly<{ atS: number } & (
  | { type: 'hello.rejected'; receiver: string; reason: string; local: number; received: number }
  | { type: 'packet.rejected'; receiver: string; packet: 'Hello'; gate: string; reason: string }
  | { type: 'packet.rejected'; receiver: string; packet: 'DD'; gate: 'dd'; reason: string; advertisedB: number; acceptedB: number }
  | { type: 'setting.changed'; field: 'C.area' | 'N.mtuB'; value: number }
  | { type: 'neighbor.checkpoint'; state: OspfState }
  | { type: 'peer.checkpoint'; peer: string; state: OspfState }
  | { type: 'hello.one-way'; missing: string }
  | { type: 'lsdb.synchronized'; revision: number; routers: readonly string[] }
  | { type: 'spf.settle' } & OspfSettlement
  | { type: 'spf.installed'; revision: number; costs: Costs; paths: PathSets; firstHops: PathSets; predecessors: PathSets }
  | { type: 'link.down'; link: string; directions: readonly string[] }
  | { type: 'observation.stale'; revision: number }
  | { type: 'prediction.checked'; match: boolean; actual?: string; reason?: string | null }
  | { type: 'router-id.selected'; rid: string; source: 'manual' | 'loopback' | 'interface' }
  | { type: 'automatic.costs'; referenceMbps: number; costs: Costs }
  | { type: 'card.read'; command: string; observer: string; family: 'ipv4'; vrf: 'default'; rows: readonly Fields[] }
  | { type: 'adjacency.skipped' | 'spf.blocked' | 'fixture.refused'; reason: string }
)>;
export interface OspfResult {
  readonly outcome: 'accepted' | 'rejected' | 'observed' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly OspfEvent[];
  readonly residual: Readonly<Fields & { freshO09?: boolean; offerEW_B1?: boolean; saveChanged: false;
    ac?: OspfState; cArea?: number; activeLinks?: readonly string[]; lsdbRevision?: number | null; finished?: boolean }>;
}

class Unsupported extends Error {}
function requireModel(ok: unknown, reason = 'outside-ospf-profile'): asserts ok {
  if (!ok) throw new Unsupported(reason);
}
function record(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function keys(value: unknown, ...names: string[]): value is Fields {
  return record(value) && Object.keys(value).length === names.length && names.every(k => Object.hasOwn(value, k));
}
function list(value: unknown, limit: number): value is unknown[] {
  return Array.isArray(value) && value.length <= limit && Object.keys(value).length === value.length &&
    Array.from(value.keys()).every(index => Object.hasOwn(value, index));
}
function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && min <= value && value <= max;
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
function grade(events: OspfEvent[], fields: Fields, reason: string | null): OspfResult {
  return { events, ...reason ? { outcome: 'rejected', reason } : { outcome: 'accepted' },
    residual: { freshO09: false, retry: !!reason, ...fields, saveChanged: false } };
}

export interface OspfGraph {
  readonly routers: readonly string[];
  readonly links: Costs;
  readonly root: string;
}
export interface OspfSettlement {
  readonly router: string;
  readonly cost: number;
  readonly changed: Readonly<Record<string, readonly [number, ...string[]]>>;
}

// A link key is two distinct, single-letter router labels. Each undirected
// edge is authored once. Bound the graph because we display every equal path.
function adjacency({ routers, root, links }: OspfGraph) {
  requireModel(list(routers, 12) && routers.every(r => typeof r === 'string' && /^[A-Z]$/.test(r)) &&
    new Set(routers).size === routers.length && routers.includes(root), 'invalid-routers');
  requireModel(record(links), 'invalid-links');
  const weights = new Map<string, number>();
  for (const [edge, cost] of Object.entries(links)) {
    const a = edge[0]!, b = edge[1]!;
    requireModel(edge.length === 2 && routers.includes(a) && routers.includes(b), 'unknown-endpoint');
    requireModel(a !== b && !weights.has(edge), 'ambiguous-link');
    requireModel(integer(cost, 1, 65535), typeof cost === 'number' && cost <= 0 ? 'nonpositive-cost' : 'invalid-cost');
    weights.set(edge, cost);
    weights.set(b + a, cost);
  }
  return weights;
}

function dijkstra(graph: OspfGraph) {
  const weights = adjacency(graph);
  const pending = new Set([...graph.routers].sort());
  const labels = new Map<string, [number, ...string[]]>([[graph.root, [0]]]);
  const costs: Record<string, number> = {};
  const predecessors: Record<string, string[]> = {}, paths: Record<string, string[]> = {}, firstHops: Record<string, string[]> = {};
  const steps: OspfSettlement[] = [];
  while (pending.size) {
    // Strictly cheaper keeps the first alphabetical candidate on a tie.
    let router: string | undefined, cost = Infinity;
    for (const candidate of pending) {
      const label = labels.get(candidate);
      if (label && label[0] < cost) {
        router = candidate;
        cost = label[0];
      }
    }
    if (!router) break;
    pending.delete(router);
    const [, ...parents] = labels.get(router)!;
    costs[router] = cost;
    predecessors[router] = parents;
    // All edges cost at least one, so every parent already has all its paths.
    const routes = parents.length ? parents.flatMap(p => paths[p]!.map(path => path + router)) : [router];
    paths[router] = routes;
    firstHops[router] = [...new Set(routes.flatMap(path => path[1] ?? []))];
    const changed: Record<string, [number, ...string[]]> = {};
    for (const next of pending) {
      const edge = weights.get(router + next);
      if (edge === undefined) continue;
      const trial = cost + edge, prior = labels.get(next);
      if (prior && trial > prior[0]) continue;
      // Replace the tuple on equality to keep earlier steps intact.
      const label: [number, ...string[]] = prior && prior[0] === trial ? [...prior, router] : [trial, router];
      labels.set(next, label);
      changed[next] = label;
    }
    steps.push({ router, cost, changed });
  }
  return { costs, predecessors, paths, firstHops, steps, unreachable: [...pending] };
}

/** An already synchronized graph. This calculation alone cannot grant O09. */
export function runOspfSpf(graph: OspfGraph) {
  try {
    requireModel(keys(graph, 'routers', 'root', 'links'));
    return freeze({ outcome: 'observed' as const, ...dijkstra(graph) });
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    return freeze({ outcome: 'authoring-error' as const, reason: error.message });
  }
}

interface Endpoint {
  area: number; ip: string; helloS: number; deadS: number; authProfile: string;
  externalCapability: boolean; mtuB: number;
}

function helloFault(local: Endpoint, peer: Endpoint, broadcast: boolean) {
  const a = parseIpv4Prefix(local.ip, 'interface', 'author');
  const b = parseIpv4Prefix(peer.ip, 'interface', 'author');
  requireModel(a.outcome === 'accepted' && b.outcome === 'accepted' && a.value !== b.value, 'invalid-interface');
  if (broadcast) {
    const occupied = Object.values(pair.topology.otherMembers).some(ip => ip.split('/')[0] === b.address);
    requireModel(!occupied && b.value > b.first && b.value < b.last && b.value !== a.first && b.value !== a.last,
      'invalid-interface');
  }
  if (local.area !== peer.area) return { gate: 'receive', reason: 'area-mismatch' };
  if (broadcast && !ipv4Contains(a, b.value)) return { gate: 'receive', reason: 'source-off-subnet' };
  if (local.authProfile !== peer.authProfile) return { gate: 'receive', reason: 'authentication-mismatch' };
  if (broadcast && a.length !== b.length) return { gate: 'hello', reason: 'mask-mismatch' };
  if (local.helloS !== peer.helloS) return { gate: 'hello', reason: 'hello-interval-mismatch' };
  if (local.deadS !== peer.deadS) return { gate: 'hello', reason: 'dead-interval-mismatch' };
  if (local.externalCapability !== peer.externalCapability) return { gate: 'hello', reason: 'external-capability-mismatch' };
  return null;
}

// This broadcast pair has M as DD leader. On the web the two MTUs
// already agree. A pending request at ExchangeDone makes Loading visible.
function neighbors(events: OspfEvent[], local: Endpoint, peer: Endpoint, lan?: { listsObserver: boolean; eligible: boolean }) {
  const { helloS: [first, second], ddS, exchangeDoneS, requestsSatisfiedS } = neighborClock;
  const checkpoint = (atS: number, state: OspfState) => events.push({ atS, type: 'neighbor.checkpoint', state });
  const fault = helloFault(local, peer, !!lan);
  if (fault && !lan) {
    events.push({ atS: first, type: 'hello.rejected', receiver: web.observer, reason: fault.reason,
      local: local.area, received: peer.area });
    return { localView: 'Down', peerView: 'Down', reason: fault.reason };
  }
  checkpoint(0, 'Down');
  if (fault) {
    events.push({ atS: first, type: 'packet.rejected', receiver: pair.observer, packet: 'Hello', ...fault });
    return { localView: 'Down', peerView: 'Down', reason: fault.reason };
  }
  checkpoint(first, 'Init');
  if (lan && !lan.listsObserver) {
    events.push({ atS: second, type: 'hello.one-way', missing: pair.observer });
    return { localView: 'Init', peerView: 'unobserved', reason: 'observer-missing' };
  }
  checkpoint(second, '2-Way');
  if (lan && !lan.eligible) {
    const reason = 'neither-dr-nor-bdr';
    events.push({ atS: second, type: 'adjacency.skipped', reason });
    return { localView: '2-Way', peerView: '2-Way', reason };
  }
  checkpoint(second, 'ExStart');
  if (local.mtuB !== peer.mtuB) {
    const reply = peer.mtuB > local.mtuB, reason = 'dd-mtu-too-large';
    if (reply) events.push({ atS: ddS, type: 'peer.checkpoint', peer: 'N', state: 'Exchange' });
    events.push({ atS: ddS, type: 'packet.rejected', receiver: reply ? 'M' : 'N', packet: 'DD', gate: 'dd', reason,
      advertisedB: Math.max(local.mtuB, peer.mtuB), acceptedB: Math.min(local.mtuB, peer.mtuB) });
    return { localView: 'ExStart', peerView: reply ? 'Exchange' : 'ExStart', reason };
  }
  checkpoint(ddS, 'Exchange');
  checkpoint(exchangeDoneS, 'Loading');
  checkpoint(requestsSatisfiedS, 'Full');
  return { localView: 'Full', peerView: 'Full', reason: null };
}

export function pairStart() {
  return { replace: {}, dr: pair.topology.dr, helloListsObserver: pair.tables.helloListsObserver, start: 'Down' };
}

function pairTrial(initial: Fields, action: OspfAction) {
  const { replace, dr, helloListsObserver } = initial;
  const repair = action.type === 'repair-pair';
  requireModel(keys(initial, 'replace', 'dr', 'helloListsObserver', 'start', ...repair ? ['peer', 'lastDrop'] : []) &&
    record(replace) && typeof helloListsObserver === 'boolean' && (dr === 'M' || dr === 'N' || dr === 'X'));
  const local: Endpoint = { ...pair.topology.M }, peer: Endpoint = { ...pair.topology.N };
  for (const [field, value] of Object.entries(replace)) {
    switch (field) {
      case 'N.area': requireModel(integer(value, 0, 0xffffffff)); peer.area = value; break;
      case 'N.ip': requireModel(typeof value === 'string'); peer.ip = value; break;
      case 'N.authProfile': requireModel(value === 'off' || value === 'enabled'); peer.authProfile = value; break;
      case 'N.helloS': requireModel(integer(value, 1, 65535)); peer.helloS = value; break;
      case 'N.deadS': requireModel(integer(value, 1, 0xffffffff)); peer.deadS = value; break;
      case 'N.externalCapability': requireModel(typeof value === 'boolean'); peer.externalCapability = value; break;
      case 'M.mtuB': requireModel(integer(value, 1, 65535)); local.mtuB = value; break;
      case 'N.mtuB': requireModel(integer(value, 1, 65535)); peer.mtuB = value; break;
      default: throw new Unsupported('unknown-pair-setting');
    }
  }
  const events: OspfEvent[] = [];
  const lan = { listsObserver: helloListsObserver, eligible: pair.topology.target.some(r => [dr, pair.topology.bdr].includes(r)) };
  if (repair) {
    const prior = neighbors([], local, peer, lan);
    requireModel(initial['start'] === 'ExStart' && initial['peer'] === 'Exchange' && prior.peerView === 'Exchange' &&
      prior.localView === initial['start'] && prior.reason === initial['lastDrop']);
    requireModel(keys(action, 'type', 'edit', 'restartPair') && action.restartPair === true &&
      keys(action.edit, 'N.mtuB') && integer(action.edit['N.mtuB'], 1, 65535));
    peer.mtuB = action.edit['N.mtuB'];
    events.push({ type: 'setting.changed', atS: 0, field: 'N.mtuB', value: peer.mtuB });
  } else {
    requireModel(initial['start'] === 'Down' && action.type === 'test-pair' && keys(action, 'type', 'predictLocal', 'reason') &&
      ['Down', 'Init', '2-Way', 'ExStart', 'Exchange', 'Loading', 'Full'].includes(action.predictLocal) &&
      (action.reason === null || typeof action.reason === 'string'));
  }
  const { localView, peerView, reason } = neighbors(events, local, peer, lan);
  const state = { localView, peerView, pairSynchronized: localView === 'Full' };
  const atS = pair.clock.endS;
  if (state.pairSynchronized) events.push({ type: 'lsdb.synchronized', atS, revision: 1, routers: pair.topology.target });
  if (repair) return grade(events, { ...state, peerMtuB: peer.mtuB }, reason);
  const match = action.predictLocal === localView && action.reason === reason;
  events.push({ type: 'prediction.checked', atS, match, actual: localView, reason });
  return grade(events, state, match ? null : 'incorrect-adjacency-prediction');
}

export function routerIdStart() {
  return { manual: null, activeLoopbacks: ['10.9.0.3', '10.9.0.15'], activeInterfaces: ['198.51.100.9', '198.51.100.11'],
    inactiveInterfaces: ['203.0.113.254'] };
}

function routerId(value: unknown) {
  const id = parseIpv4Address(value, 'author');
  requireModel(id.outcome === 'accepted' && id.address === value && id.value > 0, 'invalid-router-id');
  return id;
}

function idTrial(initial: Fields, action: OspfAction) {
  requireModel(keys(initial, 'manual', 'activeLoopbacks', 'activeInterfaces', 'inactiveInterfaces') &&
    action.type === 'select-id' && keys(action, 'type', 'rid') && typeof action.rid === 'string');
  const { manual, activeLoopbacks, activeInterfaces, inactiveInterfaces } = initial;
  requireModel(list(activeLoopbacks, 64) && list(activeInterfaces, 64) && list(inactiveInterfaces, 64));
  const loopbacks = activeLoopbacks.map(routerId), numbered = activeInterfaces.map(routerId);
  inactiveInterfaces.forEach(routerId);
  const pool = loopbacks.length ? loopbacks : numbered;
  requireModel(manual !== null || pool.length, 'no-eligible-router-id');
  const source = manual !== null ? 'manual' : loopbacks.length ? 'loopback' : 'interface';
  const selected = manual !== null ? routerId(manual) : pool.reduce((a, b) => a.value > b.value ? a : b);
  const rid = selected.address, match = action.rid === rid;
  return grade([{ type: 'router-id.selected', atS: 0, source, rid }, { type: 'prediction.checked', atS: 0, match }],
    { rid }, match ? null : 'wrong-router-id');
}

export function costStart() {
  return { start: 'vendor-default', setReferenceMbps: cost.tables.referenceMbpsConfigured };
}

function costTrial(initial: Fields, action: OspfAction) {
  const { referenceMbpsDefault, referenceMbpsConfigured, minimum } = cost.tables;
  requireModel(keys(initial, 'start', 'setReferenceMbps') && initial['start'] === 'vendor-default' &&
    initial['setReferenceMbps'] === referenceMbpsConfigured && action.type === 'compare-costs' &&
    keys(action, 'type', 'keys', 'before', 'after') && (action.keys === 'interface' || action.keys === 'Mbps'));
  const speeds = Object.entries(cost.topology.mbps);
  const key = (name: string, mbps: number) => action.keys === 'interface' ? name : String(mbps);
  const events: OspfEvent[] = [];
  function measure(referenceMbps: number, atS: number, prediction: Costs) {
    requireModel(keys(prediction, ...speeds.map(([name, mbps]) => key(name, mbps))) &&
      Object.values(prediction).every(value => integer(value)));
    const costs = Object.fromEntries(speeds.map(([name, mbps]) => [name, Math.max(minimum, referenceMbps / mbps)]));
    events.push({ type: 'automatic.costs', atS, referenceMbps, costs });
    return { costs, match: speeds.every(([name, mbps]) => costs[name] === prediction[key(name, mbps)]) };
  }
  const before = measure(referenceMbpsDefault, 0, action.before);
  const after = measure(referenceMbpsConfigured, 1, action.after);
  const match = before.match && after.match;
  events.push({ type: 'prediction.checked', atS: 1, match });
  const zero = [...Object.values(action.before), ...Object.values(action.after)].includes(0);
  return grade(events, { referenceMbps: referenceMbpsConfigured, costs: after.costs },
    match ? null : zero ? 'cost-must-be-positive' : !before.match ? 'incorrect-automatic-cost' : 'reference-changed');
}

const { root, links, target, endpoints } = web.topology;
const { failure } = web.tables;
const reverse = (edge: string) => edge[1]! + edge[0]!;
const otherLinks = Object.keys(links).filter(link => link !== target);
export function webStart(segment = 1) {
  return { segment, freshO09: false, accord: null, ac: 'Down', lastHello: 'area-mismatch',
    editable: 'C.area', activeLinks: [...otherLinks] };
}

function checkRevision(revision: number, database: unknown) {
  requireModel(keys(database, ...routers) && routers.every(r => database[r] === revision), 'inconsistent-lsdb');
}

function validateReplacement(initial: Fields) {
  requireModel(initial['scenario'] === 'replace-input');
  if (Object.hasOwn(initial, 'target')) {
    requireModel(keys(initial, 'scenario', 'target'));
    requireModel(initial['target'] === target, 'undefined-adjacency-target');
  } else if (Object.hasOwn(initial, 'phase')) {
    requireModel(keys(initial, 'scenario', 'phase', 'lsdbVersions'));
    requireModel(initial['phase'] === 1 || initial['phase'] === 2);
    checkRevision(initial['phase'], initial['lsdbVersions']);
  } else {
    const field = Object.hasOwn(initial, 'extraLink') ? 'extraLink' : 'linkCosts';
    const replacement = initial[field];
    requireModel(keys(initial, 'scenario', field) && record(replacement));
    const changed: Record<string, number> = field === 'extraLink' ? { ...links } : {};
    for (const [name, value] of Object.entries(replacement)) {
      requireModel(/^[A-Z]{2}$/.test(name) && typeof value === 'number' && !Object.hasOwn(changed, name));
      changed[name] = value;
    }
    adjacency({ routers, root, links: changed });
    requireModel(Object.hasOwn(changed, target), 'undefined-adjacency-target');
    requireModel(keys(changed, ...Object.keys(links)) && Object.entries(links).every(([key, value]) => changed[key] === value));
  }
}

function install(events: OspfEvent[], revision: 1 | 2, active: Costs) {
  checkRevision(revision, web.tables.lsdbByRouter[revision - 1]);
  const atS = web.clock.syncS[revision - 1]!;
  events.push({ atS, type: 'lsdb.synchronized', revision, routers });
  const { steps, unreachable, ...installed } = dijkstra({ routers, root, links: active });
  requireModel(!unreachable.length && Object.values(installed.firstHops).every(hops => hops.length <= web.tables.ecmpLimit));
  for (const step of steps) events.push({ atS, type: 'spf.settle', ...step });
  events.push({ atS, type: 'spf.installed', revision, ...installed });
  return installed;
}

function recompute(events: OspfEvent[], cArea: number) {
  const { A, C } = endpoints;
  const rejected = helloFault(A, C, false);
  requireModel(rejected?.reason === 'area-mismatch');
  events.push({ type: 'hello.rejected', atS: 0, receiver: root, reason: rejected.reason, local: A.area, received: C.area },
    { type: 'setting.changed', atS: 0, field: 'C.area', value: cArea });
  const pair = neighbors(events, A, { ...C, area: cArea });
  if (pair.localView !== 'Full') {
    events.push({ type: 'spf.blocked', atS: neighborClock.helloS[0], reason: 'required-pair-down' });
    return null;
  }
  const before = install(events, 1, links);
  const atS = web.clock.removeS;
  events.push({ type: 'link.down', atS, link: failure, directions: [failure, reverse(failure)] },
    { type: 'observation.stale', atS, revision: 1 });
  const remaining = Object.fromEntries(Object.entries(links).filter(([key]) => key !== failure));
  const after = install(events, 2, remaining);
  return { before, after };
}

// Derive only the state already visible in the ordered prefix. A single
// virtual second can contain several settlements and an installation.
function webView(events: OspfEvent[]) {
  let cArea: number = endpoints.C.area, ac: OspfState = 'Down', lsdbRevision: number | null = null;
  let activeLinks = [...otherLinks];
  for (const event of events) {
    switch (event.type) {
      case 'setting.changed': cArea = event.value; break;
      case 'neighbor.checkpoint':
        ac = event.state;
        if (ac === 'Full') activeLinks = Object.keys(links);
        break;
      case 'lsdb.synchronized': lsdbRevision = event.revision; break;
      case 'link.down': activeLinks = activeLinks.filter(link => link !== event.link); break;
    }
  }
  return { cArea, ac, activeLinks, lsdbRevision,
    freshO09: false, offerEW_B1: false, accord: null, saveChanged: false as const };
}

function inspectWeb(): OspfResult {
  const { ip, area, helloS, deadS, interface: name } = endpoints.A;
  const rows = [{ interface: name, kind: web.topology.kind, ip, area, neighborCount: 0, cost: links[target], helloS, deadS }];
  const events: OspfEvent[] = [{ atS: 0, type: 'card.read', command: 'show ip ospf interface', observer: root,
    family: web.family, vrf: web.vrf, rows }];
  return { outcome: 'observed', events, residual: webView(events) };
}

function checkPrediction(input: OspfPrediction) {
  requireModel(keys(input, 'costs', 'pathsToD') && keys(input.costs, ...routers.filter(r => r !== root)) &&
    Object.values(input.costs).every(value => integer(value)) && list(input.pathsToD, 32) &&
    input.pathsToD.every(path => typeof path === 'string' && /^[A-E]{1,5}$/.test(path)));
}

function compare(prediction: OspfPrediction, actual: ReturnType<typeof install>, phase: 'before' | 'after') {
  const { pathsToD, costs } = prediction;
  const expected = actual.paths['D']!;
  if (phase === 'after' && pathsToD.some(path => path.includes(failure) || path.includes(reverse(failure)))) {
    return 'path-uses-failed-' + failure;
  }
  if (new Set(pathsToD).size !== pathsToD.length) return 'duplicate-path';
  if (pathsToD.some(path => !expected.includes(path)) || Object.entries(costs).some(([r, n]) => actual.costs[r] !== n)) {
    return 'nonminimum-' + phase;
  }
  if (pathsToD.length !== expected.length) return expected.length > 1 ? 'incomplete-equal-paths' : 'missing-path';
  return null;
}

function checkStart(initial: Fields) {
  requireModel(keys(initial, ...Object.keys(webStart())) && integer(initial['segment'], 1) &&
    initial['freshO09'] === false && initial['accord'] === null && initial['ac'] === 'Down' &&
    initial['lastHello'] === 'area-mismatch' && initial['editable'] === 'C.area');
  const active = initial['activeLinks'];
  requireModel(list(active, otherLinks.length) && otherLinks.every((link, index) => active[index] === link));
}

function webTrial(initial: Fields, action: OspfAction): OspfResult {
  if (action.type === 'validate') {
    requireModel(keys(action, 'type'));
    if (Object.hasOwn(initial, 'scenario')) validateReplacement(initial);
    else checkStart(initial);
    return { outcome: 'observed', events: [], residual: webView([]) };
  }
  checkStart(initial);
  if (action.type === 'inspect') {
    requireModel(keys(action, 'type', 'command') && action.command === 'show ip ospf interface');
    return inspectWeb();
  }
  requireModel((action.type === 'repair-and-predict' || action.type === 'step') &&
    keys(action.edit, 'C.area') && integer(action.edit['C.area'], 0, 0xffffffff));
  if (action.type === 'repair-and-predict') {
    requireModel(keys(action, 'type', 'edit', 'before', 'after'));
    checkPrediction(action.before);
    checkPrediction(action.after);
  }
  const events: OspfEvent[] = [];
  const maps = recompute(events, action.edit['C.area']);
  if (action.type === 'step') {
    requireModel(keys(action, 'type', 'edit', 'count') && integer(action.count, 0, events.length));
    const prefix = events.slice(0, action.count);
    return { outcome: 'observed', events: prefix, residual: { ...webView(prefix), finished: prefix.length === events.length } };
  }
  const view = webView(events);
  if (!maps) return grade(events, { ...view, retry: 'repair-C.area' }, 'area-mismatch');
  const reason = compare(action.before, maps.before, 'before') ?? compare(action.after, maps.after, 'after');
  const match = reason === null;
  events.push({ type: 'prediction.checked', atS: web.clock.endS, match, reason });
  return grade(events, { ...view, staleRevisions: [1], costs: maps.after.costs, firstHops: maps.after.firstHops,
    freshO09: match, offerEW_B1: match, retry: match ? null : 'restore-lab' }, reason);
}

/** Replay an isolated trial. A web step exposes exactly count events, in
 * array order even within a second. Only repair-and-predict can earn O09. */
export function runOspfTrial(profile: OspfProfile, initial: unknown, action: OspfAction): OspfResult {
  try {
    requireModel(record(initial) && record(action) && Object.hasOwn(action, 'type'));
    switch (profile) {
      case 'web': return freeze(webTrial(initial, action));
      case 'pair': return freeze(pairTrial(initial, action));
      case 'router-id': return freeze(idTrial(initial, action));
      case 'cost': return freeze(costTrial(initial, action));
      default: throw new Unsupported('unsupported-profile');
    }
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    const reason = error.message;
    return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'fixture.refused', atS: 0, reason }],
      residual: { recoverable: true, exerciseStarted: false, completionChanged: false, learnerFailure: false, saveChanged: false } });
  }
}
