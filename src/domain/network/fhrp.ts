// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { scenarioTopology } from '../../content/schema-types.generated.ts';
import { forwardEthernetFrame } from '../ethernet-egress.ts';
import { ethernetFcs } from '../ethernet-integrity.ts';
import { createForwardingDatabase, stepForwardingDatabase, type FdbEntry, type ForwardingDatabase } from '../forwarding-database.ts';
import { parseMacAddress } from '../mac-address.ts';
import { encodeNeighborFrame } from '../neighbor-resolution.ts';
import { buildArpFrame, buildNetworkFrame } from './frame.ts';
import { ipv4Contains, parseIpv4Prefix } from './ipv4.ts';
import { buildIpv4Packet, decrementIpv4Ttl, type Ipv4Packet } from './ipv4-header.ts';

// NW03 v1, IPv4/default. Each call starts an isolated finite recording. Times
// are selected receive instants in virtual ms, not live protocol schedules.
export type FhrpProfile = 'gate' | 'vulture' | 'llamas' | 'forms' | 'island';
export interface GateAnswer {
  takeover: string;
  virtualMac: string;
  hostMapping: string;
  hostArpRequired: boolean;
  switch: string;
  cause: string;
  afterReturn: string;
}
type Client = 'One' | 'Two';
type Forwarders = Readonly<Partial<Record<1 | 2, string>>>;
export type FhrpAction =
  | { type: 'validate' }
  | { type: 'inspect'; atMs: number }
  | { type: 'predict-election'; active: string }
  | { type: 'predict-hold'; throughMs: number; tookOver: boolean; restoreMs?: number }
  | { type: 'classify-switch'; throughMs: number; gratuitousEffect: string; firstMove: string | null }
  | { type: 'diagnose-cache'; host: string; finding: string; sharedFailover: string }
  | { type: 'run-and-explain'; steps: readonly string[]; answer: GateAnswer }
  | { type: 'predict-vrrp'; throughMs: number; shutdown: 'silence' | 'priority-zero-at-1000';
      mac: string; active: string | null; returnMs?: number }
  | { type: 'resolve'; requests: readonly { atMs: number; client: Client }[]; avg: string; clientRows: Record<Client, string> }
  | { type: 'predict-failure'; silence: 'A'; throughMs: number; avgRecord: string; avfRecord: Forwarders }
  | { type: 'predict-avg' | 'predict-avf'; throughMs: number; avg: string; avf: Forwarders }
  | { type: 'identify'; answer: { vector: string; line: string; dot: string; rudy: string; accessVlan: number | null } }
  | { type: 'predict-arp'; target: string; reply: boolean; reason: string }
  | { type: 'repair-and-probe'; expectReply: boolean;
      setAccessVlan?: { b: number }; setB?: { ip: string; prefix: number; gateway: string | null } };

type Fields = Record<string, unknown>;
export type FhrpEvent = Readonly<{ type: string; atMs: number } & Fields>;
const object = (v: unknown): v is Fields => v !== null && typeof v === 'object' && !Array.isArray(v);
const time = (v: number, max: number) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const revision = (v: number) => Number.isSafeInteger(v) && v > 0;
const strings = (...values: unknown[]) => values.every(v => typeof v === 'string' && v.length > 0);
const dotted = (value: unknown) => parseMacAddress(value, 'destination').canonical
  ?.replaceAll(':', '').match(/.{4}/g)?.join('.');

function same(value: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(value) && value.length === expected.length
    && expected.every((v, i) => same(value[i], v));
  return object(expected)
    ? object(value) && Object.keys(value).length === Object.keys(expected).length
      && Object.keys(expected).every(k => Object.hasOwn(value, k) && same(value[k], expected[k]))
    : value === expected;
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
}

const ticket = 'spec007:X2', objective = 'spec007:O03';
function decision<const R extends { atMs: number }>(events: FhrpEvent[], end: R,
  outcome: 'accepted' | 'observed' | 'rejected' | 'authoring-error' = 'accepted', proof = false) {
  const retry = outcome === 'rejected';
  return { outcome, events, residual: { ...end, earned: proof ? [ticket, objective] : [],
    retry, learnerFailure: retry, saveWrites: 0, earlierRealmWrites: 0 } };
}

function refused(reason = 'outside-nw03-profile') {
  const events = [{ type: 'content.refused', atMs: 0, reason, recover: 'replace-fixture' }];
  return { ...decision(events, { atMs: 0, inputUnchanged: true, observations: [] }, 'authoring-error'), reason };
}

function reject<R extends { atMs: number }>(events: FhrpEvent[], end: R, reason: string, observed: Fields) {
  events.push({ type: 'answer.rejected', atMs: end.atMs, reason, observed, options: ['inspect', 'retry'] });
  return decision(events, end, 'rejected');
}

function card(atMs: number, observer: string, command: string, row: Fields) {
  return { type: 'card.read', atMs, observer, command, family: 'ipv4', vrf: 'default', rows: [row] };
}

// Ordinary broadcasts and ARP replies use the existing Iron City ingress,
// integrity, VLAN, source learning and egress rules. A tick here is one ms.
function bridge(bridgeId: string, ports: Record<string, number | 'trunk'>, lifetime: number, seed: FdbEntry[] = []) {
  const id = (local: string) => 'spec002:' + local;
  const local = (name: string) => name.slice('spec002:'.length);
  const ids = Object.keys(ports);
  const trunk = Object.values(ports).includes('trunk');
  const vlan = (vid: number) => id('VLAN-' + vid);
  const vlans = (trunk ? [30, 31, 99] : [30]).map(vid => ({ id: vlan(vid), vid }));
  const topology: scenarioTopology = {
    id: id('TOPOLOGY-NW03-' + bridgeId), roomId: id(trunk ? 'C05' : 'C03'), vlans, observationPortIds: ids.map(id),
    devices: [{ id: id(bridgeId), kind: 'bridge', ports: ids.map(port => ({ id: id(port), medium: 'copper',
      membership: ports[port] === 'trunk'
        ? { mode: 'trunk', allowedVlanIds: [30, 31].map(vlan), nativeVlanId: vlan(99), tagNative: false }
        : { mode: 'access', dataVlanId: vlan(ports[port]!) } })) },
    ...ids.map(port => ({ id: id(port + '-host'), kind: 'host' as const, ports: [
      { id: id(port + '-nic'), medium: 'copper' as const, membership: { mode: 'endpoint' as const } }] }))],
    links: ids.map(port => ({ id: id(port + '-link'), medium: 'copper', ends: [id(port), id(port + '-nic')] })),
  };
  const states = Object.fromEntries(vlans.map(v => [v.id,
    Object.fromEntries(ids.map(port => [id(port), 'forwarding' as const]))]));
  function seeded(tick: number, rows: FdbEntry[]): ForwardingDatabase {
    const db = createForwardingDatabase(id(bridgeId), tick, lifetime, rows.map(row => ({ ...row, portId: id(row.portId) })));
    if (db.kind === 'authoring-error') throw new Error(db.reason);
    return db;
  }
  let db = seeded(0, seed);
  return {
    rows: () => db.rows.map(row => ({ vlan: row.vid, port: local(row.portId), mac: dotted(row.mac)! })),
    advance(tick: number) {
      const change = stepForwardingDatabase(topology, db, tick);
      if (change.kind === 'authoring-error') throw new Error(change.reason);
      db = change.database;
      return change.events.includes('expire-dynamic');
    },
    // HSRP control multicast is outside the ordinary egress model. Project
    // just its one admitted virtual source, with no host data delivery.
    control(tick: number, mac: string, portId: string) {
      db = seeded(tick, [{ kind: 'dynamic', vid: 30, mac, portId, lastSeenTick: tick }]);
    },
    receive(tick: number, ingressPortId: string, capture: Uint8Array) {
      const step = forwardEthernetFrame(topology, db, states, { tick, ingressPortId: id(ingressPortId), capture, captureFcs: 'included' }, 'quay');
      if (step.kind === 'authoring-error') throw new Error(step.reason);
      db = step.learning.database;
      return { admission: step.admission, egress: step.selection.egress.map(local) };
    },
  };
}

const group = 30, vip = '10.30.0.1', broadcast = 'ffff.ffff.ffff';
const hMac = '0000.0c07.ac' + group.toString(16).padStart(2, '0');
const helloMs = 3000, holdMs = 10_000, normalAge = 300_000, settledMs = 33_000;
const routers = {
  Henry: { port: 'p1', priority: 110, address: 2 },
  Harriet: { port: 'p2', priority: 100, address: 3 },
} as const;
type Router = keyof typeof routers;
type GateStation = 'spec002:C03' | 'spec007:W03';
const stationValid = (s: GateStation) => s === 'spec002:C03' || s === 'spec007:W03';
export const gateArp = Object.freeze({ etherType: '0806', src: hMac, dst: broadcast, opcode: 2,
  senderIp: vip, senderMac: hMac, targetIp: vip, targetMac: broadcast });
export const gateSteps = Object.freeze(['inspect-before', 'silence-Henry', 'step-to-10000',
  'inspect-takeover', 'restore-at-12500', 'inspect-at-33000', 'explain'] as const);

function virtualRow(port: string, lastSourceMs: number, lifetime: number) {
  return { vlan: 30, mac: hMac, port, kind: 'dynamic', lastSourceMs, expiresMs: lastSourceMs + lifetime };
}
const hostRow = (host: string, mac: string, kind = 'dynamic') => ({ host, ip: vip, mac, kind });

export function gateElection(station: GateStation = 'spec007:W03', henryPreempt = true) {
  return { atMs: 0, station, protocolVersion: 1, henryPreempt, priorActive: null,
    eligible: ['Henry', 'Harriet'] as Router[], configuredVip: vip, group };
}

interface GateOptions {
  station?: GateStation;
  henryPreempt?: boolean;
  ageMs?: 10000 | 300000;
  attempt?: number;
  revision?: number;
  receiveMs?: number;
  takeoverHello?: 'lost-before-ingress' | 'admitted-p2';
  takeoverArpFcs?: 'valid' | 'invalid';
  pinLantern?: boolean;
}

/** Local loan by default. The caller owns actual visit eligibility and attempt identity. */
export function gateStart(options: GateOptions = {}) {
  const { station = 'spec007:W03', henryPreempt = true, ageMs = normalAge, attempt = 1,
    revision = 1, receiveMs, takeoverHello = 'lost-before-ingress', takeoverArpFcs = 'valid', pinLantern } = options;
  return { atMs: 0, station, ticket, attempt, revision, protocolVersion: 1, henryPreempt,
    active: 'Henry', standby: 'Harriet', lastValidActiveHelloMs: 0, ageMs,
    virtualRows: [virtualRow(routers.Henry.port, 0, ageMs)], hostRows: [hostRow('Seal', hMac),
      pinLantern ? hostRow('Lantern', '0200.0000.3002', 'static') : hostRow('Lantern', hMac)],
    takeoverHello, takeoverArpFcs,
    ...receiveMs === undefined ? {} : { inFlight: { packet: 'valid-active-hello', sender: 'Henry', receiveMs } } };
}

function election(start: ReturnType<typeof gateElection>, answer: string) {
  if (!same(start, gateElection(start.station, start.henryPreempt)) || !strings(answer)) return refused();
  const candidates = start.eligible.map(router => ({ router, priority: routers[router].priority }));
  const [first, second] = candidates.slice().sort((a, b) => b.priority - a.priority
    || routers[b.router].address - routers[a.router].address);
  const tie = first!.priority === second!.priority;
  const active = first!.router, standby = second!.router;
  const events = [
    { type: 'hsrp.compare', atMs: 0, candidates, tie },
    { type: 'hsrp.selection', atMs: 0, active, standby, reason: tie ? 'higher-ip' : 'higher-priority', mac: hMac },
  ];
  const end = { atMs: 0, active, standby, virtualMac: hMac, trafficObserved: false };
  return answer === active ? decision(events, end) : reject(events, end, 'address-only-breaks-priority-tie', { active });
}

type Gate = ReturnType<typeof gateStart>;
function gateRecording(s: Gate) {
  const events: FhrpEvent[] = [];
  const observer = 'Brass', age = s.ageMs;
  const first = s.virtualRows[0]!;
  const brass = bridge(observer, { p1: 30, p2: 30, p3: 30, p4: 30 }, age,
    [{ vid: 30, mac: first.mac, portId: first.port, kind: 'dynamic', lastSeenTick: first.lastSourceMs }]);
  let row: typeof first | null = first;
  let hostRows = s.hostRows;
  let firstMove: string | null = null;
  let gratuitousEffect = 'discard';

  function cards(atMs: number, active: Router) {
    events.push(card(atMs, 'Harriet', 'show standby brief', { interface: 'Vlan30', group,
      priority: routers.Harriet.priority, state: active === 'Harriet' ? 'Active' : 'Standby', active, vip }));
    if (row) events.push(card(atMs, observer, 'show mac address-table', row));
    for (const host of hostRows) events.push(card(atMs, host.host, 'show ip arp', host));
  }

  function advance(atMs: number) {
    if (!brass.advance(atMs)) return;
    events.push({ type: 'expire-dynamic', atMs, observer, row });
    row = null;
  }

  function learn(atMs: number, frame: string, periodic?: Router) {
    const before = row;
    const port = brass.rows()[0]!.port;
    row = virtualRow(port, atMs, age);
    const effect = !before ? 'learn' : before.port === port ? 'refresh' : 'move';
    if (effect === 'move') firstMove ??= frame;
    if (periodic) events.push({ type: 'hello.refresh', atMs, sender: periodic, src: hMac, port, observer, expiresMs: row.expiresMs });
    else if (effect === 'refresh') events.push({ type: 'refresh-source', atMs, observer, frame, port, expiresMs: row.expiresMs });
    else events.push({ type: effect + '-source', atMs, observer, frame, before, after: row });
    return effect;
  }

  function hello(atMs: number, router: Router, periodic = false) {
    brass.control(atMs, hMac, routers[router].port);
    learn(atMs, 'active.hello', periodic ? router : undefined);
  }

  function activate(atMs: number, router: Router) {
    const { priority, port } = routers[router];
    const result = router === 'Harriet' ? s.takeoverHello : 'admitted-p1';
    const fcs = router === 'Harriet' ? s.takeoverArpFcs : 'valid';
    events.push({ type: 'hsrp.active', atMs, router, group, priority, vip, mac: hMac },
      { type: 'hello.sent', atMs, router, src: hMac, result });
    if (result !== 'lost-before-ingress') hello(atMs, router);
    const frame = 'arp.gratuitous';
    events.push({ type: frame, atMs, router, packet: 'gate.arp', port, fcs });
    const src = parseMacAddress(gateArp.src, 'source').canonical!;
    const dst = parseMacAddress(gateArp.dst, 'destination').canonical!;
    const capture = encodeNeighborFrame({ ethernet: { type: '0x0806', src, dst },
      arp: { hardwareType: 1, protocolType: '0x0800', hardwareLength: 6, protocolLength: 4, operation: gateArp.opcode,
        senderProtocol: gateArp.senderIp, senderHardware: src, targetProtocol: gateArp.targetIp, targetHardware: dst } });
    if (fcs === 'invalid') capture[63] = capture[63]! ^ 1;
    const { admission, egress } = brass.receive(atMs, port, capture);
    if (admission.kind !== 'admitted') {
      events.push({ type: 'frame.discard', atMs, observer, reason: 'bad-fcs', learn: false, egress });
      return;
    }
    if (router === 'Harriet') events.push({ type: 'admit-vlan-' + admission.vid, atMs, observer, port, frame });
    const effect = learn(atMs, frame);
    if (router === 'Harriet') gratuitousEffect = effect;
    events.push({ type: 'broadcast.flood', atMs, observer, frame, egress });
    const before = hostRows;
    hostRows = before.map((h, i) => h.kind === 'dynamic' && h.ip === gateArp.senderIp && egress.includes('p' + (i + 3))
      ? { ...h, mac: gateArp.senderMac } : h);
    const mappingChanges = hostRows.filter((h, i) => before[i]!.mac !== h.mac).length;
    events.push({ type: 'host.compare', atMs, rows: hostRows, requests: 0, mappingChanges });
    for (const h of hostRows) if (h.mac !== hMac) {
      events.push({ type: 'cache.mismatch', atMs, host: h.host, nextFrameDst: h.mac, required: hMac, reason: 'static-physical-pin' });
    }
  }

  function silence(throughMs: number) {
    let lastValidMs = s.lastValidActiveHelloMs;
    let due = lastValidMs + holdMs;
    const pending = (atMs: number) => events.push({ type: 'hold.pending', atMs, observer: 'Harriet',
      lastKnown: 'Henry', remainingMs: due - atMs, local: 'Standby' });
    events.push({ type: 'henry.silent', atMs: 0, resign: false, carrier: 'up', harrietDeadlineMs: due });
    const receive = s.inFlight?.receiveMs;
    // At equality the existing Active hello precedes expiry. A returning
    // router's Listen event, in contrast, follows the takeover.
    if (receive !== undefined && receive <= throughMs) {
      const previousDueMs = due;
      if (receive === due) pending(due - 1);
      advance(receive);
      lastValidMs = receive;
      due = receive + holdMs;
      events.push({ type: 'hello.received', atMs: receive, sender: 'Henry', observer: 'Harriet', src: hMac, holdDueMs: due });
      hello(receive, 'Henry');
      if (receive === previousDueMs) {
        events.push({ type: 'hold.cancelled', atMs: receive, observer: 'Harriet', previousDueMs });
        if (receive === throughMs) return due;
      }
    }
    pending(Math.min(throughMs, due - 1));
    advance(Math.min(throughMs, due));
    if (throughMs >= due) {
      events.push({ type: 'hold.expired', atMs: due, observer: 'Harriet', lastValidMs });
      activate(due, 'Harriet');
    }
    return due;
  }

  function recover(takeoverMs: number, restoreMs: number, endMs: number) {
    const atMs = takeoverMs + helloMs;
    const activePriority = routers.Harriet.priority, localPriority = routers.Henry.priority;
    events.push({ type: 'router.return', atMs: restoreMs, router: 'Henry', state: 'Listen' },
      { type: 'hello.received', atMs, sender: 'Harriet', observer: 'Henry', activePriority, localPriority });
    hello(atMs, 'Harriet');
    const coup = s.henryPreempt && localPriority > activePriority;
    const active = coup ? 'Henry' : 'Harriet', standby = coup ? 'Harriet' : 'Henry';
    if (coup) {
      events.push({ type: 'hsrp.coup', atMs, sender: active }, { type: 'hsrp.resign', atMs, sender: standby, nextState: 'Speak' });
      activate(atMs, active);
    } else {
      events.push({ type: 'hsrp.defer', atMs, router: standby, reason: 'preempt-disabled', state: 'Listen' },
        { type: 'hsrp.speak', atMs: restoreMs + holdMs, router: standby });
    }
    events.push({ type: 'hsrp.standby', atMs: (coup ? atMs : restoreMs + holdMs) + holdMs, router: standby });
    for (let tick = atMs + helloMs; tick <= endMs; tick += helloMs) hello(tick, active, true);
    events.sort((a, b) => a.atMs - b.atMs);
    cards(endMs, active);
    return { active, standby };
  }
  return { events, cards, silence, recover, tables: () => ({ virtualRows: row ? [row] : [], hostRows }),
    effects: () => ({ firstMove, gratuitousEffect }) };
}

function gate(s: Gate, a: FhrpAction) {
  if (s.protocolVersion !== 1) return refused('missing-hsrp-version');
  if (!stationValid(s.station) || typeof s.henryPreempt !== 'boolean') return refused();
  if (a.type === 'predict-election') return election(s as unknown as ReturnType<typeof gateElection>, a.active);
  if (s.lastValidActiveHelloMs !== 0) return refused('unknown-active-timer-origin');
  if (Array.isArray(s.virtualRows) && s.virtualRows.length > 1) return refused('two-ports-one-dynamic-key');
  const { station, attempt, henryPreempt, ageMs, takeoverHello, takeoverArpFcs } = s;
  const receiveMs = s.inFlight?.receiveMs;
  const pinLantern = s.hostRows?.[1]?.kind === 'static';
  if (!revision(attempt) || !revision(s.revision) || (ageMs !== holdMs && ageMs !== normalAge)
    || (takeoverHello !== 'admitted-p2' && takeoverHello !== 'lost-before-ingress')
    || (takeoverArpFcs !== 'valid' && takeoverArpFcs !== 'invalid')
    || (receiveMs !== undefined && (!time(receiveMs, holdMs) || receiveMs === 0))
    || !same(s, gateStart({ station, attempt, revision: s.revision, henryPreempt, ageMs, takeoverHello,
      takeoverArpFcs, pinLantern, ...receiveMs === undefined ? {} : { receiveMs } }))) return refused();
  const full = a.type === 'run-and-explain' || a.type === 'inspect' && a.atMs === settledMs;
  const trace = gateRecording(s), { events, tables } = trace;
  if (a.type === 'inspect' && a.atMs === 0) {
    trace.cards(0, 'Henry');
    return decision(events, { atMs: 0, active: s.active, standby: s.standby, ...tables(), holdDueMs: holdMs }, 'observed');
  }
  const ordinary = ageMs === normalAge && takeoverHello === 'lost-before-ingress' && takeoverArpFcs === 'valid';
  if (full) {
    if (!ordinary || receiveMs !== undefined || pinLantern) return refused();
    if (a.type === 'run-and-explain') {
      if (!same(a.steps, gateSteps) || !a.answer) return refused();
      const { takeover, virtualMac, hostMapping, hostArpRequired, switch: move, cause, afterReturn } = a.answer;
      if (typeof hostArpRequired !== 'boolean' || !strings(takeover, virtualMac, hostMapping, move, cause, afterReturn)
        || Object.keys(a.answer).length !== 7) return refused();
    }
    trace.cards(0, 'Henry');
  } else if (a.type === 'predict-hold') {
    if (!ordinary || pinLantern || !time(a.throughMs, (receiveMs ?? 0) + holdMs) || typeof a.tookOver !== 'boolean'
      || a.restoreMs !== undefined && (a.restoreMs !== a.throughMs || a.restoreMs !== holdMs || receiveMs !== undefined)) return refused();
  } else if (a.type === 'classify-switch') {
    if (pinLantern || receiveMs !== undefined || a.throughMs !== holdMs || !strings(a.gratuitousEffect)
      || a.firstMove !== null && !strings(a.firstMove)) return refused();
  } else if (a.type !== 'diagnose-cache' || !ordinary || !pinLantern || receiveMs !== undefined
    || !strings(a.host, a.finding, a.sharedFailover)) return refused();

  const atMs = a.type === 'predict-hold' ? a.throughMs : holdMs;
  const due = trace.silence(atMs), tookOver = atMs >= due;
  const takeover = { atMs, active: tookOver ? 'Harriet' : null, standby: tookOver ? null : 'Harriet',
    ...tables(), ...tookOver ? {} : { lastKnown: 'Henry', holdDueMs: due } };
  if (a.type === 'predict-hold') {
    if (a.restoreMs !== undefined) events.push({ type: 'router.return', atMs, router: 'Henry', state: 'Listen' });
    const end = { ...takeover, ...a.restoreMs === undefined ? {} : { returnState: 'Listen' } };
    if (a.tookOver !== tookOver) return tookOver
      ? reject(events, end, 'active-timer-expired', { active: end.active })
      : reject(events, end, 'active-timer-still-running', { remainingMs: due - atMs });
    if (!s.inFlight && a.restoreMs === undefined) trace.cards(atMs, tookOver ? 'Harriet' : 'Henry');
    return decision(events, end);
  }

  trace.cards(atMs, 'Harriet');
  const before = s.virtualRows[0]!, after = takeover.virtualRows[0];
  const { gratuitousEffect, firstMove } = trace.effects();
  if (a.type === 'classify-switch') {
    if (gratuitousEffect === a.gratuitousEffect && firstMove === a.firstMove) return decision(events, takeover);
    if (gratuitousEffect === 'learn') return reject(events, takeover, 'no-live-row', { prior: 'expired', effect: gratuitousEffect });
    if (gratuitousEffect === 'discard') return reject(events, takeover, 'no-good-ingress', { port: after?.port, active: takeover.active });
    return reject(events, takeover, 'first-admitted-source', { firstMove, gratuitousEffect });
  }
  if (a.type === 'diagnose-cache') {
    const unrepaired = takeover.hostRows.filter(h => h.mac !== hMac).map(h => h.host);
    const end = { ...takeover, unrepaired };
    return a.host === unrepaired[0] && a.finding === 'stale-physical-pin' && a.sharedFailover === 'worked'
      ? decision(events, end) : reject(events, end, 'isolated-static-entry',
        { affected: unrepaired, switchPort: after?.port, sealGateway: takeover.hostRows[0]!.mac });
  }

  if (!after || firstMove !== 'arp.gratuitous' || gratuitousEffect !== 'move'
    || !same(takeover.hostRows, s.hostRows)) return refused('missing-live-failover');
  const roles = trace.recover(due, 12_500, settledMs);
  const end = { atMs: settledMs, ...roles, ...tables() };
  if (a.type === 'inspect') return decision(events, end, 'observed');
  const answer = a.answer;
  if (answer.takeover !== takeover.active) return reject(events, end, 'hold-expired', { active: takeover.active });
  if (dotted(answer.virtualMac) !== after.mac) return reject(events, end, 'same-group-virtual-mac', { takeoverMac: after.mac });
  if (answer.hostArpRequired || answer.hostMapping !== 'unchanged') {
    return reject(events, end, 'no-client-request-needed', { requests: 0, rows: takeover.hostRows });
  }
  if (answer.afterReturn !== roles.active) return reject(events, end,
    henryPreempt ? 'higher-priority-preempts' : 'priority-without-preemption', roles);
  if (answer.switch !== before.port + '-to-' + after.port || answer.cause !== 'gratuitous-frame-source') {
    return reject(events, end, 'switch-proof-required', { before, after });
  }
  events.push({ type: 'proof.checked', atMs: settledMs, ticket, objective, switch: 'live-move', hosts: 'unchanged', active: roles.active });
  return decision(events, end, 'accepted', true);
}

// RFC 9568, IPv4 non-owners. A shutdown advert uses only skew. The
// returning Backup's preemption policy controls whether lower adverts reset it.
const vrid = 30, vMac = '0000.5e00.01' + vrid.toString(16).padStart(2, '0');
const advertCs = 100, period = 10 * advertCs;
const priorities = { North: 192, South: 128 };
type Bird = keyof typeof priorities;
const skew = (bird: Bird) => (256 - priorities[bird]) * advertCs / 256;
const down = (bird: Bird) => 3 * period + 10 * skew(bird);

export function vrrpStart(northPreempt = true) {
  return { atMs: 0, active: 'North', backup: 'South', lastAdvertisementMs: 0,
    lastPriority: priorities.North, northPreempt, bridge: { [vMac]: 'p1' }, hostRows: [hostRow('Seal', vMac)] };
}

function vrrp(s: ReturnType<typeof vrrpStart>, a: FhrpAction) {
  if (s.lastAdvertisementMs !== 0) return refused('unknown-vrrp-advertisement-origin');
  if (typeof s.northPreempt !== 'boolean' || !same(s, vrrpStart(s.northPreempt))) return refused();
  const { hostRows } = s;
  const events: FhrpEvent[] = [];
  let port = s.bridge[vMac]!;
  function read(atMs: number, observer: Bird, active: Bird) {
    events.push(card(atMs, observer, 'show vrrp brief', { interface: 'Vlan30', vrid, priority: priorities[observer],
      state: active === observer ? 'Active' : 'Backup', active, vip }));
  }
  function takeover(atMs: number, sender: Bird) {
    const newPort = sender === 'South' ? 'p2' : 'p1';
    events.push({ type: 'vrrp.timer', atMs, observer: sender, remainingMs: 0 },
      { type: 'vrrp.advertise', atMs, sender, src: vMac, vrid, priority: priorities[sender] },
      { type: 'move-source', atMs, observer: 'Roost', frame: 'vrrp.advertisement', mac: vMac, oldPort: port, newPort },
      { type: 'vrrp.gratuitous', atMs, sender, dst: broadcast, ip: vip, senderMac: vMac, targetMac: vMac },
      { type: 'vrrp.active', atMs, router: sender, hostRows });
    port = newPort;
  }
  if (a.type === 'inspect' && a.atMs === 0) {
    read(0, 'North', 'North');
    read(0, 'South', 'North');
    return decision(events, { atMs: 0, active: s.active, backup: s.backup, bridge: s.bridge, hostRows,
      dueMs: down('South'), nextAdvertMs: period }, 'observed');
  }
  if (a.type !== 'predict-vrrp' || !strings(a.mac) || a.active !== null && !strings(a.active)) return refused();
  const { throughMs: atMs, returnMs } = a;
  const shutdown = a.shutdown === 'priority-zero-at-1000';
  const origin = shutdown ? 1000 : s.lastAdvertisementMs;
  const initialDue = origin + (shutdown ? 10 * skew('South') : down('South'));
  if (!shutdown && a.shutdown !== 'silence' || atMs < origin ||
    (returnMs !== undefined && (shutdown || returnMs !== 4000 || atMs < returnMs))
    || !time(atMs, returnMs === undefined ? initialDue : returnMs + down('North'))) return refused();

  if (shutdown) events.push({ type: 'vrrp.shutdown', atMs: origin, sender: 'North', priority: 0, src: vMac });
  else {
    read(0, 'South', 'North');
    events.push({ type: 'north.silent', atMs: 0, shutdownAdvertisement: false });
  }
  const pending = Math.min(initialDue - 1, atMs);
  events.push({ type: 'vrrp.armed', atMs: origin, observer: 'South', skewCs: skew('South'), dueMs: initialDue },
    { type: 'vrrp.pending', atMs: pending, observer: 'South', remainingMs: initialDue - pending });
  let active: Bird | null = null, backup: Bird | null = 'South';
  let dueMs: number | null = initialDue, nextAdvertMs: number | null = null;
  if (atMs >= initialDue) {
    takeover(initialDue, 'South');
    active = 'South';
    backup = null;
    dueMs = null;
    nextAdvertMs = initialDue + period;
    if (!shutdown) read(initialDue, 'South', active);
  }
  if (returnMs !== undefined) {
    backup = 'North';
    dueMs = returnMs + down('North');
    events.push({ type: 'vrrp.start', atMs: returnMs, router: backup, state: 'Backup',
      priority: priorities.North, skewCs: skew(backup), dueMs });
    const discard = s.northPreempt && priorities.South < priorities.North;
    while (nextAdvertMs !== null && nextAdvertMs <= atMs && nextAdvertMs <= dueMs) {
      if (!discard) dueMs = nextAdvertMs + down('North');
      events.push({ type: 'vrrp.received', atMs: nextAdvertMs, observer: backup, sender: 'South',
        priority: priorities.South, effect: discard ? 'discard' : 'reset', dueMs });
      nextAdvertMs += period;
    }
    if (atMs >= dueMs - 1) events.push({ type: 'vrrp.pending', atMs: dueMs - 1, observer: backup, remainingMs: 1 });
    if (atMs >= dueMs) {
      takeover(dueMs, 'North');
      active = 'North';
      backup = 'South';
      nextAdvertMs = dueMs + period;
      dueMs += down(backup);
      events.push({ type: 'vrrp.yield', atMs, router: backup, to: active, dueMs });
      read(atMs, backup, active);
    } else if (atMs > returnMs && atMs !== dueMs - 1) read(atMs, backup, 'South');
  }
  const end = { atMs, active, backup, bridge: { [vMac]: port }, hostRows,
    ...dueMs === null ? {} : { dueMs }, ...nextAdvertMs === null ? {} : { nextAdvertMs } };
  const mac = dotted(a.mac);
  if (mac?.startsWith('0000.5e00.02')) return reject(events, end, 'ipv6-prefix-on-ipv4', { mac: vMac });
  if (mac !== vMac) return reject(events, end, 'vrrpv3-ipv4-profile', { mac: vMac, active, elapsedMs: atMs - origin });
  if (a.active !== active) return reject(events, end, returnMs === atMs ? 'non-owner-starts-backup' : 'vrrp-timer', { active, dueMs });
  return decision(events, end);
}

// Cisco IOS XE 17.7.x group 1 only. The documented MACs belong to logical
// forwarders. No group-to-address formula or Ethernet learning from ARP payload.
const gVip = '10.21.8.10', gMac = { 1: '0007.b400.0101', 2: '0007.b400.0102' };
const low = 95, normal = 110, avgDelay = 60_000, avfDelay = 30_000, gatewayHold = 18_000;
type LlamaTrial = 'resolve' | 'failure' | 'priority' | 'weight';
export function glbpStart(trial: LlamaTrial, preempt = false, weight = 94) {
  const fresh = trial === 'resolve', priorityChange = trial === 'priority';
  return { atMs: 0, avg: fresh ? null : priorityChange ? 'B' : 'A', priority: { A: 150, B: 100 },
    avgPreemptA: priorityChange && preempt, avgPreemptB: false, forwarderMacs: { ...gMac },
    avf: fresh ? {} : { 1: 'A', 2: 'B' }, clientRows: fresh ? {} : { One: gMac[1], Two: gMac[2] },
    cursor: 1, lastPeerHelloMs: 0,
    ...fresh ? { election: 'simultaneous-ready-candidates' } : {},
    ...priorityChange ? { eligibilityStartMs: 0, priorPriorityA: 90 } : {},
    ...trial === 'weight' ? { weightAtZero: { A: weight, B: normal }, belowLowSinceMs: weight < low ? 0 : null } : {} };
}

type Glbp = ReturnType<typeof glbpStart>;
function resolve(s: Glbp, a: Extract<FhrpAction, { type: 'resolve' }>) {
  if (!same(s, glbpStart('resolve')) || !Array.isArray(a.requests) || a.requests.length !== 2
    || !strings(a.avg, a.clientRows?.One, a.clientRows?.Two) || Object.keys(a.clientRows).length !== 2) return refused();
  const { priority, forwarderMacs } = s;
  const avg = priority.A > priority.B ? 'A' : 'B', standby = avg === 'A' ? 'B' : 'A';
  const avf = { 1: 'A', 2: 'B' };
  const forwarders = ([1, 2] as const).map(id => ({ id, router: avf[id], mac: forwarderMacs[id] }));
  const events: FhrpEvent[] = [
    { type: 'avg.elected', atMs: 0, priority, avg, standby }, { type: 'avf.assigned', atMs: 0, by: avg, forwarders },
  ];
  const clientRows: Partial<Record<Client, string>> = {};
  let atMs = 0, cursor = s.cursor;
  let wrong: Client | undefined;
  for (const query of a.requests) {
    if (!query || Object.keys(query).length !== 2 || (query.client !== 'One' && query.client !== 'Two') || !time(query.atMs, 5000)
      || query.atMs <= atMs) return refused();
    const client: Client = query.client;
    if (clientRows[client]) return refused();
    atMs = query.atMs;
    const { id, mac, router } = forwarders[cursor - 1]!;
    events.push({ type: 'arp.request', atMs, client, targetIp: gVip },
      { type: 'avg.reply', atMs, vip: gVip, client, sender: avg, forwarder: id, arpSenderMac: mac, via: router });
    clientRows[client] = mac;
    if (dotted(a.clientRows[client]) !== mac) wrong ??= client;
    cursor = cursor % forwarders.length + 1;
  }
  const end = { atMs, avg, avf, clientRows, cursor };
  if (wrong) return reject(events, end, 'round-robin-next-forwarder', { client: wrong, mac: clientRows[wrong] });
  if (a.avg !== avg) return reject(events, end, 'forwarding-does-not-elect-avg', { answersBoth: avg, forwardsSecond: avf[2] });
  return decision(events, end);
}

function glbp(s: Glbp, a: FhrpAction) {
  if (!s.forwarderMacs?.[2]) return refused('missing-forwarder-2');
  if (s.avgPreemptA && s.eligibilityStartMs === undefined) return refused('unknown-preemption-origin');
  if (a.type === 'resolve') return resolve(s, a);
  if (a.type !== 'predict-failure' && a.type !== 'predict-avg' && a.type !== 'predict-avf') return refused();
  const { priority, clientRows } = s;
  const { throughMs: atMs } = a;
  const events: FhrpEvent[] = [];
  const pending = (type: string, due: number, fields: Fields) => {
    const sample = Math.min(atMs, due - 1);
    events.push({ type, atMs: sample, ...fields, remainingMs: due - sample });
  };
  const timers = (tick: number) => ({ redirectUntilMs: tick + 600_000, secondaryUntilMs: tick + 14_400_000 });
  const mac = s.forwarderMacs[1];
  const inherited = { ...s.avf, 1: 'B' };
  if (a.type === 'predict-failure') {
    if (!same(s, glbpStart('failure')) || a.silence !== 'A' || !time(atMs, gatewayHold)
      || !strings(a.avgRecord) || !object(a.avfRecord)) return refused();
    const due = s.lastPeerHelloMs + gatewayHold;
    events.push({ type: 'gateway.silent', atMs: 0, router: s.avg, lastHelloMs: s.lastPeerHelloMs });
    pending('glbp.pending', due, { observer: 'B', avgRecord: s.avg, avfRecord: s.avf });
    const expired = atMs >= due;
    if (expired) events.push({ type: 'glbp.expired', atMs: due, observer: 'B', lostGateway: s.avg, lostForwarder: 1 },
      { type: 'avg.takeover', atMs: due, router: 'B' },
      { type: 'avf.takeover', atMs: due, router: 'B', secondaryFor: 1, mac, stillPrimaryFor: 2, ...timers(due) },
      { type: 'clients.retained', atMs: due, vip: gVip, clientRows });
    const avg = expired ? 'B' : s.avg, avf = expired ? inherited : s.avf;
    const end = { atMs, avg, avf, clientRows, ...expired ? timers(due) : { unreachable: [s.avg], holdDueMs: due } };
    return a.avgRecord === avg && same(a.avfRecord, avf) ? decision(events, end)
      : reject(events, end, expired ? 'secondary-retains-old-mac' : 'gateway-hold-running', { avf, mac });
  }

  if (!strings(a.avg) || !object(a.avf)) return refused();
  if (a.type === 'predict-avg') {
    if (typeof s.avgPreemptA !== 'boolean' || !same(s, glbpStart('priority', s.avgPreemptA)) || !time(atMs, avgDelay)) return refused();
    const { avf } = s;
    const due = s.eligibilityStartMs! + avgDelay;
    let avg = s.avg;
    events.push({ type: 'gateway.priority', atMs: 0, router: 'A', old: s.priorPriorityA, new: priority.A, incumbent: avg, weight: normal });
    if (s.avgPreemptA && priority.A > priority.B) {
      events.push({ type: 'avg.delay', atMs: s.eligibilityStartMs!, candidate: 'A', dueMs: due });
      pending('avg.pending', due, { router: avg });
      if (atMs >= due) {
        avg = 'A';
        events.push({ type: 'avg.preempt', atMs: due, router: avg, priority: priority.A, avf });
      }
    } else events.push({ type: 'avg.retained', atMs, router: avg, reason: 'gateway-preemption-disabled', avf });
    const end = { atMs, avg, avf, clientRows };
    return a.avg === avg && same(a.avf, avf) ? decision(events, end)
      : reject(events, end, s.avgPreemptA ? 'gateway-preemption-delay' : 'gateway-preemption-disabled', { avg, avf });
  }

  const weight = s.weightAtZero?.A;
  if ((weight !== low && weight !== low - 1) || !same(s, glbpStart('weight', false, weight)) || !time(atMs, avfDelay)) return refused();
  const avg = s.avg;
  const due = weight < low ? s.belowLowSinceMs! + avfDelay : null;
  const transfer = due !== null && atMs >= due;
  const avf = transfer ? inherited : s.avf;
  if (due !== null) {
    events.push({ type: 'avf.low', atMs: 0, forwarder: 1, weight, low, eligibleAtMs: due });
    pending('avf.pending', due, { candidate: 'B' });
    if (transfer) events.push({ type: 'avf.preempt', atMs: due, router: 'B', forwarder: 1, mac, avg, ...timers(due) });
  } else events.push({ type: 'avf.weight', atMs: 0, forwarder: 1, weight, low, below: false },
    { type: 'avf.retained', atMs, router: 'A', forwarder: 1, avg });
  const end = { atMs, avg, avf, clientRows, ...transfer ? timers(due) : {} };
  return a.avg === avg && same(a.avf, avf) ? decision(events, end)
    : reject(events, end, 'weight-changes-forwarder-only', { avg, avf });
}

export function interfaceStart(taggedIngress: 10 | 30 = 30, member = true) {
  return { atMs: 0, vlan30ForwardingMembers: member ? ['a1'] : [], taggedIngress };
}

function forms(s: ReturnType<typeof interfaceStart>, a: FhrpAction) {
  const tag = s.taggedIngress;
  if (tag !== 10 && tag !== 30) return refused('outside-declared-tag-pair');
  const up = s.vlan30ForwardingMembers?.length > 0;
  if (!same(s, interfaceStart(tag, up)) || a.type !== 'identify' || !a.answer) return refused();
  const { vector, line, dot, rudy, accessVlan } = a.answer;
  if (!strings(vector, line, dot, rudy) || Object.keys(a.answer).length !== 5 || accessVlan !== null && !Number.isInteger(accessVlan)) return refused();
  const child = 'g0/0.' + tag, sviLine = up ? 'up' : 'down', routed = 'Te1/0/1';
  const events = [
    { type: 'svi.status', atMs: 0, observer: 'Sir Vector', interface: 'Vlan30', kind: 'SVI', line: sviLine },
    { type: 'dot1q.demux', atMs: 0, observer: 'Dot', tag, interface: child },
    { type: 'routed.status', atMs: 0, observer: 'Rudy', interface: routed, kind: 'routed-port', accessVlan: null, connected: '192.0.2.0/30' },
  ];
  const end = { atMs: 0, sviLine, child, routed, configurationUnchanged: true };
  if (!['svi', 'switch virtual interface'].includes(vector.toLowerCase()))
    return reject(events, end, 'logical-vlan-interface', { name: 'Vlan30' });
  if (line.toLowerCase() !== sviLine) return reject(events, end, 'svi-autostate', { sviLine });
  if (dot.toLowerCase().replace(/^gigabitethernet/, 'g') !== child)
    return reject(events, end, 'dot1q-mismatch', { tag, interface: child });
  if (accessVlan !== null || !['routed-port', 'physical layer 3 port'].includes(rudy.toLowerCase()))
    return reject(events, end, 'no-switchport', { interface: routed, accessVlan: null });
  return decision(events, end);
}

// Optional X3, one echo and a cold cache. A successful request alone cannot
// certify the return route. The ticket and saved observations live elsewhere.
export function islandStart(station: 'spec007:W03' | 'spec002:C05' = 'spec007:W03') {
  return { atMs: 0, station, ticket: 'spec007:X3', portVlan: { a: 30, b: 31 }, bIp: '10.30.0.32',
    bGateway: null, arp: { a: {}, b: {}, r: {} }, fdb: [] };
}

function tagFrame(frame: Uint8Array, vlan: number) {
  const tagged = new Uint8Array(frame.length + 4);
  tagged.set(frame.subarray(0, 12));
  const view = new DataView(tagged.buffer);
  view.setUint16(12, 0x8100);
  view.setUint16(14, vlan);
  tagged.set(frame.subarray(12, -4), 16);
  tagged.set(ethernetFcs(tagged.subarray(0, -4)), tagged.length - 4);
  return tagged;
}

type Node = 'a' | 'b' | 'r';
type Endpoint = { id: Node; ip: string; mac: string; vlan: number };
const west = { id: 'r', ip: vip, mac: '0200.0000.3001', vlan: 30 } as const;
const east = { id: 'r', ip: '10.31.0.1', mac: '0200.0000.3101', vlan: 31 } as const;
function prefix(host: Endpoint) {
  const block = parseIpv4Prefix(host.ip + '/24', 'interface', 'author');
  if (block.outcome !== 'accepted') throw new Error(block.reason);
  return block;
}

function island(s: ReturnType<typeof islandStart>, a: FhrpAction) {
  if (!s.portVlan) return refused('missing-access-membership');
  if ((s.station !== 'spec007:W03' && s.station !== 'spec002:C05') || !same(s, islandStart(s.station))) return refused();
  const events: FhrpEvent[] = [];
  const portVlan = { ...s.portVlan };
  let bIp = s.bIp, bGateway: string | null = s.bGateway;
  if (a.type === 'repair-and-probe') {
    if (typeof a.expectReply !== 'boolean') return refused();
    if (same(a.setAccessVlan, { b: portVlan.a }) && a.setB === undefined) {
      portVlan.b = portVlan.a;
      events.push({ type: 'access.changed', atMs: 0, port: 'b', vlan: portVlan.b });
    } else if (a.setAccessVlan === undefined && a.setB && (a.setB.gateway === east.ip || a.setB.gateway === null)
      && same(a.setB, { ip: '10.31.0.32', prefix: 24, gateway: a.setB.gateway })) {
      bIp = a.setB.ip;
      bGateway = a.setB.gateway;
      events.push({ type: 'address.changed', atMs: 0, host: 'b', ...a.setB });
    } else return refused();
  } else if (a.type !== 'predict-arp' || !strings(a.target, a.reason) || typeof a.reply !== 'boolean') return refused();

  const hosts = {
    a: { id: 'a', ip: '10.30.0.31', mac: '0200.0000.3031', vlan: portVlan.a, gateway: vip },
    b: { id: 'b', ip: bIp, mac: '0200.0000.3032', vlan: portVlan.b, gateway: bGateway },
  } as const;
  const dyers = bridge('Dyers', { ...portVlan, r: 'trunk' }, normalAge);
  const arp: Record<Node, Record<string, string>> = { a: {}, b: {}, r: {} };
  let atMs = 0, routed = false;
  function send(sender: Endpoint, bytes: Uint8Array) {
    const wire = sender.id === 'r' ? tagFrame(bytes, sender.vlan) : bytes;
    return dyers.receive(atMs, sender.id, wire).egress;
  }
  function resolveArp(sender: Endpoint, peer: Endpoint) {
    const vlan = sender.vlan, target = peer.ip;
    if (arp[sender.id][target] === peer.mac) return true;
    const ask = buildArpFrame({ type: 'arp.request', senderIp: sender.ip, senderMac: sender.mac, targetIp: target });
    if (ask.outcome !== 'accepted') throw new Error(ask.reason);
    const egress = send(sender, ask.bytes);
    events.push({ type: 'arp.request', atMs, vlan, fromNode: sender.id, target, dst: broadcast, egress });
    if (!egress.includes(peer.id) || peer.vlan !== vlan) {
      events.push({ type: 'arp.unanswered', atMs, observer: 'r', reason: 'not-my-ip-and-no-proxy', excludedPort: peer.id });
      atMs += 1000;
      events.push({ type: 'arp.timeout', atMs, observer: sender.id, target, reason: 'vlan-' + peer.vlan + '-outside-broadcast-domain' });
      return false;
    }
    arp[peer.id][sender.ip] = sender.mac;
    const reply = buildArpFrame({ type: 'arp.reply', senderIp: target, senderMac: peer.mac,
      targetIp: sender.ip, targetMac: sender.mac });
    if (reply.outcome !== 'accepted') throw new Error(reply.reason);
    atMs++;
    if (!send(peer, reply.bytes).includes(sender.id)) return false;
    events.push({ type: 'arp.reply', atMs, vlan, fromNode: peer.id, to: sender.id, mac: peer.mac });
    arp[sender.id][target] = peer.mac;
    return true;
  }

  function deliver(sender: Endpoint, peer: Endpoint, packet: Ipv4Packet, kind: 'request' | 'reply') {
    // The city wire decoder handles UDP and ARP. Check this ICMP datagram
    // against the learned VLAN row, using the network frame encoder.
    const dst = arp[sender.id][peer.ip];
    if (!dst || !dyers.rows().some(row => row.vlan === sender.vlan && row.mac === dst && row.port === peer.id)) return false;
    const frame = buildNetworkFrame({ src: sender.mac, dst, protocol: 'ipv4', payload: packet.bytes });
    if (frame.outcome !== 'accepted') throw new Error(frame.reason);
    const { source, destination, ttl, checksum } = packet.header;
    events.push({ type: 'ip.receive', atMs: ++atMs, vlan: sender.vlan, kind, src: source, dst: destination,
      frameSrc: dotted(frame.src), frameDst: dotted(frame.dst), ttl, checksum, receiver: peer.id });
    return true;
  }

  function echo(kind: 'request' | 'reply') {
    const request = kind === 'request';
    const sender = request ? hosts.a : hosts.b, peer = request ? hosts.b : hosts.a;
    const target = peer.ip, local = prefix(sender), destination = prefix(peer).value;
    const direct = ipv4Contains(local, destination);
    if (!direct && !sender.gateway) {
      events.push({ type: 'host.unreachable', atMs, host: sender.id, target, reason: 'no-return-route' });
      return false;
    }
    const nextHop = direct ? peer : sender.gateway === west.ip ? west : east;
    events.push(direct ? { type: 'host.on-link', atMs, host: sender.id, network: local.network, target }
      : { type: 'host.off-link', atMs, host: sender.id, target, nextHop: nextHop.ip });
    if (!resolveArp(sender, nextHop)) return false;
    // RFC 792 identifier and sequence 1, empty data, one's complement checksum.
    const type = request ? 8 : 0;
    const sum = 0xffff - (type * 256 + 2);
    const payload = Uint8Array.of(type, 0, sum >>> 8, sum & 255, 0, 1, 0, 1);
    const packet = buildIpv4Packet({ source: sender.ip, destination: target, identification: request ? 1 : 2,
      ttl: 64, flags: 2, protocol: 1, payload });
    if (packet.outcome !== 'accepted') throw new Error(packet.reason);
    if (!deliver(sender, nextHop, packet, kind)) return false;
    if (direct) return true;
    const exit = [west, east].find(port => ipv4Contains(prefix(port), destination));
    if (!exit) return false;
    routed = true;
    const transit = decrementIpv4Ttl(packet.bytes);
    if (transit.outcome !== 'accepted') throw new Error(transit.reason);
    const { ttl, checksum } = transit.header;
    events.push({ type: 'route.selected', atMs, router: 'r', network: prefix(exit).network,
      nextHop: target, vlan: exit.vlan, ttl, checksum });
    if (!arp.r[target]) atMs++;
    return resolveArp(exit, peer) && deliver(exit, peer, transit, kind);
  }
  const echoDelivered = echo('request');
  if (echoDelivered) atMs++;
  const replyDelivered = echoDelivered && echo('reply');
  const end = { atMs, portVlan, bIp, bGateway, fdb: dyers.rows(), arp, routed, echoDelivered, replyDelivered };
  if (a.type === 'predict-arp') return a.target === bIp && !a.reply && a.reason === 'across-vlans'
    ? decision(events, end) : reject(events, end, 'mask-selects-peer', { target: bIp, routerLookup: routed });
  return replyDelivered && a.expectReply ? decision(events, end)
    : reject(events, end, replyDelivered ? 'reply-delivered' : 'delivery-without-return',
      { request: echoDelivered, reply: replyDelivered });
}

// Do not silently accept a foreign attempt, clock override, extra repair or
// proof flag at the action boundary. Each station checks its own field values.
const actionFields: Record<FhrpAction['type'], readonly string[]> = {
  validate: [], inspect: ['atMs'],
  'predict-election': ['active'], 'predict-hold': ['throughMs', 'tookOver', 'restoreMs'],
  'classify-switch': ['throughMs', 'gratuitousEffect', 'firstMove'],
  'diagnose-cache': ['host', 'finding', 'sharedFailover'], 'run-and-explain': ['steps', 'answer'],
  'predict-vrrp': ['throughMs', 'shutdown', 'mac', 'active', 'returnMs'],
  resolve: ['requests', 'avg', 'clientRows'],
  'predict-failure': ['throughMs', 'silence', 'avgRecord', 'avfRecord'],
  'predict-avg': ['throughMs', 'avg', 'avf'], 'predict-avf': ['throughMs', 'avg', 'avf'],
  identify: ['answer'], 'predict-arp': ['target', 'reply', 'reason'],
  'repair-and-probe': ['expectReply', 'setAccessVlan', 'setB'],
};

function evaluate(profile: FhrpProfile, initial: unknown, action: FhrpAction) {
  if (!object(initial) || !action || typeof action.type !== 'string' || !Object.hasOwn(actionFields, action.type)
    || Object.keys(action).some(k => k !== 'type' && !actionFields[action.type].includes(k))) return refused();
  // Each profile checks the complete declared starting state before any step.
  switch (profile) {
    case 'gate': return gate(initial as Gate, action);
    case 'vulture': return vrrp(initial as ReturnType<typeof vrrpStart>, action);
    case 'llamas': return glbp(initial as Glbp, action);
    case 'forms': return forms(initial as ReturnType<typeof interfaceStart>, action);
    case 'island': return island(initial as ReturnType<typeof islandStart>, action);
    default: return refused();
  }
}

/** Read-only NW03 trial. Use gateStart and gateSteps for O03. Only a complete,
 * accepted explanation grants local X2 and O03 evidence. Other trials are probes. */
export function runFhrpTrial(profile: FhrpProfile, initial: unknown, action: FhrpAction) {
  return freeze(structuredClone(evaluate(profile, initial, action)));
}
export type FhrpResult = ReturnType<typeof runFhrpTrial>;
