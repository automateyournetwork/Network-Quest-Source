// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix, type Ipv4Address, type Ipv4Prefix } from './ipv4.ts';
import { ipv6Contains, parseIpv6Address, parseIpv6Prefix, type Ipv6Address, type Ipv6Prefix } from './ipv6.ts';

/** NW05, Cisco IOS XE 26 Basic IP Routing, Static Routes, Table 1 (selected entries). */
export const IOS_XE_DISTANCE = Object.freeze({
  connected: 0, static: 1, 'eigrp-summary': 5, ebgp: 20, 'eigrp-internal': 90, ospf: 110,
  'is-is': 115, rip: 120, 'eigrp-external': 170, ibgp: 200, unknown: 255,
});

export type RibFamily = 'ipv4' | 'ipv6';

export interface RibInterface {
  readonly vrf: string;
  readonly prefix: string;
  readonly address: string;
  readonly peer: string;
  readonly link: 'up' | 'down';
}

export interface RibCandidate {
  readonly prefix: string;
  readonly source: 'connected' | 'static' | 'ospf' | 'ebgp' | 'eigrp-internal' | 'unknown';
  readonly metric: number | null;
  readonly unit: 'cost' | 'classic-composite' | null;
  readonly nextHop: string | null;
  readonly interface?: string;
  readonly distanceOverride?: number;
}

/** One router, one VRF and one family per snapshot. Withdrawing a route removes its offer. */
export interface RibInput {
  readonly family: RibFamily;
  readonly vrf: string;
  readonly interfaces: Readonly<Record<string, RibInterface>>;
  readonly candidates: Readonly<Record<string, RibCandidate>>;
  readonly ospfMaximumPaths: number;
  readonly maxNextHopLookups: number;
}

export interface RibRoute extends Omit<RibCandidate, 'interface' | 'distanceOverride'> {
  readonly route: string;
  readonly ad: number;
  readonly interface: string;
  readonly resolution: readonly string[];
  /** Terminal IP on that link. Attached routes use the packet's destination at lookup time. */
  readonly immediate: string | null;
}

export interface RibExclusion {
  readonly route: string;
  readonly reason: 'distance-255' | 'no-next-hop-route' | 'recursive-cycle' | 'depth-exceeded'
    | 'interface-down' | 'not-connected-peer' | 'higher-ospf-cost' | 'higher-ad';
  readonly path: readonly string[];
}

export interface SettledRib {
  readonly outcome: 'accepted';
  readonly family: RibFamily;
  readonly vrf: string;
  readonly installed: readonly RibRoute[];
  readonly excluded: readonly RibExclusion[];
}

type Problem = 'missing-vrf' | 'invalid-family' | 'missing-termination-rule' | 'invalid-path-limit'
  | 'invalid-interfaces' | 'invalid-interface' | 'dangling-interface' | 'invalid-candidates'
  | 'invalid-candidate' | 'invalid-prefix' | 'invalid-metric' | 'invalid-distance' | 'invalid-next-hop'
  | 'missing-exit-interface' | 'ambiguous-recursion' | 'ambiguous-selection';

export interface RibError {
  readonly outcome: 'authoring-error';
  readonly reason: Problem;
  readonly id?: string;
}

function invalid(reason: Problem, id?: string): RibError {
  return id === undefined ? { outcome: 'authoring-error', reason } : { outcome: 'authoring-error', reason, id };
}

type Address = Ipv4Address | Ipv6Address;
type Block = Ipv4Prefix | Ipv6Prefix;
type Link = { name: string; prefix: string; peer: string; up: boolean };
type Offer = {
  row: Omit<RibRoute, 'interface' | 'resolution' | 'immediate'>;
  block: Block;
  hop: Address | null;
  link: Link | undefined;
};

const named = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const record = (value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = (value: number) => Number.isSafeInteger(value) && value > 0;

function address(family: RibFamily, text: string) {
  return family === 'ipv4' ? parseIpv4Address(text, 'author') : parseIpv6Address(text, 'author');
}

function network(family: RibFamily, text: string) {
  return family === 'ipv4' ? parseIpv4Prefix(text, 'network', 'author') : parseIpv6Prefix(text, 'network', 'author');
}

function contains(block: Block, ip: Address): boolean {
  return 'octets' in block
    ? typeof ip.value === 'number' && ipv4Contains(block, ip.value)
    : typeof ip.value === 'bigint' && ipv6Contains(block, ip.value);
}

function onLink(block: Block, ip: Address): boolean {
  return contains(block, ip) && (!('octets' in block) || block.length >= 31
    || (ip.value !== block.first && ip.value !== block.last));
}

const linkLocal = (ip: Address) => 'hextets' in ip && (ip.hextets[0] & 0xffc0) === 0xfe80;

function readLinks({ interfaces, family, vrf }: RibInput): Map<string, Link> | RibError {
  if (!record(interfaces)) return invalid('invalid-interfaces');
  const links = new Map<string, Link>();
  for (const name of Object.keys(interfaces).sort()) {
    const item = interfaces[name];
    if (!named(name) || !item || item.vrf !== vrf || (item.link !== 'up' && item.link !== 'down')) {
      return invalid('invalid-interface', name);
    }
    const block = network(family, item.prefix);
    const local = address(family, item.address);
    const peer = address(family, item.peer);
    if (block.outcome !== 'accepted' || local.outcome !== 'accepted' || peer.outcome !== 'accepted'
      || local.value === peer.value || !onLink(block, local) || !onLink(block, peer)) {
      return invalid('invalid-interface', name);
    }
    links.set(name, { name, prefix: block.network, peer: peer.address, up: item.link === 'up' });
  }
  return links;
}

function readOffer(family: RibFamily, route: string, item: RibCandidate, links: Map<string, Link>): Offer | RibError {
  if (!named(route) || !item) return invalid('invalid-candidate', route);
  const { source, metric, unit, distanceOverride } = item;
  const block = network(family, item.prefix);
  if (block.outcome !== 'accepted') return invalid('invalid-prefix', route);
  switch (source) {
    case 'ospf':
    case 'eigrp-internal':
      if (metric === null || !positive(metric) || unit !== (source === 'ospf' ? 'cost' : 'classic-composite')) {
        return invalid('invalid-metric', route);
      }
      break;
    case 'connected':
    case 'static':
    case 'ebgp':
    case 'unknown':
      if (metric !== null || unit !== null) return invalid('invalid-metric', route);
      break;
    default: return invalid('invalid-candidate', route);
  }
  if (distanceOverride !== undefined && (source !== 'static' || !positive(distanceOverride) || distanceOverride > 255)) {
    return invalid('invalid-distance', route);
  }
  const link = item.interface === undefined ? undefined : links.get(item.interface);
  if ((item.interface !== undefined || source === 'connected') && !link) return invalid('dangling-interface', route);
  if (source === 'connected' && link?.prefix !== block.network) return invalid('invalid-prefix', route);
  const hop = item.nextHop === null ? null : address(family, item.nextHop);
  if ((source === 'connected') !== (hop === null) || (hop && hop.outcome !== 'accepted')) {
    return invalid('invalid-next-hop', route);
  }
  if (hop && linkLocal(hop) && !link) return invalid('missing-exit-interface', route);
  const ad = distanceOverride ?? IOS_XE_DISTANCE[source];
  const row = { route, source, prefix: block.network, metric, unit, ad, nextHop: hop?.address ?? null };
  return { row, block, hop, link };
}

/** NW05 dependencies have a single longest match. Never choose a recursive ECMP member by input order. */
function resolve(start: Offer, offers: readonly Offer[], limit: number): RibRoute | RibExclusion | RibError {
  const { route, ad } = start.row;
  if (ad === 255) return { route, reason: 'distance-255', path: [] };
  const path = [route];
  let current = start;
  let immediate: string | null = null;
  while (current.hop) {
    const { hop, link } = current;
    const matches = offers.filter(parent => parent.row.ad !== 255 && contains(parent.block, hop)
      && (!link || (parent.row.source === 'connected' && parent.link === link)));
    if (!matches.length) return { route, reason: 'no-next-hop-route', path };
    if (path.length > limit) return { route, reason: 'depth-exceeded', path };
    const longest = Math.max(...matches.map(parent => parent.block.length));
    const parents = matches.filter(parent => parent.block.length === longest);
    if (parents.length !== 1) return invalid('ambiguous-recursion', route);
    current = parents[0]!;
    if (path.includes(current.row.route)) return { route, reason: 'recursive-cycle', path: [...path, current.row.route] };
    path.push(current.row.route);
    immediate = hop.address;
  }
  const exit = current.link!;
  if (!exit.up) return { route, reason: 'interface-down', path };
  if (immediate !== null && exit.peer !== immediate) return { route, reason: 'not-connected-peer', path };
  return { ...start.row, interface: exit.name, resolution: path, immediate };
}

/** One OSPF intra-area class. EIGRP and eBGP arrive preselected by their own processes. */
function select(group: RibRoute[], maximum: number, excluded: RibExclusion[]): RibRoute[] | RibError {
  const ospf = group.filter(row => row.source === 'ospf');
  const cost = Math.min(...ospf.map(row => row.metric!));
  const best = ospf.filter(row => row.metric === cost);
  const eligible = group.filter(row => row.source !== 'ospf' || row.metric === cost);
  const ad = Math.min(...eligible.map(row => row.ad));
  const winners = eligible.filter(row => row.ad === ad);
  // The profile specifies no tiebreaker for too many paths or different sources at equal AD.
  if (best.length > maximum || (winners.length > 1 && winners.some(row => row.source !== 'ospf'))
    || new Set(best.map(row => row.interface)).size !== best.length) {
    return invalid('ambiguous-selection', group[0]!.prefix);
  }
  for (const { route, metric } of ospf) {
    if (metric !== cost) excluded.push({ route, reason: 'higher-ospf-cost', path: best.map(row => row.route) });
  }
  for (const { route, ad: distance } of eligible) {
    if (distance !== ad) excluded.push({ route, reason: 'higher-ad', path: winners.map(row => row.route) });
  }
  return winners;
}

const byId = (a: { route: string }, b: { route: string }) => a.route < b.route ? -1 : a.route > b.route ? 1 : 0;

/** Compute transit offers and exclusions only. This neither reads a neighbor cache nor transmits. */
export function settleRib(input: RibInput): SettledRib | RibError {
  if (!named(input?.vrf)) return invalid('missing-vrf');
  const { family, vrf, candidates, maxNextHopLookups, ospfMaximumPaths } = input;
  if (family !== 'ipv4' && family !== 'ipv6') return invalid('invalid-family');
  if (!positive(maxNextHopLookups)) return invalid('missing-termination-rule');
  if (!positive(ospfMaximumPaths)) return invalid('invalid-path-limit');
  if (!record(candidates)) return invalid('invalid-candidates');
  const links = readLinks(input);
  if (!(links instanceof Map)) return links;
  const offers: Offer[] = [];
  for (const route of Object.keys(candidates).sort()) {
    const offer = readOffer(family, route, candidates[route]!, links);
    if ('outcome' in offer) return offer;
    offers.push(offer);
  }
  const groups = new Map<string, RibRoute[]>();
  const installed: RibRoute[] = [];
  const excluded: RibExclusion[] = [];
  for (const offer of offers) {
    const row = resolve(offer, offers, maxNextHopLookups);
    if ('outcome' in row) return row;
    if ('reason' in row) {
      excluded.push(row);
      continue;
    }
    // Equal link-local networks on distinct links have different scopes.
    const key = row.source === 'connected' && linkLocal(offer.block) ? row.prefix + '%' + row.interface : row.prefix;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    const selected = select(group, ospfMaximumPaths, excluded);
    if ('outcome' in selected) return selected;
    installed.push(...selected);
  }
  return { outcome: 'accepted', family, vrf, installed: installed.sort(byId), excluded: excluded.sort(byId) };
}
