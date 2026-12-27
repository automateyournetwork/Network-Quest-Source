// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { inspectNeighborCache, type NeighborBinding } from './adjacency.ts';
import { deriveFib, selectFib, type FibSelection, type FibTable } from './fib.ts';
import { forwardPacket, originatePacket, type ForwardContext, type ForwardEvent, type ForwardInput } from './forwarding.ts';
import { buildArpFrame, composeForwardFrames, inspectNetworkFrame, type DepartureEvent, type NetworkFrame } from './frame.ts';
import { respondIcmp, type IcmpPolicy, type IcmpResult } from './icmp.ts';
import { buildIpv4Packet, ipv4FieldOrder, type Ipv4HeaderView } from './ipv4-header.ts';
import { ipv6FieldOrder, type Ipv6HeaderView } from './ipv6-header.ts';
import { settleRib, type RibFamily, type SettledRib } from './rib.ts';

interface Context {
  readonly room: `spec007:W${number}`;
  readonly profile: string;
  readonly configuration: string;
  readonly attempt: number;
}

export type TranscriptInput = Context & {
  /** The caller identifies this send within its attempt. */
  readonly id: string;
  /** With no response profile, observation stops at the transit result. */
  readonly icmp?: IcmpPolicy;
} & (ForwardInput | (ForwardContext & { readonly packet: Uint8Array }));

type Response = Exclude<IcmpResult, { outcome: 'authoring-error' }>;
export type TranscriptEvent = ForwardEvent | DepartureEvent | Response['events'][number];

export interface TranscriptTables {
  readonly rib: SettledRib;
  readonly fib: FibTable;
  readonly cache: readonly NeighborBinding[];
}

export interface TranscriptState {
  readonly status: 'active' | 'sent' | 'drop' | 'pending' | 'suppressed';
  readonly reason: string | null;
  readonly packet: TranscriptPacket | null;
  readonly frame: TranscriptFrame | null;
  readonly tables: TranscriptTables | null;
  readonly selection: FibSelection | null;
}

export interface TranscriptStep extends Context {
  readonly id: `${string}#${number}`;
  readonly index: number;
  readonly observer: string;
  readonly family: RibFamily;
  readonly vrf: string;
  readonly atMs: number;
  readonly leg: 'forward' | 'reply';
  readonly event: TranscriptEvent;
  readonly before: TranscriptState;
  readonly after: TranscriptState;
  /** A received or transmitted capture. ARP never replaces the data packet. */
  readonly wire: TranscriptFrame | null;
  /** A place for the W01 interaction. The domain does not perform it. */
  readonly slotAfter: 'seal.refused' | null;
}

export interface Transcript {
  readonly outcome: 'recorded';
  readonly id: string;
  readonly steps: readonly TranscriptStep[];
}

function invalid(reason: string) {
  return { outcome: 'authoring-error', reason, recoverable: true,
    events: [{ type: 'fixture.refused', reason, recoverable: true }] } as const;
}

const validId = (id: unknown) => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/.test(id);

// Every node belongs to this recording. Convert typed arrays before freezing,
// since a read-only typed array can still be changed through its backing buffer.
function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const part of Object.values(value)) freeze(part);
    Object.freeze(value);
  }
  return value;
}

function frameImage({ src, dst, protocol, bytes, fields, etherType, paddingBytes, fcs, payload }: NetworkFrame) {
  return { src, dst, protocol, bytes: [...bytes], fields, etherType, paddingBytes, fcs, payload: [...payload] } as const;
}

export type TranscriptFrame = ReturnType<typeof frameImage> | {
  readonly protocol: null;
  readonly bytes: readonly number[];
  readonly fields: readonly [];
};

function orderedFields<T, K extends keyof T>(header: T, order: readonly K[]): readonly { readonly id: K; readonly value: T[K] }[] {
  return order.map(id => ({ id, value: header[id] }));
}

function packetImage(view: Ipv4HeaderView | Ipv6HeaderView, bytes: ArrayLike<number>) {
  const image: readonly number[] = Array.from(bytes);
  const payload: readonly number[] = image.slice('chain' in view ? 40 : 20);
  if ('chain' in view) {
    const { header, chain, fragment, terminalProtocol, upperLayerOffset, headerHex } = view;
    const fields = orderedFields(header, ipv6FieldOrder);
    return { family: 'ipv6', header, fields, headerHex, chain, fragment, terminalProtocol, upperLayerOffset,
      bytes: image, payload } as const;
  }
  const { header, headerHex } = view;
  const fields = orderedFields(header, ipv4FieldOrder);
  return { family: 'ipv4', header, fields, headerHex, bytes: image, payload } as const;
}

export type TranscriptPacket = ReturnType<typeof packetImage>;

/** Show the internal limit change separately from the checksum update.
 * The zero-limit view is inspectable but can never be sent. */
function changedPacket(previous: TranscriptPacket, changed: Ipv4HeaderView | Ipv6HeaderView, updatingTtl: boolean) {
  const bytes = [...previous.bytes];
  if ('chain' in changed) {
    bytes[7] = changed.header.hopLimit;
    return packetImage(changed, bytes);
  }
  bytes[8] = changed.header.ttl;
  if (updatingTtl && previous.family === 'ipv4') {
    const header = { ...changed.header, checksum: previous.header.checksum };
    const headerHex = bytes.slice(0, 20).map(byte => byte.toString(16).padStart(2, '0')).join(' ');
    return packetImage({ ...changed, header, headerHex }, bytes);
  }
  const checksum = Number.parseInt(changed.header.checksum, 16);
  bytes[10] = checksum >>> 8;
  bytes[11] = checksum & 255;
  return packetImage(changed, bytes);
}

// Cache inputs may carry authoring metadata. Only the observed binding is public.
function binding({ family, vrf, interface: name, ip, mac, learnedMs, expiresMs }: NeighborBinding): NeighborBinding {
  return { family, vrf, interface: name, ip, mac, learnedMs, expiresMs };
}

/** One finite transit or host send, followed by at most one independent reply.
 * A send never implies receipt. No predictions, credit or player state enter the recording. */
export function recordTranscript(input: TranscriptInput): Transcript | ReturnType<typeof invalid> {
  if (!input || !validId(input.id) || !validId(input.profile) || !validId(input.configuration)
    || !validId(input.observer) || !validId(input.router?.vrf) || !Number.isSafeInteger(input.attempt) || input.attempt < 1
    || typeof input.room !== 'string' || !/^spec007:W(0[1-9]|1[0-9]|2[0-4])$/.test(input.room)) {
    return invalid('invalid-transcript-identity');
  }
  const { id, room, profile, configuration, attempt, atMs, router } = input;
  const { family, vrf } = router;
  const host = 'packet' in input;
  if (host && ('ingress' in input || 'frame' in input || 'policy' in input || 'requires' in input)) {
    return invalid('ambiguous-packet-origin');
  }
  const neighbors = inspectNeighborCache(input.cache, atMs);
  if (neighbors.outcome !== 'accepted') return invalid(neighbors.reason);
  const cache = neighbors.live.map(binding);
  const forward = host ? originatePacket({ ...input, cache }) : forwardPacket({ ...input, cache });
  if (forward.outcome === 'authoring-error') return invalid(forward.reason);
  const departure = composeForwardFrames(forward);
  if (departure.outcome === 'authoring-error') return invalid(departure.reason);
  const response = forward.outcome === 'drop' && forward.icmp && input.icmp !== undefined
    ? respondIcmp({ ...input, cache: forward.cache }, forward.icmp, input.icmp) : null;
  if (response?.outcome === 'authoring-error') return invalid(response.reason);

  const rib = settleRib(router);
  if (rib.outcome !== 'accepted') return invalid(rib.reason);
  const scoped = cache.filter(row => row.family === family && row.vrf === vrf);
  const routes: TranscriptTables = { rib, fib: deriveFib(rib), cache: scoped };
  const steps: TranscriptStep[] = [];
  const initial = host && forward.received ? packetImage(forward.received, forward.received.bytes) : null;
  let state: TranscriptState = { status: 'active', reason: null, packet: initial, frame: null, tables: null, selection: null };
  let frameIndex = 0;
  const events = [...departure.events, ...(response?.events ?? [])];
  for (const [index, event] of events.entries()) {
    const leg = index < departure.events.length ? 'forward' : 'reply';
    const before = state;
    let { packet, frame, tables, selection } = before;
    let wire: TranscriptFrame | null = null;
    switch (event.type) {
      case 'physical.received':
        if (!host) wire = frame = { protocol: null, bytes: [...input.frame], fields: [] };
        break;
      case 'ethernet.verified': {
        if (host) return invalid('unexpected-host-ingress');
        const inspection = inspectNetworkFrame(input.frame);
        // Even a valid FCS can conceal a malformed IP length. Keep the raw capture in that case.
        if (inspection.outcome === 'accepted') frame = frameImage(inspection);
        break;
      }
      case 'ethernet.removed':
        frame = null;
        break;
      case 'ipv4.validated':
      case 'ipv6.validated':
        packet = packetImage(forward.received!, forward.received!.bytes);
        break;
      case 'ingress.checked':
      case 'egress.checked': {
        const address = event.type === 'ingress.checked' ? event.destinationNat : event.sourceNat;
        if (address === 'off' || packet?.family !== 'ipv4') break;
        const side = event.type === 'ingress.checked' ? 'destination' : 'source';
        const changed = buildIpv4Packet({ ...packet.header, [side]: address, payload: Uint8Array.from(packet.payload) });
        if (changed.outcome !== 'accepted') return invalid(changed.reason);
        packet = packetImage(changed, changed.bytes);
        break;
      }
      case 'host.selected':
      case 'fib.selected':
        tables = routes;
        selection = forward.selection!;
        break;
      case 'ttl.decremented':
      case 'checksum.updated':
      case 'hop.decremented':
        packet = changedPacket(packet!, forward.decremented ?? forward.expired!, event.type === 'ttl.decremented');
        break;
      case 'arp.miss':
      case 'ndp.miss':
        tables = { ...routes, cache: scoped.filter(row => row.interface !== event.interface || row.ip !== event.ip) };
        break;
      case 'arp.request':
      case 'arp.reply': {
        const arp = buildArpFrame(event);
        if (arp.outcome !== 'accepted') return invalid(arp.reason);
        wire = frameImage(arp);
        break;
      }
      case 'arp.learned':
        tables = { ...routes, cache: [...tables!.cache, binding({ ...event, family, vrf })] };
        break;
      case 'ethernet.built': {
        if (forward.outcome !== 'ready') return invalid('missing-packet');
        const piece = forward.packets[frameIndex]!;
        packet = packetImage(piece, piece.bytes);
        frame = frameImage(departure.frames[frameIndex++]!);
        break;
      }
      case 'ethernet.sent':
        wire = frame;
        break;
      case 'ipv4.discarded':
      case 'ipv6.discarded':
        if (event.reason === 'no-route') tables = routes;
        break;
      case 'error.suppressed':
      case 'icmp.eligible':
        packet = frame = selection = null;
        break;
      case 'icmp.generated':
        if (response && 'packet' in response) packet = packetImage(response.packet, response.packet.bytes);
        break;
      case 'reply.routed': {
        tables = routes;
        // A failed neighbor lookup does not undo the independently chosen return path.
        const route = selectFib(routes.fib, packet!.header, router.pairs);
        if (route.outcome !== 'selected') return invalid('missing-reply-route');
        selection = route;
        break;
      }
      case 'reply.sent':
        if (response?.outcome === 'sent') wire = frame = frameImage(response.frame);
        break;
    }
    const terminal = index === departure.events.length - 1 ? departure : index === events.length - 1 ? response : null;
    state = { packet, frame, tables, selection, status: terminal?.outcome ?? 'active',
      reason: terminal && 'reason' in terminal ? terminal.reason : null };
    const seal = room === 'spec007:W01' && family === 'ipv4' && event.type === 'egress.checked'
      && event.acl !== 'deny' && selection?.entry.mode === 'forward';
    steps.push({ id: `${id}#${index}`, index, room, profile, configuration, attempt, atMs, observer: event.observer,
      family, vrf, leg, event, before, after: state, wire, slotAfter: seal ? 'seal.refused' : null });
  }
  return freeze({ outcome: 'recorded', id, steps });
}

/** Zero-based inspection never consumes a step or repeats a send. */
export function replayStep(transcript: Transcript, index: number): TranscriptStep | null {
  return Number.isSafeInteger(index) && index >= 0 && index < transcript.steps.length ? transcript.steps[index]! : null;
}
