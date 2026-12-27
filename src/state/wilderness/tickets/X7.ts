// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { freeze } from '../../../domain/network/incident-routing.ts';
import { keys } from '../../../domain/network/nat64-model.ts';
import { own, policy, sameId, steps } from '../../../services/wilderness-rules.ts';
import { agrees } from '../../city-outcomes.ts';
import type { WildernessEvidence, WildernessSnapshot } from '../campaign-types.ts';
import { beginFieldwork, type FieldworkHost } from '../fieldwork.ts';
import { admitWildernessCampaign } from '../postern.ts';
import { samples, serviceSettings, serviceTrial, type ServiceFinding, type ServiceSample, type ServiceTrial } from './service-trial.ts';

const home='spec007:W24', id='spec007:X7', stepId='service';
const observers=['ping','rules','desk'] as const;
type Observer=typeof observers[number];
type Setup=Readonly<{type:'start';sample:ServiceSample;route:'home'|'loan'}>;
export type ServiceAction=Setup|Observer|{type:'file';finding:ServiceFinding}|'retry'|'change';
type Reading=ServiceTrial['readings'][number];
interface Trial {
  readonly setup:Setup|null;
  readonly readings:readonly Reading[];
  readonly attempt:number;
  readonly revision:number;
  readonly events:readonly object[];
  readonly reason:string|null;
}
interface State extends Trial {
  readonly phase:'ready'|'read'|'compare'|'failed'|'proven';
  readonly missing:readonly Observer[];
  readonly proof:WildernessEvidence|null;
  readonly stale:readonly Trial[];
}

// Both local instruments return the same summary at field-24. The
// Waypost clock, VRF and supplied listener belong to the visit only.
function candidate(image:WildernessSnapshot,state:State,fields:NonNullable<ServiceTrial['fields']>) {
  const ledger=image.episodes.spec007,run=ledger.activeRun!,segment=run.activeSegment;
  const {proofs,journal}=segment;
  const rule=steps[id]?.[stepId]?.find(r=>r.roomId===home && r.sourceRoomId===home && r.route==='field' &&
    r.scope==='station' && r.kind==='proof' && agrees(fields,r.fields));
  const profile=rule && own(policy.profiles,rule.profileId);
  if(!rule || profile?.source!=='T026' || profile.key!=='X7' || proofs[id]) return null;
  const {roomId,sourceRoomId,route,modelId,modelVersion,profileId,profileVersion,scope,observer,configuration,kind,layer,family,vrf,atMs}=rule;
  const row:WildernessEvidence={id:crypto.randomUUID(),subjectId:id,stepId,roomId,sourceRoomId,route,modelId,modelVersion,
    profileId,profileVersion,scope,observer,configuration,kind,layer,family,vrf,atMs,attempt:state.attempt,
    configurationRevision:state.revision,fixtureHash:profile.fixtureHash,basisIds:[],staleReason:null,fields};
  const activeSegment={...segment,journal:{...journal,evidence:[...journal.evidence,row]},proofs:{...proofs,[id]:row.id}};
  const spec007={...ledger,activeRun:{...run,activeSegment}};
  return admitWildernessCampaign({...image,episodes:{...image.episodes,spec007}});
}

export function beginX7(host:FieldworkHost) {
  const original=host.current(),work=beginFieldwork(host,home);
  if(!original || !work.ok || host.current()!==original) return null;
  const {snapshot,run}=work;
  const {journal,proofs}=run.activeSegment;
  const prior=journal.evidence.filter(e=>e.subjectId===id).at(-1);
  const proof=journal.evidence.find(e=>e.subjectId===id && sameId(e.id,proofs[id]))??null;
  let disposed=false;
  function current() {
    const play=host.access.play;
    return !disposed && play?.roomId===home && play.objectiveId==='spec007:O24' && play.bindingId==='spec007:EW-B2'
      && host.current()===original && agrees(original,snapshot);
  }
  if(!current()) return null;
  const empty={setup:null,readings:[],missing:[],events:[],reason:null} as const;
  let state:State=freeze({...empty,phase:proof?'proven':'ready',proof,stale:[],revision:prior?.configurationRevision??0,
    attempt:proof?.attempt??(prior?.attempt??0)+1});
  function update(changes:Partial<State>) { return state=freeze({...state,...changes}); }

  function advance(action:ServiceAction,expected:State):State|null {
    if(expected!==state) return state;
    if(!current()) return null;
    const {phase,setup,missing,attempt,revision,events,reason,readings}=state;
    if((action==='retry' || action==='change') && phase!=='ready') {
      // An existing receipt stays current during practice.
      const stale=setup?[...state.stale,{setup,attempt,revision,events,readings,reason:reason??action}]:state.stale;
      // A return-route change and reversal retire the sample twice.
      return update({...empty,phase:'ready',stale,attempt:attempt+Number(action==='retry'),revision:revision+(action==='change'?2:0)});
    }
    if(phase==='ready' && typeof action==='object') {
      if(!keys(action,'type','route','sample') || action.type!=='start' || !samples.includes(action.sample)
        || !['home','loan'].includes(action.route)) return null;
      return update({phase:'read',setup:{...action},missing:observers});
    }
    if(!setup || (phase!=='read' && phase!=='compare')) return state;
    const measure=serviceSettings(setup.sample);
    if(phase==='read' && typeof action==='string' && action!=='retry' && action!=='change' && missing.includes(action)) {
      const trial=serviceTrial(measure);
      if(trial?.outcome!=='observed') return null;
      const left=missing.filter(o=>o!==action);
      const shown=trial.readings.filter(r=>!left.includes(r.observer));
      return update({phase:left.length?'read':'compare',missing:left,events:shown,readings:shown});
    }
    if(phase!=='compare' || typeof action!=='object' || !keys(action,'type','finding') || action.type!=='file') return state;
    const trial=serviceTrial(measure,action.finding);
    if(!trial || trial.outcome==='authoring-error' || trial.outcome==='observed' || !agrees(trial.readings,events)) return null;
    if(!trial.fields) return update({phase:'failed',reason:trial.reason,events:trial.events});
    // Once filed, alternate cases are practice. Never replace a retained
    // lead, change a signature or add a second copy to the journal.
    if(proof) return update({phase:'proven',events:trial.events});
    const next=candidate(snapshot,state,trial.fields);
    if(!next || !current() || !host.replace(original!,next)) return null;
    return update({phase:'proven',events:trial.events,proof:next.episodes.spec007.activeRun!.activeSegment.journal.evidence.at(-1)!});
  }
  return Object.freeze({get state(){return state;},advance,dispose(){disposed=true;}});
}
export type ServiceVisit=NonNullable<ReturnType<typeof beginX7>>;
