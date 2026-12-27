// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { own, policy, sameId, steps } from '../../../services/wilderness-rules.ts';
import { agrees } from '../../city-outcomes.ts';
import type { WildernessEvidence, WildernessSnapshot } from '../campaign-types.ts';
import { beginFieldwork, type FieldworkHost } from '../fieldwork.ts';
import { admitWildernessCampaign } from '../postern.ts';
import { moveWilderness, worldLocation } from '../run.ts';
import { tenantTrial, type Intervention, type Observer, type Service, type TenantEvent } from './tenant-trial.ts';

const home = 'spec007:W18', ministry = 'spec007:W15', id = 'spec007:X4';
type Route = 'visit'|'loan';
type Action = { type:'inspect'; route:Route; service:Service } | { type:'test'; intervention:Intervention }
  | { type:'read'; observer:Observer } | 'file' | 'retry' | 'change';
interface Trial {
  readonly attempt:number;
  readonly revision:number;
  readonly events:readonly TenantEvent[];
  readonly reason:string|null;
  readonly station:Readonly<{ roomId:string; route:Route; service:Service }> | null;
}
interface State extends Trial {
  readonly phase:'ready'|'repair'|'read'|'compare'|'failed'|'proven';
  readonly missing:readonly Observer[];
  readonly proof:WildernessEvidence|null;
  readonly stale:readonly Trial[];
}
function fresh(attempt:number,revision:number,stale:Trial[],proof:WildernessEvidence|null):State {
  return Object.freeze({ phase:'ready',attempt,revision,events:Object.freeze([]),reason:null,station:null,
    missing:Object.freeze([]),proof,stale:Object.freeze(stale) });
}

// A ticket excursion walks a private copy. It cannot change the active
// anchor, mark a discovery or use a Ministry objective as a tenant receipt.
function walk(snapshot:WildernessSnapshot, target:string) {
  for (const room of ['spec007:W17',target]) {
    const stop = moveWilderness(snapshot,worldLocation(snapshot)!.safeState,'walk',room);
    if (!stop.ok) return null;
    snapshot = stop.snapshot;
  }
  return snapshot;
}

// Both paths end at the W18 field desk. T056 keeps the common result
// there. Source, variant, RED lookups and replies stay in this visit.
function candidate(snapshot:WildernessSnapshot, attempt:number,revision:number,fields:WildernessEvidence['fields']) {
  const ledger = snapshot.episodes.spec007, run = ledger.activeRun!;
  const segment = run.activeSegment, { journal,proofs } = segment;
  const stepId = 'tenant';
  const rule = steps[id]?.[stepId]?.find(r => r.roomId === home && r.sourceRoomId === home && r.route === 'field'
    && r.scope === 'station' && r.kind === 'proof' && agrees(r.fields,fields));
  const profile = rule && own(policy.profiles,rule.profileId);
  if (!rule || !profile || profile.source !== 'T026' || profile.key !== 'X4' || proofs[id]) return null;
  const { roomId,sourceRoomId,route,modelId,modelVersion,profileId,profileVersion,scope,observer,configuration,kind,layer,family,vrf,atMs } = rule;
  const row:WildernessEvidence = { id:crypto.randomUUID(),subjectId:id,stepId,roomId,sourceRoomId,route,attempt,
    configurationRevision:revision,modelId,modelVersion,profileId,profileVersion,fixtureHash:profile.fixtureHash,
    scope,observer,configuration,kind,layer,family,vrf,atMs,basisIds:[],staleReason:null,fields };
  const activeSegment = { ...segment,journal:{ ...journal,evidence:[...journal.evidence,row] },proofs:{ ...proofs,[id]:row.id } };
  const spec007 = { ...ledger,activeRun:{ ...run,activeSegment } };
  return admitWildernessCampaign({ ...snapshot,episodes:{ ...snapshot.episodes,spec007 } });
}

export function beginX4(host:FieldworkHost) {
  const image = host.current(), field = beginFieldwork(host,home);
  if (!image || !field.ok || image !== host.current()) return null;
  const { snapshot,run } = field;
  const { journal,proofs } = run.activeSegment;
  const proof = journal.evidence.find(e => e.subjectId === id && sameId(e.id,proofs[id])) ?? null;
  const prior = journal.evidence.filter(e => e.subjectId === id).at(-1);
  let state = fresh((prior?.attempt ?? 0)+1,prior?.configurationRevision ?? 0,[],proof);
  if (proof) state = Object.freeze({ ...state,phase:'proven',attempt:proof.attempt });
  let disposed = false, location = snapshot;
  let recording:ReturnType<typeof tenantTrial> = null;
  const current = () => {
    const play = host.access.play;
    return !disposed && host.current() === image && agrees(image,snapshot) && play?.roomId === home
      && play.objectiveId === 'spec007:O18';
  };
  function update(changes:Partial<State>) { return state = Object.freeze({ ...state,...changes }); }

  function advance(action:Action,expected:State):State|null {
    if (expected !== state || (state.phase === 'proven' && action !== 'retry')) return state;
    if (!current()) return null;
    const { phase,attempt,revision,events,station,missing,reason } = state;
    if ((action === 'retry' || action === 'change') && (station || phase === 'proven')) {
      if (action === 'change' && !recording) return state;
      // Withdraw and restore on a private copy. Both changes retire samples.
      const next = revision + (action === 'change' ? 2:0);
      const old = Object.freeze({ attempt,revision,events,station,reason:reason ?? action });
      location = snapshot;
      recording = null;
      return state = fresh(attempt+Number(action === 'retry'),next,[...state.stale,old],state.proof);
    }
    if (action && typeof action === 'object') {
      if (Object.getPrototypeOf(action) !== Object.prototype || !Object.hasOwn(action,'type')
        || Object.keys(action).length !== (action.type === 'inspect' ? 3:2)) return null;
      if (phase === 'ready' && action.type === 'inspect') {
        const { route,service } = action;
        const baseline = tenantTrial(service,null,revision);
        if (!baseline || !['visit','loan'].includes(route)) return null;
        const site = route === 'visit' ? walk(snapshot,ministry):snapshot;
        if (!site) return null;
        location = site;
        return update({ phase:'repair',station:Object.freeze({ route,service,roomId:worldLocation(site)!.roomId }),
          events:baseline.events });
      }
      if (!station || station.roomId !== worldLocation(location)?.roomId) return state;
      if (phase === 'repair' && action.type === 'test') {
        const trial = tenantTrial(station.service,action.intervention,revision);
        if (!trial || !agrees(events,trial.events.slice(0,trial.baseline))) return null;
        recording = trial;
        return update({ phase:'read',revision:trial.revision,missing:trial.observers,events:Object.freeze([]) });
      }
      if (phase === 'read' && action.type === 'read' && recording) {
        if (!missing.includes(action.observer)) return state;
        const left = missing.filter(o => o !== action.observer);
        const shown = recording.events.filter(e => !e.observer || !left.includes(e.observer));
        return update({ phase:left.length ? 'read':'compare',events:Object.freeze(shown),missing:Object.freeze(left) });
      }
    }
    if (action !== 'file' || phase !== 'compare' || !station || !recording) return state;
    if (missing.length || recording.revision !== revision || !agrees(events,recording.events)) return null;
    const back = station.route === 'visit' ? walk(location,home):location;
    if (!back || worldLocation(back)?.roomId !== home) return null;
    const ms = events.at(-1)!.ms + 1;
    if (recording.reason) {
      const end = Object.freeze({ type:'ticket.refused',ms,reason:recording.reason });
      return update({ phase:'failed',reason:recording.reason,events:Object.freeze([...events,end]) });
    }
    if (!recording.fields) return null;
    let filed = state.proof;
    if (!filed) {
      const next = candidate(snapshot,attempt,revision,recording.fields);
      if (!next || !current() || !host.replace(image!,next)) return null;
      filed = next.episodes.spec007.activeRun!.activeSegment.journal.evidence.at(-1)!;
    }
    const end = Object.freeze({ type:'ticket.verified',ms,ticket:id });
    return update({ phase:'proven',proof:filed,events:Object.freeze([...events,end]) });
  }
  return Object.freeze({ get state() { return state; },advance,dispose() { disposed = true; } });
}
export type TenantVisit = NonNullable<ReturnType<typeof beginX4>>;
