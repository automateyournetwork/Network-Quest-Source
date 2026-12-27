// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { runRipTrial, villagesStart, type MaskEdit, type RipResult } from '../../domain/network/rip.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

const stops = {
  ready: ['unfold', 0, 'classful'],
  classful: ['summary', 30, 'auto'],
  auto: ['masks', 60, 'stage'],
} as const;
type Walk = 'L-to-R' | 'R-to-L';
type Diagnosis = Readonly<{ identify: string; diagnosis: string }>;
export type MasqueradeAction = (typeof stops)[keyof typeof stops][0] | MaskEdit | ({ type: 'retest' } & Diagnosis)
  | Walk | 'file' | 'retry';
interface Attempt {
  readonly attempt: number;
  readonly observations: readonly RipResult[];
  readonly edits: readonly MaskEdit[];
  readonly answer: Diagnosis | null;
  readonly check: readonly Walk[];
  readonly result: RipResult | null;
}
interface State extends Attempt {
  readonly phase: keyof typeof stops | 'stage' | 'walk' | 'failed' | 'proven';
  readonly fields: Readonly<WildernessFields> | null;
  readonly stale: readonly Attempt[];
}

function fresh(attempt: number, stale: readonly Attempt[]): State {
  return Object.freeze({ phase: 'ready', attempt, stale: Object.freeze(stale), answer: null, result: null, fields: null,
    observations: Object.freeze([]), edits: Object.freeze([]), check: Object.freeze([]) });
}

// The registered field-08 summary stores both learned routes as a set.
// Virtual protocol times and directional observations remain in this visit.
function summary({ residual }: RipResult) {
  const { proof, config } = residual;
  if (proof?.objective !== 'spec007:O08' || proof['bothDirections'] !== true) return null;
  const { fault, installed } = proof;
  if (!fault || typeof fault !== 'object' || !('reason' in fault) || typeof fault.reason !== 'string'
    || !installed || typeof installed !== 'object' || !('L' in installed) || typeof installed.L !== 'string'
    || !('R' in installed) || typeof installed.R !== 'string' || !config || typeof config !== 'object'
    || !('version' in config) || typeof config.version !== 'number'
    || !('summary' in config) || typeof config.summary !== 'string') return null;
  return Object.freeze({ diagnosis: fault.reason, version: config.version, summary: config.summary,
    routes: Object.freeze([installed.L, installed.R]) });
}

export function masqueradeVisit(host: FieldworkHost) {
  const room = 'spec007:W08', objective = 'spec007:O08';
  const image = host.current(), work = beginFieldwork(host, room);
  if (!image || !work.ok) return null;
  const { snapshot, run, submit } = work;
  let state = fresh(work.attempt, []);
  if (work.completed) {
    const id = run.activeSegment.proofs[objective];
    const proof = [run.activeSegment, ...run.archivedSegments]
      .map(segment => segment.journal.evidence.find(e => sameId(e.id, id))).find(Boolean);
    if (proof?.stepId !== 'field-08') return null;
    state = Object.freeze({ ...state, phase: 'proven', fields: proof.fields });
  }
  let disposed = false;
  function update(change: Partial<State>) {
    return state = Object.freeze({ ...state, ...change });
  }
  function advance(action: MasqueradeAction, current: State): State | null {
    if (state !== current || state.phase === 'proven') return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image, snapshot)) return null;
    const { phase, attempt, observations, edits, answer, check, result } = state;
    switch (phase) {
      case 'failed':
        if (action !== 'retry') return state;
        return state = fresh(attempt + 1, [...state.stale, Object.freeze({ attempt, observations, edits, answer, check, result })]);
      case 'stage': {
        if (action === 'v2' || action === 'no-auto' || action === 'match-LR') {
          const next = edits.includes(action) ? edits.filter(e => e !== action) : [...edits, action];
          return update({ edits: Object.freeze(next) });
        }
        if (typeof action !== 'object' || action?.type !== 'retest') return state;
        const { identify, diagnosis } = action;
        if (typeof identify !== 'string' || typeof diagnosis !== 'string') return null;
        const trial = runRipTrial('villages', villagesStart(90), { type: 'inspect', edits });
        if (trial.outcome !== 'observed') return null;
        return update({ phase: 'walk', answer: Object.freeze({ identify, diagnosis }),
          observations: Object.freeze([...observations, trial]) });
      }
      case 'walk': {
        if (action === 'L-to-R' || action === 'R-to-L') {
          if (check.includes(action)) return state;
          return update({ check: Object.freeze([...check, action]) });
        }
        if (action !== 'file' || check.length !== 2 || !answer) return state;
        const trial = runRipTrial('villages', villagesStart(90), { type: 'repair-and-retest', ...answer, edits, check });
        if (trial.outcome !== 'accepted' && trial.outcome !== 'rejected') return null;
        // Include every original cold start, staged change and walk in the comparison.
        if (!agrees(trial.events.slice(0,-1), observations.at(-1)!.events.filter(e => e.type !== 'card.read'))) return null;
        if (trial.outcome === 'rejected') return update({ phase: 'failed', result: trial });
        const fields = summary(trial);
        if (!fields || !submit([{ stepId: 'field-08', kind: 'proof', fields }], attempt).ok) return null;
        return update({ phase: 'proven', result: trial, fields });
      }
      default: {
        const [expected, through, next] = stops[phase];
        if (action !== expected) return state;
        const trial = runRipTrial('villages', villagesStart(), { type: 'inspect', through });
        if (trial.outcome !== 'observed') return null;
        return update({ phase: next, observations: Object.freeze([...observations, trial]) });
      }
    }
  }
  return Object.freeze({ get state() { return state; }, advance, dispose() { disposed = true; } });
}

export type MasqueradeVisit = NonNullable<ReturnType<typeof masqueradeVisit>>;
