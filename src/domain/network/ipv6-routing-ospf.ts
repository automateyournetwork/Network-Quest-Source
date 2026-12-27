// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv4Address } from './ipv4.ts';
import { ipv6Contains, parseIpv6Address, parseIpv6Prefix } from './ipv6.ts';
import { ospfProfiles, runOspfSpf, type OspfState } from './ospf.ts';

// NW22 v1. These are independent snapshots at A. Gi0/1 in the static
// exercise and Gi0/1 in the synchronized backbone have different peers.
type Accord = 'Link-State' | 'DUAL';
type Exit = 'Gi0/1' | 'Gi0/2';
type Peer = 'Spire' | 'Ferry';
type Hop = Readonly<{ interface: Exit; via: string }>;
type Installed = Hop & { readonly prefix: string };
type Neighbor = Readonly<{ interface: 'Gi0/3'; id: string; source: string; state: 'Full' }>;
type SpfRows = Readonly<Record<string, Readonly<{
  prefix: string; cost: number; paths: readonly string[]; hops: readonly Hop[];
}>>>;
export type Static6Route = Readonly<{ prefix: string; via: string; interface: string | null }>;
export type Ospf6Profile = 'static' | 'adj' | 'spf';
export type Ospf6Action =
  | { type: 'validate' }
  | { type: 'inspect'; command: 'show ipv6 route' | 'show ospfv3 neighbor' }
  | { type: 'configure-static'; routes: readonly Static6Route[] }
  | { type: 'form'; routerID: string | null; source: string | null; skip?: boolean }
  | { type: 'repair' | 'compare'; predictD: readonly string[] }
  | { type: 'repair'; selectAccord: 'Link-State' };
export type Ospf6Event = Readonly<
  | { type: 'scenario.valid' }
  | { type: 'scenario.refused'; reason: string; field: string }
  | { type: 'static.installed'; route: Installed }
  | { type: 'lookup'; destination: string; match: Installed; peer: Peer }
  | { type: 'configuration.refused'; reason: string; candidates: readonly Exit[] }
  | { type: 'configuration.refused'; reason: string; phase: 'preflight' }
  | { type: 'card'; router: 'A'; vrf: 'crystal'; family: 'ipv6'; atMs: 0; rows: readonly Installed[] | readonly Neighbor[] }
  | { type: 'router-id.configured'; id: string; bits: 32 }
  | { type: 'hello.pair'; addresses: readonly [string, string]; destination: 'ff02::5'; hopLimit: 1 }
  | { type: 'neighbor.state'; value: OspfState; peer: string }
  | { type: 'lsdb.synchronized'; area: string }
  | { type: 'lsdb.synchronized'; removed: readonly string[] }
  | { type: 'link.failed'; edge: string }
  | { type: 'spf.routes'; settled: readonly string[]; rows: SpfRows }
  | { type: 'prediction.rejected'; reason: string }
  | { type: 'assignment.refused'; reason: 'comparison-only'; signed: 'DUAL'; selected: 'Link-State' }
>;
type Measurement =
  | { routes: readonly Installed[]; peers: readonly Peer[] }
  | { state: 'Full'; accord: Accord; localID: string; peerID: string; neighbor: string; interface: 'Gi0/3' }
  | { accord: Accord; assignmentChanged: false; routes: SpfRows; failed: readonly string[] };
type Stopped =
  | { routes: readonly Installed[]; stoppedAt: number }
  | { state: 'Down'; localID: null; hellos: 0 }
  | { accord: 'DUAL'; assignmentChanged: false; unchanged: true };
type Unchanged = { unchanged: true; routes?: readonly Installed[]; state?: 'Full' };
type NoCredit = { credit: 'none'; saveWrites: 0 };
export type Ospf6Result = Readonly<{ events: readonly Ospf6Event[]; reason?: string } & (
  | { outcome: 'accepted'; residual: Readonly<Measurement & { saveWrites: 0; credit: 'component-only' | 'none'; retry: false }> }
  | { outcome: 'rejected'; residual: Readonly<(Measurement | Stopped) & NoCredit & { retry: true }> }
  | { outcome: 'observed'; residual: Readonly<Unchanged & NoCredit & { retry: false }> }
  | { outcome: 'authoring-error'; reason: string; residual: Readonly<NoCredit & {
      learnerFailure: false; unchanged: true; recovery: 'correct-input-and-reload'; retry: true }> }
)>;

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
class Invalid extends Error {
  readonly field: string;
  constructor(field: string, reason: string) { super(reason); this.field = field; }
}
function check(ok: unknown, field: string, reason = 'outside-ospfv3-profile'): asserts ok {
  if (!ok) throw new Invalid(field, reason);
}
function dataField(value: object, key: PropertyKey) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, 'value');
}
function keys<K extends string>(value: unknown, ...fields: K[]): value is Record<K, unknown> {
  return !!value && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Reflect.ownKeys(value).length === fields.length && fields.every(k => dataField(value, k));
}
function list(value: unknown, min: number, max = min): value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype ||
    value.length < min || value.length > max || Reflect.ownKeys(value).length !== value.length + 1) return false;
  for (let i = 0; i < value.length; i++) if (!dataField(value, i)) return false;
  return true;
}
function signed(value: unknown): asserts value is Accord {
  check(value === 'Link-State' || value === 'DUAL', 'initial.accord', 'signed-accord-required');
}
function observed(events: Ospf6Event[], state: Unchanged): Ospf6Result {
  return { outcome: 'observed', events, residual: { ...state, saveWrites: 0, credit: 'none', retry: false } };
}
function rejected(events: Ospf6Event[], state: Measurement | Stopped): Ospf6Result {
  return { outcome: 'rejected', events, residual: { ...state, saveWrites: 0, credit: 'none', retry: true } };
}
function measured(events: Ospf6Event[], state: Measurement, core: boolean, reason: string | null = null): Ospf6Result {
  if (reason) {
    events.push({ type: 'prediction.rejected', reason });
    return rejected(events, state);
  }
  return { outcome: 'accepted', events, residual: { ...state, saveWrites: 0,
    credit: core ? 'component-only' : 'none', retry: false } };
}
function validated() {
  return observed([{ type: 'scenario.valid' }], { unchanged: true });
}

const { root, routers, links } = ospfProfiles.web.topology;
const { failure, ecmpLimit } = ospfProfiles.web.tables;
const exits = ['Gi0/1', 'Gi0/2'] as const;
const card = { type: 'card', router: root, family: 'ipv6', vrf: 'crystal', atMs: 0 } as const;
export const ospf6Profiles = freeze({
  static: {
    topology: { links: { 'Gi0/1': 'Spire', 'Gi0/2': 'Ferry' }, defaultZone: null },
    tables: { routes: [], neighbors: {
      'Gi0/1': { address: 'fe80::2', state: 'reachable' },
      'Gi0/2': { address: 'fe80::2', state: 'reachable' },
    } },
  },
  adj: {
    topology: { link: 'point-to-point', virtual: false, interfaces: ['A.Gi0/3', 'Mirror.Gi0/3'],
      linkLocals: ['fe80::a', 'fe80::b'], globals: ['2001:db8:22:3::a', '2001:db8:22:3::b'], ipv4Addresses: [] },
    tables: { protocol: 89, version: 3, instance: 0, area: '0.0.0.0',
      identity: { A: null, Mirror: '192.0.2.22' }, pendingRequests: true, state: 'Down' },
  },
  spf: {
    topology: { root, links, failure },
    tables: {
      loopback128: Object.fromEntries(routers.map(r => [r, '2001:db8:22:1::' + r.toLowerCase() + '/128'])),
      intraAreaPrefixMetric: 0, maximumPaths: ecmpLimit,
      localPeers: { B: { interface: 'Gi0/1', via: 'fe80::b' }, C: { interface: 'Gi0/2', via: 'fe80::c' } },
    },
    requiredAccord: 'Link-State',
  },
} as const);

export function static6Start() {
  return { probes: ['2001:db8:22:e::7', '2001:db8:22:f::7'], requiredPeers: ['Spire', 'Ferry'] } as const;
}
export function static6CardStart(routes: readonly Static6Route[]) {
  return { routes };
}
export function adj6Start(accord: Accord) {
  return { accord };
}
export function adj6CardStart(accord: Accord, localID: string) {
  return { accord, localID, state: 'Full', synchronized: true } as const;
}
export function spf6Start(accord: Accord) {
  return { accord, adjacency: 'Full', allLinksUp: true } as const;
}

// Both prefixes and the two reachable neighbors are supplied by the
// exercise. A missing zone is a learner choice only on the configure action.
function parseRoutes(rows: unknown, field: 'initial' | 'action') {
  check(list(rows, 2), field + '.routes');
  const parsed = rows.map((row, index) => {
    const path = field + '.routes[' + index + ']';
    check(keys(row, 'prefix', 'via', 'interface'), path);
    const prefix = parseIpv6Prefix(row.prefix, 'network', 'author');
    check(prefix.outcome === 'accepted', path + '.prefix');
    const via = parseIpv6Address(row.via, 'author');
    check(via.outcome === 'accepted', path + '.via',
      parseIpv4Address(row.via, 'author').outcome === 'accepted' ? 'cross-family-next-hop' : 'invalid-next-hop');
    const port = row.interface;
    check(port === 'Gi0/1' || port === 'Gi0/2' || (field === 'action' && port === null), path + '.interface');
    const { neighbors } = ospf6Profiles.static.tables;
    const candidates = exits.filter(zone => neighbors[zone].address === via.address);
    check(candidates.length && (!port || candidates.includes(port)), path + '.via', 'unknown-next-hop');
    return { prefix, via: via.address, port, candidates } as const;
  });
  check(parsed.some(row => row.prefix.network === '::/0') &&
    parsed.some(row => row.prefix.network === '2001:db8:22:f::/64'), field + '.routes');
  return parsed;
}

function staticTable(initial: unknown, action: Ospf6Action) {
  if (action.type === 'inspect' || (action.type === 'validate' && keys(initial, 'routes'))) {
    check(keys(initial, 'routes'), 'initial');
    const routes = parseRoutes(initial.routes, 'initial').map(({ prefix, via, port }) =>
      ({ prefix: prefix.network, via, interface: port! }));
    if (action.type === 'validate') return validated();
    check(keys(action, 'type', 'command') && action.command === 'show ipv6 route', 'action');
    return observed([{ ...card, rows: routes }], { routes, unchanged: true });
  }
  const goal = static6Start();
  check(keys(initial, 'probes', 'requiredPeers'), 'initial');
  const { probes, requiredPeers } = initial;
  check(list(requiredPeers, 2) && goal.requiredPeers.every((peer, i) => peer === requiredPeers[i]), 'initial.requiredPeers');
  check(list(probes, 2), 'initial.probes');
  const tests = probes.map((probe, i) => {
    const ip = parseIpv6Address(probe, 'author');
    check(ip.outcome === 'accepted' && ip.address === goal.probes[i], 'initial.probes');
    return ip;
  });
  if (action.type === 'validate') return validated();
  check(action.type === 'configure-static' && keys(action, 'type', 'routes'), 'action');
  const parsed = parseRoutes(action.routes, 'action');
  const events: Ospf6Event[] = [];
  const routes: Installed[] = [];
  for (const { prefix, via, port, candidates } of parsed) {
    if (!port) {
      events.push({ type: 'configuration.refused', reason: 'link-local-interface-required', candidates });
      return rejected(events, { routes, stoppedAt: routes.length });
    }
    const route = { prefix: prefix.network, via, interface: port };
    routes.push(route);
    events.push({ type: 'static.installed', route });
  }
  const peers = tests.map(({ address: destination, value }) => {
    let best = -1, longest = -1;
    for (const [i, { prefix }] of parsed.entries()) {
      if (prefix.length > longest && ipv6Contains(prefix, value)) {
        best = i;
        longest = prefix.length;
      }
    }
    const match = routes[best];
    check(match, 'action.routes', 'missing-route');
    const peer = ospf6Profiles.static.topology.links[match.interface];
    events.push({ type: 'lookup', destination, match, peer });
    return peer;
  });
  const miss = peers.findIndex((peer, i) => peer !== requiredPeers[i]);
  const reason = miss < 0 ? null : miss === 0 ? 'default-route-selects-wrong-link' : 'specific-route-selects-wrong-link';
  return measured(events, { routes, peers }, true, reason);
}

const { topology: pair, tables: exchange } = ospf6Profiles.adj;
const peerID = exchange.identity.Mirror;
const [local, neighbor] = pair.linkLocals;
const port = 'Gi0/3';

function preflight(reason: string) {
  return rejected([{ type: 'configuration.refused', phase: 'preflight', reason }],
    { state: 'Down', localID: null, hellos: 0 });
}

// In this IPv6-only IOS XE 3SG profile the dotted ID identifies a router.
// A and Mirror have a pending request after Database Description exchange.
function adjacency(initial: unknown, action: Ospf6Action) {
  if (action.type === 'inspect' || (action.type === 'validate' && keys(initial, 'accord', 'localID', 'state', 'synchronized'))) {
    check(keys(initial, 'accord', 'localID', 'state', 'synchronized'), 'initial');
    signed(initial.accord);
    const id = parseIpv4Address(initial.localID, 'author');
    check(id.outcome === 'accepted' && id.value !== 0 && id.address !== peerID, 'initial.localID');
    check(initial.state === 'Full' && initial.synchronized === true, 'initial.state');
    if (action.type === 'validate') return validated();
    check(keys(action, 'type', 'command') && action.command === 'show ospfv3 neighbor', 'action');
    const rows = [{ interface: port, id: peerID, state: initial.state, source: neighbor }] as const;
    return observed([{ ...card, rows }], { state: initial.state, unchanged: true });
  }
  check(keys(initial, 'accord'), 'initial');
  const { accord } = initial;
  signed(accord);
  if (action.type === 'validate') return validated();
  check(action.type === 'form', 'action');
  if (Object.hasOwn(action, 'skip')) {
    check(keys(action, 'type', 'routerID', 'source', 'skip') && typeof action.skip === 'boolean', 'action');
  } else check(keys(action, 'type', 'routerID', 'source'), 'action');
  const { routerID, source } = action;
  check((routerID === null || typeof routerID === 'string') && (source === null || typeof source === 'string'), 'action');
  if (action.skip) return preflight('adjacency-required-both-accords');
  if (!routerID) return preflight('explicit-id-required');
  const id = parseIpv4Address(routerID);
  if (id.outcome !== 'accepted') return preflight('id-not-32-bit');
  if (id.value === 0) return preflight('nonzero-id-required');
  if (id.address === peerID) return preflight('duplicate-id');
  const sourceIP = parseIpv6Address(source);
  if (sourceIP.outcome !== 'accepted' || (sourceIP.hextets[0] & 0xffc0) !== 0xfe80) {
    return preflight('ordinary-link-needs-link-local');
  }
  if (sourceIP.address !== local) return preflight('unassigned-source');
  const events: Ospf6Event[] = [
    { type: 'router-id.configured', id: id.address, bits: 32 },
    { type: 'hello.pair', addresses: [sourceIP.address, neighbor], destination: 'ff02::5', hopLimit: 1 },
  ];
  for (const value of ['Init', '2-Way', 'ExStart', 'Exchange', 'Loading'] as const) {
    events.push({ type: 'neighbor.state', value, peer: peerID });
  }
  events.push({ type: 'lsdb.synchronized', area: exchange.area }, { type: 'neighbor.state', value: 'Full', peer: peerID });
  return measured(events, { localID: id.address, peerID, neighbor, interface: port, state: 'Full', accord }, true);
}

// Keep the W09 graph and SPF algorithm. Only the family-specific prefixes
// and scoped next hops belong to this calculation.
function install(events: Ospf6Event[], removed: readonly string[]): SpfRows {
  const active = Object.fromEntries(Object.entries(links).filter(([edge]) => !removed.includes(edge)));
  const tree = runOspfSpf({ root, routers, links: active });
  check(tree.outcome === 'observed' && !tree.unreachable.length, 'topology.links');
  const { loopback128, intraAreaPrefixMetric, localPeers, maximumPaths } = ospf6Profiles.spf.tables;
  const rows: SpfRows = Object.fromEntries(routers.filter(r => r !== root).map(r => {
    const prefix = loopback128[r]!;
    const cost = tree.costs[r]! + intraAreaPrefixMetric;
    const paths = [...tree.paths[r]!].sort();
    const hops = [...tree.firstHops[r]!].sort().map(first => {
      check(first === 'B' || first === 'C', 'tables.localPeers');
      return localPeers[first];
    });
    check(hops.length <= maximumPaths, 'tables.maximumPaths');
    return [r, { prefix, cost, paths, hops }];
  }));
  events.push({ type: 'lsdb.synchronized', removed },
    { type: 'spf.routes', settled: tree.steps.map(step => step.router), rows });
  return rows;
}

function predict(given: readonly string[], best: readonly string[]) {
  const reverse = failure[1]! + failure[0]!;
  if (given.some(path => path.includes(failure) || path.includes(reverse))) return 'failed-edge';
  if (new Set(given).size !== given.length) return 'duplicate-path';
  if (given.some(path => !best.includes(path))) return 'nonminimum-path';
  return given.length === best.length ? null : 'missing-equal-cost-path';
}

function backbone(initial: unknown, action: Ospf6Action) {
  const selection = action.type === 'repair' && keys(action, 'type', 'selectAccord');
  check((keys(initial, 'accord', 'adjacency', 'allLinksUp') && initial.allLinksUp === true) ||
    (selection && keys(initial, 'accord', 'adjacency')), 'initial');
  const { accord } = initial;
  signed(accord);
  check(initial.adjacency === 'Full', 'initial.adjacency', 'full-adjacency-required');
  if (action.type === 'validate') return validated();
  const selected = ospf6Profiles.spf.requiredAccord;
  if (selection) {
    check(action.selectAccord === selected && accord !== selected, 'action.selectAccord');
  } else {
    check((action.type === 'repair' || action.type === 'compare') && keys(action, 'type', 'predictD') &&
      list(action.predictD, 0, 32) && action.predictD.every(path => typeof path === 'string' && /^[A-E]{1,5}$/.test(path)),
      'action.predictD');
  }
  if (action.type === 'repair' && accord !== selected) {
    return rejected([{ type: 'assignment.refused', reason: 'comparison-only', signed: accord, selected }],
      { accord, assignmentChanged: false, unchanged: true });
  }
  check('predictD' in action, 'action.predictD');
  const events: Ospf6Event[] = [];
  install(events, []);
  events.push({ type: 'link.failed', edge: failure });
  const failed = [failure];
  const routes = install(events, failed);
  const reason = predict(action.predictD, routes['D']!.paths);
  return measured(events, { accord, routes, failed, assignmentChanged: false }, action.type === 'repair', reason);
}

// Authoring controls replace one bounded field for validation only. Never
// apply a caller-supplied object path to the shared profile or its prototype.
function replacement(profile: Ospf6Profile, initial: unknown) {
  if (profile === 'static' && keys(initial, 'routes', 'replacePath', 'withValue')) {
    const { replacePath, withValue, routes } = initial;
    check(list(routes, 2), 'initial.routes');
    const index = routes.findIndex((_, i) => replacePath === 'initial.routes[' + i + '].via');
    check(index >= 0, 'replacePath');
    return { routes: routes.map((row, i) => {
      check(keys(row, 'prefix', 'via', 'interface'), 'initial.routes');
      return i === index ? { ...row, via: withValue } : row;
    }) };
  }
  if (profile === 'spf' && keys(initial, 'adjacency', 'allLinksUp', 'replacePath', 'withValue')) {
    check(initial.replacePath === 'initial.accord', 'replacePath');
    return { accord: initial.withValue, adjacency: initial.adjacency, allLinksUp: initial.allLinksUp };
  }
  if (profile === 'spf' && keys(initial, 'accord', 'adjacency', 'allLinksUp', 'replacePath', 'withValue')) {
    const { replacePath, withValue, ...base } = initial;
    const link = Object.entries(links).find(([edge]) => replacePath === 'topology.links.' + edge);
    check(link && typeof replacePath === 'string', 'replacePath');
    check(link[1] === withValue, replacePath, 'unreviewed-prior-topology');
    return base;
  }
  return initial;
}

/** Independent snapshots. W22 must combine the current components on the
 * same signed accord and validate the Packet Too Big retest separately. */
export function runOspf6Trial(profile: Ospf6Profile, initial: unknown, action: Ospf6Action): Ospf6Result {
  try {
    check(action && typeof action === 'object' && dataField(action, 'type'), 'action');
    if (action.type === 'validate') {
      check(keys(action, 'type'), 'action');
      initial = replacement(profile, initial);
    }
    switch (profile) {
      case 'static': return freeze(staticTable(initial, action));
      case 'adj': return freeze(adjacency(initial, action));
      case 'spf': return freeze(backbone(initial, action));
      default: throw new Invalid('profile', 'unsupported-ospfv3-profile');
    }
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const reason = error.message;
    return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'scenario.refused', reason, field: error.field }],
      residual: { learnerFailure: false, unchanged: true, recovery: 'correct-input-and-reload',
        saveWrites: 0, credit: 'none', retry: true } });
  }
}
