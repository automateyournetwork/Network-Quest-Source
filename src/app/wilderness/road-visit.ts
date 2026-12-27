// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { replayRoad, roadStart, type RoadStep, type StaticEvent, type StaticResult } from '../../domain/network/static.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

type Pin = 'host' | 'policy';
export type RoadAction =
  | { phase: 'pin'; pin: Pin }
  | { phase: 'cut' | 'remove' | 'restore' }
  | { phase: 'detector'; observation: 'primary-echo' | 'single-hop-bfd' }
  | { phase: 'attach'; share: boolean }
  | { phase: 'repair'; primary: string }
  | { phase: 'wait'; installed: string }
  | ({ phase: 'report' } & Omit<Extract<RoadStep, { type: 'report' }>, 'type' | 'at'>);

interface Recording {
  readonly attempt: number;
  readonly events: readonly StaticEvent[];
  readonly reason: string | null;
}
interface State extends Recording {
  readonly phase: RoadAction['phase'] | 'failed' | 'proven';
  readonly stale: readonly Recording[];
  readonly fields: Readonly<WildernessFields> | null;
}

// The single admitted reading is a summary. Extract it only from a complete
// rehearsal, after the domain has verified the order and currency of the tests.
function reading({ residual, events }: StaticResult) {
  if (residual.proof !== 'spec007:O06') return null;
  const cut = events.find(e => e.type === 'bridge.cut');
  const local = cut?.['localLink'];
  const primary = events.find(e => e.type === 'outbound' && e['row'] === 'T')?.['via'];
  const backup = events.find(e => e.type === 'outbound' && e['row'] === 'B10')?.['via'];
  const summary = events.find(e => e.type === 'discard')?.['interface'];
  const probes = events.filter(e => e.type === 'outbound' && e['packet'] === 'probe');
  const path = probes[0]?.['path'];
  const probe: unknown = Array.isArray(path) ? path.at(-1) : null;
  const recoveryMs = events.find(e => e.type === 'reply' && e['packet'] === 'letter' && e['sequence'] === 3100)?.at;
  if (typeof primary !== 'string' || typeof backup !== 'string' || typeof probe !== 'string'
    || typeof local !== 'string' || typeof summary !== 'string' || !recoveryMs
    || cut?.['singleHopBfd'] !== 'up' || !probes.every(e => e['via'] === primary)
    || !events.some(e => e.type === 'sla.timeout' && e['sequence'] === 2000)
    || !events.some(e => e.type === 'expire' && e['router'] === 'Gary')) return null;
  return { primary, probe, failed: 'primary-only', local, backup, recoveryMs, summary, spareRoad: !!residual['spareRoad'] };
}

function fresh(attempt: number, stale: readonly Recording[]): State {
  return Object.freeze({ phase: 'pin', attempt, events: Object.freeze([]), fields: null,
    reason: null, stale: Object.freeze(stale) });
}

export function roadVisit(host: FieldworkHost, campaign: Pick<FieldworkHost, 'current'> = host) {
  const room = 'spec007:W06', objective = 'spec007:O06';
  const image = host.current();
  const work = beginFieldwork(host, room);
  if (!work.ok || !image) return null;
  const { run, submit, snapshot } = work;
  const spareRoad = run.origin.kind === 'IC-E1';
  let state = fresh(work.attempt, []);
  let proofId = run.activeSegment.proofs[objective];
  if (work.completed) {
    const proof = [run.activeSegment, ...run.archivedSegments]
      .map(s => s.journal.evidence.find(e => sameId(e.id, proofId))).find(Boolean);
    if (!proof || proof.stepId !== 'field-06') return null;
    state = Object.freeze({ ...state, phase: 'proven', fields: proof.fields });
  }
  let disposed = false;
  let initial = roadStart(run.origin.kind);
  let steps: RoadStep[] = [];
  const eligible = () => {
    if (disposed || host.current() !== image) return false;
    const play = host.access.play;
    return play?.roomId === room && play.objectiveId === objective && agrees(image, snapshot);
  };

  // A prediction terminates its own copy. Keep the actual observations on
  // success, never append that decision to the live rehearsal.
  function advance(action: RoadAction, current: State): State | null {
    if (current !== state || action.phase !== state.phase) return state;
    if (!eligible()) return null;
    const next = steps.slice();
    let phase: State['phase'];
    let prediction: RoadStep | undefined;
    switch (action.phase) {
      case 'pin':
        initial = roadStart(run.origin.kind, action.pin);
        next.push({ type: 'send', packet: 'letter', at: 40 }, { type: 'read', at: 60 });
        phase = 'cut';
        break;
      case 'cut':
        next.push({ type: 'break', at: 100 }, { type: 'send', packet: 'letter', at: 120 }, { type: 'read', at: 1210 });
        phase = spareRoad ? 'detector' : 'attach';
        break;
      case 'detector':
        next.push({ type: 'choose', observation: action.observation, at: 1215 });
        phase = 'attach';
        break;
      case 'attach':
        next.push({ type: 'attach', track: 1, at: 1220 }, { type: 'send', packet: 'letter', at: 1250 });
        if (action.share) next.push({ type: 'switchPin', to: 'shared', at: 1300 });
        next.push({ type: 'read', at: 2210 }, { type: 'send', packet: 'letter', at: 2220 }, { type: 'advance', at: 2240 });
        if (action.share) prediction = { type: 'predict', primary: 'recovered', at: 2240 };
        phase = 'repair';
        break;
      case 'repair':
        prediction = { type: 'predict', primary: action.primary, at: 2240 };
        next.push({ type: 'repair', at: 2300 }, { type: 'send', packet: 'letter', at: 2400 }, { type: 'read', at: 3019 });
        phase = 'wait';
        break;
      case 'wait':
        prediction = { type: 'predict', installed24: [action.installed], at: 3019 };
        next.push({ type: 'send', packet: 'letter', at: 3100 }, { type: 'read', at: 3150 });
        phase = 'remove';
        break;
      case 'remove':
        next.push({ type: 'remove', row: 'N', at: 3160 }, { type: 'send', packet: 'hole', at: 3161 },
          { type: 'read', at: 3163 });
        phase = 'restore';
        break;
      case 'restore':
        next.push({ type: 'restore', row: 'N', at: 3180 }, { type: 'read', at: 3181 },
          { type: 'send', packet: 'covered', at: 3200 }, { type: 'send', packet: 'hole', at: 3300 });
        phase = 'report';
        break;
      case 'report': {
        const { before, detour, restored, child, unused } = action;
        next.push({ type: 'report', at: 3400, before, detour, restored, child, unused });
        phase = 'proven';
        break;
      }
    }
    const check = prediction && replayRoad([...(action.phase === 'attach' ? next : steps), prediction], initial);
    const result = check && check.outcome !== 'accepted' ? check : replayRoad(next, initial);
    const { events, outcome } = result;
    if (outcome === 'authoring-error' || !agrees(events.slice(0, state.events.length), state.events)) return null;
    let fields = null;
    if (outcome === 'rejected') phase = 'failed';
    else if (phase === 'proven') {
      fields = reading(result);
      if (outcome !== 'accepted' || !fields || fields.spareRoad !== spareRoad) return null;
      const filed = submit([{ stepId: 'field-06', kind: 'proof', fields }], state.attempt);
      if (!filed.ok) return null;
      proofId = filed.snapshot.episodes.spec007.activeRun!.activeSegment.proofs[objective];
      Object.freeze(fields);
    } else if (outcome !== 'observed') return null;
    steps = next;
    return state = Object.freeze({ ...state, phase, fields, events, reason: result.reason ?? null });
  }
  function retry(current: State) {
    if (current !== state || state.phase !== 'failed') return state;
    if (!eligible()) return null;
    const { attempt, events, reason } = state;
    steps = [];
    return state = fresh(attempt + 1, [...state.stale, Object.freeze({ attempt, events, reason })]);
  }
  return Object.freeze({ get state() { return state; }, spareRoad, advance, retry,
    get dispatchSource() {
      if (disposed || !spareRoad) return null;
      if (!proofId) return eligible() ? image : null;
      // Filing X8 or returning after a signature can supersede the trial
      // image. Only the same expedition's earned proof can reopen here.
      const current = campaign.current(), active = current?.episodes.spec007.activeRun;
      if (!current || active?.roomId !== room || host.access.play?.roomId !== room) return null;
      return sameId(current.adventureId, snapshot.adventureId) && sameId(active.runId, run.runId)
        && agrees(active.origin, run.origin) && sameId(active.activeSegment.segmentId, run.activeSegment.segmentId)
        && sameId(active.activeSegment.proofs[objective], proofId) ? current : null;
    },
    dispose() { disposed = true; } });
}

export type RoadVisit = NonNullable<ReturnType<typeof roadVisit>>;
