// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';

// NW10 v1. Independent, fictional OSPFv2 labs. The shared LAN view settles
// at authored checkpoints in seconds. No flooding or live process timers.
const wire = { version: 1, family: 'ipv4', vrf: 'default', protocol: 'OSPFv2', ipProtocol: 89 } as const;
const inventory = {
  'local-router': { type: 1, origin: 'local routers', scope: 'area' },
  'local-lan': { type: 2, origin: 'local DR', scope: 'area' },
  'remote-network': { type: 3, prefix: '10.30.1.0/24', origin: 'Abraham', scope: 'area' },
  'remote-asbr': { type: 4, rid: '10.0.0.6', origin: 'Abraham', scope: 'area' },
  'outside-route': { type: 5, prefix: '198.51.100.0/24', origin: '10.0.0.6', scope: 'type-5-capable areas' },
  'stub-exit': { type: 3, prefix: '0.0.0.0/0', origin: 'Abraham', scope: 'area' },
  'nssa-route': { type: 7, prefix: '203.0.113.0/24', origin: 'Nessa', scope: 'NSSA only',
    forwardingAddress: '10.20.1.4', metricType: 2, metric: 30, tag: 72 },
  'nssa-exit': { type: 7, prefix: '0.0.0.0/0', origin: 'Abraham', scope: 'NSSA only',
    forwardingAddress: '0.0.0.0', pBit: false },
} as const;

export const areaProfiles = freeze({
  council: {
    ...wire, observer: 'R1',
    topology: {
      kind: 'broadcast', area: 0, subnet: '10.10.0.0/24', interface: 'council',
      addresses: { R1: '10.10.0.1', R2: '10.10.0.2', R3: '10.10.0.3', Dora: '10.10.0.4', Bruno: '10.10.0.5' },
      rids: { R1: '1.1.1.1', R2: '2.2.2.2', R3: '3.3.3.3', Dora: '9.9.9.9', Bruno: '1.1.1.9' },
      priority: { R1: 1, R2: 1, R3: 1, Dora: 0, Bruno: 200 },
    },
    tables: { helloS: 10, deadS: 40, waitS: 40, incumbents: null, vendorDefaults: 'xe' },
    clock: { bidirectionalS: 10, waitExpiredS: 40, settledS: 42, joinedS: 50, joinedBidirectionalS: 60,
      joinedSettledS: 62, lastHelloS: { R3: 70, R2: 120 }, failsS: { R3: 71, R2: 121 }, promotionDelayS: 2, endS: 162 },
  },
  area: {
    ...wire, observer: 'Abraham',
    topology: { backbone: 0, area: 1, abr: 'Abraham', abrID: '10.0.0.1', localBroadcast: '10.20.1.0/24',
      drAndFullNeighbors: true, remoteAsbrArea: 0, adjacentArea: 0, nssaInternalAsbr: 'Nessa', nssaAsbrID: '10.0.0.4' },
    tables: { inventory, normalDefault: false, stubExit: 'ABR type 3', nssaSummaries: true,
      nssaExit: 'configured ABR type 7', nssaCandidates: ['Abraham'], competingTranslations: [],
      configuredAlwaysTranslators: [], otherLocalExternals: [] },
    clock: { localS: 0, boundaryS: 1, exportS: 2, endS: 3 },
  },
  external: {
    ...wire, observer: 'Council',
    topology: { area: 0, asbrIDs: { East: '10.0.0.6', West: '10.0.0.7' }, route: '198.51.100.0/24' },
    tables: { type: 5, forwardingAddress: '0.0.0.0', reachable: true, equalASBRPreference: true,
      internalOrInterAreaCompetitors: [], defaultSeedProfile: 'seed', otherSeedOverrides: [] },
    clock: { seedS: 0, compareS: 1 },
  },
  range: {
    ...wire, observer: 'Abraham',
    topology: { role: 'ABR', fromArea: 1, towardArea: 0, abrID: '10.0.0.1', backbone: 'Backbone',
      probeDestinations: ['10.20.1.7','10.20.240.7','10.20.2.7','10.21.0.7'] },
    tables: { components: { '10.20.1.0/24': { cost: 4, via: 'Orchard' }, '10.20.240.0/24': { cost: 9, via: 'Tower' } },
      intraArea: true, defaultRoute: { '0.0.0.0/0': 'Backbone' }, existingRange: null, metricOverride: null,
      automaticDiscardProfile: 'null', requiredRange: '10.20.0.0/16' },
    clock: { commitS: 0, settledS: 1, probeS: [2,3,4,5], endS: 5 },
  },
} as const);

const { council, area, external, range } = areaProfiles;
const { rids, priority, addresses } = council.topology;
type Router = keyof typeof rids;
type Card = keyof typeof inventory;
type Exit = keyof typeof external.topology.asbrIDs;
type Fields = Record<string, unknown>;
type Accord = 'Link-State' | 'DUAL';
type Command = 'show ip ospf neighbor' | 'show ip ospf interface';
export type AreaKind = 'normal' | 'stub' | 'totally-stubby' | 'NSSA';
export type AreaProfile = keyof typeof areaProfiles;
type Election = { type: 'predict-roles'; by: 'name' | 'rid'; atS: readonly number[];
  drThenBdr: readonly (readonly [string, string])[] };
type Filter = { type: 'place-routes'; keep: readonly string[]; default: string | null; exportAs?: 5 | 7 | null };
type Summary = { type: 'summarize'; area: number; range: string; internalDiscard: boolean;
  probes: readonly { destination: string; prediction: string }[] };
export interface CouncilAnswers { election: Election; filter?: Filter; summary?: Summary }
export type AreaAction = Election | Filter | Summary
  | { type: 'validate' } | { type: 'step'; count: number } | { type: 'inspect'; commands: readonly Command[] }
  | { type: 'compare-exits'; via: Exit; metric: number };
interface Declaration {
  type: 'election.settled'; atS: number; eligible: readonly Router[]; excluded: readonly Router[];
  priorDeclarations: readonly Router[]; dr: Router; bdr: Router; drID: string; bdrID: string;
}
interface Translation {
  type: 5; prefix: string; advertiser: string; forwardingAddress: string;
  metricType: 2; metric: number; tag: number; scope: string;
}
type Candidate = { via: Exit; internal: number; metric: number };
export type AreaEvent = Readonly<{ atS: number } & (
  | Declaration
  | { type: 'lan.started' | 'lan.bidirectional'; members: readonly Router[] }
  | { type: 'wait.expired' } | { type: 'member.joined'; member: Router; priority: number }
  | { type: 'hello.last'; sender: Router } | { type: 'member.failed' | 'inactivity.expired'; member: Router }
  | { type: 'card.read'; command: Command; family: 'ipv4'; vrf: 'default'; observer: Router; rows: readonly Fields[] }
  | { type: 'local.visible'; cards: readonly Card[] }
  | { type: 'area.filtered'; area: number; keep: readonly Card[]; suppressed: Record<string,string>; default: Card | null }
  | { type: 'nssa.translation'; translator: string; card: Card; result: Translation | null; reason: string | null }
  | { type: 'external.seeds'; metrics: Record<string,number> }
  | { type: 'external.compared'; candidates: readonly Candidate[]; via: Exit; metric: number }
  | { type: 'area.range'; area: number; prefix: string; discardEnabled: boolean }
  | { type: 'summary.sent'; intoArea: number; lsaType: 3; prefix: string; metric: number; suppressed: readonly string[] }
  | { type: 'local.range'; prefix: string; via: string | null; retained: readonly string[] }
  | { type: 'lookup'; destination: string; match: string; via: string; decision: 'discard-gap' | 'forward' }
  | { type: 'lookup.loop'; destination: string; at: string; match: string; path: readonly string[]; reason: string }
  | { type: 'prediction.checked' | 'assignment.checked'; match: boolean; reason: string | null }
  | { type: 'fixture.refused' | 'assignment.closed'; reason: string }
)>;
export interface AreaResult {
  readonly outcome: 'accepted' | 'rejected' | 'observed' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly AreaEvent[];
  readonly residual: Readonly<Fields & { saveChanged: false; completeO10?: boolean; electionProven?: boolean;
    filterProven?: boolean; finished?: boolean; dr?: Router | null; bdr?: Router | null; local?: readonly Card[] }>;
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
class Unsupported extends Error {}
function check(valid: unknown, reason = 'outside-area-profile'): asserts valid {
  if (!valid) throw new Unsupported(reason);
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
    Array.from(value.keys()).every(i => Object.hasOwn(value, i));
}
function sameSet(a: readonly unknown[], b: readonly unknown[]) {
  return a.length === b.length && new Set(a).size === a.length && a.every(x => b.includes(x));
}
function isAccord(value: unknown): value is Accord {
  return value === 'Link-State' || value === 'DUAL';
}
function isArea(value: unknown): value is AreaKind {
  return value === 'normal' || value === 'stub' || value === 'totally-stubby' || value === 'NSSA';
}
function address(text: string) {
  const ip = parseIpv4Address(text, 'author');
  check(ip.outcome === 'accepted');
  return ip.value;
}
function network(text: string) {
  const prefix = parseIpv4Prefix(text, 'network', 'author');
  check(prefix.outcome === 'accepted');
  return prefix;
}
function observe(events: AreaEvent[], fields: Fields = {}): AreaResult {
  return { outcome: 'observed', events, residual: { completeO10: false, ...fields, saveChanged: false } };
}
function refuse(reason: string): AreaResult {
  return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'fixture.refused', atS: 0, reason }],
    residual: { recoverable: true, exerciseStarted: false, completionChanged: false, learnerFailure: false, saveChanged: false } });
}
function grade(events: AreaEvent[], atS: number, fields: Fields, reason: string | null,
  type: 'prediction.checked' | 'assignment.checked' = 'prediction.checked'): AreaResult {
  events.push({ type, atS, match: !reason, reason });
  return { events, ...reason ? { outcome: 'rejected', reason } : { outcome: 'accepted' },
    residual: { completeO10: false, ...fields, retry: !!reason, saveChanged: false } };
}

const roster = Object.keys(rids) as Router[];
const launchRoster = roster.filter(r => r !== 'Bruno');
export function councilStart(accord: Accord) {
  return { launch: [...launchRoster], joiner: 'Bruno', accord, proofs: [] } as const;
}
export function councilInspection() {
  return { launch: [...launchRoster], joiner: 'Bruno', stopS: council.clock.joinedSettledS, proofs: [] } as const;
}
export function councilRestart() {
  return { launch: [...roster], joiner: null, allProcessesRestarted: true, stopS: council.clock.settledS } as const;
}

// RFC 2328 §9.4 in a settled, mutually visible LAN. Every surviving
// incumbent still declares its role. Fill a vacancy before ranking newcomers.
function settle(atS: number, members: Router[], prior?: Declaration): Declaration {
  const eligible = members.filter(r => priority[r] > 0);
  const excluded = members.filter(r => priority[r] === 0);
  const priorDeclarations = prior ? [prior.dr, prior.bdr].filter(r => eligible.includes(r)) : [];
  const waiting = eligible.filter(r => !priorDeclarations.includes(r)).sort((a, b) =>
    priority[b] - priority[a] || address(rids[b]) - address(rids[a]));
  const [dr, bdr] = [...priorDeclarations, ...waiting];
  check(dr && bdr, 'too-few-eligible-members');
  return { type: 'election.settled', atS, eligible, excluded, priorDeclarations, dr, bdr, drID: rids[dr], bdrID: rids[bdr] };
}

function cards(members: Router[], view: Declaration, commands: readonly Command[]): AreaEvent[] {
  check(list(commands, 2) && commands.length && new Set(commands).size === commands.length);
  const { observer, family, vrf, topology, tables } = council;
  const { dr, bdr, drID, bdrID, atS } = view;
  const role = (r: Router) => r === dr ? 'DR' : r === bdr ? 'BDR' : 'DROTHER';
  const neighbors = members.filter(r => r !== observer).map(r => ({
    rid: rids[r], role: role(r), priority: priority[r], address: addresses[r], interface: topology.interface,
    state: role(observer) === 'DROTHER' && role(r) === 'DROTHER' ? '2-Way' : 'Full',
  }));
  const interfaces = [{ interface: topology.interface, kind: topology.kind, area: topology.area,
    ip: addresses[observer] + '/' + network(topology.subnet).length, rid: rids[observer],
    state: role(observer), priority: priority[observer], drID, drIP: addresses[dr], bdrID, bdrIP: addresses[bdr],
    helloS: tables.helloS, deadS: tables.deadS, neighbors: neighbors.length, adjacent: neighbors.filter(n => n.state === 'Full').length }];
  return commands.map(command => {
    check(command === 'show ip ospf neighbor' || command === 'show ip ospf interface');
    return { type: 'card.read', command, observer, family, vrf, atS,
      rows: command === 'show ip ospf neighbor' ? neighbors : interfaces };
  });
}

function electionError(action: Election, views: Declaration[]) {
  check(keys(action, 'type','by','atS','drThenBdr') && (action.by === 'name' || action.by === 'rid') &&
    list(action.atS, 4) && list(action.drThenBdr, 4) && action.atS.length === views.length &&
    action.drThenBdr.length === views.length);
  const label = (r: Router) => action.by === 'rid' ? rids[r] : r;
  let error: string | null = null;
  for (const [i, v] of views.entries()) {
    const pair = action.drThenBdr[i];
    check(action.atS[i] === v.atS && list(pair, 2) && pair.length === 2 && pair.every(x => roster.some(r => label(r) === x)));
    if (error || pair[0] === label(v.dr) && pair[1] === label(v.bdr)) continue;
    if (v.excluded.some(r => pair.includes(label(r)))) error = 'priority-zero';
    else if (v.priorDeclarations.length === 2) error = 'incumbents-retained';
    else if (v.priorDeclarations.length && pair[0] !== label(v.dr)) error = 'backup-promoted-first';
    else error = 'priority-then-router-id';
  }
  return error;
}

function electionTrial(initial: Fields, action: AreaAction): AreaResult {
  const { clock, tables } = council;
  if (initial['scenario'] === 'replace-input') {
    check(initial['joinedS'] != null, 'missing-join-time');
    throw new Unsupported('unsupported-clock');
  }
  const restart = initial['allProcessesRestarted'] === true;
  const inspection = !restart && Object.hasOwn(initial, 'stopS');
  if (restart) {
    check(keys(initial, 'launch','joiner','allProcessesRestarted','stopS') &&
      initial['stopS'] === clock.settledS && initial['joiner'] === null);
  } else {
    check(keys(initial, 'launch','joiner','proofs', inspection ? 'stopS' : 'accord') &&
      initial['joiner'] === 'Bruno' && list(initial['proofs'], 0) &&
      (inspection ? initial['stopS'] === clock.joinedSettledS : isAccord(initial['accord'])));
  }
  const launch = initial['launch'];
  check(list(launch, 5) && sameSet(launch, restart ? roster : launchRoster));
  if (action.type === 'validate') return observe([]);
  let members = [...launch] as Router[];
  const events: AreaEvent[] = [
    { type: 'lan.started', atS: 0, members }, { type: 'lan.bidirectional', atS: clock.bidirectionalS, members },
    { type: 'wait.expired', atS: tables.waitS },
  ];
  let view = settle(clock.settledS, members);
  events.push(view);
  if (!restart) {
    members = [...members, 'Bruno'];
    view = settle(clock.joinedSettledS, members, view);
    events.push({ type: 'member.joined', atS: clock.joinedS, member: 'Bruno', priority: priority.Bruno },
      { type: 'lan.bidirectional', atS: clock.joinedBidirectionalS, members }, view);
  }
  if (action.type === 'inspect') {
    check(!restart && keys(action, 'type','commands'));
    return observe([...events, ...cards(members, view, action.commands)],
      { dr: view.dr, bdr: view.bdr, absent: [], electionProven: false });
  }
  check(!inspection);
  if (!restart) for (const member of ['R3','R2'] as const) {
    const last = clock.lastHelloS[member], expired = last + tables.deadS;
    members = members.filter(r => r !== member);
    view = settle(expired + clock.promotionDelayS, members, view);
    events.push({ type: 'hello.last', atS: last, sender: member },
      { type: 'member.failed', atS: clock.failsS[member], member },
      { type: 'inactivity.expired', atS: expired, member }, view);
  }
  if (action.type === 'step') {
    check(keys(action, 'type', 'count') && Number.isSafeInteger(action.count) && action.count >= 0 && action.count <= events.length);
    const visible = events.slice(0, action.count);
    let dr: Router | null = null, bdr: Router | null = null;
    for (const event of visible) {
      if (event.type === 'election.settled') ({ dr, bdr } = event);
      if (event.type === 'inactivity.expired') {
        if (dr === event.member) dr = null;
        if (bdr === event.member) bdr = null;
      }
    }
    return observe(visible, { electionProven: false, finished: visible.length === events.length,
      dr, bdr });
  }
  check(action.type === 'predict-roles');
  const reason = electionError(action, events.filter(e => e.type === 'election.settled'));
  return grade(events, view.atS, { dr: view.dr, bdr: view.bdr, absent: roster.filter(r => !members.includes(r)),
    electionProven: !restart && !reason }, reason);
}

export function areaStart(accord: Accord, chosenAreaType: AreaKind = 'stub', electionProven = false) {
  return { chosenAreaType, accord, electionProven, summaryProven: false,
    ...(chosenAreaType === 'NSSA' && { eligibility: {
      pBit: true, translator: area.topology.abr, translatorState: 'elected', reachableFromNssaAndBackbone: true,
      forwardingAddress: inventory['nssa-route'].forwardingAddress, intraAreaReachable: true,
      installed: true, rangePolicy: 'none',
    } }),
  };
}

// RFC 3101 §§2–3. One elected translator, one installed external,
// no alternate forwarding address or competing type 5 in the profile.
function translate(input: unknown) {
  const route = inventory['nssa-route'];
  const required = ['pBit','translator','translatorState','reachableFromNssaAndBackbone',
    'forwardingAddress','intraAreaReachable','installed','rangePolicy'];
  check(record(input), 'missing-eligibility');
  for (const k of required) check(Object.hasOwn(input, k), 'missing-' + k);
  const pBit = input['pBit'], translator = input['translator'], fa = input['forwardingAddress'];
  const blocked = input['rangePolicy'] === 'DoNotAdvertise';
  check(keys(input, ...required, ...blocked ? ['range'] : []) && typeof pBit === 'boolean' &&
    translator === area.tables.nssaCandidates[0] && input['translatorState'] === 'elected' &&
    input['reachableFromNssaAndBackbone'] === true && input['intraAreaReachable'] === true &&
    input['installed'] === true && (blocked || input['rangePolicy'] === 'none'));
  check(!pBit || fa !== '0.0.0.0', 'p-set-needs-nonzero-forwarding-address');
  check(fa === route.forwardingAddress && ipv4Contains(network(area.topology.localBroadcast), address(fa)));
  if (blocked) {
    check(typeof input['range'] === 'string');
    const range = network(input['range']), prefix = network(route.prefix);
    check(ipv4Contains(range, prefix.first) && ipv4Contains(range, prefix.last), 'uncovered-external');
  }
  const reason = !pBit ? 'p-clear' : blocked ? 'do-not-advertise' : null;
  const result: Translation | null = reason ? null : {
    type: 5, advertiser: area.topology.abrID, prefix: route.prefix, forwardingAddress: fa,
    metricType: route.metricType, metric: route.metric, tag: route.tag, scope: inventory['outside-route'].scope,
  };
  return { translator, reason, result };
}

function areaTrial(initial: Fields, action: AreaAction): AreaResult {
  const kind = initial['chosenAreaType'], accord = initial['accord'], elected = initial['electionProven'];
  check(isArea(kind), 'unknown-area-type');
  const translation = kind === 'NSSA' ? translate(initial['eligibility']) : null;
  check(keys(initial, 'chosenAreaType','accord','electionProven','summaryProven', ...translation ? ['eligibility'] : []) &&
    isAccord(accord) && typeof elected === 'boolean' && initial['summaryProven'] === false);
  if (action.type === 'validate') return observe([]);
  check(action.type === 'place-routes' && keys(action, 'type','keep','default', ...translation ? ['exportAs'] : []) &&
    list(action.keep, 16) && action.keep.every(card => typeof card === 'string' && Object.hasOwn(inventory, card)) &&
    (action.default === null || typeof action.default === 'string' && Object.hasOwn(inventory, action.default)));
  if (translation) check(action.exportAs === 5 || action.exportAs === 7 || action.exportAs === null);

  const local: Card[] = [], keep: Card[] = [], suppressed: Record<string,string> = {};
  let exit: Card | null = null;
  for (const key of Object.keys(inventory) as Card[]) {
    const lsa = inventory[key];
    if (lsa.type <= 2) local.push(key);
    if (lsa.type === 7 && kind !== 'NSSA') continue;
    if (lsa.type === 3 && lsa.prefix === '0.0.0.0/0') {
      if (kind === 'normal' || kind === 'NSSA') continue;
      exit = key;
    } else if (lsa.type === 7 && lsa.prefix === '0.0.0.0/0') exit = key;
    else if (lsa.type === 3 && kind === 'totally-stubby') suppressed[key] = 'no-summary';
    else if (lsa.type >= 4 && lsa.type <= 5 && kind !== 'normal') suppressed[key] = 'no-type-' + lsa.type;
    if (!Object.hasOwn(suppressed, key)) keep.push(key);
  }
  const { localS, boundaryS, exportS, endS } = area.clock;
  const events: AreaEvent[] = [
    { type: 'local.visible', atS: localS, cards: local },
    { type: 'area.filtered', atS: boundaryS, area: area.topology.area, keep, suppressed, default: exit },
  ];
  if (translation) events.push(
    { type: 'nssa.translation', atS: exportS, card: 'nssa-route', ...translation },
    { type: 'nssa.translation', atS: exportS, card: 'nssa-exit', translator: translation.translator,
      result: null, reason: 'abr-default-p-clear' });
  const exported = translation?.result ?? null;
  let reason: string | null = null;
  if (exit && !action.keep.includes(exit)) reason = 'default-summary-lost';
  else if (action.keep.some(k => suppressed[k] === 'no-summary')) reason = 'nondefault-summary-leaked';
  else if (action.keep.some(k => Object.hasOwn(suppressed,k))) reason = 'external-information-leaked';
  else if (!sameSet(action.keep, keep)) reason = 'incorrect-map';
  else if (action.default !== exit) reason = 'incorrect-default';
  else if (action.exportAs === 7) reason = 'type-7-has-local-scope';
  else if (action.exportAs === 5 && !exported) reason = 'export-ineligible';
  else if (exported && action.exportAs !== 5) reason = 'translation-missing';
  // A comparison lab has no election. P-clear and suppressing ranges are stations.
  const filterProven = elected && !reason && (!translation || !!exported);
  return grade(events, endS, { local: keep, default: exit, export: exported, electionProven: elected,
    filterProven, summary: accord === 'DUAL' ? 'closed' : 'open', completeO10: filterProven && accord === 'DUAL' }, reason);
}

export function externalStart(metricType: 'E1' | 'E2') {
  return { metricType, candidates: [
    { via: 'East', internal: 8, source: 'RIP', configuredSeed: null },
    { via: 'West', internal: 2, source: 'static', configuredSeed: 23 },
  ] };
}

// The forwarding address is zero and both ASBRs have the same preference.
// The Cisco redistribution defaults are scoped to this station.
function externalTrial(initial: Fields, action: AreaAction): AreaResult {
  const mode = initial['metricType'], entries = initial['candidates'];
  check(keys(initial, 'metricType','candidates') && (mode === 'E1' || mode === 'E2') && list(entries, 2) && entries.length === 2);
  const metrics: Record<string,number> = {};
  const candidates: Candidate[] = entries.map(entry => {
    check(keys(entry, 'via','source','internal','configuredSeed'));
    const via = entry['via'], source = entry['source'], internal = entry['internal'];
    check((via === 'East' || via === 'West') && !Object.hasOwn(metrics, via) &&
      (source === 'RIP' || source === 'static' || source === 'BGP'));
    const seed = entry['configuredSeed'] === null ? (source === 'BGP' ? 1 : 20) : entry['configuredSeed'];
    check(typeof internal === 'number' && Number.isInteger(internal) && internal > 0 && internal <= 65535 &&
      typeof seed === 'number' && Number.isInteger(seed) && seed >= 0 && seed < 0xffffff);
    metrics[via] = seed;
    const metric = mode === 'E1' ? seed + internal : seed;
    check(metric < 0xffffff);
    return { via, metric, internal };
  });
  candidates.sort((a,b) => a.metric - b.metric || (mode === 'E2' ? a.internal - b.internal : 0));
  const { via, metric, internal } = candidates[0]!, second = candidates[1]!;
  check(metric !== second.metric || mode === 'E2' && internal !== second.internal, 'ambiguous-external');
  check(action.type === 'compare-exits' && keys(action, 'type','via','metric') &&
    (action.via === 'East' || action.via === 'West') && Number.isSafeInteger(action.metric) && action.metric >= 0);
  const chosen = candidates.find(c => c.via === action.via)!;
  let reason: string | null = null;
  if (action.via !== via || action.metric !== metric) {
    if (mode === 'E1' && action.metric === metrics[action.via]) reason = 'omitted-internal-on-e1';
    else if (mode === 'E2' && action.metric === chosen.metric + chosen.internal) reason = 'added-internal-to-e2';
    else reason = 'incorrect-exit-or-metric';
  }
  const { seedS, compareS } = external.clock;
  return grade([{ type: 'external.seeds', atS: seedS, metrics },
    { type: 'external.compared', atS: compareS, candidates, via, metric }], compareS, { via, metric }, reason);
}

// This isolated lab starts after both checks. Use replayCouncil for the visit.
export function rangeStart(accord: Accord, areaType: AreaKind = 'stub') {
  return { accord, electionProven: true, filterProven: true, areaType, ...(accord === 'DUAL' && { completeO10: true }) };
}

function rangeTrial(initial: Fields, action: AreaAction): AreaResult {
  const accord = initial['accord'], closed = accord === 'DUAL';
  check(keys(initial, 'accord','electionProven','filterProven','areaType', ...closed ? ['completeO10'] : []) &&
    isAccord(accord) && isArea(initial['areaType']) && initial['electionProven'] === true && initial['filterProven'] === true &&
    (!closed || initial['completeO10'] === true));
  check(action.type === 'summarize' && keys(action, 'type','area','range','internalDiscard','probes') &&
    typeof action.internalDiscard === 'boolean' && list(action.probes, 4));
  const { topology, tables, clock, observer } = range;
  const base = network(action.range), prefix = base.network;
  check(action.area === topology.fromArea && prefix === tables.requiredRange, 'unsupported-area-range');
  const specifics = Object.keys(tables.components);
  for (const probe of action.probes) {
    check(keys(probe,'destination','prediction') && typeof probe.destination === 'string' &&
      ['Orchard','Tower','Null0','Backbone','loop'].includes(probe.prediction));
  }
  if (closed) return observe([{ type: 'assignment.closed', atS: 0, reason: 'dual-accord' }],
    { accord, summaryProven: false, completeO10: true, advertised: specifics, discard: null, configurationChanged: false });

  check(sameSet(action.probes.map(p => p.destination), topology.probeDestinations), 'incomplete-probe-set');
  const discard = action.internalDiscard, defaultVia = tables.defaultRoute['0.0.0.0/0'];
  const routes = Object.entries(tables.components).map<{ block: ReturnType<typeof network>; via: string }>(([key, entry]) => {
    const block = network(key);
    check(ipv4Contains(base, block.first) && ipv4Contains(base, block.last) && block.length > base.length);
    return { block, via: entry.via };
  });
  // Suppress the component announcements toward the backbone only.
  if (discard) routes.push({ block: base, via: 'Null0' });
  routes.push({ block: network('0.0.0.0/0'), via: defaultVia });
  routes.sort((a,b) => b.block.length - a.block.length);
  const metric = Math.max(...Object.values(tables.components).map(c => c.cost));
  const events: AreaEvent[] = [
    { type: 'area.range', atS: clock.commitS, area: topology.fromArea, prefix, discardEnabled: discard },
    { type: 'summary.sent', atS: clock.settledS, intoArea: topology.towardArea, lsaType: 3, prefix, metric, suppressed: specifics },
    { type: 'local.range', atS: clock.settledS, prefix, via: discard ? 'Null0' : null, retained: specifics },
  ];
  const results: Record<string,string> = {};
  let reason: string | null = null;
  for (const [i, { destination, prediction }] of action.probes.entries()) {
    const ip = address(destination), atS = clock.probeS[i]!;
    const { block, via } = routes.find(r => ipv4Contains(r.block, ip))!;
    events.push({ type: 'lookup', atS, destination, match: block.network, via,
      decision: via === 'Null0' ? 'discard-gap' : 'forward' });
    results[destination] = via;
    if (via === topology.backbone && ipv4Contains(base, ip)) {
      events.push({ type: 'lookup.loop', atS, destination, at: via, match: prefix,
        path: [observer, via, observer], reason: 'no-local-discard' });
      results[destination] = 'loop';
      reason = 'gap-loops';
    } else if (prediction !== via) {
      reason ??= block.length > base.length ? 'specific-routes-win' : 'incorrect-probe';
    }
  }
  return grade(events, clock.endS, { accord, specifics, advertised: [prefix], discard: discard ? prefix : null,
    defaultVia, results, electionProven: true, filterProven: true, completeO10: !reason }, reason, 'assignment.checked');
}

/** Evaluate a self-contained exercise. Its residual describes only that lab. */
export function runAreaTrial(profile: AreaProfile, initial: unknown, action: AreaAction): AreaResult {
  try {
    check(record(initial) && record(action) && Object.hasOwn(action,'type'));
    if (action.type === 'validate') check(keys(action, 'type'));
    switch (profile) {
      case 'council': return freeze(electionTrial(initial, action));
      case 'area': return freeze(areaTrial(initial, action));
      case 'external': return freeze(externalTrial(initial, action));
      case 'range': return freeze(rangeTrial(initial, action));
      default: throw new Unsupported('unsupported-profile');
    }
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    return refuse(error.message);
  }
}

/** W10 fieldwork. Recompute every submitted stage for the caller's current
 * EW-B1 choice. The journal uses the stub exercise. Other maps stay separate.
 * Only the host can establish segment ownership or write observations. */
export function replayCouncil(accord: Accord, answers: CouncilAnswers) {
  const valid = record(answers) && (keys(answers,'election') || keys(answers,'election','filter') ||
    keys(answers,'election','filter','summary'));
  const election = valid ? runAreaTrial('council', councilStart(accord), answers.election) : refuse('invalid-council-answers');
  const filter = election.residual.electionProven && answers.filter
    ? runAreaTrial('area', areaStart(accord, 'stub', true), answers.filter) : null;
  const summary = filter?.residual.filterProven && answers.summary
    ? runAreaTrial('range', rangeStart(accord), answers.summary) : null;
  const report = { election, filter, summary };
  const incomplete = { ...report, fields: null, abr: null };
  if (!filter?.residual.filterProven || !filter.residual.local) return freeze(incomplete);
  const settled = election.events.filter(e => e.type === 'election.settled');
  const fields = { dr: settled.map(e => e.dr), bdr: settled.map(e => e.bdr), area: 'stub', routes: filter.residual.local };
  if (accord === 'DUAL') return freeze({ ...report, fields, abr: null });
  if (summary?.outcome !== 'accepted' || !summary.residual.completeO10) return freeze(incomplete);
  const configured = summary.events.find(e => e.type === 'area.range')!;
  const sent = summary.events.find(e => e.type === 'summary.sent')!;
  const gap = summary.events.filter(e => e.type === 'lookup').find(e => e.decision === 'discard-gap')!;
  const abr = { from: configured.area, to: sent.intoArea, summary: sent.prefix, gap: gap.via };
  return freeze({ ...report, fields, abr });
}
