// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { policy, sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import { createWildernessImageReader } from '../migrations/wilderness-campaign.ts';
import { wildernessDispatch } from '../migrations/wilderness.ts';
import type { ActivityState } from '../types.ts';
import type { WildernessOrigin, WildernessRun, WildernessSegment, WildernessSnapshot } from './campaign-types.ts';
import { inspectRoads, roadGate, wildernessMap } from './gates.ts';

type Activity = ActivityState['kind'];
type Replay = 'return' | 'replay';
type Confirmation = {
  readonly kind: 'confirm';
  readonly operationId: string;
  readonly segmentId: string;
  readonly runId?: string;
};
type Refusal = 'invalid' | 'outside' | 'unsafe' | 'no-road' | 'undiscovered'
  | 'unsigned' | 'cancelled' | 'changed' | 'invalid-operation';

function refuse(snapshot: WildernessSnapshot, reason: Refusal) {
  return { ok: false, reason, snapshot } as const;
}

/** Select the playable anchor. A suspended expedition is never the current
 * location merely because it has a run, a signature or the most recent event. */
export function worldLocation({ episodeId, episodes }: WildernessSnapshot) {
  if (episodeId === 'spec001') {
    const { roomId, safeState, position } = episodes.spec001;
    return { episodeId, roomId, safeState, safePositionId: position.safePositionId, runId: null, segmentId: null };
  }
  if (episodeId === 'spec002') {
    const { roomId, safeState, safePositionId, runId } = episodes.spec002.activeRun;
    return { episodeId, roomId, safeState, safePositionId, runId, segmentId: null };
  }
  const run = episodes.spec007.activeRun;
  if (!run) return null;
  const { roomId, safeState, safePositionId, runId, activeSegment } = run;
  return { episodeId, roomId, safeState, safePositionId, runId, segmentId: activeSegment.segmentId };
}

// Admit externally supplied records through T059. Only our own immutable
// results can skip re-reading a long history on each successive footstep.
const reader = createWildernessImageReader();
const admitted = new WeakSet<WildernessSnapshot>();
// Only the exact result of a confirmed preview can cross the replay boundary.
// Reading a save (including a genuine older W09 arrival) grants no such right.
const confirmations = new WeakMap<WildernessSnapshot, {
  readonly original: WildernessSnapshot;
  readonly source: WildernessSnapshot;
  readonly activity: Activity;
  readonly kind: Replay;
  readonly operationId: string;
  readonly retired: readonly string[];
  release(): void;
}>();

export function confirmedWildernessReplay(source: WildernessSnapshot, activity: Activity, candidate: WildernessSnapshot) {
  const review = confirmations.get(candidate);
  return review && review.original === source && review.activity === activity && agrees(source, review.source) ? review : null;
}

function checked(source: WildernessSnapshot) {
  if (admitted.has(source)) return source;
  const result = reader.readNative(new TextEncoder().encode(JSON.stringify(source)));
  if (result.status !== 'ready') return null;
  admitted.add(result.snapshot);
  return result.snapshot;
}

function at(roomId: string) {
  return { roomId, safePositionId: wildernessMap.room(roomId)!.safePositionId, safeState: 'stable-exploration' } as const;
}

/** Read-only Talk, Look and Atlas information. No movement or awards. */
export function inspectWildernessGates(snapshot: WildernessSnapshot) {
  const source = checked(snapshot);
  if (!source) return refuse(snapshot, 'invalid');
  const run = source.episodes.spec007.activeRun;
  if (!run || source.episodeId !== 'spec007') return refuse(snapshot, 'outside');
  return inspectRoads(run);
}

/** Produce the arrival candidate only. The host checks access and installs
 * it after loading the destination. No door, title entry or save is implied. */
export function moveWilderness(snapshot: WildernessSnapshot, activity: Activity, kind: 'walk' | 'atlas', roomId: string) {
  const source = checked(snapshot);
  if (!source) return refuse(snapshot, 'invalid');
  const ledger = source.episodes.spec007;
  const run = ledger.activeRun;
  if (!run || source.episodeId !== 'spec007') return refuse(snapshot, 'outside');
  if (run.safeState !== activity) return refuse(snapshot, 'unsafe');
  const target = typeof roomId === 'string' && wildernessMap.room(roomId);
  if (!target || (kind !== 'walk' && kind !== 'atlas')) return refuse(snapshot, 'no-road');
  const segment = run.activeSegment;
  const { journal } = segment;
  const visited = journal.mapRoomIds.includes(roomId);
  if (kind === 'walk' && !wildernessMap.room(run.roomId)!.neighbors.includes(roomId)) return refuse(snapshot, 'no-road');
  if (kind === 'atlas' && !visited && !run.archivedSegments.some(s => s.journal.mapRoomIds.includes(roomId))) {
    return refuse(snapshot, 'undiscovered');
  }
  const gate = roadGate(run, roomId);
  if (!gate.open) return { ok: false, reason: 'locked', snapshot, gate } as const;
  // An Atlas no-op preserves the caller's exact object and any safe debrief.
  // A mutable input never enters the admission cache.
  if (run.roomId === roomId) return { ok: true, snapshot } as const;
  const activeSegment = visited ? segment : Object.freeze({ ...segment, journal: Object.freeze({
    ...journal, mapRoomIds: Object.freeze([...journal.mapRoomIds, roomId]),
  }) });
  const activeRun = Object.freeze({ ...run, ...at(roomId), activeSegment });
  const spec007 = Object.freeze({ ...ledger, activeRun });
  const next = Object.freeze({ ...source, episodes: Object.freeze({ ...source.episodes, spec007 }) });
  admitted.add(next);
  return { ok: true, snapshot: next } as const;
}

function eligibleOrigin(source: WildernessSnapshot): WildernessOrigin | null {
  const order = wildernessDispatch(source.episodes.spec002);
  if (order.kind === 'shutdown') return order.deadLetter;
  if (order.kind !== 'service' || !order.filed || !order.leadId) return null;
  return { kind: order.verdict, sourceRunId: order.sourceRunId, verdictId: order.verdictId, leadId: order.leadId };
}

function resetSegment(roomId: string, segmentId: string, proofs: WildernessSegment['proofs'],
  back: WildernessSegment['return']): WildernessSegment {
  return { segmentId, return: back, proofs, choices: { 'spec007:EW-B1': null, 'spec007:EW-B2': null },
    journal: { mapRoomIds: [roomId], discoveryIds: [], completedQuestIds: [], personalNotes: '',
      hypotheses: [], assistance: [], evidence: [] } };
}

/** Repeat delivery of the same local confirmation must not move the player
 * back to the starting room. Account receipts and ownership belong to T068. */
function alreadyApplied(current: WildernessSnapshot, previous: WildernessRun, kind: Replay, decision: Confirmation) {
  const run = current.episodes.spec007.activeRun;
  if (!run || !sameId(run.activeSegment.segmentId, decision.segmentId)) return false;
  const record = kind === 'return' ? run.activeSegment.return : run.replay;
  return !!record && sameId(record.operationId, decision.operationId)
    && sameId(record.fromSegmentId, previous.activeSegment.segmentId)
    && (kind === 'return' ? sameId(run.runId, previous.runId)
      : sameId(run.runId, decision.runId) && sameId(run.replay?.fromRunId, previous.runId));
}

/** Preview the retirement against one exact campaign. Caller-supplied IDs
 * make confirmation deterministic. Never accept a caller-supplied origin,
 * proof list, destination, signature or selection of a retired segment. */
export function previewWildernessReplay(snapshot: WildernessSnapshot, activity: Activity, kind: Replay) {
  const source = checked(snapshot);
  if (!source) return refuse(snapshot, 'invalid');
  const ledger = source.episodes.spec007;
  const run = ledger.activeRun;
  if (!run) return refuse(snapshot, 'outside');
  if (worldLocation(source)?.safeState !== activity) return refuse(snapshot, 'unsafe');
  if (kind !== 'return' && kind !== 'replay') return refuse(snapshot, 'invalid-operation');
  const segment = run.activeSegment;
  if (!(run.archivedSegments[0] ?? segment).choices['spec007:EW-B1']) return refuse(snapshot, 'unsigned');
  const rule = policy.history[kind];
  const { roomId, warningVersion } = rule;
  const eligible = kind === 'replay' ? eligibleOrigin(source) : null;
  const origin = eligible ? Object.freeze(eligible) : run.origin;
  const dispatch = kind === 'return' ? 'preserved' : eligible ? 'eligible' : 'historical';
  const earned = Object.keys(segment.proofs);
  const keep: readonly string[] = rule.retained;
  const retained = Object.freeze(earned.filter(id => keep.includes(id)));
  const retired = earned.filter(id => !keep.includes(id));
  if (segment.choices['spec007:EW-B2']) retired.push(policy.choices.verdictObjective);
  const fromSegmentId = segment.segmentId;

  // Close only this preview. A delayed click after cancellation needs a
  // new preview even when the caller still holds the same campaign.
  let cancelled = false;
  const decide = (current: WildernessSnapshot, now: Activity, decision: Confirmation | { readonly kind: 'cancel' }) => {
    if (decision.kind === 'cancel') cancelled = true;
    if (cancelled) return refuse(current, 'cancelled');
    if (decision.kind !== 'confirm' || warningVersion !== 1 || typeof decision.operationId !== 'string'
      || typeof decision.segmentId !== 'string'
      || (kind === 'replay' ? typeof decision.runId !== 'string' : decision.runId !== undefined)) {
      return refuse(current, 'invalid-operation');
    }
    if (current !== snapshot || !agrees(current, source)) {
      const actual = checked(current);
      if (actual && sameId(actual.adventureId, source.adventureId) && alreadyApplied(actual, run, kind, decision)) {
        return { ok: true, snapshot: current } as const;
      }
      return refuse(current, 'changed');
    }
    if (activity !== now) return refuse(current, 'unsafe');
    const { operationId, segmentId } = decision;
    const record = { operationId, warningVersion, fromSegmentId } as const;
    const activeRun: WildernessRun = dispatch === 'preserved'
      ? { ...run, ...at(roomId), archivedSegments: [...run.archivedSegments, segment],
        activeSegment: resetSegment(roomId, segmentId, Object.fromEntries(retained.map(id => [id, segment.proofs[id]!])), record) }
      : { ...at(roomId), runId: decision.runId!, origin, replay: { ...record, fromRunId: run.runId, dispatch },
        activeSegment: resetSegment(roomId, segmentId, {}, null), archivedSegments: [] };
    const archivedRuns = kind === 'replay' ? [...ledger.archivedRuns, run] : ledger.archivedRuns;
    const spec007 = { ...ledger, activeRun, archivedRuns };
    const next = checked({ ...source, episodeId: 'spec007', episodes: { ...source.episodes, spec007 } });
    if (!next) return refuse(current, 'invalid-operation');
    confirmations.set(next, Object.freeze({ original: snapshot, source, activity, kind, operationId, retired,
      release() { confirmations.delete(next); } }));
    return { ok: true, snapshot: next } as const;
  };

  return Object.freeze({ ok: true, kind, roomId, warningVersion, origin, dispatch,
    retained, retired: Object.freeze(retired), choices: segment.choices, decide } as const);
}
