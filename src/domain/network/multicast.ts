// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv4Address, parseIpv4Prefix } from './ipv4.ts';

// NW16 v1. One settled IPv4 topology, unit-cost links, a single VLAN
// and a fictional switch lifetime. There is no general PIM or IGMP FSM.
const group = '239.1.1.1', alias = '239.129.1.1', source = '198.51.100.16', rp = '192.0.2.16';
const audience = 'audience', ingress = 'uplink', policy = 'router-ports-only', lifetimeMs = 260000;
const groupsPerMac = 2 ** (28 - 23);
const command = 'show ip mroute';
const concertProof = 'spec007:O16';
const branches = ['pines', 'stone'];
const stationGroup = '233.252.0.16';
const localControl = { group: '224.0.0.5', protocol: 89, ttl: 1 };
const vlanPorts: readonly string[] = [ingress, audience, 'other', 'monitor', 'router'];
const routers: readonly string[] = [ingress, 'router'];

export const echoValley = freeze({
  source, RP: rp, vlan: 30, ports: vlanPorts, routerPorts: routers, incoming: ingress, receiverPort: audience,
  graph: {
    nodes: { Stage: source, North: '192.0.2.19', Rupert: rp, Lyre: '192.0.2.18', Side: '192.0.2.20' },
    edges: [['Stage', 'North'], ['North', 'Rupert'], ['North', 'Lyre'], ['Rupert', 'Lyre'], ['Side', 'Lyre']],
    interfaces: { north: 'North', west: 'Rupert', east: 'Side' },
    egress: { grove: ingress },
  },
} as const);
const tables = { sourceReverse: 'north', rpReverse: 'west', unregistered: policy };
const members = { [group]: [audience], [alias]: ['other'] };

export function concertStart() {
  return { clockMs: 10, tree: '*,G', sptBit: false, schedule: [
    { ms: 11, arrival: 'west' }, { ms: 12, arrival: 'east' },
    { ms: 13, join: 'S,G', arrival: 'north' }, { ms: 14, arrival: 'west' },
  ] } as const;
}

export function echoStart() {
  return { clockMs: 0, attempt: 1, revision: 0, static: { [alias]: ['other'] }, dynamic: [],
    timeline: [
      { ms: 0, input: 'report', port: audience, group },
      { ms: lifetimeMs - 1, input: 'data', arrival: 'north' },
      { ms: lifetimeMs, input: 'data', arrival: 'north' },
      { ms: lifetimeMs + 1, input: 'compare-unregistered', policy: 'flood', group, ingress },
      { ms: lifetimeMs + 2, input: 'local', ingress },
      { ms: lifetimeMs + 3, input: 'compare-alias', group: alias, ingress },
    ] } as const;
}

type Fields = Record<string, unknown>;
type Macs = Readonly<Record<string, string>>;
type Ports = readonly string[];
export interface ConcertAnswer {
  macs: Macs; groupsPerMac: number; egress: Ports; sharedToward: string; sourceToward: string; decisions: readonly string[];
}
export interface EchoClaim {
  restored: boolean; groupsPerMac: number; unregisteredFlood: Ports; localFlood: Ports;
}
export type EchoIntervention = 'none' | 'static' | 'renew' | 'querier' | 'wrong-group' | 'wrong-static' | 'wrong-rpf';
type Step =
  | { ms: number; operation: 'enable-querier' }
  | { ms: number; operation: 'send-query'; port: string }
  | { ms: number; operation: 'report' | 'request-static'; group: string; port: string };
export interface EchoProbe {
  steps: readonly Step[]; probeMs: number; arrival: string; observeListener: boolean;
}
export type MulticastProfile = 'concert' | 'X5' | 'bridge' | 'channel' | 'ravine' | 'peers' | 'bits';
export type MulticastAction =
  | { type: 'inspect'; throughMs?: number; command?: typeof command; probe?: EchoProbe }
  | { type: 'validate-content' }
  | { type: 'submit-concert'; answer: ConcertAnswer }
  | ({ type: 'restore-and-test'; claim: EchoClaim } & EchoProbe)
  | { type: 'map-groups'; macs: Macs }
  | { type: 'predict-ports'; ports: Ports }
  | { type: 'predict-channels'; prefix: string; deliveredAtMs: readonly number[] }
  | { type: 'predict-branches'; first: Ports; second: Ports }
  | { type: 'predict-sharing'; transport: string | number; port: number; advertised: string; joinSent: boolean };
export type MulticastEvent = Readonly<Fields & { observer: string; ms: number; type: string }>;
export interface MulticastResult {
  readonly outcome: 'observed' | 'accepted' | 'rejected' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly MulticastEvent[];
  readonly residual: Readonly<Fields & { clockMs: number; proof: typeof concertProof | null; retry: boolean;
    saveWritten: false; networkSubproof?: boolean }>;
}

/** Supply the same intervention to the separate X5 switch instrument.
 * Neither a switch reading nor this trial can file a ticket. */
export function echoProbe(intervention: EchoIntervention, observeListener = true): EchoProbe {
  check(['none', 'static', 'renew', 'querier', 'wrong-group', 'wrong-static', 'wrong-rpf'].includes(intervention)
    && typeof observeListener === 'boolean', 'intervention', 'unsupported-intervention');
  let ms = lifetimeMs + 4;
  const steps: Step[] = [];
  if (intervention === 'static' || intervention === 'wrong-static') {
    steps.push({ ms: ms++, operation: 'request-static', group, port: intervention === 'static' ? audience : 'monitor' });
    if (intervention === 'static') ms++; // Installation follows approval.
  } else if (intervention !== 'none') {
    steps.push({ ms: ms++, operation: 'enable-querier' }, { ms: ms++, operation: 'send-query', port: 'router' });
    if (intervention !== 'querier') steps.push({ ms: ms++, operation: 'report', port: audience,
      group: intervention === 'wrong-group' ? alias : group });
  }
  return { steps, probeMs: ms, arrival: intervention === 'wrong-rpf' ? 'west' : 'north', observeListener };
}

class Invalid extends Error {
  readonly field: string;
  constructor(field: string, reason: string) { super(reason); this.field = field; }
}
function check(valid: unknown, field = 'initial', reason = 'outside-nw16-profile'): asserts valid {
  if (!valid) throw new Invalid(field, reason);
}
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
function record(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null) && !Array.isArray(value);
}
function keys(value: unknown, ...names: string[]): value is Fields {
  return record(value) && Object.keys(value).length === names.length && names.every(k => Object.hasOwn(value, k));
}
function list(value: unknown, limit = 32): value is unknown[] {
  return Array.isArray(value) && value.length <= limit && Object.keys(value).length === value.length
    && Array.from(value.keys()).every(i => Object.hasOwn(value, i));
}
const text = (v: unknown): v is string => typeof v === 'string';
const texts = (v: unknown): v is string[] => list(v) && v.every(text);
const setMatch = (values: readonly unknown[], actual: readonly unknown[]) =>
  new Set(values).size === actual.length && actual.every(v => values.includes(v));
function matches(value: unknown, template: unknown): boolean {
  if (Array.isArray(template)) return list(value, template.length) && value.length === template.length &&
    template.every((item, i) => matches(value[i], item));
  if (record(template)) return keys(value, ...Object.keys(template)) &&
    Object.entries(template).every(([k, v]) => matches(value[k], v));
  return value === template;
}
function through(action: Extract<MulticastAction, { type: 'inspect' }>, first: number, last: number) {
  const ms = Object.hasOwn(action, 'throughMs') ? action.throughMs : last;
  check(typeof ms === 'number' && Number.isSafeInteger(ms) && ms >= first && ms <= last, 'action.throughMs');
  return ms;
}
function event(observer: string, ms: number, type: string, data: Fields): MulticastEvent {
  return { observer, ms, type, ...data };
}
function result(events: MulticastEvent[], outcome: MulticastResult['outcome'], state: Fields,
  clockMs = events.at(-1)!.ms, proof: typeof concertProof | null = null): MulticastResult {
  return { events, outcome, residual: { ...state, clockMs, saveWritten: false, retry: outcome === 'rejected', proof } };
}
function prediction(events: MulticastEvent[], ms: number, field: string, correct: boolean, state: Fields) {
  events.push(event('desk', ms, 'prediction.checked', { field, matches: correct }));
  return result(events, correct ? 'accepted' : 'rejected', state);
}

/** RFC 1112 §6.4 maps group bits only. Even the reserved patterns
 * can be compared on the worksheet without assigning them to hosts. */
export function multicastMac(address: string): string | null {
  const parsed = parseIpv4Address(address, 'author');
  if (parsed.outcome !== 'accepted' || parsed.address !== address || parsed.value >>> 28 !== 14) return null;
  const [, b, c, d] = parsed.octets;
  return '01:00:5e:' + [b & 0x7f, c, d].map(n => n.toString(16).padStart(2, '0')).join(':');
}
function mapping(groups: readonly string[]): Record<string, string> {
  return Object.fromEntries(groups.map(ip => {
    const mac = multicastMac(ip);
    check(mac, 'initial.groups', 'invalid-multicast-group');
    return [ip, mac];
  }));
}
function macMatch(submission: Macs, actual: Macs) {
  check(keys(submission, ...Object.keys(actual)) && Object.values(submission).every(text), 'action.macs');
  return Object.entries(actual).every(([ip, mac]) => submission[ip]!.toLowerCase() === mac);
}

// RFC 4541 §2.1.2. Interest is keyed by IP group within VLAN 30,
// never by the overlapping destination MAC. Reports go to router ports.
function switchData(ip: string, input: string, listeners: Ports, floodUnknown = false) {
  const flood = ip.startsWith('224.0.0.') || (!listeners.length && floodUnknown);
  const ports = vlanPorts.filter(p => p !== input && (flood || routers.includes(p) || listeners.includes(p))).sort();
  return { ports, branch: flood ? 'flood' : listeners.length ? 'known' : 'unregistered' };
}

function bridge(initial: Fields, action: MulticastAction) {
  const { clockMs, ingress, group, members } = initial;
  check(keys(initial, 'clockMs', 'group', 'ingress', 'members') && clockMs === 20 && text(group) && multicastMac(group)
    && text(ingress) && vlanPorts.includes(ingress) && record(members) && Object.keys(members).length <= 32);
  for (const [ip, ports] of Object.entries(members)) {
    check(multicastMac(ip) && texts(ports) && ports.every(port => vlanPorts.includes(port)), 'initial.members');
  }
  const { ports, branch } = switchData(group, ingress, (members[group] ?? []) as Ports);
  const events = [event('snoop', clockMs, 'stream.egress', { group, ingress, mac: multicastMac(group), ports, branch })];
  const state = { members, ports };
  if (action.type === 'inspect') return result(events, 'observed', state);
  check(action.type === 'predict-ports' && keys(action, 'type', 'ports') && texts(action.ports), 'action');
  return prediction(events, clockMs, 'ports', setMatch(action.ports, ports), state);
}

// Both trees use the same graph. Traverse in increasing hop count and
// count shortest paths so an ambiguous arrival cannot be silently chosen.
function reverseRoute(topology: typeof echoValley, sourceTree: boolean, reverse: typeof tables) {
  const { graph } = topology;
  const adjacency = new Map<string, string[]>(Object.keys(graph.nodes).map(node => [node, []]));
  for (const [a, b] of graph.edges) {
    for (const node of [a, b]) check(adjacency.has(node), 'topology.graph.nodes.' + node, 'missing-edge-endpoint');
    adjacency.get(a)!.push(b);
    adjacency.get(b)!.push(a);
  }
  check(topology.RP, 'topology.RP', 'missing-rp');
  const target = sourceTree ? topology.source : topology.RP;
  const terminal = Object.entries(graph.nodes).find(([, address]) => address === target)?.[0];
  const reached = new Map([['Lyre', { path: ['Lyre'], ways: 1 }]]);
  for (const [node, { path, ways }] of reached) {
    for (const next of adjacency.get(node)!) {
      const previous = reached.get(next);
      if (!previous) reached.set(next, { path: [...path, next], ways });
      else if (previous.path.length === path.length + 1) previous.ways += ways;
    }
  }
  const route = terminal && reached.get(terminal);
  check(route && route.ways === 1, 'topology.graph', 'missing-or-ambiguous-reverse-route');
  const required = Object.entries(graph.interfaces).find(([, node]) => node === route.path[1])?.[0];
  if (sourceTree) check(reverse.sourceReverse, 'tables.sourceReverse', 'missing-source-reverse');
  else check(reverse.rpReverse, 'tables.rpReverse', 'missing-shared-reverse');
  check(required && required === (sourceTree ? reverse.sourceReverse : reverse.rpReverse), 'tables', 'inconsistent-reverse');
  const outgoing = Object.entries(graph.egress).filter(([, port]) => port === topology.incoming).map(([name]) => name);
  return { target, required, outgoing, reversePath: route.path, tree: sourceTree ? 'S,G' : '*,G', sptBit: sourceTree };
}
type Route = ReturnType<typeof reverseRoute>;
function card(ms: number, route: Route) {
  return { router: 'Lyre', vrf: 'default', family: 'IPv4', ms, command,
    rows: [{ key: [route.sptBit ? route.target : '*', group], incoming: route.required, outgoing: route.outgoing, tree: route.tree }] };
}
function rpf(events: MulticastEvent[], ms: number, arrival: string, route: Route, showTree = false) {
  const { required, outgoing, tree } = route;
  const fields = { arrival, required, ...showTree ? { tree } : {} };
  if (arrival !== required) {
    events.push(event('tree', ms, 'rpf.dropped', { ...fields, outgoing: [], reason: 'wrong-interface' }));
    return false;
  }
  events.push(event('tree', ms, 'rpf.accepted', { ...fields, outgoing }));
  return outgoing.length > 0;
}

// Authoring diagnostics apply the requested omission to a private
// candidate, then validate actual dependencies before the trial begins.
function validateCandidate(profile: MulticastProfile, input: Fields): never {
  const { candidate, omit } = input;
  check(keys(input, 'clockMs', 'candidate', 'omit') && input['clockMs'] === 0 && record(candidate)
    && text(omit) && omit.length <= 80 && ['concert', 'bridge', 'X5', 'channel'].includes(profile));
  const path = omit.split('.');
  check(path.length >= 2 && (path[0] !== 'initial' || path.length === 2), 'initial.omit');
  const scene = { initial: { ...candidate }, ...structuredClone({ topology: echoValley, tables }) };
  const last = path.pop()!;
  let parent: Fields = scene;
  for (const k of path) {
    check(Object.hasOwn(parent, k) && record(parent[k]), omit);
    parent = parent[k];
  }
  check(Object.hasOwn(parent, last), omit);
  delete parent[last];
  if (profile === 'channel') check(Object.hasOwn(scene.initial, 'include'), 'initial.include', 'missing-source-list');
  else {
    check(scene.tables.unregistered, 'tables.unregistered', 'missing-unregistered-policy');
    if (profile !== 'bridge') {
      check(scene.topology && scene.topology.graph && scene.topology.graph.nodes && scene.topology.graph.edges
        && scene.topology.graph.interfaces && scene.topology.graph.egress, omit);
      reverseRoute(scene.topology, false, scene.tables);
      reverseRoute(scene.topology, true, scene.tables);
    }
  }
  throw new Invalid(omit, 'unsupported-omission');
}

function concert(initial: Fields, action: MulticastAction) {
  const shared = reverseRoute(echoValley, false, tables), native = reverseRoute(echoValley, true, tables);
  if (action.type === 'inspect' && Object.hasOwn(action, 'command')) {
    check(keys(action, 'type', 'command') && action.command === command && matches(initial, { clockMs: 11, tree: '*,G', sptBit: false }));
    const reading = card(11, shared);
    return result([event('tree', 11, 'card.read', { card: reading })], 'observed',
      { tree: shared.tree, sptBit: false, forwardedAtMs: [], droppedAtMs: [], card: reading });
  }

  const start = concertStart();
  check(matches(initial, start));
  check(action.type === 'submit-concert' || (action.type === 'inspect' &&
    (keys(action, 'type') || keys(action, 'type', 'throughMs'))), 'action');
  const end = start.schedule.at(-1)!.ms;
  const stop = action.type === 'inspect' ? through(action, start.clockMs, end) : end;
  const macs = mapping([group, alias]);
  const events = [event('snoop', start.clockMs, 'mapping.compared', { macs, groupsPerMac })];
  const { ports: egress } = switchData(group, ingress, members[group]);
  const forwardedAtMs: number[] = [], droppedAtMs: number[] = [], decisions: string[] = [];
  let selected = shared, lastCard: ReturnType<typeof card> | null = null;
  for (const step of start.schedule) {
    const { ms, arrival } = step;
    if (ms > stop) break;
    const joining = 'join' in step;
    if (joining) {
      check(arrival === native.required, 'initial.schedule', 'missing-native-copy');
      events.push(event('tree', ms, 'source.joined', { path: native.reversePath, toward: native.target }));
      selected = native;
    }
    if (!lastCard || joining) {
      lastCard = card(ms, selected);
      const { reversePath, target, sptBit } = selected;
      events.push(event('tree', ms, 'tree.selected', { card: lastCard, reversePath, target, sptBit }));
    }
    if (rpf(events, ms, arrival, selected)) {
      forwardedAtMs.push(ms);
      decisions.push('forward');
      events.push(event('snoop', ms, 'stream.egress', { group, ingress, ports: egress }));
    } else {
      droppedAtMs.push(ms);
      decisions.push('drop');
    }
  }
  const state = { tree: selected.tree, sptBit: selected.sptBit, lastCard, members, forwardedAtMs, droppedAtMs };
  if (action.type === 'inspect') return result(events, 'observed', state, stop);
  const actual = { macs, groupsPerMac, egress, sharedToward: shared.target, sourceToward: native.target, decisions };
  const { answer } = action;
  check(keys(action, 'type', 'answer') && keys(answer, ...Object.keys(actual)) && texts(answer.egress)
    && Number.isSafeInteger(answer.groupsPerMac) && text(answer.sharedToward) && text(answer.sourceToward)
    && texts(answer.decisions) && answer.decisions.length === decisions.length, 'action.answer');
  const correct = { macs: macMatch(answer.macs, macs), groupsPerMac: answer.groupsPerMac === groupsPerMac,
    egress: setMatch(answer.egress, egress), sharedToward: answer.sharedToward === shared.target,
    sourceToward: answer.sourceToward === native.target, decisions: matches(answer.decisions, decisions) };
  const field = (Object.keys(actual) as (keyof ConcertAnswer)[]).find(name => !correct[name]);
  if (field) {
    events.push(event('desk', end + 1, 'submission.rejected', { field, observed: actual[field] }));
    return result(events, 'rejected', state);
  }
  events.push(event('desk', end + 1, 'submission.accepted', { objective: concertProof }));
  return result(events, 'accepted', state, end + 1, concertProof);
}

// The switch lifetime and one-tick spacing are inputs of this exercise.
// A query is never a report. Only one repair may precede the final probe.
function validateProbe(probe: EchoProbe) {
  const { steps, arrival, observeListener } = probe;
  check(list(steps, 3) && text(arrival) && Object.hasOwn(echoValley.graph.interfaces, arrival)
    && typeof observeListener === 'boolean', 'action.probe');
  let next = lifetimeMs + 4;
  for (const [i, step] of steps.entries()) {
    check(record(step) && step.ms === next++, 'action.steps');
    switch (step.operation) {
      case 'request-static':
        check(steps.length === 1 && keys(step, 'ms', 'operation', 'group', 'port')
          && step.group === group && vlanPorts.includes(step.port), 'action.steps');
        if (step.port === audience) next++;
        break;
      case 'enable-querier':
        check(i === 0 && steps.length >= 2 && keys(step, 'ms', 'operation'), 'action.steps');
        break;
      case 'send-query':
        check(i === 1 && keys(step, 'ms', 'operation', 'port') && routers.includes(step.port), 'action.steps');
        break;
      case 'report':
        check(i === 2 && keys(step, 'ms', 'operation', 'group', 'port') && step.port === audience &&
          (step.group === group || step.group === alias), 'action.steps');
        break;
      default: throw new Invalid('action.steps', 'unsupported-intervention');
    }
  }
  check(probe.probeMs === next, 'action.probeMs');
}

interface Membership { group: string; port: string; reportedMs: number; expiresMs: number }

function echoes(initial: Fields, action: MulticastAction) {
  const start = echoStart();
  check(matches(initial, start));
  check(action.type === 'restore-and-test' || action.type === 'inspect', 'action');
  const probeKeys = ['steps', 'probeMs', 'arrival', 'observeListener'];
  const probe = action.type === 'inspect' ? action.probe : action;
  if (action.type === 'inspect') {
    check(keys(action, 'type', ...Object.hasOwn(action, 'throughMs') ? ['throughMs'] : [], ...probe ? ['probe'] : [])
      && (!probe || keys(probe, ...probeKeys)), 'action');
  } else {
    const { claim } = action;
    check(keys(action, 'type', 'claim', ...probeKeys) && keys(claim, 'restored', 'groupsPerMac', 'unregisteredFlood', 'localFlood')
      && typeof claim.restored === 'boolean' && Number.isSafeInteger(claim.groupsPerMac)
      && texts(claim.unregisteredFlood) && texts(claim.localFlood), 'action.claim');
  }
  if (probe) validateProbe(probe);
  const end = probe ? probe.probeMs + (probe.observeListener ? 2 : 1) : start.timeline.at(-1)!.ms;
  const stop = action.type === 'inspect' ? through(action, start.clockMs, end) : end;
  const route = reverseRoute(echoValley, true, tables);
  const events: MulticastEvent[] = [];
  const fixed: Record<string, Ports> = { ...start.static };
  let dynamic: Membership[] = [], revision: number = start.revision, querier = false, denied = false;
  const listeners = (ip: string) => [...(fixed[ip] ?? []), ...dynamic.filter(row => row.group === ip).map(row => row.port)];
  function expire(ms: number) {
    dynamic = dynamic.filter(row => {
      if (row.expiresMs > ms) return true;
      events.push(event('snoop', row.expiresMs, 'membership.expired', { group: row.group, port: row.port }));
      return false;
    });
  }
  function report({ ms, group, port }: { ms: number; group: string; port: string }) {
    const expiresMs = ms + lifetimeMs;
    dynamic = dynamic.filter(row => row.group !== group || row.port !== port);
    dynamic.push({ group, port, reportedMs: ms, expiresMs });
    events.push(event('member', ms, 'report.seen', { port, group, destination: '224.0.0.22',
      record: 'MODE_IS_EXCLUDE', sources: [], reportEgress: routers.filter(p => p !== port).sort(), expiresMs }));
  }

  // The initial comparison uses a single timestamp per packet. On retest
  // each observer samples separately. Never infer reception from egress.
  let finalProbeMs: number | null = null, finalPorts: Ports | null = null;
  let receiptMs: number | null = null, finalReceipt: boolean | null = null;
  function stream(ms: number, arrival: string, retest: boolean, observe: boolean) {
    if (retest) finalProbeMs = ms;
    const forwarded = rpf(events, ms, arrival, route, true);
    const switchMs = retest ? ms + 1 : ms;
    if (switchMs > stop) return;
    let ports: Ports | null = null;
    if (forwarded) {
      const data = switchData(group, ingress, listeners(group));
      ports = data.ports;
      events.push(event('snoop', switchMs, 'stream.egress', { group, ingress, ports, mac: multicastMac(group), reason: data.branch }));
    } else {
      events.push(event('snoop', switchMs, 'stream.unseen', { group, reason: 'upstream-drop' }));
    }
    if (retest) finalPorts = ports;
    const earMs = retest ? switchMs + 1 : ms;
    if (earMs > stop || !observe) return;
    const heard = ports?.includes(audience) ?? false;
    events.push(event('ear', earMs, heard ? 'stream.received' : 'stream.absent', { group, port: audience,
      ...heard ? {} : { reason: forwarded ? 'no-copy-on-port' : 'upstream-drop' } }));
    if (retest) { receiptMs = earMs; finalReceipt = heard; }
  }

  let flood: Ports = [], local: Ports = [];
  for (const step of start.timeline) {
    const { ms } = step;
    if (ms > stop) break;
    expire(ms); // Expiry wins a tie with input.
    switch (step.input) {
      case 'report': report(step); break;
      case 'data': stream(ms, step.arrival, false, true); break;
      case 'compare-unregistered':
        flood = switchData(step.group, step.ingress, listeners(step.group), true).ports;
        events.push(event('snoop', ms, 'flood.comparison', { policy: step.policy, group, ports: flood, live: false }));
        break;
      case 'local':
        local = switchData(localControl.group, step.ingress, []).ports;
        events.push(event('snoop', ms, 'control.flood', { ...localControl, ports: local, live: false }));
        break;
      case 'compare-alias':
        events.push(event('snoop', ms, 'alias.comparison', { group: step.group, mac: multicastMac(step.group),
          groupsPerMac, ports: switchData(step.group, step.ingress, listeners(step.group)).ports, live: false }));
    }
  }

  for (const step of probe?.steps ?? []) {
    const { ms } = step;
    if (ms > stop) break;
    switch (step.operation) {
      case 'enable-querier':
        querier = true;
        events.push(event('desk', ms, 'configuration.changed', { field: 'querier', value: querier, revision: ++revision }));
        break;
      case 'send-query':
        events.push(event('member', ms, 'query.sent', { vlan: echoValley.vlan, by: step.port, group: '0.0.0.0', destination: '224.0.0.1' }));
        break;
      case 'report': report(step); break;
      case 'request-static': {
        const { port } = step;
        if (port !== audience) {
          denied = true;
          events.push(event('snoop', ms, 'static.refused', { port, group, reason: 'port-not-approved' }));
        } else {
          events.push(event('desk', ms, 'configuration.changed', { field: 'approved-static',
            value: [echoValley.vlan, group, port], revision: ++revision }));
          if (ms + 1 <= stop) {
            fixed[group] = [port];
            events.push(event('snoop', ms + 1, 'membership.static', { group, port }));
          }
        }
      }
    }
  }
  if (probe && probe.probeMs <= stop) stream(probe.probeMs, probe.arrival, true, probe.observeListener);
  const state = { querier, revision, tree: route.tree, static: fixed, dynamic, livePolicy: tables.unregistered,
    finalPorts, finalReceipt, receiptMs, finalProbeMs, previousObservationsCurrent: false, networkSubproof: false };
  if (action.type === 'inspect') return result(events, 'observed', state, stop);
  const { claim } = action;
  let reason: string | undefined;
  if (denied) reason = 'port-not-approved';
  else if (!finalPorts) reason = 'upstream-drop';
  else if (finalReceipt === null) reason = 'missing-retest-observation';
  else if (!finalReceipt) reason = dynamic.length ? 'wrong-report-group' : querier ? 'no-renewed-report' : 'entry-expired';
  else if (claim.groupsPerMac !== groupsPerMac) reason = 'wrong-mac-count';
  else if (!setMatch(claim.unregisteredFlood, flood)) reason = 'wrong-flood-comparison';
  else if (!setMatch(claim.localFlood, local)) reason = 'wrong-local-control';
  else if (!claim.restored) reason = 'receipt-contradicts-claim';
  if (reason) {
    events.push(event('desk', end + 1, 'recovery.rejected', { reason }));
    return result(events, 'rejected', state);
  }
  events.push(event('desk', end + 1, 'recovery.demonstrated', { group, port: audience }));
  return result(events, 'accepted', { ...state, networkSubproof: true });
}

// Optional IGMPv3 INCLUDE station. Classify 232/8 without assigning
// its reserved zero address. Only the two authored senders and two
// groups can be used in subscriptions and receiver inputs.
function channel(initial: Fields, action: MulticastAction) {
  const { clockMs, classificationProbes, reportGroup, include, arrivals } = initial;
  const sources = [source, '198.51.100.17'], groups = ['232.1.1.16', '232.129.1.16'];
  check(Object.hasOwn(initial, 'include'), 'initial.include', 'missing-source-list');
  check(keys(initial, 'clockMs', 'classificationProbes', 'reportGroup', 'include', 'arrivals') && clockMs === 30
    && texts(classificationProbes) && classificationProbes.length && text(reportGroup) && groups.includes(reportGroup)
    && texts(include) && new Set(include).size === include.length && include.every(s => sources.includes(s))
    && list(arrivals) && arrivals.length);
  const prefix = '232.0.0.0/8';
  const results = Object.fromEntries(classificationProbes.map(ip => {
    check(multicastMac(ip), 'initial.classificationProbes');
    return [ip, ip.startsWith('232.')];
  }));
  const events = [event('desk', clockMs, 'prefix.classified', { prefix, results, zeroAssignable: false })];
  const channels = include.map(s => [s, reportGroup]);
  if (channels.length) {
    events.push(event('member', clockMs, 'filter.seen', { version: 3, group: reportGroup, record: 'MODE_IS_INCLUDE', sources: include }));
  } else events.push(event('member', clockMs, 'no-subscription', { group: reportGroup, report: null }));
  const deliveredAtMs: number[] = [];
  let last: number = clockMs;
  for (const packet of arrivals) {
    check(keys(packet, 'ms', 'source', 'group'), 'initial.arrivals');
    const { ms, source, group } = packet;
    check(typeof ms === 'number' && Number.isSafeInteger(ms + 1) && ms > last && text(source) && sources.includes(source)
      && text(group) && groups.includes(group), 'initial.arrivals');
    const reason = group !== reportGroup ? 'different-group' : include.includes(source) ? 'subscribed' : 'source-not-included';
    const delivered = reason === 'subscribed';
    if (delivered) deliveredAtMs.push(ms);
    events.push(event('ip', ms, delivered ? 'channel.delivered' : 'channel.filtered', { source, group, reason }));
    last = ms;
  }
  const state = { channels, deliveredAtMs, sharedTree: false };
  if (action.type === 'inspect') return result(events, 'observed', state);
  check(action.type === 'predict-channels' && keys(action, 'type', 'prefix', 'deliveredAtMs') && text(action.prefix)
    && list(action.deliveredAtMs) && action.deliveredAtMs.every(Number.isSafeInteger), 'action');
  const submitted = parseIpv4Prefix(action.prefix);
  const valid = submitted.outcome === 'accepted' && submitted.network === prefix;
  return prediction(events, last + 1, valid ? 'deliveredAtMs' : 'prefix', valid && setMatch(action.deliveredAtMs, deliveredAtMs), state);
}

function ravine(initial: Fields, action: MulticastAction) {
  const { arrival, clockMs, localInterestAt, pruned: prior } = initial;
  check(keys(initial, 'clockMs', 'arrival', 'localInterestAt', 'pruned') && clockMs === 40 && arrival === 'north'
    && texts(localInterestAt) && localInterestAt.every(name => branches.includes(name)) && matches(prior, []));
  const first = ['north', ...branches].filter(p => p !== arrival);
  const events = [event('fork', clockMs, 'dense.forwarded', { arrival, branches: first })];
  const pruned = first.filter(branch => !localInterestAt.includes(branch));
  for (const branch of pruned) events.push(event(branch, clockMs + 1, 'prune.sent',
    { to: 'Fork', source, group: stationGroup, reason: 'no-local-or-downstream-interest' }));
  const forwarding = first.filter(branch => !pruned.includes(branch));
  events.push(event('fork', clockMs + 2, 'branch.snapshot', { pruned }),
    event('fork', clockMs + 3, forwarding.length ? 'dense.forwarded' : 'dense.no-egress', { arrival, branches: forwarding }));
  const state = { pruned, forwarding };
  if (action.type === 'inspect') return result(events, 'observed', state);
  check(action.type === 'predict-branches' && keys(action, 'type', 'first', 'second') && texts(action.first) && texts(action.second), 'action');
  return prediction(events, clockMs + 4, 'branch-sets', setMatch(action.first, first) && setMatch(action.second, forwarding), state);
}

function peers(initial: Fields, action: MulticastAction) {
  const { clockMs, peerCache, localInterest } = initial;
  check(keys(initial, 'clockMs', 'peerCache', 'localInterest') && clockMs === 50 && matches(peerCache, [])
    && typeof localInterest === 'boolean');
  // Direct, established MSDP peering. The peer RPF check has already
  // succeeded. A Source-Active cache entry is not a listener receipt.
  const record = { source, group: stationGroup, rp }, joinSent = localInterest, transport = 'TCP', port = 639;
  const events = [
    event('rp', clockMs, 'register.seen', { source, group: stationGroup }),
    event('rp', clockMs + 1, 'source-active.sent', { record, transport, listener: '192.0.2.17', port }),
    event('peer', clockMs + 2, 'source-active.cached', { record, localInterest, joinSent }),
  ];
  const state = { peerCache: [record], joinSent, listenerReceipt: null };
  if (action.type === 'inspect') return result(events, 'observed', state);
  check(action.type === 'predict-sharing' && keys(action, 'type', 'transport', 'port', 'advertised', 'joinSent')
    && (text(action.transport) || Number.isSafeInteger(action.transport)) && Number.isSafeInteger(action.port)
    && text(action.advertised) && typeof action.joinSent === 'boolean', 'action');
  const correct = (action.transport === transport || action.transport === 6) && action.port === port
    && action.advertised === 'active-source' && action.joinSent === joinSent;
  return prediction(events, clockMs + 3, 'source-sharing', correct, state);
}

function evaluate(profile: MulticastProfile, initial: unknown, action: MulticastAction): MulticastResult {
  check(record(initial));
  check(record(action) && Object.hasOwn(action, 'type'), 'action');
  if (action.type === 'validate-content') {
    check(keys(action, 'type'), 'action');
    return validateCandidate(profile, initial);
  }
  if (action.type === 'inspect' && profile !== 'concert' && profile !== 'X5') check(keys(action, 'type'), 'action');
  switch (profile) {
    case 'concert': return concert(initial, action);
    case 'X5': return echoes(initial, action);
    case 'bridge': return bridge(initial, action);
    case 'channel': return channel(initial, action);
    case 'ravine': return ravine(initial, action);
    case 'peers': return peers(initial, action);
    case 'bits': {
      const { clockMs, groups } = initial;
      check(keys(initial, 'clockMs', 'groups') && clockMs === 60 && texts(groups) && groups.length);
      const macs = mapping(groups);
      const events = [event('desk', clockMs, 'mapping.compared', { macs, groupsPerMac })];
      if (action.type === 'inspect') return result(events, 'observed', { macs });
      check(action.type === 'map-groups' && keys(action, 'type', 'macs'), 'action');
      return prediction(events, clockMs, 'macs', macMatch(action.macs, macs), { macs });
    }
    default: throw new Invalid('profile', 'unsupported-multicast-profile');
  }
}

/** A pure NW16 trial. Inspect the concert or X5 with an inclusive
 * throughMs to pause or rewind. Only submit-concert can earn O16. */
export function runMulticastTrial(profile: MulticastProfile, initial: unknown, action: MulticastAction): MulticastResult {
  try {
    // Inspections may include supplied addresses or tables. Keep them
    // detached from the caller's editable controls.
    return freeze(structuredClone(evaluate(profile, initial, action)));
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const reason = error.message;
    const events = [event('desk', 0, 'content.refused', { field: error.field, reason })];
    return freeze({ ...result(events, 'authoring-error', { started: false, learnerResult: null, recover: 'correct-input' }), reason });
  }
}
