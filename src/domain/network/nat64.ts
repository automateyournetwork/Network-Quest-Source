// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';
import { ipv6Contains, parseIpv6Address, parseIpv6Prefix } from './ipv6.ts';
import { InvalidTrial } from './ipv6-routing-mtu.ts';
import { accepted, check, ipv4, ipv6, keys, list, observed, press, record, rejected, server, synthesis,
  translationPrefix, valid, wellKnown, type Control, type Inspection, type Result } from './nat64-model.ts';
import { bridge, type BridgeAction, type BridgeResult } from './nat64-bridge.ts';
import { gallery, sizes, type ViewResult } from './nat64-views.ts';

export { bridgeStart, bridgeRows, type BridgeAction, type BridgeEvent, type BridgeResult,
  type Nat64Binding, type Nat64Session } from './nat64-bridge.ts';
export { bridgeRequest, bridgeReply, type Nat64Endpoint, type Nat64Packet } from './nat64-packet.ts';
export { galleryStart, sizesStart, type ViewEvent, type ViewResult } from './nat64-views.ts';

export type Dns64Action = Inspection | { readonly type: 'synthesize'; readonly address: string };
export type NativeAction = Inspection | { readonly type: 'select'; readonly path: string };
type Rejection = { type: 'prediction.rejected'; reason: string };
type Dns64Event = Readonly<Rejection
  | { type: 'dns.aaaa'; name: string; answer: 'NOERROR/NODATA'; soaTTL: number }
  | { type: 'dns.a'; name: string; address: string; ttlSeconds: number }
  | { type: 'dns.synthesized'; name: string; prefix: string; octetsHex: string; address: string; ttlSeconds: number }
  | { type: 'prefix.display'; prefix: string; server: string; eligible: false }
>;
type NativeEvent = Readonly<Rejection
  | { type: 'dns.answer'; a: readonly string[]; aaaa: readonly [] }
  | { type: 'dns.answer'; aaaa: readonly string[]; synthesized: false }
  | { type: 'native.request' | 'native.reply'; src: string; dst: string }
  | { type: 'native.path'; family: 'ipv6'; dst: string }
>;
type Graded<E, R> = Result<E, R, 'accepted'> | Result<E, R, 'rejected'>;
export type Dns64Result = Control
  | Graded<Dns64Event, { answer: string; bindings: readonly []; sentToTranslator: false }>
  | Result<Dns64Event, { actualTranslation: false; bindings: readonly [] }, 'observed'>;
export type NativeResult = Control
  | Graded<NativeEvent, { family: 'ipv4'; bindings: readonly []; delivered: true }>
  | Result<NativeEvent, { family: 'ipv6'; bindings: readonly []; synthesized: false }, 'observed'>;
export type Nat64Profile = 'dns' | 'bridge' | 'native' | 'gallery' | 'sizes';
export type Nat64Action = Dns64Action | BridgeAction | NativeAction;
export type Nat64Result = Dns64Result | BridgeResult | NativeResult | ViewResult;
export type Nat64Event = Nat64Result['events'][number];

export function dns64Start(view: 'press' | 'notation' = 'press') {
  return view === 'press' ? { request: press } as const : { exhibit: 'well-known prefix' } as const;
}
export function nativeStart(view: 'press' | 'tower' = 'press') {
  const tower = '2001:db8:22:3::a';
  return view === 'press' ? { name: press } as const : { name: 'tower.example.', resolver: 'DNS64', a: server, aaaa: tower,
    service: [server, tower], useNativeIfAvailable: true } as const;
}

function dns(initial: unknown, action: Dns64Action): Dns64Result {
  if (keys(initial, 'exhibit')) {
    check(initial.exhibit === 'well-known prefix' && (action.type === 'inspect' || action.type === 'validate'), 'exhibit');
    return action.type === 'validate' ? valid() : observed(
      [{ type: 'prefix.display', prefix: wellKnown, server, eligible: false }], { actualTranslation: false, bindings: [] });
  }
  if (action.type === 'validate' && keys(initial, 'request', 'replacePath', 'withValue')) {
    check(initial.request === press && initial.replacePath === 'topology.networkSpecificPrefix', 'replacePath');
    translationPrefix(initial.withValue);
    return valid();
  }
  check(keys(initial, 'request') && initial.request === press, 'initial');
  if (action.type === 'validate') return valid();
  check(keys(action, 'type', 'address') && action.type === 'synthesize' && typeof action.address === 'string', 'action');

  // RFC 6147 §§5.1.1, 5.1.6–7. The AAAA lookup returned NODATA.
  // Construct an answer from the single A record. No packet has left yet.
  const name = initial.request, soaTTL = 180, ttlSeconds = 300;
  const { address, value, prefix, octetsHex } = synthesis();
  const events: Dns64Event[] = [
    { type: 'dns.aaaa', name, answer: 'NOERROR/NODATA', soaTTL },
    { type: 'dns.a', name, address: server, ttlSeconds },
    { type: 'dns.synthesized', name, prefix: prefix.network, octetsHex, address, ttlSeconds: Math.min(ttlSeconds, soaTTL) },
  ];
  const state = { answer: address, bindings: [], sentToTranslator: false } as const;
  const proposal = parseIpv6Address(action.address);
  if (proposal.outcome === 'accepted' && proposal.value === value) return accepted(events, state);
  const reserved = parseIpv6Prefix(wellKnown);
  check(reserved.outcome === 'accepted', 'wellKnown');
  const reason = proposal.outcome !== 'accepted' ? proposal.reason
    : ipv6Contains(reserved, proposal.value) ? 'well-known-prefix-excludes-non-global'
    : !ipv6Contains(prefix, proposal.value) ? 'wrong-translation-prefix'
    : proposal.hex128.endsWith(octetsHex.match(/../g)!.reverse().join('')) ? 'wrong-octet-order' : 'wrong-embedded-address';
  events.push({ type: 'prediction.rejected', reason });
  return rejected(events, state);
}

function native(initial: unknown, action: NativeAction): NativeResult {
  if (keys(initial, 'name', 'resolver', 'a', 'aaaa', 'service', 'useNativeIfAvailable')) {
    const tower = ipv6(initial.aaaa, 'aaaa').address;
    check(initial.name === 'tower.example.' && initial.resolver === 'DNS64' && initial.useNativeIfAvailable === true &&
      initial.a === server && tower === '2001:db8:22:3::a' && list(initial.service, 2) && initial.service[0] === initial.a &&
      ipv6(initial.service[1], 'service').address === tower, 'initial');
    check(action.type === 'inspect' || action.type === 'validate', 'action');
    // A usable AAAA suppresses synthesis in this resolver profile.
    return action.type === 'validate' ? valid() : observed([
      { type: 'dns.answer', aaaa: [tower], synthesized: false }, { type: 'native.path', family: 'ipv6', dst: tower },
    ], { family: 'ipv6', bindings: [], synthesized: false });
  }
  check(keys(initial, 'name') && initial.name === press, 'initial');
  if (action.type === 'validate') return valid();
  check(keys(action, 'type', 'path') && action.type === 'select' && typeof action.path === 'string', 'action');

  // RFC 4213 §2. Press has only A, and the dual-stack Quay has working
  // IPv4 routes in both directions. The prediction cannot change the path.
  const src = '192.0.2.10', dst = server;
  const outbound = parseIpv4Prefix('198.51.100.0/24'), inbound = parseIpv4Prefix('192.0.2.0/24');
  check(outbound.outcome === 'accepted' && ipv4Contains(outbound, ipv4(dst, 'dst').value) &&
    inbound.outcome === 'accepted' && ipv4Contains(inbound, ipv4(src, 'src').value), 'routes');
  const events: NativeEvent[] = [{ type: 'dns.answer', a: [dst], aaaa: [] }, { type: 'native.request', src, dst },
    { type: 'native.reply', src: dst, dst: src }];
  const state = { family: 'ipv4', bindings: [], delivered: true } as const;
  const address = parseIpv4Address(action.path);
  if (action.path === 'native-ipv4' || (address.outcome === 'accepted' && address.address === dst)) return accepted(events, state);
  const reason = action.path === 'nat64' ? 'native-ipv4-available' : action.path === 'native-ipv6' ? 'no-native-ipv6-address' : 'wrong-native-path';
  events.push({ type: 'prediction.rejected', reason });
  return rejected(events, state);
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function evaluate(profile: Nat64Profile, initial: unknown, action: Nat64Action): Nat64Result {
  check(record(action) && Object.hasOwn(action, 'type'), 'action');
  if (action.type === 'inspect' || action.type === 'validate') check(keys(action, 'type'), 'action');
  switch (profile) {
    case 'dns':
      check(action.type === 'synthesize' || action.type === 'inspect' || action.type === 'validate', 'action');
      return dns(initial, action);
    case 'native':
      check(action.type === 'select' || action.type === 'inspect' || action.type === 'validate', 'action');
      return native(initial, action);
    case 'bridge':
      check(action.type === 'exchange' || action.type === 'receive' || action.type === 'inspect' || action.type === 'validate', 'action');
      return bridge(initial, action);
    case 'gallery':
      check(action.type === 'inspect' || action.type === 'validate', 'action');
      return gallery(initial, action.type === 'validate');
    case 'sizes':
      check(action.type === 'inspect', 'action');
      return sizes(initial);
    default: throw new InvalidTrial('profile', 'unsupported-profile');
  }
}

/** NW23 v1. W23 combines only the three current accepted components.
 * Snapshots are local copies. No station or standalone receive can file O23. */
export function runNat64Trial(profile: 'dns', initial: unknown, action: Dns64Action): Dns64Result;
export function runNat64Trial(profile: 'bridge', initial: unknown, action: BridgeAction): BridgeResult;
export function runNat64Trial(profile: 'native', initial: unknown, action: NativeAction): NativeResult;
export function runNat64Trial(profile: 'gallery' | 'sizes', initial: unknown, action: Inspection): ViewResult;
export function runNat64Trial(profile: Nat64Profile, initial: unknown, action: Nat64Action): Nat64Result;
export function runNat64Trial(profile: Nat64Profile, initial: unknown, action: Nat64Action): Nat64Result {
  try {
    return freeze(evaluate(profile, initial, action));
  } catch (error) {
    if (!(error instanceof InvalidTrial)) throw error;
    const reason = error.message;
    return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'scenario.refused', field: error.field, reason }],
      residual: { unchanged: true, learnerFailure: false, recovery: 'correct-input-and-reload', credit: 'none', retry: true, saveWrites: 0 } });
  }
}
