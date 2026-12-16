// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { LinkTrace, LinkTraceStep, replayLinkTrace } from '../domain/link-trace.ts';

export interface LinkInspectorOptions {
  readonly predictions: readonly { readonly label: string; readonly portIds: readonly string[] }[];
  readonly initialTrace?: LinkTrace | undefined;
  /** The room owns sends and the current attempt. Inspection never calls a send. */
  readonly sends: readonly { readonly label: string; readonly send: (prediction?: readonly string[]) => ReturnType<typeof replayLinkTrace> }[];
}

const local = (id: string) => id.replace(/^spec002:/, '');
const octets = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ');
const exclusionLabels = {
  ingress: 'Receiving port', 'no-physical-link': 'No physical link', 'outside-vlan': 'Outside this VLAN',
  learning: 'Port is learning', discarding: 'Port is discarding', 'not-destination-port': 'A different port has the destination',
} satisfies Record<LinkTraceStep['excluded'][string], string>;

/** Mount the text console for one room attempt. The caller disposes it when the attempt ends. */
export function createLinkInspector(host: HTMLElement, options: LinkInspectorOptions) {
  const doc = host.ownerDocument;
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function table(caption: string, rows: readonly (readonly [string, string])[]) {
    const result = element('table');
    result.append(element('caption', caption));
    const body = result.createTBody();
    for (const [name, value] of rows) {
      const row = body.insertRow();
      const header = element('th', name);
      header.scope = 'row';
      row.append(header, element('td', value));
    }
    return result;
  }
  function disclosure(label: string) {
    const details = element('details');
    details.append(element('summary', label));
    return details;
  }

  const root = element('section');
  root.setAttribute('aria-label', 'Frame inspection console');
  root.style.overflowWrap = 'anywhere';
  const predictions = element('fieldset');
  predictions.append(element('legend', 'Predict the outgoing ports'));
  const sends = element('fieldset');
  sends.append(element('legend', 'Send a frame'));
  const status = element('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-label', 'Prediction result');
  const history = element('label', 'Inspect an observation ');
  const selection = element('select');
  history.append(selection);
  history.hidden = true;
  const receipt = element('section');
  receipt.setAttribute('aria-label', 'Latest frame observation');
  receipt.hidden = true;
  root.append(predictions, sends, status, history, receipt);
  host.append(root);

  let trace: LinkTrace | undefined;
  let pending: LinkInspectorOptions['predictions'][number] | undefined;
  const listeners = new AbortController();
  const listen = { signal: listeners.signal };

  function show(step: LinkTraceStep) {
    receipt.hidden = false;
    const latest = step === trace?.steps.at(-1);
    receipt.setAttribute('aria-label', latest ? 'Latest frame observation' : 'Earlier frame observation');
    receipt.replaceChildren(element('h3', latest ? 'Latest frame observation' : 'Earlier frame observation'));
    receipt.append(table('Observation', [
      ['Observer', local(step.observerId)], ['Step', step.stepId], ['Virtual tick', String(step.tick)],
      ['Ingress', step.ingressPortId ? local(step.ingressPortId) : 'Clock advance'],
      ['Classified VLAN', step.classifiedVlan ? String(step.classifiedVlan.vid) : 'No classification'],
    ]));
    if (step.classificationReason) receipt.append(element('p', step.classificationReason));
    receipt.append(element('p', step.reason));

    const rx = step.reception;
    if (rx) {
      const frame = rx.frame;
      receipt.append(table('Frame fields', frame.fields.map(f => [f.label, f.value])));
      const tag = frame.fields.find(field => field.id === 'tci');
      if (tag) {
        const capture = step.capture!;
        const tci = new DataView(capture.buffer, capture.byteOffset, capture.byteLength).getUint16(tag.offset);
        receipt.append(table('Received 802.1Q tag', [
          ['Wire VID', String(tci & 0x0fff)], ['Priority (PCP)', String(tci >>> 13)],
          ['Drop eligible (DEI)', String((tci >>> 12) & 1)],
        ]));
      } else receipt.append(element('p', 'The received frame is untagged.'));
      receipt.append(element('p', rx.reason));
      const layout = disclosure('Inspect field offsets, payload and wire bytes');
      layout.append(table('Field layout in octets', frame.fields.map(f => [
        f.label, `Offset ${f.offset}, ${f.capturedOctets} captured of ${f.frameOctets} frame octets`,
      ])));
      const rows: [string, string][] = [
        ['Frame length', `${frame.capturedOctets} captured of ${frame.frameOctets} frame octets`],
        ['Calculated FCS', octets(rx.computedFcs)],
        ['Payload bytes', octets(step.payload!)],
        ['Received capture', octets(step.capture!)],
      ];
      if (frame.highlight) rows.push(['NQ payload marker', `4E 51 at offset ${frame.highlight.offset}`]);
      for (const copy of step.egress) rows.push([`Capture on ${local(copy.portId)}`, octets(copy.capture)]);
      layout.append(table('Wire inspection', rows));
      receipt.append(layout);
      receipt.append(element('h4', 'Egress ports'));
      const egress = element('ul');
      egress.setAttribute('aria-label', 'Egress ports');
      for (const copy of step.egress) egress.append(element('li', local(copy.portId)));
      receipt.append(egress);
      if (!step.egress.length) receipt.append(element('p', 'Zero outgoing copies.'));
      const excluded = Object.entries(step.excluded);
      if (excluded.length) receipt.append(table('Excluded ports', excluded.map(([id, why]) => [local(id), exclusionLabels[why]])));
    }
    const fdb = disclosure('Inspect the forwarding table before and after');
    for (const [label, db] of [['Before', step.databaseBefore], ['After', step.databaseAfter]] as const) {
      if (!db.rows.length) fdb.append(element('p', `${label} — empty forwarding table.`));
      else fdb.append(table(label, db.rows.map(r => [
        `VLAN ${r.vid} · ${r.mac}`,
        r.kind === 'static' ? `${local(r.portId)} · static` : `${local(r.portId)} · last seen at tick ${r.lastSeenTick}`,
      ])));
    }
    receipt.append(fdb);
  }

  function showTrace(observed: LinkTrace) {
    trace = observed;
    selection.replaceChildren(...trace.steps.map((step, index) => element('option', `${index + 1}. ${local(step.observerId)} · ${step.stepId}`)));
    selection.selectedIndex = trace.steps.length - 1;
    history.hidden = trace.steps.length < 2;
    const latest = trace.steps.at(-1);
    if (latest) show(latest);
  }
  if (options.initialTrace) showTrace(options.initialTrace);
  for (const prediction of options.predictions) {
    const button = element('button', prediction.label);
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      for (const other of predictions.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === button));
      pending = prediction;
    }, listen);
    predictions.append(button);
  }
  for (const command of options.sends) {
    const button = element('button', command.label);
    button.type = 'button';
    button.addEventListener('click', () => {
      const prediction = pending;
      const result = command.send(prediction?.portIds);
      pending = undefined;
      for (const choice of predictions.querySelectorAll('button')) choice.setAttribute('aria-pressed', 'false');
      const latest = result.kind === 'link-trace' ? result.steps.at(-1) : undefined;
      if (result.kind === 'authoring-error' || !latest?.reception) {
        status.textContent = result.kind === 'authoring-error' ? `Exercise unavailable. Authoring error. ${result.reason} This send was not scored.` : 'The send supplied no frame observation.';
        trace = undefined;
        receipt.hidden = true;
        history.hidden = true;
        return;
      }
      showTrace(result);
      status.replaceChildren();
      if (prediction) {
        const expected = new Set(prediction.portIds);
        const correct = latest.egress.length === expected.size && latest.egress.every(copy => expected.has(copy.portId));
        const actual = latest.egress.map(copy => local(copy.portId)).join(', ') || 'no ports';
        status.append(element('strong', correct ? 'Correct prediction' : 'Incorrect prediction'),
          ` — ${prediction.label}. Observed ${actual}. `,
          latest.events.includes('destination-miss') ? 'Unknown destination in this VLAN. ' : '', latest.reason);
      } else status.textContent = `Frame observed at ${local(latest.observerId)}. ${latest.reason}`;
    }, listen);
    sends.append(button);
  }
  selection.addEventListener('change', () => {
    const step = trace?.steps[selection.selectedIndex];
    if (step) show(step);
  }, listen);
  return { element: root, dispose() { listeners.abort(); root.remove(); } };
}
