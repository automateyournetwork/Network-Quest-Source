// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { SAVE_BODY_BYTES } from '../../services/campaign-parts.ts';
import type { SlotRequest, SlotResult } from '../../ui/wilderness/slot.ts';
import { agrees } from '../city-outcomes.ts';
import type { createWildernessAccess, WildernessRights } from './access.ts';
import { readBase, stationProof, type AccordAccount, type AccordRequest, type Base, type Decisions } from './binding.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import { confirmedWildernessReplay, worldLocation } from './run.ts';
import type { TravelDestination, TravelSource } from './transition.ts';

export interface RestartHost {
  readonly current: () => TravelSource;
  readonly rights: () => WildernessRights;
  readonly access: ReturnType<typeof createWildernessAccess>;
  /** Build a separate scene without disturbing the current room or its controls.
   * Install synchronously or leave the original scene and campaign intact. */
  stage(snapshot: WildernessSnapshot, destination: TravelDestination): {
    readonly destination: TravelDestination;
    install(): boolean;
    discard(): void;
  } | null;
}

type Replay = 'return' | 'replay';

function ready(host: RestartHost, expected: WildernessSnapshot, candidate: WildernessSnapshot, action: Replay) {
  const { snapshot, activity } = host.current();
  if (snapshot !== expected || !host.access.canReplay) return null;
  const review = confirmedWildernessReplay(snapshot, activity, candidate);
  return review?.kind === action ? review : null;
}

/** Travel owns the pending flag, anchor comparison and final access check.
 * An Atlas visit or a copy read from disk can never act as a confirmation. */
function stageRestart(host: RestartHost, expected: WildernessSnapshot, candidate: WildernessSnapshot, action: Replay) {
  if (!ready(host, expected, candidate, action)) return null;
  const trip = host.access.travel.begin({ kind: 'restart', candidate });
  if (!trip.ok) return null;
  let scene: ReturnType<RestartHost['stage']>;
  try { scene = host.stage(candidate, trip.destination); }
  catch { scene = null; }
  const arrived = trip.finish(scene?.destination ?? 'failed');
  if (!scene || !arrived.ok || arrived.snapshot !== candidate || !ready(host, expected, candidate, action)) {
    scene?.discard();
    return null;
  }
  let open = true;
  return {
    discard() {
      if (open) scene.discard();
      open = false;
    },
    apply() {
      if (!open) return false;
      open = false;
      const review = ready(host, expected, candidate, action);
      if (review && scene.install()) {
        // Drop the extra reference to the entire prior campaign. The next
        // segment carries its own archive and cannot be installed twice.
        review.release();
        return true;
      }
      scene.discard();
      return false;
    },
  };
}

/** The register calls this only for an explicitly confirmed guest decision. */
export function installWildernessReplay(host: RestartHost, candidate: WildernessSnapshot, expected: WildernessSnapshot,
  action: Replay = 'replay') {
  return stageRestart(host, expected, candidate, action)?.apply() ?? false;
}

function operation(source: WildernessSnapshot, candidate: WildernessSnapshot, session: Base,
  review: NonNullable<ReturnType<typeof ready>>) {
  const here = worldLocation(source)!;
  const run = source.episodes.spec007.activeRun!;
  const next = candidate.episodes.spec007.activeRun!;
  const { operationId, retired, kind: action } = review;
  const { segmentId, choices } = run.activeSegment;
  const { generation, revision, base } = session;
  const { roomId, safePositionId, origin, activeSegment } = next;
  const { segmentId: nextSegmentId, proofs: retained } = activeSegment;
  const warningVersion = action === 'replay' ? next.replay!.warningVersion : activeSegment.return!.warningVersion;
  const dispatch = action === 'replay' ? next.replay!.dispatch : 'preserved';
  const summary = {
    action, warningVersion, adventureId: source.adventureId,
    runId: run.runId, segmentId, roomId, safePositionId, dispatch, origin, retained, retired,
  };
  const body = JSON.stringify({
    confirmed: true, revision, action, nextSegmentId, nextRunId: action === 'replay' ? next.runId : null,
    review: { ...summary, choices, episodeId: here.episodeId, fromRoomId: here.roomId, activity: here.safeState },
    ...(base ? { base, ...(session.attachProof && { attachProof: true, proof: stationProof(source) }) } : { proof: source }),
  });
  if (new TextEncoder().encode(body).length > SAVE_BODY_BYTES) return null;
  const command: AccordRequest = Object.freeze({ generation, operationId, body });
  const receipt = { ...summary, operationId, revision, nextRunId: next.runId, nextSegmentId };
  const active = { runId: next.runId, segmentId: nextSegmentId, origin, roomId, safePositionId, safeState: next.safeState,
    choices: activeSegment.choices, proofReferences: retained, replay: next.replay, return: activeSegment.return };
  function current(decisions: Decisions) {
    const stale = decisions.staleObservations;
    return decisions.adventureId === source.adventureId && decisions.revision === revision
      && agrees(decisions.active, active) && !!stale && !Array.isArray(stale) && typeof stale === 'object'
      && [run.activeSegment, ...run.archivedSegments].every(segment =>
        segment.journal.evidence.every(row => !!row.staleReason || !Object.hasOwn(stale, row.id.toLowerCase())));
  }
  return { command, receipt, current };
}

interface Pending {
  readonly request: SlotRequest;
  readonly session: Base;
  readonly original: WildernessSnapshot;
  readonly operation: NonNullable<ReturnType<typeof operation>>;
}

/** Bind both register actions to one pending operation per expedition.
 * T068 records replays separately from the save. An old receipt cannot
 * establish which run and segment are active now. */
export function createAccountReplay(host: RestartHost, account: AccordAccount, only?: Replay) {
  let pending: Pending | null = null;
  let waiting = false;
  return async function submit(request: SlotRequest, signal: AbortSignal): Promise<SlotResult> {
    const { action, current, candidate, revision, generation, operationId } = request;
    if (waiting || signal.aborted || (action !== 'return' && action !== 'replay') || (only && only !== action)
      || (pending && request !== pending.request)) return 'conflict';
    const original = host.current().snapshot;
    const session = readBase(account, current);
    if (!original || !session || generation !== session.generation || revision !== session.revision
      || !agrees(original, current) || (pending && (pending.original !== original || !agrees(session, pending.session)))) {
      return 'conflict';
    }
    const review = ready(host, original, candidate, action);
    if (!review || operationId !== review.operationId) return 'conflict';
    const prepared = pending?.operation ?? operation(review.source, candidate, session, review);
    if (!prepared) return 'failed';
    const arrival = stageRestart(host, original, candidate, action);
    if (!arrival) return pending ? 'unconfirmed' : 'failed';
    const valid = () => !signal.aborted && ready(host, original, candidate, action) === review
      && agrees(readBase(account, current), session);
    if (!valid()) { arrival.discard(); return 'conflict'; }
    pending ??= { request, session, original, operation: prepared };
    signal.addEventListener('abort', arrival.discard, { once: true });
    waiting = true;
    let response;
    try { response = await account.submit(prepared.command); }
    catch { response = null; }
    finally { waiting = false; }
    if (!valid() || response?.status === 409 || response?.status === 412) {
      arrival.discard();
      return 'conflict';
    }
    if (response && [400, 401, 403, 413, 422].includes(response.status)) {
      arrival.discard();
      pending = null;
      return 'failed';
    }
    if (response?.status !== 200 || !agrees(response.body, prepared.receipt) || !response.decisions) {
      arrival.discard();
      return 'unconfirmed';
    }
    const decisions = response.decisions;
    if (!prepared.current(decisions)) { arrival.discard(); return 'conflict'; }
    return { discard: arrival.discard, apply() {
      if (pending?.request !== request || !valid() || !prepared.current(decisions)) {
        arrival.discard();
        return false;
      }
      pending = null;
      return arrival.apply();
    } };
  };
}
