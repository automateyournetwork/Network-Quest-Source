// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { own, policy, sameId, uuid } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import { archivedPosternLead, posternReading, signedHallReceipt } from '../postern.ts';
import type { CampaignState, CityRunHistory } from '../types.ts';
import type { WildernessOrigin, WildernessSnapshot } from '../wilderness/campaign-types.ts';
import { pristineUnderworld } from './campaign.ts';

type Service = Extract<WildernessOrigin, { kind: 'IC-E1' | 'IC-E2' }>;
type Archive = Extract<WildernessOrigin, { kind: 'dead-letter' }>;
interface Source {
  readonly outcomeIndex: number;
  readonly origin: Service | Archive;
}

/** The v2 reader still owns old progress. Remove only members supplied solely
 * by this expedition, even when their historical character ID is shared. */
export function earlierView(image: WildernessSnapshot) {
  const { player, episodes: { spec001, spec002, spec007 } } = image;
  const roster = new Set([...player.recruits, ...spec002.activeRun.recruits].map(r => r.characterId));
  const guides = new Set(spec007.collection.recruits.map(r => r.characterId));
  if (player.activeAllyIds.length > policy.collection.partyLimit
    || player.activeAllyIds.some(id => !roster.has(id) && !guides.has(id))) return null;
  const activeAllyIds = player.activeAllyIds.filter(id => roster.has(id));
  return { ...image, saveSchemaVersion: 2, contentVersion: '2.0.0', episodeId: spec007.earlierEpisodeId,
    episodes: { spec001, spec002 }, player: { ...player, activeAllyIds },
    outcomeHistory: image.outcomeHistory.filter(e => e.episodeId !== 'spec007') };
}

export function pristineDirect(earlier: CampaignState) {
  const { direct } = policy.entry;
  const { runId, ...shell } = earlier.episodes.spec002.activeRun;
  return earlier.episodeId === direct.earlierEpisodeId && earlier.episodes.spec001.roomId === direct.roomId
    && pristineUnderworld(earlier) && earlier.episodes.spec001.configurationRevision === 0
    && sameId(runId, earlier.adventureId) && !earlier.episodes.spec002.archivedRuns.length && agrees(shell, direct.cityShell);
}

export function sameOrigin(a: WildernessOrigin, b: WildernessOrigin) {
  if (a.kind === 'direct' || b.kind === 'direct') return a.kind === b.kind;
  if (a.kind !== b.kind || !sameId(a.sourceRunId, b.sourceRunId) || !sameId(a.verdictId, b.verdictId)
    || !(a.leadId === null && b.leadId === null || sameId(a.leadId ?? undefined, b.leadId ?? undefined))) return false;
  return a.kind !== 'dead-letter' || b.kind === 'dead-letter' && a.letter === b.letter
    && sameId(a.shutdownRunId, b.shutdownRunId) && sameId(a.shutdownVerdictId, b.shutdownVerdictId);
}

function hall(run: CityRunHistory) {
  const signed = signedHallReceipt(run);
  return signed && (!Object.hasOwn(signed.slip.fields, 'repair') || signed.slip.fields['repair'] === signed.repair) ? signed : null;
}

/** Cross-check the generated finite receipt against the original Postern
 * calculation. An archived Hall verdict alone supplies no data frame. */
function serviceLead(run: CityRunHistory, signed: NonNullable<ReturnType<typeof hall>>) {
  if (signed.option === 'IC-E3') return null;
  const lead = archivedPosternLead(run);
  const { service } = policy.entry;
  const contract = service.services[signed.option];
  const repair = contract.repairs[signed.repair];
  if (!lead || contract.charter !== signed.charter) return null;
  const refs = { runId: run.runId, dispatchId: signed.fields.dispatchId, verdictId: signed.verdictId, hallReceipt: signed.slip.id };
  if (!service.referenceFields.every(key => {
    const observed = own(lead.fields, key);
    return typeof observed === 'string' && sameId(observed, own(refs, key));
  })) return null;
  const { id, attempt, ...observed } = lead;
  if (attempt < signed.slip.attempt) return null;
  return agrees(observed, { ...service.lead, configurationRevision: signed.slip.configurationRevision,
    tick: repair.tick, fields: { ...repair.fields, ...refs } }) ? id : null;
}

/** Index by the ruling effective at entry, not the one effective at restore.
 * A later city replay leaves each older provenance chain intact. */
export function citySources(image: WildernessSnapshot, ids: Set<string>) {
  const { spec001, spec002 } = image.episodes;
  const { service, archive } = policy.entry;
  const sources = new Map<string, Source>();
  const outcomes = new Map<string, number>();
  ids.add(uuid(image.adventureId)).add(uuid(spec001.attemptId));
  for (const h of image.notebook.hypotheses) ids.add(uuid(h.id));
  for (const m of image.notebook.measurements) ids.add(uuid(m.id)).add(uuid(m.attemptId));
  for (const [index, outcome] of image.outcomeHistory.entries()) {
    if (outcome.episodeId === 'spec002') outcomes.set(uuid(outcome.operationId), index);
    if (outcome.episodeId === 'spec001') ids.add(uuid(outcome.event.id)).add(uuid(outcome.event.attemptId));
  }
  let latest: Pick<Archive, 'sourceRunId' | 'verdictId' | 'leadId' | 'letter'> | undefined;
  for (const run of [...spec002.archivedRuns, spec002.activeRun]) {
    ids.add(uuid(run.runId));
    for (const signature of Object.values(run.choices)) if (signature) ids.add(uuid(signature.operationId));
    for (const h of run.journal.hypotheses) ids.add(uuid(h.id));
    for (const row of run.journal.evidence) ids.add(uuid(row.id));
    const signed = hall(run);
    if (!signed) continue;
    const key = uuid(signed.verdictId);
    const outcomeIndex = outcomes.get(key);
    if (outcomeIndex === undefined) continue;
    if (signed.option === 'IC-E3') {
      if (latest && signed.option === archive.shutdown) sources.set(key, { outcomeIndex,
        origin: { ...latest, kind: 'dead-letter', shutdownRunId: run.runId, shutdownVerdictId: signed.verdictId } });
      continue;
    }
    const leadId = serviceLead(run, signed);
    const source = { sourceRunId: run.runId, verdictId: signed.verdictId, leadId };
    const letter = leadId ? archive.survivingLead : archive.absentLead;
    if (letter !== 'copy' && letter !== 'example') continue;
    latest = { ...source, letter };
    if (!leadId) continue;
    // Archives have lost their objective list. A surviving original receipt
    // backs an existing expedition, but cannot be used to open today's door.
    if (run === spec002.activeRun) {
      const reading = posternReading(spec002.activeRun);
      if (reading.kind !== 'service' || !reading.earned || !sameId(leadId, reading.lead?.id)
        || !spec002.activeRun.completedObjectiveIds.includes(service.objectiveId)) continue;
    }
    sources.set(key, { outcomeIndex, origin: { ...source, kind: signed.option, leadId } });
  }
  return (origin: WildernessOrigin) => {
    if (origin.kind === 'direct') return -1;
    const source = sources.get(uuid(origin.kind === 'dead-letter' ? origin.shutdownVerdictId : origin.verdictId));
    return source && sameOrigin(origin, source.origin) ? source.outcomeIndex : undefined;
  };
}
