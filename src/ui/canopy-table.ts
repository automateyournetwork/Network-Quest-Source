// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { lastStep, leafOrder, shortId, type CanopyLeaf, type CanopyReading, type Leaf } from '../state/canopy-reading';
import { containWindowTab, isPlainShortcut } from './accessibility';
import { pathOf, replyState } from './canopy-notes';
import './canopy-table.css';

interface LedgerControls {
  signal: AbortSignal;
  read(): {
    view: CanopyReading;
    leaf: CanopyLeaf;
    token: Leaf | null;
    exercise: string;
    phase: string;
    observation: string;
  };
  select(id: Leaf, predict: boolean): void;
  step(delta: -1 | 1): void;
  replay(): void;
}

const yes = (value: boolean) => value ? 'Yes' : 'No';

/** Keep current link observations separate from the most recent bridge and
 * protocol records. At a down port only the latter report may still be old. */
export function describePort(leaf: CanopyLeaf) {
  const { end, bridge, report, received, prior } = leaf;
  return {
    carrier: leaf.up ? '● Up' : '× Down',
    role: end.role ?? 'None',
    state: !leaf.up ? '— Out of service' : (end.ordinaryDataEligible ? '▶ ' : 'Ⅱ ') + end.state,
    span: leaf.transits ? '↔ Eligible' : '— No',
    bridge: leaf.priorLocal ? 'Earlier bridge record · revision 1' : 'Local bridge',
    rootPort: bridge.rootPort ? shortId(bridge.rootPort) : 'None',
    direction: (prior ? 'Earlier ' : '') + (received ? 'Received BPDU' : 'Advertised BPDU'),
    route: shortId(report.from) + ' → ' + shortId(report.to) + ' · revision ' + leaf.reportRevision,
    via: 'At ' + shortId(report.to) + ' · ' + report.advertisedCost + ' + '
      + (report.costViaReceiver - report.advertisedCost) + ' = ' + report.costViaReceiver,
  };
}

function octets(bid: string) {
  const [priority, mac] = bid.split('/');
  return priority + ' · ' + mac!.split(':').map(pair => pair.toUpperCase().split('').join(' ')).join(', ');
}

/** The port table is another instrument over the room's single observation.
 * It does not run a second simulation, issue an award or sign a crew order. */
export function mountPortTable(room: HTMLElement, instrument: HTMLElement, controls: LedgerControls) {
  const doc = room.ownerDocument;
  const { signal } = controls;
  function append<K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, text?: string, name?: string) {
    const el = doc.createElement(tag);
    if (text) el.textContent = text;
    if (name) el.className = 'ledger-' + name;
    to.append(el);
    return el;
  }
  function button(to: HTMLElement, name: string, action: () => void, cls?: string) {
    const control = append(to, 'button', name, cls);
    control.type = 'button';
    control.addEventListener('click', action, { signal });
    return control;
  }
  function shortcut(to: HTMLButtonElement, key: string) {
    to.setAttribute('aria-keyshortcuts', key);
    const cap = append(to, 'kbd', '', 'shortcut');
    cap.dataset['key'] = key;
    cap.setAttribute('aria-hidden', 'true');
  }
  const open = button(instrument, 'Port table', show, 'open');
  open.setAttribute('aria-haspopup', 'dialog');
  shortcut(open, 'P');
  const stamp = append(open, 'span', '', 'stamp');
  stamp.setAttribute('aria-hidden', 'true');

  const dialog = append(room, 'dialog', '', 'book');
  dialog.setAttribute('aria-label', 'Port table');
  let predict = false;
  const header = append(dialog, 'header');
  const heading = append(header, 'h2', 'Port table');
  const scope = append(header, 'strong', '', 'scope');
  const close = button(header, 'Close port table', () => dialog.close(), 'close');
  close.autofocus = true;
  shortcut(close, 'P');
  const jump = button(header, '', () => title.focus(), 'jump');
  button(header, 'Go to steps', () => previous.focus(), 'jump');
  const pages = append(dialog, 'div', '', 'sheets');
  const left = append(pages, 'section', '', 'left');
  const right = append(pages, 'section', '', 'right');

  // Explicit table roles preserve the same relationships when cells reflow
  // into lines on a narrow page. The header row stays in the reading tree.
  const table = append(left, 'table');
  table.setAttribute('role', 'table');
  const caption = append(table, 'caption');
  const columns = append(table, 'thead');
  columns.setAttribute('role', 'rowgroup');
  const head = append(columns, 'tr');
  head.setAttribute('role', 'row');
  const names = ['Port', 'Peer', 'Carrier', 'Role', 'State', 'Span'];
  for (const name of names) {
    const cell = append(head, 'th', name);
    cell.setAttribute('role', 'columnheader');
    cell.scope = 'col';
  }
  const body = append(table, 'tbody');
  body.setAttribute('role', 'rowgroup');
  const rows = leafOrder.map((id, index) => {
    const row = append(body, 'tr');
    row.setAttribute('role', 'row');
    const start = append(row, 'th');
    start.scope = 'row';
    start.setAttribute('role', 'rowheader');
    const select = button(start, '', () => choose(id));
    select.dataset['port'] = id;
    const label = append(select, 'span');
    shortcut(select, String(index + 1));
    const values = names.slice(1).map(name => {
      const cell = append(row, 'td');
      cell.setAttribute('role', 'cell');
      append(cell, 'span', name, 'column').setAttribute('aria-hidden', 'true');
      return append(cell, 'span');
    });
    return { row, select, label, id, values };
  });

  const service = append(left, 'div', '', 'service');
  const reply = append(service, 'h3');
  const route = append(service, 'div');
  const key = append(left, 'details');
  append(key, 'summary', 'Reading the table');
  append(key, 'p', 'Carrier means a physical signal. A port can receive control reports while discarding ordinary frames. An eligible span needs forwarding at both ends in this virtual local area network (VLAN). Only a matching reply proves the return trip.');
  append(key, 'p', 'A Bridge Protocol Data Unit (BPDU) carries a root bridge ID (BID), advertised cost, sender BID and sending port ID. The receiving port adds its own cost. Each BID pairs a priority including the VLAN number with a media access control (MAC) address.');
  append(key, 'p', 'A root port offers the best way to the root. A designated port advertises the best path on its span. An alternate listens in reserve. These exercises use Cisco Rapid Per-VLAN Spanning Tree Plus.');
  append(key, 'p', 'Select a numbered port to inspect its report. Use Pin or press U then a number to place your prediction. L returns to inspection. Step and Previous or the right and left arrows move one observation at a time. Replay clears the pin. P or Escape closes the table.');

  const record = append(right, 'div', '', 'record');
  const title = append(record, 'h3');
  title.tabIndex = -1;
  const pin = button(record, '', () => choose(controls.read().leaf.id, true), 'pin');
  const fields = append(right, 'div', '', 'fields');
  const addresses = append(right, 'details');
  append(addresses, 'summary', 'Read IDs by octet');
  const words = append(addresses, 'div');
  const returnToRow = button(right, 'Back to ports', () => {
    rows.find(r => r.id === controls.read().leaf.id)!.select.focus();
  }, 'return');

  const strip = append(dialog, 'footer');
  const previous = button(strip, 'Previous', () => advance(-1), 'previous');
  previous.setAttribute('aria-label', 'Previous step');
  previous.setAttribute('aria-keyshortcuts', 'ArrowLeft');
  const status = append(strip, 'div', '', 'status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  const position = append(status, 'strong');
  const message = append(status, 'span');
  const step = button(strip, 'Step', () => advance(1), 'step');
  step.setAttribute('aria-keyshortcuts', 'ArrowRight');
  button(strip, 'Replay', () => { predict = false; controls.replay(); }, 'replay');

  button(strip, 'Back to room', () => dialog.close(), 'jump');

  function show() {
    if (dialog.open) return;
    predict = false;
    key.open = addresses.open = false;
    open.focus({ preventScroll: true });
    refresh(true);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function advance(delta: -1 | 1) {
    if ((delta === 1 ? step : previous).getAttribute('aria-disabled') === 'true') return;
    predict = false;
    controls.step(delta);
  }
  function choose(id: Leaf, pinToken = predict) {
    if (!controls.read().view.leaves.some(p => p.id === id)) return;
    predict = false;
    controls.select(id, pinToken);
    // When the pages stack, move directly to the chosen report and give
    // keyboard users a return path to the same row.
    if (returnToRow.getClientRects().length) title.focus();
    else if (doc.activeElement !== pin) rows.find(r => r.id === id)!.select.focus();
  }
  function refresh(opening = false) {
    if (!dialog.open && !opening) return;
    const { view, leaf, token, exercise, phase, observation } = controls.read();
    const { bridge, end, report } = leaf;
    const info = describePort(leaf);
    heading.textContent = 'Port table · ' + exercise;
    scope.textContent = 'VLAN ' + view.vid + ' · Cost ' + end.receivingCost + ' per end · Revision ' + view.revision;
    caption.textContent = view.root ? 'Root · ' + view.root : 'Election unsettled · surviving roles from revision 1';
    table.setAttribute('aria-label', 'VLAN ' + view.vid + ' port table · ' + caption.textContent);
    for (const { row, id, select, label, values } of rows) {
      const p = view.leaves.find(port => port.id === id);
      row.hidden = !p;
      if (!p) continue;
      const r = describePort(p);
      label.textContent = p.name + ' ' + id;
      select.setAttribute('aria-current', String(id === leaf.id));
      row.dataset['current'] = String(id === leaf.id);
      row.dataset['pin'] = String(id === token);
      [p.peerId, r.carrier, r.role, r.state, r.span].forEach((value, i) => { values[i]!.textContent = value; });
    }
    reply.textContent = (view.confirmed ? '✓ ' : '◇ ') + replyState(view);
    route.replaceChildren();
    if (view.traffic) {
      for (const [name, leg] of [['Probe', view.traffic.probe], ['Reply', view.traffic.reply]] as const) {
        if (leg) append(route, 'p', name + ' · ' + pathOf(leg.hops)
          + (leg.receipt ? ' · ' + leg.receipt.message + ' at ' + shortId(leg.receipt.receivedAt) : ' · no receipt'));
      }
    } else append(route, 'p', 'A forwarding port permits travel. Verify delivery with a fresh reply.');

    title.textContent = leaf.name + ' · ' + leaf.id + ' to ' + leaf.peerId;
    jump.textContent = 'Inspect ' + leaf.id;
    pin.textContent = 'Pin ' + leaf.id;
    pin.dataset['pinned'] = String(token === leaf.id);
    pin.setAttribute('aria-description', token === leaf.id ? 'Your prediction is here.' : 'Place your prediction on this port.');
    fields.replaceChildren();
    const local = append(fields, 'dl', '', 'paired');
    function field(list: HTMLElement, name: string, value: string | number, identity = false) {
      append(list, 'dt', name);
      append(list, 'dd', String(value), identity ? 'id' : '');
    }
    field(local, 'Local port ID', end.protocolPortId);
    field(local, 'Receiving cost', end.receivingCost);
    field(local, 'Processes BPDUs', yes(end.processesBpdu));
    field(local, 'Learns sources', yes(end.learnDataSource));
    append(fields, 'h4', info.bridge + (leaf.online ? '' : ' · offline'));
    const host = append(fields, 'dl');
    field(host, 'Bridge ID (BID)', bridge.bid, true);
    field(host, 'Root', leaf.root);
    field(host, 'Root BID', leaf.rootBid, true);
    field(host, 'Root cost', bridge.rootCost);
    field(host, 'Root port', info.rootPort);
    append(fields, 'h4', info.direction + ' · ' + info.route);
    const bpdu = append(fields, 'dl');
    field(bpdu, 'Root BID', report.rootBid, true);
    field(bpdu, 'Advertised cost', report.advertisedCost);
    field(bpdu, 'Sender BID', report.senderBid, true);
    field(bpdu, 'Sending port ID', report.senderPortId);
    append(fields, 'p', info.via + ' · advertised + receiving cost.');
    if (!leaf.received || leaf.prior) {
      append(fields, 'p', (leaf.prior ? 'This report predates the change. ' : '')
        + (leaf.received ? '' : 'No incoming report was recorded at this sender.'));
    }
    words.replaceChildren();
    const ids = append(words, 'dl');
    field(ids, 'Local bridge', octets(bridge.bid));
    field(ids, 'Local root', octets(leaf.rootBid));
    field(ids, 'Reported root', octets(report.rootBid));
    field(ids, 'Sender', octets(report.senderBid));

    previous.setAttribute('aria-disabled', String(view.step === 0));
    step.setAttribute('aria-disabled', String(view.step === lastStep(view.exercise)));
    position.textContent = phase + ' · ' + leaf.id + (token ? ' · ◆ Prediction ' + token : '');
    message.textContent = predict ? 'Choose a port to pin your prediction.' : observation;
  }
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    containWindowTab(event, dialog);
    if (!isPlainShortcut(event)) return;
    const key = event.key.toUpperCase();
    if (key === 'P') dialog.close();
    else if (key === 'U') { predict = true; refresh(); }
    else if (key === 'L') { predict = false; refresh(); }
    else if (key === 'ARROWLEFT') advance(-1);
    else if (key === 'ARROWRIGHT') advance(1);
    else if (/^[1-6]$/.test(key)) choose(leafOrder[Number(key) - 1]!);
    else return;
    event.preventDefault();
  }, { signal });
  return { open, refresh, close: () => { if (dialog.open) dialog.close(); } };
}
