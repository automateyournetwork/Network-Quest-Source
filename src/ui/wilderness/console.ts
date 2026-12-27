// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { addressGroups, appendAddressText } from './address-groups.ts';
import { replayStep, type Transcript, type TranscriptStep } from '../../domain/network/transcript.ts';
import { packetView } from '../../presentation/wilderness/packet-view.ts';
import { isPlainShortcut, preventHeldActivation } from '../accessibility.ts';
import './console.css';

export interface Prediction {
  readonly prompt: string;
  readonly fields: readonly {
    readonly id: string;
    readonly label: string;
    readonly choices?: readonly { readonly value: string; readonly label: string }[];
    readonly initial?: string;
  }[];
  readonly sendLabel: string;
  readonly onSend: (answers: Readonly<Record<string, string>>) => void;
}

export interface PacketConsoleOptions {
  readonly title?: string;
  readonly prediction?: Prediction;
  readonly onClose?: () => void;
  readonly opener?: HTMLElement;
}

export interface RecordingOptions {
  readonly initialIndex?: number;
  /** Inclusive, matching the room's packet ride. No later step is rendered. */
  readonly maxIndex?: number;
  readonly onSelect?: (step: TranscriptStep) => void;
  readonly onReplay?: () => void;
  readonly onPause?: () => void;
}

export interface ConsoleFeedback {
  readonly caption: string;
  readonly retry?: { readonly label: string; readonly action: () => void };
}

export interface PacketConsole {
  readonly element: HTMLElement;
  readonly index: number | null;
  readonly step: TranscriptStep | null;
  setPrediction(prediction: Prediction | null): void;
  setFeedback(feedback: ConsoleFeedback | null): void;
  /** Clears the previous room message. Supply the new consequence after mounting the record. */
  setRecording(transcript: Transcript | null, options?: RecordingOptions): void;
  /** Synchronize from the ride without emitting a second selection. */
  select(index: number): boolean;
  focus(): void;
  dispose(): void;
}

const fieldNames = {
  version: 'Version', ihlWords: 'Header length (32-bit words)', dscp: 'DSCP', ecn: 'ECN',
  totalLength: 'Total length (bytes)', identification: 'Identification', flags: 'Flags',
  fragmentOffset: 'Fragment offset (8-byte units)', ttl: 'Time to live (TTL)', protocol: 'Protocol',
  checksum: 'Header checksum', source: 'Source IP', destination: 'Destination IP', options: 'Options',
  trafficClass: 'Traffic class', flowLabel: 'Flow label', payloadBytes: 'Payload length (bytes)',
  nextHeader: 'Next header', hopLimit: 'Hop Limit',
};

type Row = readonly [string, ...string[]];
interface Reading {
  readonly caption: string;
  readonly columns: readonly string[];
  readonly rows: readonly Row[];
}
const pairs = (caption: string, rows: readonly Row[]): Reading => ({ caption, columns: ['Field', 'Value'], rows });
const bytes = (values: readonly number[]) => values.map(n => n.toString(16).padStart(2, '0')).join(' ');
const familyOf = (step: TranscriptStep) => step.family === 'ipv4' ? 'IPv4' : 'IPv6';
const legOf = (step: TranscriptStep) => step.leg === 'reply' ? 'Error reply' : 'Forward';
const line = (text: string) => text.replace(/[A-Z]/g, letter => ' ' + letter.toLowerCase());
const valueOf = (value: unknown) => Array.isArray(value) ? value.join(', ') || 'None' : String(value ?? 'None');

/** The reader speaks address groups separately while the original remains copyable. */
export function addressReading(literal: string): string | null {
  const groups = addressGroups(literal);
  if (!groups) return null;
  return groups.expanded ? groups.expanded.split('/')[0] + '\n' + groups.spoken : groups.spoken;
}

function headers({ after: { packet } }: TranscriptStep): Reading[] {
  if (!packet) return [];
  const base = packet.family === 'ipv4' ? 'IPv4' : 'IPv6';
  const result = [pairs(base + ' header in wire order',
    packet.fields.map(({ id, value }) => [fieldNames[id], valueOf(value)]))];
  if (packet.family === 'ipv6') {
    result.push({
      caption: 'Header chain from the start of IPv6', columns: ['Header', 'Byte position', 'Fields'],
      rows: packet.chain.map(({ name, offset, bytes, ...fields }) => [
        name, 'Offset ' + offset + '\n' + bytes + ' bytes',
        Object.entries(fields).map(([id, value]) => line(id) + ' ' + value).join('\n') || 'Terminal',
      ]),
    });
    result.push(pairs('Upper layer', [
      ['Protocol', valueOf(packet.terminalProtocol)], ['Byte offset', valueOf(packet.upperLayerOffset)],
    ]));
  }
  result.push(pairs(base + ' bytes', [
    ['Header', packet.headerHex], ['Payload', bytes(packet.payload) || 'Empty'],
  ]));
  return result;
}

function envelope(step: TranscriptStep, incoming: string): Reading[] {
  const { event, wire } = step;
  const frame = wire ?? step.after.frame;
  if (!frame) return [];
  const link = 'interface' in event ? event.interface : incoming;
  if (!frame.protocol) return [pairs('Undecoded frame · ' + link, [['Capture', bytes(frame.bytes)]])];
  const role = frame.protocol === 'arp' ? 'ARP' : step.leg === 'reply' ? 'Reply'
    : step.after.selection ? 'Outgoing' : 'Incoming';
  const result: Reading[] = [{
    caption: role + ' Ethernet frame · ' + link, columns: ['Field', 'Offset · bytes', 'Value'],
    rows: frame.fields.map(field => [field.label, field.offset + ' · ' + field.frameOctets, field.value || 'Empty']),
  }];
  if (frame.protocol === 'arp') {
    // T041 supplies the fixed Ethernet/IPv4 ARP body. The target hardware
    // field of a request is distinct from the broadcast Ethernet address.
    const body = frame.payload;
    const hex = (offset: number, count: number) => bytes(body.slice(offset, offset + count));
    result.unshift(pairs('ARP ' + (event.type === 'arp.request' ? 'request' : 'reply') + ' · ' + link, [
      ['Hardware type', hex(0, 2)], ['Protocol type', hex(2, 2)], ['Hardware length', String(body[4])],
      ['Protocol length', String(body[5])], ['Operation', hex(6, 2)],
      ['Sender MAC', hex(8, 6).replaceAll(' ', ':')], ['Sender IP', body.slice(14, 18).join('.')],
      ['Target MAC', hex(18, 6).replaceAll(' ', ':')], ['Target IP', body.slice(24, 28).join('.')],
    ]));
  }
  return result;
}

function routeTables(step: TranscriptStep): Reading[] {
  const { selection, tables } = step.after;
  if (!tables) return [];
  const { installed, excluded } = tables.rib;
  const result: Reading[] = [];
  if (selection) {
    result.push(pairs('Forwarding choice', [
      ['Lookup address', selection.destination], ['Matching routes', selection.matches.join(', ')],
      ['Longest match', selection.prefix], ['Eligible paths', selection.members.map(row => row.route).join(', ')],
      ['Selected route', selection.entry.route], ['Next hop on link', selection.immediate],
      ['Exit', selection.entry.interface], ['Resolution order', selection.entry.resolution.join(' → ')],
      ...(selection.memberKey ? [['Example address pair', selection.memberKey.join(' → ')] as const] : []),
    ]));
  }
  result.push({
    caption: 'Installed routes (RIB)', columns: ['Route', 'Network and source', 'Next hop and link'],
    rows: installed.map(row => [
      row.route, row.prefix + '\n' + row.source + ' · AD ' + row.ad +
        (row.metric === null ? '' : '\n' + row.metric + ' ' + row.unit),
      (row.nextHop ?? 'On link') + '\n' + row.interface,
    ]),
  });
  if (excluded.length) result.push({
    caption: 'Excluded routes', columns: ['Route', 'Reason', 'Path'],
    rows: excluded.map(row => [row.route, row.reason, row.path.join(' → ') || 'None']),
  });
  result.push({
    caption: 'Forwarding table (FIB)', columns: ['Route', 'Network and path', 'Immediate neighbor and link'],
    rows: tables.fib.entries.map(row => [
      row.route, row.prefix + '\n' + row.mode + '\n' + row.resolution.join(' → '),
      (row.immediate ?? 'Packet destination') + '\n' + row.interface,
    ]),
  });
  return result;
}

function neighbors({ family, after: { tables } }: TranscriptStep): Reading[] {
  if (!tables) return [];
  return [{
    caption: family === 'ipv4' ? 'ARP cache' : 'IPv6 neighbor cache',
    columns: ['Neighbor IP', 'MAC and link', 'Virtual time (ms)'],
    rows: tables.cache.map(row => [
      row.ip, row.mac + '\n' + row.interface,
      'Learned ' + row.learnedMs + '\n' + (row.expiresMs === null ? 'Fixed' : 'Expires ' + row.expiresMs),
    ]),
  }];
}

/** Only the selected observation and its past can contribute. A later frame,
 * a pending neighbor or a response cannot fill the missing side of a comparison. */
export function readObservation(transcript: Transcript, index: number) {
  const step = replayStep(transcript, index);
  if (!step) return null;
  const history = transcript.steps.slice(0, index + 1);
  const first = history[0]!.event;
  const ingress = first.type === 'physical.received' ? first.interface : '';
  const { packet, frame, reason, status, selection } = step.after;
  const arrival = history.find(item => item.event.type === 'ethernet.verified')?.after.frame;
  const original = history.find(item => item.event.type === 'ipv4.validated' || item.event.type === 'ipv6.validated')?.after.packet;
  const compare: Reading[] = [];
  if (step.leg === 'forward' && frame?.protocol && arrival?.protocol && original && packet && selection) {
    const rows: Row[] = [
      ['Destination MAC', arrival.dst, frame.dst], ['Source MAC', arrival.src, frame.src],
      ['FCS', arrival.fcs, frame.fcs], ['Source IP', original.header.source, packet.header.source],
      ['Destination IP', original.header.destination, packet.header.destination],
    ];
    if (original.family === 'ipv4' && packet.family === 'ipv4') {
      rows.push(['TTL', String(original.header.ttl), String(packet.header.ttl)],
        ['IP checksum', original.header.checksum, packet.header.checksum]);
    } else if (original.family === 'ipv6' && packet.family === 'ipv6') {
      rows.push(['Hop Limit', String(original.header.hopLimit), String(packet.header.hopLimit)]);
    }
    compare.push({ caption: 'Across this router', columns: ['Field', 'In · ' + ingress, 'Out · ' + selection.entry.interface], rows });
  }
  const readings = {
    compare, packet: headers(step), frame: envelope(step, ingress), routes: routeTables(step), cache: neighbors(step),
    event: [pairs('Recorded event', [
      ['Event', step.event.type], ['Status', status], ['Stop reason', reason ?? 'None'],
      ['Room', step.room], ['Attempt', String(step.attempt)], ['Profile', step.profile],
      ['Configuration', step.configuration], ['Step ID', step.id],
      ...Object.entries(step.event).filter(([key]) => key !== 'type' && key !== 'observer')
        .map(([key, value]): Row => [line(key), valueOf(value)]),
    ])],
  };
  const addresses = new Map<string, string>();
  for (const table of Object.values(readings).flat()) for (const row of table.rows) {
    for (const cell of row) for (const text of cell.split(/\s+/)) {
      const reading = addressReading(text);
      if (reading) addresses.set(text, reading);
    }
  }
  return {
    ...readings, addresses: addresses.size ? [pairs('Address groups', [...addresses])] : [],
    history: [{
      caption: 'Steps through this observation', columns: ['Step', 'Observer', 'Action'],
      rows: history.map(item => [String(item.index + 1), item.observer + '\n' + legOf(item), packetView(item).title] as const),
    }],
  };
}

// Soft break opportunities preserve the exact copy string. Keep the separator
// with the group it follows so even a compressed pair of colons stays intact.
function writeText(cell: HTMLElement, text: string) {
  // Commas separate spoken groups. A narrow line may wrap between hextets
  // or bytes, never between the spoken digits of the same group.
  const spoken = text.match(/(?:MAC bytes|IPv6 hextets) · /);
  if (spoken) {
    const start = text.indexOf(spoken[0]) + spoken[0].length;
    writeText(cell, text.slice(0, start - spoken[0].length));
    cell.append(spoken[0]);
    const [groups, suffix] = text.slice(start).split(' · ');
    for (const [index, group] of groups!.split(', ').entries()) {
      const span = cell.ownerDocument.createElement('span');
      if (index) cell.append(', ');
      span.className = 'nq-log-spoken';
      span.textContent = group;
      cell.append(span);
    }
    if (suffix) cell.append(' · ' + suffix);
    return;
  }
  appendAddressText(cell, text, 'nq-log-address');
}

function renderTable(doc: Document, { caption, columns, rows }: Reading) {
  const table = doc.createElement('table');
  // Explicit roles retain row/column semantics when narrow rows stack.
  table.setAttribute('role', 'table');
  table.createCaption().textContent = caption;
  const head = table.createTHead().insertRow();
  head.setAttribute('role', 'row');
  table.tHead!.setAttribute('role', 'rowgroup');
  function heading(parent: HTMLTableRowElement, text: string, scope: 'row' | 'col') {
    const cell = doc.createElement('th');
    cell.scope = scope;
    cell.setAttribute('role', scope === 'row' ? 'rowheader' : 'columnheader');
    // The dedicated reading table already spells out each key in its next cell.
    if (caption === 'Address groups' && scope === 'row') cell.setAttribute('aria-label', text);
    writeText(cell, text);
    parent.append(cell);
  }
  for (const text of columns) heading(head, text, 'col');
  const body = table.createTBody();
  body.setAttribute('role', 'rowgroup');
  for (const [name, ...values] of rows) {
    const row = body.insertRow();
    row.setAttribute('role', 'row');
    heading(row, name, 'row');
    for (const [index, text] of values.entries()) {
      const cell = row.insertCell();
      cell.setAttribute('role', 'cell');
      if (columns.length > 2) {
        const repeat = doc.createElement('span');
        repeat.className = 'nq-log-column';
        repeat.dataset['column'] = columns[index + 1]!;
        repeat.setAttribute('aria-hidden', 'true');
        cell.append(repeat);
      }
      writeText(cell, text);
    }
  }
  if (!rows.length) {
    const row = body.insertRow(), cell = row.insertCell();
    row.setAttribute('role', 'row');
    cell.setAttribute('role', 'cell');
    cell.colSpan = columns.length;
    cell.textContent = 'No entries at this step.';
  }
  return table;
}

/** Inline reading desk. The room owns its window and any modal Tab boundary,
 * sends, validation, credit and retry. Reading or rewinding cannot submit a form. */
export function createPacketConsole(doc: Document, options: PacketConsoleOptions = {}): PacketConsole {
  const controller = new AbortController(), { signal } = controller;
  const element = doc.createElement('section');
  element.className = 'nq-packet-console';
  const title = doc.createElement('h3');
  title.textContent = options.title ?? 'Packet log';
  title.tabIndex = -1;
  element.setAttribute('aria-label', title.textContent);
  const bar = doc.createElement('div');
  bar.className = 'nq-log-bar';
  bar.append(title);
  const button = (label: string, action: () => void) => {
    const control = doc.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.addEventListener('click', () => {
      if (control.getAttribute('aria-disabled') !== 'true') action();
    }, { signal });
    return control;
  };
  const form = doc.createElement('form');
  const result = doc.createElement('div');
  result.className = 'nq-log-result';
  const caption = doc.createElement('p');
  caption.setAttribute('role', 'status');
  caption.tabIndex = -1;
  let retry: ConsoleFeedback['retry'];
  const again = button('', () => retry?.action());
  result.append(caption, again);
  const log = doc.createElement('div');
  log.hidden = true;
  element.append(bar, form, result, log);

  let transcript: Transcript | null = null, selected: TranscriptStep | null = null;
  let config: RecordingOptions = {}, last = -1;
  const pause = () => config.onPause?.();
  if (options.onClose) {
    const close = () => {
      pause();
      options.onClose!();
      if (options.opener?.isConnected) options.opener.focus();
    };
    const back = button('Back to room', close);
    back.setAttribute('aria-keyshortcuts', 'Escape');
    bar.append(back);
    element.addEventListener('keydown', event => {
      if (event.key === 'Escape' && isPlainShortcut(event)) { event.preventDefault(); close(); }
    }, { signal });
  }
  element.addEventListener('keydown', preventHeldActivation, { signal });
  element.addEventListener('focusin', pause, { signal });
  element.addEventListener('pointerdown', pause, { signal });

  let question: Prediction | null = null;
  function setPrediction(prediction: Prediction | null) {
    const refocus = form.contains(doc.activeElement) || doc.activeElement === again;
    question = prediction;
    form.replaceChildren();
    form.hidden = !prediction;
    if (prediction) {
      const prompt = doc.createElement('p');
      writeText(prompt, prediction.prompt);
      form.append(prompt);
      const fields = doc.createElement('div');
      fields.className = 'nq-log-fields';
      for (const field of prediction.fields) {
        const group = doc.createElement('fieldset');
        const legend = doc.createElement('legend');
        legend.textContent = field.label;
        group.append(legend);
        if (field.choices) {
          for (const choice of field.choices) {
            const label = doc.createElement('label'), radio = doc.createElement('input');
            radio.type = 'radio';
            radio.name = field.id;
            radio.required = true;
            radio.value = choice.value;
            radio.checked = choice.value === field.initial;
            const text = doc.createElement('span');
            const groups = appendAddressText(text, choice.label, 'nq-log-address');
            if (groups.length) {
              // Keep the visible label usable by voice control and by keyboard search.
              radio.setAttribute('aria-label', choice.label);
              radio.setAttribute('aria-description', groups.map(group => group.spoken).join('. '));
            }
            label.append(radio, text);
            group.append(label);
          }
        } else {
          const input = doc.createElement('input');
          input.type = 'text';
          input.name = field.id;
          input.setAttribute('aria-label', field.label);
          input.autocomplete = 'off';
          input.autocapitalize = 'off';
          input.spellcheck = false;
          input.required = true;
          input.value = field.initial ?? '';
          group.append(input);
        }
        fields.append(group);
      }
      const send = doc.createElement('button');
      send.type = 'submit';
      send.textContent = prediction.sendLabel;
      form.append(fields, send);
    }
    if (refocus) (form.querySelector<HTMLElement>('input, button') ?? title).focus();
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!question || !element.isConnected) return;
    const data = new FormData(form);
    const answers = Object.fromEntries(question.fields.map(({ id }) => [id, String(data.get(id) ?? '')]));
    question.onSend(Object.freeze(answers));
  }, { signal });

  function setFeedback(feedback: ConsoleFeedback | null) {
    const refocus = result.contains(doc.activeElement);
    retry = feedback?.retry;
    caption.replaceChildren();
    if (feedback) writeText(caption, feedback.caption);
    again.textContent = retry?.label ?? '';
    again.hidden = !retry;
    if (refocus || (feedback && form.contains(doc.activeElement))) {
      (feedback ? caption : form.querySelector<HTMLElement>('input, button') ?? title).focus();
    }
  }

  const reading = doc.createElement('div'), context = doc.createElement('p');
  reading.className = 'nq-log-reading';
  reading.setAttribute('role', 'status');
  reading.setAttribute('aria-atomic', 'true');
  const action = doc.createElement('strong'), description = doc.createElement('span');
  reading.append(context, action, description);
  const controls = doc.createElement('div');
  controls.className = 'nq-log-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Text steps');
  function move(index: number) {
    if (select(index) && selected) config.onSelect?.(selected);
  }
  const previous = button('Previous', () => { if (selected) move(selected.index - 1); });
  const next = button('Next', () => { if (selected) move(selected.index + 1); });
  const skip = button('Skip to last', () => move(last));
  const replay = button('Replay', () => {
    if (!config.onReplay) move(0);
    else if (select(0)) config.onReplay();
  });
  const stepList = doc.createElement('select');
  stepList.setAttribute('aria-label', 'Go to text step');
  stepList.addEventListener('change', () => move(stepList.selectedIndex), { signal });
  controls.append(previous, next, skip, replay, stepList);
  const inspection = doc.createElement('div');
  inspection.className = 'nq-log-inspection';
  log.append(reading, controls, inspection);
  type Section = keyof NonNullable<ReturnType<typeof readObservation>>;
  const labels: Record<Section, string> = {
    compare: 'Compare envelopes', packet: 'IP header and bytes', frame: 'Ethernet frame',
    routes: 'Routes and forwarding', cache: 'Neighbor cache', event: 'Event details',
    addresses: 'Read address groups', history: 'Step history',
  };
  const sections = (Object.keys(labels) as Section[]).map(key => {
    const details = doc.createElement('details'), summary = doc.createElement('summary'), content = doc.createElement('div');
    summary.textContent = labels[key];
    details.append(summary, content);
    inspection.append(details);
    return { key, details, summary, content };
  });

  function render(step: TranscriptStep) {
    const view = packetView(step);
    const readings = readObservation(transcript!, step.index)!;
    const count = (step.index + 1) + ' of ' + (last + 1);
    context.textContent = [count, step.observer, familyOf(step), legOf(step), 'VRF ' + step.vrf, step.atMs + ' ms'].join(' · ');
    action.textContent = view.title;
    description.replaceChildren();
    writeText(description, view.description);
    log.dataset['event'] = step.event.type;
    log.dataset['status'] = step.after.status;
    stepList.selectedIndex = step.index;
    previous.setAttribute('aria-disabled', String(step.index === 0));
    for (const b of [next, skip]) b.setAttribute('aria-disabled', String(step.index === last));
    for (const { key, details, summary, content } of sections) {
      const tables = readings[key];
      if (!tables.length && details.contains(doc.activeElement)) previous.focus();
      details.hidden = !tables.length;
      if (key === 'frame') summary.textContent = view.arp ? 'ARP and Ethernet frame' : labels.frame;
      if (key === 'cache') summary.textContent = step.family === 'ipv4' ? 'ARP cache' : 'IPv6 neighbor cache';
      content.replaceChildren(...tables.map(table => renderTable(doc, table)));
    }
  }
  function select(index: number) {
    if (signal.aborted || !transcript || index > last) return false;
    const step = replayStep(transcript, index);
    if (!step) return false;
    if (step !== selected) { selected = step; render(step); }
    return true;
  }
  function setRecording(record: Transcript | null, recording: RecordingOptions = {}) {
    const { initialIndex = 0, maxIndex = record ? record.steps.length - 1 : -1 } = recording;
    if (record && (!replayStep(record, maxIndex) || !replayStep(record, initialIndex) || initialIndex > maxIndex)) {
      throw RangeError('Invalid packet console bounds.');
    }
    if (log.contains(doc.activeElement)) title.focus();
    setFeedback(null);
    transcript = record;
    selected = null;
    config = record ? recording : {};
    last = maxIndex;
    log.hidden = !record;
    for (const { details, content } of sections) { details.open = false; content.replaceChildren(); }
    stepList.replaceChildren();
    if (!record) {
      context.textContent = action.textContent = description.textContent = '';
      delete log.dataset['event'];
      delete log.dataset['status'];
      return;
    }
    for (let index = 0; index <= last; index++) {
      const option = doc.createElement('option');
      option.textContent = 'Step ' + (index + 1);
      stepList.append(option);
    }
    select(initialIndex);
  }

  setPrediction(options.prediction ?? null);
  setFeedback(null);
  return {
    element, get index() { return selected?.index ?? null; }, get step() { return selected; },
    setPrediction, setFeedback, setRecording, select,
    focus() { title.focus(); },
    dispose() {
      const refocus = element.contains(doc.activeElement);
      controller.abort();
      element.remove();
      if (refocus && options.opener?.isConnected) options.opener.focus();
    },
  };
}
