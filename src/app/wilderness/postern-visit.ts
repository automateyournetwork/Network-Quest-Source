// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { inspectNeighborCache } from '../../domain/network/adjacency.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { sameOrigin } from '../../state/migrations/wilderness-origins.ts';
import { beginFieldwork, type FieldReading, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { advanceCounter, beginCounter, preparePostern, type Counter } from './postern-trial.ts';

export type CounterAction = Parameters<typeof advanceCounter>[1] & { oldReceipt?: string; transmission?: string };
type ArchiveError = 'oldReceipt' | 'transmission';

/** The W01 dispatch checks provenance before handing a letter to Gary.
 * The existing network trial remains the only judge of packet predictions. */
export function posternVisit(host: FieldworkHost, campaign: Pick<FieldworkHost, 'current'> = host) {
  const work = beginFieldwork(host, 'spec007:W01');
  if (!work.ok) return null;
  const { run, snapshot } = work, { origin } = run;
  const letter = origin.kind === 'dead-letter' ? origin.letter : origin.kind === 'direct' ? 'supplied' : 'original';
  let frame: Uint8Array<ArrayBuffer> | undefined;
  // The run keeps its own dispatch even if a later city replay opens a
  // different door. The validated lead is the only source of captured bytes.
  if (origin.kind !== 'direct' && origin.leadId) {
    const city = work.snapshot.episodes.spec002;
    const history = [city.activeRun, ...city.archivedRuns].find(run => sameId(run.runId, origin.sourceRunId));
    const receipt = history?.journal.evidence.find(row => sameId(row.id, origin.leadId ?? undefined));
    const hex = receipt?.fields['frame'];
    if (typeof hex !== 'string' || !/^[\da-f]{2}( [\da-f]{2}){63}$/i.test(hex)) return null;
    frame = Uint8Array.from(hex.split(' '), octet => Number.parseInt(octet, 16));
  }
  const first = preparePostern(work.attempt, undefined, frame);
  if (first.outcome !== 'prepared') return null;
  let state: Counter = beginCounter(first);
  if (work.completed) state = Object.freeze({ ...state, phase: 'proven', maxIndex: first.sent });
  let field = work;
  let installed = host.current();
  let checked = snapshot;
  let proofId = run.activeSegment.proofs['spec007:O01'];
  let disposed = false;
  let readings: FieldReading[] = [];
  let archiveError: ArchiveError | undefined;
  let recordsSeparated = false;

  function dispatchSource() {
    if (disposed || letter === 'original' || host.access.play?.roomId !== 'spec007:W01') return null;
    if (!proofId) return installed === host.current() && agrees(installed, checked) ? installed : null;
    // Travel and a signature can supersede the quest journal's private
    // trial image. Reopen only the original proof on the current visit.
    const current = campaign.current(), live = current?.episodes.spec007.activeRun;
    if (!current || !live || live.roomId !== 'spec007:W01') return null;
    return sameId(current.adventureId, snapshot.adventureId) && sameId(live.runId, run.runId)
      && sameOrigin(live.origin, origin) && sameId(live.activeSegment.segmentId, run.activeSegment.segmentId)
      && sameId(live.activeSegment.proofs['spec007:O01'], proofId) ? current : null;
  }
  // NW01 separate-records is local preparation. Even the right decisions
  // release no packet and cannot supply a row of the one-hop proof.
  function separateRecords({ oldReceipt, transmission }: Pick<CounterAction, 'oldReceipt' | 'transmission'>) {
    if (origin.kind !== 'dead-letter' || state.phase !== 'inspected' || !dispatchSource()) return null;
    if (oldReceipt !== (origin.letter === 'copy' ? 'prior service only' : '')) archiveError = 'oldReceipt';
    else if (transmission !== 'fresh isolated test') archiveError = 'transmission';
    if (archiveError) state = Object.freeze({ ...state, phase: 'failed' });
    recordsSeparated = !archiveError;
    return state;
  }
  function advance(action: CounterAction): Counter | null {
    if (disposed) return null;
    // Atlas supplies the example. A stamp or a city transmission cannot
    // be part of this page, even if a later city adventure earns one.
    if (origin.kind === 'direct' && state.phase === 'inspected' && action.type === 'hand-over'
      && ('oldReceipt' in action || 'transmission' in action || !dispatchSource())) return null;
    if (origin.kind === 'dead-letter' && state.phase === 'inspected' && action.type === 'hand-over') {
      // A combined submission goes through the same check as the desk.
      if (!recordsSeparated || 'oldReceipt' in action || 'transmission' in action) {
        const result = separateRecords(action);
        if (!result || result.phase === 'failed') return result;
      } else if (!dispatchSource()) return null;
    }
    const next = advanceCounter(state, action);
    if (state === next) return state;
    const { trial } = next;
    // Collect observations only on the actions that actually expose them.
    // A precomputed transcript is never sufficient to award a room.
    if (next.phase === 'opened' && action.type === 'hand-over') {
      readings.push({ stepId: 'register', kind: 'observed', fields: { sender: action.sender, gateway: action.gateway, letter } });
    } else if (next.phase === 'refused') {
      readings.push({ stepId: 'seal.refused', kind: 'observed', fields: { remote: trial.letter.header.destination } });
    } else if (next.phase === 'resolved') {
      readings.push({ stepId: trial.record.steps[trial.learned]!.id, kind: 'observed',
        fields: { nextHop: trial.binding.ip, mac: trial.binding.mac } });
    } else if (action.type === 'dispatch') {
      const { attempt, forwarded: { header } } = trial;
      const stepId = trial.record.steps[trial.sent]!.id;
      // This policy represents the unchanged-TTL failure only. Other
      // wrong predictions stay in the attempt log, never as a made-up row.
      if (next.phase === 'proven' || action.prediction.ttl === trial.letter.header.ttl) {
        const rows: FieldReading[] = [];
        const previous = field.run.activeSegment.journal.evidence.filter(row => row.subjectId === 'spec007:O01').at(-1);
        if (previous?.attempt === attempt - 1) {
          rows.push({ stepId: 'retest', kind: 'retry', fields: { previousAttempt: previous.attempt } });
        }
        rows.push(...readings);
        if (next.phase === 'proven') {
          rows.push({ stepId, kind: 'proof', basis: readings.map(row => row.stepId), fields: {
            arrivingDestinationMac: trial.firstFrame.dst, departingSourceMac: trial.lastFrame.src,
            departingDestinationMac: trial.lastFrame.dst, source: header.source, destination: header.destination, ttl: header.ttl,
          } });
        } else {
          rows.push({ stepId, kind: 'failed', fields: { ttlPredicted: action.prediction.ttl, ttlMeasured: header.ttl } });
        }
        const result = field.submit(rows, attempt);
        if (!result.ok) return null;
        installed = checked = result.snapshot;
        proofId = checked.episodes.spec007.activeRun!.activeSegment.proofs['spec007:O01'];
      }
    }
    state = next;
    return state;
  }
  function retry() {
    if (disposed || state.phase !== 'failed' || host.current() !== installed) return null;
    const current = beginFieldwork(host, 'spec007:W01');
    if (!current.ok || current.completed || current.run.runId !== field.run.runId
      || current.run.activeSegment.segmentId !== field.run.activeSegment.segmentId) return null;
    const fresh = preparePostern(state.trial.attempt + 1, undefined, frame);
    if (fresh.outcome !== 'prepared') return null;
    field = current;
    readings = [];
    archiveError = undefined;
    recordsSeparated = false;
    state = beginCounter(fresh);
    return state;
  }
  return Object.freeze({ get state() { return state; }, get archiveError() { return archiveError; },
    get dispatchSource() { return dispatchSource(); }, get recordsSeparated() { return recordsSeparated; },
    origin, letter, historical:run.replay?.dispatch === 'historical',
    separateRecords, advance, retry, dispose() { disposed = true; } });
}

/** NW01 read-cache. A copy of the released dynamic table one millisecond
 * before expiry. No traffic, clock advance or modification of the trial. */
export function posternArpCard({ trial, maxIndex }: Counter) {
  if (maxIndex === null || maxIndex < trial.learned) return null;
  const step = trial.record.steps[trial.learned]!;
  const atMs = 59_999;
  if (!step.after.tables || step.atMs > atMs) return null;
  const cache = inspectNeighborCache(step.after.tables.cache, atMs);
  if (cache.outcome !== 'accepted') return null;
  const rows = cache.live.filter(row => row.expiresMs !== null).map(({ ip, mac, interface: port, learnedMs, expiresMs }) =>
    ({ ip, mac, interface: port, learnedMs, expiresMs }));
  return { type: 'arp.card', command: 'show ip arp', observer: step.observer, vrf: step.vrf,
    family: step.family, atMs, filter: 'dynamic', rows } as const;
}
