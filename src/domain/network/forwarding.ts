// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { receiveEthernetFrame } from '../ethernet-integrity.ts';
import { resolveAdjacency, traceNextHop, type AdjacencyInput, type AdjacencyInterface, type NeighborBinding } from './adjacency.ts';
import { deriveFib, selectFib, type FibSelection } from './fib.ts';
import { checkFrameLink } from './frame.ts';
import { parseIpv4Address } from './ipv4.ts';
import { buildIpv4Packet, decrementIpv4Ttl, fragmentIpv4Packet, posternCapture, readIpv4Packet, readPosternLetter,
  type Ipv4HeaderView, type Ipv4Packet } from './ipv4-header.ts';
import { parseIpv6Address } from './ipv6.ts';
import { decrementIpv6HopLimit, readIpv6Packet, type Ipv6HeaderView, type Ipv6Packet } from './ipv6-header.ts';
import { settleRib, type RibFamily } from './rib.ts';

export interface ForwardInterface extends AdjacencyInterface {
  readonly mtuBytes: number;
  readonly subscribedGroups?: readonly string[];
}

export interface ForwardRouter extends AdjacencyInput {
  readonly interfaces: Readonly<Record<string, ForwardInterface>>;
}

export interface ForwardContext {
  readonly router: ForwardRouter;
  readonly observer: string;
  readonly atMs: number;
  readonly cache: readonly NeighborBinding[];
  readonly entryLifetimeMs: number;
}

/** A policy lesson supplies decisions for this packet. No implicit translation,
 * policy route or ACL. The PBR address selects a path, never a new IP destination. */
export interface ForwardPolicy {
  readonly ingressAcl?: 'permit' | 'deny';
  readonly urpf?: 'permit' | 'deny';
  readonly destinationNat?: string;
  readonly pbrNextHop?: string;
  readonly sourceNat?: string;
  readonly egressAcl?: 'permit' | 'deny';
}

export interface ForwardInput extends ForwardContext {
  readonly ingress: string;
  /** One untagged Ethernet II image with FCS in capture order. */
  readonly frame: Uint8Array;
  readonly policy?: ForwardPolicy;
  readonly requires?: 'C12-successful-hop';
  readonly declaredIpBytes?: number;
}

type Admission = 'own-unicast' | 'subscribed-group' | 'broadcast';
type Packet = Ipv4Packet | Ipv6Packet;
type Hop = Extract<ReturnType<typeof traceNextHop>, { outcome: 'resolved' }>;
type Resolved = Extract<ReturnType<typeof resolveAdjacency>, { outcome: 'hit' | 'learned' }>;
export type ForwardRewrite = Resolved['rewrite'];
type Exchange = Extract<Resolved, { outcome: 'learned' }>;
type DisplayBinding = Omit<NeighborBinding, 'family' | 'vrf'>;
type Decision = 'permit' | 'deny';
type MtuResult = 'fits' | 'fragmented' | 'fragmentation-needed-df' | 'packet-too-big';

type Observation =
  | { type: 'physical.received'; interface: string; link: 'up'; octets: number }
  | { type: 'physical.discarded'; interface: string; reason: 'link-down' }
  | { type: 'ethernet.verified'; fcs: string; etherType: string }
  | { type: 'ethernet.accepted'; destinationMac: string; reason: Admission }
  | { type: 'ethernet.discarded'; reason: 'bad-fcs'; supplied: string; computed: string }
  | { type: 'ethernet.discarded'; reason: 'destination-mismatch'; destinationMac: string; interfaceMac: string }
  | { type: 'ethernet.removed'; headerBytes: number; paddingBytes: number; fcsBytes: number; totalIpBytes: number }
  | { type: 'ipv4.validated'; packetBytes: number; source: string; destination: string; ttl: number; protocol: number }
  | ({ type: 'ipv6.validated' } & Ipv6HeaderView['header'])
  | { type: 'ipv4.discarded' | 'ipv6.discarded'; reason: string; supplied?: string; computed?: string }
  | { type: 'vrf.selected'; interface: string; family: RibFamily; vrf: string }
  | { type: 'ingress.checked'; acl: Decision | 'unset'; urpf: Decision | 'off'; destinationNat: string }
  | { type: 'fib.selected'; family: RibFamily; vrf: string; destination: string; prefix: string; nextHop: string; pbr: string }
  | { type: 'route.resolved'; connected: string; interface: string; nextHop: string }
  | { type: 'ttl.decremented' | 'hop.decremented'; before: number; after: number }
  | { type: 'checksum.updated'; before: string; after: string }
  | { type: 'mtu.checked'; packetBytes: number; mtuBytes: number; result: MtuResult }
  | { type: 'egress.checked'; sourceNat: string; acl: Decision | 'unset' }
  | { type: 'host.selected'; source: string; prefix: number; destination: string; onLink: boolean; nextHop: string }
  | { type: 'arp.miss' | 'ndp.miss'; interface: string; ip: string }
  | ({ type: 'arp.request' } & Exchange['request'])
  | ({ type: 'arp.reply' } & Exchange['reply'])
  | ({ type: 'arp.learned' | 'arp.hit' | 'ndp.hit' } & DisplayBinding);

export type ForwardEvent = Readonly<Observation & { observer: string }>;

/** T042 applies eligibility, suppression and return routing. Always quote the
 * received image, including its original limit, even when the drop followed NAT. */
export interface IcmpCandidate {
  readonly family: RibFamily;
  readonly reason: 'ttl-expired' | 'hop-limit-exceeded' | 'fragmentation-needed-df' | 'packet-too-big' | 'no-route';
  readonly original: Uint8Array;
  readonly admission: Admission;
  readonly mtuBytes: number | null;
}

interface Inspections {
  received?: Packet;
  admission?: Admission;
  selection?: FibSelection;
  hop?: Hop;
  expired?: Ipv4HeaderView | Ipv6HeaderView;
  decremented?: Packet;
}

function invalid(reason: string) {
  return { outcome: 'authoring-error', reason, recoverable: true,
    events: [{ type: 'fixture.refused', reason, recoverable: true }] } as const;
}

function trace(input: ForwardContext) {
  const events: ForwardEvent[] = [];
  const views: Inspections = {};
  function emit(event: Observation) {
    events.push({ ...event, observer: input.observer });
  }
  function drop(reason: string, icmp: IcmpCandidate | null = null, cache = input.cache) {
    return { ...views, outcome: 'drop', reason, events, icmp, cache: cache.map(row => ({ ...row })) } as const;
  }
  function discard(reason: string, candidate?: IcmpCandidate['reason'], mtuBytes: number | null = null) {
    const { family } = input.router;
    emit({ type: family === 'ipv4' ? 'ipv4.discarded' : 'ipv6.discarded', reason });
    return drop(reason, candidate && views.admission && views.received
      ? { reason: candidate, family, original: views.received.bytes, admission: views.admission, mtuBytes } : null);
  }
  return { input, events, views, emit, drop, discard };
}
type Trace = ReturnType<typeof trace>;

/** Steps 1–5. A corrupted header can break the Foundry view itself. Compare
 * the raw FCS first, then filter the MAC before any IP interpretation. */
function receive(input: ForwardInput, state: Trace) {
  const { frame, router, ingress, declaredIpBytes } = input;
  const { emit, drop } = state;
  const link = router.interfaces?.[ingress];
  if (!link || (link.link !== 'up' && link.link !== 'down')) return invalid('invalid-ingress');
  if (link.link === 'down') {
    emit({ type: 'physical.discarded', interface: ingress, reason: 'link-down' });
    return drop('link-down');
  }
  const receipt = checkFrameLink(frame, link);
  if (receipt.outcome === 'authoring-error') return invalid(receipt.reason);
  emit({ type: 'physical.received', interface: ingress, link: link.link, octets: frame.length });
  if (receipt.outcome === 'drop' && receipt.reason === 'bad-fcs') {
    const { reason, supplied, computed } = receipt;
    emit({ type: 'ethernet.discarded', reason, supplied, computed });
    return drop(reason);
  }
  const { fcs, fieldHex: etherType } = receipt;
  emit({ type: 'ethernet.verified', fcs, etherType });
  if (receipt.outcome === 'drop') {
    const { reason, destinationMac, interfaceMac } = receipt;
    emit({ type: 'ethernet.discarded', reason, destinationMac, interfaceMac });
    return drop(reason);
  }
  const admission = receipt.admission!;
  state.views.admission = admission;
  emit({ type: 'ethernet.accepted', destinationMac: receipt.dst, reason: admission });
  const v4 = router.family === 'ipv4';
  if (etherType !== (v4 ? '0800' : '86dd')) return invalid('incompatible-ether-type');

  // Keep Spec002's strict UDP profile intact. Other transit images use their
  // IP length fields, never trailing Ethernet padding, to bound the read.
  const view = v4 ? receiveEthernetFrame(frame, 'included') : null;
  const field = view?.kind === 'reception' ? view.frame.fields.find(row => row.id === 'ipv4') : null;
  const headerBytes = field?.offset ?? 14;
  const body = frame.subarray(headerBytes, -4);
  const data = new DataView(body.buffer, body.byteOffset, body.length);
  const length = field?.frameOctets ?? (v4 ? data.getUint16(2) : 40 + data.getUint16(4));
  if (body.length > Math.max(46, length)) return invalid('declared-ip-length-conflicts-with-header');
  const bytes = body.subarray(0, length);
  emit({ type: 'ethernet.removed', headerBytes, paddingBytes: body.length - bytes.length, fcsBytes: 4, totalIpBytes: bytes.length });
  if (declaredIpBytes !== undefined && declaredIpBytes !== length) return invalid('declared-ip-length-conflicts-with-header');
  const packet = input.requires ? readPosternLetter(bytes, declaredIpBytes ?? length)
    : v4 ? readIpv4Packet(bytes, 'wire') : readIpv6Packet(bytes, 'wire');
  if (packet.outcome === 'authoring-error') return invalid(packet.reason);
  if (packet.outcome === 'drop') {
    const { reason } = packet;
    emit({ type: v4 ? 'ipv4.discarded' : 'ipv6.discarded', reason,
      ...('supplied' in packet && { supplied: packet.supplied, computed: packet.computed }) });
    return drop(reason);
  }
  if (input.requires) {
    const capture = posternCapture();
    if (view?.kind !== 'reception' || frame.length !== capture.length || frame.some((byte, i) => byte !== capture[i])) {
      return invalid('wrong-c12-frame');
    }
  }
  const { header } = packet;
  if ('ttl' in header) {
    const { source, destination, ttl, protocol } = header;
    emit({ type: 'ipv4.validated', packetBytes: bytes.length, source, destination, ttl, protocol });
  } else emit({ type: 'ipv6.validated', ...header });
  if (!link.vrf || link.vrf !== router.vrf) return invalid('invalid-ingress-vrf');
  emit({ type: 'vrf.selected', interface: ingress, family: router.family, vrf: link.vrf });
  return packet;
}

/** Address-only seam for the IPv4 zero-checksum UDP exhibit. Other transports
 * need their own checksum/port rewrite before they can enter a NAT lesson. */
function translate(packet: Packet, side: 'source' | 'destination', address: string) {
  const { header, payload } = packet;
  if (!('ttl' in header) || header.protocol !== 17 || header.fragmentOffset || header.flags & 1
    || payload.length < 8 || payload[6] || payload[7]) return invalid('unsupported-translation');
  return buildIpv4Packet({ ...header, [side]: address, payload });
}

function decrement({ bytes, header }: Packet, emit: Trace['emit']) {
  if ('ttl' in header) {
    const changed = decrementIpv4Ttl(bytes);
    if (changed.outcome === 'authoring-error') return changed;
    const after = changed.outcome === 'drop' ? changed.expired : changed;
    emit({ type: 'ttl.decremented', before: header.ttl, after: after.header.ttl });
    emit({ type: 'checksum.updated', before: header.checksum, after: after.header.checksum });
    return changed;
  }
  const changed = decrementIpv6HopLimit(bytes);
  if (changed.outcome === 'authoring-error') return changed;
  const after = changed.outcome === 'drop' ? changed.expired : changed;
  emit({ type: 'hop.decremented', before: header.hopLimit, after: after.header.hopLimit });
  return changed;
}

/** Step 12 stops at a complete rewrite instruction. A frame has not yet been sent. */
function resolve(state: Trace, selection: FibSelection, hop: Hop, packets: readonly Packet[]) {
  const { events, emit, views } = state;
  const { router, cache, atMs, entryLifetimeMs } = state.input;
  const result = resolveAdjacency(router, selection, cache, atMs, entryLifetimeMs);
  if (result.outcome === 'authoring-error') return invalid(result.reason);
  if (result.outcome === 'miss') {
    emit({ type: 'ndp.miss', interface: hop.interface, ip: hop.immediate });
    return { ...views, outcome: 'pending', reason: 'ndp-required', selection, hop, packets, events, cache: result.cache } as const;
  }
  if ('request' in result) {
    emit({ type: 'arp.miss', interface: hop.interface, ip: hop.immediate });
    emit({ type: 'arp.request', ...result.request });
  }
  if (result.outcome === 'unresolved') {
    return state.drop(result.reason, null, 'cache' in result ? result.cache : cache);
  }
  if (result.outcome === 'learned') emit({ type: 'arp.reply', ...result.reply });
  const { family, vrf: _vrf, ...binding } = result.binding;
  emit({ type: result.outcome === 'learned' ? 'arp.learned' : family === 'ipv4' ? 'arp.hit' : 'ndp.hit', ...binding });
  return { ...views, outcome: 'ready', selection, hop, packets, rewrite: result.rewrite, events, cache: result.cache } as const;
}

/** Steps 6–12 for transit. A host or ICMP origin selects its own route and
 * resolves a peer independently, without paying a router hop on origination. */
function route(state: Trace, received: Packet, transit?: ForwardInput) {
  const { router } = state.input;
  const { family, vrf } = router;
  const { emit, views, discard } = state;
  views.received = received;
  let current = received;
  const policy = transit?.policy ?? {};
  if (transit) {
    const { ingressAcl: acl = 'unset', urpf = 'off', destinationNat } = policy;
    emit({ type: 'ingress.checked', acl, urpf: acl === 'deny' ? 'off' : urpf,
      destinationNat: acl === 'deny' || urpf === 'deny' ? 'off' : destinationNat ?? 'off' });
    if (acl === 'deny') return discard('ingress-acl-denied');
    if (urpf === 'deny') return discard('urpf-denied');
    if (destinationNat !== undefined) {
      const translated = translate(current, 'destination', destinationNat);
      if (translated.outcome !== 'accepted') return invalid(translated.reason);
      current = translated;
    }
  }
  const rib = settleRib(router);
  if (rib.outcome !== 'accepted') return invalid(rib.reason);
  const { source, destination } = current.header;
  const target = policy.pbrNextHop ?? destination;
  const selection = selectFib(deriveFib(rib), { source, destination: target }, router.pairs);
  if (selection.outcome === 'authoring-error') return invalid(selection.reason);
  if (selection.outcome === 'no-match') return discard('no-route', 'no-route');
  views.selection = selection;
  if (transit) emit({ type: 'fib.selected', family, vrf, destination, prefix: selection.prefix,
    nextHop: selection.entry.nextHop ?? selection.immediate, pbr: policy.pbrNextHop ?? 'off' });
  const hop = traceNextHop(router, selection);
  if (hop.outcome === 'authoring-error') return invalid(hop.reason);
  if (hop.outcome === 'unresolved') return discard(hop.reason);
  if (transit?.requires && (hop.interface === transit.ingress || selection.entry.mode !== 'forward'
    || hop.immediate === destination || hop.immediate === source)) return invalid('no-route-for-claimed-departure');
  views.hop = hop;
  if (transit) {
    emit({ type: 'route.resolved', connected: hop.connected, interface: hop.interface, nextHop: hop.immediate });
    const changed = decrement(current, emit);
    if (changed.outcome === 'authoring-error') return invalid(changed.reason);
    if (changed.outcome === 'drop') {
      views.expired = changed.expired;
      return discard(changed.reason, changed.reason);
    }
    current = changed;
    views.decremented = current;
  } else {
    if (source !== hop.local) return invalid('invalid-origin-source');
    emit({ type: 'host.selected', source, destination, prefix: Number(hop.connected.split('/')[1]),
      onLink: selection.entry.mode === 'attached', nextHop: hop.immediate });
  }

  const mtuBytes = router.interfaces[hop.interface]!.mtuBytes;
  if (!Number.isInteger(mtuBytes) || mtuBytes < (family === 'ipv4' ? 68 : 1280) || mtuBytes > 1500) {
    return invalid('invalid-egress-mtu');
  }
  const packetBytes = current.bytes.length;
  let packets: readonly Packet[] = [current];
  if (packetBytes > mtuBytes) {
    if (!transit) return discard('origin-exceeds-mtu');
    const result = family === 'ipv6' ? { outcome: 'drop', reason: 'packet-too-big' } as const
      : fragmentIpv4Packet(current.bytes, mtuBytes);
    if (result.outcome === 'authoring-error') return invalid(result.reason);
    if (result.outcome === 'drop') {
      emit({ type: 'mtu.checked', packetBytes, mtuBytes, result: result.reason });
      return discard(result.reason, result.reason, mtuBytes);
    }
    packets = result.packets;
  }
  if (transit) {
    emit({ type: 'mtu.checked', packetBytes, mtuBytes, result: packets.length > 1 ? 'fragmented' : 'fits' });
    if (policy.sourceNat !== undefined) {
      if (packets.length > 1) return invalid('unsupported-translation');
      const translated = translate(current, 'source', policy.sourceNat);
      if (translated.outcome !== 'accepted') return invalid(translated.reason);
      packets = [translated];
    }
    emit({ type: 'egress.checked', sourceNat: policy.sourceNat ?? 'off', acl: policy.egressAcl ?? 'unset' });
    if (policy.egressAcl === 'deny') return discard('egress-acl-denied');
  }
  return resolve(state, selection, hop, packets);
}

function validContext(input: ForwardContext) {
  return typeof input?.observer === 'string' && !!input.observer.trim()
    && (input.router?.family === 'ipv4' || input.router?.family === 'ipv6')
    && Number.isSafeInteger(input.atMs) && input.atMs >= 0 && Array.isArray(input.cache);
}

function validPolicy(policy: ForwardPolicy, family: RibFamily) {
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) return false;
  if (Object.getPrototypeOf(policy) !== Object.prototype && Object.getPrototypeOf(policy) !== null) return false;
  return Object.entries(policy).every(([key, value]) => {
    if (key === 'ingressAcl' || key === 'urpf' || key === 'egressAcl') return value === 'permit' || value === 'deny';
    if (key === 'pbrNextHop' && family === 'ipv6') return parseIpv6Address(value, 'author').outcome === 'accepted';
    return family === 'ipv4' && ['destinationNat', 'sourceNat', 'pbrNextHop'].includes(key)
      && parseIpv4Address(value, 'author').outcome === 'accepted';
  });
}

export function forwardPacket(input: ForwardInput) {
  if (!validContext(input) || (input.requires !== undefined && input.requires !== 'C12-successful-hop')) {
    return invalid('invalid-forwarding-input');
  }
  const { policy = {} } = input;
  if (!validPolicy(policy, input.router.family)) return invalid('invalid-policy');
  if (input.requires && Object.keys(policy).length) return invalid('invalid-c12-policy');
  const state = trace(input);
  const packet = receive(input, state);
  const result = packet.outcome === 'accepted' ? route(state, packet, input) : packet;
  if (input.requires && result.outcome === 'drop') {
    return invalid(result.reason === 'no-route' ? 'no-route-for-claimed-departure' : result.reason);
  }
  return result;
}

export type ForwardResult = ReturnType<typeof forwardPacket>;

export function originatePacket(input: ForwardContext & { readonly packet: Uint8Array }) {
  if (!validContext(input)) return invalid('invalid-forwarding-input');
  const packet = input.router.family === 'ipv4' ? readIpv4Packet(input.packet) : readIpv6Packet(input.packet);
  return packet.outcome === 'accepted' ? route(trace(input), packet) : invalid(packet.reason);
}
