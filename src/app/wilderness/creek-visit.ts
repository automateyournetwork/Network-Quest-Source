// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { creekStart, runRipTrial, type Horizon, type RipAction, type RipResult } from '../../domain/network/rip.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

export type Report = Extract<RipAction, { type: 'stop-loop' }>;
type Remedy = Exclude<Horizon, 'off'>;
const checkpoints = {
  ready: ['cut', 0, 'lost'],
  lost: ['launch', 1, 'rumour'],
  rumour: ['follow', 23, 'count'],
  count: ['sink', 31, 'sunk'],
} as const;
export type CreekAction = (typeof checkpoints)[keyof typeof checkpoints][0] | Remedy | Report | 'retry';
interface Attempt {
  readonly attempt: number;
  readonly count: RipResult | null;
  readonly protected: Readonly<Record<Remedy, RipResult>> | null;
  readonly remedy: Remedy | null;
  readonly result: RipResult | null;
}
interface State extends Attempt {
  readonly phase: keyof typeof checkpoints | 'sunk' | 'mark' | 'failed' | 'proven';
  readonly fields: Readonly<WildernessFields> | null;
  readonly stale: readonly Attempt[];
}
function fresh(attempt: number, stale: readonly Attempt[]): State {
  return Object.freeze({ phase: 'ready', attempt, count: null, protected: null, remedy: null, result: null,
    fields: null, stale: Object.freeze(stale) });
}

// Protocol seconds stay on the replay. The registered field-07 summary is
// an untimed reading and retains only the measured withdrawal and boundary.
function summary(result: RipResult) {
  const proof = result.residual.proof;
  if (proof?.objective !== 'spec007:O07') return null;
  const { breaking, lastFinite, infinity, usableAtInfinity } = proof;
  if (typeof breaking !== 'string' || typeof lastFinite !== 'number' || typeof infinity !== 'number'
    || typeof usableAtInfinity !== 'boolean') return null;
  return Object.freeze({ breaking, lastFinite, infinity, reachable: usableAtInfinity });
}

export function creekVisit(host: FieldworkHost) {
  const room = 'spec007:W07', objective = 'spec007:O07';
  const image = host.current(), work = beginFieldwork(host, room);
  if (!image || !work.ok) return null;
  const { snapshot, run, submit } = work;
  let state = fresh(work.attempt, []);
  if (work.completed) {
    const id = run.activeSegment.proofs[objective];
    const proof = [run.activeSegment, ...run.archivedSegments]
      .map(segment => segment.journal.evidence.find(e => sameId(e.id, id))).find(Boolean);
    if (proof?.stepId !== 'field-07') return null;
    state = Object.freeze({ ...state, phase: 'proven', fields: proof.fields });
  }
  let disposed = false;
  function advance(action: CreekAction, current: State): State | null {
    if (state !== current || state.phase === 'proven') return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image, snapshot)) return null;
    const { phase, attempt, count, remedy, result } = state;
    switch (phase) {
      case 'failed':
        if (action !== 'retry') return state;
        return state = fresh(attempt + 1, [...state.stale, Object.freeze({ attempt, count, remedy, result,
          protected: state.protected })]);
      case 'sunk': {
        if (action !== 'omit' && action !== 'poison-reverse') return state;
        const omit = runRipTrial('creek', creekStart('omit'), { type: 'inspect' });
        const poison = runRipTrial('creek', creekStart('poison-reverse'), { type: 'inspect' });
        if (omit.outcome !== 'observed' || poison.outcome !== 'observed') return null;
        return state = Object.freeze({ ...state, phase: 'mark', remedy: action,
          protected: Object.freeze({ omit, 'poison-reverse': poison }) });
      }
      case 'mark': {
        if (!remedy || !state.protected || typeof action !== 'object' || action?.type !== 'stop-loop') return state;
        // The selected experiment determines the exchanges. A player's
        // handling claim cannot replace the conditions they actually saw.
        const trial = runRipTrial('creek', creekStart(remedy), action);
        if (trial.outcome !== 'accepted' && trial.outcome !== 'rejected') return null;
        if (!agrees(trial.events.slice(0, -1), state.protected[remedy].events.filter(e => e.type !== 'card.read'))) return null;
        if (trial.outcome === 'rejected') return state = Object.freeze({ ...state, phase: 'failed', result: trial });
        const fields = summary(trial);
        if (!fields || !submit([{ stepId: 'field-07', kind: 'proof', fields }], attempt).ok) return null;
        return state = Object.freeze({ ...state, phase: 'proven', result: trial, fields });
      }
      default: {
        const [expected, through, next] = checkpoints[phase];
        if (action !== expected) return state;
        const trace = runRipTrial('creek', creekStart(), { type: 'inspect', through });
        if (trace.outcome !== 'observed') return null;
        return state = Object.freeze({ ...state, phase: next, count: trace });
      }
    }
  }
  return Object.freeze({ get state() { return state; }, advance, dispose() { disposed = true; } });
}

export type CreekVisit = NonNullable<ReturnType<typeof creekVisit>>;
