// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { own, policy, steps } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import type { WildernessEvidence } from './campaign-types.ts';
import { beginCrossover } from './crossover.ts';
import { beginFieldwork, type FieldReading, type FieldworkHost } from './fieldwork.ts';
import { admitWildernessCampaign } from './postern.ts';

export interface TicketReading extends FieldReading {
  readonly route: WildernessEvidence['route'];
  readonly sourceRoomId: string;
}

const blocked = { ok: false } as const;

/** Install the mandatory ticket and its field objective together. The caller
 * supplies the actual measurements and ordered references. A visit needs an
 * earlier-realm evaluator. A source room label alone cannot authorize one. */
export function beginTicketFieldwork(host: FieldworkHost, roomId: 'spec007:W03' | 'spec007:W04') {
  const current = host.current();
  const field = beginFieldwork(host, roomId);
  if (!current || !field.ok || current !== host.current()) return blocked;
  const { snapshot, run, completed } = field;
  const objective = policy.rooms[roomId].objectiveId;
  const [ticket] = own(policy.choices.prerequisites, objective) ?? [];
  if (!ticket) return blocked;
  const eligible = () => {
    const play = host.access.play;
    return play?.roomId === roomId && play.objectiveId === objective && play.loanIds.includes(ticket)
      && host.current() === current && agrees(current, snapshot);
  };
  if (!eligible()) return blocked;
  const segment = run.activeSegment;
  const { journal, proofs } = segment;
  const prior = journal.evidence.filter(row => row.subjectId === ticket).at(-1);
  const attempt = completed ? field.attempt : Math.max(field.attempt, (prior?.attempt ?? 0) + 1);
  const configurationRevision = Math.max(prior?.configurationRevision ?? 0, roomId === 'spec007:W03' ? 1 : 0);
  const stations = beginCrossover(host, ticket, attempt, roomId === 'spec007:W03' ? configurationRevision : 0);
  if (!stations || !eligible()) return blocked;

  const submit = (readings: readonly TicketReading[], summary: FieldReading, number = attempt, revision = configurationRevision) => {
    // The Gatehouse is a fixed recording. The Bridge must observe all
    // three repairs in the final configuration, whatever their order.
    if (revision < configurationRevision || revision !== (roomId === 'spec007:W04' ? 3 : configurationRevision)) return blocked;
    if (completed || !eligible() || !Number.isSafeInteger(number) || number < attempt
      || readings.at(-1)?.kind !== 'proof' || summary.kind !== 'proof'
      || summary.basis?.length !== 1 || summary.basis[0] !== ticket) return blocked;
    const batch = new Map<string, WildernessEvidence>();
    const mixedOrVisit = readings.some(row => row.route === 'visit');
    const witnessed = (row: TicketReading) => !mixedOrVisit || row.route === 'field'
      || stations.witnessed(row, number, revision, summary.fields['repairs']);
    const objectiveReading = { ...summary, sourceRoomId: roomId, route: 'field' as const };
    for (const reading of [...readings, objectiveReading]) {
      const { stepId, kind, fields, basis = [], route, sourceRoomId } = reading;
      if (batch.has(stepId) || !witnessed(reading) || (route !== 'visit' && sourceRoomId !== roomId)) return blocked;
      const subjectId = reading === objectiveReading ? objective : ticket;
      const registry = own(steps, subjectId);
      const rule = registry && own(registry, stepId)?.find(s => s.roomId === roomId && s.scope === 'core'
        && s.sourceRoomId === sourceRoomId && s.route === route && s.kind === kind);
      if (!rule) return blocked;
      const { modelId, modelVersion, profileId, profileVersion, configuration, scope, observer, layer, family, vrf, atMs } = rule;
      const profile = own(policy.profiles, profileId);
      if (!profile) return blocked;
      const basisIds: string[] = [];
      for (const key of basis) {
        const id = batch.get(reading === objectiveReading ? readings.at(-1)!.stepId : key)?.id;
        if (!id) return blocked;
        basisIds.push(id);
      }
      batch.set(stepId, { stepId, kind, fields, route, sourceRoomId, roomId, subjectId, id: crypto.randomUUID(),
        attempt: number, configurationRevision: revision, basisIds, modelId, modelVersion, profileId, profileVersion,
        fixtureHash: profile.fixtureHash, configuration, scope, observer, layer, family, vrf, atMs, staleReason: null });
    }
    const evidence = journal.evidence.map(row => row.subjectId === ticket && !row.staleReason
      ? { ...row, staleReason: 'retry' as const } : row);
    evidence.push(...batch.values());
    const activeSegment = { ...segment, journal: { ...journal, evidence },
      proofs: { ...proofs, [ticket]: evidence.at(-2)!.id, [objective]: evidence.at(-1)!.id } };
    const spec007 = { ...snapshot.episodes.spec007, activeRun: { ...run, activeSegment } };
    const next = admitWildernessCampaign({ ...snapshot, episodes: { ...snapshot.episodes, spec007 } });
    if (!next || !eligible() || !readings.every(witnessed) || !host.replace(current, next)) return blocked;
    stations.dispose();
    return { ok: true, snapshot: next } as const;
  };
  return Object.freeze({ ok: true, snapshot, run, completed, attempt, configurationRevision, eligible, submit, stations } as const);
}
