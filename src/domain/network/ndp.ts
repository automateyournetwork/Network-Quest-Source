// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseMacAddress } from '../mac-address.ts';
import { buildArpFrame, buildNetworkFrame, type NetworkFrame } from './frame.ts';
import { formatIpv6Address, parseIpv6Address, parseIpv6Prefix } from './ipv6.ts';
import { buildIpv6Packet } from './ipv6-header.ts';

// NW21 v1. One untagged link, one observer, no DHCP transaction or evidence
// beyond the local send. All times below are authored virtual milliseconds.
const host = { mac: '02:00:00:00:21:10', link: 'fe80::10', ipv4: '192.0.2.10', iid: 0x10n };
const peer = { mac: '02:00:00:00:21:34', ipv6: '2001:db8:21::abcd:1234', ipv4: '192.0.2.34' };
const router = { mac: '02:00:00:00:21:01', link: 'fe80::1', prefix: '2001:db8:21::/64',
  validS: 7200, preferredS: 3600, periodicDueMs: 100, responseDelayMs: 100 };
const duplicateMac = '02:00:00:00:21:dd';
const joinDelayMs = 100, retransMs = 1000, replyDelayMs = 10, reachableMs = 30_000, arpExpiryMs = 60_000;
const ports = ['pH', 'pN', 'pR', 'pD'] as const;
type Port = typeof ports[number];
type Trial = 'periodic' | 'solicited';
type Bit = 0 | 1;
type MulticastRa = `ra.${Bit}${Bit}${Bit}.${0 | 1800}`;
type Advertisement = MulticastRa | 'ra.noLink' | 'ra.reply' | 'ra.shortHop';
type Discovery = 'rs' | 'ns.lookup' | 'ns.probe' | 'ns.dad' | 'na.answer' | 'na.duplicate';
export type LanternFrameId = 'arp.ask' | 'arp.answer' | Discovery | Advertisement;
export const dhcpv6ListenUdp = Object.freeze({ client: 546, server: 547, relay: 547 });
const periodic = 'ra.011.1800';
const flagRecording = /^ra\.([01]{3}\.(0|1800)|noLink)$/;

// All inspection output is detached JSON. Keep every step a stable observation
// when the same card or recording is opened from another station.
function snapshot<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) snapshot(child);
    Object.freeze(value);
  }
  return value;
}

function address(ip: unknown) {
  const result = parseIpv6Address(ip);
  return result.outcome === 'accepted' ? result.address : null;
}

function ipv6Value(ip: string) {
  const result = parseIpv6Address(ip, 'author');
  if (result.outcome !== 'accepted') throw new Error('Invalid W21 profile address');
  return result.value;
}

function autonomous(prefix: string) {
  const value = parseIpv6Prefix(prefix, 'network', 'author');
  if (value.outcome !== 'accepted' || value.length !== 64) throw new Error('Invalid W21 profile prefix');
  return formatIpv6Address(value.first | host.iid)!;
}

function ethernetGroup(value: bigint) {
  const low32Hex = (value & 0xffffffffn).toString(16).padStart(8, '0');
  return { low32Hex, mac: '33:33:' + low32Hex.match(/../g)!.join(':') };
}

/** A shared low suffix selects listeners. Only the owner of the full target replies. */
export function solicitedNode(target: unknown) {
  const ip = parseIpv6Address(target);
  if (ip.outcome !== 'accepted' || ip.value === 0n || ip.value >> 120n === 0xffn) return null;
  const suffix = ip.value & 0xffffffn;
  const group = ipv6Value('ff02::1:ff00:0') | suffix;
  return { target: ip.address, low24Hex: suffix.toString(16).padStart(6, '0'),
    group: formatIpv6Address(group)!, ...ethernetGroup(group) };
}

const hex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
function capture(frame: NetworkFrame) {
  return {
    ethernet: { dst: frame.dst, src: frame.src, etherType: '0x' + frame.etherType, padBytes: frame.paddingBytes },
    fcsHex: hex(frame.bytes.subarray(-4)), octets: frame.bytes.length, frameHex: hex(frame.bytes),
  };
}

function arp(request: boolean) {
  const message = request
    ? { type: 'arp.request', senderIp: host.ipv4, senderMac: host.mac, targetIp: peer.ipv4 } as const
    : { type: 'arp.reply', senderIp: peer.ipv4, senderMac: peer.mac, targetIp: host.ipv4, targetMac: host.mac } as const;
  const frame = buildArpFrame(message);
  if (frame.outcome !== 'accepted') throw new Error(frame.reason);
  return { ...capture(frame), arp: { hardwareType: 1, protocolType: '0x0800', hlen: 6, plen: 4,
    opcode: request ? 1 : 2, sha: message.senderMac, spa: message.senderIp,
    tha: message.type === 'arp.request' ? '00:00:00:00:00:00' : message.targetMac, tpa: message.targetIp } };
}

const sourceLink = (mac: string) => ({ type: 1, unitsOf8: 1, mac } as const);
function advertisement(id: Advertisement) {
  const [, bits, lifetime] = id.split('.');
  const flags = id === 'ra.noLink' ? '001' : id === 'ra.reply' || id === 'ra.shortHop' ? '011' : bits!;
  const prefix = { type: 3, unitsOf8: 4, prefix: router.prefix, L: id === 'ra.noLink' ? 0 : 1,
    A: Number(flags[2]), reserved1: 0, validS: router.validS, preferredS: router.preferredS, reserved2: 0 } as const;
  return { type: 134, code: 0, curHopLimit: 64, M: Number(flags[0]), O: Number(flags[1]), reserved: 0,
    routerLifetimeS: Number(lifetime ?? 1800), reachableTimeMs: 0, retransTimerMs: 0,
    options: [sourceLink(router.mac), prefix] } as const;
}

function discovery(id: Discovery) {
  if (id === 'rs') return { type: 133, code: 0, reserved: 0, options: [sourceLink(host.mac)] } as const;
  const target = id === 'ns.dad' || id === 'na.duplicate' ? autonomous(router.prefix) : peer.ipv6;
  if (id === 'na.answer' || id === 'na.duplicate') {
    const solicited = id === 'na.answer';
    return { type: 136, code: 0, R: 0, S: solicited ? 1 : 0, O: 1, reserved: 0, target,
      options: [{ type: 2, unitsOf8: 1, mac: solicited ? peer.mac : duplicateMac }] } as const;
  }
  return { type: 135, code: 0, reserved: 0, target,
    options: id === 'ns.dad' ? [] : [sourceLink(host.mac)] } as const;
}

type Message = ReturnType<typeof advertisement | typeof discovery>;
function writeAddress(view: DataView, offset: number, ip: string) {
  const value = ipv6Value(ip);
  view.setBigUint64(offset, value >> 64n);
  view.setBigUint64(offset + 8, value);
}

function encodeMessage(message: Message) {
  let offset = message.type === 133 ? 8 : message.type === 134 ? 16 : 24;
  const payload = new Uint8Array(offset + message.options.reduce((n, option) => n + 8 * option.unitsOf8, 0));
  const view = new DataView(payload.buffer);
  payload[0] = message.type;
  if (message.type === 134) {
    payload[4] = message.curHopLimit;
    payload[5] = message.M << 7 | message.O << 6;
    view.setUint16(6, message.routerLifetimeS);
    view.setUint32(8, message.reachableTimeMs);
    view.setUint32(12, message.retransTimerMs);
  } else if (message.type !== 133) {
    if (message.type === 136) payload[4] = message.R << 7 | message.S << 6 | message.O << 5;
    writeAddress(view, 8, message.target);
  }
  for (const option of message.options) {
    payload.set([option.type, option.unitsOf8], offset);
    if (option.type === 3) {
      const [prefix, length] = option.prefix.split('/');
      payload[offset + 2] = Number(length);
      payload[offset + 3] = option.L << 7 | option.A << 6;
      view.setUint32(offset + 4, option.validS);
      view.setUint32(offset + 8, option.preferredS);
      writeAddress(view, offset + 16, prefix!);
    } else {
      payload.set(option.mac.split(':').map(octet => Number.parseInt(octet, 16)), offset + 2);
    }
    offset += 8 * option.unitsOf8;
  }
  return payload;
}

function ndFrame<T extends Message>(message: T, src: string, sourceMac: string, dst: string,
  destinationMac?: string, hopLimit = 255) {
  const payload = encodeMessage(message);
  const nextHeader = 58;
  const pseudo = new DataView(new ArrayBuffer(40));
  writeAddress(pseudo, 0, src);
  writeAddress(pseudo, 16, dst);
  pseudo.setUint32(32, payload.length);
  pseudo.setUint8(39, nextHeader);
  // Every W21 message is a whole number of 8-octet units. The pseudo-header
  // participates only in the checksum, never in the transmitted payload.
  const body = new DataView(payload.buffer);
  let sum = 0;
  for (const part of [pseudo, body]) {
    for (let offset = 0; offset < part.byteLength; offset += 2) sum += part.getUint16(offset);
  }
  while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
  body.setUint16(2, sum ^ 0xffff);
  const ip = buildIpv6Packet({ source: src, destination: dst, hopLimit, nextHeader, payload });
  if (ip.outcome !== 'accepted') throw new Error(ip.reason);
  const frame = buildNetworkFrame({ protocol: 'ipv6', src: sourceMac,
    dst: destinationMac ?? ethernetGroup(ipv6Value(dst)).mac, payload: ip.bytes });
  if (frame.outcome !== 'accepted') throw new Error(frame.reason);
  const { version, trafficClass, flowLabel, payloadBytes } = ip.header;
  return { ...capture(frame), ipv6: { version, trafficClass, flowLabel, payloadLength: payloadBytes,
    nextHeader, hopLimit, src, dst }, icmpv6: { ...message, checksumHex: hex(payload.subarray(2, 4)) },
    pseudoHeaderHex: hex(new Uint8Array(pseudo.buffer)) };
}

function buildCapture(id: LanternFrameId) {
  const global = autonomous(router.prefix);
  switch (id) {
    case 'arp.ask': case 'arp.answer': return arp(id === 'arp.ask');
    case 'rs': return ndFrame(discovery(id), host.link, host.mac, 'ff02::2');
    case 'ns.dad': return ndFrame(discovery(id), '::', host.mac, solicitedNode(global)!.group);
    case 'ns.lookup': return ndFrame(discovery(id), global, host.mac, solicitedNode(peer.ipv6)!.group);
    case 'ns.probe': return ndFrame(discovery(id), global, host.mac, peer.ipv6, peer.mac);
    case 'na.answer': return ndFrame(discovery(id), peer.ipv6, peer.mac, global, host.mac);
    case 'na.duplicate': return ndFrame(discovery(id), global, duplicateMac, 'ff02::1');
    case 'ra.reply': return ndFrame(advertisement(id), router.link, router.mac, host.link, host.mac);
    case 'ra.shortHop': return ndFrame(advertisement(id), router.link, router.mac, 'ff02::1', undefined, 254);
    default:
      if (!flagRecording.test(id)) throw new RangeError('Unknown W21 capture');
      return ndFrame(advertisement(id), router.link, router.mac, 'ff02::1');
  }
}

/** Inspect a fresh capture by the ID carried on a frame, probe or guard event. */
export function lanternFrame(id: LanternFrameId) {
  return snapshot(buildCapture(id));
}

function observed(frame: LanternFrameId, atMs: number) {
  return { type: 'frame.observed', atMs, frame } as const;
}

/** An alternate recording is inspectable without changing H's live tables. */
export function lanternRecording(trial: Trial) {
  return snapshot(trial === 'solicited' ? [observed('rs', 0), observed('ra.reply', router.responseDelayMs)]
    : [observed(periodic, router.periodicDueMs)]);
}

interface Teaching {
  readonly host: 'boot';
  readonly target: string;
  readonly ipv4Peer: string;
  readonly role: 'ordinary-after-DAD';
  readonly priorProof: false;
  readonly assists: readonly string[];
  readonly attempt: number;
  readonly configuration: 'lan21-v1';
  readonly otherOwner?: string | null;
  readonly recording: Trial;
}

/** Independent first attempt for the selected trial. Keep the other schedule for inspection. */
export function lanternTeaching(trial: Trial): Teaching {
  return { host: 'boot', role: 'ordinary-after-DAD', target: peer.ipv6, ipv4Peer: peer.ipv4, priorProof: false,
    assists: [], attempt: 1, configuration: 'lan21-v1', otherOwner: null,
    recording: trial === 'solicited' ? 'periodic' : 'solicited' };
}

interface Dad {
  readonly host: 'boot';
  readonly role: 'DAD';
  readonly advertisement: typeof periodic;
  readonly dOwner: string | null;
  readonly inspectAtMs: number;
}

interface Flags {
  readonly host: 'priorDefault' | 'boot';
  readonly priorRouter: { readonly via: string; readonly interface: string; readonly expiresAtMs: number } | null;
  readonly advertisement: MulticastRa | 'ra.noLink';
}

interface Guard {
  readonly host: 'boot';
  readonly direction: 'ingress';
  readonly trust: Readonly<Record<Port, boolean>>;
  readonly port: Port;
  readonly frame: typeof periodic | 'ra.shortHop' | 'rs';
  readonly policy: string;
}

interface Membership {
  readonly vlan: 21;
  readonly reporter: Port;
  readonly routerPorts: readonly Port[];
  readonly source: Port;
  readonly group6: string;
  readonly group4: string;
  readonly report: 'MODE_IS_EXCLUDE';
  readonly exclude: readonly never[];
  readonly listener: 'H';
  readonly initialSnoopTables: readonly never[];
  readonly mldSnooping: boolean;
  readonly igmpSnooping: boolean;
  readonly policy: string;
  readonly scheduleMs: { readonly report6: 0; readonly report4: 1; readonly data6: 2; readonly data4: 3 };
  readonly expiresAfterTrial: true;
}

interface Timers {
  readonly delayMs: number;
  readonly retransMs: number;
  readonly maxUnicast: number;
  readonly reachableMs: number;
}

interface Cache {
  readonly host: 'cache';
  readonly role: 'NUD';
  readonly target: string;
  readonly timers: Timers;
  readonly confirmation?: 'upper' | 'NA' | null;
  readonly confirmationAtMs?: number | null;
  readonly stopAtMs?: number;
}

interface Preflight {
  readonly inheritDefaults: false;
  readonly standaloneDescriptor: Readonly<Record<string, unknown>>;
}

export type LanternInitial = Teaching | Dad | Flags | Guard | Membership | Cache | Preflight;

interface FlagPrediction {
  readonly slaac: boolean;
  readonly dhcpv6: string;
  readonly defaultSource: string;
}

interface TeachingPrediction {
  readonly seal: string;
  readonly nadia: string;
  readonly group: string;
  readonly mac: string;
  readonly reply: string;
  readonly address: string;
  readonly dhcpv6: string;
  readonly defaultSource: string;
}

export type LanternAction =
  | { readonly type: 'teach-seal'; readonly trial: Trial; readonly prediction: TeachingPrediction }
  | { readonly type: 'look'; readonly recording: Trial }
  | { readonly type: 'look'; readonly command: 'show ipv6 neighbors' }
  | { readonly type: 'predict-dad'; readonly state: 'preferred' | 'tentative' | 'duplicate' }
  | { readonly type: 'read-flags'; readonly prediction: FlagPrediction }
  | { readonly type: 'predict-guard'; readonly decision: 'pass' | 'drop'; readonly hostReception: string }
  | { readonly type: 'compare-membership'; readonly report6: string; readonly report4: string;
      readonly egress6: readonly Port[]; readonly egress4: readonly Port[] }
  | { readonly type: 'send-and-predict'; readonly nextHop: string; readonly willSend: boolean; readonly state: string }
  | { readonly type: 'preflight' };

type Action<T extends LanternAction['type']> = Extract<LanternAction, { type: T }>;
interface Neighbor {
  readonly ip: string;
  readonly mac: string;
  readonly state: 'STALE' | 'REACHABLE' | 'DELAY' | 'PROBE';
  readonly isRouter: boolean;
}

function progress(join = false) {
  return { proof: join ? ['spec007:O21'] : [], join: join ? ['Nadia'] : [],
    unlock: join ? ['Compare Neighbours'] : [], saveWrites: 0 };
}

function checked<const E extends { type: string; atMs: number }, const R>(events: E[], residual: R,
  reason: string | null, teach = false) {
  if (reason) return { outcome: 'rejected', reason, events,
    residual: { ...residual, ...progress(), retry: 'inspect this trace or restart this trial', learnerFailure: true } } as const;
  return { outcome: 'accepted', events, residual: { ...residual, ...progress(teach) } } as const;
}

function refused(reason: string) {
  return { outcome: 'authoring-error', reason, events: [{ type: 'authoring.refused', atMs: 0, reason }],
    residual: { tablesChanged: false, trialStarted: false, ...progress(), recoverable: true, learnerFailure: false } } as const;
}

function card(atMs: number, rows: Neighbor[]) {
  return { command: 'show ipv6 neighbors', observer: 'H', vrf: 'default',
    family: 'IPv6', interface: 'lan21', atMs, rows } as const;
}

function comparison(recording: Trial) {
  return { type: 'comparison.recording', atMs: 0, trial: recording, recording } as const;
}

function localSend(atMs: number, entry: Neighbor) {
  return { type: 'local.send', atMs, nextHop: entry.ip, ethernetDst: entry.mac, delivery: 'unverified' } as const;
}

// A, L and Router Lifetime have independent effects. Router Lifetime zero
// can remove a default while preserving the router's cached link address.
function receiveRa(id: Exclude<Advertisement, 'ra.shortHop'>) {
  const ra = advertisement(id);
  const [link, prefix] = ra.options;
  const atMs = id === 'ra.reply' ? router.responseDelayMs : router.periodicDueMs;
  const until = (seconds: number) => atMs + seconds * 1000;
  const via = ra.routerLifetimeS ? { via: router.link, interface: 'lan21', expiresAtMs: until(ra.routerLifetimeS) } : null;
  const cache: Neighbor = { ip: router.link, mac: link.mac, state: 'STALE', isRouter: true };
  const onLink = prefix.L ? { prefix: prefix.prefix, expiresAtMs: until(prefix.validS) } : null;
  const tentative = prefix.A ? autonomous(prefix.prefix) : null;
  const dhcpv6 = ra.M ? 'managed' : ra.O ? 'other' : 'none';
  return { atMs, via, cache, onLink, prefix: prefix.prefix, tentative, dhcpv6,
    preferredUntilMs: until(prefix.preferredS), validUntilMs: until(prefix.validS),
    // With M set, either value of O leads to the same managed signal.
    oRedundant: Boolean(ra.M),
    tables: { defaultRouters: via ? [via] : [], onLink: onLink ? [onLink] : [], neighbors: [cache], lease: null },
    nextDadJoinAtMs: tentative ? atMs + joinDelayMs : null };
}

function readFlags(initial: Flags, prediction: FlagPrediction) {
  if (!flagRecording.test(initial.advertisement)
    || (initial.priorRouter === null ? initial.host !== 'boot' : initial.host !== 'priorDefault'
      || address(initial.priorRouter?.via) !== router.link || initial.priorRouter.interface !== 'lan21'
      || initial.priorRouter.expiresAtMs !== 600000)) return refused('invalid-advertisement-context');
  const { atMs, via, onLink, tentative, dhcpv6, oRedundant, tables, nextDadJoinAtMs } = receiveRa(initial.advertisement);
  const actual = { slaac: Boolean(tentative), dhcpv6, defaultSource: via ? 'RA' : 'none' };
  const operation = !via ? 'remove' : initial.priorRouter ? 'refresh' : 'add';
  const reason = prediction.slaac !== actual.slaac
    ? !tentative ? 'L-alone-does-not-enable-slaac' : dhcpv6 === 'managed' ? 'M-does-not-cancel-A' : 'inspect-A'
    : prediction.dhcpv6 !== dhcpv6
      ? oRedundant ? 'M-takes-precedence-over-O' : dhcpv6 === 'other' ? 'O-alone-signals-other-information' : 'inspect-M-and-O'
    : prediction.defaultSource !== actual.defaultSource
      ? prediction.defaultSource === 'DHCPv6' ? 'other-information-does-not-install-a-default'
        : !via ? 'zero-removes-default' : 'check-router-lifetime'
    : null;
  return checked([
    observed(initial.advertisement, atMs),
    { type: 'default.updated', atMs, operation, via: router.link, expiresAtMs: via?.expiresAtMs ?? null },
    { type: 'prefix.observed', atMs, onLink, tentative },
    { type: 'dhcpv6.indicated', atMs, signal: dhcpv6, oRedundant, lease: null },
    { type: 'flags.checked', atMs, actual, accepted: reason === null },
  ], { ...tables, tentative, globalV6: null, nextDadJoinAtMs }, reason);
}

function runDad(id: typeof periodic | 'ra.reply', owner: string | null, inspectAtMs: number) {
  const ra = receiveRa(id);
  const { atMs, via, cache, onLink, dhcpv6, prefix } = ra;
  const candidate = ra.tentative!;
  const joinAt = ra.nextDadJoinAtMs!;
  const deadlineMs = joinAt + retransMs;
  const answerAt = joinAt + replyDelayMs;
  const duplicate = address(owner) === candidate && inspectAtMs >= answerAt;
  const usable = !duplicate && inspectAtMs >= deadlineMs;
  const state = duplicate ? 'duplicate' : usable ? 'preferred' : 'tentative';
  const events = [
    observed(id, atMs),
    { type: 'ra.accepted', atMs, router: via, cache, onLink, dhcpv6Signal: dhcpv6, lease: null },
    { type: 'slaac.tentative', atMs, prefix, address: candidate, usable: false },
    { type: 'group.joined', atMs: joinAt, group: solicitedNode(candidate)!.group },
    observed('ns.dad', joinAt),
    { type: 'dad.waiting', atMs: joinAt, deadlineMs, address: candidate },
    ...duplicate ? [observed('na.duplicate', answerAt),
      { type: 'dad.duplicate', atMs: answerAt, address: candidate, assigned: false } as const] : [],
    ...usable ? [{ type: 'dad.passed', atMs: deadlineMs, address: candidate, state, usable } as const] : [],
  ] as const;
  return { events, ra, deadlineMs, addressState: { globalV6: usable ? candidate : null, candidate, state,
    nextDadDeadlineMs: duplicate || usable ? null : deadlineMs, usable, ...ra.tables,
    otherOwner: owner, assignedToH: usable } } as const;
}

const inTrial = (ms: unknown): ms is number => Number.isInteger(ms) && typeof ms === 'number' && ms >= 0 && ms <= 8000;

function predictDad(initial: Dad, prediction: string) {
  const { dOwner, inspectAtMs, advertisement: id } = initial;
  if (initial.host !== 'boot' || id !== periodic || !inTrial(inspectAtMs)
    || inspectAtMs < router.periodicDueMs + joinDelayMs
    || (dOwner !== null && !solicitedNode(dOwner))) return refused('invalid-DAD-trial');
  const result = runDad(id, dOwner, inspectAtMs);
  const { candidate, state, usable } = result.addressState;
  const reason = prediction === state ? null : state === 'tentative' ? 'test-still-running'
    : state === 'duplicate' ? 'address-already-in-use' : 'unopposed-after-final-wait';
  return checked([...result.events,
    { type: 'address.checked', atMs: inspectAtMs, address: candidate, state, usable, accepted: !reason },
  ], result.addressState, reason);
}

function comparisonProblem(initial: Teaching) {
  if (address(initial.target) !== peer.ipv6 || initial.ipv4Peer !== peer.ipv4) return 'invalid-peer';
  if (initial.role !== 'ordinary-after-DAD') return 'unspecified-NS-purpose';
  if (initial.configuration !== 'lan21-v1' || initial.host !== 'boot' || initial.priorProof !== false
    || !Array.isArray(initial.assists) || initial.assists.some(id => typeof id !== 'string')
    || !Number.isSafeInteger(initial.attempt) || initial.attempt < 1) return 'invalid-comparison-context';
  return null;
}

function teach(initial: Teaching, action: Action<'teach-seal'>) {
  const problem = comparisonProblem(initial);
  if (problem) return refused(problem);
  const selection = solicitedNode(initial.target)!;
  const other = initial.otherOwner == null ? null : solicitedNode(initial.otherOwner);
  if ((initial.otherOwner !== null && !other) || other?.target === peer.ipv6
    || other?.target === autonomous(router.prefix)) return refused('invalid-comparison-context');
  const solicited = action.trial === 'solicited';
  if ((!solicited && action.trial !== 'periodic') || initial.recording !== (solicited ? 'periodic' : 'solicited')) {
    return refused('invalid-recording-pair');
  }
  const dad = runDad(solicited ? 'ra.reply' : periodic, null, 8000);
  const { tables, preferredUntilMs, validUntilMs, dhcpv6 } = dad.ra;
  const ask = dad.deadlineMs + replyDelayMs;
  const answer = ask + replyDelayMs;
  const lookup = answer + replyDelayMs;
  const reply = lookup + replyDelayMs;
  const arpReply = arp(false).arp;
  const arpEntry = { ip: arpReply.spa, mac: arpReply.sha, expiresAtMs: answer + arpExpiryMs };
  const na = discovery('na.answer');
  if (na.type !== 136 || !na.S || na.target !== selection.target) return refused('invalid-neighbor-reply');
  const entry: Neighbor = { ip: na.target, mac: na.options[0].mac, state: 'REACHABLE', isRouter: Boolean(na.R) };
  const neighbors = [...tables.neighbors, entry];
  const prediction = action.prediction;
  const reason = prediction.seal !== 'IPv4-ARP-broadcast' || prediction.nadia !== 'IPv6-NS' ? 'arp-is-ipv4-only'
    : address(prediction.group) !== selection.group ? 'lookup-needs-target-group'
    : parseMacAddress(prediction.mac, 'destination').canonical !== selection.mac ? 'take-low-32-of-group'
    : prediction.reply !== 'unicast-NA' ? 'inspect-solicited-NA'
    : prediction.address !== 'autonomous-prefix-after-DAD' ? 'wait-for-DAD'
    : prediction.dhcpv6 !== dhcpv6 ? 'O-alone-signals-other-information'
    : prediction.defaultSource !== 'RA' ? 'dhcpv6-has-no-router-lifetime-here' : null;
  return checked([
    comparison(initial.recording),
    ...solicited ? [observed('rs', 0)] : [],
    ...dad.events,
    observed('arp.ask', ask), observed('arp.answer', answer),
    { type: 'arp.learned', atMs: answer, entry: arpEntry },
    { type: 'neighbor.incomplete', atMs: lookup, ip: selection.target, queued: 1 },
    { type: 'group.derived', atMs: lookup, ...selection },
    observed('ns.lookup', lookup),
    ...other?.group === selection.group ? [{ type: 'ns.ignored', atMs: lookup + 1, observer: 'D',
      reason: 'different-full-target', responded: false } as const] : [],
    observed('na.answer', reply),
    { type: 'neighbor.confirmed', atMs: reply, entry, reachableUntilMs: reply + reachableMs, queued: 0 },
    localSend(reply, entry),
    { type: 'comparison.visible', atMs: reply, seal: 'arp.ask', sealReply: 'arp.answer',
      nadia: 'ns.lookup', nadiaReply: 'na.answer', card: card(reply, neighbors) },
    { type: 'teaching.checked', atMs: reply + 1, accepted: !reason, correction: reason },
    ...reason ? [] : [{ type: 'friends.joined', atMs: reply + 1, objective: 'spec007:O21',
      companion: 'Nadia', ability: 'Compare Neighbours' } as const],
  ], { ...tables, neighbors, globalV6: dad.addressState.globalV6, assists: [...initial.assists],
    preferredUntilMs, validUntilMs, arp: [arpEntry], queue: 0, sealRole: 'local IPv4', delivery: 'unverified' }, reason, true);
}

function guard(initial: Guard, action: Action<'predict-guard'>) {
  const { trust, port, frame } = initial;
  if (initial.direction !== 'ingress') return refused('missing-trust-direction');
  if (!ports.includes(port) || typeof trust?.[port] !== 'boolean') return refused('missing-port-trust');
  if (initial.host !== 'boot' || !['rs', periodic, 'ra.shortHop'].includes(frame)) return refused('invalid-guard-context');
  const capture = lanternFrame(frame);
  if (!('icmpv6' in capture)) return refused('invalid-guard-frame');
  const atMs = router.periodicDueMs;
  const reason = capture.icmpv6.type === 133 ? 'RS' : capture.ipv6.hopLimit !== 255 ? 'invalid-hop-left-to-host'
    : trust[port] ? 'trusted-ingress' : 'untrusted-ingress';
  const decision = reason === 'untrusted-ingress' ? 'drop' : 'pass';
  const hostReception = reason === 'RS' ? 'routers-only' : reason === 'invalid-hop-left-to-host' ? 'discard-hop-limit'
    : decision === 'drop' ? 'not-seen' : 'apply';
  const accepted = action.decision === decision && action.hostReception === hostReception;
  const ra = hostReception === 'apply' ? receiveRa(periodic) : null;
  return checked([
    { type: 'guard.ingress', atMs, observer: 'switch', ingress: port, frame },
    { type: 'guard.decided', atMs, observer: 'switch', decision, reason },
    ...decision === 'pass' ? [{ type: 'client.observation', atMs, observer: 'H', result: hostReception } as const] : [],
    { type: 'prediction.checked', atMs, decision, hostReception, accepted },
  ], ra ? { ...ra.tables, tentative: ra.tentative, globalV6: null, nextDadJoinAtMs: ra.nextDadJoinAtMs }
    : { host: initial.host, tablesChanged: false },
  accepted ? null : decision === 'drop' ? 'trusted-address-cannot-authorize-port' : 'check-host-and-switch-separately');
}

function samePorts(predicted: readonly Port[], actual: Port[]) {
  const selected = new Set(predicted);
  return selected.size === actual.length && actual.every(port => selected.has(port));
}

function membership(initial: Membership, action: Action<'compare-membership'>) {
  const { vlan, reporter: port, group6, group4, source: ingress, scheduleMs: time } = initial;
  if (typeof initial.mldSnooping !== 'boolean') return refused('missing-mld-snooping-policy');
  if (typeof initial.igmpSnooping !== 'boolean') return refused('missing-igmp-snooping-policy');
  if (vlan !== 21 || port !== 'pH' || ingress !== 'pN' || initial.listener !== 'H' || initial.report !== 'MODE_IS_EXCLUDE'
    || initial.exclude?.length !== 0 || initial.initialSnoopTables?.length !== 0
    || address(group6) !== 'ff15::2100' || group4 !== '239.21.0.1'
    || time?.report6 !== 0 || time.report4 !== 1 || time.data6 !== 2 || time.data4 !== 3
    || initial.routerPorts?.length !== 1 || initial.routerPorts[0] !== 'pR' || !initial.expiresAfterTrial) {
    return refused('invalid-membership-context');
  }
  function snoop(group: string, enabled: boolean) {
    const listeners = enabled ? [port] : [];
    const egress = ports.filter(p => p !== ingress && (!enabled || listeners.includes(p) || initial.routerPorts.includes(p)));
    return { listeners, egress, table: enabled ? { [group]: listeners } : {} };
  }
  const six = snoop(group6, initial.mldSnooping);
  const four = snoop(group4, initial.igmpSnooping);
  const reason = action.report6 !== 'MLDv2' || action.report4 !== 'IGMPv3' ? 'reports-have-distinct-families'
    : !samePorts(action.egress6, six.egress) ? 'igmp-cannot-filter-ipv6'
    : !samePorts(action.egress4, four.egress) ? 'mld-cannot-filter-ipv4' : null;
  return checked([
    { type: 'listener.report', atMs: time.report6, family: 'IPv6', protocol: 'MLDv2', icmpv6Type: 143,
      dst: 'ff02::16', group: group6, port },
    { type: 'switch.membership', atMs: time.report6, vlan, group: group6, protocol: 'MLD', listenerPorts: six.listeners },
    { type: 'listener.report', atMs: time.report4, family: 'IPv4', protocol: 'IGMPv3', igmpType: '0x22',
      dst: '224.0.0.22', group: group4, port },
    { type: 'switch.membership', atMs: time.report4, vlan, group: group4, protocol: 'IGMP', listenerPorts: four.listeners },
    { type: 'data.egress', atMs: time.data6, family: 'IPv6', group: group6, ingress, egress: six.egress },
    { type: 'data.egress', atMs: time.data4, family: 'IPv4', group: group4, ingress, egress: four.egress },
    { type: 'membership.checked', atMs: time.data4, accepted: !reason },
  ], { listenerGroups: [group6, group4], routerLearned: [group6, group4],
    switchTable6: six.table, switchTable4: four.table, routeProof: false }, reason);
}

function stale(): Neighbor {
  return { ip: peer.ipv6, mac: peer.mac, isRouter: false, state: 'STALE' };
}

function show(atMs: number, rows: Neighbor[]) {
  return { type: 'card.shown', atMs, card: card(atMs, rows) } as const;
}

type CacheEvent = ReturnType<typeof show | typeof localSend | typeof observed>
  | { type: 'cache.changed'; atMs: number; state: Neighbor['state']; nextTimerMs: number }
  | { type: 'probe.sent'; atMs: number; frame: 'ns.probe'; ordinal: number; nextTimerMs: number }
  | { type: 'cache.removed'; atMs: number; ip: string; reason: string }
  | { type: 'upper.confirmed'; atMs: number; neighbor: string; evidence: string }
  | { type: 'cache.checked'; atMs: number; actual: string; accepted: boolean };

function timerProblem(timers?: Partial<Timers>) {
  if (timers?.retransMs == null) return 'missing-cache-retransmission-interval';
  if (timers.delayMs !== 5000 || timers.retransMs !== retransMs || timers.maxUnicast !== 3
    || timers.reachableMs !== reachableMs) return 'invalid-cache-timers';
  return null;
}

function cacheProblem(initial: Cache) {
  if (initial.host !== 'cache' || initial.role !== 'NUD' || address(initial.target) !== peer.ipv6) return 'invalid-cache-peer';
  return timerProblem(initial.timers);
}

function send(initial: Cache, action: Action<'send-and-predict'>) {
  const problem = cacheProblem(initial);
  if (problem) return refused(problem);
  const { timers, confirmation, confirmationAtMs: confirm, stopAtMs: end } = initial;
  if (!inTrial(end) || (confirmation === null ? confirm !== null
    : !inTrial(confirm) || (confirmation !== 'NA' && confirmation !== 'upper')
      || (confirmation === 'NA' && confirm <= timers.delayMs))) return refused('invalid-confirmation-context');
  const entry = stale();
  const events: CacheEvent[] = [show(0, [entry]), localSend(0, entry)];
  let state: Neighbor['state'] | 'absent' = 'DELAY';
  let nextTimerMs: number | null = timers.delayMs;
  let probes = 0;
  events.push({ type: 'cache.changed', atMs: 0, state, nextTimerMs });
  // An external confirmation at exactly a timer boundary wins the tie.
  while (nextTimerMs <= end && (confirm == null || nextTimerMs < confirm)) {
    const atMs: number = nextTimerMs;
    if (probes === timers.maxUnicast) {
      state = 'absent';
      nextTimerMs = null;
      events.push({ type: 'cache.removed', atMs, ip: entry.ip, reason: 'no-confirmation-after-final-wait' });
      break;
    }
    nextTimerMs = atMs + timers.retransMs;
    if (!probes) {
      state = 'PROBE';
      events.push({ type: 'cache.changed', atMs, state, nextTimerMs });
    }
    events.push({ type: 'probe.sent', atMs, frame: 'ns.probe', ordinal: ++probes, nextTimerMs });
  }
  if (confirm != null && confirm <= end && state !== 'absent') {
    events.push(confirmation === 'NA' ? observed('na.answer', confirm)
      : { type: 'upper.confirmed', atMs: confirm, neighbor: entry.ip, evidence: 'positive forward progress through N' });
    state = 'REACHABLE';
    nextTimerMs = confirm + timers.reachableMs;
    events.push({ type: 'cache.changed', atMs: confirm, state, nextTimerMs });
  }
  const neighbors: Neighbor[] = state === 'absent' ? [] : [{ ...entry, state }];
  const reason = address(action.nextHop) !== entry.ip ? 'check-local-peer'
    : action.willSend !== true ? 'stale-is-usable'
    : action.state === state ? null : state === 'PROBE' && probes === timers.maxUnicast ? 'last-wait-not-over'
    : 'check-confirmation-and-timers';
  events.push(show(end, neighbors), { type: 'cache.checked', atMs: end, actual: state, accepted: !reason });
  return checked(events, { neighbors, sent: 1, probes, nextTimerMs, queued: 0,
    secondLookup: false, delivery: 'unverified' }, reason);
}

function look(initial: Teaching | Cache, action: Action<'look'>) {
  if (initial.host === 'cache' && 'command' in action && action.command === 'show ipv6 neighbors') {
    const problem = cacheProblem(initial);
    if (problem) return refused(problem);
    return { outcome: 'observed', events: [show(0, [stale()])],
      residual: { host: initial.host, tablesChanged: false, sent: 0, probes: 0, nextTimerMs: null, ...progress() } } as const;
  }
  if (initial.host === 'boot' && 'recording' in action && action.recording === initial.recording
    && (action.recording === 'solicited' || action.recording === 'periodic')) {
    const problem = comparisonProblem(initial);
    if (problem) return refused(problem);
    return { outcome: 'observed', events: [comparison(initial.recording), show(0, [])],
      residual: { host: initial.host, tablesChanged: false, trialStarted: false,
        assists: [...initial.assists], ...progress() } } as const;
  }
  return refused('invalid-look-context');
}

// A standalone authoring check cannot borrow missing facts from H's live scene.
function preflight({ inheritDefaults, standaloneDescriptor: d }: Preflight) {
  if (!d || inheritDefaults !== false) return refused('invalid-standalone-descriptor');
  switch (d['exercise']) {
    case 'solicitation':
      if (!d['target']) return refused('missing-target');
      if (d['role'] !== 'ordinary' && d['role'] !== 'DAD') return refused('unspecified-NS-purpose');
      if (d['role'] === 'ordinary'
        ? d['host'] !== 'configured' || address(d['target']) !== peer.ipv6
        : d['host'] !== 'boot' || address(d['target']) !== autonomous(router.prefix)) return refused('invalid-target');
      break;
    case 'new-advertisement':
      if (d['validS'] == null) return refused('missing-prefix-valid-lifetime');
      if (d['prefix'] !== router.prefix || d['validS'] !== router.validS || d['preferredS'] !== router.preferredS
        || !['A', 'L', 'M', 'O'].every(k => d[k] === 0 || d[k] === 1)
        || (d['routerLifetimeS'] !== 0 && d['routerLifetimeS'] !== 1800)) return refused('invalid-advertisement');
      break;
    case 'ra-guard': {
      if (d['direction'] !== 'ingress') return refused('missing-trust-direction');
      const port = d['port'], trust = d['trust'];
      if (typeof port !== 'string' || !trust || typeof trust !== 'object'
        || typeof (trust as Record<string, unknown>)[port] !== 'boolean') return refused('missing-port-trust');
      if (!ports.some(p => p === port) || ![periodic, 'ra.shortHop', 'rs'].some(id => id === d['frame'])) {
        return refused('invalid-guard-context');
      }
      break;
    }
    case 'stale-neighbor': {
      if (d['host'] !== 'cache' || address(d['target']) !== peer.ipv6) return refused('invalid-cache-peer');
      const problem = timerProblem(d['timers'] as Partial<Timers> | undefined);
      if (problem) return refused(problem);
      break;
    }
    case 'membership-and-snooping':
      if (typeof d['mldSnooping'] !== 'boolean') return refused('missing-mld-snooping-policy');
      if (typeof d['igmpSnooping'] !== 'boolean') return refused('missing-igmp-snooping-policy');
      if (d['vlan'] !== 21 || address(d['group6']) !== 'ff15::2100' || d['group4'] !== '239.21.0.1') {
        return refused('invalid-membership-context');
      }
      break;
    default: return refused('unsupported-exercise');
  }
  return { outcome: 'observed', events: [{ type: 'authoring.checked', atMs: 0 }],
    residual: { ...progress(), trialStarted: false, tablesChanged: false } } as const;
}

function evaluate(initial: LanternInitial, action: LanternAction) {
  if (!initial || typeof initial !== 'object' || !action) return refused('missing-trial');
  if ((action.type === 'teach-seal' || action.type === 'read-flags') && !action.prediction) {
    return refused('missing-prediction');
  }
  switch (action.type) {
    case 'teach-seal':
      if ('recording' in initial && initial.role === 'ordinary-after-DAD') return teach(initial, action);
      break;
    case 'predict-dad':
      if ('role' in initial && initial.role === 'DAD') return predictDad(initial, action.state);
      break;
    case 'read-flags':
      if ('priorRouter' in initial) return readFlags(initial, action.prediction);
      break;
    case 'predict-guard':
      if ('port' in initial) return guard(initial, action);
      break;
    case 'compare-membership':
      if ('vlan' in initial) return membership(initial, action);
      break;
    case 'send-and-predict':
      if ('host' in initial && initial.host === 'cache') return send(initial, action);
      break;
    case 'look':
      if ('recording' in initial || ('host' in initial && initial.host === 'cache')) return look(initial, action);
      break;
    case 'preflight':
      if ('standaloneDescriptor' in initial) return preflight(initial);
      break;
  }
  return refused('mismatched-trial-action');
}

/** One isolated W21 v1 trial. Omitted fields retain their initial values.
 * Only a successful teach-seal action emits the O21 proof and companion event. */
export function runLanternTrial(initial: LanternInitial, action: LanternAction) {
  return snapshot(evaluate(initial, action));
}

export type LanternResult = ReturnType<typeof runLanternTrial>;
export type LanternEvent = LanternResult['events'][number];
export type LanternFrame = ReturnType<typeof lanternFrame>;
