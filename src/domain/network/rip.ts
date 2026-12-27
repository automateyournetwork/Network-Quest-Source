// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { formatIpv4Address, ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';

// NW07 and NW08 v1. IPv4, default VRF, UDP 520. Clock values are virtual seconds.
// Schedules are deterministic. The two exercises have separate starting tables.
export const ripTimers = Object.freeze({ periodic: 30, timeout: 180, garbage: 120, trigger: 2 });
const { periodic, timeout, garbage, trigger } = ripTimers;
const infinity = 16;
const broadcast = '255.255.255.255', multicast = '224.0.0.9';
const transport = { udpSource: 520, udpDestination: 520, broadcast } as const;
export const ripTransport = freeze({
  creek: { ...transport, protocol: 'RIPv1', carriesMask: false,
    topology: { AB: '198.51.100.0/24', BC: '203.0.113.0/24', N: '192.0.2.0/24', owner: 'C', edge: 'C-N',
      interfaceByDirection: { AB: '198.51.100.1', BA: '198.51.100.2', BC: '203.0.113.1', CB: '203.0.113.2' } } },
  villages: { ...transport, nativeV2: multicast, transit: '10.0.0.0/30', splitHorizonOnTransit: false,
    transitAddress: { L: '10.0.0.1', R: '10.0.0.2' }, majorBoundary: ['172.16.0.0/16', '10.0.0.0/8'] },
} as const);
const boundary = { lastFinite: infinity - 1, infinity, usableAtInfinity: false };
const distance = (advertised: number) => Math.min(infinity, advertised + 1);

export type RipProfile = 'creek' | 'silence' | 'links' | 'villages' | 'fallback' | 'summy' | 'fork';
export type Horizon = 'off' | 'omit' | 'poison-reverse';
export type MaskEdit = 'v2' | 'no-auto' | 'match-LR';
type Inspection = { type: 'inspect'; through?: number; edits?: readonly MaskEdit[] };
type Mark = string | { round: number; direction: string; metric: number | null };
type Limits = { lastFinite: number; infinity: number; usableAtInfinity: boolean };
type Count = Limits & { type: 'step'; firstInvalidAfterCount: string };
type Remedy = Limits & { type: 'stop-loop'; handling: Horizon; reverse: Mark; breaking: Mark };
type Repair = { type: 'repair-and-retest'; identify: string; diagnosis: string;
  edits: readonly MaskEdit[]; check: readonly string[] };
type Prediction = { type: 'predict' } & (
  | { field: 'v2-destination' | 'LR-refusal' | 'unreachable-village'; value: string }
  | { field: 'bidirectional' | 'host-facing-output'; value: boolean }
  | { field: 'R-export' | 'passive-R-export'; value: readonly string[] });
export type RipAction = Inspection | Count | Remedy | Repair | Prediction
  | { type: 'predict-expiry'; unusableAt: number; absentAt: number }
  | { type: 'choose-path'; via: string; basis: string };

type Fields = Record<string, unknown>;
export type RipEvent = Readonly<{ type: string; t: number } & Fields>;
export interface RipResult {
  readonly outcome: 'authoring-error' | 'observed' | 'accepted' | 'rejected';
  readonly reason?: string;
  readonly events: readonly RipEvent[];
  readonly residual: Readonly<Fields & { proof: Readonly<Fields & { objective: 'spec007:O07' | 'spec007:O08' }> | null;
    learnerFailure: boolean; repairContent: boolean; retry: boolean; saveWrites: 0 }>;
}

class Unsupported extends Error {}
function requireModel(ok: unknown, reason = 'outside-rip-profile'): asserts ok {
  if (!ok) throw new Unsupported(reason);
}
function object(v: unknown): v is Fields {
  return !!v && typeof v === 'object' && !Array.isArray(v) &&
    (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
}
const integer = (v: unknown, max = Number.MAX_SAFE_INTEGER, min = 0): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && min <= v && v <= max;
const keys = (v: object, ...names: string[]) =>
  Object.keys(v).length === names.length && names.every(k => Object.hasOwn(v, k));
function list(v: unknown, max: number): v is unknown[] {
  return Array.isArray(v) && v.length <= max && Object.keys(v).length === v.length &&
    Array.from(v.keys()).every(i => Object.hasOwn(v, i));
}
// Compare a JSON input against a closed, bounded profile, independent of member order.
function same(v: unknown, profile: unknown): boolean {
  if (Array.isArray(profile)) return list(v, profile.length) && v.length === profile.length &&
    profile.every((item, i) => same(v[i], item));
  if (object(profile)) return object(v) && keys(v, ...Object.keys(profile)) &&
    Object.entries(profile).every(([key, value]) => same(v[key], value));
  return v === profile;
}
function freeze<T>(v: T): T {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    for (const child of Object.values(v)) freeze(child);
    Object.freeze(v);
  }
  return v;
}
function card(t: number, observer: string, row: unknown) {
  return { type: 'card.read', command: 'show ip rip database', t, observer, row, family: 'ipv4', vrf: 'default' };
}
function finish(events: RipEvent[], fields: Fields, outcome: 'observed' | 'accepted' | 'rejected',
  reason?: string, proof: RipResult['residual']['proof'] = null): RipResult {
  const retry = outcome === 'rejected';
  return { events, outcome, ...(retry ? { reason: reason! } : {}), residual: {
    ...fields, proof: outcome === 'accepted' ? proof : null, retry, saveWrites: 0, learnerFailure: retry, repairContent: false,
  } };
}
function grade(events: RipEvent[], fields: Fields, accepted: boolean, reason: string,
  proof?: RipResult['residual']['proof']) {
  return finish(events, fields, accepted ? 'accepted' : 'rejected', reason, proof);
}

type Router = 'A' | 'B' | 'C';
const sourceAddress = ripTransport.creek.topology.interfaceByDirection;
type Link = keyof typeof sourceAddress;
export type CreekRow = readonly [metric: number, via: Router | 'connected', address: string | null,
  timeoutAt: number | null, deleteAt: number | null];
type Table = Record<Router, CreekRow>;
export interface CreekMessage {
  id: string; direction: Link; mode: 'advertise' | 'route-poison' | 'omit' | 'poison-reverse';
  sent: number | null; candidate: number | null; result: string; receiver: CreekRow; trigger: string | number | null;
}

function learned(direction: Link, metric: number, t: number): CreekRow {
  return [metric, direction[0] as Router, sourceAddress[direction], t + timeout, null];
}
function invalidate(row: CreekRow, t: number): CreekRow {
  return [infinity, row[1], row[2], null, t + garbage];
}
export function creekStart(horizon: Horizon = 'off', firstTriggerAt: 0 | 2 = 2) {
  const periodicAt = 1;
  const last = periodicAt - periodic;
  const initialTable: Table = { A: learned('BA', 3, last), B: learned('CB', 2, last),
    C: [1, 'connected', null, null, null] };
  return { t: 0, loss: ripTransport.creek.topology.edge, horizon, firstTriggerAt, lastRefreshAt: { A: last, B: last }, periodicAt,
    order: ['BC', 'BA', 'AB', 'CB'] as Link[], stopAt: periodicAt + periodic, initialTable };
}

function exchange(table: Table, direction: Link, horizon: Horizon, t: number, round: number): CreekMessage {
  const from = direction[0] as Router, to = direction[1] as Router;
  const [metric, via] = table[from], current = table[to];
  const mode = via === to && horizon !== 'off' ? horizon : metric === infinity ? 'route-poison' : 'advertise';
  const sent = mode === 'omit' ? null : mode === 'poison-reverse' ? infinity : metric;
  const candidate = sent === null ? null : distance(sent);
  let result: string;
  if (candidate === null) result = 'no-entry-sent';
  else if (candidate === infinity && current[0] === infinity) result = 'keep-deletion-deadline';
  else if (from !== current[1] && candidate >= current[0]) result = 'ignore-other-hop';
  else if (candidate === infinity) {
    table[to] = invalidate(current, t);
    result = 'invalidate';
  } else {
    table[to] = learned(direction, candidate, t);
    result = candidate === current[0] ? 'refresh' : current[0] === infinity ? 'replace-invalid' : 'update-current-hop';
  }
  return { id: 'r' + round + '.' + direction, direction, mode, sent, candidate, result,
    receiver: table[to], trigger: null };
}

function creekTrace(start: ReturnType<typeof creekStart>, through: number) {
  const table = { ...start.initialTable, C: invalidate(start.initialTable.C, 0) };
  const fast = start.firstTriggerAt === 0;
  let nextPeriodic = start.periodicAt;
  const pending = new Map<Router, number>();
  if (fast) pending.set('C', 0);
  const events: RipEvent[] = [{ type: 'network.lost', t: 0, edge: start.loss, table: { ...table },
    trigger: fast ? 'send-now' : 'coalesced-into-periodic-' + nextPeriodic }];
  const history: CreekMessage[] = [];
  while (true) {
    const t = Math.min(nextPeriodic, ...pending.values());
    if (t > through) break;
    const regular = t === nextPeriodic;
    if (regular) nextPeriodic += periodic;
    const order = start.order.filter(d => regular || pending.get(d[0] as Router) === t);
    for (const d of order) pending.delete(d[0] as Router);
    const round = t === 0 ? 0 : 1 + (t - start.periodicAt) / trigger;
    const messages = order.map((direction, i) => {
      const to = direction[1] as Router;
      const previous = table[to][0];
      const message = exchange(table, direction, start.horizon, t, round);
      // The remaining send in this round already sees the new table.
      // A trigger schedules an output, never a precomputed packet.
      if (previous !== table[to][0]) {
        if (order.slice(i + 1).some(d => d[0] === to)) message.trigger = 'coalesced-into-current-periodic';
        else if (nextPeriodic <= t + trigger) message.trigger = 'coalesced-into-periodic-' + nextPeriodic;
        else {
          message.trigger = t + trigger;
          pending.set(to, message.trigger);
        }
      }
      return message;
    });
    events.push({ type: regular ? 'round.periodic' : 'round.triggered', t, round, messages, table: { ...table } });
    history.push(...messages);
  }
  const pendingTriggers = Array.from(pending, ([router, at]) => ({ router, at }));
  return { events, history, residual: { t: through, table, networkReachable: false, pendingTriggers, nextPeriodic } };
}

function marked(mark: Mark, message: CreekMessage) {
  if (typeof mark === 'string') return mark === message.id;
  requireModel(object(mark) && keys(mark, 'round', 'direction', 'metric') && integer(mark.round) &&
    typeof mark.direction === 'string' && (mark.metric === null || integer(mark.metric)));
  return 'r' + mark.round + '.' + mark.direction === message.id && mark.metric === message.sent;
}

function creek(input: Fields, action: RipAction) {
  const { horizon, firstTriggerAt, order, initialTable } = input;
  requireModel(Array.isArray(order), 'missing-order');
  requireModel(object(initialTable) && ['A', 'B', 'C'].every(k => {
    const row = initialTable[k];
    return Array.isArray(row) && integer(row[0], infinity, 1);
  }), 'missing-metric');
  requireModel((horizon === 'off' || horizon === 'omit' || horizon === 'poison-reverse') &&
    (firstTriggerAt === 2 || firstTriggerAt === 0 && horizon === 'off'));
  const start = creekStart(horizon, firstTriggerAt);
  requireModel(same(input, start));
  const t = action.type === 'inspect' ? action.through ?? start.stopAt : start.stopAt;
  const { events, history, residual } = creekTrace(start, t);
  if (action.type === 'inspect') {
    for (const router of ['A', 'B', 'C'] as const) events.push(card(t, router, residual.table[router]));
    return finish(events, residual, 'observed');
  }
  requireModel(action.type === 'step' || action.type === 'stop-loop');
  requireModel(integer(action.lastFinite) && integer(action.infinity) && typeof action.usableAtInfinity === 'boolean');
  const limits = action.lastFinite === boundary.lastFinite && action.infinity === infinity && !action.usableAtInfinity;
  if (action.type === 'step') {
    requireModel(keys(action, 'type', 'firstInvalidAfterCount', ...Object.keys(boundary)) &&
      typeof action.firstInvalidAfterCount === 'string');
    const first = history.find(m => m.result === 'invalidate' && m.sent === boundary.lastFinite);
    requireModel(first);
    const correct = { firstInvalidAfterCount: first.id, ...boundary };
    const accepted = limits && action.firstInvalidAfterCount === first.id;
    events.push({ type: 'answer.checked', t, correct, accepted });
    return grade(events, residual, accepted, limits ? 'first-capped-update' : 'sixteen-unreachable');
  }
  requireModel(keys(action, 'type', 'reverse', 'handling', 'breaking', ...Object.keys(boundary)) &&
    ['off', 'omit', 'poison-reverse'].includes(action.handling));
  const reverse = history.find(m => m.direction === 'BC' && (m.mode === 'omit' || m.mode === 'poison-reverse'));
  const breaking = history.find(m => m.direction === 'CB' && m.mode === 'route-poison' && m.result === 'invalidate');
  requireModel(reverse && breaking);
  const prevention = marked(action.reverse, reverse) && action.handling === reverse.mode;
  const withdrawal = marked(action.breaking, breaking);
  const accepted = prevention && withdrawal && limits;
  const correct = { reverse: reverse.id, handling: reverse.mode, breaking: breaking.id, breakMetric: breaking.sent, ...boundary };
  events.push({ type: 'answer.checked', t, correct, accepted });
  return grade(events, residual, accepted, !limits ? 'sixteen-unreachable' :
    !prevention && reverse.sent === null ? 'omission-has-no-metric' : 'reverse-does-not-withdraw-at-B',
    { objective: 'spec007:O07', ...correct });
}

export function silenceStart() {
  return { t: 0, finalRefresh: { direction: 'BA', metric: 2 }, nextPeriodic: periodic, stopAt: timeout + garbage + periodic };
}

function silence(input: Fields, action: RipAction) {
  const start = silenceStart();
  requireModel(same(input, start));
  requireModel(action.type === 'inspect' || (action.type === 'predict-expiry' &&
    keys(action, 'type', 'unusableAt', 'absentAt') && integer(action.unusableAt) && integer(action.absentAt)));
  const end = action.type === 'inspect' ? action.through ?? start.stopAt : start.stopAt;
  const expiry = start.t + timeout, removal = expiry + garbage;
  let route: CreekRow | null = learned('BA', distance(start.finalRefresh.metric), start.t);
  const row = () => route && { metric: route[0], via: route[2], timeoutAt: route[3], deleteAt: route[4] };
  const events: RipEvent[] = [];
  let nextPeriodic = start.nextPeriodic;
  for (let t = 0; t <= end; t++) {
    if (t !== 0 && t !== nextPeriodic && t !== expiry - 1 && t !== removal - 1) continue;
    let type = t === 0 ? 'refresh.final' : 'clock.sample';
    // Timer edges precede the periodic output at the same instant.
    if (t === route?.[3]) {
      route = invalidate(route, t);
      type = 'route.timeout';
    } else if (t === route?.[4]) {
      route = null;
      type = 'route.deleted';
    }
    events.push({ type, t, row: row(), usable: !!route && route[0] < infinity });
    if (t === nextPeriodic) {
      events.push({ type: 'periodic.AB', t, metrics: route ? [route[0]] : [] });
      nextPeriodic += periodic;
    }
  }
  const residual = { t: end, row: row(), pendingTriggers: [], nextPeriodic };
  return action.type === 'inspect' ? finish(events, residual, 'observed') :
    grade(events, residual, action.unusableAt === expiry && action.absentAt === removal, 'poison-retained-for-120');
}

export function linksStart() {
  return { t: 0, B: null, offers: [
    { direction: 'AB', metric: 3, Mbps: 10000 }, { direction: 'CB', metric: 1, Mbps: 10 },
  ], stopAt: 0 };
}

function links(input: Fields, action: RipAction) {
  const { offers } = input;
  requireModel(keys(input, 't', 'B', 'offers', 'stopAt') && input['t'] === 0 && input['B'] === null &&
    input['stopAt'] === 0 && list(offers, 2) && offers.length === 2);
  requireModel(action.type === 'inspect' || (action.type === 'choose-path' && keys(action, 'type', 'via', 'basis') &&
    typeof action.via === 'string' && typeof action.basis === 'string'));
  const events: RipEvent[] = [];
  const seen = new Set<Link>();
  let best: CreekRow | undefined;
  for (const offer of offers) {
    requireModel(object(offer) && keys(offer, 'direction', 'metric', 'Mbps'));
    const { direction, metric, Mbps } = offer;
    requireModel((direction === 'AB' || direction === 'CB') && !seen.has(direction) &&
      integer(metric, infinity, 1) && integer(Mbps, Number.MAX_SAFE_INTEGER, 1));
    seen.add(direction);
    const candidate = distance(metric);
    const install = candidate < (best?.[0] ?? infinity);
    const type = !install ? 'candidate.ignored' : best ? 'candidate.replaced' : 'candidate.installed';
    if (install) best = learned(direction, candidate, 0);
    events.push({ type, t: 0, metric: candidate, via: sourceAddress[direction] });
  }
  requireModel(best);
  const residual = { t: 0, metric: best[0], via: best[2], timeoutAt: best[3], pendingTriggerAt: trigger };
  return action.type === 'inspect' ? finish(events, residual, 'observed') :
    grade(events, residual, action.via === best[1] && action.basis === 'hops', 'unit-hop-cost');
}

// Missing Masks. Each sample starts with healthy, connected LANs and one
// simultaneous advertisement from each edge. There is no learned default.
type Edge = 'L' | 'R';
type Version = 1 | 2;
type Summary = 'none' | 'auto' | 'manual-R';
interface Settings {
  version: Version; summary: Summary | 'classful'; passiveHost: boolean;
  receiveOnly: Record<Edge, Version>; compatibility: boolean;
  match?: { LR: boolean; RL: boolean };
}
const edges = ['L', 'R'] as const;
const transit = ripTransport.villages.transitAddress;
const lan = { L: ['172.16.1.0/24'], R: ['172.16.2.0/24'] };
const villageMajor = ripTransport.villages.majorBoundary[0];

function v2(summary: Summary = 'none'): Required<Settings> {
  return { version: 2, summary, passiveHost: true, receiveOnly: { L: 2, R: 2 },
    compatibility: false, match: { LR: true, RL: true } };
}
function v1(summary: 'classful' | 'auto'): Settings {
  return { version: 1, summary, passiveHost: true, receiveOnly: { L: 1, R: 1 }, compatibility: false };
}

export function villagesStart(stopAt: 60 | 90 = 60) {
  const stagedV2Comparison = { LR: false, RL: true };
  const trials: Settings[] = [v1('classful'), v2('auto'), { ...v2(), match: { ...stagedV2Comparison } }];
  return { t: 0, boundary: true, trials, coldAt: [0, periodic, 2 * periodic], stopAt, panel: v1('auto'), stagedV2Comparison };
}
export function maskStation(summary: Summary = 'none') {
  return { t: 0, boundary: true, config: v2(summary), coldAt: [periodic], stopAt: periodic };
}
function block(prefix: string) {
  const parsed = parseIpv4Prefix(prefix, 'network', 'author');
  requireModel(parsed.outcome === 'accepted');
  return parsed;
}
function host(prefix: string) {
  return formatIpv4Address(block(prefix).first + 10)!;
}
const leftHost = host(lan.L[0]!), rightHost = host(lan.R[0]!);

export function forkStart(left: Edge = 'L', right: Edge = 'L') {
  return { t: 0, boundary: true, stopAt: periodic, coldAt: [periodic], config: {
    version: 2, summary: 'auto', match: { LM: true, RM: true }, receiveOnly: { M: 2 },
    compatibility: false, passiveHost: true,
  }, selected: { [leftHost]: left, [rightHost]: right } };
}

function stationSettings(profile: 'villages' | 'summy' | 'fallback', input: Fields): Settings {
  const config = input['config'];
  requireModel(object(config));
  const { version, summary, passiveHost, compatibility, receiveOnly, match } = config;
  requireModel(summary !== undefined, 'unspecified-summary');
  requireModel(object(match) && keys(match, 'LR', 'RL'), 'missing-comparison');
  requireModel(typeof match['LR'] === 'boolean' && typeof match['RL'] === 'boolean', 'nonboolean-comparison');
  requireModel(version === 2 && (summary === 'none' || summary === 'auto' || summary === 'manual-R' && profile === 'summy') &&
    typeof passiveHost === 'boolean' && typeof compatibility === 'boolean' && object(receiveOnly));
  const { L, R } = receiveOnly;
  requireModel((L === 1 || L === 2) && (R === 1 || R === 2));
  const settings = { version, summary, passiveHost, compatibility, receiveOnly: { L, R },
    match: { LR: match['LR'], RL: match['RL'] } } satisfies Settings;
  requireModel(same(input, { ...maskStation(), config: settings }));
  return settings;
}

function advertisements(networks: string[], summary: Settings['summary'], edge: Edge, version: Version) {
  let prefixes = networks;
  if (version === 1 || summary === 'auto') prefixes = [villageMajor];
  else if (summary === 'manual-R' && edge === 'R') {
    const a = block(networks[0]!), b = block(networks[1]!);
    const length = Math.clz32(a.first ^ b.first);
    const aggregate = block(a.address + '/' + length);
    requireModel(a.last + 1 === b.first && b.last === aggregate.last);
    prefixes = [aggregate.network];
  }
  return prefixes.map(prefix => {
    const { address, mask } = block(prefix);
    return { address, metric: 1, ...(version === 2 ? { mask, nextHop: '0.0.0.0', tag: 0 } : {}) };
  });
}

type Entry = ReturnType<typeof advertisements>[number];
function decode(entry: Entry) {
  // The v1 board crosses the authored class B / class A boundary.
  return block(entry.address + '/' + (entry.mask ?? block(villageMajor).length)).network;
}

interface Path { via: string; metric: number; timeoutAt: number }
type Learned = Path & { prefix: string };
function lookup(networks: string[], learned: Learned[], destination: string) {
  const address = parseIpv4Address(destination, 'author');
  requireModel(address.outcome === 'accepted');
  const candidates = [...networks.map(prefix => ({ prefix, via: null })), ...learned]
    .map(r => ({ prefix: block(r.prefix), via: r.via }))
    .filter(r => ipv4Contains(r.prefix, address.value));
  return candidates.sort((a, b) => b.prefix.length - a.prefix.length)[0];
}

function walk(t: number, start: Edge, source: string, destination: string,
  networks: Record<Edge, string[]>, learned: Record<Edge, Learned[]>) {
  const routers: Edge[] = [], selected: string[] = [];
  let current = start, delivered = false;
  while (!routers.includes(current)) {
    routers.push(current);
    const route = lookup(networks[current], learned[current], destination);
    if (!route) break;
    selected.push(route.prefix.network);
    if (route.via === null) {
      delivered = true;
      break;
    }
    const next = edges.find(edge => transit[edge] === route.via);
    requireModel(next);
    current = next;
  }
  return { type: 'route.walk', t, source, destination, routers, selected, delivered, reason: delivered ? null : 'no-usable-route' };
}

function board(events: RipEvent[], profile: 'villages' | 'summy' | 'fallback', config: Settings, t: number) {
  const networks = profile === 'summy' ? { ...lan, R: [...lan.R, '172.16.3.0/24'] } : lan;
  const learned: Record<Edge, Learned[]> = { L: [], R: [] };
  const { version, summary, compatibility } = config;
  const destination = version === 1 || compatibility ? broadcast : multicast;
  events.push({ type: 'board.cold', t, config });
  const received = edges.map(from => {
    const observer = from === 'L' ? 'R' : 'L';
    const direction = from === 'L' ? 'LR' : 'RL';
    const source = transit[from], update = 't' + t + '.' + direction;
    const entries = advertisements(networks[from], summary, from, version);
    events.push({ type: 'update.sent', t, id: update, direction, version, source, destination, entries });
    const prefixes = entries.map(decode);
    // The own-major import filter is specific to these boards. The
    // fallback station admits the same summary for a controlled comparison.
    const reason = config.receiveOnly[observer] !== version ? 'version-disabled' :
      version === 2 && !config.match?.[direction] ? 'authentication-mismatch' :
      prefixes.includes(villageMajor) && profile !== 'fallback' ? 'own-major-filter' : null;
    if (!reason) learned[observer] = entries.map((entry, i) => ({
      prefix: prefixes[i]!, metric: distance(entry.metric), via: source, timeoutAt: t + timeout,
    }));
    events.push({ type: reason ? 'update.refused' : 'update.installed', observer, update, t, reason, learned: learned[observer] });
    return { observer, update, reason, prefixes };
  });
  for (const observer of edges) {
    for (const prefix of networks[observer]) events.push({ type: config.passiveHost ? 'host.silent' : 'host.output-enabled',
      t, observer, interface: prefix, connected: true });
  }
  const walks = networks.R.flatMap(prefix => [
    walk(t, 'L', leftHost, host(prefix), networks, learned), walk(t, 'R', host(prefix), leftHost, networks, learned),
  ]);
  events.push(...walks);
  const delivered = walks.map(w => w.delivered);
  return { received, destination, residual: { t, config, learned, delivered, bidirectional: delivered.every(Boolean),
    connectedUnchanged: true } };
}

function inspectBoard(events: RipEvent[], sample: ReturnType<typeof board>, t: number) {
  const { learned } = sample.residual;
  for (const e of edges) events.push(card(t, e, learned[e]));
  return finish(events, { ...sample.residual, t }, 'observed');
}

function predict(events: RipEvent[], fields: { t: number } & Fields, action: Prediction,
  correct: string | boolean | string[], reason: string) {
  requireModel(keys(action, 'type', 'field', 'value'));
  const value = action.value;
  let accepted: boolean;
  if (Array.isArray(correct)) {
    requireModel(list(value, 16) && value.every(v => typeof v === 'string'));
    accepted = value.length === correct.length && correct.every(p => value.includes(p));
  } else {
    requireModel(typeof value === typeof correct);
    accepted = value === correct;
  }
  events.push({ type: 'answer.checked', t: fields.t, correct, accepted });
  return grade(events, fields, accepted, reason);
}

function station(profile: 'villages' | 'fallback' | 'summy', input: Fields, action: RipAction) {
  const config = stationSettings(profile, input);
  const events: RipEvent[] = [];
  const sample = board(events, profile, config, periodic);
  if (action.type === 'inspect') {
    requireModel(action.through === undefined || action.through === periodic);
    return inspectBoard(events, sample, periodic);
  }
  requireModel(action.type === 'predict');
  const { received, destination, residual } = sample;
  let correct: string | boolean | string[];
  switch (action.field) {
    case 'v2-destination': correct = destination; break;
    case 'LR-refusal': correct = received[0]!.reason ?? 'none'; break;
    case 'bidirectional': correct = residual.bidirectional; break;
    case 'host-facing-output': correct = !config.passiveHost; break;
    case 'passive-R-export':
    case 'R-export':
      requireModel(action.field !== 'passive-R-export' || config.passiveHost);
      correct = received[1]!.prefixes;
      break;
    default: throw new Unsupported('unsupported-prediction');
  }
  return predict(events, residual, action, correct, 'inspect-' + action.field);
}

function fork(input: Fields, action: RipAction) {
  const selected = input['selected'];
  requireModel(object(selected));
  const left = selected[leftHost], right = selected[rightHost];
  requireModel((left === 'L' || left === 'R') && (right === 'L' || right === 'R'));
  const start = forkStart(left, right);
  requireModel(same(input, start) && action.type === 'predict' && action.field === 'unreachable-village');
  const t = start.stopAt, events: RipEvent[] = [];
  const sourceByEdge = { L: '10.0.0.1', R: '10.0.0.6' };
  const learned: Learned[] = [], paths: Path[] = [];
  for (const edge of edges) {
    const source = sourceByEdge[edge];
    const entries = advertisements(lan[edge], 'auto', edge, 2);
    const entry = entries[0]!, prefix = decode(entry);
    events.push({ type: 'update.sent', t, direction: edge + 'M', version: 2, source, destination: multicast, entries });
    const path = { via: source, metric: distance(entry.metric), timeoutAt: t + timeout };
    paths.push(path);
    learned.push({ ...path, prefix });
    events.push({ type: 'update.installed', t, observer: 'M', prefix, paths: [...paths] });
  }
  const delivered = [leftHost, rightHost].map(destination => {
    const edge = start.selected[destination]!;
    const via = sourceByEdge[edge];
    const route = lookup([], learned.filter(r => r.via === via), destination);
    requireModel(route);
    const local = lookup(lan[edge], [], destination);
    const selected = [route.prefix.network];
    if (local) selected.push(local.prefix.network);
    events.push({ type: 'route.walk', t, source: '10.0.0.2', destination, routers: ['M', edge],
      selected, via, delivered: !!local, reason: local ? null : 'wrong-side-no-route' });
    return !!local;
  });
  const correct = delivered[0] ? delivered[1] ? 'none' : 'R' : delivered[1] ? 'L' : 'both';
  const residual = { t, learned: { M: [{ prefix: learned[0]!.prefix, paths }], L: [], R: [] },
    delivered, connectedUnchanged: true };
  return predict(events, residual, action, correct, 'same-prefix-different-owners');
}

function staged(events: RipEvent[], start: ReturnType<typeof villagesStart>, edits: readonly MaskEdit[]) {
  const panel = start.panel, match = start.stagedV2Comparison;
  for (const edit of edits) {
    switch (edit) {
      case 'v2': panel.version = 2; panel.receiveOnly = { L: 2, R: 2 }; break;
      case 'no-auto': panel.summary = 'none'; break;
      case 'match-LR': match.LR = true; break;
    }
    events.push({ type: 'panel.staged', t: start.coldAt.at(-1)!, edit, sent: false });
  }
  if (panel.version === 2) panel.match = match;
  else panel.summary = 'classful';
  return panel;
}

function villages(input: Fields, action: RipAction) {
  requireModel(action.type === 'inspect' || action.type === 'repair-and-retest');
  requireModel(input['stopAt'] === 60 || input['stopAt'] === 90);
  const start = villagesStart(input['stopAt']);
  requireModel(same(input, start));
  const inspect = action.type === 'inspect', retest = start.stopAt === 90;
  if (!inspect) {
    requireModel(keys(action, 'type', 'identify', 'diagnosis', 'edits', 'check') &&
      typeof action.identify === 'string' && typeof action.diagnosis === 'string' &&
      list(action.check, 2) && action.check.every(c => typeof c === 'string'));
  }
  requireModel((inspect && action.edits === undefined) || (retest && list(action.edits, 3) &&
    new Set(action.edits).size === action.edits.length &&
    action.edits.every(e => e === 'v2' || e === 'no-auto' || e === 'match-LR')));
  const events: RipEvent[] = [];
  const through = inspect ? action.through ?? start.stopAt : start.stopAt;
  let sample = board(events, 'villages', start.trials[0]!, start.coldAt[0]!);
  for (let i = 1; i < start.trials.length && start.coldAt[i]! <= through; i++) {
    sample = board(events, 'villages', start.trials[i]!, start.coldAt[i]!);
  }
  const fault = sample.received.find(r => r.reason === 'authentication-mismatch');
  if (retest && through >= start.coldAt.at(-1)!) {
    const config = staged(events, start, action.edits ?? []);
    if (through === start.stopAt) sample = board(events, 'villages', config, through);
  }
  if (inspect) return inspectBoard(events, sample, through);

  requireModel(fault);
  const { observer, update, reason } = fault;
  const { learned, bidirectional } = sample.residual;
  const installed = { L: learned.L[0]?.prefix, R: learned.R[0]?.prefix };
  const diagnosed = action.identify === update && action.diagnosis === reason;
  const accepted = diagnosed && bidirectional && installed.L === lan.R[0] && installed.R === lan.L[0] &&
    action.check.includes('L-to-R') && action.check.includes('R-to-L');
  const evidence = { observer, update, reason };
  events.push({ type: 'answer.checked', t: through, fault: evidence, accepted });
  return grade(events, sample.residual, accepted, diagnosed ? 'incomplete-return-path' : 'recheck-refusal',
    { objective: 'spec007:O08', fault: evidence, installed, bothDirections: bidirectional, retestAt: through });
}

function evaluate(profile: RipProfile, initial: unknown, action: RipAction): RipResult {
  requireModel(object(initial) && object(action) && Object.hasOwn(action, 'type'));
  const end = initial['stopAt'];
  requireModel(integer(end), 'unbounded');
  if (action.type === 'inspect') {
    const names = ['type'];
    if (Object.hasOwn(action, 'through')) {
      requireModel(integer(action.through, end));
      names.push('through');
    }
    if (Object.hasOwn(action, 'edits')) {
      requireModel(profile === 'villages' && Object.hasOwn(initial, 'trials') && Array.isArray(action.edits));
      names.push('edits');
    }
    requireModel(keys(action, ...names));
  }
  switch (profile) {
    case 'creek': return creek(initial, action);
    case 'links': return links(initial, action);
    case 'silence': return silence(initial, action);
    case 'villages':
    case 'summy':
    case 'fallback':
    case 'fork':
      requireModel(initial['boundary'] === true, 'no-class-boundary');
      if (profile === 'fork') return fork(initial, action);
      if (profile === 'villages' && Object.hasOwn(initial, 'trials')) return villages(initial, action);
      return station(profile, initial, action);
    default: throw new Unsupported('unsupported-profile');
  }
}

/** Replay one isolated trial. Inspect through an inclusive virtual second to
 * step or rewind. Observations and station predictions never grant a proof. */
export function runRipTrial(profile: RipProfile, initial: unknown, action: RipAction): RipResult {
  try {
    return freeze(evaluate(profile, initial, action));
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    const reason = error.message;
    return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'content.refused', t: 0, reason }],
      residual: { started: false, changedTables: [], proof: null, retry: false, saveWrites: 0,
        learnerFailure: false, repairContent: true } });
  }
}
