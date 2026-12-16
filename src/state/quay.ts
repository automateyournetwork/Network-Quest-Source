// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quay from '../../content/spec002/quay-neighbors.json' with { type: 'json' };
import room from '../../content/spec002/rooms/C04.json' with { type: 'json' };
import { resolveQuayDelivery, type NeighborRow, type QuayDelivery } from '../domain/neighbor-resolution';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

export type QuayLetter = keyof typeof room.letters;
export type QuayTrial = keyof typeof room.trials;
type Trace = Extract<ReturnType<typeof resolveQuayDelivery>, { kind: 'neighbor-resolution' }>;
type Phase = 'choose' | 'request' | 'listen' | 'letter' | 'report' | 'filed';
type Hint = CityJournal['assistance'][number];
const { sender } = quay.stations;
const hex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join(' ');

export function quayReading(trace: Trace, index: number, cache: readonly NeighborRow[]): CityObservation {
  const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
  const { bridge, acceptedAt, wire } = trace.trace[index]!;
  const { observerId, stepId, tick, traceIndex, reason, reception } = bridge;
  if (reception?.outcome !== 'accept') throw new Error('Unverified Quay reception');
  const protocol = 'arp' in wire ? {
    operation: wire.arp.operation, senderProtocol: wire.arp.senderProtocol, senderHardware: wire.arp.senderHardware,
    targetProtocol: wire.arp.targetProtocol, targetHardware: wire.arp.targetHardware,
  } : { sourceIp: wire.ip.src, destinationIp: wire.ip.dst, receivedBy: trace.receipt?.observer ?? null };
  return { id: crypto.randomUUID(), roomId, observerId, profileId, caseId, attempt, configurationRevision,
    stepId, tick, traceIndex, result: reason, stale: false, staleReason: null,
    fields: { ingressPortId: bridge.ingressPortId, admitVid: bridge.classifiedVlan?.vid, observedEgress: bridge.egress.map(e => e.portId),
      source: wire.ethernet.src, destination: wire.ethernet.dst, etherType: wire.ethernet.type, ...protocol,
      before: bridge.databaseBefore.rows, after: bridge.databaseAfter.rows,
      suppliedFcsHex: hex(reception.suppliedFcs), computedFcsHex: hex(reception.computedFcs),
      acceptedAt, cache, nextHop: trace.nextHop, letterIp: trace.destinationIp,
    } };
}

/** One press belongs to one visit. Moving the dial never sends a future packet.
 * Only steps the player has exposed enter the shared journal. */
export function createQuayPress(run: CityRun, observations: CityObservation[], active: () => boolean, award: () => void) {
  const history = run.journal.evidence.filter(e => e.profileId === quay.profileId);
  const retained = run.journal.assistance.filter(e => e.roomId === room.id && e.objectiveId === room.objectiveId);
  const hints: Hint[] = [];
  const attempts = new Map<string, number>();
  const slices: CityObservation[] = [];
  let phase: Phase = 'choose';
  let letter: QuayLetter = 'peer', trial: QuayTrial = 'miss', hardware = room.requestHardware[0]!;
  let trace: Trace | undefined;
  let initial: readonly NeighborRow[] = [];
  let cache: readonly NeighborRow[] = [];
  let message = 'Get one local receipt for the peer and one for the gateway.';
  let attempt = run.attempt, reserved = 0;
  // Separate the two presses even when a courier leaves a letter open
  // while practising ordinary gateway delivery on the same visit.
  function reserveCourier(current: number) {
    reserved = Math.max(attempt,current) + 1;
    return reserved;
  }
  let earned = run.completedObjectiveIds.includes(room.objectiveId);
  const seals = new Set(history.flatMap(e => {
    const holder = e.fields['receivedBy'];
    return e.stepId === 'ipv4-letter' && (holder === 'peer' || holder === 'gateway')
      && e.fields['filed'] === holder ? [holder] : [];
  }));
  if (earned) { seals.add('peer'); seals.add('gateway'); }

  function reveal(stepId: string) {
    const step = trace!.trace[slices.length]!;
    if (step.bridge.stepId !== stepId) throw new Error('Inconsistent Quay step');
    cache = [...cache, ...step.cacheWrites];
    const reading = quayReading(trace!, slices.length, cache);
    observations.push(reading);
    slices.push(reading);
  }
  function respond(text: string, next?: Phase) {
    message = text;
    if (next) phase = next;
    return !!next;
  }
  function load(name: QuayLetter, test: QuayTrial, targetHardware: string) {
    if (!active() || phase !== 'choose') return false;
    if (!Object.hasOwn(room.letters, name) || !Object.hasOwn(room.trials, test) || !room.requestHardware.includes(targetHardware))
      return respond('Invalid Quay card. Choose another. No result recorded.');
    const card = room.letters[name];
    const holder = card.decision === 'on-link' ? 'peer' : 'gateway';
    const station = quay.stations[holder];
    const caseId = 'spec002:' + holder + '-' + test;
    // Retests of a given case must never reuse its previous trace coordinates.
    const same = (e: CityObservation) => e.caseId === caseId && e.attempt === attempt;
    const again = history.some(same) || observations.some(e => e.profileId === quay.profileId && same(e)) || attempts.get(caseId) === attempt;
    const round = Math.max(attempt + (again ? 1 : 0),caseId === 'spec002:gateway-miss' && reserved ? reserved + 1 : 0);
    const starting: NeighborRow[] = test === 'hit' ? [{ owner: 'sender', interface: sender.interface, address: station.address,
      mac: station.mac, state: 'usable' }] : [];
    const result = resolveQuayDelivery({ ...card, decision: card.decision as QuayDelivery['decision'], caseId,
      attempt: round, configurationRevision: room.revision, initialCache: starting,
      targetAddressAssigned: test !== 'unanswered', requestTargetHardware: targetHardware });
    if (result.kind === 'authoring-error') return respond(result.reason + ' No result recorded.');
    attempt = round;
    attempts.set(caseId, attempt);
    trace = result;
    initial = cache = starting;
    letter = name; trial = test; hardware = targetHardware;
    if (result.lookup === 'hit') return respond('The sender has a usable mapping. Skip ARP and stamp the data envelope.', 'letter');
    return respond('No usable mapping. Who should hear the request, and whose address should it ask for?', 'request');
  }
  function ask(destination: string, target: string) {
    if (!active() || !trace || phase !== 'request') return false;
    const request = trace.trace[0]!.wire;
    if (!('arp' in request)) return false;
    if (destination !== request.ethernet.dst) return respond('The sender needs a MAC address. Broadcast the question within VLAN 10.');
    if (target !== request.arp.targetProtocol) return respond('Read the supplied next hop. Ask for that local address.');
    reveal('arp-request');
    return respond('The question reached both moorings. Check for a reply before stamping.', 'listen');
  }
  function listen() {
    if (!active() || !trace || phase !== 'listen') return false;
    if (trace.result === 'unresolved-at-timeout') return respond('Observation window closed. No reply, no usable mapping and no IPv4 send.', 'report');
    reveal('arp-reply');
    return respond('One reply reached the sender. Read the new mapping and stamp the letter.', 'letter');
  }
  function stamp(destination: string, ip: string) {
    if (!active() || !trace || phase !== 'letter') return false;
    const data = trace.trace[slices.length]!.wire;
    if (!('ip' in data)) return false;
    if (destination !== data.ethernet.dst) return respond('Read the sender’s ARP cache for the next hop’s MAC address.');
    if (ip !== data.ip.dst) return respond('Keep the address on the enclosed letter. Only the Ethernet envelope names this local handoff.');
    reveal('ipv4-letter');
    return respond(trace.lookup === 'hit'
      ? 'The cold switch copied the unicast to both ports. Only the addressed interface took it.'
      : 'The bridge used its learned row. Which station accepted the IPv4 letter?', 'report');
  }
  function file(observer: string) {
    if (!active() || !trace || phase !== 'report') return false;
    const holder = trace.receipt?.observer ?? 'none';
    if (observer !== holder) return respond('Check the last local receipt. Copies on a wire do not establish acceptance or onward delivery.');
    const last = slices.at(-1)!;
    // Keep already captured snapshots immutable when the player files a receipt.
    const filed = { ...last, fields: { ...last.fields, filed: holder } };
    observations[observations.indexOf(last)] = filed;
    slices[slices.length - 1] = filed;
    if (holder === 'none') return respond('Unresolved. The link stayed up. Try an assigned address to collect its receipt.', 'filed');
    seals.add(holder);
    if (seals.has('peer') && seals.has('gateway') && !earned) { earned = true; award(); }
    const result = holder === 'peer' ? 'Peer received locally.' : 'Gateway received locally. Onward route unknown.';
    return respond(result + (earned ? ' O03 · Seal’s stamp earned.' : ' Now deliver to the ' + (holder === 'peer' ? 'gateway.' : 'peer.')), 'filed');
  }
  function reset() {
    if (!active()) return;
    if (phase === 'filed' && seals.has('peer') && !seals.has('gateway')) letter = 'remote';
    else if (phase === 'filed' && seals.has('gateway') && !seals.has('peer')) letter = 'peer';
    trial = 'miss'; hardware = room.requestHardware[0]!;
    trace = undefined; slices.length = 0; initial = cache = [];
    respond('New letter. Earlier observations stay in the field notebook.', 'choose');
  }
  function hint(level: HintLevel) {
    if (!active()) return;
    const card = room.hints[level - 1]!;
    if (![...retained, ...hints].some(h => h.hintId === card.id && h.attempt === attempt))
      hints.push({ hintId: card.id, level, roomId: room.id, objectiveId: room.objectiveId, attempt });
    return card.text;
  }
  function date(e: CityObservation): CityObservation {
    // A new practice trial cannot revoke the Seal’s signed commission.
    if (e.fields['jobId'] || e.profileId !== quay.profileId || e.stale || (attempts.get(e.caseId) ?? 0) <= e.attempt) return e;
    return { ...e, stale: true, staleReason: 'Earlier Quay trial' };
  }
  return {
    kind: 'quay' as const, reserveCourier, load, ask, listen, stamp, file, reset, hint, date,
    get view() { return { phase, letter, trial, hardware, attempt, message, initial, cache, earned,
      peer: seals.has('peer'), gateway: seals.has('gateway'), readings: [...slices] }; },
    get history() { return [...history, ...observations.filter(e => e.profileId === quay.profileId)].map(date); },
    get hints(): readonly Hint[] { return [...retained, ...hints]; },
    get newHints(): readonly Hint[] { return hints; },
  };
}
export type QuayPress = ReturnType<typeof createQuayPress>;
