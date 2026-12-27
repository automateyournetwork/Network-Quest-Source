// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { isisTemples, runIsisTrial, tabletStart, templeStart,
  type IsisEvent, type IsisResult, type TempleAnswer } from '../../domain/network/isis.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

type Carving = Pick<TempleAnswer, 'net' | 'frame'>;
type Exit = { readonly sphinxATT: boolean; readonly reedDefault: string | null };
export type TempleAction = 'lift' | 'file' | 'retry' | ({ type: 'carve' } & Carving)
  | ({ type: 'match'; neighbors: TempleAnswer['neighbors'] } & Exit) | ({ type: 'predict' } & Exit);
interface Reading {
  readonly attempt: number;
  readonly events: readonly IsisEvent[];
  readonly exits: readonly Exit[];
  readonly reason: string | null;
}
interface State extends Reading {
  readonly phase: 'ready' | 'inscription' | 'gate' | 'east' | 'west' | 'compare' | 'failed' | 'proven';
  readonly tablet: IsisResult | null;
  readonly carving: Carving | null;
  readonly neighbors: TempleAnswer['neighbors'] | null;
  readonly fields: Readonly<WildernessFields> | null;
  readonly stale: readonly Reading[];
}
function fresh(attempt: number, stale: readonly Reading[]): State {
  return Object.freeze({ phase: 'ready', attempt, stale: Object.freeze(stale), reason: null, fields: null,
    events: Object.freeze([]), exits: Object.freeze([]), tablet: null, carving: null, neighbors: null });
}

// The registered untimed summary comes from the observed packet and
// Sphinx's actual cards. Reed's predictions stay in the local trace.
function summary(events: readonly IsisEvent[]) {
  const net = events.find(e => e.type === 'net.decoded');
  const card = events.find(e => e.type === 'neighbors.shown');
  const frame = events.find(e => e.type === 'envelope.opened');
  const attached = events.filter(e => e.type === 'attachment.shown').map(e =>
    (e['att'] as { Sphinx: boolean }).Sphinx);
  if (!net || !card || !frame || attached.length !== 3) return null;
  const rows = card['rows'] as string[][];
  const peers = (level: string) => Object.freeze(rows.filter(r => r[2] === level && r[3] === 'Up').map(r => r[1]!));
  return Object.freeze({ net: [net['areaAddress'], net['systemId'], net['nsel']].join('.'),
    l1: peers('L1'), l2: peers('L2'), attached: Object.freeze(attached),
    frame: frame['format'] as string, ipHeader: frame['ipHeader'] as boolean });
}

export function templesVisit(host: FieldworkHost) {
  const room = 'spec007:W12', objective = 'spec007:O12';
  const image = host.current(), work = beginFieldwork(host,room);
  if (!image || !work.ok) return null;
  const { snapshot, run, submit } = work;
  const accord = run.activeSegment.choices['spec007:EW-B1']?.option ?? null;
  // NW12 has two display titles and one common exercise. Unsigned
  // explorers use the ordinary field profile. Never present or persist
  // the model's title event as a choice in the player's run.
  const start = templeStart(accord ?? 'DUAL');
  const role = accord ? accord + ' · ' + isisTemples.titles[accord] : 'Unsigned · IS-IS field lesson';
  let state = fresh(work.attempt, []);
  if (work.completed) {
    const id = run.activeSegment.proofs[objective];
    const proof = run.activeSegment.journal.evidence.find(e => sameId(e.id, id));
    if (proof?.stepId !== 'field-12') return null;
    state = Object.freeze({ ...state, phase: 'proven', fields: proof.fields });
  }
  let disposed = false;
  function update(change: Partial<State>) {
    return state = Object.freeze({ ...state, ...change });
  }
  function advance(action: TempleAction, current: State): State | null {
    if (state !== current || state.phase === 'proven') return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image,snapshot)) return null;
    const { phase, tablet, carving, neighbors, events, exits, attempt, reason } = state;
    switch (phase) {
      case 'failed':
        if (action !== 'retry') return state;
        return state = fresh(attempt + 1, [...state.stale, Object.freeze({ attempt, events, exits, reason })]);
      case 'ready': {
        if (action !== 'lift') return state;
        const reading = runIsisTrial('tablet', tabletStart(), { type: 'inspect-frame' });
        if (reading.outcome !== 'observed') return null;
        return update({ phase: 'inscription', tablet: reading });
      }
      case 'inscription': {
        if (typeof action !== 'object' || action?.type !== 'carve') return state;
        if (!action.net || !action.frame) return null;
        const net = Object.freeze({ ...action.net });
        const frame = Object.freeze({ ...action.frame });
        if ('stack' in frame && !Array.isArray(frame.stack)) return null;
        const copy = 'stack' in frame ? Object.freeze({ ...frame, stack: Object.freeze([...frame.stack]) }) : frame;
        return update({ phase: 'gate', carving: Object.freeze({ net, frame: copy }) });
      }
      case 'gate':
      case 'east':
      case 'west': {
        if (typeof action !== 'object' || action?.type !== (phase === 'gate' ? 'match' : 'predict')) return state;
        const { sphinxATT, reedDefault } = action;
        if (typeof sphinxATT !== 'boolean' || (reedDefault !== null && typeof reedDefault !== 'string')) return null;
        let chosen = neighbors;
        if (action.type === 'match') {
          const n = action.neighbors;
          if (!Array.isArray(n?.L1) || !Array.isArray(n?.L2)) return null;
          chosen = Object.freeze({ ...n, L1: Object.freeze([...n.L1]), L2: Object.freeze([...n.L2]) });
        }
        const through = [0, ...isisTemples.schedule.map(e => e.timeS)][exits.length]!;
        const trial = runIsisTrial('temples',start,{ type: 'inspect', through });
        if (trial.outcome !== 'observed' || !agrees(trial.events.slice(1,events.length+1),events)) return null;
        return update({ phase: phase === 'gate' ? 'east' : phase === 'east' ? 'west' : 'compare',
          events: Object.freeze(trial.events.slice(1)), neighbors: chosen,
          exits: Object.freeze([...exits,Object.freeze({ sphinxATT, reedDefault })]) });
      }
      case 'compare': {
        if (action !== 'file' || !tablet || !carving || !neighbors) return state;
        const attachment = { sphinxATT: exits.map(p => p.sphinxATT), reedDefault: exits.map(p => p.reedDefault) };
        const trial = runIsisTrial('temples',start,{ type: 'decode-temples', answer: { ...carving, neighbors, attachment } });
        if (trial.outcome !== 'accepted' && trial.outcome !== 'rejected') return null;
        if (!agrees(trial.events.slice(1,-1),events) ||
          !agrees(events.slice(1-tablet.events.length),tablet.events.slice(1))) return null;
        if (trial.outcome === 'rejected') return update({ phase: 'failed', reason: trial.reason! });
        const fields = summary(events);
        if (trial.residual.proof !== objective || !fields || !submit([{ stepId: 'field-12', kind: 'proof', fields }],attempt).ok) {
          return null;
        }
        return update({ phase: 'proven', fields });
      }
    }
  }
  return Object.freeze({ accord, role, get state() { return state; }, advance, dispose() { disposed = true; } });
}

export type TemplesVisit = NonNullable<ReturnType<typeof templesVisit>>;
