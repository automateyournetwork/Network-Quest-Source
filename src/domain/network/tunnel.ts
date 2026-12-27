// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv4Address, parseIpv4Prefix, type Ipv4Prefix } from './ipv4.ts';

// NW17 v1. Synthetic, fixed-header IP samples, in octets. The three
// envelopes are separate. None includes link headers or performs I/O.
const pathIpMtu = 1500, ipv4 = 20, tcp = 20, gre = 4, headers = ipv4 + tcp;
const added = ipv4 + gre, mtu = pathIpMtu - added, originalOffer = pathIpMtu - headers;
const smallProbe = 128;
const feedback = { icmpType: 3, code: 4, nextHopMtu: mtu };
export const mountainPath = freeze({
  west: '192.0.2.1', east: '192.0.2.2', pathIpMtu, innerPeers: ['10.17.1.10', '10.17.2.20'], vrf: 'mountain',
} as const);
export const greLimits = Object.freeze({ added, mtu, mss: mtu - headers });

type Fields = Record<string, unknown>;
type Pair = readonly [number, number];
type Direction = 'forward' | 'reverse';
type Filter = 'permit' | 'filter';
type Protocol = 'TCP' | 'UDP';
type Spoke = 'A' | 'B';
type Cache = Readonly<Record<string, string>>;
export type TunnelProfile = 'passage' | 'messenger' | 'overhead' | 'roles' | 'shortcut' | 'locator';
export interface TunnelPrivacy {
  greExposesContents: boolean;
  requiresConfidentiality: boolean;
}
export type TunnelAction =
  | { type: 'inspect' | 'validate' }
  | { type: 'open'; innerIpMtu: number; testBytes: number; confidentiality: TunnelPrivacy | string; portalProtocol: number }
  | { type: 'predict'; large: 'delivered' | 'silent' | `3/4 mtu ${number}` }
  | { type: 'repair'; sourceIpMtus: Pair; offerCaps: Pair; verify: readonly [Direction, Direction] }
  | { type: 'account'; overheadRange: Pair; proposedMtu: number; proposedMss: number }
  | { type: 'compare'; gre: string; esp: string; ah: string; nat: string; ike: string; initialUdp: number; afterNatUdp: number }
  | { type: 'trace'; registrationOrder: readonly [Spoke, Spoke]; expectedResolution: string | null;
      predictDataPath: readonly (Spoke | 'H')[] }
  | { type: 'map'; outerDestination: string }
  | { type: 'map'; locatorName: 'itr' | 'etr' };
export type TunnelEvent = Readonly<Fields & { type: string }>;
export interface TunnelResult {
  readonly outcome: 'observed' | 'accepted' | 'rejected' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly TunnelEvent[];
  readonly residual: Readonly<Fields & {
    objectiveProof: 'spec007:O17' | null; saveChanged: false; retry: boolean;
    opensW19?: boolean; letterReceived?: boolean; innerIpMtu?: number; x6Complete?: false;
    learnedIpMtu?: number | null; bothDirections?: boolean; arrival?: readonly boolean[];
    hubCache?: Cache; spokeCache?: Readonly<Record<Spoke, Cache>>; direct?: readonly Spoke[];
    destinationEid?: string; locator?: string;
  }>;
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
}
class Invalid extends Error {
  readonly field: string;
  constructor(field: string, reason: string) { super(reason); this.field = field; }
}
function check(valid: unknown, field: string, reason = 'outside-tunnel-profile'): asserts valid {
  if (!valid) throw new Invalid(field, reason);
}
function record(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function keys(value: unknown, ...names: string[]): value is Fields {
  return record(value) && Reflect.ownKeys(value).length === names.length && names.every(k => Object.hasOwn(value, k));
}
function list(value: unknown, min: number, max = min): value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length < min ||
    value.length > max || Reflect.ownKeys(value).length !== value.length + 1) return false;
  for (let index = 0; index < value.length; index++) if (!Object.hasOwn(value, index)) return false;
  return true;
}
function matches(value: unknown, template: unknown): boolean {
  if (Array.isArray(template)) return list(value, template.length) && template.every((v, i) => matches(value[i], v));
  if (record(template)) return keys(value, ...Object.keys(template)) && Object.entries(template).every(([k, v]) => matches(value[k], v));
  return value === template;
}
function integer(n: unknown, min: number, max: number): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
}
const ipMtu = (n: unknown): n is number => integer(n, 68, pathIpMtu);
const mss = (n: unknown): n is number => integer(n, 1, 65535);
function result(outcome: TunnelResult['outcome'], events: TunnelEvent[], state: Fields,
  objectiveProof: TunnelResult['residual']['objectiveProof'] = null): TunnelResult {
  return { outcome, events, residual: { ...state, objectiveProof, saveChanged: false, retry: outcome === 'rejected' } };
}
function validated() {
  return result('observed', [{ type: 'fixture.valid' }], { stateChanged: false });
}

/** Proposed size only. A DF drop emits no outer packet. Small IP data
 * samples can be shorter than the minimum configurable IP MTU. */
export function greEnvelope(innerBytes: number) {
  if (!integer(innerBytes, ipv4, pathIpMtu)) return null;
  const outerBytes = innerBytes + added;
  return { innerBytes, outerBytes, fits: outerBytes <= pathIpMtu };
}

export function passageStart() {
  return { selectedTunnel: 'GRE', greUp: false, portalUp: false, df: true, icmp: 'permit',
    observed: [], objectiveProof: null } as const;
}

// W17 can supply the two decisions directly. The written cards use two
// controlled clauses. Never grant proof from a keyword in a negated claim.
function identifiesPrivacy(claim: TunnelPrivacy | string) {
  if (typeof claim === 'string') {
    check(claim.length <= 180 && claim.trim(), 'confidentiality');
    const clauses = claim.trim().toLowerCase().replace(/\.$/, '').split(/\.\s+/);
    return clauses.length === 2 && /^gre (exposes|reveals) the (song|contents)$/.test(clauses[0]!) &&
      /^a private crossing (needs|requires) confidentiality$/.test(clauses[1]!);
  }
  check(keys(claim, 'greExposesContents', 'requiresConfidentiality') &&
    typeof claim.greExposesContents === 'boolean' && typeof claim.requiresConfidentiality === 'boolean', 'confidentiality');
  return claim.greExposesContents && claim.requiresConfidentiality;
}

function passage(initial: Fields, action: TunnelAction) {
  check(initial['selectedTunnel'] != null, 'selectedTunnel', 'missing-encapsulation');
  check(matches(initial, passageStart()), 'initial');
  if (action.type === 'validate') return validated();
  if (action.type === 'inspect') {
    return result('observed', [{ type: 'mountain.shown', pathIpMtu, greUp: false, portalUp: false }],
      { stateChanged: false, opensW19: false });
  }
  check(action.type === 'open' && keys(action, 'type', 'innerIpMtu', 'testBytes', 'confidentiality', 'portalProtocol'), 'action');
  const { innerIpMtu, testBytes, portalProtocol, confidentiality } = action;
  check(ipMtu(innerIpMtu) && testBytes === innerIpMtu, 'testBytes');
  check(integer(portalProtocol, 0, 255), 'portalProtocol');
  const explained = identifiesPrivacy(confidentiality);
  const { innerBytes, outerBytes, fits } = greEnvelope(testBytes)!;
  const events: TunnelEvent[] = [
    { type: 'gre.up', configuredMtu: innerIpMtu },
    { type: 'limit.compared', requestedOuterBytes: outerBytes, pathIpMtu },
  ];
  const state = { greUp: true, innerIpMtu, letterReceived: fits, ipv6Proof: false };
  function incomplete(reason: string) {
    events.push({ type: 'passage.incomplete', reason });
    return result('rejected', events, { ...state, portalUp: false, opensW19: false });
  }
  if (!fits) {
    const reason = 'inner-exceeds-GRE-limit';
    events.push({ type: 'packet.dropped', at: 'west', reason },
      { type: 'icmp.received', ...feedback, at: mountainPath.innerPeers[0] });
    return incomplete(reason);
  }
  events.push({ type: 'gre.carried', innerBytes, outerBytes, protocol: 47, payloadType: '0800',
    observer: 'east', contents: 'Gregory sings the route' }, { type: 'song.overheard', by: 'passersby' });
  if (!explained) return incomplete('GRE-plaintext-visible');
  events.push({ type: 'privacy.identified', need: 'confidentiality' });
  if (portalProtocol !== 41) return incomplete('portal-requires-direct-IPv6-in-IPv4');

  // RFC 4213 §3.5. This is a fresh envelope. Leave all IPv6 decisions to the Dominion.
  const portalBytes = 1280;
  check(portalBytes + ipv4 <= pathIpMtu, 'portal');
  events.push(
    { type: 'portal.wrapped', outer: 'IPv4', protocol: portalProtocol, inner: 'opaque IPv6',
      innerBytes: portalBytes, outerBytes: portalBytes + ipv4 },
    { type: 'portal.unwrapped', at: 'east', innerBytes: portalBytes }, { type: 'passage.open', room: 'spec007:W19' },
  );
  return result('accepted', events, { ...state, portalUp: true, opensW19: true }, 'spec007:O17');
}

function messengerStart(icmp: Filter) {
  return { encapsulation: 'GRE', units: 'IP octets', options: [], df: true, icmp, tunnelIpMtu: mtu,
    senderIpMtu: [pathIpMtu, pathIpMtu], offers: [originalOffer, originalOffer] } as const;
}
export function messengerProbeStart(icmp: Filter = 'filter', large = pathIpMtu) {
  return { ...messengerStart(icmp), protocol: 'UDP', probes: [smallProbe, large] } as const;
}
export function messengerRepairStart(protocol: Protocol = 'TCP') {
  return { ...messengerStart('filter'), protocol, desiredIpBytes: pathIpMtu, previousResult: 'large-silent-both' } as const;
}

// RFC 7588 §§3.2–3.3 and RFC 1191 §4. Only the prediction station
// shows the addressed feedback. The repair trace follows each ingress.
function sendSample(events: TunnelEvent[], direction: Direction, bytes: number, icmp: Filter, prediction: boolean) {
  const { innerBytes, outerBytes, fits } = greEnvelope(bytes)!;
  if (fits) {
    events.push({ type: 'gre.carried', direction, innerBytes, outerBytes });
    return { delivered: true, observed: 'delivered', learnedIpMtu: null };
  }
  const at = direction === 'forward' ? 'west' : 'east';
  const to = mountainPath.innerPeers[direction === 'forward' ? 0 : 1];
  events.push({ type: 'packet.dropped', at, innerBytes, reason: 'DF-exceeds-GMTU' },
    { type: 'icmp.generated', at, ...feedback, ...(prediction ? { to } : {}) });
  if (icmp === 'filter') {
    events.push({ type: 'icmp.filtered', at: at + '-return', reason: 'authored-filter' });
    return { delivered: false, observed: 'silent', learnedIpMtu: null };
  }
  events.push({ type: 'icmp.received', at: to, nextHopMtu: mtu });
  return { delivered: false, observed: `${feedback.icmpType}/${feedback.code} mtu ${mtu}`, learnedIpMtu: mtu };
}

function prediction(value: unknown) {
  if (value === 'delivered' || value === 'silent') return true;
  const claim = typeof value === 'string' && /^3\/4 mtu ([1-9]\d{0,4})$/.exec(value);
  return claim && integer(Number(claim[1]), 1, 65535);
}

function messenger(initial: Fields, action: TunnelAction) {
  const { units, options, df, icmp, probes, protocol } = initial;
  check(units != null, 'units', 'missing-MTU-units');
  check(options != null, 'options', 'unspecified-options');
  check(df != null, 'df', 'unspecified-DF');
  check(icmp != null, 'icmp', 'unspecified-filter');
  check(icmp === 'permit' || icmp === 'filter', 'icmp');
  const events: TunnelEvent[] = [];
  if (Object.hasOwn(initial, 'probes')) {
    check(list(probes, 2) && integer(probes[1], smallProbe + 1, pathIpMtu) &&
      matches(initial, messengerProbeStart(icmp, probes[1])), 'initial');
    if (action.type === 'validate') return validated();
    check(action.type === 'predict' && keys(action, 'type', 'large') && prediction(action.large), 'action');
    const small = sendSample(events, 'forward', smallProbe, icmp, true);
    const large = sendSample(events, 'forward', probes[1], icmp, true);
    events.push({ type: 'sender.observed', small: small.observed, large: large.observed });
    return result(action.large === large.observed ? 'accepted' : 'rejected', events,
      { greUp: true, largeResult: large.observed, learnedIpMtu: large.learnedIpMtu, x6Complete: false });
  }

  check(protocol === 'TCP' || protocol === 'UDP', 'protocol');
  const start = messengerRepairStart(protocol);
  check(matches(initial, start), 'initial');
  if (action.type === 'validate') return validated();
  check(action.type === 'repair' && keys(action, 'type', 'sourceIpMtus', 'offerCaps', 'verify'), 'action');
  const { sourceIpMtus, offerCaps, verify } = action;
  check(list(sourceIpMtus, 2) && sourceIpMtus.every(ipMtu), 'sourceIpMtus');
  check(list(offerCaps, 2) && offerCaps.every(mss), 'offerCaps');
  check(list(verify, 2) && verify.every(d => d === 'forward' || d === 'reverse') && verify[0] !== verify[1], 'verify');
  events.push({ type: 'sender.mtu', west: sourceIpMtus[0], east: sourceIpMtus[1] });
  const effectiveOffers = protocol === 'TCP' ? start.offers.map((n, i) => Math.min(n, offerCaps[i]!)) : null;
  if (effectiveOffers) {
    events.push({ type: 'new-flow.offers', west: effectiveOffers[0], east: effectiveOffers[1] },
      { type: 'lead.parked', tag: 'layer4-question', subject: 'MSS', credit: false });
  } else events.push({ type: 'clamp.skipped', reason: 'UDP-has-no-TCP-offer' });
  // Size fresh samples at the sender. TCP uses its peer's offer.
  // This does not resize an existing datagram or prove a whole transfer.
  const arrival = verify.map(direction => {
    const sender = direction === 'forward' ? 0 : 1;
    const sourceLimit = Math.min(sourceIpMtus[sender], start.desiredIpBytes);
    const innerBytes = effectiveOffers ? Math.min(sourceLimit, headers + effectiveOffers[1 - sender]!) : sourceLimit;
    events.push({ type: 'sample.sent', direction, protocol, innerBytes });
    return sendSample(events, direction, innerBytes, icmp, false).delivered;
  });
  const bothDirections = arrival.every(Boolean);
  return result(bothDirections ? 'accepted' : 'rejected', events,
    { senderIpMtu: [...sourceIpMtus], effectiveOffers, arrival, bothDirections, priorReadings: 'stale', x6Complete: false,
      remaining: bothDirections ? 'W23 and combined retest' : 'repair and repeat both directions' });
}

// RFC 4303 §2. Legacy tunnel field widths only, minimum padding.
// The two one-octet trailer fields are inside the aligned region.
export const espFields = Object.freeze({ outerIPv4: ipv4, spi: 4, sequence: 4, iv: 16, padLength: 1, nextHeader: 1, icv: 12 });
const blockBytes = 16, trailer = espFields.padLength + espFields.nextHeader;
const fixed = Object.values(espFields).reduce((a, b) => a + b, 0);
const conservative = pathIpMtu - fixed - (blockBytes - 1);
const tight = pathIpMtu - fixed - (pathIpMtu - fixed + trailer) % blockBytes;
const padding = 'minimum block alignment of innerIp + pad + 2';
const traffic = 'fixed-header IPv4/TCP';

export function overheadStart() {
  return { padding, traffic, innerIpBytes: Array.from({ length: blockBytes + 1 }, (_, i) => tight - blockBytes + 1 + i) };
}
function width(innerIp: number) {
  const pad = (blockBytes - (innerIp + trailer) % blockBytes) % blockBytes;
  const overhead = fixed + pad;
  return [innerIp, pad, overhead, innerIp + overhead] as const;
}
function overhead(initial: Fields, action: TunnelAction) {
  check(initial['padding'] != null, 'padding', 'undeclared-padding');
  const { innerIpBytes } = initial;
  check(keys(initial, 'padding', 'traffic', 'innerIpBytes') && initial['padding'] === padding &&
    initial['traffic'] === traffic && list(innerIpBytes, 1, 64) &&
    innerIpBytes.every((n): n is number => integer(n, headers, pathIpMtu)), 'initial');
  if (action.type === 'validate') return validated();
  check(action.type === 'account' && keys(action, 'type', 'proposedMtu', 'proposedMss', 'overheadRange'), 'action');
  const { proposedMtu, proposedMss, overheadRange } = action;
  check(ipMtu(proposedMtu) && mss(proposedMss), 'proposal');
  check(list(overheadRange, 2) && overheadRange.every(n => integer(n, 0, 65535)) &&
    overheadRange[0] <= overheadRange[1], 'overheadRange');
  const [, pad, , outerIp] = width(proposedMtu);
  const fits = outerIp <= pathIpMtu;
  const range = [fixed, fixed + blockBytes - 1];
  const rangeCorrect = matches(overheadRange, range);
  const accepted = fits && rangeCorrect && proposedMss === proposedMtu - headers;
  return result(accepted ? 'accepted' : 'rejected', [
    { type: 'fields.counted', fixed, alignmentIncludes: ['innerIp', 'pad', 'padLength', 'nextHeader'] },
    { type: 'padding.table', columns: ['innerIp', 'pad', 'overhead', 'outerIp'], rows: innerIpBytes.map(width) },
    { type: 'limits.shown', overhead: range, conservative: [conservative, conservative - headers], tight: [tight, tight - headers] },
    { type: 'proposal.compared', pad, outerIp, fits, rangeCorrect },
  ], { stateChanged: false });
}

// Role cards only. The two ESP services are selected for this example.
// The IKEv2 card follows the example that starts on UDP 500.
export function rolesStart() {
  return { espServices: ['confidentiality', 'integrity'], translateSource: true } as const;
}
function roles(initial: Fields, action: TunnelAction) {
  const { espServices } = initial;
  check(keys(initial, 'espServices', 'translateSource') && initial['translateSource'] === true, 'initial');
  check(list(espServices, 2) && rolesStart().espServices.every(s => espServices.includes(s)), 'espServices');
  if (action.type === 'validate') return validated();
  check(action.type === 'compare' && keys(action, 'type', 'gre', 'esp', 'ah', 'nat', 'ike', 'initialUdp', 'afterNatUdp'), 'action');
  for (const field of ['gre', 'esp', 'ah', 'nat', 'ike'] as const) {
    const claim = action[field];
    check(typeof claim === 'string' && claim.length <= 64 && /^[A-Za-z]+(?:-[A-Za-z]+)*$/.test(claim), field);
  }
  check(integer(action.initialUdp, 1, 65535), 'initialUdp');
  check(integer(action.afterNatUdp, 1, 65535), 'afterNatUdp');
  const initialUdp = 500, afterNatUdp = 4500;
  const accepted = action.gre === 'plain' && action.esp === 'confidentiality-and-integrity-selected' &&
    action.ah === 'integrity-no-confidentiality' && action.nat === 'breaks-AH-address-coverage' &&
    action.ike === 'control' && action.initialUdp === initialUdp && action.afterNatUdp === afterNatUdp;
  return result(accepted ? 'accepted' : 'rejected', [
    { type: 'gre.exposed', protocol: 47 },
    { type: 'esp.services', protocol: 50, confidentiality: true, integrity: true },
    { type: 'ah.fields', protocol: 51, addressesCovered: true, ttlCovered: false, confidentiality: false },
    { type: 'nat.changed', sourceBefore: '192.0.2.11', sourceAfter: '198.51.100.11', ahCompatible: false },
    { type: 'ike.control', initialUdp, afterNatUdp },
  ], { stateChanged: false });
}

function network(prefix: string) {
  const block = parseIpv4Prefix(prefix, 'network', 'author');
  check(block.outcome === 'accepted', 'prefix');
  return block;
}
function address(value: unknown, field: string) {
  check(typeof value === 'string' && value.length <= 15, field);
  const parsed = parseIpv4Address(value, 'author');
  check(parsed.outcome === 'accepted' && parsed.address === value, field);
  return parsed;
}
// Each of the three authored LANs is a /24 with unicast endpoints.
function host(block: Ipv4Prefix, value: number) {
  return block.first < value && value < block.last;
}

const spokes = {
  A: { lan: network('10.31.0.0/24'), tunnel: '10.17.0.2', nbma: '198.51.100.2', remote: 'B' },
  B: { lan: network('10.32.0.0/24'), tunnel: '10.17.0.3', nbma: '198.51.100.3', remote: 'A' },
} as const;
export function shortcutStart(source = '10.31.0.7', destination = '10.32.0.8') {
  return { hubCache: {}, spokeCache: { A: {}, B: {} }, source, destination };
}

// Each spoke has one route to the opposite LAN via the remote tunnel IP.
// Registration fills the hub only. The source resolves that next hop.
function shortcut(initial: Fields, action: TunnelAction) {
  const source = address(initial['source'], 'source'), destination = address(initial['destination'], 'destination');
  check(matches(initial, shortcutStart(source.address, destination.address)), 'initial');
  const sender = host(spokes.A.lan, source.value) ? 'A' : 'B';
  check(host(spokes[sender].lan, source.value), 'source');
  const peer = spokes[sender].remote;
  check(host(spokes[peer].lan, destination.value), 'destination');
  if (action.type === 'validate') return validated();
  check(action.type === 'trace' && keys(action, 'type', 'registrationOrder', 'expectedResolution', 'predictDataPath'), 'action');
  const { registrationOrder, expectedResolution, predictDataPath } = action;
  check(list(registrationOrder, 2) && registrationOrder.includes('A') && registrationOrder.includes('B'), 'registrationOrder');
  if (expectedResolution !== null) address(expectedResolution, 'expectedResolution');
  check(list(predictDataPath, 2, 3) && predictDataPath.every(n => n === 'A' || n === 'B' || n === 'H'), 'predictDataPath');

  const events: TunnelEvent[] = [];
  const hubCache: Record<string, string> = {};
  const spokeCache: Record<Spoke, Record<string, string>> = { A: {}, B: {} };
  for (const name of registrationOrder) {
    const { tunnel, nbma } = spokes[name];
    events.push({ type: 'registration.request', sender: name, to: 'H', tunnel, nbma });
    hubCache[tunnel] = nbma;
    events.push({ type: 'registration.stored', at: 'H', tunnel, nbma },
      { type: 'registration.reply', sender: 'H', to: name, status: 'success' });
  }
  const target = spokes[peer].tunnel;
  events.push(
    { type: 'registration.checked', hubRows: Object.keys(hubCache).length, spokeDirectCache: Object.keys(spokeCache[sender]) },
    { type: 'route.selected', at: sender, destination: destination.address, nextHop: target },
    { type: 'resolution.request', sender, to: 'H', target },
  );
  const nbma = hubCache[target];
  check(nbma, 'registrationOrder');
  events.push({ type: 'resolution.reply', sender: 'H', to: sender, target, nbma, authoritative: true });
  spokeCache[sender][target] = nbma;
  const direct = [sender, peer];
  events.push({ type: 'shortcut.cached', at: sender, target, nbma },
    { type: 'data.direct', path: direct, outer: [spokes[sender].nbma, spokeCache[sender][target]] });
  const accepted = expectedResolution === nbma && matches(predictDataPath, direct);
  return result(accepted ? 'accepted' : 'rejected', events, { hubCache, spokeCache, direct });
}

const locators = { itr: '203.0.113.1', etr: '203.0.113.2' };
const mapping = { block: network('10.18.0.0/24'), rloc: locators.etr };
export function locatorStart(destinationEid = '10.18.0.7') {
  return { destinationEid };
}
// One pre-resolved LISP mapping. Only the outer pair uses the locators.
function locator(initial: Fields, action: TunnelAction) {
  check(keys(initial, 'destinationEid'), 'initial');
  const eid = address(initial['destinationEid'], 'destinationEid');
  check(host(mapping.block, eid.value), 'destinationEid');
  if (action.type === 'validate') return validated();
  check(action.type === 'map', 'action');
  let proposed: string;
  if ('locatorName' in action) {
    check(keys(action, 'type', 'locatorName') && (action.locatorName === 'itr' || action.locatorName === 'etr'), 'locatorName');
    proposed = locators[action.locatorName];
  } else {
    check(keys(action, 'type', 'outerDestination'), 'action');
    proposed = address(action.outerDestination, 'outerDestination').address;
  }
  return result(proposed === mapping.rloc ? 'accepted' : 'rejected', [
    { type: 'eid.matched', eid: eid.address, prefix: mapping.block.network, rloc: mapping.rloc },
    { type: 'lisp.addresses', inner: ['10.17.0.7', eid.address], outer: [locators.itr, mapping.rloc] },
  ], { destinationEid: eid.address, locator: mapping.rloc });
}

/** Replay from the supplied reset state. All events occur in array order
 * at virtual time zero. Only a complete passage can supply O17 evidence. */
export function runTunnelTrial(profile: TunnelProfile, initial: unknown, action: TunnelAction): TunnelResult {
  try {
    check(record(initial), 'initial');
    check(record(action) && Object.hasOwn(action, 'type'), 'action');
    if (action.type === 'validate' || action.type === 'inspect') check(keys(action, 'type'), 'action');
    switch (profile) {
      case 'passage': return freeze(passage(initial, action));
      case 'messenger': return freeze(messenger(initial, action));
      case 'overhead': return freeze(overhead(initial, action));
      case 'roles': return freeze(roles(initial, action));
      case 'shortcut': return freeze(shortcut(initial, action));
      case 'locator': return freeze(locator(initial, action));
      default: throw new Invalid('profile', 'unsupported-tunnel-profile');
    }
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    const reason = error.message;
    return freeze({ ...result('authoring-error', [{ type: 'fixture.refused', field: error.field, reason }],
      { stateChanged: false, learnerFailure: false, recovery: 'correct-fixture' }), reason });
  }
}
