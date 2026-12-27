// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { WildernessEvidence as Row, WildernessOrigin, WildernessSegment as Segment } from '../state/wilderness/campaign-types.ts';
import type { WildernessStepRef } from './wilderness-policy.ts';
import { registeredReading } from './wilderness-readings.ts';
import { issue, own, policy, reserve, sameId, sameIds, uuid, type ImageIssue } from './wilderness-rules.ts';

interface Trial {
  last: Row;
  current: Map<string, Row>;
  clocks: Map<string, number>;
}

export type Proofs = Map<string, Row>;
interface SegmentBook {
  rows: Map<string, Row>;
  position: Map<string, number>;
  trials: Map<string, Trial>;
  proofs: Proofs;
  lead?: Row;
}
const { choices } = policy;
const accordKey = 'spec007:EW-B1', verdictKey = 'spec007:EW-B2';

function sameTrial(a: Row, b: Row) {
  return a.attempt === b.attempt && a.configurationRevision === b.configurationRevision
    && a.profileId === b.profileId && a.configuration === b.configuration && a.scope === b.scope;
}

/** Verify a retired record at its original point in time, even when its
 * successor restored an identical configuration. Clocks are local to a site. */
function advance(book: SegmentBook, row: Row, previous: Trial | undefined) {
  const { attempt, configurationRevision, kind, stepId, subjectId } = row;
  let trial = previous;
  if (trial) {
    const { last } = trial;
    if (attempt < last.attempt || configurationRevision < last.configurationRevision) return false;
    if (attempt !== last.attempt || configurationRevision !== last.configurationRevision) {
      const reason = attempt !== last.attempt ? 'retry' : 'configuration';
      if (kind === 'retry' && attempt !== last.attempt + 1) return false;
      for (const reading of trial.current.values()) if (reading.staleReason !== reason) return false;
      book.proofs.delete(subjectId);
      trial = undefined;
    } else if (kind === 'retry' || !sameTrial(row, last)) return false;
  } else if (kind === 'retry') return false;
  if (!trial) {
    trial = { last: row, current: new Map(), clocks: new Map() };
    book.trials.set(subjectId, trial);
  }
  const replaced = trial.current.get(stepId);
  if (replaced && replaced.staleReason !== 'superseded') return false;
  if (replaced && book.proofs.get(subjectId) === replaced) book.proofs.delete(subjectId);
  if (row.atMs < (trial.clocks.get(row.sourceRoomId) ?? 0)) return false;
  trial.clocks.set(row.sourceRoomId, row.atMs);
  trial.last = row;
  trial.current.set(stepId, row);
  if (kind === 'proof') book.proofs.set(subjectId, row);
  if (subjectId === choices.lead) {
    if (book.lead || row.staleReason !== null) return false;
    book.lead = row;
  }
  return true;
}

function resolveBasis(row: Row, book: SegmentBook) {
  const basis: Row[] = [];
  let lastIndex = -2;
  for (const ref of row.basisIds) {
    const id = uuid(ref);
    const prior = book.rows.get(id), index = book.position.get(id);
    if (!prior || index === undefined || index <= lastIndex) return null;
    if (row.staleReason === null && prior.staleReason !== null) return null;
    if (row.subjectId === prior.subjectId || row.subjectId === choices.lead) {
      if (!sameTrial(row, prior) || book.trials.get(prior.subjectId)?.current.get(prior.stepId) !== prior) return null;
    } else if (book.proofs.get(prior.subjectId) !== prior) return null;
    basis.push(prior);
    lastIndex = index;
  }
  return basis;
}

function validSignature(segment: Segment, book: SegmentBook, ids: Set<string>) {
  const accord = segment.choices[accordKey], verdict = segment.choices[verdictKey];
  const { proofs, rows, lead, position } = book;
  if (!accord) return !verdict && !lead;
  const compact = choices.accords[accord.option];
  if (accord.warningVersion !== choices.warningVersion || !reserve(ids, accord.operationId)
    || !sameId(accord.proofId, proofs.get(choices.accordProof)?.id)) return false;
  if (!verdict) return !lead;
  if (!lead || verdict.warningVersion !== choices.warningVersion || !reserve(ids, verdict.operationId)
    || !sameId(verdict.accordOperationId, accord.operationId) || !compact.verdictIds.includes(verdict.option)) return false;

  const { subjectId, stepId } = compact.assignment;
  const assignment = rows.get(uuid(verdict.assignmentId));
  if (!assignment || assignment.subjectId !== subjectId || assignment.stepId !== stepId
    || !sameId(assignment.id, proofs.get(subjectId)?.basisIds[0])) return false;
  const signedAt = position.get(uuid(lead.id))!;
  const validProof = (subject: string, id: string | undefined) => {
    const proof = proofs.get(subject);
    return proof && proof.scope === 'core' && sameId(id, proof.id) && position.get(uuid(proof.id))! < signedAt;
  };
  if (verdict.proofIds.length !== choices.objectives.length ||
    !choices.objectives.every((subject, i) => validProof(subject, verdict.proofIds[i]))) return false;
  const branch = choices.verdicts[verdict.option];
  if (branch.ticketIds.length !== Object.keys(verdict.ticketIds).length
    || !branch.ticketIds.every(subject => validProof(subject, own(verdict.ticketIds, subject)))) return false;

  // The signed path is the one evidenced by the ordered bundle. Other
  // rehearsals, even successful ones, cannot be substituted at confirmation.
  const hearing = branch.hearingOrder.map(key => verdict.hearing[key]!);
  if (!sameIds(hearing, lead.basisIds)) return false;
  const path = rows.get(uuid(hearing[0]!));
  if (!path) return false;
  for (const [i, key] of branch.hearingOrder.entries()) {
    const actual = rows.get(uuid(hearing[i]!));
    const expected = own<Record<string, WildernessStepRef>>(branch.hearing, key);
    if (!actual || !expected || actual.subjectId !== expected.subjectId || actual.stepId !== expected.stepId
      || actual.kind !== 'observed' || actual.staleReason || !sameTrial(path, actual)) return false;
    if ((key === 'ipv4Id' || key === 'ipv6Id') && !sameId(actual.basisIds[0], path.id)) return false;
    if (key === 'translationId' && !sameId(actual.basisIds[0], proofs.get('spec007:O23')?.id)) return false;
  }
  return true;
}

function validNotes(segment: Segment, origin: WildernessOrigin, book: SegmentBook, ids: Set<string>) {
  const { journal } = segment;
  for (const h of journal.hypotheses) {
    if (!reserve(ids, h.id) || !journal.mapRoomIds.includes(h.roomId)) return false;
    if (h.assessment) {
      const key = uuid(h.assessment.evidenceId), row = book.rows.get(key);
      if (!row || book.position.get(key)! < 0 || row.roomId !== h.roomId
        || row.attempt !== h.attempt || row.configurationRevision !== h.configurationRevision) return false;
    }
  }
  const disclosures = new Map<string, number>();
  for (const { roomId, objectiveId, stage, attempt, level } of journal.assistance) {
    const room = own(policy.rooms, roomId), allowed = own(policy.stageOrigins, stage);
    if (!room || room.objectiveId !== objectiveId || !journal.mapRoomIds.includes(roomId)
      || !(room.stages as string[]).includes(stage) || allowed && !allowed.includes(origin.kind)) return false;
    const key = roomId + '/' + attempt + '/' + stage;
    const index = disclosures.get(key) ?? 0;
    if (level !== policy.assistanceLevels[index]) return false;
    disclosures.set(key, index + 1);
  }
  return true;
}

/** Seed only the previous return's eligible terminal rows. References stay
 * attached to their original UUID even through multiple consecutive returns. */
export function validateTrials(segment: Segment, origin: WildernessOrigin, retained: Proofs, ids: Set<string>, path: string):
  { proofs: Proofs } | ImageIssue {
  const book: SegmentBook = { rows: new Map(), position: new Map(), trials: new Map(), proofs: new Map(retained) };
  for (const row of retained.values()) {
    book.rows.set(uuid(row.id), row);
    book.position.set(uuid(row.id), -1);
  }
  const { journal } = segment;
  for (const [i, row] of journal.evidence.entries()) {
    const here = path + '/journal/evidence/' + i;
    const room = own(policy.rooms, row.roomId);
    if (!reserve(ids, row.id) || !room || room.ruleId !== row.modelId || !journal.mapRoomIds.includes(row.roomId)
      || row.route === 'field' && !journal.mapRoomIds.includes(row.sourceRoomId)) return issue(here, 'reference');
    if (!room.requires.every(subject => book.proofs.has(subject))) return issue(here, 'objective');
    const trial = book.trials.get(row.subjectId);
    const basis = resolveBasis(row, book);
    const rule = basis && registeredReading(row, origin, segment.choices, basis, trial?.last);
    // A return keeps completed early work on its original trial. A new
    // attempt, even a failed one, cannot coexist with that inherited proof.
    if (!rule || retained.has(row.subjectId)
      || rule.accord && !sameId(book.proofs.get(choices.accordProof)?.id, segment.choices[accordKey]?.proofId)
      || !advance(book, row, trial)) return issue(here, 'measurement');
    book.rows.set(uuid(row.id), row);
    book.position.set(uuid(row.id), i);
  }
  for (const trial of book.trials.values()) {
    for (const row of trial.current.values()) if (row.staleReason) return issue(path + '/journal/evidence', 'measurement');
  }
  if (book.proofs.size !== Object.keys(segment.proofs).length) return issue(path + '/proofs', 'objective');
  for (const [subject, row] of book.proofs) {
    if (row.staleReason !== null || !sameId(own(segment.proofs, subject), row.id)) return issue(path + '/proofs/' + subject, 'objective');
    const required = own(choices.prerequisites, subject) ?? [];
    if (!required.every(key => row.basisIds.some(id => sameId(id, book.proofs.get(key)?.id)))) {
      return issue(path + '/proofs/' + subject, 'objective');
    }
  }
  if (!validNotes(segment, origin, book, ids)) return issue(path + '/journal', 'reference');
  if (!validSignature(segment, book, ids)) return issue(path + '/choices');
  return { proofs: book.proofs };
}
