// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { bgpCouncil, phoenixStart, runBgpTrial, treatyStart,
  type BgpAction, type BgpResult, type OriginState } from '../../domain/network/bgp.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

const order = {
  choose: ['choose','remove'],
  remove: ['remove-treaty','origins'],
  origins: ['label-origins','compare'],
} as const;
type Step = keyof typeof order;
export type ParliamentAction = 'inspect' | 'file' | 'retry' | BgpAction;
interface Attempt {
  readonly attempt: number;
  readonly inspection: BgpResult | null;
  readonly readings: Readonly<Partial<Record<Step,BgpResult>>>;
}
interface State extends Attempt {
  readonly phase: 'ready' | Step | 'compare' | 'failed' | 'proven';
  readonly fields: Readonly<WildernessFields> | null;
  readonly stale: readonly Attempt[];
}
function fresh(attempt: number, stale: readonly Attempt[]): State {
  return Object.freeze({ phase:'ready',attempt,stale:Object.freeze(stale),fields:null,
    inspection:null,readings:Object.freeze({}) });
}

// Field 14 retains the treaty vote. The comparison without the treaty
// is evidence about that decision, never a change to the saved policy.
function summary({ choose, remove, origins }: Attempt['readings']) {
  if (!choose || !remove || !origins || ![choose,remove,origins].every(r =>
    r.outcome === 'accepted' && r.residual.credit === 'core-evidence')) return null;
  const { selected, decision:decisive } = choose.residual;
  const changed = remove.events.find(e => e.type === 'policy.removed');
  if (typeof selected !== 'string' || typeof decisive !== 'string' || changed?.['path'] !== selected ||
    remove.residual['selected'] === selected || changed['newLocalPref'] !== bgpCouncil.defaultLocalPref) return null;
  const states = origins.residual['states'] as Record<string,OriginState>;
  return Object.freeze({ selected,decisive,origins:Object.freeze(phoenixStart().routes.map(row => states[row.id]!)) });
}

const room = 'spec007:W14', objective = 'spec007:O14';
export function parliamentVisit(host: FieldworkHost) {
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok) return null;
  const { snapshot,run,submit } = work;
  let state = fresh(work.attempt,[]), disposed = false;
  function update(change: Partial<State>) {
    return state = Object.freeze({ ...state,...change });
  }
  if (work.completed) {
    const { journal,proofs } = run.activeSegment;
    const proof = journal.evidence.find(row => sameId(row.id,proofs[objective]));
    if (proof?.stepId !== 'field-14') return null;
    update({ phase:'proven',fields:proof.fields });
  }
  function advance(action: ParliamentAction, current: State): State | null {
    if (state !== current || state.phase === 'proven') return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image,snapshot)) return null;
    const { phase,attempt,inspection,readings } = state;
    if (phase === 'failed') {
      if (action !== 'retry') return state;
      return state = fresh(attempt + 1,[...state.stale,Object.freeze({ attempt,inspection,readings })]);
    }
    if (phase === 'ready') {
      if (action !== 'inspect') return state;
      const card = runBgpTrial('council',treatyStart(),{ type:'inspect',card:bgpCouncil.readOnlyCard });
      return card.outcome === 'observed' ? update({ phase:'choose',inspection:card }) : null;
    }
    if (phase === 'compare') {
      if (action !== 'file') return state;
      const fields = summary(readings);
      if (!fields || !submit([{ stepId:'field-14',kind:'proof',fields }],attempt).ok) return null;
      return update({ phase:'proven',fields });
    }
    const [kind,next] = order[phase];
    if (typeof action !== 'object' || action?.type !== kind) return state;
    const trial = phase === 'origins' ? runBgpTrial('phoenix',phoenixStart(),action)
      : runBgpTrial('council',treatyStart(readings.choose?.residual['selected'] as string | undefined),action);
    if (trial.outcome !== 'accepted' && trial.outcome !== 'rejected') return null;
    if (phase === 'choose' && !agrees(inspection?.events,trial.events.slice(0,-1))) return null;
    if (trial.outcome === 'accepted' && trial.residual.credit !== 'core-evidence') return null;
    return update({ phase:trial.outcome === 'accepted' ? next : 'failed',
      readings:Object.freeze({ ...readings,[phase]:trial }) });
  }
  return Object.freeze({ get state() { return state; },advance,dispose() { disposed = true; } });
}

export type ParliamentVisit = NonNullable<ReturnType<typeof parliamentVisit>>;
