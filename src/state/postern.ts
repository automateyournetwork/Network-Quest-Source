// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C12.json' with { type: 'json' };
import policy from '../services/campaign-policy.generated.json' with { type:'json' };
import { readCanopy } from './canopy-reading';
import { agrees } from './city-outcomes';
import type { CityObservation } from './exchange-journal';
import { deliverToGateway } from './hall-gateway';
import type { CityRun, CityRunHistory } from './types';

const { objectiveId, profileId, caseId, observerId, id:roomId } = room;
const hall = policy.spanWorks.installationRoomId;
const stepId = 'gateway-received';

/** A signed and reconciled run may carry just the compact Hall slip.
 * Never turn that ARP exchange (or the Quay receipt) into a data receipt. */
export function signedHallReceipt(run: CityRun | CityRunHistory) {
  const dispatch = run.choices['IC-B1'], verdict = run.choices['IC-B2'];
  if (!verdict || !dispatch || !run.journal.mapRoomIds.includes(hall)) return null;
  const { option, repair } = verdict;
  const charter = dispatch.option;
  if (charter !== 'span-works' && charter !== 'courier-escort') return null;
  if (option !== 'IC-E3' && option !== (charter === 'span-works' ? 'IC-E1' : 'IC-E2')) return null;
  const rule = policy.verdictReceipts[option];
  const slip = run.journal.evidence.find(e => verdict.evidenceIds.some(id => id.toLowerCase() === e.id.toLowerCase())
    && e.roomId === hall && e.attempt === verdict.attempt && e.profileId === rule.profileId && e.caseId === rule.caseId
    && e.observerId === rule.observerId && e.stepId === rule.stepId && e.result === rule.result && !e.stale && !e.staleReason
    && Object.entries(rule.fields).every(([key,value]) => e.fields[key] === value));
  if (!slip) return null;
  const fields = { runId:run.runId, charter, dispatchId:dispatch.operationId };
  if (Object.entries(fields).some(([key,value]) => Object.hasOwn(slip.fields,key) && slip.fields[key] !== value)) return null;
  if ('completedObjectiveIds' in run && (!run.completedObjectiveIds.includes('spec002:O07') ||
      slip.attempt > run.attempt || (option === 'IC-E1' && run.flags[policy.spanWorks.restoredFlagId] !== true))) return null;
  const proof = { charter, slip, fields, verdictId:verdict.operationId } as const;
  if (option === 'IC-E3') return repair === null ? { ...proof, option, repair } as const : null;
  if (repair !== 'spare-jack' && repair !== 'port-reassignment') return null;
  return { ...proof, option, repair } as const;
}

function order(run: CityRun | CityRunHistory) {
  const signed = signedHallReceipt(run);
  if (!signed) return null;
  const { option, repair, slip, fields, verdictId } = signed;
  if (option === 'IC-E3') return { kind:'shutdown' as const };
  return { kind:'service' as const, repair, tree:option === 'IC-E1' ? 0 as const : 2 as const,
    revision:slip.configurationRevision, fields:{ ...fields, verdictId, hallReceipt:slip.id } } as const;
}
type Service = Extract<ReturnType<typeof order>,{kind:'service'}>;

function receipt(job: Service, attempt: number) {
  const delivery = deliverToGateway(readCanopy('span',job.tree,attempt),job.repair,job.revision,room.letter);
  if (!delivery) return null;
  const { tick, ...readings } = delivery;
  return { roomId, profileId, caseId, observerId, stepId, tick, attempt, configurationRevision:job.revision,
    result:'local-receipt', stale:false, staleReason:null,
    fields:{ ...job.fields, ...readings, nextObserver:null, status:room.status } };
}

/** Recheck the persisted octets, route, observer and signed order. Archives
 * keep the verdict attempt but have no current attempt or filing desk. */
function verifiedLead(run: CityRunHistory, job: Service, currentAttempt: number | null) {
  const latest = [...run.journal.evidence].reverse().find(e => e.roomId === roomId && e.profileId === profileId && e.stepId === stepId);
  if (latest && run.journal.mapRoomIds.includes(roomId) && !latest.stale && !latest.staleReason &&
      (currentAttempt === null || latest.attempt <= currentAttempt) && latest.attempt >= run.choices['IC-B2']!.attempt) {
    const { id, ...observed } = latest;
    const expected = receipt(job,latest.attempt);
    if (expected && agrees(observed,expected)) return { id,...expected };
  }
  return null;
}

/** A surviving archived transmission can supply a copy, never a filing. */
export function archivedPosternLead(run: CityRunHistory) {
  const job = order(run);
  return job?.kind === 'service' ? verifiedLead(run,job,null) : null;
}

export function posternReading(run: CityRun) {
  const job = order(run);
  const earned = run.completedObjectiveIds.includes(objectiveId);
  if (!job) return { kind:'waiting' as const, earned:false };
  if (job.kind === 'shutdown') return { ...job, earned };
  return { ...job, earned, lead:verifiedLead(run,job,run.attempt) };
}

export function createPostern(current: () => CityRun | null, record: (entry:CityObservation) => void, award: () => void) {
  function read() {
    const run = current();
    return run && posternReading(run);
  }
  function send() {
    const run = current();
    if (run?.roomId !== roomId || !run.journal.mapRoomIds.includes(roomId)) return false;
    const job = posternReading(run);
    if (job.kind !== 'service' || job.lead) return false;
    const next = receipt(job,run.attempt);
    if (!next) return false;
    record({ id:crypto.randomUUID(), ...next });
    return true;
  }
  function file() {
    const run = current();
    if (run?.roomId !== roomId) return false;
    const job = posternReading(run);
    if (job.kind !== 'service' || !job.lead || job.earned) return false;
    award();
    return true;
  }
  function hearShutdown() {
    const run = current();
    if (!run || (run.roomId !== hall && run.roomId !== roomId)) return false;
    const job = posternReading(run);
    if (job.kind !== 'shutdown' || job.earned) return false;
    award();
    return true;
  }
  return { kind:'postern' as const, read, send, file, hearShutdown };
}
export type Postern = ReturnType<typeof createPostern>;
