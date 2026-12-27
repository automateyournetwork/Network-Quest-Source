// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { runOspfTrial, webStart, type OspfAction, type OspfResult } from '../../domain/network/ospf.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { createAccord, type AccordAccount } from '../../state/wilderness/accord.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';

export type WebForecast = Extract<OspfAction, { type: 'repair-and-predict' }>;
export type ObservatoryAction = 'inspect' | WebForecast | 'trace' | 'cut' | 'rebuild' | 'file' | 'retry';
interface Attempt {
  readonly attempt: number;
  readonly card: OspfResult | null;
  readonly answer: WebForecast | null;
  readonly trace: OspfResult | null;
}
interface State extends Attempt {
  readonly phase: 'ready' | 'predict' | 'adjacent' | 'before' | 'severed' | 'after' | 'failed' | 'proven';
  readonly stale: readonly Attempt[];
  readonly fields: Readonly<WildernessFields> | null;
  readonly proofId: string | null;
  readonly accord: 'Link-State' | 'DUAL' | null;
  readonly offerAccord: boolean;
}

function fresh(attempt: number, stale: readonly Attempt[]): State {
  return Object.freeze({ phase: 'ready', attempt, stale: Object.freeze(stale), card: null, answer: null, trace: null,
    fields: null, proofId: null, accord: null, offerAccord: false });
}

// The caller may continue editing its own form. Preserve the exact forecast
// that was validated before the first thread moved.
function preserve(action: WebForecast) {
  const copy = structuredClone(action);
  Object.freeze(copy.edit);
  for (const prediction of [copy.before,copy.after]) {
    Object.freeze(prediction.pathsToD);
    Object.freeze(prediction.costs);
    Object.freeze(prediction);
  }
  return Object.freeze(copy);
}

// Only project the compact field-09 reading after observing both installations.
// The event clock is local. The policy assigns the journal summary its own time.
function summary({ outcome, events, residual }: OspfResult) {
  if (outcome !== 'accepted' || !residual.freshO09 || !residual.offerEW_B1 ||
    residual.ac !== 'Full' || residual.cArea === undefined) return null;
  const [first, second] = events.filter(e => e.type === 'spf.installed');
  if (first?.revision !== 1 || second?.revision !== 2) return null;
  return Object.freeze({ area: residual.cArea, neighbor: residual.ac, beforeCost: first.costs['D']!,
    afterCost: second.costs['D']!, before: first.paths['D']!, after: second.paths['D']! });
}

const room = 'spec007:W09', objective = 'spec007:O09';
export function inspectWeb(segment = 1) {
  return runOspfTrial('web', webStart(segment), { type: 'inspect', command: 'show ip ospf interface' });
}

export function observatoryVisit(host: FieldworkHost, account?: AccordAccount) {
  const image = host.current(), work = beginFieldwork(host, room);
  if (!image || !work.ok) return null;
  const { snapshot, run, submit } = work;
  const segment = run.archivedSegments.length + 1;
  let admitted = image, baseline = snapshot;
  // An earned report can still be read on a later visit. An old window
  // cannot carry its offer past travel, a changed slot or lost play access.
  function canOfferAccord() {
    if (disposed || !state.offerAccord || host.current() !== admitted || !agrees(admitted, baseline)) return false;
    const play = host.access.play;
    return play?.roomId === room && play.objectiveId === objective;
  }
  let state = fresh(work.attempt, []), disposed = false;
  function update(change: Partial<State>) {
    return state = Object.freeze({ ...state, ...change });
  }
  if (work.completed) {
    const { journal, proofs, choices } = run.activeSegment;
    const proof = journal.evidence.find(e => sameId(e.id, proofs[objective]));
    if (proof?.stepId !== 'field-09') return null;
    const accord = choices['spec007:EW-B1']?.option ?? null;
    update({ phase: 'proven', fields: proof.fields, proofId: proof.id, accord, offerAccord: !accord });
  }

  function advance(action: ObservatoryAction, current: State): State | null {
    if (current !== state || state.phase === 'proven') return state;
    if (disposed || host.current() !== image || host.access.play?.roomId !== room ||
      host.access.play.objectiveId !== objective || !agrees(image, snapshot)) return null;
    const { phase, attempt, card, trace, answer } = state;
    if (phase === 'failed') {
      if (action !== 'retry') return state;
      return state = fresh(attempt + 1, [...state.stale, Object.freeze({ attempt, card, trace, answer })]);
    }
    if (phase === 'ready') {
      if (action !== 'inspect') return state;
      const reading = inspectWeb(segment);
      return reading.outcome === 'observed' ? update({ phase: 'predict', card: reading }) : null;
    }
    if (phase === 'after') {
      if (action !== 'file' || !trace) return state;
      const fields = summary(trace);
      if (!fields) return null;
      const result = submit([{ stepId: 'field-09', kind: 'proof', fields }], attempt);
      if (!result.ok) return null;
      admitted = result.snapshot;
      baseline = result.snapshot;
      const proofId = result.snapshot.episodes.spec007.activeRun!.activeSegment.proofs[objective]!;
      return update({ phase: 'proven', fields, proofId, offerAccord: true });
    }
    if (phase === 'predict') {
      if (typeof action !== 'object' || action?.type !== 'repair-and-predict') return state;
    } else if (action !== ({ adjacent: 'trace', before: 'cut', severed: 'rebuild' } as const)[phase]) return state;

    const input = typeof action === 'object' ? action : answer!;
    const start = webStart(segment);
    const full = runOspfTrial('web', start, input);
    if (full.outcome !== 'accepted' && full.outcome !== 'rejected') return null;
    if (trace && !agrees(full.events.slice(0,trace.events.length), trace.events)) return null;
    const forecast = answer ?? preserve(input);
    if (phase === 'severed' || full.reason === 'area-mismatch') {
      return update({ phase: full.outcome === 'accepted' ? 'after' : 'failed', answer: forecast, trace: full });
    }
    // Stop before the next synchronization or the link loss. Never expose
    // the second tree, even at a shared timestamp, until its turn.
    const count = full.events.findIndex(e => phase === 'adjacent' ? e.type === 'link.down'
      : e.type === 'lsdb.synchronized' && e.revision === (phase === 'predict' ? 1 : 2));
    const prefix = runOspfTrial('web', start, { type: 'step', edit: forecast.edit, count });
    if (prefix.outcome !== 'observed' || !agrees(prefix.events, full.events.slice(0,count))) return null;
    return update({ phase: phase === 'predict' ? 'adjacent' : phase === 'adjacent' ? 'before' : 'severed',
      answer: forecast, trace: prefix });
  }
  const accord = createAccord({
    access: host.access, current: () => host.current(),
    replace(expected,next) {
      const signature = next.episodes.spec007.activeRun!.activeSegment.choices['spec007:EW-B1'];
      if (!signature || !host.replace(expected,next)) return false;
      admitted = next;
      update({ accord:signature.option, offerAccord:false });
      return true;
    },
  }, canOfferAccord, account);

  return Object.freeze({ get state() { return state; }, advance, canOfferAccord, accord,
    get dispatchSource() {
      return !disposed && host.current() === admitted && host.access.play?.roomId === room ? admitted : null;
    },
    dispose() { disposed = true; accord.dispose(); } });
}

export type ObservatoryVisit = NonNullable<ReturnType<typeof observatoryVisit>>;
