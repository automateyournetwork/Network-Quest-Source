// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { bridgeStart, dns64Start, nativeStart, runNat64Trial, type Nat64Action, type Nat64Event } from '../../domain/network/nat64.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { freezeMigration } from '../../state/save-migrations.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

const room='spec007:W23', objective='spec007:O23';
export interface UniversesReading {
  readonly attempt:number;
  readonly action:Nat64Action;
  readonly events:readonly Nat64Event[];
}
interface State {
  readonly phase:'ready'|'failed'|'review'|'proven';
  readonly attempt:number;
  readonly readings:readonly UniversesReading[];
  readonly failed:UniversesReading|null;
  readonly stale:readonly (readonly UniversesReading[])[];
  readonly fields:Readonly<WildernessFields>|null;
  readonly translated:Readonly<WildernessFields>|null;
}

export function answer(readings:readonly UniversesReading[]) {
  const last=readings[0]?.events.at(-1);
  return last?.type==='dns.synthesized'?last.address:null;
}

// The DNS result feeds a new exchange. Carry an unrelated active binding
// so that the caller has to distinguish the two outside UDP ports.
function measure(readings:readonly UniversesReading[],action:Nat64Action) {
  if(readings.length===0 && action.type==='synthesize') return runNat64Trial('dns',dns64Start(),action);
  const address=answer(readings);
  if(address && readings.length===1 && action.type==='exchange') {
    return runNat64Trial('bridge',bridgeStart(address,true),action);
  }
  if(readings.length===2 && action.type==='select') return runNat64Trial('native',nativeStart(),action);
}

// Recheck component credit and the actual trace before issuing either
// journal row. Never take the binding or client from a prediction.
function summarize({attempt,readings}:State) {
  if(readings.length!==3) return null;
  for(const [i,r] of readings.entries()) {
    const result=measure(readings.slice(0,i),r.action);
    if(r.attempt!==attempt || result?.outcome!=='accepted' || result.residual.credit!=='component-only' ||
      !agrees(r.events,result.events)) return null;
  }
  const synth=answer(readings), events=readings[1]!.events;
  const sent=events.find(e=>e.type==='request.v6'), created=events.find(e=>e.type==='bib.created');
  const wire=events.find(e=>e.type==='request.v4'), matched=events.find(e=>e.type==='bib.matched');
  const reply=events.find(e=>e.type==='reply.v6'), received=events.at(-1);
  const native=readings[2]!.events, out=native.find(e=>e.type==='native.request'), back=native.at(-1);
  if(!synth || !sent || !created || !wire || !matched || !reply || received?.type!=='client.received' ||
    sent.packet.dst[0]!==synth || !agrees(created.row,matched.row) || created.row.id!==wire.binding ||
    wire.binding!==reply.binding || wire.session!==reply.session || !agrees(reply.packet,received.packet) ||
    !agrees(sent.packet.src,received.packet.dst) || !agrees(sent.packet.dst,received.packet.src) ||
    out?.type!=='native.request' || back?.type!=='native.reply' || out.dst!==wire.packet.dst[0] || out.src!==back.dst || out.dst!==back.src) return null;
  const {binding,session,packet:{src,dst}}=wire;
  return freezeMigration({translated:{binding,session,src,dst},fields:{synth,binding,session,request:sent.packet.src,
    replyAtMs:received.atMs,receivedBy:received.packet.dst,native:'direct'}});
}

export function universesVisit(host:FieldworkHost) {
  const image=host.current(), work=beginFieldwork(host,room);
  if(!image || !work.ok || host.current()!==image) return null;
  const {run,snapshot,submit}=work;
  let state:State=Object.freeze({phase:'ready',attempt:work.attempt,readings:Object.freeze([]),failed:null,
    stale:Object.freeze([]),fields:null,translated:null});
  let disposed=false;
  function update(change:Partial<State>) {
    return state=Object.freeze({...state,...change});
  }
  if(work.completed) {
    const {proofs,journal:{evidence}}=run.activeSegment;
    const proof=evidence.find(r=>sameId(r.id,proofs[objective]));
    const source=evidence.find(r=>sameId(r.id,proof?.basisIds[0]));
    if(proof?.stepId!=='field-23' || source?.stepId!=='translated' || source.attempt!==proof.attempt) return null;
    update({phase:'proven',fields:proof.fields,translated:source.fields});
  }
  function advance(action:Nat64Action|'retry'|'file',expected:State):State|null {
    if(expected!==state || state.phase==='proven') return state;
    const play=host.access.play;
    if(disposed || host.current()!==image || play?.roomId!==room || play.objectiveId!==objective ||
      !agrees(image,snapshot)) return null;
    const {phase,attempt,readings,stale,failed}=state;
    if(phase==='failed' && failed && action==='retry') {
      return update({phase:'ready',attempt:attempt+1,readings:Object.freeze([]),failed:null,
        stale:Object.freeze([...stale,Object.freeze([...readings,failed])])});
    }
    if(phase==='review' && action==='file') {
      const report=summarize(state);
      if(!report || !submit([
        {stepId:'translated',kind:'observed',fields:report.translated},
        {stepId:'field-23',kind:'proof',fields:report.fields,basis:['translated']},
      ],attempt).ok) return null;
      return update({phase:'proven',...report});
    }
    if(phase!=='ready' || !action || typeof action!=='object') return state;
    const result=measure(readings,action);
    if(!result || result.outcome==='observed') return state;
    if(result.outcome==='authoring-error') return null;
    const reading=Object.freeze({attempt,action:freezeMigration(structuredClone(action)),events:result.events});
    if(result.outcome==='rejected') return update({phase:'failed',failed:reading});
    return update({phase:readings.length===2?'review':'ready',readings:Object.freeze([...readings,reading])});
  }
  return Object.freeze({get state(){return state;},advance,dispose(){disposed=true;}});
}
export type UniversesVisit=NonNullable<ReturnType<typeof universesVisit>>;
