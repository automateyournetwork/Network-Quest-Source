// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';

// NW13–14 v1. Finite, independent IPv4 unicast exercises in the default VRF.
// A submission supplies evidence for one observation, never a room proof.
export type BgpProfile = 'gates' | 'hops' | 'paths' | 'council' | 'phoenix' | 'reflector' | 'crabs';
const states = ['Idle', 'Connect', 'Active', 'OpenSent', 'OpenConfirm', 'Established'] as const;
const faults = ['B-expects-wrong-AS', 'transport', 'none'] as const;
type State = typeof states[number];
type Fault = typeof faults[number];
type Transport = 'up' | 'fails-before-open' | 'lost-before-receive';
type Timers = readonly [number, number];
type IgpRoute = { prefix: string; via: string; source: 'IGP' };
type Policy = 'default' | 'treaty' | 'tagged-treaty';
export type OriginState = 'Valid' | 'Invalid' | 'NotFound';
export type BgpAction =
  | { type: 'inspect'; card?: 'show ip bgp summary' | 'show ip bgp'; at?: 'I' }
  | { type: 'diagnose'; fault: Fault; afterLoss?: State; final: State }
  | ({ type: 'repair'; fault: Fault; final: State } & ({ setBRemoteAs: number } | { setBRemoteFrom: 'A-OPEN.myAS' }))
  | { type: 'compare-timers'; negotiatedS: Timers; ciscoS: Timers; rfcSuggestedS: Timers }
  | { type: 'predict-adjacency'; canAttempt: boolean }
  | ({ type: 'predict-use'; usable: boolean } & ({ speaker: 'A' } | { nextHop: string }))
  | { type: 'fix-reach'; change: 'A-next-hop-self'; usable: boolean }
  | { type: 'fix-reach'; change: 'I-add-route'; route: IgpRoute; usable: boolean }
  | ({ type: 'choose' | 'remove-treaty' | 'compare-export'; decisive: string } & ({ path: string } | { neighbor: string }))
  | { type: 'label-origins'; claims: Readonly<Record<string, OriginState>> }
  | { type: 'predict-recipients'; peers: readonly string[] }
  | { type: 'identify-as'; westSeenAtEast: number; eastSeenAtA: number };

type Fields = Record<string, unknown>;
export type BgpEvent = Readonly<Fields & { type: string; atS?: number }>;
export interface BgpResult {
  readonly outcome: 'observed' | 'accepted' | 'rejected' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly BgpEvent[];
  readonly residual: Readonly<Fields & { retry: boolean; saveChanged: false;
    credit: 'none' | 'station-only' | 'core-evidence' }>;
}

class Unsupported extends Error {}
function check(ok: unknown, reason = 'outside-bgp-profile'): asserts ok {
  if (!ok) throw new Unsupported(reason);
}
function plain(value: unknown): value is Fields {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function keys<K extends string>(v: unknown, ...fields: K[]): v is Record<K, unknown> {
  return plain(v) && Object.keys(v).length === fields.length && fields.every(k => Object.hasOwn(v, k));
}
function list(v: unknown, max: number, min = 0): v is unknown[] {
  return Array.isArray(v) && v.length >= min && v.length <= max && Object.keys(v).length === v.length &&
    Array.from(v.keys()).every(i => Object.hasOwn(v, i));
}
const uint = (v: unknown, max = 0xffffffff): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const asn = (v: unknown): v is number => uint(v) && (v >= 64496 && v <= 64511 || v >= 65536 && v <= 65551);
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(v)
  && !Object.hasOwn(Object.prototype, v);
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, i) => v === b[i]);
function freeze<T>(v: T): T {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    for (const item of Object.values(v)) freeze(item);
    Object.freeze(v);
  }
  return v;
}

// Keep the complete block, including the last address, inside a teaching range.
const blocks = ['192.0.2.0/24', '198.51.100.0/24', '203.0.113.0/24', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']
  .map(text => {
    const block = parseIpv4Prefix(text, 'network', 'author');
    check(block.outcome === 'accepted');
    return block;
  });
function network(text: unknown) {
  const block = parseIpv4Prefix(text, 'network', 'author');
  check(block.outcome === 'accepted' && block.network === text &&
    blocks.some(range => ipv4Contains(range, block.first) && ipv4Contains(range, block.last)), 'invalid-prefix');
  return block;
}
function numericAddress(text: unknown) {
  const address = parseIpv4Address(text, 'author');
  check(address.outcome === 'accepted' && address.address === text &&
    blocks.some(range => ipv4Contains(range, address.value)), 'invalid-address');
  return address.value;
}
function finish(events: BgpEvent[], residual: Fields, correct?: boolean, core = false): BgpResult {
  const outcome = correct === undefined ? 'observed' : correct ? 'accepted' : 'rejected';
  if (outcome !== 'observed') {
    const atS = residual['atS'];
    events.push({ type: 'submission.checked', verdict: outcome, ...(typeof atS === 'number' ? { atS } : {}) });
  }
  return { outcome, events, residual: { ...residual, retry: outcome === 'rejected', saveChanged: false,
    credit: correct ? core ? 'core-evidence' : 'station-only' : 'none' } };
}

const localAs = 64496;
const prefix = '198.51.100.0/24';
const border = '203.0.113.1';
const direct = '192.0.2.0/30';
const internal = '203.0.113.0/30';
const bgpCard = 'show ip bgp';
export const bgpGates = freeze({
  edition: 1, family: 'ipv4-unicast', vrf: 'default', clock: 'virtual seconds',
  topology: { A: '192.0.2.1', B: '192.0.2.2', direct },
  timerDefaultsS: { 'Cisco-XE-17.x': [60, 180], 'RFC4271-suggestion': [30, 90] },
  timerOrder: ['keepalive', 'hold'], openWaitS: 240, connectRetryS: 120, delayOpen: false, jitter: false,
  teaser: { name: 'Porter', tcpPort: 179, greetingSteps: 3, assessed: false },
  updateFromB: { prefix, asPath: [64497, 64498], nextHop: '192.0.2.2', origin: 'IGP' },
  readOnlyCard: 'show ip bgp summary',
} as const);
const { timerDefaultsS, topology, connectRetryS, openWaitS } = bgpGates;
const cisco = timerDefaultsS['Cisco-XE-17.x'];
const suggested = timerDefaultsS['RFC4271-suggestion'];
const both = <T>(value: T): [T, T] => [value, value];

function peer(name: 'A' | 'B', asn: number, remoteAs: number, holdS: number) {
  return { name, family: bgpGates.family, asn, remoteAs,
    open: { version: 4, myAS: asn, routerId: topology[name], holdS, options: [] } };
}
export function bazaarStart() {
  return { atS: 0, state: both('Idle'), pendingTimers: [], routes: [],
    peers: [peer('A', localAs, 64497, cisco[1]), peer('B', 64497, 64498, cisco[1])] as const,
    suppliedTransport: [{ startS: 0, result: 'up' }, { startS: 5, result: 'up' }] };
}

function speaker(row: unknown, name: 'A' | 'B') {
  check(plain(row) && asn(row['asn']) && asn(row['remoteAs']), 'undefined-AS');
  check(row['family'] === bgpGates.family, 'neighbor-family-mismatch');
  const open = row['open'];
  check(keys(open, 'version', 'myAS', 'routerId', 'holdS', 'options'), 'missing-OPEN-field');
  check(keys(row, 'name', 'family', 'asn', 'remoteAs', 'open') && row.name === name &&
    (name === 'A' ? row.asn === localAs && row.remoteAs === 64497 : row.asn === 64497 && row.remoteAs !== row.asn));
  check(open.version === 4 && open.myAS === row.asn && open.routerId === topology[name] &&
    (open.holdS === cisco[1] || open.holdS === suggested[1]) && list(open.options, 0), 'unsupported-OPEN');
  return peer(name, row.asn, row.remoteAs, open.holdS);
}

function schedule(raw: unknown, mismatch: boolean) {
  check(list(raw, 2, 1));
  const starts = raw.map((item): { startS: number; result: Transport } => {
    check(keys(item, 'startS', 'result') && uint(item.startS) &&
      (item.result === 'up' || item.result === 'fails-before-open' || item.result === 'lost-before-receive'));
    return { startS: item.startS, result: item.result };
  });
  const first = starts[0]!, restart = starts[1];
  check(first.startS === 0 && (!mismatch || first.result === 'up'));
  if (first.result !== 'up' || mismatch) {
    const dueS = first.result === 'lost-before-receive' ? 2 + connectRetryS : 5;
    check(restart?.startS === dueS && restart.result === 'up', 'invalid-retry');
  } else check(!restart, 'unexpected-retry');
  return starts;
}

function repair(action: Extract<BgpAction, { type: 'repair' }>, myAS: number) {
  if ('setBRemoteAs' in action) {
    check(keys(action, 'type', 'fault', 'final', 'setBRemoteAs') && asn(action.setBRemoteAs));
    return action.setBRemoteAs;
  }
  check(keys(action, 'type', 'fault', 'final', 'setBRemoteFrom') && action.setBRemoteFrom === 'A-OPEN.myAS');
  return myAS;
}

function gates(input: Fields, action: BgpAction) {
  check(keys(input, 'atS', 'state', 'pendingTimers', 'routes', 'peers', 'suppliedTransport') &&
    input.atS === 0 && list(input.state, 2) && same(input.state, both('Idle')) &&
    list(input.pendingTimers, 0) && list(input.routes, 0) && list(input.peers, 2, 2));
  const a = speaker(input.peers[0], 'A'), b = speaker(input.peers[1], 'B');
  const mismatch = b.remoteAs !== a.open.myAS;
  const starts = schedule(input.suppliedTransport, mismatch);
  const fault: Fault = mismatch ? 'B-expects-wrong-AS' : starts[0]!.result !== 'up' ? 'transport' : 'none';
  const holdS = Math.min(a.open.holdS, b.open.holdS), interval = holdS / 3;
  let atS = 0, state: [State, State] = both<State>('Idle'), afterLoss: State | undefined;
  let timers: Fields = {}, negotiatedHoldS: number | null = null;
  let bRemoteAs = b.remoteAs;
  const events: BgpEvent[] = [];
  for (const { startS, result } of starts) {
    const cause = startS === 0 ? 'manual-start' : state[0] === 'Active' ? 'connect-retry-expired' : 'scheduled-restart';
    state = both<State>('Connect');
    events.push({ type: 'attempt.started', atS: startS, cause, state, retryDueS: both(startS + connectRetryS) });
    atS = startS + 1;
    if (result === 'fails-before-open') {
      // DelayOpen disabled. A transport failure in Connect returns directly to Idle.
      afterLoss = 'Idle';
      state = both<State>(afterLoss);
      events.push({ type: 'transport.failed', atS, during: 'Connect', state, pendingTimers: [] });
      continue;
    }
    events.push({ type: 'transport.up', atS, port: bgpGates.teaser.tcpPort, assessed: false });
    state = both<State>('OpenSent');
    events.push({ type: 'OPEN.sent', atS, messages: [a.open, b.open], state, holdDueS: both(atS + openWaitS), retryDueS: [] });
    atS++;
    if (result === 'lost-before-receive') {
      afterLoss = 'Active';
      state = both<State>(afterLoss);
      events.push({ type: 'transport.failed', atS, during: 'OpenSent', openDelivered: false, state,
        retryDueS: both(atS + connectRetryS) });
      continue;
    }

    // A processes B first. B may still reject A and discard the queued KEEPALIVE.
    const accepted = { type: 'OPEN.accepted', atS, holdS, holdDueS: atS + holdS, keepaliveDueS: atS + interval,
      sends: 'KEEPALIVE' };
    state = ['OpenConfirm', 'OpenSent'];
    events.push({ ...accepted, by: a.name, remoteAs: a.remoteAs, state });
    if (bRemoteAs !== a.open.myAS) {
      state = ['OpenConfirm', 'Idle'];
      events.push({ type: 'NOTIFICATION.sent', atS, by: b.name, code: 2, subcode: 2, error: 'OPEN Message Error',
        detail: 'Bad Peer AS', expectedAs: bRemoteAs, receivedAs: a.open.myAS, state, bTimers: [] });
      state = both<State>('Idle');
      events.push({ type: 'NOTIFICATION.received', atS: ++atS, by: a.name, code: 2, subcode: 2, state,
        pendingTimers: [], discarded: 'A-KEEPALIVE' });
      if (startS === 0 && action.type === 'repair') {
        bRemoteAs = repair(action, a.open.myAS);
        events.push({ type: bRemoteAs === a.open.myAS ? 'neighbor.corrected' : 'neighbor.changed',
          atS: ++atS, speaker: b.name, remoteAs: bRemoteAs });
      }
      continue;
    }
    state = both<State>('OpenConfirm');
    events.push({ ...accepted, by: b.name, remoteAs: bRemoteAs, state });
    state = both<State>('Established');
    negotiatedHoldS = holdS;
    atS++;
    const holdDueS = both(atS + holdS);
    events.push({ type: 'KEEPALIVE.received', atS, by: [a.name, b.name], state, holdDueS });

    // The UPDATE refreshes A's hold on receipt and B's keepalive on sending.
    atS++;
    const senderKeepaliveDueS = atS + interval;
    events.push({ type: 'UPDATE.received', atS, by: a.name, sender: b.name, route: bgpGates.updateFromB,
      holdDueS: atS + holdS, senderKeepaliveDueS });
    timers = { holdDueS: [atS + holdS, holdDueS[1]], keepaliveDueS: [accepted.keepaliveDueS, senderKeepaliveDueS] };
  }
  const established = state[0] === 'Established';
  const receivedPrefixes = [Number(established), 0];
  events.push({ type: 'summary.shown', atS, state, receivedPrefixes, stateOrPfxRcd: established ? receivedPrefixes : state });
  const residual = { atS, state, bRemoteAs, receivedPrefixes, timers, negotiatedHoldS };
  if (action.type === 'inspect') return finish(events, residual);
  if (action.type === 'compare-timers') {
    check(fault === 'none' && keys(action, 'type', 'negotiatedS', 'ciscoS', 'rfcSuggestedS') &&
      [action.negotiatedS, action.ciscoS, action.rfcSuggestedS].every(p => list(p, 2, 2) && p.every(n => uint(n))));
    return finish(events, residual, same(action.ciscoS, cisco) && same(action.rfcSuggestedS, suggested) &&
      same(action.negotiatedS, [interval, holdS]));
  }
  check((action.type === 'repair' || action.type === 'diagnose') && faults.includes(action.fault) && states.includes(action.final));
  const correct = action.fault === fault && action.final === state[0];
  if (action.type === 'repair') {
    check(mismatch);
    return finish(events, residual, correct && established, true);
  }
  check(afterLoss ? keys(action, 'type', 'fault', 'final', 'afterLoss') &&
    action.afterLoss !== undefined && states.includes(action.afterLoss)
    : keys(action, 'type', 'fault', 'final'));
  return finish(events, residual, correct && action.afterLoss === afterLoss, fault !== 'transport');
}

function hops(input: Fields, action: BgpAction) {
  check(keys(input, 'path', 'endpoints', 'multihopTTL') && list(input.path, 3, 2) && list(input.endpoints, 2, 2));
  const directlyConnected = input.path.length === 2;
  check(same(input.path, directlyConnected ? ['A', 'B'] : ['A', 'R', 'B']) &&
    same(input.endpoints, [topology.A, directlyConnected ? topology.B : '203.0.113.2']));
  const ttl = input.multihopTTL;
  check(ttl === null || list(ttl, 2, 2) && ttl.every(n => uint(n, 255) && n > 0));
  // The smaller TTL limits how many intermediate routers both directions can cross.
  const initial = ttl === null ? 1 : Math.min(Number(ttl[0]), Number(ttl[1]));
  const forwardingRouters = input.path.length - 2, permitted = directlyConnected || ttl !== null;
  const canAttempt = permitted && initial > forwardingRouters;
  const events = [
    { type: 'peer.scope', directlyConnected, permitted,
      reason: directlyConnected ? 'direct' : permitted ? 'explicit-multihop' : 'off-link' },
    { type: 'ttl.budget', initial, forwardingRouters, ttlAtPeer: canAttempt ? initial - forwardingRouters : null },
  ];
  check(action.type === 'inspect' || action.type === 'predict-adjacency' && keys(action, 'type', 'canAttempt')
    && typeof action.canAttempt === 'boolean');
  return finish(events, { canAttempt, sessionStarted: false },
    action.type === 'inspect' ? undefined : action.canAttempt === canAttempt);
}

export function nextHopStart(loop = false) {
  const asPath: number[] = [...bgpGates.updateFromB.asPath];
  if (loop) asPath.splice(1, 0, localAs);
  return { update: { ...bgpGates.updateFromB, asPath }, nextHopSelf: false,
    iRoutes: [{ prefix: internal, via: 'connected' }] };
}
function igpRoute(route: unknown): route is IgpRoute {
  return keys(route, 'prefix', 'via', 'source') && route.prefix === direct && route.via === border && route.source === 'IGP';
}
function paths(input: Fields, action: BgpAction) {
  check(list(input['iRoutes'], 2, 1), 'missing-reachability-context');
  check(keys(input, 'update', 'nextHopSelf', 'iRoutes') && typeof input.nextHopSelf === 'boolean');
  const update = input.update;
  check(keys(update, 'prefix', 'nextHop', 'asPath', 'origin') && update.prefix === prefix &&
    update.nextHop === topology.B && update.origin === 'IGP' && list(update.asPath, 32, 1) &&
    update.asPath.every(asn) && update.asPath[0] === 64497);
  const [connected, learned] = input.iRoutes;
  check(keys(connected, 'prefix', 'via') && connected.prefix === internal && connected.via === 'connected' &&
    (input.iRoutes.length === 1 || igpRoute(learned)), 'invalid-reachability-context');
  const iRoutes = [{ prefix: internal, via: 'connected' }, ...(igpRoute(learned) ? [learned] : [])];
  const { asPath } = update;
  const ownAs = asPath.includes(localAs), reachable = ipv4Contains(network(direct), numericAddress(update.nextHop));
  const events: BgpEvent[] = [{ type: 'path.checked', by: 'A', asPath, ownAs, reachable }];
  if (ownAs) {
    events.push({ type: 'path.excluded', by: 'A', reason: 'local-AS-loop', asn: localAs });
    check(action.type === 'inspect' || action.type === 'predict-use' && 'speaker' in action &&
      keys(action, 'type', 'speaker', 'usable') && action.speaker === 'A' && typeof action.usable === 'boolean');
    return finish(events, { established: true, aSelected: null, iReceived: [], iRoutes },
      action.type === 'inspect' ? undefined : !action.usable, true);
  }

  let aNextHopSelf = input.nextHopSelf;
  let nextHop = aNextHopSelf ? border : update.nextHop;
  const advertise = (type: string) => events.push({ type, by: 'I', nextHop, asPath, localPref: bgpCouncil.defaultLocalPref });
  function resolve() {
    const route = iRoutes.find(row => ipv4Contains(network(row.prefix), numericAddress(nextHop)));
    events.push(route ? { type: 'next-hop.resolved', by: 'I', address: nextHop, via: route.via }
      : { type: 'next-hop.unresolved', by: 'I', address: nextHop, reason: 'no-matching-route', used: false });
    return !!route;
  }
  advertise('ibgp.received');
  let usable = resolve();
  const alreadyResolved = usable;
  let correct: boolean | undefined;
  if (action.type === 'fix-reach') {
    check(!usable && typeof action.usable === 'boolean');
    if (action.change === 'A-next-hop-self') {
      check(keys(action, 'type', 'change', 'usable'));
      aNextHopSelf = true;
      nextHop = border;
      advertise('ibgp.replaced');
    } else {
      check(action.change === 'I-add-route' && keys(action, 'type', 'change', 'usable', 'route') && igpRoute(action.route));
      iRoutes.push(action.route);
      events.push({ type: 'igp.installed', by: 'I', route: action.route });
    }
    usable = resolve();
    correct = usable && action.usable;
  } else if (action.type === 'predict-use') {
    check('nextHop' in action && keys(action, 'type', 'nextHop', 'usable') &&
      typeof action.nextHop === 'string' && typeof action.usable === 'boolean');
    numericAddress(action.nextHop);
    correct = action.nextHop === nextHop && action.usable === usable;
  } else check(action.type === 'inspect');
  const row = { prefix, asPath, nextHop, usable };
  const show = !alreadyResolved || action.type === 'inspect';
  if (show) events.push({ type: 'table.shown', by: 'I', row });
  return finish(events, { established: true, iRoutes, aNextHopSelf,
    ...(show ? { iCandidate: row } : { iNextHop: nextHop }), iSelected: usable ? prefix : null }, correct, true);
}

export const bgpCouncil = freeze({
  edition: 1, family: 'ipv4-unicast', vrf: 'default', timeS: 1000, localAS: localAs, prefix,
  vendor: 'IOS XE 17.x, Cisco 13753 abridged', readOnlyCard: bgpCard,
  registry: [{ id: 'Phoenix', prefix, maxLength: 24, asn: 64498 }], originPolicy: 'record-only',
  decisionOrder: ['reachable', 'weight', 'localPref', 'localOrigin', 'asLength', 'origin', 'med', 'external',
    'igpCost', 'oldest', 'routerId', 'clusters', 'neighbor'],
  originOrder: ['IGP', 'EGP', 'incomplete'], defaultLocalPref: 100, defaultReceivedWeight: 0,
  multipath: false, aigp: false, compareRouterId: false, alwaysCompareMed: false,
  preferenceRules: { default: 100, treaty: { matchNeighborAS: 64499, localPref: 200 },
    'tagged-treaty': { matchCommunity: '64499:14', localPref: 200 } },
} as const);

export function phoenixStart() {
  return { records: bgpCouncil.registry.map(row => ({ ...row })), routes: [
    { id: 'match', prefix, originAs: 64498 }, { id: 'longer', prefix: '198.51.100.0/25', originAs: 64498 },
    { id: 'other', prefix, originAs: 64511 }, { id: 'outside', prefix: '203.0.113.0/24', originAs: 64498 },
  ] };
}

// Already supplied, effective authorization tuples. Coverage requires the
// entire route prefix, not just a matching starting address.
function authorization(raw: unknown) {
  check(keys(raw, 'id', 'prefix', 'maxLength', 'asn') && id(raw.id) && asn(raw.asn));
  const block = network(raw.prefix);
  check(uint(raw.maxLength, 32) && raw.maxLength >= block.length, 'invalid-max-length');
  return { id: raw.id, block, asn: raw.asn, maxLength: raw.maxLength };
}
const registry = bgpCouncil.registry.map(authorization);
function classify(records: typeof registry, block: ReturnType<typeof network>, originAs: number) {
  const covers = records.filter(r => r.block.first <= block.first && r.block.last >= block.last);
  const longEnough = covers.filter(r => block.length <= r.maxLength);
  const matches = longEnough.filter(r => r.asn === originAs);
  const state: OriginState = matches.length ? 'Valid' : covers.length ? 'Invalid' : 'NotFound';
  const reason = matches.length ? 'authorized' : !covers.length ? 'uncovered' : longEnough.length ? 'wrong-origin' : 'too-specific';
  return { covering: covers.map(r => r.id), matching: matches.map(r => r.id), state, reason };
}
function phoenix(input: Fields, action: BgpAction) {
  check(list(input['records'], 32), 'unspecified-authorization-set');
  check(keys(input, 'records', 'routes') && list(input.routes, 32, 1));
  const records = input.records.map(authorization);
  check(new Set(records.map(r => r.id)).size === records.length, 'duplicate-authorization');
  const routes = input.routes.map(row => {
    check(keys(row, 'id', 'prefix', 'originAs') && id(row.id) && asn(row.originAs));
    return { id: row.id, block: network(row.prefix), originAs: row.originAs };
  });
  const ids = routes.map(r => r.id);
  check(new Set(ids).size === ids.length, 'duplicate-route');
  const events = routes.map(r => ({ type: 'origin.checked', route: r.id, ...classify(records, r.block, r.originAs) }));
  const states = Object.fromEntries(events.map(e => [e.route, e.state]));
  const residual = { states, selectionPerformed: false, filtered: [], pathTrustInferred: false };
  if (action.type === 'inspect') return finish(events, residual);
  check(action.type === 'label-origins' && keys(action, 'type', 'claims') && keys(action.claims, ...ids) &&
    Object.values(action.claims).every(s => s === 'Valid' || s === 'Invalid' || s === 'NotFound'));
  const core = records.length === 1 && records[0]!.block.network === prefix && records[0]!.asn === 64498 &&
    records[0]!.maxLength === 24 && phoenixStart().routes.every(required =>
      routes.some(r => r.block.network === required.prefix && r.originAs === required.originAs));
  return finish(events, residual, events.every(e => action.claims[e.route] === e.state), core);
}

export interface BgpPath {
  id: string;
  neighbor: string | null;
  routerId: string;
  nextHop: string;
  igpCost: number | null;
  weight: number;
  localPref: number;
  localOrigin: boolean;
  receivedS: number | null;
  origin: typeof bgpCouncil.originOrder[number];
  med: number;
  session: 'local' | 'eBGP' | 'iBGP';
  asPath: number[];
  communities: string[];
  clusterList: string[];
  originatorId: string | null;
}

function preference(policy: Policy, asPath: number[], communities: string[]) {
  const rules = bgpCouncil.preferenceRules;
  if (policy === 'treaty' && asPath[0] === rules.treaty.matchNeighborAS) return rules.treaty.localPref;
  const tagged = rules['tagged-treaty'];
  if (policy === 'tagged-treaty' && communities.includes(tagged.matchCommunity)) return tagged.localPref;
  return rules.default;
}
export function treatyStart(incumbent: string | null = null) {
  const policy = 'treaty' as const;
  function external(id: string, neighbor: string, asPath: number[]): BgpPath {
    return { id, neighbor, routerId: neighbor, nextHop: neighbor, igpCost: 0, weight: bgpCouncil.defaultReceivedWeight,
      localPref: preference(policy, asPath, []), localOrigin: false, receivedS: 800, origin: 'IGP', med: 10, session: 'eBGP',
      asPath, communities: [], clusterList: [], originatorId: null };
  }
  const paths: [BgpPath, BgpPath] = [
    external('P', topology.B, [64497, 64498]), external('Q', '192.0.2.3', [64499, 64510, 64498]),
  ];
  return { paths, incumbent, policy };
}

function readPath(raw: unknown, policy: Policy): BgpPath {
  check(plain(raw));
  const { prefix: nlri = prefix, ...path } = raw;
  check(nlri === prefix, 'different-NLRI');
  check(keys(path, 'id', 'neighbor', 'routerId', 'nextHop', 'igpCost', 'weight', 'localPref', 'localOrigin',
    'receivedS', 'origin', 'med', 'session', 'asPath', 'communities', 'clusterList', 'originatorId'), 'missing-decision-field');
  const { neighbor, routerId, nextHop, igpCost, weight, localPref, localOrigin, receivedS, origin, med,
    session, asPath, communities, clusterList, originatorId } = path;
  check(id(path.id) && typeof routerId === 'string' && typeof nextHop === 'string' &&
    (igpCost === null || uint(igpCost)) && uint(weight, 65535) && uint(med) && uint(localPref) &&
    (origin === 'IGP' || origin === 'EGP' || origin === 'incomplete'));
  numericAddress(routerId);
  check(list(asPath, 32) && asPath.every(asn), 'ambiguous-MED-group');
  check(!asPath.includes(localAs), 'unfiltered-local-AS-loop');
  check(list(communities, 1) && communities.every((tag): tag is string =>
    tag === bgpCouncil.preferenceRules['tagged-treaty'].matchCommunity));
  // Rows are already imported. Check the declared policy before testing removal.
  check(localPref === preference(policy, asPath, communities), 'inconsistent-local-preference');
  if (session === 'local') {
    check(localOrigin === true && !asPath.length && neighbor === null && nextHop === 'local' &&
      igpCost === 0 && receivedS === null);
  } else {
    check((session === 'eBGP' || session === 'iBGP') && localOrigin === false &&
      asPath.length && typeof neighbor === 'string' && uint(receivedS, bgpCouncil.timeS));
    numericAddress(neighbor);
    numericAddress(nextHop);
  }
  check(list(clusterList, 16) && clusterList.every((v): v is string => typeof v === 'string') &&
    new Set(clusterList).size === clusterList.length);
  if (originatorId === null) check(!clusterList.length);
  else {
    check(session === 'iBGP' && typeof originatorId === 'string' && clusterList.length > 0);
    numericAddress(originatorId);
  }
  clusterList.forEach(numericAddress);
  return { id: path.id, neighbor, routerId, nextHop, igpCost, weight, localPref, localOrigin, receivedS,
    origin, med, session, asPath, communities, clusterList, originatorId };
}

function observeExport(input: Fields, pair: BgpPath[]): BgpEvent {
  check(keys(input, 'paths', 'incumbent', 'policy', 'exporter', 'learned', 'additionalCopies') &&
    input.exporter === bgpCouncil.preferenceRules.treaty.matchNeighborAS && list(input.learned, 16, 1) &&
    input.learned.every(asn) && !input.learned.includes(input.exporter) && uint(input.additionalCopies, 15));
  // One ordinary insertion precedes any additional copies. The receiving
  // table must reflect what this export would actually produce.
  const sequence = [...Array<number>(1 + input.additionalCopies).fill(input.exporter), ...input.learned];
  check(pair.filter(p => p.session === 'eBGP' && same(p.asPath, sequence)).length === 1, 'inconsistent-export');
  return { type: 'export.observed', fromAs: input.exporter, atAs: localAs, sequence };
}

type Attribute = typeof bgpCouncil.decisionOrder[number];
function values(p: BgpPath) {
  return { reachable: p.igpCost !== null, weight: p.weight, localPref: p.localPref, localOrigin: p.localOrigin,
    asLength: p.asPath.length, origin: p.origin, med: p.med, external: p.session, igpCost: p.igpCost,
    oldest: p.receivedS, routerId: p.originatorId ?? p.routerId, clusters: p.clusterList.length, neighbor: p.neighbor };
}
function rank(attribute: Attribute, p: ReturnType<typeof values>): number {
  // Smaller rank wins. Keep the original values in the comparison trace.
  switch (attribute) {
    case 'reachable': case 'weight': case 'localPref': case 'localOrigin': return -Number(p[attribute]);
    case 'origin': return bgpCouncil.originOrder.indexOf(p.origin);
    case 'external': return p.external === 'eBGP' ? 0 : 1;
    case 'routerId': case 'neighbor': return numericAddress(p[attribute]);
    default: return Number(p[attribute]);
  }
}
function skipReason(attribute: Attribute, a: BgpPath, b: BgpPath, incumbent: string | null) {
  if (attribute === 'med' && a.asPath[0] !== b.asPath[0]) return 'different-neighbor-AS';
  if (attribute === 'oldest') {
    if (a.session !== 'eBGP' || b.session !== 'eBGP') return 'internal';
    if (incumbent === null) return 'no-incumbent';
    if (a.routerId === b.routerId) return 'same-router-id';
  }
  if (attribute === 'clusters' && !(a.originatorId && b.originatorId)) return 'no-reflectors';
}
function compare(a: BgpPath, b: BgpPath, incumbent: string | null, events: BgpEvent[]) {
  const left = values(a), right = values(b);
  for (const attribute of bgpCouncil.decisionOrder) {
    const step = { type: 'comparison', attribute, values: [left[attribute], right[attribute]] };
    const reason = skipReason(attribute, a, b, incumbent);
    if (reason) {
      events.push({ ...step, result: 'skipped', reason });
      continue;
    }
    const difference = rank(attribute, left) - rank(attribute, right);
    events.push({ ...step, result: difference ? 'decisive' : 'tie' });
    if (difference) return { winner: difference < 0 ? a : b, decisive: attribute };
  }
  throw new Unsupported('unresolved-tie');
}

function council(input: Fields, action: BgpAction) {
  const incumbent = input['incumbent'], policy = input['policy'], paths = input['paths'];
  check(incumbent === null || id(incumbent), 'unknown-incumbent');
  check((policy === 'default' || policy === 'treaty' || policy === 'tagged-treaty') && list(paths, 2, 2));
  const a = readPath(paths[0], policy), b = readPath(paths[1], policy), pair = [a, b];
  check(a.id !== b.id && a.neighbor !== b.neighbor, 'ambiguous-pair');
  check(incumbent === null || pair.some(p => p.id === incumbent), 'unknown-incumbent');
  const events: BgpEvent[] = [];
  const exporting = Object.hasOwn(input, 'exporter');
  if (exporting) events.push(observeExport(input, pair));
  else check(keys(input, 'incumbent', 'paths', 'policy'));
  for (const p of pair) {
    for (const tag of p.communities) {
      events.push({ type: 'community.read', path: p.id, tag, matched: policy === 'tagged-treaty', localPref: p.localPref });
    }
  }
  for (const p of pair) {
    const originAs = p.asPath.at(-1) ?? localAs, reachable = p.igpCost !== null;
    const { state } = classify(registry, network(prefix), originAs);
    events.push({ type: 'origin.recorded', path: p.id, originAs, state, policyEffect: 'none' });
    events.push({ type: 'eligibility.checked', path: p.id, reachable,
      reason: reachable ? 'eligible' : 'unresolved-next-hop' });
  }
  const eligible = pair.filter(p => p.igpCost !== null).map(p => p.id);
  check(eligible.length, 'no-eligible-path');
  const removing = action.type === 'remove-treaty';
  if (removing) {
    const affected = pair.filter(p => p.asPath[0] === bgpCouncil.preferenceRules.treaty.matchNeighborAS);
    check(!exporting && policy === 'treaty' && affected.length);
    for (const p of affected) {
      const oldLocalPref = p.localPref;
      p.localPref = bgpCouncil.defaultLocalPref;
      events.push({ type: 'policy.removed', path: p.id, oldLocalPref, newLocalPref: p.localPref });
    }
  }
  const { winner, decisive } = compare(a, b, incumbent, events);
  events.push({ type: 'best.shown', prefix, eligible, winner: winner.id, decisive });
  const residual = { eligible, localPref: pair.map(p => p.localPref), selected: winner.id,
    policy: removing ? 'default' : policy, decision: decisive, forwardingTested: false };
  if (action.type === 'inspect') return finish(events, residual);
  check((action.type === 'choose' || action.type === 'compare-export' || action.type === 'remove-treaty') &&
    (action.type === 'compare-export') === exporting && id(action.decisive));
  let selected: boolean;
  if ('path' in action) {
    check(keys(action, 'type', 'path', 'decisive') && id(action.path));
    selected = action.path === winner.id;
  } else {
    check(keys(action, 'type', 'neighbor', 'decisive'));
    numericAddress(action.neighbor);
    selected = action.neighbor === winner.neighbor;
  }
  const core = !exporting && policy === 'treaty' && decisive === (removing ? 'asLength' : 'localPref') &&
    treatyStart().paths.every(row => pair.some(p => same(p.asPath, row.asPath)));
  return finish(events, residual, selected && action.decisive === decisive, core);
}

const reflectorIds = { L: '192.0.2.41', M: '192.0.2.42', N: '192.0.2.43', T: '192.0.2.44' } as const;
const rr = '192.0.2.40';
const isNeighbor = (v: unknown): v is keyof typeof reflectorIds => typeof v === 'string' && Object.hasOwn(reflectorIds, v);
function reflector(input: Fields, action: BgpAction) {
  check(keys(input, 'sender', 'reflectionEnabled', 'clusterList', 'originatorId'));
  const { sender, reflectionEnabled, clusterList, originatorId } = input;
  check(isNeighbor(sender) && typeof reflectionEnabled === 'boolean' && list(clusterList, 16) &&
    (originatorId === null ? !clusterList.length : typeof originatorId === 'string' && clusterList.length));
  clusterList.forEach(numericAddress);
  if (originatorId !== null) numericAddress(originatorId);
  const blocked = clusterList.includes(rr) || originatorId === rr;
  const disposition = clusterList.includes(rr) ? 'own-cluster' : originatorId === rr ? 'own-originator'
    : reflectionEnabled ? 'reflect' : 'ordinary-iBGP';
  const events: BgpEvent[] = [{ type: 'ibgp.considered', sender, disposition }];
  const client = (name: string) => name === 'L' || name === 'M';
  const source = originatorId ?? reflectorIds[sender];
  const advertisedTo = Object.keys(reflectorIds).filter(isNeighbor).filter(name =>
    !blocked && reflectionEnabled && name !== sender && source !== reflectorIds[name] && (client(sender) || client(name)));
  for (const to of advertisedTo) {
    events.push({ type: 'route.reflected', to, originatorId: source, clusterList: [rr, ...clusterList],
      route: { ...bgpGates.updateFromB, localPref: bgpCouncil.defaultLocalPref } });
  }
  const residual = { locRib: blocked ? [] : [prefix], advertisedTo, addedSessions: [] };
  if (action.type === 'inspect') return finish(events, residual);
  check(action.type === 'predict-recipients' && keys(action, 'type', 'peers') && list(action.peers, 4) &&
    action.peers.every(isNeighbor));
  return finish(events, residual, action.peers.length === advertisedTo.length &&
    advertisedTo.every(name => action.peers.includes(name)));
}

function crabs(input: Fields, action: BgpAction) {
  check(keys(input, 'prefix', 'atWest') && input.prefix === prefix && keys(input.atWest, 'asSequence', 'confedSequence'));
  const { asSequence, confedSequence } = input.atWest;
  check(list(asSequence, 1) && asSequence[0] === 64498 && list(confedSequence, 0));
  const insidePeerAs = 64501, outsidePeerAs = 64503;
  const outsideSequence = [outsidePeerAs, ...asSequence];
  const events = [
    { type: 'member.received', by: 'East', peerAs: insidePeerAs, confedSequence: [insidePeerAs, ...confedSequence], asSequence },
    { type: 'external.received', by: 'A', peerAs: outsidePeerAs, confedSequence: [], asSequence: outsideSequence },
  ];
  const residual = { insidePeerAs, outsidePeerAs, outsideSequence, exposedMembers: [] };
  if (action.type === 'inspect') return finish(events, residual);
  check(action.type === 'identify-as' && keys(action, 'type', 'westSeenAtEast', 'eastSeenAtA') &&
    asn(action.westSeenAtEast) && asn(action.eastSeenAtA));
  return finish(events, residual, action.westSeenAtEast === insidePeerAs && action.eastSeenAtA === outsidePeerAs);
}

function trial(profile: BgpProfile, input: unknown, action: BgpAction) {
  check(plain(input) && plain(action) && Object.hasOwn(action, 'type'));
  if (action.type === 'inspect' && Object.keys(action).length !== 1) {
    check(profile === 'gates' && keys(action, 'type', 'card') && action.card === bgpGates.readOnlyCard ||
      profile === 'paths' && keys(action, 'type', 'card', 'at') && action.card === bgpCard && action.at === 'I' ||
      profile === 'council' && keys(action, 'type', 'card') && action.card === bgpCard);
  }
  switch (profile) {
    case 'gates': return gates(input, action);
    case 'hops': return hops(input, action);
    case 'paths': return paths(input, action);
    case 'council': return council(input, action);
    case 'phoenix': return phoenix(input, action);
    case 'reflector': return reflector(input, action);
    case 'crabs': return crabs(input, action);
    default: throw new Unsupported('unsupported-bgp-profile');
  }
}
function refusal(error: unknown): BgpResult {
  if (!(error instanceof Unsupported)) throw error;
  const reason = error.message;
  return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'exercise.refused', reason, recover: 'replace-exercise' }],
    residual: { simulated: false, learnerFailure: false, completion: false, retry: false, saveChanged: false, credit: 'none' } });
}

/** Run one untimed trial. Use inspect for a fresh unassessed reading. */
export function runBgpTrial(profile: BgpProfile, initial: unknown, action: BgpAction): BgpResult {
  try {
    // Freeze only detached values. The editor can still change its inputs.
    return freeze(structuredClone(trial(profile, initial, action)));
  } catch (error) {
    return refusal(error);
  }
}

/** Pause or rewind after count observations, including within a single
 * second. The action permits replay of repairs without exposing a grade. */
export function stepBgpTrial(profile: BgpProfile, initial: unknown, count: number,
  action: BgpAction = { type: 'inspect' }): BgpResult {
  const result = runBgpTrial(profile, initial, action);
  if (result.outcome === 'authoring-error') return result;
  const trace = result.events.filter(e => e.type !== 'submission.checked');
  if (!uint(count, trace.length)) return refusal(new Unsupported('invalid-event-count'));
  return freeze(finish(trace.slice(0, count), { finished: count === trace.length }));
}
