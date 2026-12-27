// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseMacAddress } from '../mac-address.ts';
import { deriveFib, selectFib, type FibPair, type FibSelection } from './fib.ts';
import { parseIpv4Address } from './ipv4.ts';
import { parseIpv6Address } from './ipv6.ts';
import { settleRib, type RibFamily, type RibInput, type RibInterface } from './rib.ts';

interface RouteInput extends RibInput {
  readonly pairs?: readonly FibPair[];
}

export interface AdjacencyInterface extends RibInterface {
  readonly mac: string;
  /** A known peer may answer on this link. Null models silence, omission supplies no reply model. */
  readonly peerMac?: string | null;
}

export interface AdjacencyInput extends RouteInput {
  readonly interfaces: Readonly<Record<string, AdjacencyInterface>>;
}

/** One router's usable mappings. A null deadline denotes a fixed entry in a settled exhibit. */
export interface NeighborBinding {
  readonly family: RibFamily;
  readonly vrf: string;
  readonly interface: string;
  readonly ip: string;
  readonly mac: string;
  readonly learnedMs: number;
  readonly expiresMs: number | null;
}

type Problem = 'invalid-selection' | 'invalid-cache' | 'invalid-clock' | 'invalid-binding' | 'duplicate-binding'
  | 'invalid-interface-mac' | 'invalid-peer-mac' | 'invalid-lifetime' | 'missing-peer-for-cold-rewrite';

function invalid(reason: Problem) {
  return { outcome: 'authoring-error', reason, recoverable: true } as const;
}

function address(family: RibFamily, ip: string) {
  const result = family === 'ipv4' ? parseIpv4Address(ip, 'author') : parseIpv6Address(ip, 'author');
  return result.outcome === 'accepted' ? result.address : null;
}

function individual(mac: string) {
  const result = parseMacAddress(mac, 'source');
  return result.verdict === 'valid' && result.canonical !== '00:00:00:00:00:00' ? result.canonical : null;
}

/** Recheck a packet choice against the current offers, link state and illustrative pair assignments. */
export function traceNextHop(current: RouteInput, selection: FibSelection) {
  if (selection?.outcome !== 'selected' || !Array.isArray(selection.entry?.resolution)) return invalid('invalid-selection');
  const rib = settleRib(current);
  if (rib.outcome === 'authoring-error') return { ...rib, recoverable: true } as const;
  const { family, vrf } = rib;
  const stale = { outcome: 'unresolved', reason: 'stale-selection' } as const;
  if (selection.family !== family || selection.vrf !== vrf) return stale;
  const previous = selection.entry;
  const exclusion = rib.excluded.find(row => row.route === previous.route);
  if (exclusion) return { ...stale, exclusion } as const;
  const chosen = selectFib(deriveFib(rib), selection, current.pairs);
  if (chosen.outcome === 'authoring-error') return chosen;
  if (chosen.outcome === 'no-match') return stale;
  const { entry, immediate } = chosen;
  if (entry.route !== previous.route || entry.interface !== previous.interface || entry.prefix !== previous.prefix
    || entry.nextHop !== previous.nextHop || entry.immediate !== previous.immediate || entry.mode !== previous.mode
    || chosen.prefix !== selection.prefix || immediate !== selection.immediate
    || entry.resolution.length !== previous.resolution.length
    || entry.resolution.some((id, index) => id !== previous.resolution[index])) return stale;

  // Settlement already bounded and validated the chain. Only the terminal link may supply a rewrite.
  const terminal = rib.installed.find(row => row.route === entry.resolution.at(-1));
  if (terminal?.source !== 'connected' || terminal.interface !== entry.interface) return stale;
  const link = current.interfaces[entry.interface]!;
  if (address(family, link.peer) !== immediate) {
    return { outcome: 'unresolved', reason: 'not-connected-peer' } as const;
  }
  return {
    outcome: 'resolved', family, vrf, path: entry.resolution, connected: terminal.prefix,
    interface: entry.interface, immediate, local: address(family, link.address)!,
  } as const;
}

const validTime = (value: number) => Number.isSafeInteger(value) && value >= 0;

/** The NW01 virtual deadline is exclusive. Reading a table never refreshes a mapping. */
export function inspectNeighborCache(cache: readonly NeighborBinding[], atMs: number) {
  if (!validTime(atMs)) return invalid('invalid-clock');
  if (!Array.isArray(cache)) return invalid('invalid-cache');
  const keys = new Set<string>();
  const live: NeighborBinding[] = [];
  const expired: NeighborBinding[] = [];
  for (const row of cache) {
    if (!row || (row.family !== 'ipv4' && row.family !== 'ipv6')
      || typeof row.vrf !== 'string' || !row.vrf.trim() || typeof row.interface !== 'string' || !row.interface.trim()
      || !validTime(row.learnedMs) || row.learnedMs > atMs
      || (row.expiresMs !== null && (!validTime(row.expiresMs) || row.expiresMs <= row.learnedMs))) {
      return invalid('invalid-binding');
    }
    const ip = address(row.family, row.ip);
    const mac = individual(row.mac);
    if (!ip || !mac) return invalid('invalid-binding');
    const key = JSON.stringify([row.family, row.vrf, row.interface, ip]);
    if (keys.has(key)) return invalid('duplicate-binding');
    keys.add(key);
    const rows = row.expiresMs !== null && atMs >= row.expiresMs ? expired : live;
    rows.push({ ...row, ip, mac });
  }
  return { outcome: 'accepted', live, expired } as const;
}

function rewrite(src: string, { family, interface: exit, ip, mac: dst }: NeighborBinding) {
  const type = family === 'ipv4' ? '0800' : '86dd';
  const headerHex = (dst + src).replaceAll(':', '') + type;
  return { interface: exit, nextHop: ip, src, dst, headerHex } as const;
}

/** Inspect the current scoped binding. Even a miss here creates no neighbor requests. */
export function lookupAdjacency(
  current: AdjacencyInput, selection: FibSelection, cache: readonly NeighborBinding[], atMs: number,
) {
  const hop = traceNextHop(current, selection);
  if (hop.outcome !== 'resolved') return hop;
  const link = current.interfaces[hop.interface]!;
  const src = individual(link.mac);
  if (!src) return invalid('invalid-interface-mac');
  const peer = link.peerMac == null ? link.peerMac : individual(link.peerMac);
  if ((link.peerMac != null && !peer) || peer === src) return invalid('invalid-peer-mac');
  const rows = inspectNeighborCache(cache, atMs);
  if (rows.outcome !== 'accepted') return rows;
  const matches = (row: NeighborBinding) => row.family === hop.family && row.vrf === hop.vrf
    && row.interface === hop.interface && row.ip === hop.immediate;
  const binding = rows.live.find(matches);
  if (binding?.mac === src) return invalid('invalid-binding');
  if (binding && (!peer || binding.mac === peer)) {
    return { outcome: 'hit', binding, rewrite: rewrite(src, binding), cache: rows.live } as const;
  }
  return {
    outcome: 'miss', reason: binding ? 'peer-changed' : rows.expired.some(matches) ? 'expired' : 'absent',
    protocol: hop.family === 'ipv4' ? 'arp' : 'ndp', hop, src, cache: rows.live.filter(row => !matches(row)),
  } as const;
}

/**
 * Forwarding step 12 only. NW01 models one zero-delay ARP exchange after TTL, MTU and policy.
 * IPv6 misses stay pending for the NDP model. A reply never implies delivery of a data frame.
 */
export function resolveAdjacency(
  current: AdjacencyInput, selection: FibSelection, cache: readonly NeighborBinding[], atMs: number,
  entryLifetimeMs: number,
) {
  const result = lookupAdjacency(current, selection, cache, atMs);
  if (result.outcome !== 'miss' || result.protocol !== 'arp') return result;
  const { hop, src } = result;
  const mac = current.interfaces[hop.interface]!.peerMac;
  if (mac === undefined) return invalid('missing-peer-for-cold-rewrite');
  if (!validTime(entryLifetimeMs) || !entryLifetimeMs || !validTime(atMs + entryLifetimeMs)) {
    return invalid('invalid-lifetime');
  }
  const request = { interface: hop.interface, senderIp: hop.local, senderMac: src, targetIp: hop.immediate };
  if (mac === null) {
    return { outcome: 'unresolved', reason: 'no-arp-reply', request, cache: result.cache } as const;
  }
  const binding: NeighborBinding = {
    family: hop.family, vrf: hop.vrf, interface: hop.interface, ip: hop.immediate, mac: individual(mac)!,
    learnedMs: atMs, expiresMs: atMs + entryLifetimeMs,
  };
  const reply = {
    interface: hop.interface, senderIp: binding.ip, senderMac: binding.mac, targetIp: hop.local, targetMac: src,
  };
  return {
    outcome: 'learned', request, reply, binding, cache: [...result.cache, binding], rewrite: rewrite(src, binding),
  } as const;
}
