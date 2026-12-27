// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { freeze, inspectIncident, type IncidentPlan, type IncidentSnapshot, type StaticDetour } from './incident-routing.ts';
import { keys, list, record } from './nat64-model.ts';

export { inspectIncident, lookupIncidentSummary } from './incident-routing.ts';
export type { IncidentPlan, IncidentRoute, IncidentSnapshot, StaticDetour } from './incident-routing.ts';

// NW24 v1 · bounded W24 rehearsal. No action here signs either decision,
// awards a proof or replaces the independent per-hop observations.
export const incidentSteps = freeze({
  dynamic: ['rehearse','observe-IGP','reject-leak','restore-summary','trace','send'],
  static: ['rehearse','restore-summary','observe-track','select','send'],
});
export type IncidentAction =
  | { readonly type: 'incident'; readonly steps: typeof incidentSteps.dynamic;
      readonly explain: 'longest-match' | 'better-BGP-rank' }
  | { readonly type: 'incident'; readonly steps: typeof incidentSteps.static; readonly predict: 'L' | 'P' | 'X' };

export type IncidentEvent = Readonly<{ ms: number } & (
  | ({ type: 'leak.classified'; installed: true } & IncidentSnapshot['leak'])
  | { type: 'route.diverted'; via: string; reason: 'longest-match' }
  | { type: 'summary.absent'; at: 'L' }
  | { type: 'link.lost'; link: 'GX' }
  | { type: 'BFD.down'; peer: 'X' }
  | { type: 'IGP.changed'; method: 'SPF' | 'feasible-successor'; before: readonly string[];
      after: readonly string[]; costs: readonly [number,number] }
  | { type: 'nextHop.installed'; at: 'G'; via: string }
  | { type: 'leak.filtered'; at: 'G'; prefix: string }
  | { type: 'leak.unfiltered'; state: IncidentSnapshot['leak']['state'] }
  | { type: 'summary.restored'; via: 'R'; discardAt: 'R'; at?: 'L'; forwarding?: Readonly<Record<string,string>> }
  | { type: 'tracked.withdrawn'; via: 'X'; primaryAD: number }
  | { type: 'route.selected'; prefix: string; source: 'iBGP'; igp: string }
  | { type: 'route.selected'; prefix: string; via: string; ad: number; rule: IncidentSnapshot['rule'] }
  | { type: 'trace.replayed'; case: 'NW24.trace4.echo'; terminalMs: number }
  | { type: 'letter.arrived'; at: 'H' }
  | { type: 'reply.observed'; at: 'M'; via: readonly string[] }
  | { type: 'discard'; at: 'P' }
  | { type: 'timeout'; at: 'M' }
  | { type: 'prediction.checked'; correct: boolean; actual: 'longest-match'; retry: boolean }
)>;

const unchanged = freeze({ saveWrites: 0, earlierRealmChanges: [], choiceWrites: 0, earned: [], newItems: [], transportScore: 0 });
const retested = freeze({ ...unchanged, preparation: 'incident-retested', verdict: null, invitation: false });

function refusal(reason: string) {
  return freeze({ outcome: 'authoring-error', reason, events: [{ type: 'exercise.unavailable', reason }],
    residual: { ...unchanged, preparation: 'unchanged', learnerFailure: false, recover: 'return to preparation' } });
}

type Origin = 'blank' | 'spare' | 'courier' | 'dead';
function knownOrigin(value: unknown): value is Origin {
  return value === 'blank' || value === 'spare' || value === 'courier' || value === 'dead';
}

export function incidentStart(accord: IncidentPlan['accord'], detour?: StaticDetour,
  policy: IncidentPlan['policy'] = 'observe', origin: Origin = 'blank') {
  const base = { accord, incident: 'GX', origin, instant: 'before-loss' } as const;
  return detour === undefined
    ? { ...base, signedAccord: accord, verdict: 'EW-E2', context: 'first', configuration: 3, attempt: 2 } as const
    : { ...base, verdict: 'EW-E1', static: detour, policy, summary: 'withdrawn' } as const;
}

function steps(input: unknown, expected: readonly string[]) {
  return list(input, expected.length) && input.length === expected.length && input.every((step, i) => step === expected[i]);
}

function fault({ loss }: IncidentSnapshot): IncidentEvent[] {
  return [{ type: 'link.lost', ms: loss.atMs, link: loss.link }, { type: 'BFD.down', ms: loss.detectMs, peer: 'X' }];
}

// The reviewed T025 capture uses one millisecond per link. The independent
// letter is sent after the trace window. A captured arrival alone cannot
// produce a source reply. No extrapolation beyond the named paths.
function send(view: IncidentSnapshot): IncidentEvent[] {
  const { forward, reply, stop } = view.ipv4;
  const start = 460, arrival = start + forward.length - 1;
  const events: IncidentEvent[] = [];
  if (stop === 'discard-P') events.push({ type: 'discard', ms: arrival, at: 'P' });
  if (forward.at(-1) === 'H') events.push({ type: 'letter.arrived', ms: arrival, at: 'H' });
  if (reply.at(-1) === 'M') {
    events.push({ type: 'reply.observed', ms: arrival + reply.length - 1, at: 'M', via: reply.slice(1, -1) });
  } else {
    events.push({ type: 'timeout', ms: start + 12, at: 'M' });
  }
  return events;
}

function dynamic(view: IncidentSnapshot, explain: string) {
  const { initial, leak, backbone, route, reverse, rehearsal } = view;
  if (!view.filtered || route.source !== 'iBGP' || reverse.atL !== 'R' || reverse.sender !== 'G' ||
    reverse.unused !== 'Null0' || view.ipv4.stop !== null) return refusal('inconsistent-repair');
  const { method, before, after, costs } = backbone;
  const correct = explain === 'longest-match';
  const echoSent = 400 + 40; // T025 sends the terminal probe 40 ms into the capture.
  const roundTrip = (view.ipv4.forward.length - 1) + (view.ipv4.reply.length - 1);
  const events: IncidentEvent[] = [
    { type: 'leak.classified', ms: 0, ...leak, installed: true },
    { type: 'route.diverted', ms: 0, via: initial.via, reason: 'longest-match' },
    { type: 'summary.absent', ms: 0, at: 'L' },
    ...fault(view),
    { type: 'IGP.changed', ms: rehearsal.ipv4.events[3][0], method, before, after, costs },
    { type: 'nextHop.installed', ms: rehearsal.ipv4.events[4][0], at: 'G', via: route.immediate },
    { type: 'leak.filtered', ms: 330, at: 'G', prefix: leak.prefix },
    { type: 'summary.restored', ms: 340, at: 'L', via: reverse.atL, discardAt: 'R',
      forwarding: { [view.ipv4.source]: reverse.sender, [view.summary.unused]: reverse.unused } },
    { type: 'route.selected', ms: 360, prefix: route.prefix, source: route.source, igp: rehearsal.ipv4.igp },
    { type: 'trace.replayed', ms: 400, case: 'NW24.trace4.echo', terminalMs: echoSent + roundTrip },
    ...send(view),
    { type: 'prediction.checked', ms: 480, correct, actual: 'longest-match', retry: !correct },
  ];
  return freeze({ outcome: correct ? 'accepted' : 'rejected', ...!correct && { reason: 'distinct-prefixes' },
    events, residual: { ...retested, observations: ['v4', view.accord + '4'] } });
}

function detour(view: IncidentSnapshot, predict: string) {
  const { route, tracking, filtered, leak, reverse } = view;
  if (!tracking || reverse.atL !== 'R' || !reverse.safe) return refusal('inconsistent-repair');
  const { via, ad, prefix } = route;
  const events = fault(view);
  events.push(filtered ? { type: 'leak.filtered', ms: 330, at: 'G', prefix: leak.prefix }
    : { type: 'leak.unfiltered', ms: 330, state: leak.state });
  events.push({ type: 'summary.restored', ms: 340, via: reverse.atL, discardAt: 'R' });
  if (tracking.withdrawn && tracking.timeoutMs !== null) {
    events.push({ type: 'tracked.withdrawn', ms: tracking.timeoutMs, via: 'X', primaryAD: tracking.primaryAD });
  }
  events.push({ type: 'route.selected', ms: 360, prefix, via, ad, rule: view.rule }, ...send(view));
  const delivered = view.ipv4.stop === null;
  const accepted = delivered && predict === via && route.source === 'static' && tracking.withdrawn && tracking.floating;
  return freeze({ outcome: accepted ? 'accepted' : 'rejected', events,
    residual: { ...retested, retryAllowed: true, verifiedTrips: delivered ? ['4'] : [], residualLeak: !filtered } });
}

const common = ['accord', 'incident', 'origin', 'instant', 'verdict'] as const;

/** Replay one complete NW24 teaching prompt on an isolated GX snapshot.
 * No caller-supplied route, verdict result, or observation is accepted. */
export function runIncidentTrial(initial: unknown, action: IncidentAction) {
  if (!record(initial) || !('incident' in initial) || initial.incident !== 'GX') return refusal('missing-incident');
  if (keys(initial, ...common, 'context', 'signedAccord', 'configuration', 'attempt') &&
    initial.instant === 'before-loss' && knownOrigin(initial.origin) && initial.verdict === 'EW-E2' &&
    initial.context === 'first' && initial.configuration === 3 && initial.attempt === 2 &&
    (initial.accord === 'Link-State' || initial.accord === 'DUAL') && initial.signedAccord === initial.accord) {
    if (!keys(action, 'type', 'explain', 'steps') || action.type !== 'incident' ||
      !steps(action.steps, incidentSteps.dynamic) ||
      (action.explain !== 'longest-match' && action.explain !== 'better-BGP-rank')) return refusal('invalid-incident-action');
    const view = inspectIncident({ accord: initial.accord, policy: 'reject', summary: 'restored' });
    return view.outcome === 'observed' ? dynamic(view, action.explain) : refusal(view.reason);
  }
  if (keys(initial, ...common, 'policy', 'static', 'summary') && initial.instant === 'before-loss' &&
    knownOrigin(initial.origin) && initial.verdict === 'EW-E1' && initial.summary === 'withdrawn') {
    if (!keys(action, 'type', 'predict', 'steps') || action.type !== 'incident' ||
      !steps(action.steps, incidentSteps.static) ||
      (action.predict !== 'L' && action.predict !== 'P' && action.predict !== 'X')) return refusal('invalid-detour-action');
    const view = inspectIncident({ accord: initial.accord, policy: initial.policy, summary: 'restored',
      static: initial.static } as IncidentPlan);
    return view.outcome === 'observed' ? detour(view, action.predict) : refusal(view.reason);
  }
  return refusal('invalid-incident-start');
}
export type IncidentResult = ReturnType<typeof runIncidentTrial>;
