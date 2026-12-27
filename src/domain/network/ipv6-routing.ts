// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv6Address } from './ipv6.ts';
import { runOspf6Trial, type Ospf6Action, type Ospf6Event, type Ospf6Profile, type Ospf6Result } from './ipv6-routing-ospf.ts';
import { runDual6Trial, type Dual6Action, type Dual6Event, type Dual6Result } from './ipv6-routing-dual.ts';
import {
  check, eastMtu, fragmentID, InvalidTrial, mtu6Experiment, validateImage, type Datagram, type Mtu6Event,
} from './ipv6-routing-mtu.ts';

export * from './ipv6-routing-ospf.ts';
export * from './ipv6-routing-dual.ts';
export type { Mtu6Event } from './ipv6-routing-mtu.ts';

type Inspection = { type: 'inspect' | 'validate' };
type Prediction = 'drop-and-ptb' | 'router-fragments' | 'forward' | 'time-exceeded';
type Recovery = { sourceAction: 'smaller-datagrams' | 'application-split'; retest: readonly [Datagram, Datagram] };
export type Mtu6Action = Inspection | { type: 'send'; predict: Prediction } | ({ type: 'send'; predict: Prediction } & Recovery);
type ProtocolEvent = Readonly<
  | { type: 'update'; src: string; dst: 'ff02::9'; transport: 'UDP'; srcPort: 521; dstPort: 521; hopLimit: 255 }
  | { type: 'route.learned'; prefix: string; via: string; metric: number }
  | { type: 'MP_REACH_NLRI'; code: 14; afi: 2; safi: 1; prefix: string; nextHopBytes: number; nextHop: readonly string[] }
  | { type: 'MP_UNREACH_NLRI'; code: 15; afi: 2; safi: 1; prefix: string }
>;
type Observation =
  | { unchanged: true }
  | { metric: number; via: string; interface: 'Mirror-B' }
  | { peerIPv6Routes: readonly string[]; withdrawn: readonly string[] }
  | { pmtu: number; delivered?: readonly string[]; routerFragments?: 0; sourceFragments?: number }
  | { hopLimit: number; delivered: readonly string[] };
type Exhibit = Readonly<{
  outcome: 'observed'; reason?: never;
  events: readonly (Mtu6Event | ProtocolEvent | { readonly type: 'scenario.valid' })[];
  residual: Readonly<Observation & { credit: 'none'; retry: false; saveWrites: 0 }>;
}>;
type Refusal = Extract<Ospf6Result, { outcome: 'authoring-error' }>;
type Delivery = { pmtu: number; delivered: readonly string[]; routerFragments: 0; saveWrites: 0 };
export type Mtu6Result = Exhibit | Refusal | Readonly<{ reason?: never; events: readonly Mtu6Event[] } & (
  | { outcome: 'accepted'; residual: Readonly<Delivery & { retry: false; credit: 'component-only' | 'none'; sourceFragments?: 0 }> }
  | { outcome: 'rejected'; residual: Readonly<Delivery & { retry: true; credit: 'none'; sourceRetestPending?: true }> }
)>;
export type Ipv6RoutingProfile = Ospf6Profile | 'dual' | 'protocols' | 'mtu';
export type Ipv6RoutingAction = Ospf6Action | Dual6Action | Mtu6Action;
export type Ipv6RoutingEvent = Ospf6Event | Dual6Event | ProtocolEvent | Mtu6Event;
export type Ipv6RoutingResult = Ospf6Result | Dual6Result | Mtu6Result;

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function ownData(value: object, key: PropertyKey) {
  const field = Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value');
}
function record(value: unknown): value is object {
  return !!value && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Reflect.ownKeys(value).every(key => ownData(value, key));
}
function keys<K extends string>(value: unknown, ...names: K[]): value is Record<K, unknown> {
  return record(value) && Reflect.ownKeys(value).length === names.length && names.every(key => Object.hasOwn(value, key));
}
function pair(value: unknown): value is [unknown, unknown] {
  return Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype && value.length === 2 &&
    Reflect.ownKeys(value).length === 3 && !!ownData(value, 0) && !!ownData(value, 1);
}
function observed(events: Exhibit['events'], state: Observation): Exhibit {
  return { outcome: 'observed', events, residual: { ...state, credit: 'none', retry: false, saveWrites: 0 } };
}
function valid() {
  return observed([{ type: 'scenario.valid' }], { unchanged: true });
}
function refused(error: unknown): Refusal {
  if (!(error instanceof InvalidTrial)) throw error;
  const reason = error.message;
  return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'scenario.refused', field: error.field, reason }],
    residual: { unchanged: true, learnerFailure: false, recovery: 'correct-input-and-reload', credit: 'none', retry: true, saveWrites: 0 } });
}

// Mirror's panels are isolated. No competition with the IPv4 best-path
// exercise, routing policy change, session negotiation or assignment credit.
const prefix = '2001:db8:22:9::/64';
const peer = 'fe80::b';
export function ripng6Start() {
  return { protocol: 'RIPng', periodicResponse: true, metric: 1, inboundCost: 1 } as const;
}
export function mpBgp6Start(shareSubnetWithPeerAndNextHop = true) {
  return { protocol: 'MP-BGP', negotiated: [2, 1], shareSubnetWithPeerAndNextHop,
    nextHopGlobal: '2001:db8:22:7::b', peerLinkLocal: peer, nextHopReachable: true,
    scope: 'attribute display, accepted peer policy, no best-path contest' } as const;
}

function protocols(initial: unknown, action: Ipv6RoutingAction) {
  check(keys(action, 'type') && (action.type === 'inspect' || action.type === 'validate'), 'action');
  check(record(initial) && 'protocol' in initial && Object.hasOwn(initial, 'protocol'), 'initial');
  if (initial.protocol === 'IS-IS') return runDual6Trial('protocols', initial, action);
  if (initial.protocol === 'RIPng') {
    const start = ripng6Start();
    check(keys(initial, 'protocol', 'periodicResponse', 'metric', 'inboundCost') &&
      initial.periodicResponse === start.periodicResponse && initial.metric === start.metric &&
      initial.inboundCost === start.inboundCost, 'initial');
    if (action.type === 'validate') return valid();
    // RFC 2080 §§2.4.2, 2.5. Unsolicited Response from B on the attached link.
    const metric = initial.metric + initial.inboundCost;
    return observed([
      { type: 'update', src: peer, dst: 'ff02::9', transport: 'UDP', srcPort: 521, dstPort: 521, hopLimit: 255 },
      { type: 'route.learned', prefix, via: peer, metric },
    ], { metric, via: peer, interface: 'Mirror-B' });
  }

  const start = mpBgp6Start();
  check(keys(initial, 'protocol', 'negotiated', 'shareSubnetWithPeerAndNextHop', 'nextHopGlobal',
    'peerLinkLocal', 'nextHopReachable', 'scope') && initial.protocol === start.protocol, 'initial.protocol');
  const { negotiated, shareSubnetWithPeerAndNextHop } = initial;
  check(pair(negotiated) && negotiated[0] === 2 && negotiated[1] === 1, 'initial.negotiated');
  check(typeof shareSubnetWithPeerAndNextHop === 'boolean' && initial.nextHopReachable === true &&
    initial.scope === start.scope, 'initial');
  const global = parseIpv6Address(initial.nextHopGlobal, 'author');
  const local = parseIpv6Address(initial.peerLinkLocal, 'author');
  check(global.outcome === 'accepted' && global.address === start.nextHopGlobal, 'initial.nextHopGlobal');
  check(local.outcome === 'accepted' && local.address === peer, 'initial.peerLinkLocal');
  if (action.type === 'validate') return valid();
  // RFC 2545 §3, RFC 4760 §§3–4. Advertise first, then withdraw the same NLRI.
  const nextHop = shareSubnetWithPeerAndNextHop ? [global.address, local.address] : [global.address];
  const [afi, safi] = negotiated;
  const routes = new Set<string>();
  const events: ProtocolEvent[] = [];
  routes.add(prefix);
  events.push({ type: 'MP_REACH_NLRI', code: 14, afi, safi, prefix, nextHopBytes: nextHop.length * 16, nextHop });
  const withdrawn = [...routes];
  for (const route of withdrawn) {
    routes.delete(route);
    events.push({ type: 'MP_UNREACH_NLRI', code: 15, afi, safi, prefix: route });
  }
  return observed(events, { peerIPv6Routes: [...routes], withdrawn });
}

type Mtu6Start = 'large' | 'fit' | 'expired' | 'low' | 'chain' | 'source';
export function mtu6Start(input: Mtu6Start = 'large') {
  if (input === 'low') return { receivedFeedback: 'low', sent: 'large' } as const;
  if (input === 'source') return { input: 'large', feedback: 'ptb', pmtu: eastMtu, fragmentID, source: 'S' } as const;
  return { input } as const;
}

function stage(initial: unknown, validating: boolean): Mtu6Start {
  if (keys(initial, 'receivedFeedback', 'sent') && initial.receivedFeedback === 'low' && initial.sent === 'large') return 'low';
  if (keys(initial, 'input', 'feedback', 'pmtu', 'fragmentID', 'source') && initial.input === 'large' &&
    initial.feedback === 'ptb' && initial.pmtu === eastMtu && initial.fragmentID === fragmentID && initial.source === 'S') return 'source';
  if (validating && keys(initial, 'input', 'replacePath', 'withValue')) {
    const { input, replacePath, withValue } = initial;
    if (input === 'large' && replacePath === 'topology.links.east-D') {
      check(typeof withValue === 'number' && Number.isInteger(withValue) && withValue >= 1280,
        replacePath, 'invalid-ipv6-link-mtu');
      check(withValue === eastMtu, replacePath, 'unreviewed-link-mtu');
      return 'large';
    }
    check((input === 'first' || input === 'chain') && replacePath === 'inputsHex.' + input, 'replacePath');
    validateImage(input, withValue);
    return input === 'first' ? 'source' : 'chain';
  }
  check(keys(initial, 'input') && (initial.input === 'large' || initial.input === 'fit' ||
    initial.input === 'expired' || initial.input === 'chain'), 'initial');
  return initial.input;
}

function evaluateMtu(experiment: ReturnType<typeof mtu6Experiment>, initial: unknown, action: Mtu6Action): Mtu6Result {
  check(record(action) && Object.hasOwn(action, 'type'), 'action');
  const input = stage(initial, action.type === 'validate');
  const { events, delivered } = experiment;
  if (action.type === 'validate' || action.type === 'inspect') {
    check(keys(action, 'type'), 'action');
    if (action.type === 'validate') return valid();
    switch (input) {
      case 'low': return observed(events, experiment.lowFeedback());
      case 'chain': return observed(events, experiment.extensions());
      case 'source': return observed(events, experiment.sourceFragments());
      default: throw new InvalidTrial('action', 'send-required');
    }
  }
  check(action.type === 'send' && (input === 'large' || input === 'fit' || input === 'expired'), 'action');
  if ('retest' in action) {
    check(keys(action, 'type', 'predict', 'sourceAction', 'retest') &&
      (action.sourceAction === 'application-split' || action.sourceAction === 'smaller-datagrams') &&
      pair(action.retest) && action.retest.every(key => ['fit', 'tail', 'half1', 'half2'].includes(key)), 'action.retest');
  } else check(keys(action, 'type', 'predict'), 'action');
  check(['router-fragments', 'drop-and-ptb', 'forward', 'time-exceeded'].includes(action.predict), 'action.predict');

  const actual = experiment.probe(input);
  const state = { pmtu: experiment.pmtu, delivered, routerFragments: 0, saveWrites: 0 } as const;
  function retry(reason: string): Mtu6Result {
    events.push({ type: 'prediction.rejected', reason });
    return { outcome: 'rejected', events, residual: { ...state, retry: true, credit: 'none',
      ...(actual === 'ptb' && { sourceRetestPending: true as const }) } };
  }
  if (action.predict === 'router-fragments') return retry('router-cannot-fragment-ipv6');
  if (actual !== 'ptb') {
    const expected = actual === 'timeup' ? 'time-exceeded' : 'forward';
    if (action.predict !== expected) return retry(actual === 'timeup' ? 'hop-limit-before-mtu' : 'fits-egress-mtu');
    if ('retest' in action) return retry('no-ptb-to-retest');
    return { outcome: 'accepted', events, residual: { ...state, credit: 'none', retry: false } };
  }
  if (action.predict !== 'drop-and-ptb') return retry('egress-mtu-exceeded');
  if (!('retest' in action)) return retry('source-retest-required');
  if (!experiment.retry(action.retest)) return retry('application-data-mismatch');
  return { outcome: 'accepted', events, residual: { ...state, sourceFragments: 0, retry: false, credit: 'component-only' } };
}

/** Resolve the packet keys in the event stream to complete IP images for inspection. */
export function traceMtu6Trial(initial: unknown, action: Mtu6Action): Readonly<{
  result: Mtu6Result; packets: Readonly<Record<string, string>>;
}> {
  try {
    const experiment = mtu6Experiment();
    const result = evaluateMtu(experiment, initial, action);
    return freeze({ result, packets: experiment.packets });
  } catch (error) {
    return freeze({ result: refused(error), packets: {} });
  }
}

/** Independent NW22 snapshots. W22 supplies the signed accord and combines
 * the current static, Full, assigned repair and validated PTB components. */
export function runIpv6RoutingTrial(profile: Ospf6Profile, initial: unknown, action: Ospf6Action): Ospf6Result;
export function runIpv6RoutingTrial(profile: 'dual', initial: unknown, action: Dual6Action): Dual6Result;
export function runIpv6RoutingTrial(profile: 'mtu', initial: unknown, action: Mtu6Action): Mtu6Result;
export function runIpv6RoutingTrial(profile: Ipv6RoutingProfile, initial: unknown, action: Ipv6RoutingAction): Ipv6RoutingResult;
export function runIpv6RoutingTrial(profile: Ipv6RoutingProfile, initial: unknown, action: Ipv6RoutingAction): Ipv6RoutingResult {
  try {
    switch (profile) {
      case 'static': case 'adj': case 'spf': return runOspf6Trial(profile, initial, action as Ospf6Action);
      case 'dual': return runDual6Trial(profile, initial, action as Dual6Action);
      case 'protocols': return freeze(protocols(initial, action));
      case 'mtu': return traceMtu6Trial(initial, action as Mtu6Action).result;
      default: throw new InvalidTrial('profile', 'unsupported-profile');
    }
  } catch (error) {
    return refused(error);
  }
}
