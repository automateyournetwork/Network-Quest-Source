// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { ministryStart, ritaStart, runPolicyTrial, type LibraryPlan, type PolicyResult,
  type SeparationPlan, type Village } from '../../domain/network/policy.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

export type Compact = Parameters<typeof ministryStart>[0];
type Repair = { type:'prepare'; form:'named'|'numbered'; plan:LibraryPlan; predictReplies:readonly Village[] };
type Relay = Pick<SeparationPlan,'compareReverse'|'redistribute'|'denyTag'> & { type:'relay'; tag:boolean };
export type MinistryAction = 'inspect' | 'retry' | 'file' | Repair | Relay;
interface Attempt {
  readonly attempt: number;
  readonly reading: PolicyResult | null;
}
interface State extends Attempt {
  readonly phase: 'unsigned' | 'ready' | 'plan' | 'relay' | 'failed' | 'compare' | 'proven';
  readonly fields: Readonly<WildernessFields> | null;
  readonly stale: readonly Attempt[];
}

const room = 'spec007:W15', objective = 'spec007:O15';
function summary({ events,residual,outcome }: PolicyResult, plan: SeparationPlan) {
  if (outcome !== 'accepted' || residual.newProof !== objective) return null;
  const west = events.find(e => e.type === 'route.exported');
  const east = events.find(e => e.type === 'feedback.suppressed');
  const tag = west?.['tag'], redistribute = west?.['source'];
  if (!east || typeof tag !== 'number' || east['denyTag'] !== tag || typeof redistribute !== 'string' || redistribute !== plan.redistribute) return null;
  const replies = (residual['delivered'] as {vrf:Village}[]).map(row=>row.vrf);
  const asymmetric = (residual['sourceChecks'] as SeparationPlan['compareReverse']).asymmetric;
  return Object.freeze({ redistribute,replies:Object.freeze(replies),acl:plan.aclOrder,
    returnBy:Object.freeze(plan.identifyReturnBy),asymmetric,tag });
}

export function ministryVisit(host: FieldworkHost) {
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok) return null;
  const { run, snapshot, submit } = work;
  const { choices, proofs, journal } = run.activeSegment;
  const accord = choices['spec007:EW-B1']?.option ?? null;
  let state: State = Object.freeze({ phase:accord ? 'ready' : 'unsigned', attempt:work.attempt,
    stale:Object.freeze([]),fields:null,reading:null });
  let repair: Repair | undefined, proposal: SeparationPlan | undefined, disposed = false;
  function update(change: Partial<State>) {
    return state = Object.freeze({ ...state,...change });
  }
  if (work.completed) {
    const proof = journal.evidence.find(row=>sameId(row.id,proofs[objective]));
    if (!accord || proof?.stepId !== 'field-15') return null;
    update({ phase:'proven',fields:proof.fields });
  }

  function advance(action: MinistryAction, current: State): State | null {
    if (state !== current || state.phase === 'proven' || !accord) return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image,snapshot)) return null;
    const { phase,attempt,reading } = state;
    switch (phase) {
      case 'unsigned': return state;
      case 'ready': return action === 'inspect' ? update({ phase:'plan' }) : state;
      case 'plan': {
        if (typeof action !== 'object' || action?.type !== 'prepare') return state;
        if (action.plan?.type !== 'trace-library') return null;
        const trace = runPolicyTrial('Ministry',ministryStart(accord,action.form),action.plan);
        if (trace.outcome !== 'observed' || trace.residual.newProof) return null;
        repair = structuredClone(action);
        return update({ phase:'relay',reading:trace });
      }
      case 'relay': {
        if (!repair || !reading || typeof action !== 'object' || action?.type !== 'relay') return state;
        if (typeof action.tag !== 'boolean') return null;
        // West always exports the signed backbone. The predicted source is an answer only.
        const { redistribute,denyTag,compareReverse } = action;
        const plan: SeparationPlan = { ...repair.plan,type:'separate',predictReplies:repair.predictReplies,
          redistribute,denyTag,compareReverse,setTag:action.tag ? ritaStart(accord).setTag : null };
        const trial = runPolicyTrial('Ministry',ministryStart(accord,repair.form),plan);
        if (!agrees(reading.events,trial.events.slice(0,reading.events.length))) return null;
        if (trial.outcome === 'rejected') return update({phase:'failed',reading:trial});
        if (trial.outcome !== 'accepted' || trial.residual.newProof !== objective) return null;
        proposal = structuredClone(plan);
        return update({ phase:'compare',reading:trial });
      }
      case 'failed': {
        if (action !== 'retry') return state;
        repair = proposal = undefined;
        return update({ phase:'ready',attempt:attempt+1,reading:null,
          stale:Object.freeze([...state.stale,Object.freeze({ attempt,reading })]) });
      }
      case 'compare': {
        if (action !== 'file' || !proposal || !repair) return state;
        const trial = runPolicyTrial('Ministry',ministryStart(accord,repair.form),proposal);
        const fields = summary(trial,proposal);
        if (!fields || !agrees(reading,trial) || !submit([{stepId:'field-15',kind:'proof',fields}],attempt).ok) return null;
        return update({ phase:'proven',fields });
      }
    }
  }
  return Object.freeze({ accord, get state() { return state; }, advance, dispose() { disposed = true; } });
}
export type MinistryVisit = NonNullable<ReturnType<typeof ministryVisit>>;
