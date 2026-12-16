// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import policy from './campaign-policy.generated.json' with { type: 'json' };
import { replayIronCity } from '../state/navigation';
import { ironThresholdHandover } from '../state/repair-handover';
import { checkCampaign, physicalProjection, type CampaignReadResult } from '../state/migrations/campaign';
import { freezeMigration } from '../state/save-migrations';
import type { CityRun, SaveSummary } from '../state/types';
import type { ApiFailure, CityDecisionRead, GameApi } from './game-api';
import type { SaveValidator } from './save-validator';

const unique = (items: readonly string[]) => [...new Set(items)];
const invalid: ApiFailure = { ok: false, kind: 'invalid-response' };
type Ready = Extract<CampaignReadResult, { status: 'ready' }>;

function withDecision(run: CityRun, point: 'IC-B1' | 'IC-B2', record: CityDecisionRead): CityRun | 'missing-proof' | null {
  const signature = record.signature, known = run.choices[point];
  if (run.runId.toLowerCase() !== record.runId.toLowerCase()) return null;
  if (known || record.matchesSaved) return known && record.matchesSaved && !signature ? run : null;
  if (!signature) return run;
  const verdict = point === 'IC-B2';
  if (verdict !== ('repair' in signature)) return null;
  const refs = new Set(signature.evidenceIds.map(id => id.toLowerCase()));
  const savedIds = new Set(run.journal.evidence.map(e => e.id.toLowerCase()));
  const evidence = [...run.journal.evidence, ...(record.proof?.evidence ?? []).filter(e => refs.has(e.id.toLowerCase()) && !savedIds.has(e.id.toLowerCase()))];
  const cited = evidence.filter(e => refs.has(e.id.toLowerCase()));
  if (cited.length !== refs.size) return record.proof === null ? 'missing-proof' : null;
  const roomId = verdict ? 'spec002:C11' : 'spec002:C09';
  const job = policy.hearingDocket.jobsByCharter[run.choices['IC-B1']?.option as keyof typeof policy.hearingDocket.jobsByCharter];
  if (verdict && !job) return null;
  // Signing proved the five lessons and, for a verdict, the charter job and the assembled docket.
  // Restore those facts directly. Running reward, dialogue or equipment callbacks would award them twice.
  const objectives = [...policy.hearingDocket.prerequisites, ...policy.objectivesRequiredBySignature[point]];
  const lessonRooms: Readonly<Record<string, readonly string[]>> = policy.lessonRoomsByObjective;
  const map = [...policy.hearingDocket.prerequisites.flatMap(id => lessonRooms[id] ?? []), roomId];
  // The five required lessons connect at the Canopy. A cited city observation also proves
  // its own room and, for a room with one entrance, that entrance (e.g. C12 via C11).
  for (const reading of cited) {
    if (!reading.roomId.startsWith('spec002:')) continue;
    map.push(reading.roomId);
    const neighbors = policy.walkNeighbors[reading.roomId as keyof typeof policy.walkNeighbors];
    if (neighbors?.length === 1) map.push(neighbors[0]!);
  }
  return { ...run, choices: { ...run.choices, [point]: signature }, roomId, safePositionId: roomId + '.entry',
    safeState: verdict ? 'safe-continue' : 'stable-exploration',
    attempt: Math.max(run.attempt, signature.attempt),
    configurationRevision: cited.find(e => e.roomId === roomId)?.configurationRevision ?? run.configurationRevision,
    completedObjectiveIds: unique([...run.completedObjectiveIds, ...objectives]),
    completedQuestIds: verdict ? unique([...run.completedQuestIds, job.questId]) : run.completedQuestIds,
    flags: signature.option === 'IC-E1' ? { ...run.flags, [policy.spanWorks.restoredFlagId]: true } : run.flags,
    journal: { ...run.journal, evidence, mapRoomIds: unique([...run.journal.mapRoomIds, ...map]) } };
}

/** Join only newer, owner-confirmed decisions to a validated earlier snapshot. Each read is pinned
 * to the same slot revision and city epoch. The original image remains the source of personal progress. */
export async function restoreCityDecisions(read: Ready, slot: SaveSummary, epoch: number, api: GameApi, validator: SaveValidator):
  Promise<{ ok: true; read: Ready | null } | ApiFailure> {
  const sessionGeneration = api.capture();
  let campaign = read.snapshot;
  const physical = campaign.episodes.spec001;
  const canResumeInCity = physical.roomId.toString() === 'spec001:R12' && physical.position.safePositionId.toString() === 'spec001:R12.entry'
    && ironThresholdHandover(physical, read.underworld.outcomeHistory);
  const first = campaign.episodes.spec002.archivedRuns.length + 1;
  for (let generation = first; generation <= epoch + 1; generation++) {
    const city = campaign.episodes.spec002;
    let run = city.activeRun, successor: string | null = null;
    for (const point of ['IC-B1', 'IC-B2'] as const) {
      if (!api.isCurrent(sessionGeneration)) return { ok: false, kind: 'stale' };
      const result = await api.getCityDecision(slot, epoch, generation, point, run.choices[point]?.operationId);
      if (!result.ok) return result;
      if (!api.isCurrent(sessionGeneration)) return { ok: false, kind: 'stale' };
      if (point === 'IC-B2' && result.data.successor !== successor) return invalid;
      successor = result.data.successor;
      const merged = withDecision(run, point, result.data);
      if (merged === 'missing-proof') return { ok: true, read: null };
      if (!merged) return invalid;
      run = merged;
    }
    const verdict = run.choices['IC-B2'];
    const outcomeHistory = verdict && !city.activeRun.choices['IC-B2']
      ? [...campaign.outcomeHistory, { episodeId: 'spec002' as const, runId: run.runId, operationId: verdict.operationId }] : campaign.outcomeHistory;
    campaign = { ...campaign, episodes: { ...campaign.episodes, spec002: { ...city, activeRun: run } }, outcomeHistory };
    if (!successor) {
      if (canResumeInCity) campaign = { ...campaign, episodeId: 'spec002' };
      const bytes = new TextEncoder().encode(JSON.stringify(campaign));
      const checked = checkCampaign(bytes, campaign, validator);
      if (!checked.ok) return invalid;
      return { ok: true, read: Object.freeze({ ...read, snapshot: checked.candidate, underworld: freezeMigration(physicalProjection(checked.candidate)),
        explanations: Object.freeze([...read.explanations, 'Restored the current Iron City run and its confirmed decisions.']) }) };
    }
    const next = replayIronCity({ ...campaign, episodeId: 'spec002' }, { kind: run.safeState },
      { adventureId: campaign.adventureId, retiredRunId: run.runId, nextRunId: successor });
    if (!next) return invalid;
    campaign = { ...next, episodeId: campaign.episodeId };
  }
  return invalid;
}
