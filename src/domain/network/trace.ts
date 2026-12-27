// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { inspectIncident } from './incident.ts';
import { freeze } from './incident-routing.ts';
import { inspectWire, sendLetter, traceProbes, type TraceEvent } from './trace-capture.ts';
import { endpoint, letterStart, readStart, same, traceStart, validAction, validPlan,
  type TraceAction, type TracePlan } from './trace-model.ts';

export { letterStart, traceStart, wireStart } from './trace-model.ts';
export type { Candle, TraceEvent, TraceRow } from './trace-capture.ts';
export type { Finding, LetterConfiguration, LetterObservation, LetterStart, TraceAction, TraceConfiguration,
  TracePlan, TraceStart, TraceStyle, WireSample, WireStart } from './trace-model.ts';

const unchanged = freeze({ saveWrites: 0, earlierRealmChanges: [], earnedObjectives: [], itemGrants: [], transportScore: 0 });
function refusal(reason: string) {
  return freeze({ outcome: 'authoring-error', reason,
    events: [{ ms: 0, observer: 'Atlas', type: 'content.rejected', reason, recoverable: true }],
    residual: { ...unchanged, learnerFailure: false, retryAfterCorrection: true, observations: [], award: false } });
}

/** NW24 v1. Rebuild an isolated diagnostic from its starting controls.
 * Packets and internal events are comparison data. Only the source card
 * and the explicitly supplied observations are evidence for a prediction. */
export function runTraceTrial(initial: unknown, action: TraceAction) {
  const trial = readStart(initial);
  if (typeof trial === 'string') return refusal(trial);
  if (!validAction(action)) return refusal('invalid-diagnostic-action');
  const { family } = trial;
  if (trial.type === 'wire' && action.type === 'inspect-wire') {
    const { events, packets, ...observed } = inspectWire(family, trial.start, trial.sample);
    return freeze({ outcome: 'observed', events, packets,
      residual: { ...unchanged, fragments: [], ...observed, learnerCredit: false } });
  }
  if (trial.type === 'trace' && (action.type === 'predict-trace' || action.type === 'inspect-trace')) {
    const { events, packets, sourceTrace, finding, lead, ms } = traceProbes(family, trial.start);
    const inspect = action.type === 'inspect-trace';
    const correct = action.type === 'predict-trace' && same(action.answer, finding);
    if (!inspect) events.push({ type: 'prediction.checked', ms, observer: 'M', actual: finding, correct, retry: !correct });
    return freeze({ outcome: inspect ? 'observed' : correct ? 'accepted' : 'rejected', events, packets,
      residual: { ...unchanged, sourceTrace, learnerCredit: false, retryAllowed: true, inspectedOnly: inspect,
        finding: inspect ? null : finding, letterVerified: false, lead } });
  }
  if (trial.type === 'letter' && action.type === 'verify-letter') {
    const { events, packets, observations, ms } = sendLetter(family, trial.start);
    const correct = same(action.answer, observations);
    events.push({ type: 'prediction.checked', ms, observer: 'M', actual: observations, correct, retry: !correct });
    return freeze({ outcome: correct ? 'accepted' : 'rejected', events, packets,
      residual: { ...unchanged, verifiedFamily: correct && observations.forward && observations.replyAtSource ? family : null,
        observations, otherFamily: 'not verified', retryAllowed: true,
        retest: observations.replyAtSource ? null : 'restore return summary and verify a fresh round trip' } });
  }
  return refusal('invalid-diagnostic-action');
}
export type TraceResult = ReturnType<typeof runTraceTrial>;

function offset<T extends { ms: number }>(records: readonly T[], start: number) {
  return records.map(row => ({ ...row, ms: row.ms + start }));
}

/** T027 places independent T025 windows after the 360 ms route selection.
 * Verified family means observed delivery only. A source-only observer
 * cannot name the return routers. The hearing separately checks the
 * selected remedy, aggregate safety, evidence freshness and permissions. */
export function inspectTrace(plan: TracePlan) {
  if (!validPlan(plan)) return refusal('invalid-trace-plan');
  const incident = inspectIncident(plan.incident);
  if (incident.outcome !== 'observed') return refusal(incident.reason);
  const { family, style, configuration = 'clear', observers = 'full' } = plan;
  const path = incident[family];
  if (path.stop === 'discard-P' || path.stop === 'lost-GX') {
    // No T025 capture exists for P or the failed GX link.
    return freeze({ outcome: 'blocked', reason: path.stop, incident, verifiedFamily: null, events: [] });
  }
  const { source, destination } = endpoint(family);
  const missing = path.stop === 'no-route-L';
  if (path.source !== source || path.destination !== destination || !same(path.forward, ['M','G','L','H']) ||
    !same(path.reply, missing ? ['H','L'] : ['H','L','R','G','M'])) return refusal('unsupported-capture-path');
  const trace = traceProbes(family, traceStart(family, style, configuration), missing);
  const letter = sendLetter(family, letterStart(family, missing ? 'missing' : observers), configuration);
  const { observations, lastNeighbor } = letter;
  const { forward, replyAtSource, observedReverseRouters } = observations;
  const events: TraceEvent[] = [...offset(trace.events, 400), ...offset(letter.events, 460)];
  return freeze({ outcome: 'observed', incident, family, style, configuration, observers,
    events, packets: { ...trace.packets, ...letter.packets }, sourceTrace: trace.sourceTrace, finding: trace.finding,
    candles: offset(trace.candles, 400), lead: trace.lead, lastNeighbor, observations,
    forward: forward ? path.forward : null, reply: replyAtSource && observedReverseRouters ? ['H', ...observedReverseRouters, 'M'] : null,
    verifiedFamily: forward && replyAtSource ? family : null });
}
export type TraceSnapshot = Extract<ReturnType<typeof inspectTrace>, { outcome: 'observed' }>;
