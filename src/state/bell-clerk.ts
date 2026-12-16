// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C03.json';
import type { createAddressExchange } from '../domain/address-exchange';
import { readRegister, registerCases } from '../domain/exchange-register';
import type { LinkTraceStep } from '../domain/link-trace';
import { formatMacAddress } from '../domain/mac-address';
import type { CityObservation } from './exchange-journal';

const hex = (bytes?: Uint8Array | null) => bytes ? Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ') : null;
type Exchange = ReturnType<typeof createAddressExchange>;

function delivery(exchange: Exchange) {
  const { trace, predictions } = exchange.current;
  const steps = trace?.steps ?? [];
  const predicted = (step: LinkTraceStep) => {
    const ports = predictions[step.traceIndex];
    return ports?.length === step.egress.length && step.egress.every(copy => ports.includes(copy.portId));
  };
  const cold = steps.find(step => step.ingressPortId === room.stations.A.portId && !step.databaseBefore.rows.length
    && step.events.includes('destination-miss') && predicted(step));
  const reply = steps.find(step => step.traceIndex > 0 && step.ingressPortId === room.stations.B.portId
    && step.egress.some(copy => copy.portId === room.stations.A.portId));
  const warm = reply && steps.find(step => step.traceIndex > reply.traceIndex && step.ingressPortId === room.stations.A.portId
    && step.events.includes('destination-hit') && predicted(step));
  return { cold, reply, warm };
}

/** Ticket evidence belongs to this attempt. Inspecting a mirrored lesson,
 * a historical receipt or a hint cannot stand in for ringing the live bells. */
export function createBellClerk(exchange: Exchange) {
  const receipts: CityObservation[] = [];
  let plate = registerCases[0]!, position = 0;
  let inspection = 0, explanation = 0;
  const current = () => position ? readRegister(plate, position, exchange.context.attempt) : null;
  function turn(delta: 1 | -1) {
    if (position + delta < 0 || position + delta > plate.steps.length) return;
    position += delta;
    const trace = current();
    if (!trace) return;
    const { roomId, profileId, caseId, attempt, configurationRevision } = trace;
    const step = trace.steps.at(-1)!;
    const { observerId, tick, stepId, traceIndex, reception, capture, ingressPortId } = step;
    if (receipts.some(r => r.attempt === attempt && r.caseId === caseId && r.stepId === stepId)) return;
    receipts.push({ id: crypto.randomUUID(), roomId, profileId, caseId, attempt, configurationRevision,
      observerId, tick, stepId, traceIndex, result: step.events.at(-1)!, stale: false, staleReason: null,
      fields: { ingressPortId, observedEgress: step.egress.map(copy => copy.portId),
        source: capture && formatMacAddress(capture.subarray(6, 12)), destination: capture && formatMacAddress(capture.subarray(0, 6)),
        admitVid: step.classifiedVlan?.vid ?? null, before: step.databaseBefore.rows, after: step.databaseAfter.rows,
        suppliedFcsHex: hex(reception?.suppliedFcs), computedFcsHex: hex(reception?.computedFcs) } });
  }
  function inspectReply() {
    const { reply } = delivery(exchange);
    if (reply) inspection = exchange.context.attempt;
    return reply;
  }
  function identify(cause: 'same-port' | 'expired') {
    const step = current()?.steps.at(-1);
    if (!step) return false;
    const correct = cause === 'same-port' ? step.events.includes('filter-same-ingress')
      : step.stepId === 'past-expiry' && step.events.includes('destination-miss');
    if (correct) explanation = exchange.context.attempt;
    return correct;
  }
  function ticket() {
    const { cold, reply, warm } = delivery(exchange);
    const inspected = !!reply && inspection === exchange.context.attempt;
    const identified = explanation === exchange.context.attempt;
    return { cold: !!cold, warm: !!warm, hasReply: !!reply, inspected, identified, ready: !!cold && !!warm && inspected && identified };
  }
  return {
    get plate() { return plate; }, get position() { return position; },
    choose(id: string) {
      const match = registerCases.find(c => c.id === id);
      if (match) { plate = match; position = 0; }
    },
    current, turn, inspectReply, identify, ticket,
    retry() {
      exchange.retry(receipts.some(r => r.attempt === exchange.context.attempt));
      position = 0;
    },
    get receipts() { return structuredClone(receipts); },
  };
}
export type BellClerk = ReturnType<typeof createBellClerk>;
