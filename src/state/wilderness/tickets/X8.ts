// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { WildernessFields } from '../../../services/wilderness-policy.ts';
import { sameId, steps } from '../../../services/wilderness-rules.ts';
import { agrees } from '../../city-outcomes.ts';
import type { WildernessEvidence, WildernessSnapshot } from '../campaign-types.ts';
import { beginCrossover, type StationReading } from '../crossover.ts';
import { beginFieldwork, type FieldworkHost } from '../fieldwork.ts';
import { admitWildernessCampaign } from '../postern.ts';
import { copperInput, wanTrial, type WanCircuit, type WanEvent } from './wan-trial.ts';

export type { WanCircuit, WanEvent };
const sequence = {
  carrier:{ observers:['link'], next:'lcp' },
  lcp:{ observers:['lcp'], next:'ipcp' },
  ipcp:{ observers:['ncp','sign'], next:'compare' },
  compare:{ observers:['pppoe'], next:'file' },
} as const;
export type WanAction = keyof typeof sequence | 'retry' | 'change' | 'review'
  | { type:'test'; circuit:WanCircuit; route:'visit'|'loan' }
  | { type:'file'; ip:string; mtu:number };

interface Recording {
  readonly attempt:number;
  readonly revision:number;
  readonly station:StationReading | null;
  readonly events:readonly WanEvent[];
  readonly reason:string | null;
}
interface State extends Recording {
  readonly phase:'ready' | keyof typeof sequence | 'file' | 'failed' | 'proven';
  readonly stale:readonly Recording[];
  readonly proof:WildernessEvidence | null;
}

const room = 'spec007:W06', id = 'spec007:X8';
function fresh(attempt:number,revision:number,stale:Recording[],proof:WildernessEvidence | null = null):State {
  return Object.freeze({ phase:proof ? 'proven' : 'ready',attempt,revision,stale:Object.freeze(stale),
    proof,station:null,events:Object.freeze([]),reason:null });
}

// T059 keeps one Layer 3 summary naming the source of the copper reading.
// The live ticket holds the ordered observations and their separate clocks.
function candidate(snapshot:WildernessSnapshot, station:StationReading, fields:WildernessFields) {
  const ledger = snapshot.episodes.spec007, run = ledger.activeRun!;
  const segment = run.activeSegment, { journal,proofs } = segment;
  const { stepId,roomId,sourceRoomId,route,attempt,revision,modelId,modelVersion,profileId,profileVersion,fixtureHash } = station;
  if (proofs[id] || station.ticket !== id || roomId !== room || station.adventureId !== snapshot.adventureId
    || station.runId !== run.runId || station.segmentId !== segment.segmentId) return null;
  const rule = steps[id]?.[stepId]?.find(s => s.roomId === room && s.sourceRoomId === sourceRoomId
    && s.route === route && s.scope === 'station' && s.kind === 'proof' && agrees(s.fields,fields));
  if (!rule) return null;
  const { scope,observer,configuration,kind,layer,family,vrf,atMs } = rule;
  const row:WildernessEvidence = { id:crypto.randomUUID(),subjectId:id,stepId,roomId,sourceRoomId,route,attempt,
    configurationRevision:revision,modelId,modelVersion,profileId,profileVersion,fixtureHash,scope,observer,configuration,
    kind,layer,family,vrf,atMs,basisIds:[],staleReason:null,fields };
  const activeSegment = { ...segment,journal:{ ...journal,evidence:[...journal.evidence,row] },proofs:{ ...proofs,[id]:row.id } };
  const spec007 = { ...ledger,activeRun:{ ...run,activeSegment } };
  return admitWildernessCampaign({ ...snapshot,episodes:{ ...snapshot.episodes,spec007 } });
}

export function beginX8(host:FieldworkHost) {
  const image = host.current(), field = beginFieldwork(host,room);
  if (!image || !field.ok || image !== host.current()) return null;
  const { run,snapshot } = field;
  const segment = run.activeSegment, proofId = segment.proofs[id];
  const proof = [segment,...run.archivedSegments].map(s =>
    s.journal.evidence.find(e => e.subjectId === id && sameId(e.id,proofId))).find(Boolean);
  if (proofId && !proof) return null;
  let state = fresh(proof?.attempt ?? 1,proof?.configurationRevision ?? 0,[],proof);
  const issue = beginCrossover(host,id,state.attempt,state.revision);
  if (!issue) return null;
  const stations = issue;
  let trial:ReturnType<typeof wanTrial> = null;

  function advance(action:WanAction, expected:State):State | null {
    if (state !== expected || state.phase === 'proven') return state;
    const { station,phase,attempt,revision,events,reason } = state;
    if (station && (action === 'retry' || action === 'change')) {
      const number = attempt + Number(action === 'retry'), setup = revision + Number(action === 'change');
      if (!stations.change(number,setup)) return null;
      const prior = Object.freeze({ attempt,revision,station,events,reason:reason ?? (action === 'retry' ? 'retry' : 'configuration') });
      trial = null;
      return state = fresh(number,setup,[...state.stale,prior]);
    }
    if (typeof action === 'object' && (!action || Object.getPrototypeOf(action) !== Object.prototype
      || !Object.hasOwn(action,'type') || Object.keys(action).length !== 3)) return null;
    if (typeof action === 'object' && action.type === 'test' && phase === 'ready') {
      const input = copperInput(action.circuit);
      const sample = input && stations.read(input,action.route);
      if (!sample || !stations.current(sample) || sample.attempt !== attempt || sample.revision !== revision) return null;
      trial = wanTrial(sample,action.circuit);
      if (!trial) return null;
      return state = Object.freeze({ ...state,phase:'carrier',station:sample,events:sample.events });
    }
    if (!station || !trial) return state;
    if (!stations.current(station) || station.attempt !== attempt || station.revision !== revision) return null;
    if (typeof action === 'string' && action === phase) {
      const { observers,next } = sequence[action];
      const batch = trial.events.filter(e => observers.some(name => e['observer'] === name));
      const readings = Object.freeze([...events,...batch]);
      if (!batch.length || !agrees(readings,trial.events.slice(0,readings.length))) return null;
      return state = Object.freeze({ ...state,phase:next,events:readings });
    }
    if (phase !== 'file') return state;
    if (!agrees(events,trial.events)) return null;
    const ms = events.at(-1)!.ms + 1, { fields } = trial;
    let refusal = trial.reason;
    if (typeof action === 'object' && action.type === 'file') {
      const { ip,mtu } = action;
      if (!['203.0.113.29','203.0.113.30','0.0.0.0'].includes(ip) || ![1492,1493,1500].includes(mtu)) return null;
      refusal ??= ip !== fields?.ipcp ? 'wrong-client-ip' : mtu !== fields.pppoeMtu ? 'pppoe-overflow' : null;
    } else if (action !== 'review' || !refusal) return state;
    if (refusal) {
      const end = Object.freeze({ type:'ticket.refused',ms,reason:refusal });
      return state = Object.freeze({ ...state,phase:'failed',reason:refusal,events:Object.freeze([...events,end]) });
    }
    const next = fields && candidate(snapshot,station,fields);
    if (!next || !stations.current(station) || !host.replace(image!,next)) return null;
    stations.dispose();
    const end = Object.freeze({ type:'ticket.verified',ms,ticket:id });
    return state = Object.freeze({ ...state,phase:'proven',events:Object.freeze([...events,end]),
      proof:next.episodes.spec007.activeRun!.activeSegment.journal.evidence.at(-1)! });
  }

  return Object.freeze({ get state() { return state; }, advance, access:() => stations.access('wire'), dispose:stations.dispose });
}
export type WanVisit = NonNullable<ReturnType<typeof beginX8>>;
