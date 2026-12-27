// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { eigrpProfiles, runEigrpTopology } from './eigrp.ts';
import { parseIpv4Address } from './ipv4.ts';
import { ipv6Contains, parseIpv6Address, parseIpv6Prefix } from './ipv6.ts';

// NW22 v1. P starts with three established EIGRP for IPv6 neighbors in
// AS 64500. The topology reports use W11's illustrative additive units.
export const dual6Profile = freeze({
  version: 1, observer: 'P', family: 'ipv6', vrf: 'crystal', atMs: 0, requiredAccord: 'DUAL',
  topology: {
    links: {
      X: { interface: 'Gi0/1', via: 'fe80::1' },
      Y: { interface: 'Gi0/2', via: 'fe80::2' },
      Z: { interface: 'Gi0/3', via: 'fe80::3' },
    },
    ids: { P: '192.0.2.31', X: '192.0.2.32', Y: '192.0.2.33', Z: '192.0.2.34' },
    failure: 'X', protocol: 88,
  },
  tables: { N: eigrpProfiles.pass.topologies.N, destination: '2001:db8:22:11::/64',
    variance: 1, maximumPaths: 1, state: 'Passive' },
} as const);
const { topology: { links, ids, failure }, tables, requiredAccord } = dual6Profile;
const mirror = { protocol: 'IS-IS', level: 2, ipv6Metric: 12 } as const;
const peers = ['X', 'Y', 'Z'] as const;
const reasons = ['reported-below-fd', 'near-total', 'equal-is-safe', 'must-query-first'] as const;
type Peer = typeof peers[number];
type Port = typeof links[Peer]['interface'];
type Accord = 'DUAL' | 'Link-State';
type Scenario = 'N' | 'Z.rd=30';
type Report = Readonly<{ rd: number; metric: number; passes: boolean }>;
type Route = Readonly<{ successor: Peer; metric: number; prefix: string; via: string; interface: Port }>;
type Fields = Record<string, unknown>;

export type Dual6Profile = 'dual' | 'protocols';
export type Dual6Action =
  | { type: 'repair' | 'compare'; backup: Peer | Port; reason: typeof reasons[number] }
  | { type: 'repair'; selectAccord: 'DUAL' }
  | { type: 'inspect' | 'validate' };
export type Dual6Event = Readonly<
  | { type: 'feasibility'; historicalFD: number; rows: Readonly<Record<Peer, Report>> }
  | { type: 'route.installed'; route: Route }
  | { type: 'neighbor.failed'; neighbor: Peer }
  | { type: 'feasible.available'; neighbors: readonly Peer[] }
  | { type: 'prediction.rejected'; reason: 'failed-neighbor' | 'strict-less-than' | 'rd-not-below-fd'
      | 'immediate-without-query' | 'total-alone-insufficient' }
  | { type: 'assignment.refused'; reason: 'comparison-only'; signed: 'Link-State'; selected: 'DUAL' }
  | ({ type: 'lsp.reachability'; prefix: string; metric: number } &
      ({ tlv: 236; mtID: null } | { tlv: 237; mtID: 2 }))
  | { type: 'scenario.valid' }
  | { type: 'scenario.refused'; field: string; reason: string }
>;
type Unscored = { credit: 'none'; saveWrites: 0 };
type Recalculation = Readonly<{ accord: Accord; assignmentChanged: false; route: Route; state: 'Passive';
  historicalFD: number; queries: readonly []; saveWrites: 0; credit: 'component-only' | 'none'; retry: boolean }>;
export type Dual6Result = Readonly<{ events: readonly Dual6Event[]; reason?: string } & (
  | { outcome: 'accepted' | 'rejected'; residual: Recalculation }
  | { outcome: 'rejected'; residual: Readonly<Unscored & { accord: 'Link-State'; assignmentChanged: false;
      unchanged: true; retry: true }> }
  | { outcome: 'observed'; residual: Readonly<Unscored & { retry: false } &
      ({ ipv6Topology: 'shared default' | 'IPv6 unicast MT 2'; ipv4Changed: false } | { unchanged: true })> }
  | { outcome: 'authoring-error'; reason: string; residual: Readonly<Unscored & {
      learnerFailure: false; unchanged: true; recovery: 'correct-input-and-reload'; retry: true }> }
)>;

export function dual6Start(accord: Accord, scenario: Scenario = 'N') {
  return { accord, adjacency: 'Full', scenario } as const;
}
export function isis6Start(dualTopology = false) {
  return { ...mirror, dualTopology } as const;
}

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
function check(valid: unknown, field: string, reason = 'outside-crystal-profile'): asserts valid {
  if (!valid) throw new Invalid(field, reason);
}
function record(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Reflect.ownKeys(value).every(key => Object.hasOwn(Object.getOwnPropertyDescriptor(value, key)!, 'value'));
}
function keys(fields: Fields, ...names: string[]) {
  return Reflect.ownKeys(fields).length === names.length && names.every(key => Object.hasOwn(fields, key));
}
function validated(): Dual6Result {
  return { outcome: 'observed', events: [{ type: 'scenario.valid' }],
    residual: { unchanged: true, saveWrites: 0, credit: 'none', retry: false } };
}
function crystalPrefix(text: string) {
  const range = parseIpv6Prefix('2001:db8:22::/48', 'network', 'author');
  const prefix = parseIpv6Prefix(text, 'network', 'author');
  check(range.outcome === 'accepted' && prefix.outcome === 'accepted' && prefix.length === 64 &&
    ipv6Contains(range, prefix.first), 'tables.prefix');
  return prefix.network;
}

function recalculate(scenario: Scenario) {
  const routerIds = Object.values(ids).map(id => {
    const parsed = parseIpv4Address(id, 'author');
    check(parsed.outcome === 'accepted', 'topology.ids');
    return parsed.value;
  });
  check(new Set(routerIds).size === routerIds.length, 'topology.ids');
  const prefix = crystalPrefix(tables.destination);
  const pass = runEigrpTopology(tables.N);
  check(pass.outcome === 'observed', 'tables.N', 'unreviewed-prior-topology');
  const { fd, rows: reports } = pass;
  // W11's variance exercise requires distinct totals. Here Z alone can
  // change its report while retaining its original link cost. A tie in
  // total distance does not waive strict feasibility (RFC 7868 §3.3).
  function report(peer: Peer): Report {
    const row = reports.find(r => r.via === peer)!;
    if (peer === 'Z' && scenario === 'Z.rd=30') {
      const rd = 30;
      return { rd, metric: rd + row.link, passes: rd < fd };
    }
    return { rd: row.rd, metric: row.cd, passes: row.passes };
  }
  const rows = { X: report('X'), Y: report('Y'), Z: report('Z') };
  const eligible = peers.filter(peer => rows[peer].passes).sort((a, b) => rows[a].metric - rows[b].metric);
  const [first, ...neighbors] = eligible;
  const next = neighbors[0];
  check(first === failure && next, 'tables.N', 'immediate-detour-required');
  function route(successor: Peer): Route {
    const link = links[successor];
    const via = parseIpv6Address(link.via, 'author');
    check(via.outcome === 'accepted' && (via.value >> 64n) === 0xfe80_0000_0000_0000n, 'topology.links');
    return { successor, prefix, metric: rows[successor].metric, interface: link.interface, via: via.address };
  }
  const before = route(first), after = route(next);
  const events: Dual6Event[] = [
    { type: 'feasibility', historicalFD: fd, rows },
    { type: 'route.installed', route: before },
    { type: 'neighbor.failed', neighbor: failure },
    { type: 'feasible.available', neighbors },
    { type: 'route.installed', route: after },
  ];
  return { rows, fd, after, events };
}

function comparisonOnly(accord: 'Link-State'): Dual6Result {
  return { outcome: 'rejected', events: [
    { type: 'assignment.refused', signed: accord, selected: requiredAccord, reason: 'comparison-only' },
  ], residual: { accord, assignmentChanged: false, unchanged: true, saveWrites: 0, credit: 'none', retry: true } };
}

function readScenario(initial: Fields) {
  const scenario = initial['scenario'];
  check(keys(initial, 'accord', 'adjacency', 'scenario') && (scenario === 'N' || scenario === 'Z.rd=30'),
    'initial.scenario', 'unreviewed-prior-topology');
  return scenario;
}

function dual(initial: Fields, action: Dual6Action): Dual6Result {
  const { accord, adjacency } = initial;
  check(accord === 'DUAL' || accord === 'Link-State', 'initial.accord', 'signed-accord-required');
  check(adjacency === 'Full', 'initial.adjacency', 'full-adjacency-required');
  // An explicit attempt to switch can occur before a table is opened.
  if ('selectAccord' in action) {
    check(keys(action, 'type', 'selectAccord') && action.type === 'repair' &&
      action.selectAccord === requiredAccord && accord !== requiredAccord, 'action.selectAccord');
    if (!keys(initial, 'accord', 'adjacency')) readScenario(initial);
    return comparisonOnly(accord);
  }
  const scenario = readScenario(initial);
  if (action.type === 'validate') return validated();
  check((action.type === 'repair' || action.type === 'compare') && keys(action, 'type', 'backup', 'reason'), 'action');
  const chosen = peers.find(p => p === action.backup || links[p].interface === action.backup);
  check(chosen, 'action.backup');
  check(reasons.includes(action.reason), 'action.reason');
  if (accord !== requiredAccord && action.type === 'repair') return comparisonOnly(accord);
  const { rows, fd, after, events } = recalculate(scenario);
  let reason: Extract<Dual6Event, { type: 'prediction.rejected' }>['reason'] | undefined;
  if (chosen === failure) reason = 'failed-neighbor';
  else if (chosen !== after.successor) reason = rows[chosen].rd === fd ? 'strict-less-than' : 'rd-not-below-fd';
  else if (action.reason === 'must-query-first') reason = 'immediate-without-query';
  else if (action.reason === 'equal-is-safe') reason = 'strict-less-than';
  else if (action.reason === 'near-total') reason = 'total-alone-insufficient';
  if (reason) events.push({ type: 'prediction.rejected', reason });
  return { outcome: reason ? 'rejected' : 'accepted', events, residual: {
    accord, assignmentChanged: false, route: after, state: tables.state, historicalFD: Math.min(fd, after.metric),
    queries: [], saveWrites: 0, credit: !reason && action.type === 'repair' ? 'component-only' : 'none', retry: !!reason,
  } };
}

// Mirror displays one level 2 LSP attribute. IS-IS still rides directly
// over LLC. The separate IPv6 topology uses RFC 5120 §§7.4–7.5.
function isis(initial: Fields, action: Dual6Action): Dual6Result {
  const { protocol, level, dualTopology, ipv6Metric } = initial;
  check(keys(initial, 'protocol', 'level', 'dualTopology', 'ipv6Metric') &&
    protocol === mirror.protocol && level === mirror.level && typeof dualTopology === 'boolean' &&
    ipv6Metric === mirror.ipv6Metric, 'initial');
  const prefix = crystalPrefix('2001:db8:22:9::/64');
  if (action.type === 'validate') return validated();
  check(action.type === 'inspect', 'action');
  const reachability = dualTopology ? { tlv: 237, mtID: 2 } as const : { tlv: 236, mtID: null } as const;
  return { outcome: 'observed', events: [{ type: 'lsp.reachability', ...reachability, prefix, metric: ipv6Metric }],
    residual: { ipv6Topology: dualTopology ? 'IPv6 unicast MT 2' : 'shared default',
      ipv4Changed: false, saveWrites: 0, credit: 'none', retry: false } };
}

/** The host supplies the signed accord and prior Full adjacency. Only
 * the DUAL repair can contribute a component of O22. No trial files it. */
export function runDual6Trial(profile: Dual6Profile, initial: unknown, action: Dual6Action): Dual6Result {
  try {
    check(record(initial), 'initial');
    check(record(action) && Object.hasOwn(action, 'type'), 'action');
    if (action.type === 'validate' || action.type === 'inspect') check(keys(action, 'type'), 'action');
    switch (profile) {
      case 'dual': return freeze(dual(initial, action));
      case 'protocols': return freeze(isis(initial, action));
      default: throw new Invalid('profile', 'unsupported-profile');
    }
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const reason = error.message;
    return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'scenario.refused', field: error.field, reason }],
      residual: { learnerFailure: false, unchanged: true, recovery: 'correct-input-and-reload',
        saveWrites: 0, credit: 'none', retry: true } });
  }
}
