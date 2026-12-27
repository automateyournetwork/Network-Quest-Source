// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { formatIpv4Address, ipv4Contains, ipv4Overlaps, parseIpv4Address, parseIpv4Prefix,
  type Ipv4Prefix } from './ipv4.ts';

export const farms = ['Badgers', 'Herons', 'Voles', 'Wrens'] as const;
export const families = [...farms, 'Bridge'] as const;
export type Farm = typeof farms[number];
export type Fence = typeof families[number];
export type Plan = Record<Fence, string>;
export const valleyAllocation = {
  parents: ['10.20.0.0/24'],
  links: [
    { name: 'Badgers', kind: 'lan', need: 100 },
    { name: 'Herons', kind: 'lan', need: 50 },
    { name: 'Voles', kind: 'lan', need: 25 },
    { name: 'Wrens', kind: 'lan', need: 10 },
    { name: 'Bridge', kind: 'point-to-point', need: 2 },
  ],
} as const;

export interface FenceAction {
  readonly type: string;
  readonly fences?: Partial<Plan>;
  readonly unused?: readonly string[];
  readonly cottage?: { readonly family: string; readonly address: string; readonly directedBroadcast: string };
  readonly bridge31?: { readonly prefix: string; readonly endpoints: readonly string[];
    readonly directedBroadcast: string | null } | null;
}

export interface FenceRow {
  readonly prefix: string;
  readonly mask: string;
  readonly usable: readonly [string, string];
  readonly capacity: number;
  readonly directedBroadcast: string | null;
}
type Role = 'outside' | 'network' | 'directed-broadcast' | 'host';
export interface Layout {
  readonly type: 'layout.shown';
  readonly rows: Record<Fence, FenceRow>;
  readonly unused: readonly string[];
  readonly probe: { address: string; role: Role | 'unused' | 'endpoint'; owner: Fence | null };
}
type BridgeTrial = { prefix: string; endpoints: readonly [string, string]; directedBroadcast: null };
type Failure =
  | { reason: 'invalid-form' | 'invalid-address' | 'invalid-length' | 'invalid-mask' | 'invalid-family' }
  | { reason: 'noncontiguous-mask'; mask: string }
  | { reason: 'outside-parent'; parent: string }
  | { reason: 'missing-fence'; need: number }
  | { reason: 'host-bits-set'; containing: string; blockSize: number }
  | { reason: 'insufficient-capacity'; need: number; capacity: number }
  | { reason: 'point-to-point-only'; linkKind: 'lan' }
  | { reason: 'overlap'; withFamily: Fence; intersection: string }
  | { reason: 'different-addresses' | 'missing-addresses' | 'extra-addresses'; missing?: string[]; extra?: string[] }
  | { reason: Exclude<Role, 'host'>; usable: FenceRow['usable'] }
  | { reason: 'incorrect-broadcast' | 'incorrect-pair'; actual: string }
  | { reason: 'incorrect-endpoints'; actual: BridgeTrial['endpoints'] }
  | { reason: 'no-directed-broadcast'; actual: null }
  | { reason: 'missing-proof'; actual: BridgeTrial };
export type FenceRejection = Failure & { type: 'submission.rejected'; field: string };
type FenceEvent = Layout | FenceRejection
  | { type: 'cottage.shown'; family: Farm; address: string; role: Role; directedBroadcast: string }
  | ({ type: 'bridge31.shown' } & BridgeTrial)
  | { type: 'retry.offered'; inspect: true }
  | { type: 'proof.recorded'; objective: 'spec007:O02'; attempt: number };

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// NW02 v1 binds the names, demands and parent in addition to the common scenario checks.
// A faulty exercise must not become a learner refusal.
function checkValley(input: unknown, attempt: number) {
  const error = (field: string, reason: string, facts = {}) =>
    ({ type: 'exercise.refused', field, reason, ...facts } as const);
  if (!Number.isSafeInteger(attempt) || attempt < 1) return error('attempt', 'invalid-attempt');
  if (!object(input) || !Array.isArray(input['parents']) || input['parents'].length !== 1) {
    return error('parents', 'ambiguous-parent');
  }
  const parent = parseIpv4Prefix(input['parents'][0], 'network', 'author');
  if (parent.outcome !== 'accepted') return error('parents[0]', parent.reason);
  if (parent.network !== valleyAllocation.parents[0]) return error('parents[0]', 'unsupported-parent');
  const links: unknown = input['links'];
  if (!Array.isArray(links)) return error('links', 'missing-demands');
  const demands = new Map<string, number>();
  let minimum = 0;
  for (const [i, link] of links.entries()) {
    const field = 'links[' + i + ']';
    if (!object(link)) return error(field, 'missing-demand');
    const { name, need, kind } = link;
    if (typeof name !== 'string') return error(field + '.name', 'missing-family');
    if (demands.has(name)) return error(field + '.name', 'duplicate-family', { name });
    if (!kind) return error(field + '.kind', 'missing-link-kind');
    if (kind !== (name === 'Bridge' ? 'point-to-point' : 'lan')) return error(field + '.kind', 'invalid-link-kind');
    if (typeof need !== 'number' || !Number.isSafeInteger(need) || need < 1 || (name === 'Bridge' && need !== 2)) {
      return error(field + '.need', 'invalid-demand');
    }
    demands.set(name, need);
    minimum += name === 'Bridge' ? 2 : 2 ** Math.ceil(Math.log2(need + 2));
  }
  const available = parent.last - parent.first + 1;
  if (minimum > available) return error('links', 'impossible-requirements', { minimum, available });
  if (demands.size !== families.length || valleyAllocation.links.some(link => demands.get(link.name) !== link.need)) {
    return error('links', 'unsupported-demands');
  }
  return parent;
}

const ip = (n: number) => formatIpv4Address(n)!;
function addressOf(value: unknown) {
  const parsed = parseIpv4Address(value);
  return parsed.outcome === 'accepted' ? parsed.address : undefined;
}

function role(block: Ipv4Prefix, value: number): Role {
  if (!ipv4Contains(block, value)) return 'outside';
  if (value === block.first) return 'network';
  if (value === block.last) return 'directed-broadcast';
  return 'host';
}

/** Group sorted contiguous runs by taking the widest aligned block at each start. */
function prefixes(addresses: readonly number[]) {
  const result: string[] = [];
  for (let i = 0; i < addresses.length;) {
    const start = addresses[i]!;
    let size = 1;
    while (start % (2 * size) === 0 && addresses[i + size * 2 - 1] === start + size * 2 - 1) size *= 2;
    result.push(ip(start) + '/' + (32 - Math.log2(size)));
    i += size;
  }
  return result;
}

function parseBlock(raw: unknown, parent: Ipv4Prefix): Ipv4Prefix | Failure {
  const block = parseIpv4Prefix(raw);
  if (block.outcome === 'accepted') {
    if (block.first < parent.first || block.last > parent.last) return { reason: 'outside-parent', parent: parent.network };
    return block;
  }
  if (block.reason === 'host-bits-set') {
    const length = Number(block.containing.split('/')[1]);
    return { reason: block.reason, containing: block.containing, blockSize: 2 ** (32 - length) };
  }
  if (block.reason === 'noncontiguous-mask') {
    return { reason: block.reason, mask: String(raw).trim().split(/\/| +/)[1]! };
  }
  return { reason: block.reason };
}

/** NW02 core. Inspecting a plan never awards O02. All address expansion is confined to this /24. */
export function evaluateFences(action: FenceAction, attempt = 1, allocation: unknown = valleyAllocation) {
  return survey(action, attempt, allocation, 'bridge');
}

/** A provisional placement may only expose observations up to the current question. */
export function checkFenceStep(step: 'quilt' | 'cottage', action: FenceAction, attempt: number, allocation: unknown) {
  return survey(action, attempt, allocation, step);
}

function survey(action: FenceAction, attempt: number, allocation: unknown, through: 'quilt' | 'cottage' | 'bridge') {
  const residual = { attempt, plan: null, proof: null, saveWrites: 0 } as const;
  const parent = checkValley(allocation, attempt);
  if ('reason' in parent) {
    return { outcome: 'authoring-error', reason: parent.reason, recoverable: true,
      events: [parent, { type: 'return.offered', room: 'spec007:W02' }],
      residual: { ...residual, opened: false, learnerFailures: 0 } } as const;
  }
  const events: FenceEvent[] = [];
  const reject = (field: string, failure: Failure) => {
    events.push({ type: 'submission.rejected', field, ...failure }, { type: 'retry.offered', inspect: true });
    return { outcome: 'rejected', events, residual } as const;
  };
  if (action?.type === 'open-exercise') return { outcome: 'observed', events, residual } as const;
  if (action?.type !== 'inspect-plan' && action?.type !== 'submit-plan') return reject('type', { reason: 'invalid-form' });
  const plan = {} as Plan;
  const rows = {} as Layout['rows'];
  const chosen = new Map<Fence, Ipv4Prefix>();
  const occupied = new Set<number>();
  const probe: Layout['probe'] = { address: ip(parent.first + 127), role: 'unused', owner: null };
  for (const { name, need, kind } of valleyAllocation.links) {
    const field = 'fences.' + name;
    const raw = action.fences?.[name];
    if (!raw) return reject(field, { reason: 'missing-fence', need });
    const block = parseBlock(raw, parent);
    if ('reason' in block) return reject(field, block);
    if (kind === 'lan' && block.length === 31) return reject(field, { reason: 'point-to-point-only', linkKind: kind });
    const pad = block.length < 31 ? 1 : 0;
    const capacity = block.last - block.first + 1 - 2 * pad;
    if (capacity < need) return reject(field, { reason: 'insufficient-capacity', need, capacity });
    for (const [other, earlier] of chosen) {
      if (ipv4Overlaps(block, earlier)) {
        return reject(field, { reason: 'overlap', withFamily: other,
          intersection: block.length > earlier.length ? block.network : earlier.network });
      }
    }
    chosen.set(name, block);
    for (let i = block.first; i <= block.last; i++) occupied.add(i);
    plan[name] = block.network;
    rows[name] = { prefix: block.network, mask: block.mask, capacity,
      usable: [ip(block.first + pad), ip(block.last - pad)], directedBroadcast: pad ? ip(block.last) : null };
    if (ipv4Contains(block, parent.first + 127)) {
      probe.owner = name;
      probe.role = block.length === 31 ? 'endpoint' : role(block, parent.first + 127);
    }
  }
  if (!object(action.fences) || Object.keys(action.fences).length !== chosen.size) {
    return reject('fences', { reason: 'invalid-family' });
  }
  const land = Array.from({ length: parent.last - parent.first + 1 }, (_, i) => parent.first + i);
  const free = land.filter(n => !occupied.has(n));
  events.push({ type: 'layout.shown', rows, probe, unused: prefixes(free) });
  if (action.type === 'inspect-plan') return { outcome: 'observed', events, residual } as const;

  if (!Array.isArray(action.unused)) return reject('unused', { reason: 'invalid-form' });
  const marked = new Set<number>();
  for (const [i, text] of action.unused.entries()) {
    const block = parseBlock(text, parent);
    if ('reason' in block) return reject('unused[' + i + ']', block);
    for (let n = block.first; n <= block.last; n++) marked.add(n);
  }
  const missing = prefixes(free.filter(n => !marked.has(n)));
  const extra = prefixes(land.filter(n => marked.has(n) && occupied.has(n)));
  if (missing.length && extra.length) return reject('unused', { reason: 'different-addresses', missing, extra });
  if (missing.length) return reject('unused', { reason: 'missing-addresses', missing });
  if (extra.length) return reject('unused', { reason: 'extra-addresses', extra });
  if (through === 'quilt') return { outcome: 'observed', events, residual } as const;

  const cottage = action.cottage;
  const family = farms.find(name => name === cottage?.family);
  if (!cottage || !family) return reject('cottage.family', { reason: 'invalid-family' });
  const host = parseIpv4Address(cottage.address);
  if (host.outcome !== 'accepted') return reject('cottage.address', { reason: 'invalid-address' });
  const home = chosen.get(family)!;
  const actual = ip(home.last);
  const assigned = role(home, host.value);
  events.push({ type: 'cottage.shown', family, address: host.address, role: assigned, directedBroadcast: actual });
  if (assigned !== 'host') return reject('cottage.address', { reason: assigned, usable: rows[family].usable });
  if (addressOf(cottage.directedBroadcast) !== actual) {
    return reject('cottage.directedBroadcast', { reason: 'incorrect-broadcast', actual });
  }
  if (through === 'cottage') return { outcome: 'observed', events, residual } as const;

  // A separate trial reuses the first aligned pair, even on a /28, /29 or /30 bridge.
  const base = chosen.get('Bridge')!.first;
  const pair: BridgeTrial = { prefix: ip(base) + '/31', endpoints: [ip(base), ip(base + 1)], directedBroadcast: null };
  events.push({ type: 'bridge31.shown', ...pair });
  const trial = action.bridge31;
  if (!trial) return reject('bridge31', { reason: 'missing-proof', actual: pair });
  const prefix = parseIpv4Prefix(trial.prefix);
  if (prefix.outcome !== 'accepted' || prefix.network !== pair.prefix) {
    return reject('bridge31.prefix', { reason: 'incorrect-pair', actual: pair.prefix });
  }
  const endpoints = Array.isArray(trial.endpoints) ? trial.endpoints.map(addressOf) : [];
  if (endpoints.length !== 2 || !pair.endpoints.every(address => endpoints.includes(address))) {
    return reject('bridge31.endpoints', { reason: 'incorrect-endpoints', actual: pair.endpoints });
  }
  if (trial.directedBroadcast !== null) return reject('bridge31.directedBroadcast', { reason: 'no-directed-broadcast', actual: null });
  events.push({ type: 'proof.recorded', objective: 'spec007:O02', attempt });
  return { outcome: 'accepted', events, residual: { ...residual, plan, proof: 'spec007:O02' } } as const;
}
