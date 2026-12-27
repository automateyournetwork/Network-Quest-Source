// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { own, policy, sameId, steps } from '../../../services/wilderness-rules.ts';
import { agrees } from '../../city-outcomes.ts';
import { freezeMigration } from '../../save-migrations.ts';
import type { WildernessEvidence, WildernessSnapshot } from '../campaign-types.ts';
import { beginFieldwork, type FieldworkHost } from '../fieldwork.ts';
import { admitWildernessCampaign } from '../postern.ts';
import { moveWilderness, worldLocation } from '../run.ts';
import { measureMessenger, messengerBaseline, reviewMessenger, type Family, type Finding,
  type Limits, type MessengerLeg, type Remedy } from './messenger-trial.ts';

const id='spec007:X6', west='spec007:W17', east='spec007:W23';
type Setup={type:'start';scope:'core'|'station';route:'loan'|'visit';remedy:Remedy};
export type MessengerAction=Setup | {type:'diagnose';finding:Finding} | {type:'test';limits:Limits}
  | 'reverse'|'cross'|'file'|'retry'|'change';
interface Trial {
  readonly attempt:number;
  readonly revision:number;
  readonly setup:Readonly<Setup>|null;
  readonly family:Family;
  readonly probes:ReturnType<typeof messengerBaseline>|null;
  readonly legs:readonly MessengerLeg[];
  readonly reason:string|null;
}
interface State extends Trial {
  readonly phase:'ready'|'diagnose'|'repair'|'reverse'|'cross'|'review'|'failed'|'proven';
  readonly canCross:boolean;
  readonly stale:readonly Trial[];
  readonly proof:WildernessEvidence|null;
  readonly report:ReturnType<typeof reviewMessenger>|null;
}

// These are measurements of the tunnel, never the edited sender MTU
// or sizes of the data segments. Only full trials reach this projection.
function readings(leg:MessengerLeg) {
  const [first,back]=leg.probes;
  if(!leg.reverse || leg.controls.length!==4 || !leg.retests.every(r=>r.ok) ||
    first.mtu!==back.mtu || first.filtered!==back.filtered ||
    first.finding!==back.finding || !agrees(first.error,back.error)) return null;
  const samples=(direction:'forward'|'reverse')=>leg.controls.filter(c=>c.direction===direction).map(c=>c.ip);
  return {icmp:[...first.error,first.mtu],mtu:first.mtu,outBytes:samples('forward'),backBytes:samples('reverse'),
    ...(leg.family==='IPv4'?{filtered:first.filtered}:{})};
}

function candidate(snapshot:WildernessSnapshot,{attempt,revision,setup,legs}:State) {
  const ledger=snapshot.episodes.spec007, run=ledger.activeRun!, segment=run.activeSegment;
  const {journal,proofs}=segment;
  const [four,six]=legs;
  if(!setup || !four || !six || legs.length!==2 || four.revision!==revision || four.remedy!==setup.remedy) return null;
  const report=reviewMessenger(four,six);
  if(report.reason) return null;
  const lead=report.events.find(event=>event.type==='lead.recorded');
  const udp=report.events.find(event=>event.type==='udp.control');
  const evidence=journal.evidence.map(e=>e.subjectId===id && !e.staleReason?{...e,staleReason:'retry' as const}:e);
  let previous:string|null=null;
  for(const leg of legs) {
    const fields=readings(leg), stepId=leg.family==='IPv4'?'tunnel-v4':'tunnel-v6';
    // Preserve the actual MSS observation alongside its IPv4 control.
    // The fixed path probes alone never establish how TCP was sized.
    if(fields && leg===four && setup.remedy==='MSS') {
      if(!lead || !('source' in lead && 'tag' in lead) || !udp || !('ip' in udp && 'received' in udp)) return null;
      Object.assign(fields,{source:lead.source,udpBytes:udp.ip,udpReceived:udp.received,lead:lead.tag});
    }
    const rule=steps[id]?.[stepId]?.find(r=>r.roomId===leg.room && r.sourceRoomId===leg.room &&
      r.scope===setup.scope && r.route==='field' && agrees(r.fields,fields));
    const profile=rule && own(policy.profiles,rule.profileId);
    if(!fields || !rule || !profile || profile.source!=='T026' || profile.key!=='X6') return null;
    const {roomId,sourceRoomId,route,modelId,modelVersion,profileId,profileVersion,configuration,
      scope,observer,layer,family,vrf,atMs,kind}=rule;
    const row:WildernessEvidence={id:crypto.randomUUID(),roomId,sourceRoomId,subjectId:id,stepId,attempt,configurationRevision:revision,
      route,modelId,modelVersion,profileId,profileVersion,fixtureHash:profile.fixtureHash,configuration,
      scope,observer,layer,family,vrf,atMs,kind,fields,basisIds:previous?[previous]:[],staleReason:null};
    evidence.push(row);
    previous=row.id;
  }
  const activeSegment={...segment,journal:{...journal,evidence},proofs:{...proofs,[id]:previous!}};
  const spec007={...ledger,activeRun:{...run,activeSegment}};
  return admitWildernessCampaign({...snapshot,episodes:{...snapshot.episodes,spec007}});
}

// Revisit the actual stations on a private Atlas copy. Neither the loan
// nor the station instruments grant discoveries or bypass the O17 gate.
function at(snapshot:WildernessSnapshot,room:string) {
  const here=worldLocation(snapshot)!;
  if(here.roomId===room) return snapshot;
  const visit=moveWilderness(snapshot,here.safeState,'atlas',room);
  return visit.ok?visit.snapshot:null;
}

export function beginX6(host:FieldworkHost) {
  const image=host.current(), home=host.access.play?.roomId;
  if(!image || home!==west && home!==east) return null;
  const work=beginFieldwork(host,home);
  if(!work.ok || image!==host.current()) return null;
  const {snapshot,run}=work;
  const {journal,proofs}=run.activeSegment;
  const proof=journal.evidence.find(e=>e.subjectId===id && sameId(e.id,proofs[id]))??null;
  const prior=journal.evidence.filter(e=>e.subjectId===id).at(-1);
  const start=at(snapshot,west);
  if(!start || !journal.mapRoomIds.includes(west)) return null;
  let location=start, disposed=false;
  const current=()=>!disposed && host.current()===image && agrees(image,snapshot) &&
    host.access.play?.roomId===home && host.access.play.objectiveId===policy.rooms[home]!.objectiveId;
  const empty={setup:null,legs:Object.freeze([]),family:'IPv4',probes:null,reason:null,report:null} as const;
  let state:State=Object.freeze({...empty,phase:proof?'proven':'ready',proof,attempt:proof?.attempt??(prior?.attempt??0)+1,
    revision:prior?.configurationRevision??0,stale:Object.freeze([]),canCross:journal.mapRoomIds.includes(east) && !!at(start,east)});
  function update(changes:Partial<State>) { return state=Object.freeze({...state,...changes}); }

  function advance(action:MessengerAction,expected:State):State|null {
    const {phase,attempt,revision,setup,legs,family,probes,reason,proof}=state;
    if(expected!==state || phase==='proven' && (proof?.scope==='core' || action!=='retry')) return state;
    if(!current()) return null;
    if((action==='retry' || action==='change') && phase!=='ready') {
      const old=Object.freeze({attempt,revision,setup,legs,family,probes,reason:reason??action});
      location=start!;
      // Changing to IPv4 only and back retires this revision twice.
      return update({...empty,phase:'ready',attempt:attempt+Number(action==='retry'),revision:revision+(action==='change'?2:0),
        stale:Object.freeze([...state.stale,old])});
    }
    if(typeof action==='object') {
      if(!action || Object.getPrototypeOf(action)!==Object.prototype || !Object.hasOwn(action,'type') ||
        Object.keys(action).length!==(action.type==='start'?4:2)) return null;
      if(phase==='ready' && action.type==='start') {
        if(!['MTU','MSS'].includes(action.remedy) || !['core','station'].includes(action.scope) ||
          !['loan','visit'].includes(action.route)) return null;
        if(proof && action.scope!=='core') return state;
        return update({phase:'diagnose',revision:revision+1,setup:Object.freeze({...action}),
          probes:freezeMigration(messengerBaseline('IPv4'))});
      }
      if(phase==='diagnose' && action.type==='diagnose' && probes) {
        if(!['fits','filtered-feedback','correlated-ptb','uncorrelated-feedback'].includes(action.finding)) return null;
        return probes.every(p=>p.finding===action.finding)?update({phase:'repair'}):
          update({phase:'failed',reason:'check-feedback'});
      }
    }
    if(!setup || !probes) return state;
    if(phase==='cross' && action==='cross' && state.canCross) {
      const station=at(location,east);
      if(!station) return null;
      location=station;
      return update({phase:'diagnose',family:'IPv6',probes:freezeMigration(messengerBaseline('IPv6'))});
    }
    const reverse=phase==='reverse' && action==='reverse';
    const limits=reverse?legs.at(-1)?.limits:
      phase==='repair' && typeof action==='object' && action.type==='test'?action.limits:null;
    if(limits) {
      const leg=measureMessenger(family,setup.remedy,limits,revision,reverse);
      if(!leg || leg.room!==worldLocation(location)?.roomId || !agrees(probes,leg.probes) ||
        reverse && !agrees(legs.at(-1)?.retests[0],leg.retests[0])) return null;
      const measured=Object.freeze([...legs.slice(0,family==='IPv4'?0:1),leg]);
      const report=reverse && family==='IPv6'?reviewMessenger(measured[0]!,leg):null;
      return update({phase:!reverse?'reverse':report?'review':'cross',legs:measured,report});
    }
    if(action!=='file' || phase!=='review' || !state.report) return state;
    if(state.report.reason) return update({phase:'failed',reason:state.report.reason});
    if(!at(location,home!)) return null;
    const next=candidate(snapshot,state);
    if(!next || !current() || !host.replace(image!,next)) return null;
    return update({phase:'proven',proof:next.episodes.spec007.activeRun!.activeSegment.journal.evidence.at(-1)!});
  }
  return Object.freeze({get state(){return state;},advance,dispose(){disposed=true;}});
}
export type MessengerVisit=NonNullable<ReturnType<typeof beginX6>>;
