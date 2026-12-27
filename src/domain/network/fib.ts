// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';
import { ipv6Contains, parseIpv6Address, parseIpv6Prefix } from './ipv6.ts';
import type { RibFamily, RibRoute, SettledRib } from './rib.ts';

export interface FibEntry extends Pick<RibRoute, 'route' | 'prefix' | 'interface' | 'nextHop' | 'resolution' | 'immediate'> {
  readonly mode: 'attached' | 'forward';
}

export interface FibTable {
  readonly family: RibFamily;
  readonly vrf: string;
  readonly entries: readonly FibEntry[];
}

export interface FibPacket {
  readonly source: string;
  readonly destination: string;
}

/** NW05 uses illustrative assignments, with no claim about a device hash or an even split. */
export interface FibPair extends FibPacket {
  readonly nextHop: string;
  readonly interface?: string;
}

interface FibMatch extends Pick<FibTable, 'family' | 'vrf'> {
  readonly destination: string;
  /** Every installed match in decreasing prefix length, then ID order for display. */
  readonly matches: readonly string[];
  readonly prefix: string;
  /** Only paths at the longest matching prefix are eligible. */
  readonly members: readonly FibEntry[];
}

export interface FibSelection extends FibMatch {
  readonly outcome: 'selected';
  readonly source: string;
  readonly entry: FibEntry;
  readonly immediate: string;
  readonly memberKey: readonly [string, string] | null;
}

type Problem = 'invalid-source' | 'invalid-destination' | 'invalid-prefix' | 'ambiguous-link-scope'
  | 'unmapped-pair' | 'invalid-pair-member' | 'invalid-pair';

function invalid(reason: Problem) {
  return { outcome: 'authoring-error', reason, recoverable: true } as const;
}

function address(family: RibFamily, text: string) {
  return family === 'ipv4' ? parseIpv4Address(text, 'author') : parseIpv6Address(text, 'author');
}

const byId = (a: FibEntry, b: FibEntry) => a.route < b.route ? -1 : a.route > b.route ? 1 : 0;

/** One accepted T037 snapshot. Interface and immediate identify a target, never a cache hit. */
export function deriveFib({ family, vrf, installed }: SettledRib): FibTable {
  const entries = installed.map<FibEntry>(({ route, prefix, interface: exit, nextHop, immediate, resolution }) => ({
    route, prefix, interface: exit, nextHop, immediate, resolution: [...resolution],
    mode: immediate === null ? 'attached' : 'forward',
  }));
  return { family, vrf, entries: entries.sort(byId) };
}

/** Inspect prefix membership only. Even a singleton probe never selects a packet path. */
export function lookupFib({ family, vrf, entries }: FibTable, destination: string) {
  const ip = address(family, destination);
  if (ip.outcome !== 'accepted') return invalid('invalid-destination');
  const hits: { entry: FibEntry; length: number }[] = [];
  for (const entry of entries) {
    const block = family === 'ipv4' ? parseIpv4Prefix(entry.prefix, 'network', 'author')
      : parseIpv6Prefix(entry.prefix, 'network', 'author');
    if (block.outcome !== 'accepted') return invalid('invalid-prefix');
    const matches = 'octets' in block
      ? typeof ip.value === 'number' && ipv4Contains(block, ip.value)
      : typeof ip.value === 'bigint' && ipv6Contains(block, ip.value);
    if (matches) hits.push({ entry, length: block.length });
  }
  hits.sort((a, b) => b.length - a.length || byId(a.entry, b.entry));
  const matches = hits.map(hit => hit.entry.route);
  const context = { family, vrf, destination: ip.address, matches };
  if (!hits.length) {
    return { ...context, outcome: 'no-match', reason: 'no-installed-match', prefix: null, members: [] } as const;
  }
  const prefix = hits[0]!.entry.prefix;
  const members = hits.filter(hit => hit.entry.prefix === prefix).map(hit => hit.entry);
  // Two attached IPv6 link-local networks on different links are separate scopes, never ECMP.
  if (members.length > 1 && members.some(entry => entry.mode === 'attached')) return invalid('ambiguous-link-scope');
  return { ...context, outcome: 'matched', prefix, members } as const;
}

type Unavailable = Exclude<ReturnType<typeof lookupFib>, { outcome: 'matched' }>;

/** Use only the longest group for the packet. A changed singleton ignores earlier pair assignments. */
export function selectFib(
  table: FibTable, packet: FibPacket, pairs: readonly FibPair[] = [],
): FibSelection | Unavailable {
  const source = address(table.family, packet?.source);
  if (source.outcome !== 'accepted') return invalid('invalid-source');
  const match = lookupFib(table, packet.destination);
  if (match.outcome !== 'matched') return match;
  let entry = match.members[0]!;
  let memberKey: FibSelection['memberKey'] = null;
  if (match.members.length > 1) {
    if (!Array.isArray(pairs)) return invalid('unmapped-pair');
    let chosen: FibPair | undefined;
    for (const pair of pairs) {
      const from = address(table.family, pair?.source);
      const to = address(table.family, pair?.destination);
      if (from.outcome !== 'accepted' || to.outcome !== 'accepted') return invalid('invalid-pair');
      if (from.address !== source.address || to.address !== match.destination) continue;
      if (chosen) return invalid('unmapped-pair');
      chosen = pair;
    }
    if (!chosen) return invalid('unmapped-pair');
    const hop = address(table.family, chosen.nextHop);
    if (hop.outcome !== 'accepted') return invalid('invalid-pair-member');
    const eligible = match.members.filter(row => row.nextHop === hop.address
      && (chosen.interface === undefined || row.interface === chosen.interface));
    if (eligible.length !== 1) return invalid('invalid-pair-member');
    entry = eligible[0]!;
    memberKey = [source.address, match.destination];
  }
  return {
    ...match, outcome: 'selected', source: source.address, entry, memberKey,
    immediate: entry.immediate ?? match.destination,
  };
}

/** Preflight a declared packet set before opening the exercise. A genuine lookup miss is observable. */
export function validateFibPairs(table: FibTable, pairs: readonly FibPair[], packets: readonly FibPacket[]) {
  if (!Array.isArray(pairs) || !Array.isArray(packets)) return invalid('unmapped-pair');
  for (const pair of pairs) {
    if (address(table.family, pair?.nextHop).outcome !== 'accepted'
      || (pair.interface !== undefined && (typeof pair.interface !== 'string' || !pair.interface.trim()))) {
      return invalid('invalid-pair-member');
    }
  }
  for (const packet of [...pairs, ...packets]) {
    const result = selectFib(table, packet, pairs);
    if (result.outcome === 'authoring-error') return result;
  }
  return { outcome: 'accepted' } as const;
}
