// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import fieldHints from '../../../content/spec007/field-hints.json' with { type: 'json' };
import hints from '../../../content/spec007/hints.json' with { type: 'json' };
import { own, policy, sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import type { WildernessEvidence, WildernessJournal, WildernessSnapshot } from './campaign-types.ts';
import type { FieldworkHost } from './fieldwork.ts';
import type { Assistance, HintRoom } from './hints.ts';
import { admitWildernessCampaign } from './postern.ts';

type Hypothesis = WildernessJournal['hypotheses'][number];
type Writing = Pick<WildernessJournal, 'personalNotes' | 'hypotheses' | 'assistance'>;
const writing = ({ personalNotes, hypotheses, assistance }: WildernessJournal): Writing =>
  ({ personalNotes, hypotheses, assistance });
const active = (image: WildernessSnapshot) => image.episodes.spec007.activeRun;

function withWriting(image: WildernessSnapshot, annotations: Writing) {
  const ledger = image.episodes.spec007, run = ledger.activeRun;
  if (!run) return null;
  const segment = run.activeSegment;
  const activeSegment = { ...segment, journal: { ...segment.journal, ...annotations } };
  const spec007 = { ...ledger, activeRun: { ...run, activeSegment } };
  return admitWildernessCampaign({ ...image, episodes: { ...image.episodes, spec007 } });
}

// Resolve the approved title from its stable stage. A retired record
// names the old question without showing its answer or using today's draft.
export function hintTitle(roomId: string, stage: string) {
  const room = roomId.slice(8);
  if (room === 'W01') return own(hints.W01, stage)?.title ?? stage;
  if (room === 'W02') return stage.startsWith('cottage-')
    ? hints.W02.cottage.title.replace('{family}', stage.slice(8))
    : own(hints.W02, stage)?.title ?? stage;
  if (room === 'W05') {
    const [phase, send] = stage.split('-');
    return own(hints.W05, phase!)?.title.replace('{number}', send ?? '') ?? stage;
  }
  const section = own(fieldHints, room);
  return section && typeof section !== 'string' ? section.title : stage;
}

export function canAssess(question: Hypothesis, row: WildernessEvidence) {
  return row.roomId === question.roomId && row.attempt === question.attempt &&
    row.configurationRevision === question.configurationRevision && row.staleReason === null;
}

function textFits(value: string, limit: number) {
  return typeof value === 'string' && [...value].length <= limit && !/[\ud800-\udfff]/u.test(value);
}

/** One admitted room. Edits change only the active segment, in memory.
 * Preserve the field trial's immutable view while it is in progress. On
 * submission carry forward exactly this journal's annotations. An unrelated
 * writer, lost access, travel or disposal fences all outstanding controls. */
export function createFieldJournal(host: FieldworkHost) {
  let installed = host.current();
  let checked = installed && admitWildernessCampaign(installed);
  const roomId = checked && active(checked)?.roomId;
  const objectiveId = roomId && own(policy.rooms, roomId)?.objectiveId;
  let view = checked;
  let disposed = false;
  function live() {
    return !disposed && !!roomId && !!objectiveId && checked?.episodeId === 'spec007' &&
      host.access.play?.roomId === roomId && host.current() === installed && agrees(installed, checked);
  }
  function read() { return live() && checked ? checked.episodes.spec007 : null; }
  const journal = () => read()?.activeRun?.activeSegment.journal;
  function install(candidate: WildernessSnapshot | null) {
    if (!candidate || !installed || !live() || !host.replace(installed, candidate)) return false;
    installed = checked = candidate;
    return true;
  }
  const field: FieldworkHost = {
    access: {
      get play() { return live() ? host.access.play : null; },
      canVisitStation(expected, source) {
        return expected === view && live() && !!installed && !!host.access.canVisitStation?.(installed, source);
      },
    },
    current: () => live() ? view : null,
    replace(expected, next) {
      const notes = journal(), prior = active(expected), run = active(next);
      if (!notes || view !== expected || !prior || !run || next.episodeId !== 'spec007' ||
        next.adventureId !== expected.adventureId || run.roomId !== roomId || run.runId !== prior.runId ||
        run.activeSegment.segmentId !== prior.activeSegment.segmentId ||
        !agrees(writing(run.activeSegment.journal), writing(prior.activeSegment.journal)) ||
        !agrees(run.archivedSegments, prior.archivedSegments) ||
        !agrees(next.episodes.spec007.archivedRuns, expected.episodes.spec007.archivedRuns) ||
        !install(withWriting(next, writing(notes)))) return false;
      view = next;
      return true;
    },
  };

  function amend(notes: WildernessJournal, change: Partial<Writing>) {
    return !!checked && journal() === notes && install(withWriting(checked, { ...writing(notes), ...change }));
  }
  function putNotes(personalNotes: string) {
    const notes = journal();
    return !!notes && textFits(personalNotes, 4096) &&
      (notes.personalNotes === personalNotes || amend(notes, { personalNotes }));
  }
  function propose(text: string, attempt: number, revision?: number) {
    const notes = journal();
    if (!notes || !roomId || !textFits(text, 512) || !text.trim()) return false;
    const last = notes.evidence.filter(row => row.subjectId === objectiveId).at(-1);
    const configurationRevision = revision ?? last?.configurationRevision ?? 0;
    const hypothesis = { id: crypto.randomUUID(), roomId, text, attempt, configurationRevision, assessment: null };
    return amend(notes, { hypotheses: [...notes.hypotheses, hypothesis] });
  }
  function assess(id: string, evidenceId: string, interpretation: 'supports' | 'contradicts') {
    const notes = journal();
    const question = notes?.hypotheses.find(row => row.id === id);
    const row = notes?.evidence.find(entry => entry.id === evidenceId);
    if (!notes || !question || !row || question.assessment || !canAssess(question, row)) return false;
    const hypotheses = notes.hypotheses.map(item => item === question ? { ...question,
      assessment: { evidenceId, interpretation } } : item);
    return amend(notes, { hypotheses });
  }
  function history(): readonly Assistance[] {
    return journal()?.assistance.map(row => ({ room: row.roomId.slice(8) as HintRoom, title: hintTitle(row.roomId, row.stage),
      attempt: row.attempt, stage: row.stage, level: row.level })) ?? [];
  }
  function disclose(entry: Assistance) {
    const notes = journal();
    if (!notes || !roomId || !objectiveId || roomId !== 'spec007:' + entry.room) return false;
    const { attempt, stage, level } = entry;
    const prior = notes.assistance.filter(row => row.roomId === roomId && row.attempt === attempt && row.stage === stage);
    if (prior.some(row => row.level === level)) return true;
    if (policy.assistanceLevels[prior.length] !== level) return false;
    return amend(notes, { assistance: [...notes.assistance, { roomId, objectiveId, stage, attempt, level }] });
  }
  function carriedNotes() {
    if (!live() || !checked) return null;
    return { underworld: checked.notebook.personalNotes, city: checked.episodes.spec002.activeRun.journal.personalNotes };
  }
  return Object.freeze({ field, read, putNotes, propose, assess, history, disclose, carriedNotes, dispose() { disposed = true; } });
}
export type FieldJournal = ReturnType<typeof createFieldJournal>;

/** A Return keeps exact references to selected early records. Only the
 * referenced credit is still active. The rest belongs in labeled history. */
export function retainedReadings(run: NonNullable<ReturnType<typeof active>>) {
  const references = Object.values(run.activeSegment.proofs);
  return run.archivedSegments.flatMap(segment => segment.journal.evidence.filter(row =>
    references.some(id => sameId(id, row.id))));
}
