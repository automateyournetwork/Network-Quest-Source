// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { dispatchBook } from '../../content/wilderness-dispatches.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import type { WildernessRun, WildernessSegment, WildernessSnapshot } from './campaign-types.ts';
import { admitWildernessCampaign } from './postern.ts';

function entry(run: WildernessRun, segment: WildernessSegment, runNumber: number, segmentNumber: number) {
  const { roomId, objectiveId } = dispatchBook!.routes[run.origin.kind];
  const accord = segment.choices['spec007:EW-B1'], verdict = segment.choices['spec007:EW-B2'];
  // The signature selects the witnesses. Other rehearsals and even a successful
  // optional IPv6 reading cannot broaden what this expedition certified.
  const hearing = Object.fromEntries(Object.entries(verdict?.hearing ?? {}).map(([key,id]) =>
    [key,segment.journal.evidence.find(e => sameId(e.id,id))!]));
  return Object.freeze({
    runId:run.runId, segmentId:segment.segmentId, runNumber, segmentNumber,
    origin:run.origin, historical:run.replay?.dispatch === 'historical',
    fieldwork:Object.freeze({ roomId,objectiveId,proofId:segment.proofs[objectiveId] ?? null }),
    accord, verdict, hearing:Object.freeze(hearing),
  });
}
export type DispatchEntry = ReturnType<typeof entry>;

/** Inspect the admitted origin and the chronological, signed Wilderness outcomes.
 * The current city can change independently. This supplies no crossing or proof. */
export function readDispatch(snapshot: WildernessSnapshot) {
  const source = admitWildernessCampaign(snapshot);
  if (!dispatchBook || source?.episodeId !== 'spec007') return null;
  const { activeRun, archivedRuns } = source.episodes.spec007;
  if (!activeRun) return null;

  // The native reader matches this exact traversal to outcomeHistory and checks
  // the evidence in its own segment, including retained early proof references.
  const history: DispatchEntry[] = [];
  for (const [r,run] of [...archivedRuns,activeRun].entries()) {
    for (const [s,segment] of [...run.archivedSegments,run.activeSegment].entries()) {
      if (segment !== activeRun.activeSegment && segment.choices['spec007:EW-B2']) {
        history.push(entry(run,segment,r+1,s+1));
      }
    }
  }
  const current = entry(activeRun, activeRun.activeSegment, archivedRuns.length+1, activeRun.archivedSegments.length+1);
  return Object.freeze({ roomId:activeRun.roomId, current, history:Object.freeze(history) });
}
