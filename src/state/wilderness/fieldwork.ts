// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { own, policy, sameId, steps } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import type { createWildernessAccess } from './access.ts';
import type { WildernessEvidence, WildernessSnapshot } from './campaign-types.ts';
import { admitWildernessCampaign } from './postern.ts';

export interface FieldworkHost {
  readonly access: Pick<ReturnType<typeof createWildernessAccess>, 'play'>
    & Partial<Pick<ReturnType<typeof createWildernessAccess>, 'canVisitStation'>>;
  current(): WildernessSnapshot | null;
  /** Synchronous installation in memory only. Never replace a newer image. */
  replace(expected: WildernessSnapshot, next: WildernessSnapshot): boolean;
}

export interface FieldReading {
  readonly stepId: string;
  readonly kind: WildernessEvidence['kind'];
  readonly fields: Readonly<WildernessFields>;
  /** Earlier step IDs in this attempt or existing prerequisite objective IDs. */
  readonly basis?: readonly string[];
}

const blocked = { ok: false } as const;

/** One admitted room and one trial at a time. Site metadata comes from the
 * registered model. Measurements and their dependencies must come from play.
 * The native reader independently checks the complete candidate before use. */
export function beginFieldwork(host: FieldworkHost, roomId: string) {
  const current = host.current();
  const snapshot = current && admitWildernessCampaign(current);
  const play = host.access.play;
  if (!snapshot || snapshot.episodeId !== 'spec007' || !play || play.roomId !== roomId) return blocked;
  const ledger = snapshot.episodes.spec007;
  const run = ledger.activeRun;
  const subjectId = own(policy.rooms, roomId)?.objectiveId;
  if (!run || run.roomId !== roomId || !subjectId || play.objectiveId !== subjectId) return blocked;
  const segment = run.activeSegment;
  const { journal, proofs } = segment;
  const proofId = proofs[subjectId];
  // Return to the Observatory can keep a proof in its original segment.
  const completed = proofId && [segment, ...run.archivedSegments]
    .map(s => s.journal.evidence.find(e => sameId(e.id, proofId))).find(Boolean);
  const prior = journal.evidence.filter(row => row.subjectId === subjectId).at(-1);
  const attempt = completed ? completed.attempt : (prior?.attempt ?? 0) + 1;

  const submit = (readings: readonly FieldReading[], number = attempt) => {
    if (proofId || host.current() !== current || host.access.play?.roomId !== roomId || !agrees(current, snapshot)
      || !Number.isSafeInteger(number) || number < attempt || !readings.length) return blocked;
    const registry = own(steps, subjectId);
    if (!registry) return blocked;
    const batch = new Map<string, WildernessEvidence>();
    for (const { stepId, kind, fields, basis = [] } of readings) {
      const variants = Object.entries(registry).find(([key]) => key.replace('{attempt}', String(number)) === stepId)?.[1];
      const rule = variants?.find(site => site.kind === kind && site.scope === 'core' && site.route === 'field'
        && site.roomId === roomId && (!site.origins || site.origins.includes(run.origin.kind))
        && (!site.accord || site.accord === segment.choices['spec007:EW-B1']?.option));
      if (!rule || batch.has(stepId)) return blocked;
      const { sourceRoomId, route, modelId, modelVersion, profileId, profileVersion, configuration, scope,
        observer, layer, family, vrf, atMs } = rule;
      const profile = own(policy.profiles, profileId);
      if (!profile) return blocked;
      const basisIds: string[] = [];
      for (const key of basis) {
        const id = batch.get(key)?.id ?? own(proofs, key);
        if (!id) return blocked;
        basisIds.push(id);
      }
      batch.set(stepId, { id: crypto.randomUUID(), roomId, sourceRoomId, subjectId, route, modelId, modelVersion,
        profileId, profileVersion, fixtureHash: profile.fixtureHash, configuration,
        configurationRevision: prior?.configurationRevision ?? 0, scope, observer, layer, family, vrf, atMs, kind,
        attempt: number, stepId, fields, basisIds, staleReason: null });
    }
    const rows = [...batch.values()];
    const last = rows.at(-1)!;
    if (last.kind !== 'proof' && last.kind !== 'failed' || rows.slice(0, -1).some(row =>
      row.kind === 'proof' || row.kind === 'failed')) return blocked;
    const evidence = journal.evidence.map(row => row.subjectId === subjectId && !row.staleReason
      ? { ...row, staleReason: 'retry' as const } : row);
    evidence.push(...rows);
    const activeSegment = { ...segment, journal: { ...journal, evidence },
      proofs: last.kind === 'proof' ? { ...proofs, [subjectId]: last.id } : proofs };
    const spec007 = { ...ledger, activeRun: { ...run, activeSegment } };
    const next = admitWildernessCampaign({ ...snapshot, episodes: { ...snapshot.episodes, spec007 } });
    if (!next || host.current() !== current || host.access.play?.roomId !== roomId || !host.replace(current, next)) {
      return blocked;
    }
    return { ok: true, snapshot: next } as const;
  };
  return Object.freeze({ ok: true, snapshot, run, attempt, completed: !!completed, submit } as const);
}
