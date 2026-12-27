// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { councilInspection, replayCouncil, runAreaTrial, type AreaResult, type CouncilAnswers } from '../../domain/network/areas.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldReading, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

export type CouncilAction = 'inspect' | 'file' | 'retry' | Required<CouncilAnswers>[keyof CouncilAnswers];
interface Attempt {
  readonly attempt: number;
  readonly inspection: AreaResult | null;
  readonly trace: ReturnType<typeof replayCouncil> | null;
  readonly reason: string | null;
}
interface State extends Attempt {
  readonly phase: 'unsigned' | 'ready' | 'election' | 'filter' | 'summary' | 'compare' | 'failed' | 'proven';
  readonly stale: readonly Attempt[];
  readonly fields: Readonly<WildernessFields> | null;
  readonly abr: Readonly<WildernessFields> | null;
}
function fresh(attempt: number, stale: readonly Attempt[]): State {
  return Object.freeze({ phase:'ready', attempt, stale:Object.freeze(stale), reason:null,
    trace:null, inspection:null, fields:null, abr:null });
}

export function inspectCouncil() {
  return runAreaTrial('council',councilInspection(),{ type:'inspect',
    commands:['show ip ospf neighbor','show ip ospf interface'] });
}

const room = 'spec007:W10', objective = 'spec007:O10';
export function councilVisit(host: FieldworkHost) {
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok) return null;
  const { run, snapshot, submit } = work;
  const { journal, choices, proofs } = run.activeSegment;
  const accord = choices['spec007:EW-B1']?.option ?? null;
  let state = fresh(work.attempt, []), disposed = false;
  // Answers never leave this visit. A lab or stale attempt cannot supply an
  // earlier stage, and editing a caller's draft cannot change a replay.
  let answers: CouncilAnswers | null = null;
  function update(change: Partial<State>) {
    return state = Object.freeze({ ...state, ...change });
  }
  if (work.completed) {
    const proof = journal.evidence.find(e => sameId(e.id,proofs[objective]));
    if (!accord || proof?.stepId !== 'field-10') return null;
    const abr = journal.evidence.find(e => sameId(e.id,proof.basisIds[0]));
    if (accord === 'Link-State' && abr?.stepId !== 'abr-summary') return null;
    update({ phase:'proven', fields:proof.fields, abr:abr?.fields ?? null });
  } else if (!accord) update({ phase:'unsigned' });

  function advance(action: CouncilAction, current: State): State | null {
    if (current !== state || state.phase === 'proven' || !accord) return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image,snapshot)) return null;
    const { phase, attempt, inspection, trace, reason } = state;
    if (phase === 'failed') {
      if (action !== 'retry') return state;
      answers = null;
      return state = fresh(attempt + 1,[...state.stale,Object.freeze({ attempt, inspection, trace, reason })]);
    }
    if (phase === 'ready') {
      if (action !== 'inspect') return state;
      const card = inspectCouncil();
      return card.outcome === 'observed' ? update({ phase:'election', inspection:card }) : null;
    }
    if (phase === 'compare') {
      if (action !== 'file' || !answers) return state;
      const report = replayCouncil(accord, answers);
      if (!report.fields || !!report.abr !== (accord === 'Link-State') || !agrees(report,trace)) return null;
      const batch: FieldReading[] = [];
      if (report.abr) batch.push({ stepId:'abr-summary',kind:'observed',fields:report.abr });
      batch.push({ stepId:'field-10',kind:'proof',fields:report.fields,basis:report.abr ? ['abr-summary'] : [] });
      if (!submit(batch,attempt).ok) return null;
      return update({ phase:'proven', fields:report.fields, abr:report.abr });
    }
    if (!action || typeof action !== 'object' || phase === 'unsigned') return state;
    let next: CouncilAnswers;
    if (phase === 'election' && action.type === 'predict-roles') next = { election:action };
    else if (phase === 'filter' && answers && action.type === 'place-routes') next = { ...answers, filter:action };
    else if (phase === 'summary' && accord === 'Link-State' && answers?.filter && action.type === 'summarize') {
      next = { ...answers, summary:action };
    } else return state;
    const report = replayCouncil(accord,next);
    const result = report[phase];
    if (!result || result.outcome === 'authoring-error' || result.outcome === 'observed') return null;
    if (result.outcome === 'rejected') return update({ phase:'failed', trace:report, reason:result.reason! });
    answers = structuredClone(next);
    return update({ phase:report.fields ? 'compare' : phase === 'election' ? 'filter' : 'summary', trace:report });
  }
  return Object.freeze({ accord, get state() { return state; }, advance, dispose() { disposed = true; } });
}

export type CouncilVisit = NonNullable<ReturnType<typeof councilVisit>>;
