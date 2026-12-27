// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseMacAddress } from '../domain/mac-address.ts';
import { deriveFib, selectFib } from '../domain/network/fib.ts';
import type { ForwardContext, ForwardInterface } from '../domain/network/forwarding.ts';
import { parseIpv4Address, parseIpv4Prefix, type Ipv4Prefix } from '../domain/network/ipv4.ts';
import { parseIpv6Address, parseIpv6Prefix, type Ipv6Prefix } from '../domain/network/ipv6.ts';
import { settleRib, type RibError, type RibFamily } from '../domain/network/rib.ts';
import type { ContentIssue, EpisodeCatalog } from './registry.ts';
import { validateWildernessCatalog } from './wilderness-catalog.ts';
import validate, { type WildernessScenario, type Snapshot, type Allocation } from './wilderness-scenario.generated.js';

export type { WildernessScenario };
type Catalog = Pick<EpisodeCatalog, 'resolve'>;
type Issue = (path: string, message: string) => void;
type Block = Ipv4Prefix | Ipv6Prefix;
type Frozen<T> = { readonly [K in keyof T]: Frozen<T[K]> };

function freeze<T>(value: T): Frozen<T> {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function invalid(issues: ContentIssue[]) {
  return { outcome: 'authoring-error', recoverable: true, issues } as const;
}

function shapeIssues(): ContentIssue[] {
  return (validate.errors ?? []).filter(error => error.keyword !== 'anyOf').map(error => {
    let path = error.instancePath;
    const key = error.params['missingProperty'] ?? error.params['additionalProperty'];
    if (typeof key === 'string') path += '/' + key.replaceAll('~', '~0').replaceAll('/', '~1');
    if (error.keyword === 'uniqueItems') path += '/' + Math.max(error.params['i'], error.params['j']);
    return { code: 'scenario-schema', path, message: error.message ?? 'Invalid scenario field' };
  });
}

function network(family: RibFamily, input: string) {
  return family === 'ipv4' ? parseIpv4Prefix(input, 'network', 'author') : parseIpv6Prefix(input, 'network', 'author');
}

// T007 unicast roles. A default route is a table entry only. Special-purpose
// literals for classification or control protocols aren't endpoint assignments.
const examples = {
  ipv4: ['192.0.2.0/24', '198.51.100.0/24', '203.0.113.0/24', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'],
  ipv6: ['2001:db8::/32', 'fd00::/8', 'fe80::/64'],
};
const ranges = (['ipv4', 'ipv6'] as const).flatMap(family => examples[family].map(text => {
  const block = network(family, text);
  if (block.outcome !== 'accepted') throw new Error(text);
  return block;
}));
const eligible = (first: number | bigint, last = first) =>
  ranges.some(range => typeof range.first === typeof first && range.first <= first && last <= range.last);
const linkLocal = (block: Block) => 'hextets' in block && block.hextets[0] === 0xfe80;

function prefix(family: RibFamily, value: string, path: string, issue: Issue, route = false) {
  const block = network(family, value);
  if (block.outcome !== 'accepted') issue(path, `Expected an aligned ${family} prefix (${block.reason})`);
  else if (!(route && block.length === 0) && !eligible(block.first, block.last)) issue(path, 'Outside the exercise ranges');
  else return block;
}

function address(family: RibFamily, value: string, path: string, issue: Issue, block?: Block) {
  const ip = family === 'ipv4' ? parseIpv4Address(value, 'author') : parseIpv6Address(value, 'author');
  if (ip.outcome !== 'accepted') issue(path, `Expected an ${family} address`);
  else if (!eligible(ip.value)) issue(path, 'Outside the exercise ranges');
  else if (block && (ip.value < block.first || ip.value > block.last || (family === 'ipv4' && block.length < 31
    && (ip.value === block.first || ip.value === block.last)))) issue(path, `Expected a host on ${block.network}`);
  else return ip.address;
}

function mac(value: string, path: string, issue: Issue) {
  const parsed = parseMacAddress(value, 'source');
  if (parsed.verdict !== 'valid' || parsed.canonical === '00:00:00:00:00:00') issue(path, 'Expected an individual MAC');
  else return parsed.canonical;
}

function checkAllocation(allocation: Allocation, issue: Issue) {
  const parent = prefix('ipv4', allocation.parents[0]!, '/allocation/parents/0', issue);
  const names = new Set<string>();
  let minimum = 0;
  for (const [i, { name, need, kind }] of allocation.links.entries()) {
    const path = '/allocation/links/' + i;
    if (names.has(name)) issue(path + '/name', 'Duplicate demand');
    names.add(name);
    if (kind === 'point-to-point' && need !== 2) issue(path + '/need', 'A bridge needs two endpoints');
    // Aligned power-of-two minima fit by largest-first packing. No proposal is graded here.
    minimum += kind === 'point-to-point' ? 2 : 2 ** Math.ceil(Math.log2(need + 2));
  }
  if (parent && minimum > 2 ** (32 - parent.length)) issue('/allocation/links', 'Demands cannot fit in the parent');
}

function checkSnapshot(snapshot: Snapshot, base: string, scene: WildernessScenario, issue: Issue): ForwardContext | null {
  const { node, vrf, family, interfaces, forwarding } = snapshot;
  const ports = new Map<string, { block: Block; linkId: string; path: string; local: string | undefined }>();
  const inputs: Record<string, ForwardInterface> = Object.create(null);
  for (const [index, port] of interfaces.entries()) {
    const path = base + '/interfaces/' + index;
    const { name, linkId, peer, peerMac, mtuBytes } = port;
    if (!scene.links.includes(linkId)) issue(path + '/linkId', 'Unknown link');
    if (ports.has(name)) issue(path + '/name', 'Duplicate local interface');
    const block = prefix(family, port.prefix, path + '/prefix', issue);
    const local = address(family, port.address, path + '/address', issue, block);
    if (peer !== undefined) {
      if (address(family, peer, path + '/peer', issue, block) === local && local) issue(path + '/peer', 'Peer is the local address');
    } else if (forwarding || peerMac !== undefined) issue(path + '/peer', 'Missing peer address');
    const own = port.mac && mac(port.mac, path + '/mac', issue);
    if (peerMac && mac(peerMac, path + '/peerMac', issue) === own && own) issue(path + '/peerMac', 'Peer is the local MAC');
    if (block) {
      for (const other of ports.values()) {
        if (linkLocal(block) && block.network === other.block.network && linkId !== other.linkId) continue;
        if (block.first <= other.block.last && other.block.first <= block.last) {
          issue(other.path + '/prefix', `Overlaps ${path}/prefix on ${node} in ${vrf}`);
          issue(path + '/prefix', `Overlaps ${other.path}/prefix on ${node} in ${vrf}`);
        }
      }
      ports.set(name, { block, linkId, path, local });
    }
    if (forwarding) {
      if (!port.mac) issue(path + '/mac', 'Missing forwarding MAC');
      if (!mtuBytes) issue(path + '/mtuBytes', 'Missing forwarding MTU');
      else if (family === 'ipv6' && mtuBytes < 1280) issue(path + '/mtuBytes', 'IPv6 requires at least 1280 bytes');
      if (peer && own && mtuBytes) inputs[name] = { vrf, prefix: port.prefix, link: port.link, address: port.address,
        peer, mac: own, mtuBytes, ...(peerMac !== undefined && { peerMac }) };
    }
  }
  if (!forwarding) return null;

  const { entryLifetimeMs, ingress, maxNextHopLookups, ospfMaximumPaths, candidates, cache, pairs } = forwarding;
  const path = base + '/forwarding';
  const checkPort = (name: string, field: string) => {
    if (!ports.has(name)) issue(field, `Unknown interface on ${node} in ${vrf} (${family})`);
  };
  if (ingress !== undefined) checkPort(ingress, path + '/ingress');
  if (!Number.isSafeInteger(scene.atMs + entryLifetimeMs)) issue(path + '/entryLifetimeMs', 'Deadline exceeds virtual time range');
  const routes = new Map<string, string>();
  for (const [i, row] of candidates.entries()) {
    const field = path + '/candidates/' + i;
    if (routes.has(row.id)) issue(field + '/id', 'Duplicate candidate');
    routes.set(row.id, field);
    if (row.interface !== undefined) checkPort(row.interface, field + '/interface');
    prefix(family, row.prefix, field + '/prefix', issue, true);
    if (row.nextHop !== null) address(family, row.nextHop, field + '/nextHop', issue);
  }
  const bindings = new Set<string>();
  for (const [i, row] of cache.entries()) {
    const field = path + '/cache/' + i;
    checkPort(row.interface, field + '/interface');
    const port = ports.get(row.interface);
    const ip = address(family, row.ip, field + '/ip', issue, port?.block);
    if (ip && ip === port?.local) issue(field + '/ip', 'Neighbor is the local address');
    const key = row.interface + ':' + ip;
    if (bindings.has(key)) issue(field + '/ip', 'Duplicate binding');
    bindings.add(key);
    const target = mac(row.mac, field + '/mac', issue);
    if (target && target === inputs[row.interface]?.mac) issue(field + '/mac', 'Neighbor is the local MAC');
    if (row.learnedMs > scene.atMs) issue(field + '/learnedMs', 'Learned after this snapshot');
    if (row.expiresMs !== null && row.expiresMs <= row.learnedMs) issue(field + '/expiresMs', 'Invalid cache lifetime');
  }
  const router = { family, vrf, interfaces: inputs, maxNextHopLookups, ospfMaximumPaths, pairs,
    candidates: Object.fromEntries(candidates.map(({ id, ...row }) => [id, row])) };
  const rib = settleRib(router);
  if (rib.outcome !== 'accepted') {
    const field = rib.id && routes.get(rib.id);
    const suffix: Partial<Record<RibError['reason'], string>> = {
      'invalid-prefix': 'prefix', 'invalid-next-hop': 'nextHop', 'invalid-distance': 'distanceOverride',
      'invalid-metric': 'metric', 'dangling-interface': 'interface', 'missing-exit-interface': 'interface' };
    if (field && rib.reason === 'invalid-metric') issue(field + '/unit', 'Check the metric unit for this source');
    issue(field ? field + '/' + (suffix[rib.reason] ?? 'id') : path + '/candidates', rib.reason);
    return null;
  }
  const table = deriveFib(rib);
  for (const group of ['pairs', 'packets'] as const) {
    for (const [i, packet] of forwarding[group].entries()) {
      const field = path + '/' + group + '/' + i;
      address(family, packet.source, field + '/source', issue);
      address(family, packet.destination, field + '/destination', issue);
      if (group === 'pairs') {
        const pair = pairs[i]!;
        address(family, pair.nextHop, field + '/nextHop', issue);
        if (pair.interface !== undefined) checkPort(pair.interface, field + '/interface');
      }
      const result = selectFib(table, packet, pairs);
      if (result.outcome === 'authoring-error') issue(result.reason === 'unmapped-pair' ? path + '/pairs'
        : field + (result.reason === 'invalid-pair-member' && group === 'pairs' ? '/nextHop' : ''), result.reason);
    }
  }
  return { router, observer: node, atMs: scene.atMs, cache: cache.map(row => ({ ...row, family, vrf })), entryLifetimeMs };
}

/** Validate and detach one complete starting state before exposing anything to a room. */
export function readWildernessScenario(input: unknown, catalog?: Catalog) {
  let scene: unknown;
  try {
    scene = structuredClone(input);
  } catch {
    return invalid([{ code: 'scenario-schema', path: '', message: 'Expected a JSON document' }]);
  }
  if (!validate(scene)) return invalid(shapeIssues());
  if (!catalog) {
    const result = validateWildernessCatalog();
    if (!result.ok) return invalid(result.issues);
    catalog = result.registry;
  }
  const issues: ContentIssue[] = [];
  const issue: Issue = (path, message) => issues.push({ code: 'scenario', path, message });
  const { id, profileId, roomId, modelId, scope, allocation } = scene;
  if (catalog.resolve(id)) issue('/id', 'Scenario ID already reserved');
  if (id === profileId || catalog.resolve(profileId)) issue('/profileId', 'Profile ID already reserved');
  if (catalog.resolve(roomId)?.kind !== 'room') issue('/roomId', 'Unknown Wilderness room');
  if (!/^spec007:NW(0[1-9]|1[0-9]|2[0-4])$/.test(modelId) || catalog.resolve(modelId)?.kind !== 'rule') {
    issue('/modelId', 'Unknown Wilderness model');
  } else if (roomId !== modelId.replace(':NW', ':W')) {
    issue('/roomId', 'Room does not match the model');
    issue('/modelId', 'Model does not match the room');
  }
  if (allocation) {
    if (modelId !== 'spec007:NW02') issue('/allocation', 'Fence requirements belong to NW02');
    checkAllocation(allocation, issue);
  } else if (modelId === 'spec007:NW02' && scope === 'core') issue('/allocation', 'Missing fence requirements');

  const ids = new Set<string>();
  const scopes = new Set<string>();
  const model = Number(modelId.slice(-2));
  const primary = model < 19 ? 'ipv4' : 'ipv6';
  // W17 can carry IPv6 inside IPv4. W21 compares ARP with NDP.
  const comparison = (model === 17 || model === 21) && scene.snapshots.some(row => row.family === primary);
  let context: ForwardContext | null = null;
  for (const [i, snapshot] of scene.snapshots.entries()) {
    const path = '/snapshots/' + i;
    const { node, vrf, family } = snapshot;
    if (ids.has(snapshot.id)) issue(path + '/id', 'Duplicate snapshot');
    ids.add(snapshot.id);
    const key = [node, vrf, family].join(':');
    if (scopes.has(key)) issue(path + '/node', 'Duplicate node, VRF and family');
    scopes.add(key);
    // NW23 translates between families and NW24 reuses the earlier observations.
    if (model < 23 && family !== primary && !comparison) issue(path + '/family', 'Family conflicts with the model');
    const projected = checkSnapshot(snapshot, path, scene, issue);
    if (snapshot.id === scene.observer) context = projected;
  }
  const observer = scene.observer;
  const snapshot = scene.snapshots.find(item => item.id === observer);
  if (!snapshot) issue('/observer', 'Unknown observer snapshot');
  if (scope === 'core' && (model === 1 || model === 5) && snapshot) {
    const path = '/snapshots/' + scene.snapshots.indexOf(snapshot);
    if (!snapshot.forwarding) issue(path + '/forwarding', 'Missing forwarding table');
    if (!snapshot.interfaces.length) issue(path + '/interfaces', 'Missing forwarding interface');
  }
  if (issues.length || !snapshot) return invalid(issues);
  return freeze({ outcome: 'accepted', scenario: scene, snapshot, context } as const);
}

/** Check module boundaries as well as each document. One failure withholds the collection. */
export function readWildernessScenarios(inputs: unknown, catalog?: Catalog) {
  if (!Array.isArray(inputs)) return invalid([{ code: 'scenario-schema', path: '', message: 'Expected scenario documents' }]);
  const issues: ContentIssue[] = [];
  const ids = new Set<string>();
  const records = [];
  for (const [index, input] of inputs.entries()) {
    const result = readWildernessScenario(input, catalog);
    if (result.outcome === 'authoring-error') {
      for (const issue of result.issues) issues.push({ ...issue, path: '/' + index + issue.path });
      continue;
    }
    for (const field of ['id', 'profileId'] as const) {
      const id = result.scenario[field];
      if (ids.has(id)) issues.push({ code: 'scenario', path: '/' + index + '/' + field, message: `Duplicate identity ${id}` });
      ids.add(id);
    }
    records.push(result);
  }
  if (issues.length) return invalid(issues);
  return { outcome: 'accepted', records: Object.freeze(records) } as const;
}
