// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { canAssessBellHypothesis, type BellReceipt } from '../state/notebook';
import type { CityObservation, ExchangeNotebook } from '../state/exchange-journal';

const local = (id: string) => id.replace(/^spec002:/, '');
type Context = BellReceipt['context'];
type Receipt = ReturnType<ExchangeNotebook['receipts']>[number];

function formatReading(value: unknown): string {
  if (value === null) return 'None recorded';
  if (Array.isArray(value)) return value.length ? value.map(formatReading).join(', ') : 'Empty';
  if (typeof value === 'object') return Object.entries(value).map(([key, field]) => `${key} ${formatReading(field)}`).join(' · ');
  return String(value);
}

const fieldNames: Readonly<Record<string, string>> = {
  before: 'Register before', after: 'Register after', prediction: 'Predicted egress', predictedEgress: 'Predicted egress',
  observedEgress: 'Observed egress', source: 'Source MAC', destination: 'Destination MAC', ingressPortId: 'Ingress port',
  bench: 'Bench connection', carrier: 'Carrier up', passed: 'Passed', suppliedFcsHex: 'Supplied FCS', computedFcsHex: 'Calculated FCS',
  runId: 'City run', dispatchId: 'Dispatch reference', charter: 'Crew order', verdictId: 'Ruling reference',
  hallReceipt: 'Hall receipt', gatewayMac: 'Gateway MAC', remoteIp: 'Remote IP', nextHop: 'Next hop',
  ingress: 'Ingress', vlan: 'VLAN', lastHop: 'Last port', route: 'Path through the city', frame: 'Frame bytes',
  nextObserver: 'Next observer', status: 'Status',
};
export function recordedFields(fields: Readonly<Record<string, unknown>>) {
  return Object.entries(fields).map(([key, value]) => [fieldNames[key] ?? key, formatReading(value)] as const);
}

/** Present the observation before its identifiers. The receipt proves only the
 * city hop, even on a later visit from the Wilderness. Keep every saved field. */
export function posternEvidence(doc: Document, record: CityObservation) {
  const slip = doc.createElement('section');
  slip.className = 'city-receipt';
  const heading = doc.createElement('h4');
  heading.textContent = 'C12 · Local gateway receipt · ' + (record.stale ? 'Earlier reading' : 'Current');
  const status = doc.createElement('p');
  status.textContent = formatReading(record.fields['status']);
  const readings = doc.createElement('dl');
  const detail = doc.createElement('details'), summary = doc.createElement('summary');
  const references = doc.createElement('dl');
  summary.textContent = 'Frame bytes and filing references';
  detail.append(summary, references);
  const technical = ['frame', 'runId', 'verdictId', 'dispatchId', 'hallReceipt'];
  for (const [key, value] of Object.entries(record.fields)) {
    if (key === 'status') continue;
    const term = doc.createElement('dt'), answer = doc.createElement('dd');
    term.textContent = fieldNames[key] ?? key;
    answer.textContent = key === 'charter' && typeof value === 'string' ? value.replaceAll('-', ' ') : formatReading(value);
    if (key === 'frame') answer.className = 'city-frame-bytes';
    (technical.includes(key) ? references : readings).append(term, answer);
  }
  slip.append(heading, status, readings);
  if (references.childElementCount) slip.append(detail);
  return slip;
}

export function createBellNotebookView(doc: Document, notes: ExchangeNotebook) {
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
    const el = doc.createElement(tag);
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function button(label: string, onClick: () => void) {
    const el = element('button', label);
    el.type = 'button';
    el.addEventListener('click', onClick);
    return el;
  }
  const section = element('section');
  section.setAttribute('aria-label', 'Exchange notebook');
  const find = element('label', 'Search receipts ');
  const search = element('input');
  search.type = 'search';
  search.placeholder = 'Case, tick, port or MAC';
  find.append(search);
  const picker = element('label', 'Read a bell receipt ');
  const selection = element('select');
  picker.append(selection);
  const entry = element('div'), baseline = element('div');
  let records: Receipt[] = [], current: Context;
  const selected = () => records.find(r => r.key === selection.value);
  const compare = button('Keep this receipt for comparison', () => {
    const receipt = selected();
    if (receipt) notes.comparisonKey = receipt.key;
    show();
    selection.focus();
  });
  const clear = button('Clear comparison', () => { notes.comparisonKey = ''; show(); selection.focus(); });

  const editor = element('label', 'My hypothesis ');
  const input = element('textarea');
  input.rows = 2;
  input.value = notes.draft;
  input.addEventListener('input', () => { notes.draft = input.value; });
  editor.append(input);
  const feedback = element('p');
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-label', 'Hypothesis update');
  feedback.tabIndex = -1;
  const pin = button('Pin hypothesis', () => {
    if (notes.pin(input.value)) {
      notes.draft = input.value = '';
      feedback.textContent = 'Hypothesis pinned. Ring a bell to collect evidence.';
      show();
    } else {
      feedback.textContent = 'Enter 1 to 512 characters with some visible text. The notebook holds 64 hypotheses.';
    }
    input.focus();
  });
  const hypotheses = element('ol');
  hypotheses.setAttribute('aria-label', 'Pinned hypotheses');
  const preparation = element('fieldset');
  preparation.append(element('legend', 'Before ringing a bell'), editor, pin, feedback);
  section.append(element('h3', 'Exchange notebook'), find, picker, compare, clear, baseline, entry,
    element('h3', 'Hypotheses'), hypotheses);

  function provenance(scope: Context) {
    const age = scope.attempt === current.attempt && scope.configurationRevision === current.configurationRevision ? 'Current' : 'Historical';
    return `${age} attempt ${scope.attempt} · room ${local(scope.roomId)} · observer ${local(scope.observerId)} · configuration ${scope.configurationRevision} · case ${local(scope.caseId)} · profile ${local(scope.profileId)}`;
  }

  function renderReceipt(target: HTMLElement, receipt: Receipt, kept: boolean) {
    if ('saved' in receipt) {
      const e = receipt.saved;
      target.append(element('p', `${provenance(e)} · ${e.stepId} · tick ${e.tick}. ${e.result}`));
      if (e.staleReason) target.append(element('p', e.staleReason));
      const fields = element('dl');
      for (const [label, value] of recordedFields(e.fields)) {
        fields.append(element('dt', label), element('dd', value));
      }
      target.append(fields);
      return;
    }
    const { step, prediction, context } = receipt;
    const fields = element('p', `${provenance(context)} · ${step.stepId} · tick ${step.tick}.`);
    const ports = step.egress.map(copy => local(copy.portId));
    target.append(fields, element('p', `Prediction: ${prediction ? prediction.map(local).join(', ') || 'no ports' : 'none entered'}. Observed egress: ${ports.join(', ') || 'no ports'}.`));
    const table = element('table'), caption = element('caption', kept ? 'Kept receipt MAC address table' : 'MAC address table before and after this send');
    table.setAttribute('aria-description', fields.textContent ?? '');
    table.append(caption);
    const headings = table.createTHead().insertRow();
    for (const label of ['When', 'VLAN', 'Source MAC', 'Port', 'Last seen tick']) {
      const cell = element('th', label); cell.scope = 'col'; headings.append(cell);
    }
    const body = table.createTBody();
    for (const [label, db] of [['Before', step.databaseBefore], ['After', step.databaseAfter]] as const) {
      for (const r of db.rows.length ? db.rows : [null]) {
        const row = body.insertRow(), state = element('th', label);
        state.scope = 'row'; row.append(state);
        if (r) row.append(element('td', String(r.vid)), element('td', r.mac), element('td', local(r.portId)), element('td', String(r.lastSeenTick ?? 'Static')));
        else {
          const empty = element('td', 'Empty table'); empty.colSpan = 4; row.append(empty);
        }
      }
    }
    target.append(table);
  }

  function show() {
    const receipt = selected();
    entry.replaceChildren(); baseline.replaceChildren(); hypotheses.replaceChildren();
    picker.hidden = !selection.options.length;
    const kept = records.find(r => r.key === notes.comparisonKey);
    compare.hidden = !receipt || kept?.key === receipt.key;
    clear.hidden = !kept;
    if (receipt) renderReceipt(entry, receipt, false);
    else entry.append(element('p', records.length ? 'No matching receipts.' : 'The clerk has recorded no sends.'));
    if (kept) {
      if (kept.key === receipt?.key) baseline.append(element('p', 'Receipt kept. Select another receipt to compare both registers.'));
      else {
        baseline.append(element('h3', 'Kept receipt'));
        renderReceipt(baseline, kept, true);
        entry.prepend(element('h3', 'Selected receipt'));
      }
    }
    for (const [index, note] of notes.hypotheses.entries()) {
      const row = element('li');
      row.append(element('p', note.text), element('p', provenance(note.context)));
      if (note.result) {
        const result = note.result;
        const evidence = records.find(r => r.key === result.receiptKey)!;
        row.append(element('p', `Your assessment: ${evidence.step.stepId} at tick ${evidence.step.tick} ${result.interpretation} this hypothesis.`));
      } else if (receipt && !('saved' in receipt) && canAssessBellHypothesis(note, receipt, current)) {
        for (const interpretation of ['supports', 'contradicts'] as const) {
          row.append(button(`Selected receipt ${interpretation} hypothesis ${index + 1}`, () => {
            if (notes.assess(index, receipt.key, interpretation)) {
              feedback.textContent = `Recorded your assessment for hypothesis ${index + 1}.`;
              show(); feedback.focus();
            }
          }));
        }
      } else if (note.context.attempt === current.attempt) {
        row.append(element('p', 'Select a receipt from a send made after pinning this hypothesis.'));
      } else row.append(element('p', 'This hypothesis ended its attempt without an assessment.'));
      hypotheses.append(row);
    }
  }
  function filter() {
    const query = search.value.trim().toLowerCase();
    const before = selection.value;
    const options: HTMLOptionElement[] = [];
    for (const r of records) {
      const label = `Attempt ${r.context.attempt} · ${r.step.stepId} · tick ${r.step.tick}`;
      const data = 'saved' in r ? r.saved.fields : {
        before: r.step.databaseBefore.rows, after: r.step.databaseAfter.rows, ingress: r.step.ingressPortId,
        ports: r.step.egress.map(copy => copy.portId), prediction: r.prediction,
      };
      const reason = 'saved' in r ? r.saved.result : r.step.reason;
      if (query && ![label, provenance(r.context), reason, formatReading(data)].join(' ').toLowerCase().includes(query)) continue;
      const option = element('option', label);
      option.value = r.key;
      options.push(option);
    }
    selection.replaceChildren(...options);
    const index = options.findIndex(o => o.value === before);
    selection.selectedIndex = index < 0 ? options.length - 1 : index;
    show();
  }
  selection.addEventListener('change', show);
  search.addEventListener('input', filter);
  return {
    section, preparation,
    refresh(context: Context) {
      current = context;
      records = notes.receipts();
      selection.replaceChildren();
      search.value = '';
      filter();
    },
  };
}
