// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { WildernessEvidence, WildernessJournal } from '../../state/wilderness/campaign-types.ts';
import { canAssess, hintTitle, retainedReadings, type FieldJournal } from '../../state/wilderness/field-journal.ts';
import { wildernessMap } from '../../state/wilderness/gates.ts';
import type { HintPage } from '../../state/wilderness/hints.ts';
import { readFieldBook, type GuestObservation } from '../../state/wilderness/notebook.ts';
import { verdictDocket, verdictTitles } from '../../state/wilderness/verdict.ts';
import { onExplicitActivation } from './activation.ts';
import { appendAddressText } from './address-groups.ts';
import './field-journal.css';

interface Support {
  readonly caption: string;
  readonly clue: string;
  readonly entries: readonly GuestObservation[];
  readonly question: HintPage | null;
  readonly revision?: number;
  readonly askHint?: (opener: HTMLElement, trigger?: MouseEvent) => void;
}

const hintNames = { method: 'Method', worked: 'Worked step', answer: 'Answer' };
const short = (id: string) => id.slice(id.indexOf(':') + 1);
const step = (entry: WildernessEvidence) => [short(entry.roomId), short(entry.subjectId), entry.observer,
  entry.stepId, 'Attempt ' + entry.attempt].join(' · ');
const readable = (value: unknown): string => Array.isArray(value) ? value.map(readable).join(' · ')
  : value === null ? 'None' : typeof value === 'object' ? Object.entries(value).map(([k,v]) =>
    k + ' ' + readable(v)).join(', ') : String(value);

/** Read only released fieldwork. Never use an anticipated trial, a hint
 * or a previous segment as evidence for a current observation. */
export function fieldJournalPage(doc: Document, book: FieldJournal, support: Support) {
  function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
    const el = doc.createElement(tag);
    el.textContent = text;
    return el;
  }
  function line(text: string) {
    const p = node('p');
    appendAddressText(p, text);
    return p;
  }
  function fold(text: string, ...children: HTMLElement[]) {
    const details = node('details');
    details.append(node('summary', text), ...children);
    return details;
  }
  function button(label: string, act: () => void) {
    const control = node('button', label);
    control.type = 'button';
    onExplicitActivation(control, act);
    return control;
  }
  const pane = node('div');
  pane.className = 'nq-journal';
  const ledger = book.read(), run = ledger?.activeRun;
  if (!run || !ledger) {
    pane.append(line('The current expedition is unavailable. Return to your room and check your visit.'));
    return pane;
  }
  const room = short(run.roomId), { journal } = run.activeSegment;
  const roomInfo = wildernessMap.room(run.roomId)!;
  const { question } = support;
  const docket = verdictDocket(run);
  const hearingClosed = room === 'W24' && !!docket.verdict;
  const progress = docket.verdict ? 'Signed ' + verdictTitles[docket.verdict] :
    (23 - docket.missing.length) + ' of 23 field proofs · ' + (docket.accord ? docket.accord + ' Accord' : 'Accord unsigned');
  const top = node('div');
  top.className = 'nq-journal-top';
  top.append(node('h3', room + ' · ' + roomInfo.name));
  if (support.askHint && question?.room === room) {
    const ask = node('button', hearingClosed ? 'Review hearing hints' : 'Ask for a hint');
    ask.type = 'button';
    ask.onclick = event => {
      if (!ask.isConnected || !book.read()) return;
      support.askHint!(ask, event);
    };
    top.append(ask);
  }
  const guide = node('section');
  guide.append(top, node('strong', progress));
  const clue = hearingClosed
    ? 'The hearing is closed. Use Last Router to reread your verdict. Use Quartermaster to read your dispatch or try the optional X7 investigation. You can return by W18 or W23.'
    : support.clue;
  for (const copy of new Set([support.caption, clue])) if (copy) guide.append(line(copy));
  const leads = fold('Open leads · ' + docket.missing.length + (docket.missing.length === 1 ? ' field proof due' : ' field proofs due'));
  for (const item of docket.missing) leads.append(line(short(item.roomId) + ' · ' + item.name + '. ' + item.observe));
  if (!docket.accord) leads.append(line('W09 · After proving the web, choose an Accord to take into the backbone.'));
  if (!docket.verdict) {
    leads.append(line('W24 · Read the hearing docket for directions. You can try a remedy or prepare a report before signing.'));
    if (!docket.masterTicket) leads.append(line('X6 · The Master of Two Worlds also needs the measurement at W17 and W23.'));
  } else leads.append(line('The Great Crossing is a future journey. You can still explore and review the dispatch.'));
  guide.append(leads);
  pane.append(guide);

  const notes = node('section'), status = node('p');
  status.setAttribute('role', 'status');
  const stale = () => { status.textContent = 'Your expedition changed. Reopen the notebook to see its current entries.'; };
  const label = node('label', 'My field notes');
  const area = node('textarea');
  area.rows = 3;
  area.value = journal.personalNotes;
  area.placeholder = 'What will you check on the way back?';
  const length = node('span');
  const count = () => { length.textContent = [...area.value].length + ' / 4096'; };
  count();
  area.oninput = () => {
    if (!area.isConnected) return;
    const chars = [...area.value];
    if (chars.length > 4096) area.value = chars.slice(0, 4096).join('');
    count();
    if (!book.putNotes(area.value)) stale();
    else status.textContent = chars.length > 4096 ? 'Only the first 4096 characters fit in these notes.' : '';
  };
  label.append(area);
  notes.append(label, length, line('These notes travel with you in this adventure. Writing here does not save your game.'), status);
  const carried = book.carriedNotes();
  if (carried?.underworld || carried?.city) {
    const earlier = fold('Earlier realms · Read only');
    if (carried.underworld) earlier.append(node('h4', 'Underworld'), node('p', carried.underworld));
    if (carried.city) earlier.append(node('h4', 'Iron City'), node('p', carried.city));
    notes.append(earlier);
  }
  pane.append(notes);

  function readings(rows: readonly WildernessEvidence[], label: string) {
    const body = fold(label + ' · ' + rows.length);
    body.ontoggle = () => {
      if (!body.open || body.childElementCount > 1) return;
      if (!rows.length) body.append(line('No field readings filed here yet.'));
      for (const row of [...rows].reverse()) {
        const item = fold(step(row), line([short(row.sourceRoomId), row.family.toUpperCase(), row.vrf, row.profileId,
          row.configuration, 'Revision ' + row.configurationRevision, row.atMs + ' ms', row.kind].join(' · ')));
        if (row.staleReason) item.append(line('Stale · ' + row.staleReason));
        const table = node('dl');
        for (const [name, value] of Object.entries(row.fields)) {
          const datum = node('dd');
          appendAddressText(datum, readable(value));
          table.append(node('dt', name), datum);
        }
        item.append(table);
        body.append(item);
      }
    };
    return body;
  }

  const evidence = node('section');
  evidence.append(node('h3', 'Field readings'));
  const local = readFieldBook(['W01', 'W02', 'W05'], support.entries);
  if (local.history.length) {
    const recent = fold('This visit · ' + local.history.length);
    for (const { entry, current } of [...local.history].reverse()) recent.append(line([
      current ? 'Current' : 'Stale', entry.observer, 'Attempt ' + entry.attempt, entry.family.toUpperCase(),
      entry.configuration, entry.caption].join(' · ')));
    evidence.append(recent);
  }
  const here = journal.evidence.filter(row => row.roomId === run.roomId && !row.staleReason);
  const away = journal.evidence.filter(row => row.roomId !== run.roomId && !row.staleReason);
  evidence.append(readings(here, 'Current · ' + room), readings(away, 'Other rooms'));
  const past = journal.evidence.filter(row => row.staleReason);
  if (past.length) evidence.append(readings(past, 'Stale readings'));
  const retained = retainedReadings(run);
  if (retained.length) evidence.append(readings(retained, 'Kept at the Observatory'));
  pane.append(evidence);

  function hypotheses(saved: WildernessJournal, active = false) {
    const list = node('div');
    for (const note of [...saved.hypotheses].reverse()) {
      const row = node('article');
      row.append(node('h4', short(note.roomId) + ' · Attempt ' + note.attempt + ' · Revision ' + note.configurationRevision),
        node('p', note.text));
      if (note.assessment) {
        const sample = saved.evidence.find(e => e.id.toLowerCase() === note.assessment!.evidenceId.toLowerCase());
        if (sample) row.append(line('Your reading · ' + note.assessment.interpretation + ' · ' + step(sample)
          + (sample.staleReason ? ' · Stale' : '')));
      } else if (active) {
        const matches = saved.evidence.filter(e => canAssess(note, e));
        if (!matches.length) row.append(line('Open · Compare with evidence from this attempt and configuration.'));
        else {
          const choose = node('label', 'Compare a reading'), select = node('select');
          for (const sample of matches) select.add(new Option(step(sample), sample.id));
          choose.append(select);
          const action = (kind: 'supports' | 'contradicts') => {
            if (!row.isConnected || !book.assess(note.id, select.value, kind)) return stale();
            refreshHypotheses();
            heading.focus();
          };
          row.append(choose, button('Supports', () => action('supports')), button('Contradicts', () => action('contradicts')));
        }
      }
      list.append(row);
    }
    return list;
  }
  const hunch = node('section'), heading = node('h3', 'Hypotheses'), records = node('div');
  heading.tabIndex = -1;
  hunch.append(heading);
  if (question && question.room === room) {
    const prompt = node('label', 'New hypothesis'), input = node('input');
    input.type = 'text';
    input.maxLength = 512;
    input.placeholder = 'I think the reply will…';
    prompt.append(input);
    const add = button('Record hypothesis', () => {
      if (!input.value.trim()) { input.focus(); return; }
      if (!book.propose(input.value, question.attempt, support.revision)) return stale();
      input.value = '';
      refreshHypotheses();
      heading.focus();
    });
    hunch.append(prompt, line(room + ' · Attempt ' + question.attempt + ' · Your idea earns no proof.'), add);
  }
  function refreshHypotheses() {
    const current = book.read()?.activeRun?.activeSegment.journal;
    if (current) records.replaceChildren(hypotheses(current, true));
  }
  refreshHypotheses();
  hunch.append(records);
  pane.append(hunch);

  function help(saved: WildernessJournal) {
    const list = fold('Help history · ' + saved.assistance.length,
      line('Only the first reading of each step is listed. Asking for help never changes your proof.'));
    list.ontoggle = () => {
      if (!list.open || list.childElementCount > 2) return;
      for (const hint of [...saved.assistance].reverse()) list.append(node('p', [
        short(hint.roomId), short(hint.objectiveId), 'Attempt ' + hint.attempt, hintTitle(hint.roomId, hint.stage), hintNames[hint.level],
      ].join(' · ')));
    };
    return list;
  }
  const history = node('section');
  history.className = 'nq-journal-history';
  history.append(node('h3', 'Expedition history'), help(journal));
  const segments = [...ledger.archivedRuns, run].flatMap((record, i) =>
    [...record.archivedSegments, ...(record === run ? [] : [record.activeSegment])].map((segment, j) =>
      ({ segment, title: 'Run ' + (i + 1) + ' · Segment ' + (j + 1) })));
  if (segments.length) {
    const archive = fold('Past segments · ' + segments.length, line('Labeled history. Earlier notes and help grant no new proof.'));
    for (const { segment, title } of segments.reverse()) {
      const previous = segment.journal, accord = segment.choices['spec007:EW-B1'], verdict = segment.choices['spec007:EW-B2'];
      const section = fold(title + ' · ' + (accord ? accord.option + ' Accord' : 'Unsigned') +
        (verdict ? ' · ' + verdictTitles[verdict.option] : ''));
      section.ontoggle = () => {
        if (!section.open || section.childElementCount > 1) return;
        section.append(node('p', previous.personalNotes || 'No personal notes.'), hypotheses(previous),
          help(previous), readings(previous.evidence, 'Historical readings'));
      };
      archive.append(section);
    }
    history.append(archive);
  }
  // The hint dialog leaves this notebook and its caret mounted. Refresh
  // the count when keyboard focus returns without rebuilding the editor.
  pane.addEventListener('focusin', () => {
    const current = book.read()?.activeRun?.activeSegment.journal;
    if (current && current.assistance.length !== helpCount) {
      history.querySelector('details')!.replaceWith(help(current));
      helpCount = current.assistance.length;
    }
  });
  let helpCount = journal.assistance.length;
  pane.append(history);
  return pane;
}
