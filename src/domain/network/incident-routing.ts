// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { bgpCouncil } from './bgp.ts';
import { runEigrpTopology } from './eigrp.ts';
import { lookupFib } from './fib.ts';
import { ipv4Contains, parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';
import { keys } from './nat64-model.ts';
import { runOspfSpf } from './ospf.ts';
import { IOS_XE_DISTANCE } from './rib.ts';

// NW24 v1 · Atlas VRF. Two independently observed families on the same
// backbone. All times are authored milliseconds, including the SPF and
// installation observations. BFD detects a lost adjacency, never delivery.
const vrf = 'Atlas';
const bfd = { lastControlMs: 0, intervalMs: 100, multiplier: 3 } as const;
const loss = { link: 'GX', atMs: 1, carrier: 'up',
  detectMs: bfd.lastControlMs + bfd.multiplier * bfd.intervalMs } as const;
const source = '192.0.2.31', destination = '198.51.100.7';
const aggregate = '192.0.2.0/24', unused = '192.0.2.200';
const good = { prefix: '198.51.100.0/24', nextHop: '10.24.0.1', origin: 64498 } as const;
const bogus = { prefix: '198.51.100.0/25', nextHop: '203.0.113.26', origin: 64510 } as const;
const peers = { X: '203.0.113.18', L: '203.0.113.2', P: bogus.nextHop } as const;
const primaryAD = IOS_XE_DISTANCE.static;
const network = { prefix: good.prefix, tracked: true, backupAD: 10 } as const;
const detours = {
  s24: network, s25: { ...network, prefix: bogus.prefix }, s32: { ...network, prefix: destination + '/32' },
  lostTie: { ...network, prefix: bogus.prefix, backupAD: 25 },
  noTrack: { ...network, tracked: false }, noBackup: { ...network, backupAD: null },
  noFloat: { ...network, backupAD: primaryAD },
} as const;

export type StaticDetour = keyof typeof detours;
export interface IncidentPlan {
  readonly accord: 'Link-State' | 'DUAL';
  readonly policy: 'observe' | 'reject';
  readonly summary: 'withdrawn' | 'restored' | 'noDiscard';
  readonly static?: StaticDetour;
}
export interface IncidentRoute {
  readonly prefix: string;
  readonly source: 'eBGP' | 'iBGP' | 'static';
  readonly via: keyof typeof peers;
  readonly nextHop: string;
  readonly immediate: string;
  readonly ad: number;
}

export function freeze<const T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function validPlan(plan: unknown): plan is IncidentPlan {
  return (keys(plan, 'accord', 'policy', 'summary') ||
    (keys(plan, 'accord', 'policy', 'summary', 'static') && typeof plan.static === 'string' && Object.hasOwn(detours, plan.static))) &&
    (plan.accord === 'Link-State' || plan.accord === 'DUAL') && (plan.policy === 'observe' || plan.policy === 'reject') &&
    (plan.summary === 'restored' || plan.summary === 'withdrawn' || plan.summary === 'noDiscard');
}

function block(prefix: string) {
  const parsed = parseIpv4Prefix(prefix, 'network', 'author');
  if (parsed.outcome !== 'accepted') throw new Error('Invalid fixed Atlas prefix');
  return parsed;
}

// One effective NW14 authorization. Check coverage, maximum length and
// origin independently so the two failures on P remain visible.
function classify(route: typeof good | typeof bogus) {
  const prefix = block(route.prefix);
  const record = bgpCouncil.registry[0], cover = block(record.prefix);
  const covered = cover.first <= prefix.first && prefix.last <= cover.last;
  const reasons: ('length' | 'origin')[] = [];
  if (prefix.length > record.maxLength) reasons.push('length');
  if (route.origin !== record.asn) reasons.push('origin');
  const state = !covered ? 'NotFound' : reasons.length ? 'Invalid' : 'Valid';
  return { prefix: route.prefix, origin: route.origin, reasons, state } as const;
}

function spf(connected: boolean) {
  const links = { XL: 2, GL: 15, GR: 10, RL: 10, ...connected && { GX: 3 } };
  const tree = runOspfSpf({ routers: ['G','X','L','R'], links, root: 'G' });
  if (tree.outcome !== 'observed' || tree.paths['L']?.length !== 1) return null;
  const path = [...tree.paths['L'][0]!];
  return { path, cost: tree.costs['L']! + 1 }; // L's stub
}

function recalculate(accord: IncidentPlan['accord']) {
  if (accord === 'Link-State') {
    const first = spf(true), next = spf(false);
    if (!first || !next) return null;
    return { method: 'SPF', before: first.path, after: next.path, costs: [first.cost, next.cost] } as const;
  }
  // Reuse NW11's historical FD and strict feasibility test. Its variance
  // station is separate. Atlas installs only its lowest feasible total.
  const neighbors = { X: 'X', Y: 'L', Z: 'R' } as const;
  const pass = runEigrpTopology({ priorFD: 30, unit: 'illustrative', rows: {
    X: { rd: 27, link: 3 }, Y: { rd: 25, link: 15 }, Z: { rd: 35, link: 10 },
  } });
  if (pass.outcome !== 'observed') return null;
  const rows = pass.rows.map(row => ({ via: neighbors[row.via], rd: row.rd, link: row.link,
    total: row.cd, feasible: row.passes }));
  const first = rows.find(r => r.feasible), next = rows.find(r => r.feasible && r.via !== 'X');
  if (first?.via !== 'X' || next?.via !== 'L') return null;
  return { method: 'feasible-successor', priorFD: pass.fd, rows, before: ['G', first.via, 'L'],
    after: ['G', next.via], costs: [first.total, next.total] } as const;
}

type Backbone = NonNullable<ReturnType<typeof recalculate>>;
function rehearsal(family: 'ipv4' | 'ipv6', change: Backbone) {
  const igp = change.method === 'SPF'
    ? family === 'ipv4' ? 'OSPFv2' : 'OSPFv3'
    : family === 'ipv4' ? 'EIGRP' : 'EIGRP for IPv6';
  const [before, after] = change.costs;
  return { observer: 'G', family, igp, events: [
    [0, 'installed', change.before[1]!, before], [loss.atMs, 'loss', loss.link], [loss.detectMs, 'BFD', 'down'],
    [310, change.method, change.after[1]!, after], [320, 'installed', change.after[1]!, after],
  ] } as const;
}

function track(option?: StaticDetour) {
  if (!option) return null;
  const config = detours[option];
  // The pinned /32 never follows the floating backup. Carrier stays
  // up, so an untracked primary remains installed after the loss.
  const timeoutMs = 350;
  const events = config.tracked
    ? [[0, 'echo via X', 'up'], [loss.atMs, 'loss', loss.link], [timeoutMs, 'echo via X', 'timeout'],
      [timeoutMs, 'withdraw', 'X']] as const : [];
  return { ...config, primaryAD, primary: peers.X, alternate: config.backupAD === null ? null : peers.L,
    pinnedProbe: config.tracked ? '198.51.100.254/32 via X only' : null, events, timeoutMs: config.tracked ? timeoutMs : null,
    floating: config.backupAD !== null && config.backupAD > primaryAD, withdrawn: config.tracked };
}

function route(prefix: string, source: IncidentRoute['source'], via: IncidentRoute['via'], ad: number): IncidentRoute {
  return { prefix, source, via, ad, nextHop: source === 'iBGP' ? good.nextHop : peers[via], immediate: peers[via] };
}

// The two BGP routes have different NLRI. First elect one source for each
// identical prefix. Only then ask NW05 which installed prefix covers .7.
function select(recursion: 'X' | 'L', filtered: boolean, tracking: ReturnType<typeof track>) {
  const offers = [route(good.prefix, 'iBGP', recursion, IOS_XE_DISTANCE.ibgp)];
  if (!filtered) offers.push(route(bogus.prefix, 'eBGP', 'P', IOS_XE_DISTANCE.ebgp));
  if (tracking) {
    if (!tracking.withdrawn) offers.push(route(tracking.prefix, 'static', 'X', primaryAD));
    if (tracking.backupAD !== null) offers.push(route(tracking.prefix, 'static', 'L', tracking.backupAD));
  }
  const installed = offers.filter(candidate =>
    !offers.some(other => other.prefix === candidate.prefix && other.ad < candidate.ad));
  const entries = installed.map(r => ({ ...r, route: r.prefix, interface: 'G' + r.via, mode: 'forward' as const,
    resolution: r.source === 'iBGP' ? [r.prefix, good.nextHop + '/32'] : [r.prefix] }));
  const lookup = lookupFib({ family: 'ipv4', vrf, entries }, destination);
  if (lookup.outcome !== 'matched' || lookup.members.length !== 1) return null;
  const selected = installed.find(r => r.prefix === lookup.prefix)!;
  const contested = offers.some(r => r !== selected && r.prefix === selected.prefix);
  const rule = contested ? 'same-prefix-AD' : lookup.matches.length === 1 ? 'only-match' : 'longest-match';
  return { installed, selected, rule } as const;
}

/** R retains the two authorized /26s independently of the advertisement to L. */
export function lookupIncidentSummary(address: string, discard = true) {
  const ip = parseIpv4Address(address, 'author');
  if (ip.outcome !== 'accepted' || !ipv4Contains(block(aggregate), ip.value)) return null;
  if (['192.0.2.0/26','192.0.2.64/26'].some(p => ipv4Contains(block(p), ip.value))) return 'G';
  return discard ? 'Null0' : null;
}

function returnRoute(summary: IncidentPlan['summary']) {
  const atL = summary === 'withdrawn' ? null : 'R';
  const sender = lookupIncidentSummary(source, summary !== 'noDiscard');
  const hole = lookupIncidentSummary(unused, summary !== 'noDiscard');
  return { atL, sender, unused: hole, safe: atL === 'R' && sender === 'G' && hole === 'Null0' } as const;
}

function ipv4Path(route: IncidentRoute, reverse: ReturnType<typeof returnRoute>) {
  const hosts = { source, destination };
  if (route.via === 'P') return { ...hosts, forward: ['M','G','P'], reply: [], stop: 'discard-P' } as const;
  if (route.via === 'X') return { ...hosts, forward: ['M','G'], reply: [], stop: 'lost-GX' } as const;
  const forward = ['M','G','L','H'] as const;
  if (!reverse.atL) return { ...hosts, forward, reply: ['H','L'], stop: 'no-route-L' } as const;
  if (reverse.sender !== 'G') return { ...hosts, forward, reply: ['H','L','R'], stop: 'no-specific-R' } as const;
  return { ...hosts, forward, reply: ['H','L',reverse.atL,reverse.sender,'M'], stop: null } as const;
}

/** Routing at 360 ms. Paths describe what can be tested, never a signed
 * observation. The independent IPv6 return via R does not use the /24. */
export function inspectIncident(plan: IncidentPlan) {
  if (!validPlan(plan)) return { outcome: 'authoring-error', reason: 'invalid-incident-plan' } as const;
  const backbone = recalculate(plan.accord);
  const leak = classify(bogus);
  const filtered = plan.policy === 'reject' && (leak.state === 'Invalid' || leak.prefix === bogus.prefix);
  const tracking = track(plan.static);
  if (!backbone || backbone.before[1] !== 'X' || backbone.after[1] !== 'L' || classify(good).state !== 'Valid') {
    return { outcome: 'authoring-error', reason: 'inconsistent-backbone' } as const;
  }
  const initial = select(backbone.before[1], false, null);
  const after = select(backbone.after[1], filtered, tracking);
  if (!initial || !after || initial.selected.via !== 'P') {
    return { outcome: 'authoring-error', reason: 'inconsistent-incident' } as const;
  }
  const reverse = returnRoute(plan.summary);
  return freeze({
    outcome: 'observed', vrf, accord: plan.accord, bfd, loss, backbone, tracking, leak, filtered,
    rehearsal: { ipv4: rehearsal('ipv4', backbone), ipv6: rehearsal('ipv6', backbone) },
    initial: initial.selected, route: after.selected, installed: after.installed, rule: after.rule, reverse,
    summary: { prefix: aggregate, advertisement: plan.summary, unused },
    ipv4: ipv4Path(after.selected, reverse),
    ipv6: { source: '2001:db8:1::31', destination: '2001:db8:24::7',
      forward: ['M', ...backbone.after, 'H'], reply: ['H','L','R','G','M'], stop: null },
  });
}
export type IncidentSnapshot = Extract<ReturnType<typeof inspectIncident>, { outcome: 'observed' }>;
