// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { bazaarStart, bgpGates, nextHopStart, runBgpTrial,
  type BgpAction, type BgpResult } from '../../domain/network/bgp.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

const order = {
  diagnose: ['diagnose','repair'],
  repair: ['repair','inherit'],
  inherit: ['predict-use','resolve'],
  resolve: ['fix-reach','loop'],
  loop: ['predict-use','compare'],
} as const;
export type BazaarStep = keyof typeof order;
export type BazaarAction = 'inspect' | 'file' | 'retry' | BgpAction;
interface Attempt {
  readonly attempt: number;
  readonly inspection: BgpResult | null;
  readonly readings: Readonly<Partial<Record<BazaarStep,BgpResult>>>;
}
interface State extends Attempt {
  readonly phase: 'ready' | BazaarStep | 'compare' | 'failed' | 'proven';
  readonly fields: Readonly<WildernessFields> | null;
  readonly stale: readonly Attempt[];
}
function fresh(attempt: number, stale: readonly Attempt[]): State {
  return Object.freeze({ phase:'ready', attempt, stale:Object.freeze(stale), fields:null,
    inspection:null, readings:Object.freeze({}) });
}

// Project the existing field-13 summary only from the actual observations.
// The session retry clock and the two independent path snapshots are local.
function summary({ diagnose, repair, inherit, resolve, loop }: Attempt['readings']) {
  if (!diagnose || !repair || !inherit || !resolve || !loop) return null;
  if (![diagnose,repair,inherit,resolve,loop].every(r => r.outcome === 'accepted' &&
    r.residual.credit === 'core-evidence')) return null;
  const opened = repair.events.find(e => e.type === 'UPDATE.received');
  const states = repair.residual['state'] as string[];
  const resolved = resolve.events.find(e => e.type === 'next-hop.resolved');
  const rejected = loop.events.find(e => e.type === 'path.excluded');
  if (!opened || !agrees(opened['route'],nextHopStart().update) ||
    !states.every(name => name === 'Established') || !resolved ||
    !agrees(inherit.events.slice(0,3),resolve.events.slice(0,3)) ||
    inherit.residual['iSelected'] !== null || resolve.residual['iSelected'] !== bgpGates.updateFromB.prefix ||
    rejected?.['reason'] !== 'local-AS-loop') return null;
  return Object.freeze({ remoteAs:repair.residual['bRemoteAs'] as number, state:states[0]!,
    nextHop:resolve.residual['aNextHopSelf'] ? 'self' : 'igp', loop:'reject' });
}

const room = 'spec007:W13', objective = 'spec007:O13';
export function bazaarVisit(host: FieldworkHost) {
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok) return null;
  const { snapshot, run, submit } = work;
  let state = fresh(work.attempt, []), disposed = false;
  function update(change: Partial<State>) {
    return state = Object.freeze({ ...state, ...change });
  }
  if (work.completed) {
    const { journal, proofs } = run.activeSegment;
    const proof = journal.evidence.find(row => sameId(row.id,proofs[objective]));
    if (proof?.stepId !== 'field-13') return null;
    update({ phase:'proven', fields:proof.fields });
  }
  function advance(action: BazaarAction, current: State): State | null {
    if (state !== current || state.phase === 'proven') return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image,snapshot)) return null;
    const { phase, attempt, inspection, readings } = state;
    if (phase === 'failed') {
      if (action !== 'retry') return state;
      return state = fresh(attempt + 1, [...state.stale,Object.freeze({ attempt, inspection, readings })]);
    }
    if (phase === 'ready') {
      if (action !== 'inspect') return state;
      const card = runBgpTrial('gates',bazaarStart(),{ type:'inspect', card:bgpGates.readOnlyCard });
      return card.outcome === 'observed' ? update({ phase:'diagnose', inspection:card }) : null;
    }
    if (phase === 'compare') {
      if (action !== 'file') return state;
      const fields = summary(readings);
      if (!fields || !submit([{ stepId:'field-13', kind:'proof', fields }],attempt).ok) return null;
      return update({ phase:'proven', fields });
    }
    const [kind,next] = order[phase];
    if (typeof action !== 'object' || action?.type !== kind) return state;
    const trial = phase === 'diagnose' || phase === 'repair'
      ? runBgpTrial('gates',bazaarStart(),action)
      : runBgpTrial('paths',nextHopStart(phase === 'loop'),action);
    if (trial.outcome !== 'accepted' && trial.outcome !== 'rejected') return null;
    if (phase === 'diagnose' && !agrees(inspection?.events,trial.events.slice(0,-1))) return null;
    if (trial.outcome === 'accepted' && trial.residual.credit !== 'core-evidence') return null;
    return update({ phase:trial.outcome === 'accepted' ? next : 'failed',
      readings:Object.freeze({ ...readings, [phase]:trial }) });
  }
  return Object.freeze({ get state() { return state; }, advance, dispose() { disposed = true; } });
}

export type BazaarVisit = NonNullable<ReturnType<typeof bazaarVisit>>;
