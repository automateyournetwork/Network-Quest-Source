// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { runStoneTrial, type StoneAction, type StoneEvent } from '../../domain/network/runestones.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

const room = 'spec007:W19', objective = 'spec007:O19';
export const stones = Object.freeze([
  {prompt:'exact-canonical',text:'2001:0DB8:0000:0000:0000:FF00:0042:8329',referenceHex128:'20010db8000000000000ff0000428329'},
  {prompt:'exact-canonical',text:'2001:db8:0:0:1:0:0:1',referenceHex128:'20010db8000000000001000000000001'},
  {prompt:'exact-canonical',text:'2001:db8:0:1:1:1:1:1',referenceHex128:'20010db8000000010001000100010001'},
  {prompt:'valid-syntax',text:'2001:db8::1::1'},
  {prompt:'equal-bits',left:'2001:db8:19:0:200:5eff:fe00:530a',right:'2001:db8:19::200:5eff:fe00:530a'},
  {prompt:'iid-value-and-exact-address',prefix:'2001:db8:19::/64',mac:'00:00:5e:00:53:0a'},
] as const);
for (const stone of stones) Object.freeze(stone);
const verbs = ['render','render','render','classify','compare','construct'];
interface Reading {
  readonly attempt:number;
  readonly index:number;
  readonly answer:Readonly<StoneAction>;
  readonly events:readonly Readonly<StoneEvent>[];
}
interface State {
  readonly phase:'ready'|'failed'|'review'|'proven';
  readonly attempt:number;
  readonly accepted:readonly Reading[];
  readonly failed:Reading|null;
  readonly stale:readonly Reading[];
  readonly fields:Readonly<WildernessFields>|null;
}

// Only the observed, normalized IID and canonical literal fit the issued
// compact proof. Recheck every inscription first, including the earlier ones
// that remained correct when a later stone was retried.
function summary(readings:readonly Reading[]) {
  if (readings.length !== stones.length) return null;
  for (const [index,reading] of readings.entries()) {
    const result = runStoneTrial(stones[index],reading.answer);
    if (reading.index !== index || result.outcome !== 'accepted' || !result.residual.proof ||
      !agrees(result.events,reading.events)) return null;
  }
  const [derived,iid,source,answer,spelling] = readings.at(-1)!.events;
  if (derived?.type !== 'iid.derived' || iid?.type !== 'iid.compared' || !iid.sameBits ||
    source?.type !== 'address.read' || !source.valid || answer?.type !== 'address.read' || !answer.valid ||
    spelling?.type !== 'spelling.compared' || !spelling.sameBits || !spelling.exact ||
    answer.hex128.slice(16) !== derived.iidHex) return null;
  return Object.freeze({iid:derived.iid,canonical:answer.canonical});
}

export function gatesVisit(host:FieldworkHost) {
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
    if (proof?.stepId !== 'field-19') return null;
    update({phase:'proven',fields:proof.fields});
  }

  function advance(action:StoneAction|'file'|'retry',expected:State):State|null {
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
      if (!fields || !submit([{stepId:'field-19',kind:'proof',fields}],attempt).ok) return null;
      return update({phase:'proven',fields});
    }
    const index = accepted.length;
    if (phase !== 'ready' || !action || typeof action !== 'object' || action.type !== verbs[index]) return state;
    const answer = Object.freeze({...action});
    const result = runStoneTrial(stones[index],answer);
    if (result.outcome !== 'accepted' && result.outcome !== 'rejected') return null;
    const events = Object.freeze(result.events.map(e => Object.freeze(e)));
    const reading = Object.freeze({attempt,index,answer,events});
    if (result.outcome === 'rejected') return update({phase:'failed',failed:reading});
    return update({phase:index+1 === stones.length ? 'review':'ready',accepted:Object.freeze([...accepted,reading])});
  }
  return Object.freeze({get state() { return state; },advance,dispose() { disposed = true; }});
}
export type GatesVisit = NonNullable<ReturnType<typeof gatesVisit>>;
