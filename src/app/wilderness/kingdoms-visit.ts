// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { runScopeTrial, type ScopeEvent, type Trip } from '../../domain/network/ipv6-scope.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { checkClaims } from './kingdoms-cards.ts';

const room = 'spec007:W20', objective = 'spec007:O20';
export const journeys = Object.freeze(['routed','neighbor','site'] as const);
export const steps = Object.freeze(['First launch','Watch','Cove','Inn','Three shores','Chimes','Final parcel']);
export type Proposal =
  | {type:'predict';result:'drop'|'arrival'|'reply'}
  | {type:'choose';source:string;interface:string}
  | {type:'roles';picks:readonly string[]};
interface Reading {
  readonly attempt:number;
  readonly index:number;
  readonly answer:Readonly<Proposal>;
  readonly events:readonly Readonly<ScopeEvent>[];
}
interface State {
  readonly phase:'ready'|'failed'|'review'|'proven';
  readonly attempt:number;
  readonly accepted:readonly Reading[];
  readonly failed:Reading|null;
  readonly stale:readonly Reading[];
  readonly fields:Readonly<WildernessFields>|null;
}

export const journeyQuestion = (trip:Trip) => ({prompt:'choose-and-test',trip,sitePolicy:'tables.sitePolicy',probeCount:0});
function assess(index:number,answer:Proposal) {
  if (index === 0 && answer.type === 'predict' && ['drop','arrival','reply'].includes(answer.result)) {
    // A good prediction of the rejected send is never a successful delivery.
    const result = runScopeTrial(journeyQuestion('routed'),{type:'choose',source:'fe80::e1',interface:'eth0'});
    if (!result.residual.scopeError || result.residual.echoReply || !result.events.some(e=>e.type === 'error.received')) return null;
    return {ok:answer.result === 'drop',events:result.events};
  }
  const trip = journeys[index-1];
  if (trip && answer.type === 'choose') {
    const result = runScopeTrial(journeyQuestion(trip),answer);
    if (!result.residual.assessed) return null;
    return {ok:result.residual.proof === trip && !!result.residual.echoReply,events:result.events};
  }
  return index >= 4 && answer.type === 'roles' ? checkClaims(index,answer.picks):null;
}

// Replay the seven decisions before deriving the issued fields from the
// confirmed Echo Replies. A failed prediction or a station can never file.
function summary(readings:readonly Reading[]) {
  if (readings.length !== steps.length) return null;
  const fields:Record<string,string> = {};
  for (const [index,item] of readings.entries()) {
    const result = assess(index,item.answer);
    if (!result?.ok || index !== item.index || !agrees(result.events,item.events)) return null;
    const trip = journeys[index-1];
    if (!trip) continue;
    const source = item.events[0], reply = item.events.at(-2);
    if (source?.type !== 'source.checked' || !source.assigned || reply?.type !== 'reply.received' ||
      reply.destination !== source.source || reply.interface !== source.interface || reply.interface !== 'eth0') return null;
    fields[trip] = reply.destination;
    fields['port'] = reply.interface;
  }
  return Object.freeze(fields);
}

export function kingdomsVisit(host:FieldworkHost) {
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok || image !== host.current()) return null;
  const {run,snapshot,submit} = work;
  let disposed = false;
  let state:State = Object.freeze({phase:'ready',attempt:work.attempt,accepted:Object.freeze([]),failed:null,
    stale:Object.freeze([]),fields:null});
  function update(changes:Partial<State>) {
    return state = Object.freeze({...state,...changes});
  }
  if (work.completed) {
    const {journal,proofs} = run.activeSegment;
    const proof = journal.evidence.find(e => sameId(e.id,proofs[objective]));
    if (proof?.stepId !== 'field-20') return null;
    update({phase:'proven',fields:proof.fields});
  }

  function advance(action:Proposal|'file'|'retry',expected:State):State|null {
    if (state !== expected || state.phase === 'proven') return state;
    const play = host.access.play;
    if (disposed || image !== host.current() || play?.roomId !== room || play.objectiveId !== objective ||
      !agrees(image,snapshot)) return null;
    const {phase,attempt,accepted,failed,stale} = state;
    if (phase === 'failed' && failed && action === 'retry') {
      return update({phase:'ready',attempt:attempt+1,failed:null,stale:Object.freeze([...stale,failed])});
    }
    if (phase === 'review' && action === 'file') {
      const fields = summary(accepted);
      if (!fields || !submit([{stepId:'field-20',kind:'proof',fields}],attempt).ok) return null;
      return update({phase:'proven',fields});
    }
    const index = accepted.length;
    if (phase !== 'ready' || !action || typeof action !== 'object') return state;
    if (action.type === 'roles' && !Array.isArray(action.picks)) return state;
    const answer = Object.freeze(action.type === 'roles' ? {...action,picks:Object.freeze([...action.picks])}:{...action});
    const result = assess(index,answer);
    if (!result) return state;
    const events = Object.freeze(result.events.map(e => {
      if (e.type === 'role.shown') Object.freeze(e.facts);
      if (e.type === 'choice.blocked') Object.freeze(e.eligibleSources);
      return Object.freeze(e);
    }));
    const reading = Object.freeze({attempt,index,answer,events});
    if (!result.ok) return update({phase:'failed',failed:reading});
    return update({phase:index+1 === steps.length ? 'review':'ready',accepted:Object.freeze([...accepted,reading])});
  }
  return Object.freeze({get state() { return state; },advance,dispose() { disposed = true; }});
}
export type KingdomsVisit = NonNullable<ReturnType<typeof kingdomsVisit>>;
