// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { buildNetworkFrame, inspectNetworkFrame } from './frame.ts';

// NW12 v1. Each exercise starts afresh. The Tablet and Court LANs are
// separate from the two-router links used to observe the Sphinx.
const context = { family: 'IPv4', vrf: 'default' } as const;
const levels = ['L1', 'L2'] as const;
type Level = typeof levels[number];
type Capability = Level | 'L1-L2';
type Accord = 'Link-State' | 'DUAL';
const clockEndS = 30;
export const isisTemples = freeze({
  ...context, timeS: 0, observer: 'Sphinx', clockEndS,
  titles: { 'Link-State': 'IS-IS core', DUAL: 'IS-IS field lesson' },
  topology: {
    nodes: {
      Sphinx: { net: '49.0001.1921.6800.1001.00', level: 'L1-L2' },
      Reed: { net: '49.0001.1921.6800.1002.00', level: 'L1' },
      Gate: { net: '49.0001.1921.6800.1003.00', level: 'L1-L2' },
      East: { net: '49.0002.1921.6800.1004.00', level: 'L1-L2' },
      West: { net: '49.0003.1921.6800.1005.00', level: 'L2' },
    },
    linkFields: ['id', 'left', 'right', 'symmetricCost'],
    links: [
      ['SR', 'Sphinx', 'Reed', 5], ['SG', 'Sphinx', 'Gate', 10], ['SE', 'Sphinx', 'East', 10],
      ['SW', 'Sphinx', 'West', 10], ['RG', 'Reed', 'Gate', 12], ['GE', 'Gate', 'East', 10],
      ['EW', 'East', 'West', 10],
    ],
  },
  schedule: [{ timeS: 10, down: 'SE' }, { timeS: 20, down: 'SW' }],
} as const);
const { nodes, links } = isisTemples.topology;
export const isisTablet = freeze({
  ...context, timeS: 0, observer: 'Sphinx',
  topology: { lan: 'Tablet', sender: 'Sphinx', interface: 'Gi0/4', mac: '02:00:00:00:12:01',
    level: 'L1', ip: '192.0.2.12', net: nodes.Sphinx.net, tagged: false, helloPadding: false, holdSeconds: 30, priority: 64 },
  tables: { neighbors: [], dis: null },
} as const);
export const isisCourt = freeze({
  ...context, timeS: 0, observer: 'Ash', clockEndS,
  topology: {
    lan: 'Court', area: '49.0001',
    members: {
      Ash: { system: '1921.6800.3001', mac: '02:00:00:00:00:10', circuit: '01', L1: 'default', L2: 90 },
      Brine: { system: '1921.6800.1001', mac: '02:00:00:00:00:20', circuit: '02', L1: 'default', L2: 'default' },
      Cinder: { system: '1921.6800.9001', mac: '02:00:00:00:00:01', circuit: '03', L1: 95, L2: 'default' },
      Dune: { system: '1921.6800.2001', mac: '02:00:00:00:00:30', circuit: '04', L1: null, L2: 90 },
    },
  },
  tables: { online: ['Ash', 'Brine'], previousDIS: { L1: null, L2: null } },
} as const);

type Net = { afi: string; use: string; area: string; areaAddress: string; systemId: string; nsel: string };
type Envelope = { format: string; protocol: string; ipHeader: boolean; etherType: string | null }
  | { stack: readonly string[] };
type Prediction = { sphinxATT: readonly boolean[]; reedDefault: readonly (string | null)[] };
type TlvChoice = { code: number; field: string; value: string };
type DisChoice = Record<Level, readonly string[]> & { backup: string | null; pseudonode: string; originator: string };
export type TempleAnswer = {
  net: Net; neighbors: Record<Level, readonly string[]>; attachment: Prediction; frame: Envelope;
};
export type IsisProfile = 'marker' | 'matrix' | 'tablet' | 'temples' | 'lan' | 'cost';
export type IsisAction =
  | { type: 'inspect'; through?: number }
  | { type: 'read-net'; answer: Net }
  | { type: 'compare-levels'; answers: readonly (readonly string[])[] }
  | { type: 'inspect-frame' | 'inspect-neighbors' }
  | { type: 'identify-envelope'; answer: Envelope }
  | { type: 'read-tlvs'; answer: readonly TlvChoice[] }
  | { type: 'decode-temples'; answer: TempleAnswer }
  | { type: 'predict-attachment'; answer: Prediction }
  | { type: 'predict-dis'; answer: DisChoice }
  | { type: 'compare-metrics'; answer: readonly (number | string)[] };
type Fields = Record<string, unknown>;
export type IsisEvent = Readonly<Fields & { type: string; timeS?: number }>;
export interface IsisResult {
  readonly outcome: 'accepted' | 'rejected' | 'observed' | 'authoring-error';
  readonly events: readonly IsisEvent[];
  readonly reason?: string;
  readonly residual: Readonly<Fields & { proof: 'spec007:O12' | null; saveChanged: false;
    learnerFailure: boolean; retry: boolean; inspect: boolean }>;
}

class Invalid extends Error {}
function check(ok: unknown, reason = 'outside-nw12-profile'): asserts ok {
  if (!ok) throw new Invalid(reason);
}
function object(v: unknown): v is Fields {
  return !!v && typeof v === 'object' && !Array.isArray(v) &&
    (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
}
const keys = (v: unknown, ...names: string[]) => object(v) && Object.keys(v).length === names.length
  && names.every(k => Object.hasOwn(v, k));
const text = (v: unknown): v is string => typeof v === 'string';
function list(v: unknown, max: number): v is unknown[] {
  return Array.isArray(v) && v.length <= max && Object.keys(v).length === v.length &&
    Array.from(v.keys()).every(i => Object.hasOwn(v, i));
}
const sameSet = (answers: readonly string[], actual: readonly string[]) =>
  actual.length === answers.length && actual.every(n => answers.includes(n));
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
}
function observe(events: IsisEvent[], fields: Fields): IsisResult {
  return { events, outcome: 'observed', residual: { ...fields, proof: null, saveChanged: false,
    learnerFailure: false, retry: false, inspect: true } };
}
function grade(events: IsisEvent[], fields: Fields, reason?: string, core = false): IsisResult {
  const retry = reason !== undefined;
  const proof = !retry && core ? 'spec007:O12' : null;
  events.push(retry ? { type: 'submission.rejected', reason, retry } : { type: 'submission.accepted', proof });
  return { events, outcome: retry ? 'rejected' : 'accepted', ...(retry ? { reason } : {}),
    residual: { ...fields, proof, saveChanged: false, learnerFailure: retry, retry, inspect: true } };
}

const dottedId = (raw: string) => [raw.slice(0, 4), raw.slice(4, 8), raw.slice(8)].join('.');
function decodeNet(net: unknown) {
  check(text(net) && /^[a-f0-9]{2}(?:\.[a-f0-9]{4}){4}\.[a-f0-9]{2}$/i.test(net), 'net-length');
  const bytes = net.replaceAll('.', '').toLowerCase();
  const afi = bytes.slice(0, 2), area = bytes.slice(2, 6), nsel = bytes.slice(-2);
  check(afi === '49' && nsel === '00', 'unsupported-net');
  return { type: 'net.decoded', bytes, afi, use: 'private', area, areaAddress: afi + '.' + area,
    systemId: dottedId(bytes.slice(6, 18)), nsel };
}
function netReason(answer: Net, net: Net) {
  check(keys(answer, 'afi', 'use', 'area', 'areaAddress', 'systemId', 'nsel') && Object.values(answer).every(text));
  if (answer.afi !== net.afi || answer.use !== net.use) return 'private-afi';
  if (answer.area.toLowerCase() !== net.area || answer.areaAddress.toLowerCase() !== net.areaAddress) return 'area-address-includes-afi';
  if (answer.nsel !== net.nsel) return 'net-selector-is-zero';
  const { systemId } = answer;
  if (!/^(?:[0-9a-f]{12}|(?:[0-9a-f]{4}\.){2}[0-9a-f]{4}|(?:[0-9a-f]{2}:){5}[0-9a-f]{2})$/i.test(systemId)) {
    return 'system-id-needs-six-octets';
  }
  if (dottedId(systemId.replace(/[.:]/g, '').toLowerCase()) !== net.systemId) return 'different-system-id';
}

function adjacency(left: Capability, right: Capability, a: string, b: string) {
  const allowed: Level[] = [], denied: Partial<Record<Level, string>> = {};
  for (const level of levels) {
    if (left !== 'L1-L2' && left !== level || right !== 'L1-L2' && right !== level) denied[level] = 'no-common-level';
    else if (level === 'L1' && a !== b) denied[level] = 'different-areas';
    else allowed.push(level);
  }
  return { levels: allowed, denied };
}
const capability = (v: unknown): v is Capability => v === 'L1' || v === 'L2' || v === 'L1-L2';
const areaAddress = (v: unknown): v is string => text(v) && /^49\.[0-9a-f]{4}$/i.test(v);
function matrix(input: Fields, action: IsisAction) {
  const fields = input['fields'], pairs = input['pairs'];
  check(keys(input, 'fields', 'pairs') && list(fields, 4) && fields.length === 4 &&
    ['leftLevel', 'rightLevel', 'leftArea', 'rightArea'].every((key, i) => fields[i] === key) &&
    list(pairs, 18) && pairs.length);
  const results = pairs.map((pair, i) => {
    check(list(pair, 4) && pair.length === 4);
    const [left, right, a, b] = pair;
    check(capability(left) && capability(right), 'unspecified-interface-level');
    check(areaAddress(a) && areaAddress(b), 'unspecified-area');
    return { row: i + 1, ...adjacency(left, right, a.toLowerCase(), b.toLowerCase()) };
  });
  const events = [{ type: 'levels.compared', results }], residual = { settled: results.map(r => r.levels) };
  if (action.type === 'inspect') return observe(events, residual);
  check(action.type === 'compare-levels' && list(action.answers, results.length) && action.answers.length === results.length &&
    action.answers.every(set => list(set, 2) && set.every(text)));
  const i = results.findIndex((result, index) => !sameSet(action.answers[index]!, result.levels));
  if (i < 0) return grade(events, residual);
  const { levels: actual, denied } = results[i]!;
  const reason = denied.L1 === 'different-areas' && action.answers[i]!.includes('L1') ? 'l1-needs-common-area'
    : denied.L1 === 'different-areas' && actual.includes('L2') ? 'l2-can-cross-areas' : 'both-ends-need-level';
  return grade(events, residual, reason);
}

// The first unpadded L1 LAN Hello precedes any neighbor or DIS. The
// existing frame model owns LLC, Ethernet Length, outer padding and FCS.
const allL1 = '01:80:c2:00:00:14';
const tablet = isisTablet.topology;
const commonHeader = [0x83, 27, 1, 0, 15, 1, 0, 0];
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const octets = (raw: string) => Uint8Array.from(raw.match(/../g)!, byte => Number.parseInt(byte, 16));
const word = (n: number) => [n >>> 8, n & 255];

export function tabletStart() {
  const net = octets(decodeNet(tablet.net).bytes);
  const tags = [1, 4, 3, ...net.slice(0, 3), 129, 1, 0xcc, 132, 4, ...tablet.ip.split('.').map(Number)];
  const payload = Uint8Array.from([...commonHeader, 1, ...net.slice(3, 9), ...word(tablet.holdSeconds),
    ...word(commonHeader[1]! + tags.length), tablet.priority, ...new Uint8Array(7), ...tags]);
  const frame = buildNetworkFrame({ src: tablet.mac, dst: allL1, protocol: 'isis', payload });
  check(frame.outcome === 'accepted', 'invalid-tablet-frame');
  return { frameHex: hex(frame.bytes) };
}

function readTablet(raw: unknown) {
  check(text(raw) && /^[a-f0-9]{128}$/i.test(raw), 'invalid-tablet-capture');
  const frame = inspectNetworkFrame(octets(raw));
  if (frame.outcome !== 'accepted') throw new Invalid(frame.reason);
  const { bytes, payload, src, dst, lengthBytes } = frame;
  check(frame.protocol === 'isis' && dst === allL1 && src === tablet.mac && frame.paddingBytes === 1 &&
    bytes[59] === 0, 'invalid-tablet-envelope');
  const data = new DataView(payload.buffer, payload.byteOffset, payload.length);
  const pduType = payload[4]!, fixedBytes = payload[1]!, pduBytes = data.getUint16(17);
  const sourceId = dottedId(hex(payload.subarray(9, 15)));
  const holdSeconds = data.getUint16(15), priority = payload[19]!, lanIdHex = hex(payload.subarray(20, 27));
  const net = decodeNet(tablet.net);
  check(commonHeader.every((v, i) => payload[i] === v) && payload[8] === 1 &&
    sourceId === net.systemId && holdSeconds === tablet.holdSeconds && priority === tablet.priority &&
    lanIdHex === '00000000000000', 'invalid-l1-hello');

  // Each of the three tablet inscriptions occupies one TLV. The first
  // value byte of the Area Addresses TLV counts only the area itself.
  const tlvs = [], choices: TlvChoice[] = [];
  let offset = fixedBytes;
  for (const code of [1, 129, 132]) {
    check(offset + 2 <= pduBytes && payload[offset] === code, 'invalid-tablet-code');
    const length = payload[offset + 1]!;
    offset += 2;
    check(offset + length <= pduBytes, 'invalid-tablet-length');
    const value = payload.subarray(offset, offset + length);
    const field = { code, length, hex: hex(value) };
    if (code === 1) {
      const area = hex(value.subarray(1, 2)) + '.' + hex(value.subarray(2));
      check(value[0] === length - 1 && area === net.areaAddress, 'invalid-tablet-area');
      tlvs.push({ ...field, areas: [area] });
      choices.push({ code, field: 'area-address', value: area });
    } else if (code === 129) {
      check(field.hex === 'cc', 'invalid-tablet-protocol');
      tlvs.push({ ...field, protocols: ['IPv4'] });
      choices.push({ code, field: 'supported-protocol', value: 'IPv4' });
    } else {
      const ip = value.join('.');
      check(ip === tablet.ip, 'invalid-tablet-ip');
      tlvs.push({ ...field, addresses: [ip] });
      choices.push({ code, field: 'interface-address', value: ip });
    }
    offset += length;
  }
  check(offset === pduBytes, 'unexpected-tablet-data');
  const events: IsisEvent[] = [
    { type: 'frame.checked', frameBytes: bytes.length, destination: dst, source: src, tagged: false,
      fieldHex: hex(bytes.subarray(12, 14)), lengthBytes, padHex: hex(bytes.subarray(14 + lengthBytes!, -4)),
      fcsHex: hex(bytes.subarray(-4)), validFcs: true },
    { type: 'envelope.opened', format: '802.3-LLC', protocol: 'IS-IS', ipHeader: false, etherType: frame.etherType,
      dsapHex: hex(bytes.subarray(14, 15)), ssapHex: hex(bytes.subarray(15, 16)), controlHex: hex(bytes.subarray(16, 17)),
      nlpidHex: hex(payload.subarray(0, 1)) },
    { type: 'hello.decoded', pduType, level: tablet.level, circuit: 'L1', fixedBytes, pduBytes,
      sourceId, holdSeconds, priority, lanIdHex },
    { type: 'tablet.read', tlvs },
  ];
  return { events, choices, frameHex: hex(bytes) };
}

function frameReason(answer: Envelope) {
  check(object(answer));
  if ('stack' in answer) {
    const stack = answer.stack;
    check(keys(answer, 'stack') && list(stack, 4) && stack.every(text));
    if (stack.length !== 3 || !['802.3-length', '802.2-LLC', 'IS-IS'].every((v, i) => stack[i] === v)) {
      return 'length-and-llc-not-ipv4';
    }
  } else {
    check(keys(answer, 'format', 'protocol', 'ipHeader', 'etherType') && text(answer.format) &&
      text(answer.protocol) && typeof answer.ipHeader === 'boolean' && (text(answer.etherType) || answer.etherType === null));
    if (answer.format !== '802.3-LLC' || answer.etherType !== null || answer.protocol !== 'IS-IS') return 'length-and-llc-not-ipv4';
    if (answer.ipHeader) return 'ipv4-tlv-is-not-an-ip-header';
  }
}
function tabletTrial(initial: Fields, action: IsisAction) {
  check(keys(initial, 'frameHex'));
  const { frameHex, choices, events } = readTablet(initial['frameHex']);
  const residual = { frameHex, decoded: true };
  if (action.type === 'inspect-frame' || action.type === 'inspect') {
    events.unshift({ type: 'frame.shown', observer: tablet.sender, interface: tablet.interface, timeS: 0, frameHex });
    return observe(events, residual);
  }
  if (action.type === 'identify-envelope') return grade(events, residual, frameReason(action.answer));
  check(action.type === 'read-tlvs' && list(action.answer, choices.length) && action.answer.length === choices.length &&
    action.answer.every(v => keys(v, 'code', 'field', 'value') && Number.isInteger(v.code) && text(v.value) && text(v.field)));
  const missing = choices.find(c => !action.answer.some(a => a.code === c.code && a.value === c.value && a.field === c.field));
  const reason = missing?.code === 1 ? 'first-area-octet-is-size' : missing?.code === 129 ? 'supported-protocol-is-a-capability'
    : missing ? 'interface-address-tlv' : undefined;
  return grade(events, residual, reason);
}

type Router = keyof typeof nodes;
type Link = typeof links[number];
const exits = ['Sphinx', 'Gate'] as const;
type Exit = typeof exits[number];
type Hop = { via: Router; cost: number };
function linkScope([, a, b]: Link) {
  const left = nodes[a], right = nodes[b];
  const areaA = decodeNet(left.net).areaAddress, areaB = decodeNet(right.net).areaAddress;
  const common = adjacency(left.level, right.level, areaA, areaB).levels;
  return { common, crossesArea: areaA !== areaB };
}

// Positive symmetric costs. Once an exit settles, retain the first hop
// toward it, which can differ from the attached router itself.
function fromReed(edges: Map<Router, Hop[]>) {
  const best = new Map<Router, Hop>();
  const pending: (Hop & { at: Router })[] = [{ at: 'Reed', via: 'Reed', cost: 0 }];
  while (pending.length) {
    pending.sort((a, b) => a.cost - b.cost);
    const { at, via, cost } = pending.shift()!;
    if (best.has(at)) continue;
    best.set(at, { via, cost });
    for (const edge of edges.get(at) ?? []) {
      if (best.has(edge.via)) continue;
      pending.push({ at: edge.via, via: at === 'Reed' ? edge.via : via, cost: cost + edge.cost });
    }
  }
  const Sphinx = best.get('Sphinx'), Gate = best.get('Gate');
  check(Sphinx && Gate, 'disconnected-local-area');
  return { Sphinx, Gate };
}

function snapshot(timeS: number, down: readonly string[]) {
  const rows: [string, Router, Level, 'Up'][] = [];
  const crossAreaL2: Record<Exit, Router[]> = { Sphinx: [], Gate: [] };
  const graph = new Map<Router, Hop[]>();
  for (const link of links) {
    const [id, a, b, cost] = link;
    if (down.includes(id)) continue;
    const { common, crossesArea } = linkScope(link);
    for (const [from, to] of [[a, b], [b, a]] as const) {
      if (common.includes('L1')) {
        const edges = graph.get(from) ?? [];
        edges.push({ via: to, cost });
        graph.set(from, edges);
      }
      if (from === isisTemples.observer) {
        for (const level of common) rows.push([id, to, level, 'Up']);
      }
      if ((from === 'Sphinx' || from === 'Gate') && common.includes('L2') && crossesArea) {
        crossAreaL2[from].push(to);
      }
    }
  }
  const att = { Sphinx: crossAreaL2.Sphinx.length > 0, Gate: crossAreaL2.Gate.length > 0 };
  const distances = fromReed(graph);
  const nearest = exits.filter(n => att[n]).sort((a, b) => distances[a].cost - distances[b].cost)[0];
  const selected = nearest ? { prefix: '0.0.0.0/0', ...distances[nearest] } : null;
  const peers = (level: Level) => rows.filter(r => r[2] === level).map(r => r[1]);
  const neighbors = { L1: peers('L1'), L2: peers('L2') };
  const card = { type: 'neighbors.shown', command: 'show isis neighbors', observer: isisTemples.observer, ...context,
    timeS, columns: ['interface', 'peer', 'level', 'state'], rows };
  const attachment = { type: 'attachment.shown', timeS, level: 'L1', fragment: 0, crossAreaL2, att };
  const route = { type: 'default.shown', timeS, observer: 'Reed', ...context,
    reachableL1: { Sphinx: distances.Sphinx.cost, Gate: distances.Gate.cost }, selected,
    reason: selected ? 'nearest-attached' : 'no-attached-exit' };
  return { card, attachment, route, neighbors };
}
type Stage = ReturnType<typeof snapshot>;

function attachmentReason(answer: Prediction, stages: Stage[]) {
  check(keys(answer, 'sphinxATT', 'reedDefault') &&
    list(answer.sphinxATT, stages.length) && answer.sphinxATT.length === stages.length &&
    list(answer.reedDefault, stages.length) && answer.reedDefault.length === stages.length &&
    answer.sphinxATT.every(b => typeof b === 'boolean') && answer.reedDefault.every(v => v === null || text(v)));
  for (const [i, { attachment, route }] of stages.entries()) {
    if (answer.sphinxATT[i] !== attachment.att.Sphinx) {
      if (!attachment.att.Sphinx) return 'same-area-l2-is-insufficient';
      return attachment.crossAreaL2.Sphinx.length === 1 && attachment.crossAreaL2.Sphinx.includes('West')
        ? 'west-still-qualifies' : 'cross-area-l2-qualifies';
    }
    const via = route.selected?.via, candidate = answer.reedDefault[i];
    if (!via) {
      if (candidate !== null) return 'no-attached-exit';
    } else if (candidate !== via && candidate !== decodeNet(nodes[via].net).systemId) {
      return candidate === null && attachment.att.Gate && !attachment.att.Sphinx
        ? 'gate-remains-attached' : 'reed-prefers-nearest-attached';
    }
  }
}

function proofReason(answer: TempleAnswer, stages: Stage[]) {
  check(keys(answer, 'net', 'neighbors', 'attachment', 'frame') && keys(answer.neighbors, 'L1', 'L2'));
  const { neighbors } = answer;
  check(levels.every(l => list(neighbors[l], links.length) && neighbors[l].every(text)));
  const initial = stages[0]!.neighbors;
  const field = netReason(answer.net, decodeNet(nodes.Sphinx.net));
  const attachment = attachmentReason(answer.attachment, stages);
  const frame = frameReason(answer.frame);
  if (field) return field;
  const { crossAreaL2 } = stages[0]!.attachment;
  if (!sameSet(neighbors.L1, initial.L1)) return crossAreaL2.Sphinx.some(n => neighbors.L1.includes(n))
    ? 'l1-needs-common-area' : 'check-l1-neighbors';
  if (!sameSet(neighbors.L2, initial.L2)) return crossAreaL2.Sphinx.some(n => !neighbors.L2.includes(n))
    ? 'l2-can-cross-areas' : 'both-ends-need-level';
  return attachment ?? frame;
}

const later = (time: unknown, prior: number): time is number =>
  typeof time === 'number' && Number.isSafeInteger(time) && time > prior && time <= clockEndS;
export function templeStart(accord: Accord) {
  return { accord, proof: null };
}
function temples(input: Fields, action: IsisAction) {
  const cardOnly = action.type === 'inspect-neighbors';
  const full = keys(input, 'accord', 'proof');
  const accord = input['accord'];
  const extras = full ? [] : input['extraFailures'];
  const events: IsisEvent[] = [];
  if (full) {
    check((accord === 'Link-State' || accord === 'DUAL') && input['proof'] === null &&
      (cardOnly || action.type === 'decode-temples' || action.type === 'inspect'));
    if (!cardOnly) {
      events.push({ type: 'temples.shown', accord, role: isisTemples.titles[accord] }, decodeNet(nodes.Sphinx.net));
    }
  } else {
    check(keys(input, 'extraFailures') && (action.type === 'predict-attachment' || action.type === 'inspect'));
  }
  check(list(extras, links.length));
  const through = action.type === 'inspect' ? action.through : undefined;
  const down: string[] = [], stages: Stage[] = [snapshot(0, down)];
  const initial = stages[0]!;
  events.push(initial.card);
  if (!cardOnly) events.push(initial.attachment, initial.route);
  const schedule = cardOnly ? [] : [...isisTemples.schedule, ...extras];
  let previous = 0, timeS = 0;
  for (const failure of schedule) {
    check(object(failure) && keys(failure, 'timeS', 'down'));
    const at = failure['timeS'], id = failure['down'];
    const link = links.find(item => item[0] === id);
    check(later(at, previous) && link && !down.includes(link[0]), 'invalid-link-loss');
    previous = at;
    down.push(link[0]);
    const stage = snapshot(at, down);
    if (through !== undefined && at > through) continue;
    timeS = at;
    stages.push(stage);
    events.push({ type: 'link.down', timeS, link: link[0], lost: linkScope(link).common });
    if ([link[1], link[2]].includes(isisTemples.observer)) events.push(stage.card);
    events.push(stage.attachment, stage.route);
  }
  const last = stages.at(-1)!;
  const residual = { timeS: through ?? timeS, down: down.slice(0, stages.length - 1), sphinxNeighbors: last.neighbors,
    att: last.attachment.att, reedDefault: last.route.selected, ...(full ? { accord } : {}) };
  if (cardOnly) return observe(events, residual);
  if (full) {
    const frameInspected = stages.length > isisTemples.schedule.length;
    if (frameInspected) events.push(...readTablet(tabletStart().frameHex).events);
    const fields = { ...residual, frameInspected, stationRequired: false };
    if (action.type === 'inspect') return observe(events, fields);
    check(action.type === 'decode-temples');
    return grade(events, fields, proofReason(action.answer, stages), true);
  }
  if (action.type === 'inspect') return observe(events, residual);
  check(action.type === 'predict-attachment');
  return grade(events, residual, attachmentReason(action.answer, stages));
}

const { members, lan } = isisCourt.topology;
type Member = keyof typeof members;
function elect(level: Level, timeS: number, online: Member[], prior: Member | null) {
  const attached = online.filter(n => members[n][level] !== null);
  check(attached.length >= 2, 'outside-multiaccess-election');
  const priorities = Object.fromEntries(attached.map(n => {
    const priority = members[n][level];
    return [n, priority === 'default' ? 64 : priority!];
  }));
  const highest = Math.max(...Object.values(priorities));
  const tied = attached.filter(n => priorities[n] === highest);
  // MAC strings here are canonical fixed-width pairs in capture order.
  const dis = tied.reduce((best, n) => members[n].mac > members[best].mac ? n : best);
  let reason = tied.length > 1 ? 'highest-snpa' : 'highest-priority';
  if (prior && dis !== prior) {
    reason = !attached.includes(prior) ? 'reelect-' + reason
      : priorities[prior] === highest ? 'higher-snpa-preempts' : 'higher-priority-preempts';
  }
  const id = members[dis].system + '.' + members[dis].circuit;
  return { type: 'dis.elected', timeS, level, priorities, dis, reason, backup: null,
    pseudonode: { lan, id, originator: dis, attached } };
}
type Election = ReturnType<typeof elect>;
function electionReason(answer: DisChoice, readings: Election[]) {
  check(keys(answer, 'L1', 'L2', 'backup', 'pseudonode', 'originator') &&
    (text(answer.backup) || answer.backup === null) && text(answer.pseudonode) && text(answer.originator));
  check(levels.every(l => list(answer[l], readings.length / 2) && answer[l].length === readings.length / 2 &&
    answer[l].every(text)));
  if (answer.backup !== null) return 'no-backup-dis';
  if (answer.pseudonode !== 'virtual-lan' || answer.originator !== 'per-level-DIS') return 'pseudonode-models-lan';
  for (const [i, row] of readings.entries()) {
    const chosen = answer[row.level][Math.floor(i / 2)];
    if (chosen === row.dis || chosen === row.pseudonode.id) continue;
    if (row.reason === 'higher-snpa-preempts') return 'higher-snpa-preempts-on-tie';
    if (row.reason.endsWith('highest-snpa')) return 'snpa-breaks-priority-tie';
    return row.reason;
  }
}
function court(input: Fields, action: IsisAction) {
  const changes = input['changes'];
  check(keys(input, 'changes') && list(changes, clockEndS) && (action.type === 'inspect' || action.type === 'predict-dis'));
  const through = action.type === 'inspect' ? action.through : undefined;
  const events: IsisEvent[] = [], readings: Election[] = [];
  const online: Member[] = [...isisCourt.tables.online];
  let timeS = 0;
  function election(at: number) {
    const L1 = elect('L1', at, online, readings.at(-2)?.dis ?? null);
    const L2 = elect('L2', at, online, readings.at(-1)?.dis ?? null);
    events.push(L1, L2);
    readings.push(L1, L2);
    return { timeS: through ?? at, online: [...online], backup: null, dis: { L1: L1.dis, L2: L2.dis },
      pseudonodes: { L1: L1.pseudonode.id, L2: L2.pseudonode.id } };
  }
  let residual = election(0);
  for (const change of changes) {
    check(object(change));
    const join = Object.hasOwn(change, 'join');
    const field = join ? 'join' : 'leave', at = change['timeS'], name = change[field];
    check(keys(change, 'timeS', field) && later(at, timeS) && text(name) && Object.hasOwn(members, name), 'invalid-member-change');
    const member = name as Member;
    check(join !== online.includes(member), 'inconsistent-membership');
    timeS = at;
    if (join) online.push(member);
    else online.splice(online.indexOf(member), 1);
    if (through !== undefined && timeS > through) {
      check(levels.every(l => online.filter(n => members[n][l] !== null).length >= 2), 'outside-multiaccess-election');
      continue;
    }
    events.push({ type: 'membership.changed', timeS, [field]: member });
    residual = election(timeS);
  }
  if (action.type === 'inspect') return observe(events, residual);
  return grade(events, residual, electionReason(action.answer, readings));
}

function costReading(row: unknown) {
  check(object(row) && keys(row, 'style', 'cost'));
  const style = row['style'], proposal = row['cost'];
  if (style === 'narrow') {
    const value = proposal === 'default' ? 10 : proposal;
    check(typeof value === 'number' && Number.isSafeInteger(value), 'invalid-narrow-setting');
    const cost = value >= 0 && value <= 63 ? value : null;
    return { type: 'cost.compared', style, proposal, cost, result: cost === null ? 'outside-narrow-range' : 'eligible' } as const;
  }
  check(style === 'wide');
  check(typeof proposal === 'number' && Number.isSafeInteger(proposal) && proposal >= 0 && proposal <= 0xffffff,
    'invalid-24-bit-advertisement');
  return { type: 'cost.compared', style, proposal, cost: proposal, tlv: 22, metricHex: proposal.toString(16).padStart(6, '0'),
    result: proposal === 0xffffff ? 'excluded-from-normal-spf' : 'eligible' } as const;
}
function costReason(reading: ReturnType<typeof costReading>, choice: number | string) {
  if (reading.cost === null) return choice === 'refused' ? undefined : 'narrow-stops-at-63';
  if (reading.result === 'excluded-from-normal-spf') return choice === 'excluded' ? undefined : 'all-ones-excluded-from-normal-spf';
  if (choice === reading.cost) return;
  if (reading.style === 'wide' && text(choice) && /^0x[0-9a-f]{6}$/i.test(choice) && Number(choice) === reading.cost) return;
  return reading.proposal === 'default' && choice === 64 ? 'priority-is-not-link-cost' : 'check-interface-metric';
}
function costs(input: Fields, action: IsisAction) {
  const proposals = input['proposals'];
  check(keys(input, 'proposals') && list(proposals, 32) && proposals.length);
  const readings = proposals.map(costReading);
  const residual = { configuredCost: null, readings: readings.map(r => r.result) };
  if (action.type === 'inspect') return observe(readings, residual);
  check(action.type === 'compare-metrics' && list(action.answer, readings.length) && action.answer.length === readings.length &&
    action.answer.every(n => text(n) || Number.isSafeInteger(n)));
  const reason = readings.map((row, i) => costReason(row, action.answer[i]!)).find(Boolean);
  return grade(readings, residual, reason);
}

function evaluate(profile: IsisProfile, input: unknown, action: IsisAction): IsisResult {
  check(object(input) && object(action) && Object.hasOwn(action, 'type'));
  if (action.type === 'inspect' && Object.hasOwn(action, 'through')) {
    check(keys(action, 'type', 'through') && (profile === 'temples' || profile === 'lan') && later(action.through, -1));
  } else if (action.type === 'inspect' || action.type === 'inspect-frame' || action.type === 'inspect-neighbors') {
    check(keys(action, 'type'));
  } else {
    // A damaged author input can have no submission yet. Diagnose the
    // exercise before checking its required answer in the profile handler.
    check(keys(action, 'type') || keys(action, 'type', action.type === 'compare-levels' ? 'answers' : 'answer'));
  }
  switch (profile) {
    case 'marker': {
      check(keys(input, 'net') && (action.type === 'read-net' || action.type === 'inspect'));
      const net = input['net'], event = decodeNet(net);
      return action.type === 'inspect' ? observe([event], { net }) : grade([event], { net }, netReason(action.answer, event));
    }
    case 'matrix': return matrix(input, action);
    case 'tablet': return tabletTrial(input, action);
    case 'temples': return temples(input, action);
    case 'lan': return court(input, action);
    case 'cost': return costs(input, action);
    default: throw new Invalid('unsupported-isis-profile');
  }
}

/** Run one independent NW12 trial. Inspect through an inclusive virtual
 * second to pause or rewind. Only decode-temples can supply O12 evidence. */
export function runIsisTrial(profile: IsisProfile, initial: unknown, action: IsisAction): IsisResult {
  try {
    return freeze(evaluate(profile, initial, action));
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const reason = error.message;
    return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'content.refused', reason }],
      residual: { proof: null, saveChanged: false, learnerFailure: false, retry: false, inspect: false,
        recoverable: true, started: false } });
  }
}
