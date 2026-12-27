// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { sameId, steps } from '../../../services/wilderness-rules.ts';
import { agrees } from '../../city-outcomes.ts';
import type { WildernessEvidence, WildernessSnapshot } from '../campaign-types.ts';
import { beginCrossover, type StationReading } from '../crossover.ts';
import { beginFieldwork, type FieldworkHost } from '../fieldwork.ts';
import { admitWildernessCampaign } from '../postern.ts';
import { inspectMask, islandTrial, type IslandEvent, type IslandObserver, type IslandRepair } from './island-trial.ts';

export type { IslandEvent, IslandObserver, IslandRepair };
export type IslandAction = 'inspect' | 'retry' | 'change'
  | { type:'test'; intervention:IslandRepair; route:'loan'|'visit' }
  | { type:'read'; observer:IslandObserver }
  | { type:'file'; path:'direct'|'routed'|'missing' };

const room = 'spec007:W03', id = 'spec007:X3';
interface Recording {
  readonly attempt:number;
  readonly revision:number;
  readonly station:StationReading | null;
  readonly events:readonly IslandEvent[];
  readonly reason:string | null;
}
interface State extends Recording {
  readonly phase:'ready'|'repair'|'read'|'compare'|'failed'|'proven';
  readonly missing:readonly IslandObserver[];
  readonly intervention:IslandRepair | null;
  readonly proof:WildernessEvidence | null;
  readonly stale:readonly Recording[];
}

function fresh(attempt:number, revision:number, stale:Recording[], proof:WildernessEvidence|null = null): State {
  return Object.freeze({ attempt,revision,phase:proof ? 'proven' : 'ready',events:Object.freeze([]),
    station:null,reason:null,missing:Object.freeze([]),intervention:null,proof,stale:Object.freeze(stale) });
}

// The issued policy retains one Layer 3 summary at the station's actual
// site. Timed Layer 2 and Layer 3 observations remain local to this visit.
function candidate(snapshot:WildernessSnapshot, sample:StationReading, fields:WildernessEvidence['fields']) {
  const ledger = snapshot.episodes.spec007, run = ledger.activeRun!;
  const segment = run.activeSegment, { journal, proofs } = segment;
  const { stepId,roomId,sourceRoomId,route,attempt,revision,modelId,modelVersion,profileId,profileVersion,fixtureHash } = sample;
  const rule = steps[id]?.[stepId]?.find(s => s.roomId === room && s.sourceRoomId === sourceRoomId
    && s.route === route && s.scope === 'station' && s.kind === 'proof' && agrees(s.fields,fields));
  if (!rule || proofs[id] || roomId !== room || sample.ticket !== id || sample.adventureId !== snapshot.adventureId
    || sample.runId !== run.runId || sample.segmentId !== segment.segmentId || sample.layer !== 2) return null;
  const { scope,observer,configuration,kind,layer,family,vrf,atMs } = rule;
  const row:WildernessEvidence = { id:crypto.randomUUID(), subjectId:id, stepId, roomId,sourceRoomId,route,attempt,
    configurationRevision:revision,modelId,modelVersion,profileId,profileVersion,fixtureHash,scope,observer,configuration,
    kind,layer,family,vrf,atMs,basisIds:[],staleReason:null,fields };
  const activeSegment = { ...segment,journal:{ ...journal,evidence:[...journal.evidence,row] },proofs:{ ...proofs,[id]:row.id } };
  const spec007 = { ...ledger,activeRun:{ ...run,activeSegment } };
  return admitWildernessCampaign({ ...snapshot,episodes:{ ...snapshot.episodes,spec007 } });
}

export function beginX3(host:FieldworkHost) {
  const image = host.current(), field = beginFieldwork(host,room);
  if (!image || !field.ok || image !== host.current()) return null;
  const { snapshot,run } = field;
  const segment = run.activeSegment, proofId = segment.proofs[id];
  const proof = [segment,...run.archivedSegments].map(s =>
    s.journal.evidence.find(e => e.subjectId === id && sameId(e.id,proofId))).find(Boolean);
  if (proofId && !proof) return null;
  let state = fresh(proof?.attempt ?? 1,proof?.configurationRevision ?? 0,[],proof);
  const issue = beginCrossover(host,id,state.attempt,state.revision);
  if (!issue) return null;
  const stations = issue;
  let disposed = false;
  let recording:ReturnType<typeof islandTrial> = null;
  const current = () => {
    const play = host.access.play;
    return !disposed && host.current() === image && agrees(image,snapshot)
      && play?.roomId === room && play.loanIds.includes(id);
  };

  function advance(action:IslandAction, expected:State): State | null {
    if (expected !== state || state.phase === 'proven') return state;
    if (!current()) return null;
    const { phase,attempt,revision,events,station,missing,reason } = state;
    if (action === 'inspect' && phase === 'ready') {
      const mask = inspectMask();
      if (!mask) return null;
      return state = Object.freeze({ ...state,phase:'repair',events:Object.freeze([mask]) });
    }
    if ((action === 'change' || action === 'retry') && station) {
      const number = attempt + Number(action === 'retry'), setup = revision + Number(action === 'change');
      if (!stations.change(number,setup)) return null;
      const old = Object.freeze({ attempt,revision,station,events,reason:reason ?? (action === 'retry' ? 'retry' : 'configuration') });
      recording = null;
      return state = fresh(number,setup,[...state.stale,old]);
    }
    if (!action || typeof action !== 'object') return state;
    if (Object.getPrototypeOf(action) !== Object.prototype || !Object.hasOwn(action,'type')) return null;
    if (phase === 'repair' && action.type === 'test') {
      if (Object.keys(action).length !== 3) return null;
      const { intervention,route } = action;
      const sample = stations.read({ instrument:'island',intervention },route);
      if (!sample || !stations.current(sample) || sample.attempt !== attempt
        || sample.revision !== revision + Number(intervention !== 'none')) return null;
      recording = islandTrial(sample,intervention);
      if (!recording) return null;
      return state = Object.freeze({ ...state,phase:'read',revision:sample.revision,station:sample,intervention,
        events:Object.freeze([]),missing:recording.observers });
    }
    if (!station || !recording) return state;
    if (!stations.current(station) || station.attempt !== attempt || station.revision !== revision
      || Object.keys(action).length !== 2) return null;
    if (phase === 'read' && action.type === 'read') {
      if (!missing.includes(action.observer)) return state;
      const remaining = missing.filter(observer => observer !== action.observer);
      const rows = recording.events.filter(e => !remaining.includes(e['observer'] as IslandObserver));
      return state = Object.freeze({ ...state,phase:remaining.length ? 'read' : 'compare',events:Object.freeze(rows),
        missing:Object.freeze(remaining) });
    }
    if (phase !== 'compare' || action.type !== 'file') return state;
    if (!['direct','routed','missing'].includes(action.path) || missing.length || !agrees(events,recording.events)) return null;
    const ms = events.at(-1)!.ms+1;
    const path = recording.observers.includes('router') ? 'routed' : 'direct';
    const refusal = recording.reason ?? (action.path === path ? null : 'wrong-path');
    if (refusal) {
      const end = Object.freeze({ type:'ticket.refused',ms,reason:refusal });
      return state = Object.freeze({ ...state,phase:'failed',reason:refusal,events:Object.freeze([...events,end]) });
    }
    const next = recording.fields && candidate(snapshot,station,recording.fields);
    if (!next || !current() || !stations.current(station) || !host.replace(image!,next)) return null;
    stations.dispose();
    const end = Object.freeze({ type:'ticket.verified',ms,ticket:id });
    return state = Object.freeze({ ...state,phase:'proven',events:Object.freeze([...events,end]),
      proof:next.episodes.spec007.activeRun!.activeSegment.journal.evidence.at(-1)! });
  }

  return Object.freeze({ get state() { return state; }, advance,access:() => stations.access('island'),
    dispose() { disposed = true; stations.dispose(); } });
}
export type IslandVisit = NonNullable<ReturnType<typeof beginX3>>;
