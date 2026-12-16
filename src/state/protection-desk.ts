// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quest from '../../content/spec002/quests/protection-desk.json';
import { correction, protectionFiles, type Finding, type ProtectionFile } from '../domain/protection-desk';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

const { roomId, revision:configurationRevision } = quest;
const observerId = 'spec002:Hall', stepId = 'file-protection';
type Hint = CityJournal['assistance'][number];
const hintId = (card: ProtectionFile, level: HintLevel) => 'spec002:' + card.id + '-hint-' + level;

function record(card: ProtectionFile, runId: string) {
  const common = { roomId, profileId:card.profile, caseId:'spec002:' + card.id, observerId,
    configurationRevision, stepId, tick:card.tick, traceIndex:0 };
  if (card.kind === 'admission') return { ...common, result:card.answer.source,
    fields:{ runId, ...card.answer, frameSource:card.mac, secureMac:card.listed, session:card.session } };
  if (card.kind === 'witnesses') return { ...common, result:card.answer.cause,
    fields:{ runId, ...card.observations, start:card.records.counters.start, end:card.records.counters.end } };
  return { ...common, result:card.answer.disposition, fields:{ runId, ...card.answer, ...card.arp, trust:card.trust,
    ticket:card.ticket?.assignment ?? null, binding:card.binding ? [card.binding] : [],
    permits:card.missing ? null : card.acl ? [card.acl] : [] } };
}

function matches(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length &&
    expected.every((value,i)=>matches(actual[i],value));
  if (expected && typeof expected === 'object') return !!actual && typeof actual === 'object' && !Array.isArray(actual) &&
    Object.keys(actual).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key,value])=>matches(Reflect.get(actual,key),value));
  return actual === expected;
}

function filed(run: CityRun, card: ProtectionFile) {
  const original = record(card,run.runId);
  return run.journal.evidence.find(e => e.caseId === original.caseId && !e.stale && e.staleReason === null &&
    e.attempt <= run.attempt && Object.entries(original).every(([key,value])=>matches(Reflect.get(e,key),value)));
}

/** Bound to this Hall visit. Re-read the run on each action so another view,
 * a restored decision or a retired room cannot stamp a second copy. The
 * optional papers never enter the hearing dossier or either signature. */
export function createProtectionDesk(current: () => CityRun | null, observations: CityObservation[],
  assist: (entry: Hint) => void, complete: (quest: string) => void) {
  const cards = protectionFiles();
  const here = () => {
    const run = current();
    return run?.roomId === roomId ? run : null;
  };
  function read() {
    const run = here();
    if (!run || !cards.length) return null;
    return structuredClone(cards.map(card => ({
      card, attempt:filed(run,card)?.attempt,
      hints:run.journal.assistance.filter(h => h.roomId === roomId && h.objectiveId === quest.id && h.hintId === hintId(card,h.level)),
    })));
  }
  function file(id: string, finding: Finding) {
    const run = here(), card = cards.find(c=>c.id===id);
    if (!run || !card) return null;
    const error = correction(card,finding);
    if (error) return { ok:false as const, message:error };
    if (!filed(run,card)) {
      observations.push(structuredClone({ ...record(card,run.runId), attempt:run.attempt,
        id:crypto.randomUUID(), stale:false, staleReason:null }));
      if (cards.every(c=>c===card || filed(run,c))) complete(quest.id);
    }
    return { ok:true as const };
  }
  function hint(id: string, level: HintLevel) {
    const run = here(), card = cards.find(c=>c.id===id);
    if (!run || !card || ![1,2,3].includes(level)) return false;
    const key = hintId(card,level);
    if (!run.journal.assistance.some(h=>h.hintId===key && h.attempt===run.attempt)) {
      assist({ roomId, objectiveId:quest.id, hintId:key, attempt:run.attempt, level });
    }
    return true;
  }
  return { read, file, hint };
}
export type ProtectionDesk = ReturnType<typeof createProtectionDesk>;
