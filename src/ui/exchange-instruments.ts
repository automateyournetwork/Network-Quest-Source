// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C03.json';
import { registerCases } from '../domain/exchange-register';
import { receiveEthernetFrame } from '../domain/ethernet-integrity';
import type { LinkTraceStep } from '../domain/link-trace';
import { formatMacAddress, parseMacAddress } from '../domain/mac-address';
import type { BellClerk } from '../state/bell-clerk';
import { createLinkInspector } from './link-inspector';

export const local = (id: string) => id.replace(/^spec002:/, '');
const readOctets = (mac: string) => mac.split(':').map(pair => pair.toUpperCase().split('').join(' ')).join(', ');
export function benchParts(doc: Document) {
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, css = '') {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    node.className = css;
    return node;
  }
  function button(label: string, action: () => void) {
    const node = element('button', label);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  function disclosure(label: string) {
    const node = element('details');
    node.append(element('summary', label));
    return node;
  }
  function update(label: string) {
    const status = element('p');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-label', label);
    return status;
  }
  function octets(addresses: string[]) {
    const key = disclosure('Read MACs by octet');
    for (const mac of new Set(addresses)) key.append(element('p',mac + ' · ' + readOctets(mac)));
    key.append(element('p','A MAC (media access control) address has six octets, 48 bits in all. The forwarding database (FDB) pairs that address and virtual local area network (VLAN) with a port.'),
      element('p','FCS means frame check sequence. IPv4 means Internet Protocol version 4. A VLAN identifier (VID) can ride in the tag control information (TCI), alongside priority code point (PCP) and drop eligible indicator (DEI).'));
    return key;
  }
  function ports() {
    const info = disclosure('Read the five doors');
    const list = element('dl');
    for (const [id, label] of Object.entries(room.doors)) {
      const membership = Object.entries(room.portStates).flatMap(([vlan, instance]) => {
        const state = Object.entries(instance).find(([port]) => port === id)?.[1];
        return state ? [local(vlan) + ' ' + state] : [];
      });
      list.append(element('dt', local(id) + ' · ' + label), element('dd', membership.join(', ')));
    }
    info.append(list, element('p', 'p5 carries VLAN 10 with a tag. VLAN 99 is native here.'));
    return info;
  }
  return { element, button, disclosure, update, ports, octets };
}

function addresses(capture: Uint8Array) {
  return [formatMacAddress(capture.subarray(6,12))!, formatMacAddress(capture.subarray(0,6))!] as const;
}
function route(step: LinkTraceStep) {
  return step.ingressPortId ? 'In ' + local(step.ingressPortId) + ' · Out '
    + (step.egress.map(copy => local(copy.portId)).join(' + ') || 'zero copies') : 'Clock only · no frame';
}

/** Inspect the actual wire copy. The tagged trunk and the untagged local door
 * share the destination and payload but have distinct spans and check sequences. */
export function envelopeLens(doc: Document) {
  const { element, button, disclosure, update } = benchParts(doc);
  const bench = element('section', '', 'brass-lens');
  bench.setAttribute('aria-label', 'Envelope under glass');
  const title = element('h3'), stock = element('div', '', 'brass-letter'), fields = element('div');
  const reading = update('Magnified field');
  const lens = element('select'), lensLabel = element('label', 'Magnify field ');
  lensLabel.append(lens);
  const copy = element('select'), copyLabel = element('label', 'Wire copy ');
  copyLabel.append(copy);
  const speak = disclosure('Read six octets aloud');
  const octets = element('p');
  speak.append(octets);
  const seal = element('p');
  const note = element('p');
  fields.append(lensLabel, reading, seal, speak);
  bench.append(title, copyLabel, stock, fields, note);
  function inspect(step: LinkTraceStep) {
    title.textContent = 'Tick ' + step.tick + ' · ' + route(step);
    if (!step.capture || !step.reception) {
      stock.replaceChildren(element('p', step.reason));
      fields.hidden = copyLabel.hidden = true;
      note.textContent = 'No envelope was received on a clock step.';
      return;
    }
    const wires = [
      { portId: step.ingressPortId!, capture: step.capture },
      ...step.egress,
    ];
    copy.replaceChildren(...wires.map((wire,i) => element('option', (i ? 'Out ' : 'In ') + local(wire.portId))));
    fields.hidden = copyLabel.hidden = false;
    function read() {
      const capture = wires[copy.selectedIndex]!.capture;
      const [source, destination] = addresses(capture);
      const frame = receiveEthernetFrame(capture, 'included');
      if (frame.kind !== 'reception') {
        stock.textContent = 'Envelope unavailable. No score changed.';
        fields.hidden = true;
        return;
      }
      const packet = frame.frame.fields.find(f => f.id === 'ipv4')!;
      const ip = (offset: number) => capture.slice(packet.offset + offset, packet.offset + offset + 4).join('.');
      stock.replaceChildren(element('strong', 'To  ' + destination), element('span', 'From  ' + source),
        element('small', 'Inside · IPv4 ' + ip(12) + ' → ' + ip(16)), element('b', 'NQ'));
      octets.textContent = [source, destination].map((address, index) =>
        (index ? 'To ' : 'From ') + readOctets(address)).join('. ');
      const marker = frame.frame.highlight;
      const tag = frame.frame.fields.find(f => f.id === 'tci');
      seal.textContent = (tag ? 'Tagged VLAN ' + (new DataView(capture.buffer, capture.byteOffset).getUint16(tag.offset) & 0xfff)
        : 'Untagged') + ' · ' + frame.frame.frameOctets + ' octets. ' + frame.reason;
      const options = frame.frame.fields.map(f => ({ label: f.label, offset: f.offset, value: f.value, length: f.frameOctets }));
      if (marker) options.push({ label: 'NQ letter', offset: marker.offset, value: Array.from(capture.slice(marker.offset, marker.offset + marker.octets),
        byte => byte.toString(16).toUpperCase()).join(' '), length: marker.octets });
      const previous = lens.value;
      lens.replaceChildren(...options.map(f => element('option', f.label)));
      if (options.some(f => f.label === previous)) lens.value = previous;
      const magnify = () => {
        const chosen = options[lens.selectedIndex]!;
        reading.textContent = 'Octets ' + chosen.offset + '–' + (chosen.offset + chosen.length - 1) + ' · ' + chosen.value;
      };
      lens.onchange = magnify;
      magnify();
      note.textContent = 'This bridge observed a receive and its own outgoing copies. A copy alone cannot prove that another host received it.';
    }
    copy.onchange = read;
    read();
  }
  const decoder = disclosure('Compare a MAC address');
  const label = element('label', 'Six hexadecimal octets ');
  const input = element('input');
  input.value = room.stations.A.mac;
  label.append(input);
  const type = element('select'), prompt = element('label', 'Address field ');
  type.append(element('option', 'Destination'), element('option', 'Source'));
  prompt.append(type);
  const result = update('Address reading');
  const decode = button('Read address', () => {
    const mac = parseMacAddress(input.value.trim(), type.selectedIndex ? 'source' : 'destination');
    if (mac.verdict === 'authoring-error') {
      result.textContent = mac.reason === 'group-source' ? 'A group address cannot be an ordinary source.'
        : 'Enter all six octets with colons or hyphens, or three groups of four digits with dots.';
      return;
    }
    const station = Object.entries(room.stations).find(([,s]) => s.mac === mac.canonical);
    result.textContent = mac.canonical + ' · ' + mac.addressClass + (mac.addressClass === 'individual'
      ? (mac.ulBit ? ' · locally administered' : ' · universally administered') : '')
      + (station ? ' · matches station ' + station[0] : ' · differs from A and B');
  });
  decoder.append(element('p', 'The first octet’s low bit marks group addresses. The next bit marks local administration. A prefix alone cannot identify a person or guarantee a vendor or unique address.'),
    label, prompt, decode, result);
  bench.append(decoder);
  return { bench, inspect };
}

const clues: Readonly<Record<string, string>> = {
  'destination-only': 'B has moved, but the source on p6 is someone else. Find the old row for B in VLAN 10.',
  'source-at-new-port': 'Now B sends. Compare the p2 and p6 entries for VLAN 10. Check which VLAN kept p3.',
  'after-move': 'Read the destination row for B again. Which door took the copy?',
  'other-vlan': 'The same destination address has its own entry in VLAN 20.',
  'at-expiry': 'B last sent at tick 14. Tick 24 is exactly ten ticks later. Compare both registers.',
  'last-live-tick': 'B is still known at age nine. Looking up a destination does not refresh its timer.',
  'age-remaining': 'Compare the static and dynamic entries after the clock advances.',
  'warm-broadcast': 'All six destination octets are ff. Broadcast still uses every eligible port.',
  'learn-without-forwarding': 'p7 is learning. Look for a new source row even though no copies went out.',
  'bad-integrity': 'Compare the supplied and calculated frame check sequences. What happened before source learning?',
};

export function registerBench(doc: Document, clerk: BellClerk, refresh: () => void) {
  const { element, button, disclosure, update, ports, octets } = benchParts(doc);
  const bench = element('div', '', 'brass-spread');
  const controls = element('section'), register = element('section');
  const title = element('h3', 'Clockwork mirror');
  const label = element('label', 'Slide in a plate ');
  const selector = element('select');
  selector.replaceChildren(...registerCases.map(c => {
    const option = element('option', c.label);
    option.value = c.id;
    return option;
  }));
  selector.value = clerk.plate.id;
  label.append(selector);
  const setup = element('p'), status = update('Register reading');
  const next = button('Step register', () => {
    clerk.turn(1);
    show();
    const step = clerk.current()?.steps.at(-1);
    if (step?.events.includes('move-source')) stationSound(bench,'drawer-shift');
    else if (step?.action === 'advance-clock') stationSound(bench,'clock-detent');
    if (next.disabled) back.focus();
  });
  const back = button('Previous tick', () => { clerk.turn(-1); show(); if (back.disabled) next.focus(); });
  const tools = element('div', '', 'brass-tools');
  tools.append(back, next);
  const question = element('fieldset');
  const answer = update('Clerk’s verdict');
  const identify = (cause: 'same-port' | 'expired') => {
    const correct = clerk.identify(cause);
    answer.textContent = correct ? 'Recorded. ' + clerk.current()!.steps.at(-1)!.reason
      : 'Compare the destination row with the incoming port and the lifetime of ten ticks. Try again.';
    refresh();
  };
  question.append(element('legend', 'What changed this delivery?'),
    button('Destination on the same port', () => identify('same-port')),
    button('Destination row expired', () => identify('expired')), answer);
  const sheet = element('div');
  const details = disclosure('Inspect this step and its wire bytes');
  const traceHost = element('div', '', 'brass-readonly');
  details.append(traceHost);
  let inspector: ReturnType<typeof createLinkInspector> | undefined;
  const lens = envelopeLens(doc), field = disclosure('Open the captured envelope');
  field.append(lens.bench);
  controls.append(title, label, setup, tools, status, question, ports(),
    element('p', 'These plates replay separate tables with a fixed teaching payload. The letter bells keep their own clock.'));
  register.append(sheet, field, details);
  bench.append(controls, register);
  function show() {
    const { plate, position } = clerk;
    const trace = clerk.current(), step = trace?.steps.at(-1);
    setup.textContent = plate.description;
    next.disabled = position === plate.steps.length;
    back.disabled = position === 0;
    const nextTick = plate.steps[position]?.tick;
    status.textContent = 'Step ' + position + ' of ' + plate.steps.length
      + (nextTick !== undefined ? ' · next tick ' + nextTick : ' · plate complete');
    question.hidden = step?.stepId !== 'same-ingress' && step?.stepId !== 'past-expiry';
    answer.textContent = '';
    details.hidden = !step;
    field.hidden = !step?.capture;
    details.open = field.open = false;
    inspector?.dispose();
    sheet.replaceChildren(element('h3', 'Tick ' + (step?.tick ?? plate.initial.tick) + ' · ' + (step ? route(step) : 'Starting register')));
    if (trace && step) {
      const clue = clues[step.stepId];
      if (step.capture) {
        const [from,to] = addresses(step.capture);
        sheet.append(element('p', from + ' → ' + to));
        lens.inspect(step);
      }
      sheet.append(element('p', step.reason));
      if (clue) sheet.append(element('p',clue));
      inspector = createLinkInspector(traceHost, { predictions: [], sends: [], initialTrace: { ...trace, steps: [step] } });
    }
    const table = element('table');
    table.append(element('caption', 'Forwarding database · lifetime 10 ticks'));
    const header = table.createTHead().insertRow();
    for (const label of ['When','VLAN','MAC','Port','Seen']) header.append(element('th', label));
    const body = table.createTBody();
    const entries = step ? [step.databaseBefore.rows,step.databaseAfter.rows] : [
      plate.initial.fdb.map(r => ({ vid: r.vlan, mac: r.mac, portId: r.port, lastSeenTick: r.lastSeenTick })),
    ];
    for (const [i,rows] of entries.entries()) {
      for (const row of rows.length ? rows : [null]) {
        const tr = body.insertRow();
        tr.append(element('th', i ? 'After' : 'Before'));
        if (row) tr.append(...[row.vid,row.mac,local(row.portId),row.lastSeenTick ?? 'Static'].map(val => element('td', String(val))));
        else { const empty = element('td','Empty'); empty.colSpan = 4; tr.append(empty); }
      }
    }
    sheet.append(table,octets([...entries.flatMap(rows => rows.map(r => r.mac)),...(step?.capture ? addresses(step.capture) : [])]));
    refresh();
  }
  selector.onchange = () => { clerk.choose(selector.value); show(); };
  show();
  return { bench, dispose() { inspector?.dispose(); } };
}
