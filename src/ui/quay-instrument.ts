// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { stationSound } from '../presentation/city-sounds';
import room from '../../content/spec002/rooms/C04.json';
import quay from '../../content/spec002/quay-neighbors.json';
import type { QuayLetter, QuayPress, QuayTrial } from '../state/quay';
import type { CityObservation } from '../state/exchange-journal';
import type { HintLevel } from '../state/types';
import { quayArtwork } from './quay-etching';
import portrait from './quay-seal.svg?url';
import './quay.css';
import { showNeighborLantern } from './ipv6-lantern';

const { sender, peer, gateway } = quay.stations;
const local = (value: unknown) => String(value).replace(/^spec002:/, '');
const names: Record<string, string> = { 'arp-request': 'ARP request', 'arp-reply': 'ARP reply', 'ipv4-letter': 'IPv4 letter' };

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const el = parent.ownerDocument.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  // Firefox can reveal just one line of a wrapped control at 200% text.
  if (tag === 'summary' || tag === 'select' || tag === 'button') {
    el.onfocus = () => el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  parent.append(el);
  return el;
}
function key(parent: HTMLElement, label: string, act: () => void, cls = '') {
  const button = add(parent, 'button', label, cls);
  button.type = 'button';
  button.onclick = () => { if (button.isConnected && button.closest('dialog[open]')) act(); };
  return button;
}
function dial(parent: HTMLElement, name: string, options: string[][], selected = '') {
  const label = add(parent, 'label', name);
  const select = add(label, 'select');
  select.setAttribute('aria-label', name);
  for (const [value, caption] of options) add(select, 'option', caption ?? value).value = value!;
  select.value = selected;
  // A native select can clip the last octets at 200%. Let the same value wrap below the dial.
  const echo = add(label, 'span', '', 'quay-echo');
  echo.setAttribute('aria-hidden', 'true');
  const reflect = () => { echo.textContent = select.value ? select.selectedOptions[0]?.textContent ?? '' : ''; };
  select.addEventListener('change', reflect);
  reflect();
  return select;
}
function choice(parent: HTMLElement, name: string, items: string[]) {
  return dial(parent, name, [['', 'Choose…'], ...[...new Set(items)].map(value => [value])]);
}
function field(parent: HTMLElement, label: string, value: unknown) {
  const line = add(parent, 'p');
  add(line, 'strong', label + ' ');
  add(line, 'span', String(value));
}

function ports(value: unknown) {
  return Array.isArray(value) && value.length ? value.map(local).join(', ') : 'None recorded';
}

/** Read just this page. A request cannot disclose a later reply or delivery. */
function addressKey(parent: HTMLElement, reading?: CityObservation, initial: readonly { address: string; mac: string }[] = []) {
  const key = add(parent, 'details', '', 'quay-key');
  add(key, 'summary', 'Read MACs by octet · glossary');
  add(key, 'p', 'Each comma separates one octet. Read both hexadecimal digits, including a leading zero.');
  function repeat(label: string, value: unknown) {
    if (typeof value !== 'string' || !/^(?:[\da-f]{2}:){5}[\da-f]{2}$/i.test(value)) return;
    const words = value.toUpperCase().split(':').map(pair => pair.split('').join(' ')).join(', ');
    field(key, label, value + ' · ' + words);
  }
  if (reading) {
    const f = reading.fields;
    repeat('Ethernet destination', f['destination']);
    repeat('Ethernet source', f['source']);
    if (f['etherType']) field(key, 'EtherType', f['etherType']);
    if (!f['etherType']) add(key, 'p', 'This older entry has no frame header to repeat.');
    else if (reading.stepId === 'ipv4-letter') {
      field(key, 'IPv4 source', f['sourceIp']);
      field(key, 'IPv4 destination', f['destinationIp']);
    } else {
      repeat('ARP sender hardware', f['senderHardware']);
      field(key, 'ARP sender IPv4', f['senderProtocol']);
      repeat('ARP target hardware', f['targetHardware']);
      field(key, 'ARP target IPv4', f['targetProtocol']);
    }
    if (f['suppliedFcsHex']) field(key, 'Observed FCS', f['suppliedFcsHex']);
    const cache = f['cache'];
    if (Array.isArray(cache)) for (const entry of cache) if (entry) repeat(entry.owner + ' · ' + entry.address, entry.mac);
  } else {
    repeat('Sender', sender.mac);
    for (const entry of initial) repeat('Cached · ' + entry.address, entry.mac);
  }
  add(key, 'h4', 'Key to the tide book');
  field(key, 'MAC', 'Media Access Control. The envelope carries a local source and destination.');
  field(key, 'ARP', 'Address Resolution Protocol. Ask for the hardware address of a local IPv4 neighbour.');
  field(key, 'IPv4', 'Internet Protocol version 4. The letter keeps its end destination.');
  field(key, 'VLAN', 'Virtual local area network. The broadcast stays within this group.');
  field(key, 'FCS', 'Frame check sequence. Compare it with the value calculated from the frame.');
  field(key, 'NAT', 'Network address translation. This exercise uses none.');
  field(key, 'RFC', 'Request for Comments. RFC 826 describes ARP.');
}

/** Read the retained fields verbatim. A compact historical entry may lack some readings. */
function register(parent: HTMLElement, reading: CityObservation, full: boolean) {
  const f = reading.fields;
  const ledger = add(parent, 'div', '', 'quay-ledger');
  const section = add(ledger, 'div', '', 'quay-cut');
  add(section, 'h4', 'Host ARP cache');
  add(section, 'small', 'show ip arp · IPv4 → MAC per interface');
  if (Array.isArray(f['cache']) && f['cache'].length) {
    for (const entry of f['cache']) if (entry) field(section, entry.owner + ' · ' + entry.interface, entry.address + ' → ' + entry.mac);
  } else add(section, 'p', f['cache'] ? 'No usable mapping.' : 'No cache reading retained.');
  const bridge = add(ledger, 'div', '', 'quay-cut');
  add(bridge, 'h4', 'Quay switch table');
  add(bridge, 'small', 'show mac address-table · VLAN and MAC → port');
  for (const when of full ? ['before', 'after'] : ['after']) {
    const rows = f[when];
    if (full) add(bridge, 'strong', when === 'before' ? 'Before' : 'After');
    if (Array.isArray(rows) && rows.length) {
      for (const entry of rows) if (entry) field(bridge, 'VLAN ' + (entry.vid ?? entry.vlan), entry.mac + ' → ' + local(entry.portId ?? entry.port));
    } else add(bridge, 'p', rows ? 'Empty' : 'No table retained.');
  }
}

function describe(parent: HTMLElement, reading: CityObservation) {
  const f = reading.fields;
  const label = names[reading.stepId] ?? reading.stepId;
  field(parent, label, '· tick ' + reading.tick + ' · ' + local(reading.observerId) + ' · ' + local(f['ingressPortId']) + ' → ' + ports(f['observedEgress']));
  if (f['etherType']) {
    field(parent, 'Ethernet ' + f['etherType'], f['source'] + ' → ' + f['destination']);
    if (reading.stepId === 'ipv4-letter') {
      field(parent, 'IPv4', f['sourceIp'] + ' → ' + f['destinationIp']);
      field(parent, 'Letter accepted by', f['receivedBy'] ?? 'No local receiver');
    } else {
      field(parent, 'ARP sender', f['senderProtocol'] + ' · ' + f['senderHardware']);
      field(parent, 'ARP target', f['targetProtocol'] + ' · ' + f['targetHardware']);
    }
  }
  if (f['filed']) field(parent, 'Filed', f['filed'] === 'none' ? 'No local delivery' : f['filed']);
  if (reading.stale) add(parent, 'p', reading.staleReason ?? 'Earlier trial');
}
function inspect(parent: HTMLElement, reading: CityObservation) {
  const f = reading.fields;
  add(parent, 'p', reading.result);
  if (f['acceptedAt']) field(parent, 'Interfaces accepting the frame', ports(f['acceptedAt']));
  if (f['suppliedFcsHex']) field(parent, 'Observed FCS', f['suppliedFcsHex']);
  if (f['computedFcsHex']) field(parent, 'Calculated FCS', f['computedFcsHex']);
  field(parent, 'Source', local(reading.caseId) + ' · attempt ' + reading.attempt + ' · configuration ' + reading.configurationRevision);
  if (reading.stepId === 'arp-request') add(parent, 'p', 'RFC 826 leaves request target hardware unspecified. The separate Ethernet destination still addresses the broadcast.');
}
function progress(press: QuayPress) {
  const view = press.view;
  return view.earned ? 'O03 · Seal’s stamp earned' :
    'O03 · Peer ' + (view.peer ? '✓ filed' : '○ open') + ' · Gateway ' + (view.gateway ? '✓ filed' : '○ open');
}
function notebook(page: HTMLElement, press: QuayPress) {
  add(page, 'h3', 'Seal’s receipts');
  add(page, 'p', progress(press));
  const readings = press.history;
  if (!readings.length) add(page, 'p', 'Bring two letters to the press. Keep the address on the paper and find the local envelope for each.');
  for (const reading of readings.reverse()) {
    const slip = add(page, 'details', '', 'quay-slip');
    const [host, trial] = local(reading.caseId).split('-');
    const scenario = Object.hasOwn(room.trials,trial!) ? room.trials[trial as QuayTrial] : 'Earlier reading';
    add(slip, 'summary', host + ' · ' + scenario + ' · ' + (names[reading.stepId] ?? reading.stepId)
      + (reading.stale ? ' · Earlier' : ''));
    describe(slip, reading);
    register(slip, reading, true);
    inspect(slip, reading);
    addressKey(slip, reading);
  }
  if (press.hints.length) {
    add(page, 'h3', 'Help used');
    for (const use of press.hints) add(page, 'p', 'Trial ' + use.attempt + ' · ' + room.hints[use.level - 1]!.name);
  }
}

function open(panel: HTMLDialogElement, press: QuayPress, mode: string) {
  const bench = add(panel, 'div', '', 'quay-bench');
  const header = add(bench, 'div', '', 'quay-plate');
  const message = add(header, 'p', '', 'quay-message');
  message.setAttribute('role', 'status');
  message.setAttribute('aria-atomic', 'true');
  const tally = add(header, 'strong');
  const station = add(bench, 'div', '', 'quay-station');
  const controls = add(station, 'div', '', 'quay-controls');
  const page = add(station, 'div', '', 'quay-tidebook');
  page.setAttribute('role', 'region');
  page.setAttribute('aria-label', 'Tide book');
  const footer = add(bench, 'div', '', 'quay-bottom');
  const help = add(footer, 'details');
  add(help, 'summary', 'Ask the Seal for a hint');
  const strip = add(help, 'div', '', 'quay-strip');
  const reply = add(help, 'p');
  reply.setAttribute('role', 'status');
  for (const card of room.hints) key(strip, card.name, () => { reply.textContent = press.hint(card.level as HintLevel) ?? ''; });
  const lantern = key(footer, 'IPv6 lantern', () => showNeighborLantern(bench, lantern, mode), 'nd-switch');
  const reset = key(footer, 'New letter', () => {
    press.reset(); help.open = false; reply.textContent = ''; render(true);
  });

  function render(focus: boolean) {
    const { phase, letter, trial, hardware, initial, readings } = press.view;
    const card = room.letters[letter];
    const current = readings.at(-1);
    const state = {
      choose: 'Load the press', request: 'Set the ARP request', listen: 'Listen on VLAN 10', letter: 'Stamp the envelope',
      report: 'File the local result', filed: 'Receipt filed',
    };
    tally.textContent = progress(press);
    message.textContent = press.view.message;
    controls.replaceChildren();
    page.replaceChildren();
    bench.dataset['phase'] = phase;
    reset.hidden = phase === 'choose' || phase === 'filed';
    add(controls, 'h3', state[phase]);
    const route = add(controls, 'p', '', 'quay-route');
    function printRoute(name: QuayLetter) {
      const dest = room.letters[name];
      route.textContent = 'IPv4 letter · ' + dest.destinationIp + ' — ' + (dest.decision === 'on-link' ? 'on-link peer ' : 'via gateway ') + dest.nextHop;
    }
    printRoute(letter);
    if (phase !== 'choose') {
      const lamps = add(controls, 'div', '', 'quay-lamps');
      lamps.setAttribute('aria-label', 'Observed steps');
      lamps.setAttribute('role', 'group');
      const events = trial === 'hit' ? [['cache', 'Cache'], ['ipv4-letter','Letter']] :
        [['arp-request','Request'], ['arp-reply','Reply'], ['ipv4-letter','Letter']];
      for (const [id, name] of events) {
        const seen = id === 'cache' || readings.some(reading => reading.stepId === id);
        const lamp = add(lamps, 'span', (seen ? '✓ ' : '○ ') + name);
        lamp.dataset['seen'] = String(seen);
        lamp.title = seen ? 'Observed' : 'Unobserved';
      }
    }
    function submit(text: string, advance: () => boolean) {
      key(controls, text, () => {
        if (advance()) {
          render(true);
          if (phase === 'request') stationSound(panel,'buoy-strike');
          if (phase === 'listen' && press.view.phase === 'report') stationSound(panel,'glass-runs-dry');
          if (phase === 'letter') stationSound(panel,'wax-impression');
        } else {
          message.textContent = press.view.message;
          message.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        }
      }, 'quay-pull');
    }
    const macs = [peer.mac, 'ff:ff:ff:ff:ff:ff', gateway.mac, sender.mac];
    const ips = [gateway.address, peer.address, card.destinationIp, room.letters.remote.destinationIp];
    if (phase === 'choose') {
      const to = dial(controls, 'Letter', Object.entries(room.letters).map(([id, value]) => [id, value.name + ' · ' + value.destinationIp]), letter);
      const test = dial(controls, 'Trial', Object.entries(room.trials), trial);
      const variant = add(controls, 'details', '', 'quay-etch');
      add(variant, 'summary', 'Request hardware sample');
      const field = dial(variant, 'ARP target hardware', room.requestHardware.map(mac => [mac]), hardware);
      add(variant, 'p', 'RFC 826 leaves this request field unspecified. The Ethernet destination still matters.');
      to.onchange = () => printRoute(to.value as QuayLetter);
      test.onchange = () => { variant.hidden = test.value === 'hit'; };
      submit('Load letter', () => press.load(to.value as QuayLetter, test.value as QuayTrial, field.value));
    } else if (phase === 'request') {
      const mac = choice(controls, 'Request Ethernet destination', macs);
      const ip = choice(controls, 'ARP target IPv4', ips);
      submit('Send request', () => press.ask(mac.value, ip.value));
    } else if (phase === 'listen') {
      submit('Listen for reply', press.listen);
    } else if (phase === 'letter') {
      const mac = choice(controls, 'Envelope destination MAC', macs);
      const ip = choice(controls, 'Packet destination IPv4', ips);
      submit('Stamp and send', () => press.stamp(mac.value, ip.value));
    } else if (phase === 'report') {
      const result = dial(controls, 'Who received the IPv4 letter?', [['', 'Choose…'], ['peer', 'Local peer'], ['gateway', 'Local gateway'],
        ['far', 'Distant recipient confirmed'], ['none', 'No delivery']]);
      submit('File receipt', () => press.file(result.value));
    } else {
      add(controls, 'p', 'The field notebook holds this trial. Press Escape to return to the Quay.');
      key(controls, 'Next letter', () => { press.reset(); help.open = false; reply.textContent = ''; render(true); }, 'quay-pull');
    }
    add(page, 'h3', 'Tide book · VLAN ' + quay.vid);
    if (!current) {
      if (mode !== 'text' && phase === 'choose') {
        const image = add(page, 'img', '', 'quay-engraving');
        image.alt = ''; image.onerror = () => image.remove(); image.src = portrait;
      }
      field(page, 'Sender', sender.address + '/24 · ' + sender.interface + ' · ' + sender.mac + ' · ' + sender.port);
      field(page, 'Peer berth', peer.address + ' · ' + peer.port);
      field(page, 'Gateway arch', gateway.address + ' · ' + gateway.port);
      if (phase !== 'choose') {
        field(page, 'Host ARP cache', initial.length ? sender.interface + ' · ' + initial[0]!.address + ' → ' + initial[0]!.mac : 'Empty');
        field(page, 'Quay switch table', 'Empty');
      }
      add(page, 'p', 'Use the supplied next hop. Each trial starts with an empty switch table. No proxy ARP or NAT here.');
      addressKey(page, undefined, initial);
    } else {
      const history = add(page, 'div');
      const body = add(page, 'div');
      function show(reading: CityObservation) {
        body.replaceChildren();
        describe(body, reading);
        register(body, reading, false);
        const references = add(body, 'div', '', 'quay-references');
        const proof = add(references, 'details');
        add(proof, 'summary', 'Inspect capture and FCS');
        inspect(proof, reading);
        addressKey(references, reading);
      }
      if (readings.length > 1) {
        const turn = dial(history, 'Turn to', readings.map((r, i) => [String(i), r.tick + ' · ' + names[r.stepId]]), String(readings.length - 1));
        turn.onchange = () => show(readings[Number(turn.value)]!);
      }
      show(current);
    }
    if (focus) {
      panel.scrollTop = 0;
      const target = controls.querySelector<HTMLElement>('select,button');
      target?.focus({ preventScroll:true });
      target?.scrollIntoView({ block:'nearest', behavior:'instant' });
    }
  }
  render(false);
}

export function quayInstrument(press: QuayPress) {
  return {
    speaker: room.speaker, dialogue: room.dialogue, inspection: room.inspection,
    portrait, objectiveId: room.objectiveId, earned: () => press.view.earned, dress: quayArtwork,
    prompt: () => 'Press 5 to work the stamp. ' + progress(press),
    open: (panel: HTMLDialogElement, mode: string) => open(panel, press, mode),
    notebook: (page: HTMLElement) => notebook(page, press),
  };
}
