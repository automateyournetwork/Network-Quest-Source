// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { lookupAdjacency, type NeighborBinding } from './adjacency.ts';
import { deriveFib, lookupFib, selectFib, validateFibPairs, type FibPair, type FibSelection } from './fib.ts';
import type { ForwardRewrite, ForwardRouter } from './forwarding.ts';
import { buildNetworkFrame } from './frame.ts';
import { parseIpv4Prefix } from './ipv4.ts';
import { buildIpv4Packet } from './ipv4-header.ts';
import { settleRib, type RibCandidate } from './rib.ts';
import { recordTranscript, type Transcript } from './transcript.ts';

/** NW05 v1. Only these R5 transit offers, settled changes and local arrivals participate. */
function freeze<T>(object: T): T {
  if (object && typeof object === 'object' && !Object.isFrozen(object)) {
    for (const item of Object.values(object)) freeze(item);
    Object.freeze(object);
  }
  return object;
}

const ip = (host: number) => '203.0.113.' + host;
const mac = (host: number) => '02:00:00:05:00:' + host.toString(16).padStart(2, '0');
const local = (host: number) => '192.0.2.' + host;
const remote = (host: number) => '198.51.100.' + host;
const wide = remote(0) + '/24', narrow = remote(0) + '/25', host = remote(7) + '/32';
const observer = 'R5', family = 'ipv4', vrf = 'HALL';
const commands = freeze({ rib: 'show ip route vrf HALL', fib: 'show ip cef vrf HALL' });

export const tribunalPackets = freeze({
  letter: { identification: 1, ingress: 'Gi0/2', source: local(31), destination: remote(7) },
  outer: { identification: 2, ingress: 'Gi0/3', source: local(31), destination: remote(200) },
  away: { identification: 3, ingress: 'Gi0/3', source: ip(26), destination: local(99) },
  partner: { identification: 4, ingress: 'Gi0/2', source: local(32), destination: remote(7) },
  collision: { identification: 5, ingress: 'Gi0/2', source: local(33), destination: remote(7) },
  other: { identification: 6, ingress: 'Gi0/2', source: local(31), destination: remote(8) },
  compare: { identification: 7, ingress: 'Gi0/2', source: local(31), destination: remote(200) },
} as const);
export type TribunalPacket = keyof typeof tribunalPackets;

export interface TribunalProfile {
  readonly router: ForwardRouter & { readonly pairs: readonly FibPair[] };
  readonly cache: readonly NeighborBinding[];
}

function fixed(prefix: string, nextHop: string): RibCandidate {
  return { prefix, source: 'static', nextHop, metric: null, unit: null };
}
function ospf(prefix: string, neighbor: number, metric: number): RibCandidate {
  return { prefix, source: 'ospf', nextHop: ip(neighbor), metric, unit: 'cost' };
}

/** Inputs only. Pair assignments illustrate a stable source and destination, with no vendor hash. */
export function tribunalProfile(): TribunalProfile {
  const ports = [6, 10, 14, 26].map((peer, i) => ({
    name: 'Gi0/' + i, id: 'c' + peer,
    link: { vrf, prefix: ip(peer - 2) + '/30', address: ip(peer - 1), mac: mac(peer - 1),
      peer: ip(peer), peerMac: mac(peer), link: 'up' as const, mtuBytes: 1500 },
  }));
  const candidates: Record<string, RibCandidate> = {
    s24: fixed(wide, ip(6)), o24: ospf(wide, 10, 30), b24: { ...fixed(wide, ip(14)), source: 'ebgp' },
    left: ospf(narrow, 10, 20), right: ospf(narrow, 26, 20), slow: ospf(narrow, 10, 21),
    s0: fixed('0.0.0.0/0', ip(14)),
    d24: { prefix: wide, source: 'eigrp-internal', nextHop: ip(26), metric: 3328, unit: 'classic-composite' },
    ignored: { ...fixed(host, ip(6)), source: 'unknown' }, last: { ...fixed(host, ip(6)), distanceOverride: 254 },
    outer: fixed(host, local(88)), middle: fixed(local(88) + '/32', local(89)),
    inner: fixed(local(89) + '/32', ip(6)), loop: fixed(local(89) + '/32', local(88)),
    self: fixed(local(88) + '/32', local(88)), extra: fixed(local(89) + '/32', local(90)),
    deep: fixed(local(90) + '/32', ip(6)),
  };
  for (const { id, name, link } of ports) candidates[id] = {
    prefix: link.prefix, source: 'connected', nextHop: null, metric: null, unit: null, interface: name,
  };
  return {
    router: { family, vrf, ospfMaximumPaths: 2, maxNextHopLookups: 3, candidates,
      interfaces: Object.fromEntries(ports.map(({ name, link }) => [name, link])),
      pairs: [
        { source: local(31), destination: remote(7), nextHop: ip(10) },
        { source: local(32), destination: remote(7), nextHop: ip(26) },
        { source: local(33), destination: remote(7), nextHop: ip(10) },
        { source: local(31), destination: remote(8), nextHop: ip(26) },
      ] },
    cache: ports.map(({ name, link }) => ({
      family, vrf, interface: name, ip: link.peer, mac: link.peerMac, learnedMs: 0, expiresMs: null,
    })),
  };
}

const profile = freeze(tribunalProfile());
const links = ['c6', 'c10', 'c14', 'c26'];
const interior = [...links, 'o24', 'left', 'right', 's0'];
const border = [...interior, 'b24'];
const base = [...border, 's24'];
const absent = base.filter(id => id !== 's0');
const single = base.filter(id => id !== 'left');
const unresolved = [...absent, 'outer', 'middle'];
const configurations = freeze({
  base, border, interior, dual: [...interior, 'd24'], unequal: [...single, 'slow'], single,
  wide: single.filter(id => id !== 'right'), absent, blocked: [...base, 'ignored'], host: [...base, 'last'],
  nested: [...unresolved, 'inner'], unresolved, cyclic: [...unresolved, 'loop'], self: [...absent, 'self'],
  limit: [...unresolved, 'extra', 'deep'],
});
export type TribunalConfiguration = keyof typeof configurations;

function invalid(reason: string, path: string) {
  return { outcome: 'authoring-error', reason, path, recoverable: true } as const;
}

function sameRows<T extends object>(a: readonly T[], b: readonly T[]) {
  return a.length === b.length && b.every(row => a.some(item => Object.keys(item).length === Object.keys(row).length
    && Object.keys(row).every(key => item[key as keyof T] === row[key as keyof T])));
}

function sameEntries<T extends object>(a: Readonly<Record<string, T>>, b: Readonly<Record<string, T>>) {
  return Object.keys(a).length === Object.keys(b).length && Object.keys(b).every(key =>
    !!a[key] && sameRows([a[key]], [b[key]!]));
}

/** Open an immutable exhibit. A stale cost, mapping or cache cannot silently change the lesson. */
export function openTribunal(configuration: TribunalConfiguration = 'base', input: TribunalProfile = profile) {
  if (!Object.hasOwn(configurations, configuration)) return invalid('unknown-configuration', '/configuration');
  const { router: source, cache } = input === profile ? input : structuredClone(input);
  if (!source?.vrf) return invalid('missing-vrf', '/vrf');
  if (!source.maxNextHopLookups) return invalid('missing-termination-rule', '/selection/recursion');
  if (!source.candidates || !source.interfaces) return invalid('incomplete-profile', '/tables');
  const candidates: ForwardRouter['candidates'] = Object.fromEntries(
    configurations[configuration].map(id => [id, source.candidates[id]!]));
  const router = { ...source, candidates };
  const rib = settleRib(router);
  if (rib.outcome !== 'accepted') {
    const path = '/tables/candidates/' + rib.id + (rib.reason === 'dangling-interface' ? '/interface' : '');
    return invalid(rib.reason, path);
  }
  const fib = deriveFib(rib);
  const pairs = router.pairs;
  const check = validateFibPairs(fib, pairs, Object.values(tribunalPackets));
  if (check.outcome !== 'accepted') {
    const i = profile.router.pairs.findIndex(p => !pairs?.some(q =>
      q.source === p.source && q.destination === p.destination && q.nextHop === p.nextHop));
    return invalid(check.reason, '/tables/pairs/' + Math.max(i, 0) + (check.reason === 'invalid-pair-member' ? '/nextHop' : ''));
  }
  if (input !== profile && (source.family !== family || source.vrf !== vrf || source.maxNextHopLookups !== 3
    || source.ospfMaximumPaths !== 2 || !sameEntries(source.candidates, profile.router.candidates)
    || !sameEntries(source.interfaces, profile.router.interfaces) || !sameRows(pairs, profile.router.pairs)
    || !Array.isArray(cache) || !sameRows(cache, profile.cache))) return invalid('conflicting-hall-profile', '/tables');

  const rack: (ForwardRewrite & { readonly id: string; readonly connected: string })[] = [];
  for (const port of Object.values(router.interfaces)) {
    const route = selectFib(fib, { source: port.address, destination: port.peer });
    if (route.outcome !== 'selected') return invalid('missing-connected-link', '/topology/interfaces');
    const hit = lookupAdjacency(router, route, cache, 0);
    if (hit.outcome !== 'hit') return invalid('missing-rewrite', '/tables/cache');
    rack.push({ id: 'a' + port.peer.split('.').at(-1), ...hit.rewrite, connected: route.prefix });
  }
  const entries = fib.entries.map(row => ({ ...row,
    adjacency: rack.find(item => item.nextHop === row.immediate && item.interface === row.interface)?.id ?? null }));
  const activePairs = pairs.filter(pair => {
    const result = selectFib(fib, pair, pairs);
    return result.outcome === 'selected' && result.memberKey !== null;
  });
  return freeze({ outcome: 'accepted', configuration, observer, commands, router, candidates, pairs, activePairs,
    rib, fib: { ...fib, entries }, rack, cache, reply: null } as const);
}
export type TribunalView = Extract<ReturnType<typeof openTribunal>, { outcome: 'accepted' }>;

type Change = { readonly type: 'change'; readonly withdraw: readonly string[]; readonly offer: readonly string[] };
type Probe = { readonly type: 'lookup-prefix'; readonly destination: string };
type Send = { readonly type: 'predict-send'; readonly packet: TribunalPacket };
type Prompt = Change | Probe | Send;

function change(before: TribunalConfiguration, after: TribunalConfiguration): Change {
  const from = configurations[before], to = configurations[after];
  return { type: 'change', withdraw: from.filter(id => !to.includes(id)), offer: to.filter(id => !from.includes(id)) };
}
const probe = (destination: string): Probe => ({ type: 'lookup-prefix', destination });
const send = (packet: TribunalPacket): Send => ({ type: 'predict-send', packet });
const hearing = ['letter', 'outer', 'away', 'letter', 'partner', 'partner'] as const;

/** Public prompts contain no predictions. A change can be inspected before submitting the next decision. */
export const tribunalStations = freeze([
  { id: 'edge', initial: 'base', steps: [probe(remote(127)), probe(remote(128))] },
  { id: 'withdraw', initial: 'base', steps: [change('base', 'border'), send('outer'), change('border', 'interior'), send('outer')] },
  { id: 'protocols', initial: 'interior', steps: [change('interior', 'dual'), send('compare')] },
  { id: 'cost', initial: 'base', steps: [change('base', 'unequal'), send('letter')] },
  { id: 'members', initial: 'base', steps: [change('base', 'single'), send('letter'), change('single', 'wide'), send('letter')] },
  { id: 'default', initial: 'base', steps: [change('base', 'absent'), probe(local(99))] },
  { id: 'ignore', initial: 'base', steps: [change('base', 'blocked'), send('letter')] },
  { id: 'install', initial: 'base', steps: [change('base', 'host'), send('letter')] },
  { id: 'restore', initial: 'unresolved', steps: [change('unresolved', 'nested'), send('letter')] },
  { id: 'broken', initial: 'nested', steps: [change('nested', 'unresolved'), send('letter')] },
  { id: 'cycle', initial: 'unresolved', steps: [change('unresolved', 'cyclic'), send('letter')] },
  { id: 'self', initial: 'absent', steps: [change('absent', 'self'), send('letter')] },
  { id: 'depth', initial: 'nested', steps: [change('nested', 'limit'), send('letter')] },
  { id: 'collision', initial: 'base', steps: [send('letter'), send('collision'), send('other'), send('collision')] },
] as const);
export type TribunalStation = typeof tribunalStations[number];

export interface TribunalBoard {
  readonly winner: string;
  readonly sourceReason: string;
  readonly members: readonly string[];
  readonly memberReason: string;
  readonly resolve: string;
  readonly connected: string;
  readonly adjacency: string;
  readonly stability: string;
}
type Prediction = {
  readonly type: 'prepare' | 'predict-send';
  readonly packet: TribunalPacket;
  readonly prefix: string | null;
  readonly route: string | null;
  readonly reason: string;
  readonly adjacency?: string;
  readonly resolution?: readonly string[];
};
export type TribunalStep = Change | (Probe & { readonly prefix: string | null }) | Prediction
  | { readonly type: 'release'; readonly packet: 'letter' };
export type TribunalAction = { readonly type: 'open' } | { readonly type: 'inspect' }
  | { readonly type: 'tribunal'; readonly board: TribunalBoard; readonly steps: readonly TribunalStep[] }
  | { readonly type: 'station'; readonly id?: TribunalStation['id']; readonly steps: readonly TribunalStep[] };
export interface TribunalInitial {
  readonly configuration?: TribunalConfiguration;
  readonly attempt?: number;
  readonly origin?: 'direct' | 'IC-E1' | 'IC-E2' | 'IC-E3';
  readonly retained?: readonly { readonly case: string; readonly attempt: number; readonly current: false }[];
}

function network(prefix: string | null) {
  if (prefix === null) return null;
  const parsed = parseIpv4Prefix(prefix);
  return parsed.outcome === 'accepted' ? parsed.network : undefined;
}
function sequence(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((name, index) => name === b[index]);
}
function sameSet(a: readonly string[], b: readonly string[]) {
  return sequence([...a].sort(), [...b].sort());
}
function matches(prompt: Prompt | undefined, step: TribunalStep) {
  switch (step.type) {
    case 'change': return prompt?.type === step.type && sameSet(step.offer, prompt.offer) && sameSet(step.withdraw, prompt.withdraw);
    case 'lookup-prefix': return prompt?.type === step.type && prompt.destination === step.destination;
    case 'predict-send': return prompt?.type === step.type && prompt.packet === step.packet;
    default: return false;
  }
}

function changed(view: TribunalView, edit: Change) {
  const active = Object.keys(view.candidates).filter(id => !edit.withdraw.includes(id)).concat(edit.offer);
  return (Object.keys(configurations) as TribunalConfiguration[]).find(key => sameSet(active, configurations[key]));
}

function select(view: TribunalView, packet: TribunalPacket) {
  const route = selectFib(view.fib, tribunalPackets[packet], view.pairs);
  if (route.outcome !== 'selected') return null;
  const envelope = view.rack.find(row => row.nextHop === route.immediate && row.interface === route.entry.interface);
  return envelope ? { route, envelope } : null;
}

function comparison(view: TribunalView) {
  const broad = select(view, 'outer'), specific = select(view, 'letter');
  if (!broad || !specific) return null;
  return {
    winner: broad.route.entry.route, sourceReason: 'lower-distance-same-prefix',
    members: specific.route.members.map(row => row.route), memberReason: 'equal-cost-same-ospf-class',
    resolve: broad.route.immediate, connected: broad.envelope.connected, adjacency: broad.envelope.id,
    stability: 'same-pair-same-path',
  };
}

function checkBoard(board: TribunalBoard, actual: TribunalBoard) {
  if (board.winner !== actual.winner) return 'static-beats-ebgp-same-prefix';
  if (board.sourceReason !== actual.sourceReason) return 'compare-sources-by-distance';
  if (!sameSet(board.members, actual.members)) return 'missing-equal-cost-member';
  if (board.memberReason !== actual.memberReason) return 'incomparable-protocol-metrics';
  if (board.stability !== actual.stability) return 'stable-pair-cannot-alternate';
  if (board.resolve !== actual.resolve || network(board.connected) !== actual.connected) return 'wrong-connected-prefix';
  return board.adjacency === actual.adjacency ? null : 'wrong-connected-rewrite';
}

/** Explain the observed comparison. A longer installed match and the source contest are separate decisions. */
function explanation(view: TribunalView, route: FibSelection, station: boolean) {
  const selected = view.rib.installed.find(row => row.route === route.entry.route)!;
  if (route.prefix === '0.0.0.0/0') return 'only-default-matches';
  if (!station) return route.prefix === wide ? 'outside-more-specific' : 'longest-installed-prefix';
  if (route.entry.resolution.length > 2) return 'recursive-connected-terminal';
  const refusal = view.rib.excluded.find(row => row.reason !== 'higher-ad' && row.reason !== 'higher-ospf-cost');
  if (refusal) return refusal.reason;
  if (view.rib.excluded.some(row => row.reason === 'higher-ospf-cost')) return 'lower-ospf-cost';
  if (route.memberKey) return 'stable-pair-lookup';
  if (route.prefix === narrow) return 'only-remaining-member';
  if (route.prefix === wide) {
    if (selected.source === 'static') return 'more-specific-withdrawn';
    return view.rib.excluded.some(row => row.path.includes(selected.route)) ? 'lower-distance-same-prefix' : 'last-eligible-source';
  }
  return 'longest-installed-prefix';
}

type Decision = NonNullable<ReturnType<typeof select>>;
function checkPrediction(step: Prediction, { route, envelope }: Decision, reason: string, station: boolean, repeated: boolean) {
  const prefix = network(step.prefix);
  const path = prefix === route.prefix && step.route === route.entry.route;
  const rewrite = step.adjacency === envelope.id;
  const resolved = step.resolution && sequence(step.resolution, route.entry.resolution);
  if (path && step.reason === reason && (rewrite || (step.adjacency === undefined
    && step.type !== 'prepare' && (!station || reason === 'stable-pair-lookup')))
    && (resolved || (step.resolution === undefined && reason !== 'recursive-connected-terminal'))) return null;
  if (!station) {
    if (step.packet === 'away') return 'default-is-installed';
    if (step.packet === 'outer') return 'destination-outside-prefix';
    if (!path && step.reason === 'lowest-distance') return 'distance-does-not-override-longer-prefix';
    if (prefix !== route.prefix || step.reason !== reason) return 'selection-requires-longest-installed-prefix';
    if (!path) return repeated ? 'stable-pair-cannot-alternate' : 'wrong-pinned-member';
    return 'wrong-rewrite-for-pinned-pair';
  }
  switch (reason) {
    case 'lower-distance-same-prefix':
      return step.packet === 'compare' ? 'incomparable-protocol-metrics' : 'ebgp-lower-distance-than-ospf';
    case 'lower-ospf-cost': return 'cost-removes-member';
    case 'distance-255': return 'unusable-distance';
    case 'recursive-connected-terminal': return 'requires-terminal-next-hop';
    case 'recursive-cycle': return 'cycle-has-no-connected-terminal';
    case 'stable-pair-lookup': return 'distinct-pairs-can-collide';
    default: return reason;
  }
}

const hex = (bytes: readonly number[]) => bytes.map(n => n.toString(16).padStart(2, '0')).join('');

/** The rider keeps the full G1 recording. Group its finer-grained observations for the NW05 exhibit. */
function transit(view: TribunalView, packet: TribunalPacket, attempt: number, atMs: number, decision: Decision) {
  const { configuration, router, cache } = view;
  const { identification, ingress, source, destination } = tribunalPackets[packet];
  const port = router.interfaces[ingress];
  if (!port?.peerMac) return invalid('missing-ingress', '/topology/interfaces');
  const ip = buildIpv4Packet({ source, destination, identification, ttl: 62, protocol: 17,
    payload: Uint8Array.of(0x9c, 0x40, 0x9c, 0x41, 0, 10, 0, 0, 0x4e, 0x51) });
  if (ip.outcome !== 'accepted') return invalid(ip.reason, '/packets/' + packet);
  const frame = buildNetworkFrame({ src: port.peerMac, dst: port.mac, protocol: 'ipv4', payload: ip.bytes });
  if (frame.outcome !== 'accepted') return invalid(frame.reason, '/packets/' + packet);
  const record = recordTranscript({ router, cache, observer, atMs, entryLifetimeMs: 60000, ingress, frame: frame.bytes,
    room: 'spec007:W05', profile: 'spec007:hall-v1', configuration, attempt, id: ['hall', configuration, attempt, atMs].join('-') });
  if (record.outcome !== 'recorded') return invalid(record.reason, '/packets/' + packet);

  const removed = record.steps.find(step => step.event.type === 'ethernet.removed')?.event;
  const mtu = record.steps.find(step => step.event.type === 'mtu.checked')?.event;
  const hit = record.steps.find(step => step.event.type === 'arp.hit')?.event;
  const end = record.steps.at(-1)!;
  const { selection, packet: sent } = end.after;
  const { wire } = end;
  const { envelope } = decision;
  if (removed?.type !== 'ethernet.removed' || mtu?.type !== 'mtu.checked' || mtu.result !== 'fits'
    || hit?.type !== 'arp.hit' || hit.ip !== envelope.nextHop || hit.mac !== envelope.dst
    || !selection || selection.entry.route !== decision.route.entry.route || end.event.type !== 'ethernet.sent'
    || sent?.family !== 'ipv4' || wire?.protocol !== 'ipv4' || hex(wire.bytes.slice(0, 14)) !== envelope.headerHex) {
    return invalid('incomplete-send', '/packets/' + packet);
  }
  const { entry, matches, prefix, memberKey, immediate } = selection;
  const { ttl, checksum: checksumHex } = sent.header;
  const events = [
    { type: 'link.received', atMs, layer: 1, interface: ingress, delivery: 'valid' },
    { type: 'frame.accepted', atMs, layer: 2, packet, dst: frame.dst, fcsHex: frame.fcs.replaceAll(' ', ''), integrity: 'valid' },
    { type: 'frame.removed', atMs, layer: 2, ethernetBytes: removed.headerBytes, padBytes: removed.paddingBytes, fcsBytes: removed.fcsBytes },
    { type: 'ipv4.valid', atMs, layer: 3, source, destination, version: ip.header.version,
      length: ip.header.totalLength, ttl: ip.header.ttl, checksumHex: ip.header.checksum },
    { type: 'vrf.selected', atMs, vrf, family, configuration, ingress, observer, attempt },
    { type: 'ingress.policy', atMs, acl: null, urpf: null, outsideNat: null },
    { type: 'fib.selected', atMs, pbr: null, matches, prefix, route: entry.route, memberKey },
    { type: 'next-hop.resolved', atMs, path: entry.resolution, immediate, interface: entry.interface },
    { type: 'ipv4.decremented', atMs, ttl, checksumHex },
    { type: 'mtu.passed', atMs, mtuBytes: mtu.mtuBytes, length: mtu.packetBytes },
    { type: 'egress.policy', atMs, insideNat: null, acl: null },
    { type: 'adjacency.hit', atMs, adjacency: envelope.id, nextHop: hit.ip, headerHex: envelope.headerHex, arpRequests: 0 },
    { type: 'frame.sent', atMs, layer: 2, packet, interface: end.event.interface, src: wire.src, dst: wire.dst, ttl,
      checksumHex, fcsHex: wire.fcs.replaceAll(' ', ''), frameHex: hex(wire.bytes) },
  ] as const;
  return { outcome: 'sent', events, record } as const;
}

type Outcome = 'observed' | 'prepared' | 'accepted' | 'rejected' | 'authoring-error';
type Proof = 'spec007:O05' | null;
type Dispatch = 'held' | 'released' | null;
type Transit = Extract<ReturnType<typeof transit>, { outcome: 'sent' }>;
export type TribunalEvent = Transit['events'][number] | Readonly<{ atMs: number } & (
  | { type: 'profile.invalid'; path: string }
  | { type: 'content.refused'; reason: string; recoverable: true }
  | { type: 'tables.shown'; observer: string; family: string; vrf: string; attempt: number;
      configuration: TribunalConfiguration; view: TribunalConfiguration; commands: typeof commands; reply: null }
  | { type: 'board.shown'; comparison: TribunalBoard }
  | { type: 'offers.changed'; withdraw: readonly string[]; offer: readonly string[]; configuration: TribunalConfiguration }
  | { type: 'envelope.checked'; packet: 'letter'; prefix: string; expectedAdjacency: string; submitted: string | null;
      valid: boolean; headerHex: string }
  | { type: 'dispatch.held' | 'dispatch.released'; path: 'Birch'; packet: 'letter'; prepared: boolean; reason: string | null }
  | { type: 'prefix.shown'; destination: string; matches: readonly string[]; prefix: string | null; member: null;
      reason?: 'no-installed-match' }
  | { type: 'choice.shown'; packet: TribunalPacket; route: string; reason: string }
  | { type: 'answer.checked'; outcome: 'accepted' | 'rejected'; reason: string | null; proof: Proof }
)>;

/** Replay a prefix of the learner's actions from a fresh, settled initial configuration.
 * Only released sends create recordings. Replaying an unchanged prefix has no external effects.
 * A probe or collision exercise checks its entire sample together. Core predictions stop at the first fault. */
export function evaluateTribunal(action: TribunalAction, initial: TribunalInitial = {}, input: TribunalProfile = profile) {
  const { configuration = 'base', attempt = 1, origin = 'direct' } = initial;
  const events: TribunalEvent[] = [], records: Transcript[] = [], views: TribunalView[] = [], sent: TribunalPacket[] = [];
  const retained = (initial.retained ?? []).map(row => ({ case: row.case, attempt: row.attempt, current: false as const }));
  let dispatch: Dispatch = null;
  let atMs = 0;

  function finish(outcome: Outcome, reason: string | null = null) {
    const failed = outcome === 'rejected';
    const proof: Proof = outcome === 'accepted' && action.type === 'tribunal' ? 'spec007:O05' : null;
    if (outcome === 'accepted' || outcome === 'rejected') events.push({ type: 'answer.checked', atMs, outcome, reason, proof });
    const view = views.at(-1)?.configuration ?? null;
    const residual = { configuration: view ?? configuration, atMs, view, sent: sent as readonly TribunalPacket[],
      dispatch, retry: failed, inspect: view !== null, learnerFailure: failed, proof, earlierCredit: false, saveWrites: 0,
      reply: null, delivery: 'unverified', arpRequests: 0, cacheChanged: false, retained,
      staleViews: views.slice(0, -1).map(row => row.configuration) } as const;
    return freeze({ outcome, reason, residual, events: events as readonly TribunalEvent[],
      records: records as readonly Transcript[], views: views as readonly TribunalView[] } as const);
  }

  function refuse(error: ReturnType<typeof invalid>) {
    atMs = 0;
    views.length = records.length = sent.length = events.length = 0;
    dispatch = null;
    events.push({ type: 'profile.invalid', atMs, path: error.path },
      { type: 'content.refused', atMs, reason: error.reason, recoverable: true });
    return finish('authoring-error', error.reason);
  }
  function show(view: TribunalView) {
    views.push(view);
    events.push({ type: 'tables.shown', atMs, observer, family, vrf, attempt, configuration: view.configuration,
      view: view.configuration, commands, reply: null });
  }

  if (!Number.isSafeInteger(attempt) || attempt < 1) return refuse(invalid('invalid-attempt', '/attempt'));
  const start = openTribunal(configuration, input);
  if (start.outcome !== 'accepted') return refuse(start);
  let view = start;
  show(view);
  if (action.type === 'inspect' || action.type === 'open') return finish('observed');

  const steps = [...action.steps];
  let boardFault: string | null = null;
  let station: TribunalStation | undefined;
  if (action.type === 'station') {
    if (!steps.length) return finish('observed');
    station = tribunalStations.find(row => row.initial === configuration && (action.id === undefined || action.id === row.id)
      && (row.id !== 'collision' || steps.every(step => step.type === 'predict-send' && step.adjacency === undefined))
      && steps.every((step, index) => matches(row.steps[index], step)));
    if (!station) return finish('rejected', 'wrong-station-sequence');
  } else {
    if (configuration !== 'base') return finish('rejected', 'wrong-hearing');
    const actual = comparison(view);
    if (!actual) return refuse(invalid('incomplete-board', '/tables'));
    events.push({ type: 'board.shown', atMs, comparison: actual });
    boardFault = checkBoard(action.board, actual);
    if (origin === 'IC-E2') {
      dispatch = 'held';
      const first = steps.shift();
      const decision = select(view, 'letter');
      if (!decision) return refuse(invalid('missing-courier-route', '/tables'));
      let fault: string | null = 'prepare-envelope-before-release';
      if (first?.type === 'prepare' && first.packet === 'letter') {
        const { route, envelope } = decision;
        fault = checkPrediction(first, decision, explanation(view, route, false), false, false);
        events.push({ type: 'envelope.checked', atMs, packet: 'letter', prefix: route.prefix,
          expectedAdjacency: envelope.id, submitted: first.adjacency ?? null, valid: fault === null, headerHex: envelope.headerHex });
        if (!fault && !steps.length) return finish('prepared');
        if (!fault && steps[0]?.type === 'release' && steps[0].packet === 'letter') {
          steps[0] = { ...first, type: 'predict-send' };
        } else fault ??= 'prepare-envelope-before-release';
      }
      events.push({ type: fault ? 'dispatch.held' : 'dispatch.released', atMs, path: 'Birch',
        packet: 'letter', prepared: !fault, reason: fault });
      if (fault) return finish('rejected', fault);
      dispatch = 'released';
    }
  }

  let sampleFault: string | null = null;
  let afterChange = false;
  for (const [index, step] of steps.entries()) {
    if (!station && (step.type !== 'predict-send' || step.packet !== hearing[index])) return finish('rejected', 'wrong-hearing');
    if (!afterChange) atMs++;
    afterChange = step.type === 'change';
    if (step.type === 'change') {
      const next = changed(view, step);
      if (!next) return finish('rejected', 'unknown-change');
      const updated = openTribunal(next, input);
      if (updated.outcome !== 'accepted') return refuse(updated);
      events.push({ type: 'offers.changed', atMs, withdraw: [...step.withdraw], offer: [...step.offer], configuration: next });
      view = updated;
      show(view);
    } else if (step.type === 'lookup-prefix') {
      const probe = lookupFib(view.fib, step.destination);
      if (probe.outcome === 'authoring-error') return refuse(invalid(probe.reason, '/destination'));
      events.push({ type: 'prefix.shown', atMs, destination: probe.destination, matches: probe.matches, prefix: probe.prefix,
        member: null, ...(probe.outcome === 'no-match' ? { reason: probe.reason } : {}) });
      if (network(step.prefix) !== probe.prefix) sampleFault = probe.prefix ? 'wrong-coverage-edge' : 'no-installed-match';
    } else if (step.type === 'predict-send') {
      const decision = select(view, step.packet);
      if (!decision) return refuse(invalid('missing-send-route', '/tables'));
      const result = transit(view, step.packet, attempt, atMs, decision);
      if (result.outcome !== 'sent') return refuse(result);
      const reason = explanation(view, decision.route, !!station);
      const fault = boardFault ?? checkPrediction(step, decision, reason, !!station, sent.includes(step.packet));
      events.push(...result.events, { type: 'choice.shown', atMs, packet: step.packet, route: decision.route.entry.route, reason });
      sent.push(step.packet);
      records.push(result.record);
      if (fault && station?.id !== 'collision') return finish('rejected', fault);
      sampleFault ??= fault;
    } else return finish('rejected', 'wrong-hearing');
  }
  if (steps.length !== (station?.steps.length ?? hearing.length)) return finish('observed');
  return sampleFault ? finish('rejected', sampleFault) : finish('accepted');
}

export type TribunalResult = ReturnType<typeof evaluateTribunal>;
