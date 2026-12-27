// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv4Prefix, parseIpv4Address, ipv4Contains } from './ipv4.ts';
import { buildIpv4Packet, decrementIpv4Ttl } from './ipv4-header.ts';

// NW06 v1. Gary, default VRF. All local links, adjacencies and return paths
// are supplied. Clocks are virtual ms except for the X8 milestone counter.
export type StaticProfile = 'road' | 'biff' | 'crossing';
type Origin = 'direct' | 'IC-E1' | 'IC-E2' | 'dead-letter';
type Backup = 'B10' | 'B2' | 'B1';
type Service = 'U' | 'T' | Backup;
type Pin = 'host' | 'policy' | 'shared';
type Packet = 'letter' | 'second' | 'covered' | 'hole' | 'probe';
type Signal = 'up' | 'down';
type Prediction =
  | { nextHop: string }
  | { primary: string; because?: string }
  | { installed24: readonly string[] }
  | { standby: string | null }
  | { healthy: readonly string[]; failed: readonly string[] }
  | { default: string; serviceNetwork: string; host: string | null; fullySpecified: readonly string[] }
  | { covered: string; hole: string }
  | { before: string; after: string }
  | { outcome: string };
export type RoadStep = { readonly at: number } & (
  | { type: 'break' | 'repair' | 'advance' | 'read' }
  | { type: 'send'; packet: Exclude<Packet, 'probe'> }
  | { type: 'choose'; observation: 'primary-echo' | 'single-hop-bfd' }
  | { type: 'attach'; track: 1 }
  | { type: 'switchPin'; to: Pin }
  | { type: 'remove' | 'restore'; row: 'N' }
  | ({ type: 'predict' } & Prediction)
  | { type: 'report'; before: string; detour: string; restored: string; unused: string; child: string });
type RoadAction = { type: 'rehearse' | 'observe' | 'submit'; steps: readonly RoadStep[] };
type BiffAction = { type: 'predict'; readAt: readonly number[];
  claim: { downAt: number } | { downAtSeconds: string } | { session: string; scope: string } };
type CrossingAction = { type: 'negotiate'; checkBytes: number | null;
  claim: { first?: string; address?: string | null; addressSource?: string; fits?: boolean; mtuBytes?: number; overByBytes?: number } };
export type StaticAction = RoadAction | BiffAction | CrossingAction | { type: 'validate' };

type Fields = Record<string, unknown>;
export type StaticEvent = Readonly<{ type: string; at: number } & Fields>;
export interface StaticResult {
  readonly outcome: 'accepted' | 'observed' | 'rejected' | 'authoring-error';
  readonly events: readonly StaticEvent[];
  readonly residual: Readonly<{ at: number; proof: 'spec007:O06' | null; saveWrite: false } & Fields>;
  readonly reason?: string;
}

class Invalid extends Error {}
function check(condition: unknown, reason = 'outside-nw06-profile'): asserts condition {
  if (!condition) throw new Invalid(reason);
}
const object = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v);
const keys = (value: object, ...names: string[]) => Object.keys(value).length === names.length
  && names.every(k => Object.hasOwn(value, k));
const integer = (n: unknown, max: number, min = 0): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const isSet = (v: readonly string[], rows: readonly string[]) =>
  v.length === rows.length && rows.every(row => v.includes(row));
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function decision(events: StaticEvent[], at: number, fields: Fields, reason?: string,
  details: Fields = {}, earned = false): StaticResult {
  const retry = reason !== undefined;
  const proof = earned && !retry ? 'spec007:O06' : null;
  if (retry) events.push({ type: 'submission.rejected', at, reason, retry });
  else events.push({ type: 'submission.accepted', at, ...details });
  return { events, outcome: retry ? 'rejected' : 'accepted', ...(retry ? { reason } : {}),
    residual: { ...fields, at, proof, retry, canInspect: true, saveWrite: false } };
}
function observed(events: StaticEvent[], at: number, fields: Fields): StaticResult {
  return { events, outcome: 'observed', residual: { ...fields, at, proof: null, retry: false,
    canInspect: true, saveWrite: false } };
}

const primary = '203.0.113.2', spare = '203.0.113.18', gateway = '192.0.2.1';
const service = '198.51.100.0/24', responder = '198.51.100.254', aggregate = '10.20.0.0/16';
function route(prefix: string, via: string | null, ad = 1, port: string | null = null, track: 1 | null = null) {
  return { prefix, via, ad, metric: 0, interface: port, track } as const;
}
// Keep configured and resolved interfaces distinct on every command card.
export const roadRoutes = freeze({
  U: route(service, primary), T: route(service, primary, 1, null, 1),
  B10: route(service, spare, 10), B2: route(service, spare, 2), B1: route(service, spare),
  H: route(responder + '/32', primary, 1, 'Gi0/1'), C: route('10.20.0.0/24', '203.0.113.6', 1, 'Gi0/3'),
  N: route(aggregate, null, 1, 'Null0'), D: route('0.0.0.0/0', '203.0.113.10'),
} as const);
type Row = keyof typeof roadRoutes;
const connected = [
  { name: 'Primary', cidr: '203.0.113.1/30', port: 'Gi0/1' },
  { name: 'Spare', cidr: '203.0.113.17/30', port: 'Gi0/2' },
  { name: 'Grove', cidr: '203.0.113.5/30', port: 'Gi0/3' },
  { name: 'Upland', cidr: '203.0.113.9/30', port: 'Gi0/4' },
];
const packets = {
  probe: [gateway, responder, 64], letter: ['192.0.2.31', '198.51.100.7', 64],
  second: ['192.0.2.32', '198.51.100.7', 64], covered: ['192.0.2.31', '10.20.0.254', 64],
  hole: ['192.0.2.31', '10.20.1.1', 3],
} as const;
const scheduled = [0, 1000, 2000, 3000];
const timeout = 200, rtt = 20;

export interface RoadInitial {
  at: number; origin: Origin; bridge: Signal; localPeer: 'up'; singleHopBfd: 'up';
  primary: 'U' | 'T'; backup: Backup; pin: Pin; track1: 'pending' | Signal;
  lastSla: number | null; installed24: Service[]; summary: boolean;
}

export function roadStart(origin: Origin = 'direct', pin: Exclude<Pin, 'shared'> = 'host'): RoadInitial {
  return { at: 0, origin, bridge: 'up', localPeer: 'up', singleHopBfd: 'up', primary: 'U',
    backup: 'B10', pin, track1: 'pending', lastSla: null, installed24: ['U'], summary: true };
}

export function roadStation(backup: Backup = 'B10'): RoadInitial {
  const state: RoadInitial = { ...roadStart(), at: 50, primary: 'T', track1: 'up', lastSla: rtt, backup };
  state.installed24 = selectService(state);
  return state;
}

function selectService(state: RoadInitial): Service[] {
  const candidates: Service[] = [state.primary, state.backup];
  const eligible = candidates.filter(row => !roadRoutes[row].track || state.track1 === 'up');
  const distance = Math.min(...eligible.map(row => roadRoutes[row].ad));
  const best = eligible.filter(row => roadRoutes[row].ad === distance);
  const cost = Math.min(...best.map(row => roadRoutes[row].metric));
  return best.filter(row => roadRoutes[row].metric === cost);
}

function installed(state: RoadInitial): Row[] {
  const rows: Row[] = [...state.installed24];
  if (state.pin === 'host') rows.push('H');
  rows.push('C');
  if (state.summary) rows.push('N');
  return [...rows, 'D'];
}

function match(cidr: string, ip: string) {
  const prefix = parseIpv4Prefix(cidr, 'interface'), address = parseIpv4Address(ip);
  check(prefix.outcome === 'accepted' && address.outcome === 'accepted');
  return ipv4Contains(prefix, address.value) ? prefix.length : -1;
}

function peer(row: Row | 'policy') {
  const via = row === 'policy' ? primary : roadRoutes[row].via;
  check(via);
  const link = connected.find(l => match(l.cidr, via) >= 0);
  check(link && (row === 'policy' || !roadRoutes[row].interface || roadRoutes[row].interface === link.port));
  return { ...link, via };
}

function lookup(state: RoadInitial, packet: Packet): Row | 'policy' {
  if (packet === 'probe' && state.pin === 'policy') return 'policy';
  const [, destination] = packets[packet];
  const matches = installed(state).map(row => ({ row, length: match(roadRoutes[row].prefix, destination) }));
  const longest = Math.max(...matches.map(m => m.length));
  const rows = matches.filter(m => m.length === longest).map(m => m.row);
  if (rows.length === 1) return rows[0]!;
  // Fictional per-pair assignment for the two eligible equal-cost paths.
  const member = packet === 'letter' ? 'T' : packet === 'second' ? 'B1' : null;
  check(member && rows.includes(member), 'unmapped-ecmp-pair');
  return member;
}

function validateRoad(initial: unknown): RoadInitial {
  check(object(initial) && Object.hasOwn(initial, 'pin'), 'missing-independent-probe-path');
  const state = initial as unknown as RoadInitial;
  check(keys(state, ...Object.keys(roadStart())) && ['IC-E1', 'IC-E2', 'dead-letter', 'direct'].includes(state.origin)
    && state.localPeer === 'up' && state.singleHopBfd === 'up' && ['up', 'down'].includes(state.bridge)
    && ['U', 'T'].includes(state.primary) && ['B1', 'B2', 'B10'].includes(state.backup)
    && (state.pin === 'host' || state.pin === 'policy') && typeof state.summary === 'boolean'
    && integer(state.at, 3999) && Array.isArray(state.installed24));
  // A snapshot starts between completed operations, never inside a pending one.
  const due = scheduled.filter(t => t < state.at).at(-1);
  if (state.at === 0) check(state.track1 === 'pending' && state.lastSla === null
    && state.bridge === 'up' && state.primary === 'U' && state.backup === 'B10' && state.summary);
  else check(due !== undefined && state.lastSla !== null && (state.track1 === 'up' || state.track1 === 'down')
    && state.lastSla === due + (state.track1 === 'up' ? rtt : timeout) && state.lastSla <= state.at);
  const expected = selectService(state);
  check((state.primary !== 'U' || state.backup !== 'B1') && state.installed24.length === expected.length
    && expected.every((row, i) => row === state.installed24[i]));
  return structuredClone(state);
}

// A 28-byte ICMP reachability check. The courier's original UDP packet is
// untouched. Use the shared IPv4 checksum and transit expiry calculation.
function echo(source: string, destination: string, ttl: number, sequence: number, reply = false) {
  const typeCode = reply ? 0 : 8 << 8;
  const payload = new Uint8Array(8);
  const view = new DataView(payload.buffer);
  view.setUint16(0, typeCode);
  view.setUint16(2, 0xffff - (typeCode + 6 + sequence));
  view.setUint16(4, 6);
  view.setUint16(6, sequence);
  const result = buildIpv4Packet({ source, destination, protocol: 1, identification: sequence, ttl, payload });
  check(result.outcome === 'accepted');
  return result;
}

function transit(packet: ReturnType<typeof echo>, hops: number) {
  for (let i = 0; i < hops; i++) {
    const step = decrementIpv4Ttl(packet.bytes);
    check(step.outcome === 'accepted');
    packet = step;
  }
  return packet.header.ttl;
}

interface Evidence {
  before?: number; untrackedLoss?: number; farProbe?: number; detector?: 'primary-echo';
  attached?: boolean; failedPrimaryProbe?: number; backupReply?: number; repaired?: boolean;
  primaryProbeRestored?: number; after?: number; coveredReply?: number; discard?: number;
}

function road(state: RoadInitial, action: RoadAction): StaticResult {
  const { steps } = action;
  check(keys(action, 'type', 'steps') && Array.isArray(action.steps) && steps.length <= 256);
  const events: StaticEvent[] = [];
  const emit = (type: string, fields: Fields = {}) => events.push({ at: state.at, type, ...fields });
  const queue: { at: number; run: () => void }[] = [];
  const later = (at: number, run: () => void) => queue.push({ at, run });
  const samples: number[] = state.lastSla === null ? [] : [state.lastSla];
  const summarySamples: number[] = [];
  const stale: number[] = [];
  let revision = 0, summaryRevision = 0;
  let facts: Evidence = {};
  let pending: { sequence: number; timeoutAt: number; replyDue: number | null } | null = null;
  let detourReply: number | undefined;
  let probeVia: string | undefined;
  let primaryVerified = false;
  let expiry: number | undefined;
  let restoredSummary = false;
  const flows: Partial<Record<Packet, Row>> = {};
  const fields = (): Fields => ({ ...state, ...(pending ? { pending } : {}),
    ...(stale.length ? { staleSamples: stale.slice().sort((a, b) => a - b) } : {}) });
  function invalidate(summaryOnly = false) {
    summaryRevision++;
    if (!summaryOnly) {
      revision++;
      primaryVerified = false;
      stale.push(...samples.splice(0));
      delete facts.after;
    }
    stale.push(...summarySamples.splice(0));
    delete facts.coveredReply;
    delete facts.discard;
  }
  function refresh(old: Row[]) {
    state.installed24 = selectService(state);
    const current = installed(state);
    for (const row of old) if (!current.includes(row)) emit('withdraw', { row });
    for (const row of current) if (!old.includes(row)) emit('install', { row });
  }

  function complete(sequence: number, via: string, received: boolean, sentRevision: number) {
    const { at, lastSla } = state;
    const old = installed(state);
    const signal = received ? 'up' : 'down';
    const changed = state.track1 !== signal;
    pending = null;
    probeVia = via;
    emit(received ? 'sla.reply' : 'sla.timeout', { operation: 1, sequence });
    const current = sentRevision === revision;
    // A changed Track 1 invalidates service readings only when the /24 consumes it.
    if (changed && state.primary === 'T') invalidate();
    else if (lastSla !== null && samples.includes(lastSla)) {
      samples.splice(samples.indexOf(lastSla), 1);
      stale.push(lastSla);
    }
    if (changed) {
      state.track1 = signal;
      emit('track.changed', { id: 1, state: signal });
      refresh(old);
    }
    state.lastSla = at;
    samples.push(at);
    if (!received && state.primary === 'U') {
      emit('retained', { row: 'U', reason: 'untracked-next-hop-still-up' });
    } else if (!received && !changed) {
      emit('retained', { row: state.backup, reason: 'primary-still-down' });
    }
    // The installed /24 follows the monitor even when the learner mistakenly
    // shares its path. Only an independent measurement can certify the bridge.
    primaryVerified = current && via === primary && state.pin !== 'shared' && received && state.bridge === 'up';
    if (!current || via !== primary || state.pin === 'shared') return;
    if (!received && state.bridge === 'down') {
      if (state.primary === 'U') facts.farProbe = at;
      else if (facts.attached && old.includes(state.backup)) facts.failedPrimaryProbe = at;
    } else if (received && state.bridge === 'up' && changed && facts.repaired
      && old.includes(state.backup) && state.installed24.includes('T')) facts.primaryProbeRestored = at;
  }

  function loop(sequence: number, packet: ReturnType<typeof echo>, atGary: boolean) {
    const router = atGary ? 'Gary' : 'Upland';
    const row = atGary ? lookup(state, 'hole') : aggregate;
    check(match(aggregate, packet.header.destination) >= 0);
    if (row === 'N') return discard();
    const ttlIn = packet.header.ttl;
    const next = decrementIpv4Ttl(packet.bytes);
    if (next.outcome === 'drop') {
      emit('expire', { packet: 'hole', router, row, ttlIn, ttlOut: 0, reason: next.reason, onwardAdjacency: false });
      emit('icmp.error', { router, source: gateway, destination: packet.header.source, icmp: [11, 0],
        sequence, path: [router, packet.header.source], ttl: 64 });
      expiry = state.at;
      summarySamples.push(state.at);
      return;
    }
    check(next.outcome === 'accepted');
    const link = atGary ? peer('D') : { via: '203.0.113.9', port: 'to-Gary' };
    emit('forward', { packet: 'hole', router, row, via: link.via, interface: link.port,
      ttlIn, ttlOut: next.header.ttl });
    later(state.at + 1, () => loop(sequence, next, !atGary));
  }

  function discard() {
    emit('discard', { packet: 'hole', row: 'N', reason: 'unused-aggregate', interface: 'Null0',
      egress: null, adjacency: false });
    facts.discard = state.at;
    summarySamples.push(state.at);
  }

  function send(packet: Packet) {
    const sequence = state.at;
    const sentRevision = packet === 'covered' ? summaryRevision : revision;
    const [source, destination, ttl] = packets[packet];
    const row = lookup(state, packet);
    if (row === 'N') return discard();
    const request = echo(source, destination, ttl, sequence);
    if (row === 'D') return loop(sequence, request, true);
    const { via, name, port } = peer(row);
    const local = source === gateway;
    const lost = via === primary && state.bridge === 'down';
    const path = [...(local ? [] : [source]), 'Gary', name, lost ? 'farBridge' : destination];
    if (packet === 'letter' || packet === 'second') {
      check(row !== 'policy');
      flows[packet] = row;
    }
    emit('outbound', { packet, row, via, interface: port, path, ttl: transit(request, local ? 1 : 2) });
    if (local) pending = { sequence, timeoutAt: sequence + timeout, replyDue: lost ? null : sequence + rtt };
    if (lost) {
      emit('drop', { packet, site: 'farBridge', reason: 'span-cut' });
      if (local) later(sequence + timeout, () => complete(sequence, via, false, sentRevision));
      else {
        samples.push(sequence);
        if (row === 'U' && packet === 'letter') facts.untrackedLoss = sequence;
      }
      return;
    }
    later(sequence + rtt, () => {
      const reply = echo(destination, source, 64, sequence, true);
      const path = [destination, name === 'Grove' ? 'Grove' : 'Spare', 'Gary', ...(local ? [] : [source])];
      emit('reply', { packet, sequence, path, ttl: transit(reply, local ? 1 : 2) });
      if (local) return complete(sequence, via, true, sentRevision);
      if ((packet === 'covered' ? summaryRevision : revision) !== sentRevision) {
        stale.push(state.at);
        return;
      }
      if (packet === 'covered') {
        summarySamples.push(state.at);
        facts.coveredReply = state.at;
        return;
      }
      samples.push(state.at);
      if (packet !== 'letter') return;
      if (row === 'U') facts.before = state.at;
      if (row === state.backup) {
        detourReply = state.at;
        if (facts.failedPrimaryProbe && sequence >= facts.failedPrimaryProbe
          && state.bridge === 'down' && state.track1 === 'down') facts.backupReply = state.at;
      }
      if (row === 'T' && facts.primaryProbeRestored && sequence >= facts.primaryProbeRestored) facts.after = state.at;
    });
  }

  function predict(step: Extract<RoadStep, { type: 'predict' }>) {
    const { at, installed24, backup } = state;
    const { type: _type, at: _at, ...claim } = step;
    const end = fields();
    const score = (correct: boolean, reason: string, details = {}) =>
      decision(events, at, end, correct ? undefined : reason, correct ? details : {});
    if ('nextHop' in claim) {
      check(keys(claim, 'nextHop') && typeof claim.nextHop === 'string');
      const link = peer(lookup(state, 'letter'));
      const correct = [link.via, link.name].includes(claim.nextHop);
      if (correct && state.track1 === 'down') end['remaining'] = ['persistent-probe', 'recovery', 'summary'];
      return score(correct, 'wrong-installed-next-hop', { nextHop: link.via });
    }
    if ('installed24' in claim) {
      check(keys(claim, 'installed24') && Array.isArray(claim.installed24));
      return score(isSet(claim.installed24, installed24), pending ? 'primary-reply-pending' : 'wrong-installed-routes');
    }
    if ('primary' in claim) {
      check((keys(claim, 'primary') || keys(claim, 'primary', 'because')) && typeof claim.primary === 'string');
      const correct = primaryVerified ? ['recovered', 'healthy'].includes(claim.primary)
        && (claim.because === undefined || claim.because === 'primary-echo')
        : ['unverified', 'not-verified'].includes(claim.primary);
      if (probeVia === spare) {
        end['primaryVerified'] = false;
        emit('compare', { sla: 'reply-on-Spare', bridge: state.bridge });
        return score(correct, 'shared-probe-created-false-recovery');
      }
      if (!primaryVerified && detourReply !== undefined) {
        end['detourReply'] = detourReply;
        end['remaining'] = ['repair', 'primary-reply', 'reinstall'];
      }
      return score(correct, pending ? 'primary-reply-pending' : 'backup-success-is-not-primary-recovery');
    }
    if ('standby' in claim) {
      check(keys(claim, 'standby'));
      const standby = installed24.includes(backup) ? [] : [backup];
      Object.assign(end, { standby, flows });
      return score(claim.standby === (standby[0] ?? null), 'equal-ad-and-metric-with-multipath-carries-both');
    }
    if ('healthy' in claim) {
      check(keys(claim, 'healthy', 'failed') && Array.isArray(claim.healthy) && Array.isArray(claim.failed));
      const healthy = selectService({ ...state, track1: 'up' });
      const failed = selectService({ ...state, track1: 'down' });
      return score(isSet(claim.healthy, healthy) && isSet(claim.failed, failed),
        'compare-eligible-paths-by-distance', { healthy, failed });
    }
    if ('fullySpecified' in claim) {
      check(keys(claim, 'default', 'serviceNetwork', 'host', 'fullySpecified') && Array.isArray(claim.fullySpecified));
      const rows = installed(state);
      const fullySpecified = rows.filter(id => roadRoutes[id].via && roadRoutes[id].interface);
      const classified = { default: rows.find(id => roadRoutes[id].prefix.endsWith('/0')),
        serviceNetwork: rows.find(id => roadRoutes[id].prefix === service),
        host: rows.find(id => roadRoutes[id].prefix.endsWith('/32')) ?? null, fullySpecified };
      emit('classify', classified);
      return score(claim.default === classified.default && claim.serviceNetwork === classified.serviceNetwork
        && claim.host === classified.host && isSet(claim.fullySpecified, fullySpecified),
      'resolved-interface-was-not-configured');
    }
    if ('covered' in claim) {
      check(keys(claim, 'covered', 'hole'));
      const covered = lookup(state, 'covered'), hole = lookup(state, 'hole');
      const right = claim.covered === covered && claim.hole === hole;
      if (right) end['remaining'] = ['failure', 'detour', 'recovery'];
      return score(right, 'child-is-more-specific', { covered, hole });
    }
    if ('before' in claim) {
      check(keys(claim, 'before', 'after'));
      return score(expiry !== undefined && restoredSummary && facts.discard !== undefined
        && claim.before === 'ttl-expired' && claim.after === 'unused-aggregate', 'verify-before-and-after-discard');
    }
    check(keys(claim, 'outcome'));
    return score(expiry !== undefined && claim.outcome === 'ttl-expired', 'default-feeds-upstream-summary');
  }

  function report(step: Extract<RoadStep, { type: 'report' }>) {
    const { at, origin } = state;
    check(keys(step, 'type', 'at', 'before', 'detour', 'restored', 'unused', 'child'));
    const { before, detector, untrackedLoss, failedPrimaryProbe, backupReply,
      primaryProbeRestored, after, coveredReply, discard } = facts;
    const end = fields();
    const verified = action.type === 'rehearse' && state.primary === 'T' && state.backup === 'B10'
      && state.pin !== 'shared' && state.bridge === 'up' && state.summary && state.track1 === 'up'
      && (origin !== 'IC-E1' || detector === 'primary-echo') && before && untrackedLoss && failedPrimaryProbe
      && backupReply && primaryProbeRestored && after && coveredReply && discard
      && before < untrackedLoss && untrackedLoss < failedPrimaryProbe && failedPrimaryProbe < backupReply
      && backupReply < primaryProbeRestored && primaryProbeRestored < after;
    if (!verified) return decision(events, at, end, 'missing-fresh-road-evidence');
    end['observations'] = { primaryReply: after, coveredReply, discard };
    if (origin === 'IC-E1') end['spareRoad'] = { recipient: 'Root Bailiff', detector, localSpan: state.localPeer,
      before, untrackedLoss, backupReply, failedPrimaryProbe, primaryProbeRestored, after,
      detour: 'observed', report: 'W06-only', w24Certified: false, cityWrite: false };
    if (step.before !== peer('U').name || step.detour !== peer(state.backup).name || step.restored !== peer('T').name
      || step.unused !== 'discard' || step.child !== 'deliver') return decision(events, at, end, 'report-disagrees-with-paths');
    return decision(events, at, end, undefined, { objective: 'spec007:O06' }, true);
  }

  // Resolve network events through the selected instant before reading a card.
  // A replay always starts from the original snapshot, never from a claimed proof.
  for (const at of scheduled) if (at >= state.at) later(at, () => send('probe'));
  function advance(at: number) {
    check(integer(at, 3999, state.at));
    while (queue.length) {
      queue.sort((a, b) => a.at - b.at);
      if (queue[0]!.at > at) break;
      const event = queue.shift()!;
      state.at = event.at;
      event.run();
    }
    state.at = at;
  }
  if (!steps.length) advance(state.at);
  for (const [i, step] of steps.entries()) {
    check(object(step) && Object.hasOwn(step, 'type') && Object.hasOwn(step, 'at'));
    if (action.type === 'observe') check(step.type === 'read' && step.at === state.at);
    advance(step.at);
    const old = installed(state);
    const shape = (...names: string[]) => check(keys(step, 'at', 'type', ...names));
    switch (step.type) {
      case 'advance':
        shape();
        break;
      case 'read':
        shape();
        emit('card', { command: 'show ip route', filter: 'static', observer: 'Gary', vrf: 'default',
          family: 'ipv4', rows: old });
        break;
      case 'send':
        shape('packet');
        check(['letter', 'second', 'covered', 'hole'].includes(step.packet));
        send(step.packet);
        break;
      case 'break':
        shape();
        invalidate();
        facts = facts.before ? { before: facts.before } : {};
        state.bridge = 'down';
        emit('bridge.cut', { localLink: state.localPeer, singleHopBfd: state.singleHopBfd });
        break;
      case 'choose':
        shape('observation');
        check(['primary-echo', 'single-hop-bfd'].includes(step.observation));
        if (step.observation === 'single-hop-bfd') {
          emit('compare', { singleHopBfd: state.singleHopBfd, farProbe: state.track1 === 'down' ? 'timeout' : state.track1,
            localSpan: state.localPeer });
          const gap = { detour: 'gap', untrackedLoss: facts.untrackedLoss, farProbe: facts.farProbe,
            cityWrite: false, w24Certified: false };
          return decision(events, state.at, { ...fields(), ...(state.origin === 'IC-E1' ? { spareRoad: gap } : {}) },
            'adjacent-peer-does-not-test-far-span');
        }
        if (!facts.farProbe || state.bridge !== 'down') return decision(events, state.at, fields(), 'probe-not-yet-observed');
        facts.detector = step.observation;
        emit('observation.chosen', { evidenceAt: facts.farProbe, observation: step.observation });
        break;
      case 'attach':
        shape('track');
        check(step.track === 1);
        invalidate();
        facts.attached = state.primary === 'U' && state.bridge === 'down' && state.track1 === 'down'
          && !!facts.farProbe && !!facts.untrackedLoss;
        state.primary = 'T';
        emit('attached', { track: 1, primary: state.primary, eligible: state.track1 === 'up' });
        refresh(old);
        break;
      case 'repair':
        shape();
        invalidate();
        facts.repaired = state.bridge === 'down' && !!facts.backupReply;
        state.bridge = 'up';
        emit('bridge.repaired', { track1: state.track1, installed24: state.installed24 });
        break;
      case 'switchPin':
        shape('to');
        check(['host', 'policy', 'shared'].includes(step.to));
        invalidate();
        facts = {};
        state.pin = step.to;
        refresh(old);
        break;
      case 'remove':
      case 'restore':
        shape('row');
        check(step.row === 'N');
        invalidate(true);
        state.summary = step.type === 'restore';
        restoredSummary = state.summary && expiry !== undefined;
        refresh(old);
        break;
      case 'predict':
      case 'report':
        check(i === steps.length - 1);
        return step.type === 'predict' ? predict(step) : report(step);
      default: throw new Invalid('unsupported-road-step');
    }
  }
  return observed(events, state.at, { ...fields(), worldChange: false, notebookWrite: false, completion: false });
}

// Single established asynchronous BFD session with no routing client.
export function biffStart(fault: 'far' | 'adjacent' = 'far') {
  return { at: 0, session: 'up', fault, faultAt: 1, localRequiredMinRx: 100, peerDesiredMinTx: 80,
    peerDetectMult: 3, localDetectMult: 4, validControls: fault === 'far' ? [0, 81, 174, 254] : [0] };
}

function biff(initial: unknown, action: BiffAction | { type: 'validate' }): StaticResult {
  check(object(initial) && Object.hasOwn(initial, 'peerDetectMult'), 'missing-remote-detect-mult');
  check(keys(initial, ...Object.keys(biffStart())));
  const { at, session, fault, faultAt, localRequiredMinRx, peerDesiredMinTx,
    peerDetectMult, localDetectMult, validControls } = initial as unknown as ReturnType<typeof biffStart>;
  check(at === 0 && session === 'up' && (fault === 'adjacent' || fault === 'far') && integer(faultAt, 500, 1)
    && integer(localRequiredMinRx, 500, 1) && integer(peerDesiredMinTx, 500, 1)
    && integer(localDetectMult, 255, 1) && integer(peerDetectMult, 255, 1)
    && Array.isArray(validControls) && validControls[0] === 0 && validControls.length <= 501);
  const interval = Math.max(localRequiredMinRx, peerDesiredMinTx);
  const detection = peerDetectMult * interval;
  for (const [i, time] of validControls.entries()) {
    check(integer(time, 500) && (fault !== 'adjacent' || time < faultAt));
    const gap = time - (validControls[i - 1] ?? 0);
    check(!i || (gap >= interval * 0.75 && gap <= interval && gap < detection));
  }
  if (action.type === 'validate') return observed([], 0, { started: false });
  const { readAt, claim } = action;
  check(keys(action, 'type', 'readAt', 'claim') && object(claim)
    && Array.isArray(readAt) && readAt.length > 0 && readAt.length <= 501);
  for (const [i, time] of readAt.entries()) check(integer(time, 500, (readAt[i - 1] ?? -1) + 1));
  const end = readAt.at(-1)!;
  // Continued adjacent control traffic is stipulated through a distant cut.
  // Missing samples cannot silently introduce a second, adjacent failure.
  check(validControls.at(-1)! + interval >= (fault === 'far' ? end : faultAt), 'incomplete-bfd-controls');
  const events: StaticEvent[] = [];
  let lastValid = 0;
  let deadline: number | null = null;
  let expired: number | null = null;
  const times = new Set([...validControls, faultAt, ...readAt]);
  for (const time of [...times].sort((a, b) => a - b)) {
    if (time > end) break;
    if (deadline !== null && deadline <= time) {
      events.push({ at: deadline, type: 'bfd.down', diag: 1, reason: 'control-detection-time-expired' });
      expired = deadline;
      deadline = null;
    }
    if (validControls.includes(time)) {
      lastValid = time;
      deadline = lastValid + detection;
      events.push({ at: time, type: 'bfd.received', peer: primary, deadline });
    }
    if (time === faultAt) events.push(fault === 'far'
      ? { at: time, type: 'bridge.cut', adjacency: 'up' } : { at: time, type: 'peer.silent', carrier: 'up' });
    if (readAt.includes(time)) events.push({ at: time, type: 'bfd.sample', session: expired === null ? 'up' : 'down' });
  }
  const status = expired === null ? 'up' : 'down';
  const result = { peer: fault === 'adjacent' && faultAt <= end ? 'silent' : 'up', session: status,
    lastValid, deadline, carrier: 'up' };
  let correct: boolean;
  if ('session' in claim) {
    check(keys(claim, 'session', 'scope'));
    correct = claim.session === status && ['adjacent', 'Gary-to-' + primary].includes(claim.scope);
  } else if ('downAt' in claim) {
    check(keys(claim, 'downAt') && integer(claim.downAt, 128000));
    correct = claim.downAt === expired;
  } else {
    check(keys(claim, 'downAtSeconds') && typeof claim.downAtSeconds === 'string');
    correct = /^\d{1,3}(?:\.\d{1,3})?$/.test(claim.downAtSeconds) && expired !== null
      && Number(claim.downAtSeconds) === expired / 1000;
  }
  return decision(events, end, result, correct ? undefined : fault === 'far'
    ? 'far-break-does-not-silence-peer' : 'deadline-starts-at-last-valid-control');
}

// Optional X8 loan instrument. Supplied peer ACKs and identifier only.
// No IPv6 question, earlier-room visit or ticket credit follows from this run.
const client = '203.0.113.30', unspecified = '0.0.0.0';
const ethernet = 1500, overhead = 6 + 2;
export function crossingStart(media: 'native' | 'pppoe', exchange: 'ack' | 'failed' = 'ack', request = unspecified) {
  return { at: 0, media, session: null, lower: 'ready', lcp: 'closed', ipcp: 'closed', ipv6cp: 'closed',
    clientAddress: null, lcpExchange: exchange, ipcpRequest: request, peerRequests: exchange === 'ack'
      ? 'accepted' : 'one premature IPCP request during LCP at step 2', peerMruBytes: media === 'pppoe' ? ethernet - overhead : ethernet };
}

function crossing(initial: unknown, action: CrossingAction | { type: 'validate' }): StaticResult {
  check(object(initial));
  const state = initial as unknown as ReturnType<typeof crossingStart>;
  const { media, lcpExchange, ipcpRequest, peerMruBytes } = state;
  const pppoe = media === 'pppoe';
  const mtu = ethernet - (pppoe ? overhead : 0);
  check(integer(peerMruBytes, 65535, 1));
  check(!pppoe || peerMruBytes <= mtu, 'larger-pppoe-payload-unsupported');
  const template = crossingStart(media, lcpExchange, ipcpRequest);
  check((pppoe || media === 'native') && (lcpExchange === 'ack' || (!pppoe && lcpExchange === 'failed'))
    && (ipcpRequest === unspecified || ipcpRequest === client) && keys(state, ...Object.keys(template))
    && Object.entries(template).every(([k, v]) => initial[k] === v));
  if (action.type === 'validate') return observed([], 0, { started: false });
  const { claim, checkBytes } = action;
  check(keys(action, 'type', 'claim', 'checkBytes') && object(claim) && Object.keys(claim).length
    && (checkBytes === null || (lcpExchange === 'ack' && integer(checkBytes, 65535, 20))));
  const events: StaticEvent[] = [];
  const emit = (type: string, fields: Fields = {}) => events.push({ at: events.length + 1, type, ...fields });
  const session = pppoe ? 6 : null;
  const end = { session, ipv6Score: false, ticketCredit: false, canExit: true };
  if (pppoe) {
    emit('PADI', { sender: 'client', session: 0 });
    emit('PADO', { sender: 'concentrator', session: 0 });
    emit('PADR', { sender: 'client', session: 0 });
    emit('PADS', { sender: 'concentrator', session });
  }
  if (lcpExchange === 'failed') {
    check(keys(claim, 'address'));
    emit('lcp.pending');
    emit('ipcp.discarded', { reason: 'link-establishment', addressAssigned: false });
    emit('lcp.failed', { reason: 'exchange-incomplete', ipcp: 'closed', ipv6cp: 'closed' });
    return decision(events, events.length + 1, { ...end, lcp: 'failed', ipcp: 'closed', ipv6cp: 'closed',
      clientAddress: null, mtuBytes: null }, claim.address === null ? undefined : 'no-ipcp-before-lcp');
  }
  emit('lcp.open', { bothAck: true });
  let id = 1;
  emit('ipcp.request', { address: ipcpRequest, id });
  if (ipcpRequest === unspecified) {
    emit('ipcp.nak', { offer: client, id });
    emit('ipcp.request', { address: client, id: ++id });
  }
  emit('ipcp.ack', { address: client, id });
  emit('ipcp.open', { client, peer: '203.0.113.29' });
  emit('ipv6cp.signpost', { supplied: 'ipv6cpSignpost', score: false });
  const expected: Fields = { first: 'lcp', address: client, addressSource: 'ipcp', mtuBytes: mtu };
  if (checkBytes !== null) {
    const fits = checkBytes <= mtu;
    const payloadBytes = checkBytes + (pppoe ? overhead : 0);
    Object.assign(expected, { fits, overByBytes: Math.max(0, checkBytes - mtu) });
    emit(fits ? 'mtu.fit' : 'mtu.exceeded', { ipBytes: checkBytes, payloadBytes, ...(fits ? {} : { mtuBytes: mtu }) });
  }
  check(Object.keys(claim).every(k => Object.hasOwn(expected, k)));
  const sizeOnly = checkBytes !== null && (keys(claim, 'fits') || keys(claim, 'overByBytes'));
  const explanation = pppoe ? keys(claim, 'mtuBytes', 'address')
    : keys(claim, 'first', 'address') || keys(claim, 'first', 'address', 'addressSource');
  const correct = (sizeOnly || explanation) && Object.entries(claim).every(([k, v]) => expected[k] === v);
  return decision(events, events.length + 1, { ...end, lcp: 'open', ipcp: 'open', ipv6cp: 'iid-only',
    clientAddress: client, mtuBytes: mtu }, correct ? undefined : claim.mtuBytes === ethernet - 6 && pppoe
    ? 'include-two-byte-ppp-protocol' : 'check-ppp-exchange');
}

function validateRoadExercise(initial: unknown): StaticResult {
  check(object(initial));
  const { required, authoredSteps, endAt, additionalPackets, ...rest } = initial;
  const state = validateRoad(rest);
  if (required !== undefined) {
    check(required === 'prove-recovery' && keys(initial, ...Object.keys(state), 'required', 'authoredSteps', 'endAt')
      && Array.isArray(authoredSteps) && authoredSteps.length === 2 && integer(endAt, 3999, state.at)
      && state.bridge === 'down' && state.primary === 'T' && state.track1 === 'down');
    const [repair, report] = authoredSteps;
    check(object(repair) && keys(repair, 'type', 'at') && repair['type'] === 'repair'
      && integer(repair['at'], endAt, state.at) && object(report) && keys(report, 'type', 'at', 'primary')
      && report['type'] === 'report' && report['primary'] === 'recovered' && integer(report['at'], endAt, repair['at']));
    const result = road(structuredClone(state), { type: 'submit', steps: [
      { type: 'repair', at: repair['at'] }, { type: 'predict', at: report['at'], primary: 'recovered' },
    ] });
    check(result.outcome === 'accepted' && result.events.some(e => e.type === 'install' && e['row'] === 'T'),
      'recovery-proof-has-no-post-repair-probe');
    return observed([], state.at, { started: false });
  }
  if (additionalPackets !== undefined) {
    check(object(additionalPackets) && Array.isArray(authoredSteps) && authoredSteps.length <= 256);
    for (const step of authoredSteps) {
      if (step?.type !== 'send' || typeof step.packet !== 'string' || !Object.hasOwn(additionalPackets, step.packet)) continue;
      const extra = additionalPackets[step.packet];
      check(object(extra) && typeof extra['destination'] === 'string');
      if (state.installed24.length > 1 && match(service, extra['destination']) >= 0) {
        check(Object.values(packets).some(([s, d]) => s === extra['source'] && d === extra['destination']),
          'unmapped-ecmp-pair');
      }
    }
  }
  check(keys(initial, ...Object.keys(state)));
  return observed([], state.at, { started: false });
}

/** Immutable result for one isolated exercise. Unsupported author data never
 * produces a learner failure, proof, save or partial transcript. */
export function runStaticTrial(profile: StaticProfile, initial: unknown, action: StaticAction): StaticResult {
  try {
    check(object(action) && Object.hasOwn(action, 'type'));
    if (action.type === 'validate') check(keys(action, 'type'));
    if (profile === 'road') {
      if (action.type === 'validate') return freeze(validateRoadExercise(initial));
      check(action.type === 'observe' || action.type === 'submit' || action.type === 'rehearse');
      return freeze(road(validateRoad(initial), action));
    }
    if (profile === 'biff') {
      check(action.type === 'predict' || action.type === 'validate');
      return freeze(biff(initial, action));
    }
    check(profile === 'crossing');
    check(action.type === 'negotiate' || action.type === 'validate');
    return freeze(crossing(initial, action));
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const at = object(initial) && integer(initial['at'], 3999) ? initial['at'] : 0;
    const reason = error.message;
    return freeze({ outcome: 'authoring-error', reason, events: [{ at, type: 'authoring.refused', reason, recoverable: true }],
      residual: { at, started: false, learnerFailure: false, proof: null, saveWrite: false, retain: 'prior-state', canExit: true } });
  }
}

/** W06 can replay any prefix from the same start, including waits and card reads. */
export function replayRoad(steps: readonly RoadStep[], initial = roadStart()) {
  return runStaticTrial('road', initial, { type: 'rehearse', steps });
}
