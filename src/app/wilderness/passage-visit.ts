// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { greEnvelope, passageStart, runTunnelTrial, type TunnelEvent, type TunnelPrivacy,
  type TunnelResult } from '../../domain/network/tunnel.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

const room = 'spec007:W17', objective = 'spec007:O17';
type Claim = TunnelPrivacy & { type:'explain'; portalProtocol:number };
type Action = { type:'send'; bytes:number } | Claim | 'file' | 'retry';
interface Reading {
  readonly attempt:number;
  readonly bytes:number | null;
  readonly events:readonly TunnelEvent[];
  readonly claim:Readonly<Claim> | null;
}
interface State extends Reading {
  readonly phase:'ready'|'song'|'compare'|'failed'|'proven';
  readonly fields:Readonly<WildernessFields> | null;
  readonly stale:readonly Reading[];
}
function fresh(attempt:number, stale:readonly Reading[]):State {
  return Object.freeze({ phase:'ready',attempt,stale:Object.freeze(stale),bytes:null,claim:null,
    events:Object.freeze([]),fields:null });
}

function trial(bytes:number, { greExposesContents,requiresConfidentiality,portalProtocol }:Claim) {
  return runTunnelTrial('passage',passageStart(),{ type:'open',innerIpMtu:bytes,testBytes:bytes,
    confidentiality:{ greExposesContents,requiresConfidentiality },portalProtocol });
}

// T056 retains the GRE ceiling and observed exposure. A smaller sample
// stays at its actual size in this visit, even when the portal is tested.
function summary({ outcome,events,residual }:TunnelResult) {
  if (outcome !== 'accepted' || residual.objectiveProof !== objective || !residual.opensW19) return null;
  const [up,limit,carried,song,need,wrapped,unwrapped,opened] = events;
  if (up?.type !== 'gre.up' || limit?.type !== 'limit.compared' || carried?.type !== 'gre.carried'
    || song?.type !== 'song.overheard' || need?.['need'] !== 'confidentiality'
    || wrapped?.type !== 'portal.wrapped' || unwrapped?.type !== 'portal.unwrapped'
    || unwrapped['innerBytes'] !== wrapped['innerBytes'] || opened?.['room'] !== 'spec007:W19') return null;
  const inner = carried['innerBytes'], outer = carried['outerBytes'], path = limit['pathIpMtu'];
  const portalProtocol = wrapped['protocol'];
  if (typeof inner !== 'number' || typeof outer !== 'number' || typeof path !== 'number'
    || inner !== up['configuredMtu'] || outer !== limit['requestedOuterBytes'] || typeof portalProtocol !== 'number') return null;
  const innerMtu = path - (outer - inner);
  if (greEnvelope(innerMtu)?.outerBytes !== path || greEnvelope(innerMtu+1)?.fits !== false) return null;
  return Object.freeze({ gre:'up',innerMtu,confidentiality:false,portalProtocol });
}

export function passageVisit(host:FieldworkHost) {
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok || image !== host.current()) return null;
  const { run,snapshot,submit } = work;
  let state = fresh(work.attempt,[]), disposed = false;
  function update(changes:Partial<State>) {
    return state = Object.freeze({ ...state,...changes });
  }
  if (work.completed) {
    const { journal,proofs } = run.activeSegment;
    const proof = journal.evidence.find(e => sameId(e.id,proofs[objective]));
    if (proof?.stepId !== 'field-17') return null;
    update({ phase:'proven',fields:proof.fields });
  }

  function advance(action:Action, expected:State):State | null {
    if (state !== expected || state.phase === 'proven') return state;
    const play = host.access.play;
    if (disposed || image !== host.current() || play?.roomId !== room || play.objectiveId !== objective
      || !agrees(image,snapshot)) return null;
    const { phase,attempt,events,claim,bytes } = state;
    if (phase === 'failed' && action === 'retry') {
      const old = Object.freeze({ attempt,events,claim,bytes });
      return state = fresh(attempt+1,[...state.stale,old]);
    }
    if (phase === 'ready' && typeof action === 'object' && action?.type === 'send') {
      // Gregory thinks his plain GRE tunnel is private. Stop the model
      // at the listening pipe, before judging the player's own account.
      const test = trial(action.bytes,{ type:'explain',greExposesContents:false,requiresConfidentiality:false,portalProtocol:47 });
      if (test.outcome !== 'rejected') return null;
      if (!test.residual.letterReceived) return update({ phase:'failed',bytes:action.bytes,events:test.events });
      const prefix = Object.freeze(test.events.slice(0,-1));
      if (prefix.at(-1)?.type !== 'song.overheard') return null;
      return update({ phase:'song',bytes:action.bytes,events:prefix });
    }
    if (phase === 'song' && bytes !== null && typeof action === 'object' && action?.type === 'explain') {
      const result = trial(bytes,action);
      if (!agrees(events,result.events.slice(0,events.length)) ||
        (result.outcome !== 'accepted' && result.outcome !== 'rejected')) return null;
      return update({ phase:result.outcome === 'accepted' ? 'compare':'failed',claim:Object.freeze({ ...action }),
        events:result.events });
    }
    if (phase !== 'compare' || action !== 'file' || !claim || bytes === null) return state;
    const result = trial(bytes,claim), fields = summary(result);
    if (!fields || !agrees(events,result.events) || !submit([{ stepId:'field-17',kind:'proof',fields }],attempt).ok) return null;
    return update({ phase:'proven',fields });
  }
  return Object.freeze({ get state() { return state; },advance,dispose() { disposed = true; } });
}
export type PassageVisit = NonNullable<ReturnType<typeof passageVisit>>;
