// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';

// NW11 v1. Fictional point-to-point reports, a separate classic metric
// station and a two-spoke lab. Times are authored virtual seconds.
const context = { version: 1, observer: 'R11', family: 'ipv4', vrf: 'default', as: 11 } as const;
const peers = ['X','Y','Z'] as const;
const spokes = ['East','West'] as const;
const base = { rd: 20, link: 10 }, middle = { rd: 25, link: 15 };
function passTable(rd: number, link: number) {
  return { priorFD: 30, unit: 'illustrative', rows: { X: base, Y: middle, Z: { rd, link } } } as const;
}

export const eigrpProfiles = freeze({
  pass: {
    ...context,
    destination: { name: 'N', prefix: '198.51.100.0/24', probe: '198.51.100.7' },
    interfaces: {
      X: { out: 'Gi0/0', local: '192.0.2.1/30', peer: '192.0.2.2' },
      Y: { out: 'Gi0/1', local: '192.0.2.5/30', peer: '192.0.2.6' },
      Z: { out: 'Gi0/2', local: '192.0.2.9/30', peer: '192.0.2.10' },
    },
    topologies: { N: passTable(35,10), equalRD: passTable(30,11), outside: passTable(20,41) },
    state: { route: 'passive', successor: 'X', installed: ['X'], variance: 1, maxPaths: 3, previousQueries: [], up: peers },
    query: { removeY: 0, loseX: 1, originalAck: 2, activeLimitSeconds: 180,
      siaProbeAfterSeconds: 90, siaAckAfterSeconds: 91, observeUntil: 182 },
  },
  hub: {
    ...context, observer: 'H',
    topology: { H: { core: 'C', spokes }, East: { peer: 'H' }, West: { peer: 'H' } },
    initial: { connectedSpokes: spokes, stubPeers: [], outboundSummary: null, localDiscard: null, routes: [
      { prefix: '10.20.1.0/24', via: 'C' }, { prefix: '10.20.2.0/24', via: 'C' }, { prefix: '0.0.0.0/0', via: 'C' },
    ] },
    target: { spokeRole: 'stub-connected', advertiseToward: spokes, aggregate: '10.20.0.0/16', discard: 'Null0' },
    fault: { from: 'C', to: 'H', type: 'query', prefix: '10.20.1.0/24', rd: 'unreachable', alternate: null },
    probes: ['10.20.2.7','10.20.1.7','10.20.255.254','10.21.0.1'],
  },
  metric: {
    ...context, mode: 'classic', k1ToK5: [1,0,1,0,0], scale: 256,
    path: ['R11','M','P'].map(out => ({ out, kbps: 1_000_000, delayUs: 10 })),
  },
} as const);
const { pass, hub, metric } = eigrpProfiles;
const topologyCommand = 'show ip eigrp topology', allCommand = 'show ip eigrp topology all-links';
const roles = ['successor','feasible-backup','fails-feasibility'] as const;
const retest = ['watch-query','inspect-routes','probe'] as const;
const queryStates = ['passive-after-reply','withdrawn','active','sia','passive-without-query','passive-after-ack'] as const;
type Peer = typeof peers[number];
type Spoke = typeof spokes[number];
type Role = typeof roles[number];
type Accord = 'Link-State' | 'DUAL';
type Command = typeof topologyCommand | typeof allCommand;
type Topology = keyof typeof pass.topologies;
type Fields = Record<string, unknown>;
type Report = number | 'unreachable';
type Proof = 'detour' | 'boundary' | 'O11';
type Detour = { type: 'predict-detour'; roles: Record<Peer,Role>; variance2: readonly Peer[];
  afterXLoss: Peer; query: boolean; because?: 'near-best-total' | 'variance-waives-feasibility' | 'failed-test-proves-loop' };
type Boundary = { type: 'test-boundary'; configure: { stubConnected: readonly Spoke[]; hubSummary: string | null };
  retest: readonly string[] };
type Query = { type: 'step-query'; remove: 'Y'; thenLose: 'X';
  prediction: { state: typeof queryStates[number]; via: string | null } };
type Classic = { value: number; unit: 'classic' | 'wide'; ticks10Us?: number; minKbps?: number }
  | { scaledBandwidth: number; scaledDelay: number; unit: 'classic' };
export interface PassAnswers { detour: Detour; boundary?: Boundary }
export type EigrpProfile = keyof typeof eigrpProfiles;
export type EigrpAction = Detour | Query | Boundary
  | { type: 'read-topology'; commands: readonly Command[] }
  | { type: 'inspect-assignment' } | { type: 'read-widths' } | { type: 'calculate-classic'; submitted: Classic }
  | { type: 'validate-pass'; variance: 2 } | { type: 'validate-pass'; remove: 'Y'; thenLose: 'X' }
  | { type: 'validate-metric' };

interface Distance { via: Peer; cd: number; rd: number }
interface Row extends Distance { link: number; passes: boolean; role: Role }
interface Route { prefix: string; via: string }
interface Lookup { to: string; match: string; via: string; reason?: 'aggregate-hole' }
export type EigrpEvent = Readonly<{ t?: number } & (
  | { type: 'card.read'; router: string; vrf: string; family: 'ipv4'; command: Command; prefix: string;
      as: number; route: 'passive'; successor: Peer; fd: number; rows: readonly Distance[] }
  | { type: 'report.compared'; visibleOnlyWithAllLinks: readonly Peer[]; meaning: string }
  | { type: 'topology.compared'; route: 'passive'; fd: number; rows: readonly Row[] }
  | { type: 'sharing.trial'; variance: 2; healthy: readonly Peer[]; best: number; window: number;
      installed: readonly Peer[]; excluded: readonly { via: Peer; reason: string }[] }
  | { type: 'trial.closed'; variance: 1; installed: readonly Peer[] }
  | { type: 'link.lost'; via: Peer }
  | { type: 'successor.changed'; via: Peer; route: 'passive'; cd: number; fd: number;
      queries: readonly Peer[]; remainingBackup: readonly Peer[] }
  | { type: 'party.lookup'; to: string; match: string; via: Peer; nextHop: string; out: string }
  | { type: 'link.removed'; via: Peer; route: 'passive'; installed: readonly Peer[]; fd: number }
  | { type: 'candidate.blocked'; via: Peer; rd: number; cd: number; fd: number; reason: string }
  | { type: 'route.active'; name: string; installed: readonly Peer[]; priorFD: number }
  | { type: 'query.sent' | 'sia-query.sent'; from: string; to: Peer; pending: readonly Peer[] }
  | { type: 'query.acknowledged' | 'sia-query.acknowledged'; from: Peer; pending: readonly Peer[] }
  | { type: 'reply.received'; from: Peer; rd: Report; pending: readonly Peer[] }
  | { type: 'route.withdrawn'; reason: string }
  | { type: 'route.passive'; via: Peer; fd: number; cd: number; queriesComplete: true }
  | { type: 'active.limit'; pending: readonly Peer[]; reply: false; siaReply: false }
  | { type: 'route.sia'; name: string; at: string; awaiting: Peer; route: 'active' }
  | { type: 'assignment.closed'; reason: 'Link-State'; assignment: string }
  | { type: 'assignment.open'; assignment: string }
  | { type: 'hub.peer-notifications'; role: string; receivedFrom: readonly Spoke[] }
  | { type: 'hub.summary-table'; advertisedToBoth: readonly string[]; localDiscard: Route | null }
  | { type: 'hub.query-received' | 'hub.reply-received'; from: string; prefix: string; rd: 'unreachable' }
  | { type: 'hub.scope'; suppressed: readonly Spoke[]; queried: readonly Spoke[]; reason: string }
  | { type: 'hub.query-sent'; to: Spoke; prefix: string }
  | { type: 'hub.reply-sent'; to: string; prefix: string; rd: 'unreachable'; pending: readonly Spoke[] }
  | { type: 'hub.table'; advertisedToBoth: readonly string[]; routes: readonly Route[] }
  | { type: 'hub.lookups'; rows: readonly Lookup[] }
  | { type: 'path.measured'; minKbps: number; sumUs: number; ticks10Us: number }
  | { type: 'terms.scaled'; inverseBandwidth: number; scale: number; scaledBandwidth: number; scaledDelay: number }
  | { type: 'classic.shown'; value: number; unit: 'classic' }
  | { type: 'modes.compared'; classic: { bits: 32 }; wide: { bits: 64; requires: string; ribScaling: true; calculation: string } }
  | { type: 'prediction.checked' | 'boundary.checked'; errors: readonly string[] }
  | { type: 'exercise.blocked'; reason: string }
)>;
export interface EigrpResult {
  readonly outcome: 'accepted' | 'rejected' | 'observed' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly EigrpEvent[];
  readonly residual: Readonly<Fields & { proof: readonly Proof[] | 'unchanged'; save: 'unchanged'; finished?: boolean }>;
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
class Unsupported extends Error {}
function check(valid: unknown, reason = 'outside-eigrp-profile'): asserts valid {
  if (!valid) throw new Unsupported(reason);
}
function record(v: unknown): v is Fields {
  return v !== null && typeof v === 'object' && !Array.isArray(v) &&
    (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
}
function keys(v: unknown, ...fields: string[]): v is Fields {
  return record(v) && Object.keys(v).length === fields.length && fields.every(k => Object.hasOwn(v,k));
}
function list(v: unknown, limit: number): v is unknown[] {
  return Array.isArray(v) && v.length <= limit && Object.keys(v).length === v.length &&
    Array.from(v.keys()).every(i => Object.hasOwn(v,i));
}
function equal(v: unknown, expected: readonly string[]): boolean {
  return list(v,expected.length) && v.length === expected.length && v.every((x,i) => x === expected[i]);
}
function integer(v: unknown, min = 0, max = 0xffff_ffff): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
}
function observe(events: EigrpEvent[], fields: Fields, proof: Proof[] = []): EigrpResult {
  return { outcome: 'observed', events, residual: { ...fields, proof, save: 'unchanged', scored: false } };
}
function grade(events: EigrpEvent[], errors: string[], fields: Fields, proof: Proof[] = [], boundary = false): EigrpResult {
  events.push({ type: boundary ? 'boundary.checked' : 'prediction.checked', errors,
    ...(fields['t'] !== undefined && { t: fields['t'] as number }) });
  return { outcome: errors.length ? 'rejected' : 'accepted', events,
    residual: { ...fields, proof, save: 'unchanged', retry: errors.length ? 'initial' : 'none' } };
}
function refusal(reason: string): EigrpResult {
  return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'exercise.blocked', reason }],
    residual: { proof: 'unchanged', save: 'unchanged', scored: false, retry: 'correct-content' } });
}

function distances(table: unknown) {
  check(record(table) && Object.hasOwn(table,'priorFD'), 'prior-fd-required');
  const { priorFD: fd, unit, rows: inputs } = table;
  check(keys(table,'priorFD','unit','rows') && integer(fd,1) && keys(inputs,...peers), 'invalid-distance-table');
  const rows: Row[] = peers.map(via => {
    const edge = inputs[via];
    check(keys(edge,'link','rd'), 'invalid-distance-row');
    const { rd, link } = edge;
    check(unit === 'illustrative' && integer(rd) && integer(link,1), 'incompatible-distance-units');
    const passes = rd < fd;
    return { via, rd, link, cd: rd + link, passes, role: passes ? 'feasible-backup' : 'fails-feasibility' };
  });
  rows.sort((a,b) => a.cd - b.cd);
  const first = rows[0]!;
  check(new Set(rows.map(r => r.cd)).size === peers.length && first.passes && first.cd >= fd, 'ambiguous-passive-table');
  first.role = 'successor';
  const window = first.cd * 2;
  // This profile deliberately avoids the contradictory equality examples.
  check(rows.every(r => r.cd !== window), 'variance-ceiling-out-of-profile');
  const installed: Peer[] = [], excluded: { via: Peer; reason: string }[] = [];
  for (const { via, cd, passes } of rows) {
    if (passes && cd < window) installed.push(via);
    else excluded.push({ via, reason: passes ? 'outside-window' : 'rd-not-below-fd' });
  }
  return { rows, fd, best: first.cd, window, installed, excluded };
}

/** Address-family independent, unscored calculation. Three distinct totals,
 * supplied historical FD, healthy variance 2, room for all three paths. */
export function runEigrpTopology(table: unknown) {
  try { return freeze({ outcome: 'observed' as const, ...distances(table) }); }
  catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    return freeze({ outcome: 'authoring-error' as const, reason: error.message });
  }
}

export function passStart(accord: Accord, topology: Topology = 'N') {
  return { accord, topology, proof: [] } as const;
}
export function queryStart(stopAt: number, reply: Report | null) {
  return { topology: 'N', replies: reply === null ? [] : [{ from: 'Z', rd: reply, t: stopAt }],
    siaReplies: [], stopAt, proof: [] } as const;
}
export function hubStart(accord: Accord) {
  return { accord, proof: accord === 'DUAL' ? ['detour'] : ['detour','O11'] } as const;
}
export function metricStart() {
  return { proof: [] } as const;
}

function card(t: number, command: Command, reports: Row[], fd: number): EigrpEvent {
  const selected = reports.filter(r => command === allCommand || r.rd < fd);
  return { type: 'card.read', t, command, router: pass.observer, vrf: pass.vrf, family: pass.family, as: pass.as,
    prefix: pass.destination.prefix, route: 'passive', successor: reports[0]!.via, fd,
    rows: selected.map(({ via, cd, rd }) => ({ via, cd, rd })) };
}

function compareDetour(action: Detour, table: ReturnType<typeof distances>, alternate: Peer) {
  const reason = Object.hasOwn(action,'because');
  check(keys(action,'type','roles','variance2','afterXLoss','query', ...reason ? ['because'] : []) &&
    keys(action.roles,...peers) && peers.every(p => roles.includes(action.roles[p])) &&
    typeof action.query === 'boolean' && peers.includes(action.afterXLoss) && list(action.variance2,3) &&
    action.variance2.every(p => peers.includes(p)));
  const { installed, rows } = table, errors: string[] = [];
  for (const r of rows) if (action.roles[r.via] !== r.role) {
    errors.push(r.passes ? 'incorrect-neighbor-role' : 'rd-not-below-fd');
  }
  if (action.afterXLoss !== alternate) errors.push('unsafe-immediate-detour');
  const proposed = new Set(action.variance2);
  if (proposed.size !== action.variance2.length) errors.push('duplicate-sharing-member');
  if (action.variance2.some(p => !installed.includes(p))) errors.push('ineligible-sharing-member');
  if (!proposed.has(rows[0]!.via)) errors.push('healthy-successor-omitted');
  if (installed.slice(1).some(p => !proposed.has(p))) errors.push('eligible-sharing-member-omitted');
  if (action.query) errors.push('feasible-backup-avoids-query');
  if (reason) {
    switch (action.because) {
      case 'near-best-total': errors.push('total-alone-insufficient'); break;
      case 'variance-waives-feasibility': errors.push('feasibility-still-required'); break;
      case 'failed-test-proves-loop': errors.push('loop-freedom-unproven-not-a-proven-loop'); break;
      default: throw new Unsupported('unknown-explanation');
    }
  }
  return errors;
}

function detourTrial(initial: Fields, action: EigrpAction) {
  check(keys(initial,'accord','topology','proof') && equal(initial['proof'],[]) &&
    (initial['accord'] === 'DUAL' || initial['accord'] === 'Link-State'));
  const key = initial['topology'];
  const named = key === 'N' || key === 'equalRD' || key === 'outside';
  if (action.type === 'validate-pass') {
    check('variance' in action && keys(action,'type','variance') && action.variance === 2);
    distances(named ? pass.topologies[key] : key);
    return observe([], {});
  }
  check(named, 'unknown-topology');
  const table = distances(pass.topologies[key]), { rows, fd, best, window, installed, excluded } = table;
  const { variance, route, installed: original, up: healthy, previousQueries: queries } = pass.state;
  if (action.type === 'read-topology') {
    const { commands } = action;
    check(keys(action,'type','commands') && list(commands,2) && commands.length &&
      commands.every(c => c === topologyCommand || c === allCommand) && new Set(commands).size === commands.length);
    const events = commands.map(c => card(0,c,rows,fd));
    if (commands.length === 2) events.push({ type: 'report.compared', t: 0,
      visibleOnlyWithAllLinks: rows.filter(r => !r.passes).map(r => r.via),
      meaning: 'A known report can fail the feasibility test.' });
    return observe(events, { t: 0, route, fd, installed: original, queries, variance });
  }
  check(action.type === 'predict-detour');
  // Restore the original variance before the failure. The passive route's
  // historical minimum need not rise with the newly installed distance.
  const lost = rows[0]!.via, survivors = rows.slice(1), next = survivors[0]!;
  check(lost === pass.state.successor && next.passes && installed.length <= pass.state.maxPaths);
  const { via, cd } = next, afterFD = Math.min(fd,cd), { peer: nextHop, out } = pass.interfaces[via];
  const remainingBackup = survivors.slice(1).filter(r => r.rd < afterFD).map(r => r.via);
  const { probe: to, prefix: match } = pass.destination;
  const events: EigrpEvent[] = [
    { type: 'topology.compared', t: 0, route, fd, rows },
    { type: 'sharing.trial', t: 0, variance: 2, healthy, best, window, installed, excluded },
    { type: 'trial.closed', t: 0, variance, installed: original },
    { type: 'link.lost', t: 1, via: lost },
    { type: 'successor.changed', t: 1, via, route, cd, fd: afterFD, queries, remainingBackup },
    { type: 'party.lookup', t: 1, via, to, match, nextHop, out },
    card(1,allCommand,survivors,afterFD),
  ];
  const errors = compareDetour(action,table,via);
  const proof: Proof[] = [];
  if (!errors.length && key === pass.destination.name) {
    proof.push('detour');
    if (initial['accord'] === 'Link-State') proof.push('O11');
  }
  return grade(events,errors,{ t: 1, route, fd: afterFD, cd, installed: [via], variance, queries, down: [lost],
    priorCard: 'stale' },proof);
}

function queryTrial(initial: Fields, action: Query | Extract<EigrpAction,{ type: 'validate-pass' }>) {
  const q = pass.query, start = q.loseX, deadline = start + q.activeLimitSeconds;
  const { stopAt: t, replies, siaReplies } = initial;
  check(Object.hasOwn(initial,'replies') && Object.hasOwn(initial,'siaReplies'), 'reply-schedule-required');
  check(keys(initial,'topology','proof','stopAt','replies','siaReplies') && initial['topology'] === 'N' &&
    equal(initial['proof'],[]) && integer(t,q.originalAck,q.observeUntil) && list(replies,1) && equal(siaReplies,[]),
    'unsupported-query-schedule');
  check('remove' in action && action.remove === 'Y' && action.thenLose === 'X' &&
    keys(action,'type','remove','thenLose',...action.type === 'step-query' ? ['prediction'] : []));
  const { rows, fd } = distances(pass.topologies.N);
  const candidate = rows.find(r => r.via !== action.remove && r.via !== action.thenLose)!;
  check(!candidate.passes);
  const { via: target, rd, cd, link } = candidate, pending = [target];
  const { observer, destination: { name } } = pass;
  const events: EigrpEvent[] = [
    { type: 'link.removed', t: q.removeY, via: action.remove, route: 'passive', installed: pass.state.installed, fd },
    { type: 'link.lost', t: start, via: action.thenLose },
    { type: 'candidate.blocked', t: start, via: target, rd, cd, fd, reason: 'rd-not-below-fd' },
    { type: 'route.active', t: start, name, installed: [], priorFD: fd },
    { type: 'query.sent', t: start, from: observer, to: target, pending },
    { type: 'query.acknowledged', t: q.originalAck, from: target, pending },
  ];
  const probeAt = start + q.siaProbeAfterSeconds, ackAt = start + q.siaAckAfterSeconds;
  if (t >= probeAt) events.push({ type: 'sia-query.sent', t: probeAt, from: observer, to: target, pending });
  if (t >= ackAt) events.push({ type: 'sia-query.acknowledged', t: ackAt, from: target, pending });

  // Acknowledgement is transport evidence only. A route reply ends this
  // one-peer computation. Silence leaves the route active even at diagnosis.
  let result: Query['prediction']['state'] = 'active';
  let route: Fields = { route: 'active', priorFD: fd, pending, via: null, installed: [] };
  if (replies.length) {
    const reply = replies[0];
    check(keys(reply,'from','t','rd') && reply['from'] === target && reply['t'] === t &&
      t > q.originalAck && t < deadline, 'unsupported-query-reply');
    const distance = reply['rd'];
    check(distance === 'unreachable' || integer(distance), 'invalid-reply-distance');
    events.push({ type: 'reply.received', t, from: target, rd: distance, pending: [] });
    if (distance === 'unreachable') {
      result = 'withdrawn';
      route = { route: result, fd: null, pending: [], via: null, installed: [] };
      events.push({ type: 'route.withdrawn', t, reason: 'all-replied-no-path' });
    } else {
      result = 'passive-after-reply';
      const cost = distance + link;
      route = { route: 'passive', fd: cost, pending: [], via: target, installed: [target] };
      events.push({ type: 'route.passive', t, via: target, cd: cost, fd: cost, queriesComplete: true });
    }
  } else {
    if (t >= deadline) events.push({ type: 'active.limit', t: deadline, pending, reply: false, siaReply: false });
    if (t > deadline) {
      result = 'sia';
      route['diagnosis'] = result;
      events.push({ type: 'route.sia', t, name, at: observer, awaiting: target, route: 'active' });
    }
  }
  if (action.type === 'validate-pass') return observe([],{});
  check(keys(action.prediction,'state','via'));
  const { state, via } = action.prediction;
  check(queryStates.includes(state) && (via === null || peers.some(p => via === p || via === pass.interfaces[p].peer)));
  const errors: string[] = [];
  if (state === 'passive-without-query') errors.push('query-required-before-using-' + target);
  else if (state === 'passive-after-ack') errors.push('ack-does-not-resolve-query');
  else if (state !== result) errors.push('incorrect-route-state');
  else if (result === 'passive-after-reply' ? via !== target && via !== pass.interfaces[target].peer : via !== null) {
    errors.push('incorrect-next-hop');
  }
  return grade(events,errors,{ t, ...route });
}

function network(text: string) {
  const prefix = parseIpv4Prefix(text,'network','author');
  check(prefix.outcome === 'accepted','invalid-summary-prefix');
  return prefix;
}

// One advertisement toward both spokes. Keep the surviving more-specific
// in H's local table. Nothing covered by this summary is advertised separately.
function hubTable(routes: readonly Route[], summary: string | null) {
  const aggregate = network(hub.target.aggregate);
  const entries = routes.map(route => ({ route, block: network(route.prefix) }));
  const components = entries.filter(({ block }) => block.length > aggregate.length &&
    ipv4Contains(aggregate,block.first) && ipv4Contains(aggregate,block.last));
  const discard = summary && components.length ? { prefix: summary, via: hub.target.discard } : null;
  if (discard) entries.push({ route: discard, block: aggregate });
  entries.sort((a,b) => b.block.length - a.block.length);
  const advertised = discard ? [discard.prefix] : components.map(c => c.route.prefix);
  const lookups: Lookup[] = hub.probes.map(to => {
    const address = parseIpv4Address(to,'author');
    check(address.outcome === 'accepted');
    const selected = entries.find(e => ipv4Contains(e.block,address.value));
    check(selected);
    const { prefix: match, via } = selected.route;
    return { to, match, via, ...(selected.route === discard && { reason: 'aggregate-hole' as const }) };
  });
  return { advertised, discard, routes: entries.map(e => e.route), lookups };
}

function hubTrial(initial: Fields, action: EigrpAction) {
  const accord = initial['accord'];
  check(keys(initial,'accord','proof') && (accord === 'DUAL' || accord === 'Link-State') &&
    equal(initial['proof'],hubStart(accord).proof), 'detour-required');
  check(action.type === 'test-boundary' || (action.type === 'inspect-assignment' && keys(action,'type')));
  const assignment = 'spoke-stubs-and-summary';
  const untouched = { proposal: null, configuration: 'unchanged', queries: [] };
  if (accord === 'Link-State') {
    return observe([{ type: 'assignment.closed', reason: accord, assignment }],untouched,['detour','O11']);
  }
  if (action.type === 'inspect-assignment') return observe([{ type: 'assignment.open', assignment }],untouched,['detour']);
  check(keys(action,'type','configure','retest') && keys(action.configure,'stubConnected','hubSummary') &&
    equal(action.retest,retest), 'incomplete-boundary-trial');
  const { stubConnected, hubSummary } = action.configure;
  check(list(stubConnected,2) && stubConnected.every(s => spokes.includes(s)) &&
    new Set(stubConnected).size === stubConnected.length, 'invalid-spoke-proposal');
  const summary = hubSummary === null ? null : network(hubSummary).network;
  check(summary === null || summary === hub.target.aggregate, 'unsupported-summary');
  const { initial: { connectedSpokes, routes }, target, fault: { from, prefix, rd } } = hub;
  const before = hubTable(routes,summary);
  const after = hubTable(routes.filter(r => r.prefix !== prefix || r.via !== from),summary);
  // Hearing a stub notification excludes a peer. A summary by itself
  // changes advertisements but has no bearing on this query set.
  const stubPeers = connectedSpokes.filter(p => stubConnected.includes(p));
  const queried = connectedSpokes.filter(p => !stubPeers.includes(p));
  const events: EigrpEvent[] = [
    { type: 'hub.peer-notifications', role: target.spokeRole, receivedFrom: stubPeers },
    { type: 'hub.summary-table', advertisedToBoth: before.advertised, localDiscard: before.discard },
    { type: 'hub.query-received', from, prefix, rd },
    { type: 'hub.scope', suppressed: stubPeers, queried, reason: 'recognized-stub-peers-excluded' },
  ];
  for (const to of queried) events.push({ type: 'hub.query-sent', to, prefix });
  for (const peer of queried) events.push({ type: 'hub.reply-received', from: peer, prefix, rd: 'unreachable' });
  events.push({ type: 'hub.reply-sent', to: from, prefix, rd: 'unreachable', pending: [] },
    { type: 'hub.table', advertisedToBoth: after.advertised, routes: after.routes },
    { type: 'hub.lookups', rows: after.lookups });
  const errors: string[] = [];
  if (queried.length) errors.push(stubPeers.length ? 'unstubbed-' + queried[0] + '-queried' :
    summary ? 'summary-does-not-signal-stub-status' : 'spokes-queried');
  if (!summary) errors.push('no-summary','aggregate-absent-default-selected');
  else check(after.discard && after.lookups.some(l => l.reason === 'aggregate-hole'), 'missing-summary-discard');
  return grade(events,errors,{ stubPeers, advertisedToBoth: after.advertised, routes: after.routes, pending: [] },
    errors.length ? ['detour'] : ['detour','boundary','O11'], true);
}

function metricTrial(initial: Fields, action: EigrpAction) {
  check(equal(initial['proof'],[]));
  if (action.type === 'validate-metric') {
    check(keys(action,'type'));
    if (keys(initial,'proof')) return observe([],{});
    check(keys(initial,'proof','requestedCalculation') && initial['requestedCalculation'] === 'wide');
    throw new Unsupported('wide-arithmetic-out-of-profile');
  }
  check(keys(initial,'proof'));
  const modes: EigrpEvent = { type: 'modes.compared', classic: { bits: 32 },
    wide: { bits: 64, requires: 'named-mode', ribScaling: true, calculation: 'out-of-scope' } };
  if (action.type === 'read-widths' && keys(action,'type')) return observe([modes],{ metric: null });
  check(action.type === 'calculate-classic' && keys(action,'type','submitted') && record(action.submitted));
  const { path, scale } = metric;
  const minKbps = Math.min(...path.map(hop => hop.kbps));
  const sumUs = path.reduce((delay,hop) => delay + hop.delayUs,0);
  // Default K1 = K3 = 1. This example has no fractional terms.
  const inverseBandwidth = 10_000_000 / minKbps, ticks10Us = sumUs / 10;
  check(integer(inverseBandwidth) && integer(ticks10Us));
  const scaledBandwidth = scale * inverseBandwidth, scaledDelay = scale * ticks10Us;
  const answer = { value: scaledBandwidth + scaledDelay, unit: metric.mode };
  const errors: string[] = [], { submitted } = action;
  if ('value' in submitted) {
    const ticks = Object.hasOwn(submitted,'ticks10Us'), bandwidth = Object.hasOwn(submitted,'minKbps');
    check(keys(submitted,'unit','value',...ticks ? ['ticks10Us'] : [],...bandwidth ? ['minKbps'] : []) &&
      integer(submitted.value) && (submitted.unit === 'classic' || submitted.unit === 'wide'));
    if (ticks) {
      check(integer(submitted.ticks10Us));
      if (submitted.ticks10Us !== ticks10Us) errors.push('convert-microseconds-to-ten-microsecond-ticks');
    }
    if (bandwidth) {
      check(integer(submitted.minKbps,1));
      if (submitted.minKbps !== minKbps) errors.push('use-decimal-kilobits-per-second');
    }
    if (submitted.unit === 'wide') errors.push('classic-result-mislabeled-wide');
    if (!errors.length && submitted.value !== answer.value) errors.push('incorrect-classic-metric');
  } else {
    check(keys(submitted,'unit','scaledBandwidth','scaledDelay') && submitted.unit === 'classic' &&
      integer(submitted.scaledBandwidth) && integer(submitted.scaledDelay));
    if (submitted.scaledBandwidth !== scaledBandwidth || submitted.scaledDelay !== scaledDelay) {
      errors.push('incorrect-scaled-terms');
    }
  }
  return grade([
    { type: 'path.measured', minKbps, sumUs, ticks10Us },
    { type: 'terms.scaled', inverseBandwidth, scale, scaledBandwidth, scaledDelay },
    { type: 'classic.shown', ...answer }, modes,
  ],errors,{ metric: answer });
}

/** A lab residual belongs only to this trace. It cannot sign an accord,
 * confer a journal observation or modify a save. */
export function runEigrpTrial(profile: EigrpProfile, initial: unknown, action: EigrpAction): EigrpResult {
  try {
    check(record(initial) && record(action) && Object.hasOwn(action,'type'));
    switch (profile) {
      case 'pass':
        if (action.type === 'step-query' || (action.type === 'validate-pass' && 'remove' in action)) {
          return freeze(queryTrial(initial,action));
        }
        return freeze(detourTrial(initial,action));
      case 'metric': return freeze(metricTrial(initial,action));
      case 'hub': return freeze(hubTrial(initial,action));
      default: throw new Unsupported('unknown-profile');
    }
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    return refusal(error.message);
  }
}

/** Untimed playback of a proposed trial. The check and final state are
 * withheld until the host evaluates the complete submission. */
export function stepEigrpTrial(profile: EigrpProfile, initial: unknown, action: EigrpAction, count: number): EigrpResult {
  const trace = runEigrpTrial(profile,initial,action);
  if (trace.outcome === 'authoring-error') return trace;
  const length = trace.events.length - (trace.outcome === 'observed' ? 0 : 1);
  if (!integer(count,0,length)) return refusal('invalid-step-count');
  return freeze(observe(trace.events.slice(0,count),{ finished: count === length }));
}

/** Re-evaluate the main detour and, on DUAL, the actual boundary proposal.
 * Only these fixed exercises can yield fields for O11. The host supplies
 * the current signed option and owns freshness and evidence submission. */
export function replayPass(accord: Accord, answers: PassAnswers) {
  const valid = (keys(answers,'detour') || keys(answers,'detour','boundary')) &&
    answers.detour?.type === 'predict-detour';
  const detour = valid ? runEigrpTrial('pass',passStart(accord),answers.detour) : refusal('invalid-detour');
  const boundary = detour.outcome === 'accepted' && Object.hasOwn(answers,'boundary')
    ? runEigrpTrial('hub',hubStart(accord),answers.boundary!) : null;
  const report = { detour, boundary };
  const incomplete = { ...report, fields: null, stub: null };
  if (detour.outcome !== 'accepted') return freeze(incomplete);
  const topology = detour.events.find(e => e.type === 'topology.compared')!;
  const sharing = detour.events.find(e => e.type === 'sharing.trial')!;
  const change = detour.events.find(e => e.type === 'successor.changed')!;
  const fields = { fd: topology.fd, feasible: topology.rows.find(r => r.role === 'feasible-backup')!.via,
    excluded: topology.rows.find(r => !r.passes)!.via, variance2: sharing.installed,
    afterLoss: change.via, queries: change.queries };
  if (accord === 'Link-State') return freeze(boundary ? incomplete : { ...report, fields, stub: null });
  if (boundary?.outcome !== 'accepted') return freeze(incomplete);
  const scope = boundary.events.find(e => e.type === 'hub.scope')!;
  const table = boundary.events.find(e => e.type === 'hub.table')!;
  const probes = boundary.events.find(e => e.type === 'hub.lookups')!;
  const stub = { spokes: scope.suppressed, summary: table.advertisedToBoth[0]!,
    gap: probes.rows.find(row => row.reason === 'aggregate-hole')!.via,
    queriesToStubs: scope.queried.filter(peer => scope.suppressed.includes(peer)) };
  return freeze({ ...report, fields, stub });
}
