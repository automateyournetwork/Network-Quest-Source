// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { forwardPacket, type ForwardContext, type IcmpCandidate } from './forwarding.ts';
import { composeForwardFrames, type NetworkFrame } from './frame.ts';
import { inspectIcmpReply, respondIcmp, type IcmpResult, type LocalIcmpInput } from './icmp.ts';
import type { RibFamily } from './rib.ts';
import { same, waitMs, type Finding, type LetterObservation, type LetterStart, type TraceConfiguration,
  type TraceStart, type WireSample, type WireStart } from './trace-model.ts';
import { hex, home, letterPacket, originate, probePacket, receive, station, wirePacket } from './trace-wire.ts';

type Message = Extract<IcmpResult, { outcome: 'sent' }>['message'];
export type TraceRow = Readonly<{ limit: number } & (
  | { response: string; typeCode: Message['typeCode']; rttMs: number }
  | { response: '*'; waitMs: number }
)>;
type Neighbor = Readonly<{ ip: string; mac: string; state: 'resolved'; method: 'ARP' | 'NDP' }>;
type Decrement = { before: number; after: number };
export type TraceEvent = Readonly<{ ms: number; observer: string } & (
  | { type: 'probe.sent' | 'probe.local'; packet: string; limit: number; reason?: string }
  | ({ type: 'probe.expired'; packet: string; onwardResolution: false; reason: 'limit-exhausted' } & Decrement)
  | ({ type: 'probe.forwarded'; received: string; packet: string } & Decrement)
  | { type: 'probe.denied' | 'letter.denied'; packet: string; rule: 'closed-pass'; stage: 'ingress-acl' }
  | { type: 'probe.timeout'; sent: string; reason: 'no-matching-reply' }
  | { type: 'reply.filtered'; packet: string; reason: string }
  | { type: 'reply.discarded' | 'error.suppressed'; reason: string; typeCode?: Message['typeCode'] }
  | ({ type: 'icmp.sent'; packet: string; invoking: string } & Message)
  | { type: 'reply.forwarded' | 'letter.forwarded'; packet: string; received: string }
  | { type: 'reply.received' | 'reply.sent' | 'letter.sent'; packet: string }
  | { type: 'card.shown'; vrf: 'Atlas'; family: RibFamily; command: 'traceroute'; rows: readonly TraceRow[] }
  | { type: 'rule.record'; rule: 'closed-pass'; denies: number; probes: readonly number[] }
  | { type: 'lead.observed'; tag: 'layer4-question'; finding: 'closed-udp-probe-port'; port: number; layer3Credit: 0 }
  | ({ type: 'neighbor.used' } & Neighbor)
  | { type: 'letter.received'; packet: string; dataHex: string; port: number }
  | { type: 'letter.timeout'; reason: 'no-return-observation' }
  | { type: 'packet.sent'; packet: string; bytes: number }
  | ({ type: 'limit.decremented'; packet: string } & Decrement)
  | { type: 'packet.discarded'; packet: string; stage: 'egress-mtu' | 'lookup'; reason: string }
  | { type: 'link.sent'; packet: string; bytes: number; link: string }
  | { type: 'prediction.checked'; actual: Finding | LetterObservation; correct: boolean; retry: boolean }
)>;

export type Candle = Readonly<Decrement & { ms: number; limit: number; observer: string; field: 'TTL' | 'Hop Limit' }>;

type Sender = 'H' | 'G' | 'L';
type Capture = {
  family: RibFamily; mode: TraceConfiguration; missing: boolean;
  events: TraceEvent[]; packets: Record<string,string>;
};
function capture(family: RibFamily, mode: TraceConfiguration, missing: boolean): Capture {
  return { family, mode, missing, events: [], packets: {} };
}

// Advance the reply from its own origin, including link and IP acceptance at
// M. Only witnessed forwarding records can identify the reverse routers.
function reverse(run: Capture, sender: Sender, ms: number, packet: string, frame: NetworkFrame,
  observers: readonly string[], invoking?: Uint8Array) {
  const { family, mode, missing, events, packets } = run;
  const routers: string[] = [];
  let prev: keyof typeof home = sender;
  while (prev !== 'G') {
    const observer: 'L' | 'R' | 'G' = home[prev];
    const ingress: string = observer + prev;
    const context = station(family, observer, ++ms, missing);
    const deny = mode === 'filtered' && ingress === 'RL' && frame.payload[9] === 1 &&
      frame.payload[20] === 11 && frame.payload[21] === 0;
    const result = composeForwardFrames(forwardPacket({ ...context, ingress, frame: frame.bytes,
      ...deny && { policy: { ingressAcl: 'deny' } } }));
    if (result.outcome === 'drop' && result.reason === 'ingress-acl-denied') {
      events.push({ ms, observer, type: 'reply.filtered', packet, reason: 'quiet-ridge.time-exceeded' });
      return null;
    }
    if (result.outcome === 'drop' && result.reason === 'no-route' && missing && observer === 'L') {
      // The failing letter trial has no witness here. Never infer a cause from a timeout.
      if (observers.includes(observer)) events.push({ ms, observer, type: 'reply.discarded', reason: result.reason });
      return null;
    }
    if (result.outcome !== 'sent') throw Error(result.reason);
    const received = packet;
    frame = result.frames[0]!;
    packet += '.' + observer;
    if (observers.includes(observer)) {
      routers.push(observer);
      packets[packet] = hex(frame.payload);
      events.push({ ms, observer, type: 'reply.forwarded', received, packet });
    }
    prev = observer;
  }
  const arrived = receive(station(family, 'M', ++ms, missing), 'MG', frame);
  let message: Message | null = null;
  if (invoking) {
    const match = inspectIcmpReply(invoking, arrived.bytes);
    if (match.outcome !== 'accepted') return null;
    message = match.message;
  } else {
    // UDP ports, data, checksum and both endpoints identify this authored response.
    const record = letterPacket(family, true);
    const offset = family === 'ipv4' ? 12 : 8;
    const protocol = 'ttl' in arrived.header ? arrived.header.protocol : arrived.header.nextHeader;
    if (protocol !== 17 || hex(arrived.bytes.subarray(offset)) !== hex(record.subarray(offset))) return null;
  }
  packets[packet] = hex(arrived.bytes);
  events.push({ ms, observer: 'M', type: 'reply.received', packet });
  return { ms, message, routers };
}

function answer(run: Capture, observer: Sender, context: ForwardContext, sent: string, invoking: string,
  cause: IcmpCandidate | LocalIcmpInput) {
  const ms = context.atMs;
  const source = context.router.interfaces[observer + home[observer]]!.address;
  const reply = respondIcmp(context, cause, { source, limit: 64,
    errorBudget: run.mode === 'limited' && observer === 'L' && ms < 60 ? 0 : 1,
    ...run.family === 'ipv4' && { identification: 8192 + ms, tos: observer === 'H' ? 0 : 192 } });
  if (reply.outcome === 'suppressed') {
    run.events.push(...reply.events);
    return null;
  }
  if (reply.outcome === 'drop' && run.missing && reply.reason === 'no-route') {
    run.events.push({ type: 'reply.discarded', ms, observer, reason: reply.reason });
    return null;
  }
  if (reply.outcome !== 'sent') throw Error(reply.reason);
  const packet = sent + '.reply';
  run.packets[packet] = hex(reply.packet.bytes);
  run.events.push({ ms, observer, type: 'icmp.sent', packet, invoking, ...reply.message });
  return reverse(run, observer, ms, packet, reply.frame, ['L','R','G'], cause.original);
}

// The ACL is evaluated on ingress before TTL or Hop Limit. An expiry
// quotes the received datagram and never consumes an onward adjacency.
function outward(run: Capture, sent: string, ms: number, bytes: Uint8Array, limit?: number) {
  const { family, missing, packets, events } = run;
  let packet = sent;
  let frame = originate(family, 'M', ms, bytes);
  packets[sent] = hex(frame.payload);
  events.push(limit === undefined ? { ms, observer: 'M', type: 'letter.sent', packet }
    : { ms, observer: 'M', type: 'probe.sent', packet, limit });
  let lastNeighbor: Neighbor | null = null;
  for (const observer of ['G','L'] as const) {
    const context = station(family, observer, ++ms, missing);
    const ingress = observer === 'G' ? 'GM' : 'LG';
    const deny = run.mode === 'drop' && observer === 'L' && frame.payload[9] === 17;
    const result = composeForwardFrames(forwardPacket({ ...context, ingress, frame: frame.bytes,
      ...deny && { policy: { ingressAcl: 'deny' } } }));
    if (result.outcome === 'drop' && result.reason === 'ingress-acl-denied') {
      events.push({ ms, observer, type: limit === undefined ? 'letter.denied' : 'probe.denied',
        packet, rule: 'closed-pass', stage: 'ingress-acl' });
      return { kind: 'denied' } as const;
    }
    if (result.outcome !== 'sent' && result.outcome !== 'drop') throw Error(result.reason);
    const tick = result.events.find(e => e.type === 'ttl.decremented' || e.type === 'hop.decremented');
    if (!tick || !('before' in tick) || typeof tick.before !== 'number') throw Error('missing-candle');
    const before = tick.before, after = Number(tick.after);
    if (result.outcome === 'drop') {
      if (after !== 0 || !result.icmp || limit === undefined) throw Error(result.reason);
      events.push({ ms, observer, type: 'probe.expired', packet, before, after, onwardResolution: false, reason: 'limit-exhausted' });
      return { kind: 'expired', reply: answer(run, observer, context, sent, packet, result.icmp) } as const;
    }
    const received = packet;
    packet += '.' + observer;
    frame = result.frames[0]!;
    packets[packet] = hex(frame.payload);
    if (limit !== undefined) events.push({ ms, observer, type: 'probe.forwarded', received, packet, before, after });
    else {
      if (observer === 'L') {
        const binding = result.events.find(e => e.type === 'arp.hit' || e.type === 'ndp.hit');
        if (!binding || !('mac' in binding)) throw Error('missing-harbor-binding');
        lastNeighbor = { ip: binding.ip, mac: binding.mac, state: 'resolved', method: binding.type === 'arp.hit' ? 'ARP' : 'NDP' };
        events.push({ ms, observer, type: 'neighbor.used', ...lastNeighbor });
      }
      events.push({ ms, observer, type: 'letter.forwarded', received, packet });
    }
  }
  const context = station(family, 'H', ++ms, missing);
  const local = receive(context, 'HL', frame);
  const port = new DataView(local.payload.buffer, local.payload.byteOffset).getUint16(2);
  if (limit === undefined) {
    const dataHex = hex(local.payload.subarray(8));
    if (port !== 40001 || dataHex !== '4e51') throw Error('wrong-letter');
    events.push({ ms, observer: 'H', type: 'letter.received', packet, dataHex, port });
    return { kind: 'delivered', ms, lastNeighbor } as const;
  }
  const remaining = 'ttl' in local.header ? local.header.ttl : local.header.hopLimit;
  const protocol = 'ttl' in local.header ? local.header.protocol : local.header.nextHeader;
  events.push({ ms, observer: 'H', type: 'probe.local', packet, limit: remaining,
    reason: protocol === 17 ? 'no-udp-listener-' + port : 'echo-request' });
  const cause = { family, reason: 'local', admission: 'own-unicast', original: local.bytes, udpOpen: [40001] } as const;
  return { kind: 'terminal', port, reply: answer(run, 'H', context, sent, packet, cause) } as const;
}

export function traceProbes(family: RibFamily, start: TraceStart, missing = false) {
  const { configuration, style, probes, criterion } = start;
  const run = capture(family, configuration, missing);
  const { events, packets } = run;
  const rows: TraceRow[] = [], candles: Candle[] = [], denied: number[] = [];
  let ms = 0, port = 0, destinationAnswered = false;
  for (const probe of probes) {
    const { limit, packet } = probe;
    const index = events.length;
    const flight = outward(run, packet, probe.ms, probePacket(family, style, limit), limit);
    if (flight.kind === 'denied') denied.push(limit);
    for (const event of events.slice(index)) {
      if (event.type !== 'probe.forwarded' && event.type !== 'probe.expired') continue;
      const { ms, observer, before, after } = event;
      candles.push({ ms, observer, limit, before, after, field: family === 'ipv4' ? 'TTL' : 'Hop Limit' });
    }
    const seen = 'reply' in flight ? flight.reply : null;
    if (seen?.message && seen.ms - probe.ms <= waitMs) {
      ms = seen.ms;
      const { source, typeCode } = seen.message;
      rows.push({ limit, response: source, typeCode, rttMs: ms - probe.ms });
      if (source === criterion.fromIp && same(typeCode, criterion.typeCode)) {
        destinationAnswered = true;
        if (flight.kind === 'terminal') port = flight.port;
        break;
      }
    } else {
      ms = probe.ms + waitMs;
      rows.push({ limit, response: '*', waitMs });
      events.push({ ms, observer: 'M', type: 'probe.timeout', sent: packet, reason: 'no-matching-reply' });
    }
  }
  events.push({ ms, observer: 'M', type: 'card.shown', vrf: 'Atlas', family, command: 'traceroute', rows });
  if (denied.length) events.push({ ms, observer: 'L', type: 'rule.record', rule: 'closed-pass', denies: denied.length, probes: denied });
  const second = rows[1];
  const finding: Finding = { destinationAnswered,
    hopTwo: denied.includes(2) ? 'confirmed-probe-drop' : second && 'typeCode' in second &&
      same(second.typeCode, [family === 'ipv4' ? 11 : 3,0]) ? 'time-exceeded' : 'insufficient-evidence',
    ending: !destinationAnswered ? 'none' : style === 'udp' ? 'port-unreachable' : 'echo-reply' };
  const lead = finding.ending === 'port-unreachable' ? 'layer4-question' : null;
  if (lead) events.push({ ms, observer: 'Quartermaster', type: 'lead.observed', tag: lead,
    finding: 'closed-udp-probe-port', port, layer3Credit: 0 });
  return { events, packets, sourceTrace: rows, finding, candles, lead, ms };
}

export function sendLetter(family: RibFamily, start: LetterStart, mode: TraceConfiguration = 'clear') {
  const { sent, replyRecord, reverseObservers, configuration } = start;
  const run = capture(family, mode, configuration === 'missing');
  const { events, packets } = run;
  const trip = outward(run, sent, 0, letterPacket(family, false));
  const forward = trip.kind === 'delivered';
  let observed = null;
  if (forward) {
    const frame = originate(family, 'H', trip.ms, letterPacket(family, true));
    packets[replyRecord] = hex(frame.payload);
    events.push({ ms: trip.ms, observer: 'H', type: 'reply.sent', packet: replyRecord });
    observed = reverse(run, 'H', trip.ms, replyRecord, frame, reverseObservers);
  }
  const replyAtSource = observed !== null && observed.ms <= waitMs;
  const ms = replyAtSource ? observed!.ms : waitMs;
  if (!replyAtSource) events.push({ ms, observer: 'M', type: 'letter.timeout', reason: 'no-return-observation' });
  const observations: LetterObservation = { forward, replyAtSource,
    observedReverseRouters: observed?.routers.length ? observed.routers : null };
  return { events, packets, observations, ms, lastNeighbor: forward ? trip.lastNeighbor : null };
}

export function inspectWire(family: RibFamily, start: WireStart, sample: WireSample) {
  const run = capture(family, 'clear', false);
  const { events, packets } = run;
  const { packet: sent, ingress, linkMtuBytes } = start;
  const frame = originate(family, 'M', 0, wirePacket(family, sample, linkMtuBytes));
  packets[sent] = hex(frame.payload);
  events.push({ ms: 0, observer: 'M', type: 'packet.sent', packet: sent, bytes: frame.payload.length });
  const context = station(family, 'G', 1, false, start);
  const result = forwardPacket({ ...context, ingress, frame: frame.bytes });
  if (result.outcome !== 'ready' && result.outcome !== 'drop') throw Error(result.reason);
  const at = { ms: 1, observer: 'G' };
  let packet = sent;
  if (result.decremented) {
    packet += '.G';
    packets[packet] = hex(result.decremented.bytes);
    const { header } = result.decremented;
    const after = 'ttl' in header ? header.ttl : header.hopLimit;
    events.push({ ...at, type: 'limit.decremented', packet, before: after + 1, after });
  }
  if (result.outcome === 'ready') {
    const departure = composeForwardFrames(result);
    if (departure.outcome !== 'sent') throw Error(departure.reason);
    events.push({ ...at, type: 'link.sent', packet, bytes: departure.frames[0]!.payload.length, link: result.hop.interface });
    return { events, packets, forwarded: true, sourceIcmp: null, reason: null };
  }
  const { reason, icmp } = result;
  if (!icmp) throw Error(reason);
  events.push({ ...at, type: 'packet.discarded', reason, packet, stage: result.decremented ? 'egress-mtu' : 'lookup' });
  const seen = answer(run, 'G', context, sent, sent, icmp);
  return { events, packets, forwarded: false, sourceIcmp: seen?.message?.typeCode ?? null, reason };
}

// X7's Atlas card uses one ordinary Echo, separate from the TTL probes.
// Keep the real ingress, re-encapsulation and matched reply at M.
export function capturePing(bytes:Uint8Array) {
  const run=capture('ipv4','clear',false);
  const flight=outward(run,'ping4',0,bytes,64);
  if(flight.kind!=='terminal' || !flight.reply?.message || flight.reply.message.typeCode[0]!==0) return null;
  return {events:run.events,packets:run.packets,rttMs:flight.reply.ms};
}
