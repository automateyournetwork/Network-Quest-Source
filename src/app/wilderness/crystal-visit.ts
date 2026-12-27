// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { adj6Start, dual6Start, mtu6Start, runIpv6RoutingTrial, spf6Start, static6Start,
  type Ipv6RoutingAction, type Ipv6RoutingEvent, type Ipv6RoutingResult } from '../../domain/network/ipv6-routing.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { freezeMigration } from '../../state/save-migrations.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

const room = 'spec007:W22', objective = 'spec007:O22';
export type CrystalAccord = Parameters<typeof adj6Start>[0];
export interface CrystalReading {
  readonly attempt:number;
  readonly action:Readonly<Ipv6RoutingAction>;
  readonly events:readonly Ipv6RoutingEvent[];
}
interface State {
  readonly phase:'unsigned'|'ready'|'failed'|'review'|'proven';
  readonly attempt:number;
  readonly readings:readonly CrystalReading[];
  readonly failed:CrystalReading|null;
  readonly stale:readonly (readonly CrystalReading[])[];
  readonly fields:Readonly<WildernessFields>|null;
}

// Only these four T138 components can produce a report. The fourth is
// interactive: stop at the validated PTB, then rerun that probe with
// the player's source repair. Inspection and comparison stay outside.
function measure(accord:CrystalAccord,index:number,action:Ipv6RoutingAction):Ipv6RoutingResult|undefined {
  if (index===0 && action.type==='configure-static') return runIpv6RoutingTrial('static',static6Start(),action);
  if (index===1 && action.type==='form') return runIpv6RoutingTrial('adj',adj6Start(accord),action);
  if (index===2 && action.type==='repair') {
    if ('predictD' in action || ('selectAccord' in action && action.selectAccord==='Link-State')) {
      return runIpv6RoutingTrial('spf',spf6Start(accord),action);
    }
    return runIpv6RoutingTrial('dual',dual6Start(accord),action);
  }
  if (action.type==='send' && ((index===3 && !('retest' in action)) ||
    (index===4 && 'retest' in action && action.predict==='drop-and-ptb'))) {
    return runIpv6RoutingTrial('mtu',mtu6Start(),action);
  }
}

function assess(accord:CrystalAccord,index:number,action:Ipv6RoutingAction) {
  const result = measure(accord,index,action);
  if (!result) return undefined;
  if (result.outcome==='authoring-error' || result.outcome==='observed') return null;
  const {events,residual} = result;
  if (index===3 && result.outcome==='rejected' && 'sourceRetestPending' in residual && residual.sourceRetestPending) {
    const stop = events.at(-1);
    if (stop?.type==='prediction.rejected' && stop.reason==='source-retest-required') {
      return {ok:true,events:Object.freeze(events.slice(0,-1))};
    }
  }
  if (result.outcome==='rejected') return {ok:false,events};
  return residual.credit==='component-only' ? {ok:true,events}:null;
}

function summary(accord:CrystalAccord,{attempt,readings}:State) {
  if (readings.length!==5) return null;
  for (const [i,reading] of readings.entries()) {
    const result = assess(accord,i,reading.action);
    if (attempt!==reading.attempt || !result?.ok || !agrees(result.events,reading.events)) return null;
  }
  const [exits,skywalk,backbone,probe,retest] = readings;
  const route = exits!.events.find(e=>e.type==='static.installed' && e.route.prefix==='::/0');
  const id = skywalk!.events.find(e=>e.type==='router-id.configured');
  const hello = skywalk!.events.find(e=>e.type==='hello.pair');
  const peer = skywalk!.events.at(-1);
  const last = backbone!.events.at(-1);
  const after = accord==='Link-State' && last?.type==='spf.routes' ? last.rows['D']?.paths :
    accord==='DUAL' && last?.type==='route.installed' ? [last.route.successor] : null;
  const reply = probe!.events.find(e=>e.type==='icmpv6.generated');
  const delivered = retest!.events.at(-1);
  if (route?.type!=='static.installed' || !id || !hello || peer?.type!=='neighbor.state' || peer.value!=='Full' ||
    !after || reply?.packet!=='ptb' || probe!.events.at(-1)?.type!=='source.pmtu' ||
    !agrees(probe!.events,retest!.events.slice(0,probe!.events.length)) || delivered?.type!=='application.joined') return null;
  return freezeMigration({defaultVia:route.route.via,port:route.route.interface,ospfv3Peer:peer.value,routerId:id.id,
    linkLocal:hello.addresses[0],backbone:accord==='Link-State'?'OSPFv3':'EIGRP for IPv6',after,
    tooBig:[reply.messageType,reply.code]});
}

export function crystalVisit(host:FieldworkHost) {
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok || image!==host.current()) return null;
  const {run,snapshot,submit} = work;
  const {choices,journal,proofs} = run.activeSegment;
  const accord = choices['spec007:EW-B1']?.option ?? null;
  let state:State = Object.freeze({phase:accord?'ready':'unsigned',attempt:work.attempt,readings:Object.freeze([]),
    stale:Object.freeze([]),failed:null,fields:null});
  let disposed = false;
  function update(change:Partial<State>) {
    return state = Object.freeze({...state,...change});
  }
  if (work.completed) {
    const proof = journal.evidence.find(row=>sameId(row.id,proofs[objective]));
    if (!accord || proof?.stepId!=='field-22') return null;
    update({phase:'proven',fields:proof.fields});
  }
  function advance(action:Ipv6RoutingAction|'retry'|'file',expected:State):State|null {
    if (!accord || expected!==state || state.phase==='proven') return state;
    const play = host.access.play;
    if (disposed || host.current()!==image || play?.roomId!==room || play.objectiveId!==objective ||
      !agrees(image,snapshot)) return null;
    const {phase,attempt,readings,stale,failed} = state;
    if (phase==='failed' && failed && action==='retry') {
      return update({phase:'ready',attempt:attempt+1,readings:Object.freeze([]),failed:null,
        stale:Object.freeze([...stale,Object.freeze([...readings,failed])])});
    }
    if (phase==='review' && action==='file') {
      const fields = summary(accord,state);
      if (!fields || !submit([{stepId:'field-22',kind:'proof',fields}],attempt).ok) return null;
      return update({phase:'proven',fields});
    }
    if (phase!=='ready' || !action || typeof action!=='object') return state;
    const result = assess(accord,readings.length,action);
    if (result===undefined) return state;
    if (!result) return null;
    const reading = Object.freeze({attempt,action:freezeMigration(structuredClone(action)),events:result.events});
    if (!result.ok) return update({phase:'failed',failed:reading});
    return update({phase:readings.length===4?'review':'ready',readings:Object.freeze([...readings,reading])});
  }
  return Object.freeze({accord,get state(){return state;},advance,dispose(){disposed=true;}});
}
export type CrystalVisit = NonNullable<ReturnType<typeof crystalVisit>>;
