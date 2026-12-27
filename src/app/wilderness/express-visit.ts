// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expressStart, runMplsTrial, type ExpressAction, type ExpressEvent,
  type ExpressResult } from '../../domain/network/mpls.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { freezeMigration } from '../../state/save-migrations.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

const room = 'spec007:W18', objective = 'spec007:O18';
export type Dispatch = Extract<ExpressAction,{ type:'run' }>;
interface Trial {
  readonly attempt:number;
  readonly action:Dispatch | null;
  readonly events:readonly ExpressEvent[];
}
interface State extends Trial {
  readonly phase:'ready'|'failed'|'compare'|'proven';
  readonly fields:Readonly<WildernessFields> | null;
  readonly stale:readonly Trial[];
}

function fresh(attempt:number, stale:Trial[]):State {
  return Object.freeze({ attempt,stale:Object.freeze(stale),phase:'ready',action:null,fields:null,events:Object.freeze([]) });
}

// Flatten the two disjoint RT sets only after the evaluator has proved
// isolation, both walks through the LFIB and the separate VXLAN measurement.
function summary(result:ExpressResult) {
  if (result.outcome !== 'accepted' || result.residual.objectiveProof !== objective) return null;
  const { installed,arrivals,isolated,stacksEmpty } = result.residual;
  const measured = result.events.find(e => e.type === 'vxlan.measured');
  if (!measured || !isolated || !stacksEmpty || arrivals.length !== 2) return null;
  const steps = result.events.flatMap(e => {
    switch (e.type) {
      case 'labels.pushed': return ['push'];
      case 'label.swapped': return ['swap'];
      case 'transport.popped': return ['PHP'];
      case 'service.popped': return ['service-pop'];
      default: return [];
    }
  });
  if (steps.length !== 8 || !agrees(steps.slice(0,4),steps.slice(4))) return null;
  return freezeMigration({ steps:steps.slice(0,4),imports:[...installed.RED,...installed.BLUE],arrivals,
    vxlanOverhead:measured.overhead,underlayMtu:measured.minimumIpMtu });
}

export function expressVisit(host:FieldworkHost) {
  const image = host.current(), field = beginFieldwork(host,room);
  if (!image || !field.ok || image !== host.current()) return null;
  const { snapshot,run,submit } = field;
  let state = fresh(field.attempt,[]), disposed = false;
  if (field.completed) {
    const { journal,proofs } = run.activeSegment;
    const row = journal.evidence.find(e => sameId(e.id,proofs[objective]));
    if (row?.stepId !== 'field-18') return null;
    state = Object.freeze({ ...state,phase:'proven',fields:row.fields });
  }

  function advance(action:Dispatch|'retry'|'file', expected:State):State | null {
    if (expected !== state || state.phase === 'proven') return state;
    const play = host.access.play;
    if (disposed || host.current() !== image || play?.roomId !== room || play.objectiveId !== objective
      || !agrees(image,snapshot)) return null;
    const { phase,attempt,events } = state;
    if (phase === 'failed' && action === 'retry') {
      const old = Object.freeze({ attempt,action:state.action,events });
      return state = fresh(attempt+1,[...state.stale,old]);
    }
    if (phase === 'ready' && typeof action === 'object' && action?.type === 'run') {
      const result = runMplsTrial('express',expressStart(),action);
      if (result.outcome !== 'accepted' && result.outcome !== 'rejected') return null;
      return state = Object.freeze({ ...state,phase:result.outcome === 'accepted' ? 'compare':'failed',
        events:result.events,action:freezeMigration(structuredClone(action)) });
    }
    if (phase !== 'compare' || action !== 'file' || !state.action) return state;
    const result = runMplsTrial('express',expressStart(),state.action), fields = summary(result);
    if (!fields || !agrees(events,result.events) || !submit([{ stepId:'field-18',kind:'proof',fields }],attempt).ok) return null;
    return state = Object.freeze({ ...state,phase:'proven',fields });
  }
  return Object.freeze({ get state() { return state; },advance,dispose() { disposed = true; } });
}
export type ExpressVisit = NonNullable<ReturnType<typeof expressVisit>>;
