// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { concertStart, echoProbe, echoStart, runMulticastTrial, type ConcertAnswer, type EchoClaim,
  type EchoIntervention, type EchoProbe, type MulticastEvent, type MulticastResult } from '../../domain/network/multicast.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { sameId, steps } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { freezeMigration } from '../../state/save-migrations.ts';
import type { WildernessEvidence, WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { beginCrossover, type StationReading } from '../../state/wilderness/crossover.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { admitWildernessCampaign } from '../../state/wilderness/postern.ts';

const room = 'spec007:W16', objective = 'spec007:O16', ticketId = 'spec007:X5';
type Seating = Pick<ConcertAnswer, 'macs' | 'groupsPerMac' | 'egress'>;
type Conduct = { type:'conduct'; toward:string; decisions:readonly string[] };
export type ConcertAction = 'file' | 'retry' | ({ type:'seat' } & Seating) | Conduct;
export type TicketAction = 'inspect' | 'retry' | 'change'
  | { type:'test'; intervention:EchoIntervention; route:'visit' | 'loan'; observeListener:boolean }
  | { type:'claim'; claim:EchoClaim };
interface Reading {
  readonly attempt: number;
  readonly events: readonly MulticastEvent[];
  readonly reason: string | null;
}
interface Score extends Reading {
  readonly phase: 'ready' | 'shared' | 'source' | 'compare' | 'failed' | 'proven';
  readonly seats: Seating | null;
  readonly trees: readonly Conduct[];
  readonly fields: Readonly<WildernessFields> | null;
  readonly stale: readonly Reading[];
}
interface Sample extends Reading {
  readonly revision: number;
  readonly station: StationReading | null;
}
interface Ticket extends Sample {
  readonly phase: 'ready' | 'repair' | 'compare' | 'failed' | 'proven';
  readonly probe: EchoProbe | null;
  readonly proof: WildernessEvidence | null;
  readonly stale: readonly Sample[];
}
function blank(attempt:number, stale:readonly Reading[]): Score {
  return Object.freeze({ phase:'ready', attempt, events:Object.freeze([]), reason:null, seats:null,
    trees:Object.freeze([]), fields:null, stale:Object.freeze(stale) });
}
function fresh(attempt:number, revision:number, stale:readonly Sample[]): Ticket {
  return Object.freeze({ phase:'ready', attempt, revision, events:Object.freeze([]), reason:null, station:null, probe:null,
    proof:null, stale:Object.freeze(stale) });
}
function retired({ attempt,revision,station,events,stale,reason }:Ticket, cause:string) {
  return [...stale, Object.freeze({ attempt,revision,station,events,reason:reason ?? cause })];
}

// Read the observed trees and actual outputs. Player selections never stand in for a measurement.
function summary(events: readonly MulticastEvent[]) {
  const mapping = events.find(e => e.type === 'mapping.compared');
  const [shared,source] = events.filter(e => e.type === 'tree.selected');
  const native = events.find(e => e.type === 'rpf.accepted' && e.ms === source?.ms);
  const stream = events.find(e => e.type === 'stream.egress' && e.ms === native?.ms);
  if (!mapping || !shared || !source || !native || !stream) return null;
  const macs = Object.values(mapping['macs'] as Record<string,string>);
  if (macs.length !== 2 || macs[0] !== macs[1]) return null;
  return Object.freeze({ mac:macs[0]!, aliases:mapping['groupsPerMac'] as number,
    shared:shared['target'] as string, source:source['target'] as string,
    rpf:native['required'] as string, egress:stream['ports'] as readonly string[] });
}

// T026 supplies a real Layer 2 reading. Compare its whole schedule to the
// switch portion of NW16, including the independent flood and alias trials.
function consistent(sample: StationReading, events: readonly MulticastEvent[]) {
  const rows = events.filter(e => e.observer === 'snoop');
  if (rows.length !== sample.events.length) return false;
  return rows.every((row,i) => {
    const e = sample.events[i]!;
    if (e.ms !== row.ms || e.type !== row.type || e['observer'] !== row.observer) return false;
    if (row.type === 'stream.unseen') return row['reason'] === 'upstream-drop' && agrees(e['ports'],[]) && e['group'] === row['group'];
    if (row.type === 'static.refused') return e['port'] === row['port'] && e['reason'] === 'not-approved' && row['reason'] === 'port-not-approved';
    if (row.type === 'flood.comparison' && !(e['policy'] === 'flood-unknown' && row['policy'] === 'flood')) return false;
    return Object.keys(e).every(key => key === 'policy' || agrees(e[key],row[key]));
  });
}

function membership(snapshot: WildernessSnapshot, sample: StationReading, trial: MulticastResult, probe: EchoProbe) {
  const { events, residual } = trial;
  const { roomId,sourceRoomId,route,stepId,attempt,revision,modelId,modelVersion,profileId,profileVersion,fixtureHash } = sample;
  const rule = steps[ticketId]?.[stepId]?.find(r => r.route === route && r.sourceRoomId === sourceRoomId && r.roomId === roomId);
  const expired = sample.events.find(e => e.type === 'membership.expired');
  const loss = sample.events.find(e => e.type === 'stream.egress' && e.ms === expired?.ms);
  const restored = sample.events.at(-1);
  const ear = events.find(e => e.observer === 'ear' && e.ms === probe.probeMs + 2);
  if (!rule || !residual.networkSubproof || residual['finalReceipt'] !== true || !consistent(sample,events)
    || !expired || loss?.['reason'] !== 'unregistered' || restored?.type !== 'stream.egress' || restored['reason'] !== 'known'
    || restored.ms !== probe.probeMs + 1 || !agrees(restored['ports'],residual['finalPorts'])
    || !events.some(e => e.observer === 'member' && e.type === 'report.seen' && e['expiresMs'] === expired.ms)
    || !events.some(e => e.observer === 'tree' && e.type === 'rpf.accepted' && e.ms === probe.probeMs)
    || ear?.type !== 'stream.received' || ear['port'] !== expired['port'] || ear['group'] !== restored['group']
    || ear.ms !== residual['receiptMs']) return null;
  const ledger = snapshot.episodes.spec007, run = ledger.activeRun!;
  const segment = run.activeSegment, { journal,proofs } = segment;
  if (proofs[ticketId] || sample.ticket !== ticketId || sample.runId !== run.runId || sample.segmentId !== segment.segmentId
    || sample.adventureId !== snapshot.adventureId) return null;
  // The issued policy retains one untimed Layer 3 summary. It has no
  // independent listener row. The live witness above is required to file it.
  const { scope,kind,observer,configuration,layer,family,vrf,atMs } = rule;
  const row: WildernessEvidence = { id:crypto.randomUUID(), subjectId:ticketId, roomId,sourceRoomId,route,stepId,attempt,
    configurationRevision:revision, modelId,modelVersion,profileId,profileVersion,fixtureHash, scope,kind,observer,configuration,
    layer,family,vrf,atMs, basisIds:[], staleReason:null,
    fields:{ atExpiry:loss['ports'] as string[], renewed:restored['ports'] as string[] } };
  const activeSegment = { ...segment, journal:{ ...journal, evidence:[...journal.evidence,row] }, proofs:{ ...proofs,[ticketId]:row.id } };
  const spec007 = { ...ledger, activeRun:{ ...run, activeSegment } };
  return admitWildernessCampaign({ ...snapshot, episodes:{ ...snapshot.episodes, spec007 } });
}

export function concertVisit(host:FieldworkHost) {
  const first = host.current(), work = beginFieldwork(host,room);
  if (!first || !work.ok || host.current() !== first) return null;
  let image: WildernessSnapshot = first, snapshot = work.snapshot, disposed = false;
  const { proofs,journal } = work.run.activeSegment;
  const prior = (key:string) => journal.evidence.find(e => sameId(e.id,proofs[key]));
  const core = prior(objective), issued = prior(ticketId);
  let state = blank(work.attempt,[]);
  if (core) state = Object.freeze({ ...state, phase:'proven', fields:core.fields });
  let ticket = fresh(issued?.attempt ?? 1,issued?.configurationRevision ?? 0,[]);
  if (issued) ticket = Object.freeze({ ...ticket, phase:'proven', proof:issued });
  let stations = beginCrossover(host,ticketId,ticket.attempt,ticket.revision);
  function current() {
    const play = host.access.play;
    return !disposed && image === host.current() && agrees(image,snapshot) && play?.roomId === room && play.objectiveId === objective;
  }

  function advance(action:ConcertAction, expected:Score): Score | null {
    if (expected !== state || state.phase === 'proven') return state;
    if (!current()) return null;
    const { phase,attempt,events,seats,trees,reason } = state;
    if (phase === 'failed' && action === 'retry') {
      return state = blank(attempt+1,[...state.stale,Object.freeze({ attempt,events,reason })]);
    }
    const start = concertStart();
    if (phase === 'ready' && typeof action === 'object' && action?.type === 'seat') {
      const { macs,egress,groupsPerMac } = action;
      if (!macs || !Array.isArray(egress)) return null;
      const trial = runMulticastTrial('concert',start,{ type:'inspect', throughMs:start.clockMs });
      if (trial.outcome !== 'observed') return null;
      return state = Object.freeze({ ...state, phase:'shared', events:trial.events,
        seats:freezeMigration(structuredClone({ macs,egress,groupsPerMac })) });
    }
    if ((phase === 'shared' || phase === 'source') && typeof action === 'object' && action?.type === 'conduct') {
      if (!Array.isArray(action.decisions) || action.decisions.length !== 2) return null;
      const throughMs = start.schedule[phase === 'shared' ? 1 : 3].ms;
      const trial = runMulticastTrial('concert',start,{ type:'inspect', throughMs });
      if (trial.outcome !== 'observed' || !agrees(trial.events.slice(0,events.length),events)) return null;
      return state = Object.freeze({ ...state, phase:phase === 'shared' ? 'source':'compare', events:trial.events,
        trees:Object.freeze([...trees,freezeMigration(structuredClone(action))]) });
    }
    if (action !== 'file' || phase !== 'compare' || !seats) return state;
    const answer = { ...seats, sharedToward:trees[0]!.toward, sourceToward:trees[1]!.toward,
      decisions:trees.flatMap(t => t.decisions) };
    const result = runMulticastTrial('concert',start,{ type:'submit-concert',answer });
    if (!agrees(result.events.slice(0,-1),events)) return null;
    if (result.outcome === 'rejected') {
      return state = Object.freeze({ ...state, phase:'failed', reason:String(result.events.at(-1)!['field']) });
    }
    const fields = summary(events), field = beginFieldwork(host,room);
    if (result.outcome !== 'accepted' || result.residual.proof !== objective || !fields || !field.ok || !current()) return null;
    const installed = field.submit([{ stepId:'field-16', kind:'proof', fields }],attempt);
    if (!installed.ok) return null;
    image = snapshot = installed.snapshot;
    // A station is bound to one exact image. Never silently reissue its
    // observation if the player switches desks to file O16 first.
    stations?.dispose();
    if (ticket.phase !== 'proven') {
      if (ticket.station) ticket = fresh(ticket.attempt+1,ticket.revision,retired(ticket,'new-image'));
      stations = beginCrossover(host,ticketId,ticket.attempt,ticket.revision);
    }
    return state = Object.freeze({ ...state, phase:'proven',fields });
  }

  function cross(action:TicketAction, expected:Ticket): Ticket | null {
    if (expected !== ticket || ticket.phase === 'proven') return ticket;
    if (!current() || !stations || !host.access.play?.loanIds.includes(ticketId)) return null;
    const { phase,attempt,revision,events,station,probe } = ticket;
    if ((action === 'retry' && phase === 'failed') || (action === 'change' && phase === 'compare')) {
      const number = attempt + Number(action === 'retry'), setup = revision + Number(action === 'change');
      if (!stations.change(number,setup)) return null;
      return ticket = fresh(number,setup,retired(ticket,action === 'retry' ? 'retry' : 'configuration'));
    }
    const start = echoStart();
    if (phase === 'ready' && action === 'inspect') {
      const result = runMulticastTrial('X5',start,{ type:'inspect' });
      if (result.outcome !== 'observed') return null;
      return ticket = Object.freeze({ ...ticket, phase:'repair', events:result.events });
    }
    if (!action || typeof action !== 'object') return ticket;
    if (phase === 'repair' && action.type === 'test') {
      const { intervention,route,observeListener } = action;
      if (typeof observeListener !== 'boolean') return null;
      const sample = stations.read({ instrument:'snoop',intervention },route);
      if (!sample || !stations.current(sample) || sample.attempt !== attempt) return null;
      const plan = freezeMigration(echoProbe(intervention,observeListener));
      const result = runMulticastTrial('X5',start,{ type:'inspect', probe:plan });
      if (result.outcome !== 'observed' || !agrees(result.events.slice(0,events.length),events)
        || sample.revision !== revision + Number(result.residual['revision']) || !consistent(sample,result.events)) return null;
      return ticket = Object.freeze({ ...ticket, phase:'compare', probe:plan, station:sample,
        revision:sample.revision, events:result.events });
    }
    if (phase !== 'compare' || action.type !== 'claim' || !station || !probe) return ticket;
    if (!stations.current(station) || station.attempt !== attempt || station.revision !== revision) return null;
    const trial = runMulticastTrial('X5',start,{ type:'restore-and-test', ...probe, claim:action.claim });
    if (!agrees(trial.events.slice(0,-1),events)) return null;
    if (trial.outcome === 'rejected') return ticket = Object.freeze({ ...ticket, phase:'failed', reason:String(trial.events.at(-1)!['reason']) });
    if (trial.outcome !== 'accepted') return null;
    const next = membership(snapshot,station,trial,probe);
    if (!next || !current() || !stations.current(station) || !host.replace(image,next)) return null;
    image = snapshot = next;
    stations.dispose();
    return ticket = Object.freeze({ ...ticket, phase:'proven', proof:next.episodes.spec007.activeRun!.activeSegment.journal.evidence.at(-1)! });
  }

  return Object.freeze({ get state() { return state; }, get ticket() { return ticket; }, advance,cross,
    access:() => stations?.access('snoop') ?? 'unavailable',
    dispose() { disposed = true; stations?.dispose(); } });
}

export type ConcertVisit = NonNullable<ReturnType<typeof concertVisit>>;
