// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { policy, sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import type { WildernessRun, WildernessSegment, WildernessSnapshot } from './campaign-types.ts';
import { admitWildernessCampaign } from './postern.ts';
import { confirmedWildernessReplay, previewWildernessReplay, worldLocation } from './run.ts';

type RecordValue = Record<string, unknown>;
const object = (value: unknown): value is RecordValue => !!value && typeof value === 'object' && !Array.isArray(value);
const matches = (id: unknown, expected: string) => typeof id === 'string' && sameId(id, expected);
const accord = 'spec007:EW-B1', verdict = 'spec007:EW-B2';

function savedEpoch(image: WildernessSnapshot) {
  const { activeRun, archivedRuns } = image.episodes.spec007;
  let epoch = -1;
  for (const run of [...archivedRuns, activeRun!]) {
    for (const segment of [...run.archivedSegments, run.activeSegment]) {
      epoch += 1 + Number(!!segment.choices[accord]) + Number(!!segment.choices[verdict]);
    }
  }
  return epoch;
}

function active(run: WildernessRun) {
  const { runId, roomId, safePositionId, safeState, origin, replay, activeSegment } = run;
  const { segmentId, choices, proofs, return: back } = activeSegment;
  return { runId, roomId, safePositionId, safeState, origin, replay, segmentId, choices, proofReferences: proofs, return: back };
}

/** Review the same consequences as the register. Never install a confirmation
 * from the wire or trust a supplied list of retained proofs or a destination. */
function restart(image: WildernessSnapshot, action: 'return' | 'replay', step: RecordValue) {
  const activity = worldLocation(image)?.safeState;
  const operationId = step['operationId'], segmentId = step['nextSegmentId'], runId = step['nextRunId'];
  if (!activity || typeof operationId !== 'string' || typeof segmentId !== 'string' || typeof runId !== 'string') return null;
  const preview = previewWildernessReplay(image, activity, action);
  if (!preview.ok) return null;
  const result = preview.decide(image, activity, { kind: 'confirm', operationId, segmentId, ...(action === 'replay' && { runId }) });
  if (!result.ok) return null;
  confirmedWildernessReplay(image, activity, result.snapshot)?.release();
  const next = result.snapshot.episodes.spec007.activeRun!;
  if (!matches(runId, next.runId) || step['warningVersion'] !== preview.warningVersion
    || step['dispatch'] !== preview.dispatch || !agrees(step['origin'], next.origin)
    || step['roomId'] !== next.roomId || step['safePositionId'] !== next.safePositionId
    || !agrees(step['retained'], next.activeSegment.proofs) || !agrees(step['retired'], preview.retired)) return null;
  return result.snapshot;
}

/** A signature does not move the last saved anchor. A verdict appends its
 * outcome and issues exactly one Invitation. All evidence must be present
 * and pass the same native admission checks as a fresh save. */
function sign(image: WildernessSnapshot, action: typeof accord | typeof verdict, step: RecordValue) {
  const ledger = image.episodes.spec007, run = ledger.activeRun!, segment = run.activeSegment;
  const signature = step['signature'];
  if (!object(signature) || segment.choices[action] || typeof signature['operationId'] !== 'string'
    || !matches(step['operationId'], signature['operationId'])) return null;
  const activeSegment = { ...segment, choices: { ...segment.choices, [action]: signature } };
  const { invitation } = policy.collection;
  const itemIds = ledger.collection.itemIds;
  const collection = action === verdict && !itemIds.includes(invitation)
    ? { ...ledger.collection, itemIds: [...itemIds, invitation] } : ledger.collection;
  const spec007 = { ...ledger, collection, activeRun: { ...run, activeSegment } };
  const outcomeHistory = action === verdict ? [...image.outcomeHistory, { episodeId: 'spec007' as const,
    runId: run.runId, segmentId: segment.segmentId, operationId: signature['operationId'] }] : image.outcomeHistory;
  return admitWildernessCampaign({ ...image, outcomeHistory, episodes: { ...image.episodes, spec007 } });
}

/** Checked independently against the service's missing and stale ID sets.
 * These are the original station submissions. Do not create observations
 * from a proof ID, a signature or an old segment. Native admission of the
 * entire image below verifies the fields and graph before any use. */
function withReadings(image: WildernessSnapshot, patch: unknown, added: Set<string>, retired: Map<string, string>) {
  const ledger = image.episodes.spec007, run = ledger.activeRun!, segment = run.activeSegment, journal = segment.journal;
  if (!object(patch) || Object.keys(patch).length !== 5) return null;
  const rows = patch['evidence'], stale = patch['stale'], proofs = patch['proofs'], map = patch['mapRoomIds'];
  if (patch['offset'] !== journal.evidence.length || !Array.isArray(rows) || !object(stale) || !object(proofs)
    || !Array.isArray(map) || journal.mapRoomIds.some(id => !map.includes(id))) return null;
  const changes = new Map(Object.entries(stale));
  const evidence = [];
  for (const row of journal.evidence) {
    const id = row.id.toLowerCase();
    if (!changes.has(id)) { evidence.push(row); continue; }
    const reason = changes.get(id);
    if (row.staleReason !== null || typeof reason !== 'string') return null;
    if (!added.has(id)) retired.set(id, reason);
    changes.delete(id);
    evidence.push({ ...row, staleReason: reason });
  }
  if (changes.size) return null;
  for (const row of rows) {
    if (!object(row) || typeof row['id'] !== 'string' || added.has(row['id'].toLowerCase())) return null;
    added.add(row['id'].toLowerCase());
    evidence.push(row);
  }
  const activeSegment = { ...segment, proofs, journal: { ...journal, mapRoomIds: map, evidence } } as WildernessSegment;
  const spec007 = { ...ledger, activeRun: { ...run, activeSegment } };
  return { ...image, episodes: { ...image.episodes, spec007 } };
}

/** Apply only the contiguous, owner-checked suffix returned by the account
 * service for this exact slot. A failed step discards the entire projection.
 * Neither a read nor a replay here may issue a write or update a live room. */
export function reconcileWildernessDecisions(saved: WildernessSnapshot, overlay: RecordValue, revision: number) {
  const original = saved.episodes.spec007.activeRun;
  const changes = overlay['changes'], missing = overlay['missingObservationIds'], stale = overlay['staleObservations'];
  if (!original || overlay['revision'] !== revision || !matches(overlay['adventureId'], saved.adventureId)
    || !matches(overlay['savedSegmentId'], original.activeSegment.segmentId) || !Array.isArray(changes)
    || !Array.isArray(missing) || !object(stale)) return null;
  const receipts = Object.hasOwn(overlay, 'proofReceipts') ? overlay['proofReceipts'] : {};
  if (!object(receipts)) return null;
  const attached = new Map(Object.entries(receipts));
  const added = new Set<string>(), retired = new Map<string, string>();
  const epoch = savedEpoch(saved);
  if (overlay['savedEpoch'] !== epoch || overlay['epoch'] !== epoch + changes.length) return null;
  let image = saved;
  for (const step of changes) {
    const run = image.episodes.spec007.activeRun!;
    if (!object(step) || step['revision'] !== revision || !matches(step['adventureId'], saved.adventureId)
      || !matches(step['runId'], run.runId) || !matches(step['segmentId'], run.activeSegment.segmentId)) return null;
    const action = step['action'], id = step['operationId'];
    if (typeof id !== 'string' || Object.keys(step).length !== (action === 'return' || action === 'replay' ? 15 : 7)) return null;
    if (attached.has(id)) {
      const proposal = withReadings(image, attached.get(id), added, retired);
      if (!proposal) return null;
      image = proposal;
      attached.delete(id);
    }
    const next = action === 'return' || action === 'replay' ? restart(image, action, step)
      : action === accord || action === verdict ? sign(image, action, step) : null;
    if (!next) return null;
    image = next;
  }
  if (attached.size || added.size !== missing.length || missing.some(id => !added.delete(id))
    || !agrees(stale, Object.fromEntries(retired))) return null;
  return agrees(overlay['active'], active(image.episodes.spec007.activeRun!)) ? image : null;
}
