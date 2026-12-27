// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { gateStart, gateSteps, runFhrpTrial, type FhrpEvent, type GateAnswer } from '../../domain/network/fhrp.ts';
import { agrees } from '../../state/city-outcomes.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import type { StationReading } from '../../state/wilderness/crossover.ts';
import { beginTicketFieldwork } from '../../state/wilderness/ticket-fieldwork.ts';

type Step = typeof gateSteps[number];
type Prediction = Pick<GateAnswer, 'takeover' | 'virtualMac'>;
type Action = { step: Exclude<Step, 'silence-Henry' | 'explain'>; route?: 'loan' | 'visit' }
  | ({ step: 'silence-Henry' } & Prediction)
  | ({ step: 'explain' } & Omit<GateAnswer, keyof Prediction>);
interface Recording {
  readonly station?: StationReading;
  readonly attempt: number;
  readonly events: readonly FhrpEvent[];
}
interface State extends Recording {
  readonly phase: Step | 'proven' | 'failed';
  readonly stale: readonly Recording[];
}
const room = 'spec007:W03';

export function gateCard(events: readonly FhrpEvent[], atMs: number, observer: string) {
  const card = events.find(e => e.type === 'card.read' && e.atMs === atMs && e['observer'] === observer);
  const rows = card?.['rows'];
  return Array.isArray(rows) && rows.length === 1 ? rows[0] as Readonly<Record<string, unknown>> : undefined;
}

// Build the ticket from the exposed field records. No expected values from
// the answer, the independent decks or the campaign policy enter a reading.
function observations(events: readonly FhrpEvent[]) {
  const start = gateCard(events, 0, 'Harriet'), takeover = gateCard(events, 10000, 'Harriet');
  const before = gateCard(events, 0, 'Brass'), after = gateCard(events, 10000, 'Brass');
  const oldHost = gateCard(events, 0, 'Seal')?.['mac'], newHost = gateCard(events, 10000, 'Seal')?.['mac'];
  const first = start?.['active'], second = takeover?.['active'], returned = gateCard(events, 33000, 'Harriet')?.['active'];
  const port = before?.['port'], nextPort = after?.['port'], mac = after?.['mac'], group = takeover?.['group'];
  const move = events.find(event => event.type === 'move-source' && event.atMs === 10000);
  if (typeof first !== 'string' || typeof second !== 'string' || typeof returned !== 'string'
    || typeof group !== 'number' || typeof mac !== 'string' || typeof port !== 'string' || typeof nextPort !== 'string'
    || typeof oldHost !== 'string' || typeof newHost !== 'string' || move?.['frame'] !== 'arp.gratuitous'
    || !agrees(move['before'], before) || !agrees(move['after'], after)) return null;
  return {
    ticket: [
      { stepId: 'gratuitous-reply', sourceRoomId: room, route: 'loan', kind: 'observed',
        fields: { group, mac, ports: [port, nextPort] } },
      { stepId: 'gateway-takeover', sourceRoomId: room, route: 'field', kind: 'proof', basis: ['gratuitous-reply'],
        fields: { before: oldHost, after: newHost, active: second } },
    ],
    objective: { stepId: 'field-03', kind: 'proof', basis: ['spec007:X2'],
      fields: { before: first, after: second, preempt: returned, virtualMac: mac } },
  } as const;
}

/** The inspection is unscored. Each player step exposes just the corresponding
 * observations. The final replay must agree with all the disclosed rows. */
export function gatehouseVisit(host: FieldworkHost) {
  const work = beginTicketFieldwork(host, room);
  if (!work.ok) return null;
  const inspect = (attempt: number) => {
    const initial = gateStart({ attempt, revision: work.configurationRevision });
    const read = runFhrpTrial('gate', initial, { type: 'inspect', atMs: 33000 });
    return { initial, read };
  };
  let recording = inspect(work.attempt);
  if (recording.read.outcome !== 'observed' || !observations(recording.read.events)) return null;
  let state: State = Object.freeze({ attempt: work.attempt, phase: work.completed ? 'proven' : 'inspect-before',
    events: work.completed ? recording.read.events : Object.freeze([]), stale: Object.freeze([]) });
  let prediction: Prediction | undefined;
  let disposed = false;
  let steps: Step[] = [];
  const advance = (action: Action): State | null => {
    if (action.step !== state.phase) return state;
    if (disposed || !work.eligible()) return null;
    const next = [...steps, action.step];
    if (action.step === 'explain') {
      if (!prediction) return null;
      const { hostArpRequired, hostMapping, switch: change, cause, afterReturn } = action;
      const answer = { ...prediction, hostArpRequired, hostMapping, switch: change, cause, afterReturn };
      const result = runFhrpTrial('gate', recording.initial, { type: 'run-and-explain', steps: next, answer });
      if (!agrees(state.events, result.events.slice(0, -1))) return null;
      if (result.outcome === 'accepted') {
        const readings = observations(state.events);
        const row = state.station && work.stations.observation(state.station);
        if (!readings || !row || !agrees(row.fields,readings.ticket[0].fields)
          || !agrees(result.residual.earned, ['spec007:X2', 'spec007:O03'])
          || !work.submit([row,readings.ticket[1]], readings.objective, state.attempt).ok) return null;
      } else if (result.outcome !== 'rejected') return null;
      state = Object.freeze({ ...state, phase: result.outcome === 'accepted' ? 'proven' : 'failed', events: result.events });
    } else {
      if (action.step === 'silence-Henry') prediction = { takeover: action.takeover, virtualMac: action.virtualMac };
      const cutoff = { 'inspect-before': 0, 'silence-Henry': 0, 'step-to-10000': 9999,
        'inspect-takeover': 10000, 'restore-at-12500': 12500, 'inspect-at-33000': 33000 }[action.step];
      const events = recording.read.events.filter(e => e.atMs <= cutoff && (action.step !== 'inspect-before' || e.type === 'card.read'));
      if (action.step === 'inspect-takeover') {
        const station = work.stations.read({ instrument:'switch', fdbLifetimeMs:300000, replyFcsValid:true },
          action.route === undefined ? 'loan' : action.route);
        if (!station?.fields) return null;
        state = Object.freeze({ ...state, station });
      }
      state = Object.freeze({ ...state, phase: gateSteps[next.length]!, events: Object.freeze(events) });
    }
    steps = next;
    return state;
  };
  const retry = () => {
    if (disposed || state.phase !== 'failed' || !work.eligible()) return null;
    const attempt = state.attempt + 1;
    const fresh = inspect(attempt);
    if (fresh.read.outcome !== 'observed' || !observations(fresh.read.events)
      || !work.stations.change(attempt,work.configurationRevision)) return null;
    const stale = Object.freeze([...state.stale, Object.freeze({ attempt: state.attempt, events: state.events })]);
    recording = fresh;
    steps = [];
    prediction = undefined;
    state = Object.freeze({ attempt, phase: 'inspect-before', events: Object.freeze([]), stale });
    return state;
  };
  return Object.freeze({ get state() { return state; }, advance, retry, revision: work.configurationRevision,
    access:work.stations.access, dispose() { disposed = true; work.stations.dispose(); } });
}

export type GatehouseVisit = NonNullable<ReturnType<typeof gatehouseVisit>>;
