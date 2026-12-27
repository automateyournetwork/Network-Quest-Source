// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { hubStart, passStart, replayPass, runEigrpTrial, stepEigrpTrial,
  type EigrpEvent, type PassAnswers } from '../../domain/network/eigrp.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldReading, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

export type PassAction = 'inspect' | 'cut' | 'lookup' | 'file' | 'retry' | Required<PassAnswers>[keyof PassAnswers];
interface Attempt {
  readonly attempt: number;
  readonly cards: readonly EigrpEvent[];
  readonly events: readonly EigrpEvent[];
  readonly hub: readonly EigrpEvent[];
  readonly prediction: PassAnswers['detour'] | null;
}
interface State extends Attempt {
  readonly phase: 'unsigned' | 'ready' | 'predict' | 'sharing' | 'cut' | 'boundary' | 'compare' | 'failed' | 'proven';
  readonly stale: readonly Attempt[];
  readonly assignment: EigrpEvent | null;
  readonly fields: Readonly<WildernessFields> | null;
  readonly stub: Readonly<WildernessFields> | null;
}
const empty = Object.freeze([]);
function fresh(attempt: number, stale: readonly Attempt[]): State {
  return Object.freeze({ phase:'ready',attempt,stale:Object.freeze(stale),assignment:null,fields:null,stub:null,
    cards:empty,events:empty,hub:empty,prediction:null });
}

const room = 'spec007:W11', objective = 'spec007:O11';
export function passVisit(host: FieldworkHost) {
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok) return null;
  const { run, snapshot, submit } = work;
  const { choices, proofs, journal } = run.activeSegment;
  const accord = choices['spec007:EW-B1']?.option ?? null;
  let state = fresh(work.attempt,empty), disposed = false;
  let proposal: PassAnswers['boundary'];
  function update(change: Partial<State>) {
    return state = Object.freeze({ ...state,...change });
  }
  if (work.completed) {
    const proof = journal.evidence.find(e => sameId(e.id,proofs[objective]));
    if (!accord || proof?.stepId !== 'field-11') return null;
    const stub = journal.evidence.find(e => sameId(e.id,proof.basisIds[0]));
    if (accord === 'DUAL' && stub?.stepId !== 'stub-summary') return null;
    update({ phase:'proven',fields:proof.fields,stub:stub?.fields ?? null });
  } else if (!accord) update({ phase:'unsigned' });

  function advance(action: PassAction, current: State): State | null {
    if (state !== current || state.phase === 'proven' || !accord) return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image,snapshot)) return null;
    const { phase, attempt, cards, events, prediction, hub } = state;
    switch (phase) {
      case 'unsigned': return state;
      case 'failed': {
        if (action !== 'retry') return state;
        const old = Object.freeze({ attempt,cards,events,prediction,hub });
        const stale = Object.freeze([...state.stale,old]);
        // H has a separate topology. Rewind just that proposal and keep
        // the accepted detour for a fresh replay before filing.
        if (hub.length) return update({ phase:'boundary',attempt:attempt + 1,stale,hub:empty });
        return state = fresh(attempt + 1,stale);
      }
      case 'ready': {
        if (action !== 'inspect') return state;
        const reading = runEigrpTrial('pass',passStart(accord),{ type:'read-topology',
          commands:['show ip eigrp topology','show ip eigrp topology all-links'] });
        return reading.outcome === 'observed' ? update({ phase:'predict',cards:reading.events }) : null;
      }
      case 'predict': {
        if (typeof action !== 'object' || action?.type !== 'predict-detour') return state;
        const result = stepEigrpTrial('pass',passStart(accord),action,3);
        if (result.outcome !== 'observed' || result.events.at(-1)?.type !== 'trial.closed') return null;
        const copy = structuredClone(action);
        Object.freeze(copy.roles);
        Object.freeze(copy.variance2);
        return update({ phase:'sharing',events:result.events,prediction:Object.freeze(copy) });
      }
      case 'sharing': {
        if (action !== 'cut' || !prediction) return state;
        const result = stepEigrpTrial('pass',passStart(accord),prediction,5);
        if (result.outcome !== 'observed' || result.events.at(-1)?.type !== 'successor.changed' ||
          !agrees(result.events.slice(0,events.length),events)) return null;
        return update({ phase:'cut',events:result.events });
      }
      case 'cut': {
        if (action !== 'lookup' || !prediction) return state;
        const { detour } = replayPass(accord,{ detour:prediction });
        if (!agrees(detour.events.slice(0,events.length),events)) return null;
        if (detour.outcome === 'rejected') return update({ phase:'failed',events:detour.events });
        if (detour.outcome !== 'accepted') return null;
        const assignment = runEigrpTrial('hub',hubStart(accord),{ type:'inspect-assignment' }).events[0];
        if (assignment?.type !== (accord === 'DUAL' ? 'assignment.open' : 'assignment.closed')) return null;
        return update({ phase:accord === 'DUAL' ? 'boundary' : 'compare',events:detour.events,assignment });
      }
      case 'boundary': {
        if (accord !== 'DUAL' || !prediction || typeof action !== 'object' || action?.type !== 'test-boundary') return state;
        const { detour, boundary } = replayPass(accord,{ detour:prediction,boundary:action });
        if (!agrees(detour.events,events) || !boundary) return null;
        if (boundary.outcome === 'rejected') return update({ phase:'failed',hub:boundary.events });
        if (boundary.outcome !== 'accepted') return null;
        proposal = structuredClone(action);
        return update({ phase:'compare',hub:boundary.events });
      }
      case 'compare': {
        if (action !== 'file' || !prediction) return state;
        const report = replayPass(accord,{ detour:prediction,...(proposal && { boundary:proposal }) });
        const { fields, stub } = report;
        if (!fields || !!stub !== (accord === 'DUAL') || !agrees(report.detour.events,events) ||
          !agrees(report.boundary?.events ?? empty,hub)) return null;
        const batch: FieldReading[] = [];
        if (stub) batch.push({ stepId:'stub-summary',kind:'observed',fields:stub });
        batch.push({ stepId:'field-11',kind:'proof',fields,basis:stub ? ['stub-summary'] : [] });
        return submit(batch,attempt).ok ? update({ phase:'proven',fields,stub }) : null;
      }
    }
  }
  return Object.freeze({ accord,get state() { return state; },advance,dispose() { disposed = true; } });
}

export type PassVisit = NonNullable<ReturnType<typeof passVisit>>;
