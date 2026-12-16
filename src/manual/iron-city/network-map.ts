// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing and cartography: CC BY 4.0.
import { etchedTravellers, leafAnchors } from '../../ui/canopy-etching';
import cutaway from '../../ui/canopy-cutaway.svg?url';
import { tagbridgeArtwork } from '../../ui/tagbridge-etching';
import type { ManualChapter } from '../chapters';
import { bookLink, node } from '../reference';
import { canopyObservation, exercises, overlays, steps, tagbridgeObservation, trials,
  type CanopyChart, type Exercise, type Overlay, type TagbridgeChart, type Trial } from './network-observation';
import { octets, receipts, receiver, tagTable, treeTable } from './network-plates';
import './network-map.css';

function dial(name: string) {
  const select = node('select');
  select.setAttribute('aria-label', name);
  // Some native selects clip the chosen option at 200% text. Keep the same
  // native control and let its visible value wrap on a very narrow page.
  const choice = node('span');
  choice.setAttribute('aria-hidden', 'true');
  const label = node('label', name, node('span', select, choice));
  const reflect = () => { choice.textContent = select.selectedOptions[0]?.textContent ?? ''; };
  select.addEventListener('change', reflect);
  function options(items: Record<string, string>, current?: string) {
    select.replaceChildren(...Object.entries(items).map(([key, text]) => new Option(text, key)));
    if (current && Object.hasOwn(items, current)) select.value = current;
    reflect();
  }
  return { select, label, options, reflect };
}

const paths: Record<string, string> = {
  AB: 'M495 134 Q374 94 245 230', AC: 'M705 134 Q826 94 955 230', BC: 'M313 349 Q600 425 887 349',
  A1C2: 'M495 134 C430 360 810 220 887 349', A2C1: 'M705 134 Q826 94 955 230',
};
function spans(chart: CanopyChart, overlay: Overlay) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', '0 0 1200 540');
  svg.setAttribute('preserveAspectRatio', 'none');
  for (const p of chart.cables) {
    const line = document.createElementNS(svg.namespaceURI, 'g');
    line.setAttribute('data-span', p.spanId);
    const channel = !p.up ? 'down' : overlay === 'tree' ? p.transits ? 'eligible' : 'quiet'
      : overlay === 'membership' ? p.treatment : 'live';
    line.setAttribute('class', channel);
    for (const layer of ['iron', 'brass', 'glass', 'marks']) {
      const path = document.createElementNS(svg.namespaceURI, 'path');
      path.setAttribute('d', paths[p.spanId]!);
      path.setAttribute('class', layer);
      line.append(path);
    }
    svg.append(line);
  }
  // Compact pages pair the controls beneath the camera. Keep the actual
  // sockets identified on the miniature at their registered positions.
  for (const port of chart.ends) {
    const [x, y] = leafAnchors[port.id];
    const tag = document.createElementNS(svg.namespaceURI, 'g');
    tag.setAttribute('class', 'net-pin');
    tag.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
    const ring = document.createElementNS(svg.namespaceURI, 'circle');
    ring.setAttribute('r', '48');
    const text = document.createElementNS(svg.namespaceURI, 'text');
    text.setAttribute('y', '17');
    text.textContent = port.id;
    tag.append(ring, text);
    svg.append(tag);
  }
  return svg;
}

function instrument() {
  const exercise = dial('Exercise'), observation = dial('Observation'), overlay = dial('Overlay'), end = dial('Inspect end');
  exercise.options(exercises);
  const dials = node('div', exercise.label, observation.label, overlay.label, end.label);
  dials.className = 'net-dials';
  const scope = node('p'), service = node('strong');
  const status = node('div', scope, service);
  status.className = 'net-scope';
  status.setAttribute('role', 'status');
  const engraving = node('div');
  engraving.className = 'net-window';
  const art = node('div', engraving), plate = node('div'), key = node('p');
  art.className = 'net-art';
  plate.className = 'net-plate';
  plate.setAttribute('aria-live', 'polite');
  plate.setAttribute('aria-atomic', 'true');
  key.className = 'net-key';
  const field = node('div', art, plate);
  field.className = 'net-field';
  const cables = node('ul');
  cables.className = 'net-cables';
  cables.setAttribute('aria-label', 'Cable list');
  const summary = node('summary', 'Port table');
  const record = node('div');
  const portTable = node('details', summary, record);
  const words = node('div');
  const readAloud = node('details', node('summary', 'Read IDs by octet'), words);
  const notes = node('div');
  const reading = node('div', portTable, readAloud);
  reading.className = 'net-reading';
  const identity = node('p');
  identity.className = 'net-identity';
  const explanation = node('div', notes, node('p', 'These are independent rehearsals. Steps mark observations, with no time limit. Nothing here adds a stamp or changes your adventure.'));
  explanation.className = 'net-notes';
  const book = node('section', dials, identity, status, field, key, cables, explanation, reading,
    node('nav', bookLink('#atlas/C09', 'C09 · Spanning Tree Canopy'), bookLink('#atlas/C06', 'C06 · Tagbridge'),
      bookLink('#map-key', 'Map key'), bookLink('#glossary', 'Glossary')));
  book.className = 'network-map';
  book.setAttribute('aria-label', 'Network map');
  book.querySelector('nav')!.setAttribute('aria-label', 'Find these instruments');
  const image = node('img');
  image.alt = '';
  image.src = cutaway;
  image.onerror = () => { image.hidden = true; };
  image.onload = () => { image.hidden = false; };
  let chart: CanopyChart | TagbridgeChart;
  const buttons = new Map<string, HTMLButtonElement>();
  const current = () => exercise.select.value as Exercise;
  const layer = () => overlay.select.value as Overlay;
  function pair(transits: boolean) {
    const ports = node('div');
    ports.className = 'net-pair';
    if (transits) ports.classList.add('through');
    art.append(ports);
    return ports;
  }
  function mount(ports: HTMLElement, id: string, name: string, signal: string, title: string) {
    const lamp = node('span');
    lamp.dataset['mark'] = signal;
    lamp.setAttribute('aria-hidden', 'true');
    const button = node('button', lamp, id + ' ', node('b', name));
    button.type = 'button';
    button.setAttribute('aria-label', id + ' ' + name + ' · ' + title);
    button.dataset['end'] = id;
    button.onclick = () => { end.select.value = id; end.reflect(); inspect(); };
    buttons.set(id, button);
    ports.append(button);
    return button;
  }
  function inspect() {
    const selected = end.select.value;
    for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === selected));
    for (const row of record.querySelectorAll('tr[data-end]')) row.classList.toggle('chosen', row.getAttribute('data-end') === selected);
    if ('view' in chart) {
      const p = chart.ends.find(e => e.id === selected)!;
      plate.replaceChildren(receiver(p, chart.view.vid));
      words.replaceChildren(octets(p));
    } else {
      const p = chart.ends.find(e => e.id === selected)!;
      plate.replaceChildren(node('h3', p.name + ' · ' + p.id), node('p', '● Carrier up · ' + chart.medium + ' trunk'),
        node('p', 'Allowed VLANs · ' + p.allowed.join(', ')),
        node('p', 'Native ' + p.native + (p.tagged ? ' tagged' : ' untagged')),
        node('h4', 'Ordinary data · ' + p.treatment),
        ...p.access.map(a => node('p', a.id + ' · VLAN ' + a.vid + (a.input ? ' · in' : a.copies == null ? '' : ' · ' + a.copies + ' out'))));
    }
  }
  function canopy(c: CanopyChart) {
    const { view, ends } = c;
    const mode = layer();
    scope.textContent = 'C09 · VLAN ' + view.vid + ' · Cost ' + ends[0]!.end.receivingCost + ' per end · ' + c.root
      + ' · Step ' + view.step + ' · Revision ' + view.revision + ' · Attempt ' + view.attempt;
    service.textContent = c.service;
    service.className = view.confirmed ? 'confirmed' : '';
    const travellers = etchedTravellers(document);
    travellers.classList.add('net-travellers');
    engraving.append(image, spans(c, mode), travellers);
    for (const bridge of ends.filter(p => p.id.endsWith('1'))) {
      const id = bridge.id[0];
      const sign = node('strong', bridge.name + (bridge.online ? '' : ' ×'));
      sign.className = 'net-sign net-' + id;
      engraving.append(sign);
    }
    const pairs = new Map(c.cables.map(p => [p.spanId, pair(mode === 'tree' ? p.transits : p.up)]));
    for (const p of ends) {
      const marker = mode === 'cables' ? p.up ? '●' : '×' : mode === 'membership' ? String(view.vid) : p.gate;
      const button = mount(pairs.get(p.spanId)!, p.id, p.name, marker,
        p.carrier + ' · VLAN ' + view.vid + ' · ' + p.role + ' · ' + p.state);
      const [x, y] = leafAnchors[p.id];
      button.style.setProperty('--x', x / 12 + '%');
      button.style.setProperty('--y', y / 5.4 + '%');
      button.dataset['signal'] = !p.up ? 'down' : mode === 'tree' && !p.end.ordinaryDataEligible ? 'quiet' : 'up';
    }
    key.textContent = mode === 'cables' ? '● Carrier up · × Carrier down · A lit cable can still have a discarding end.'
      : mode === 'membership' ? 'The number marks the selected VLAN. A trunk can belong to more than one district. Membership alone cannot send a frame.'
      : '▶ Forwarding · Ⅱ Discarding · — Out of service · ↔ Both ends forward. A report can still reach a discarding port.';
    for (const p of c.cables) {
      const text = mode === 'cables' ? p.medium + ' · ' + p.carrier
        : mode === 'membership' ? 'Allows ' + p.allowed.join(', ') + ' · ' + view.vid + ' ' + p.treatment
        : p.span + ' · ' + p.role + ' / ' + ends.find(e => e.id === p.peerId)!.role;
      const cable = node('li', node('strong', p.ends.join('–')), ' · ' + text);
      cable.dataset['span'] = p.spanId;
      cables.append(cable);
    }
    end.options(Object.fromEntries(ends.map(p => [p.id, p.id + ' · ' + p.name])), buttons.has(end.select.value) ? end.select.value : 'C2');
    readAloud.hidden = false;
    record.replaceChildren(treeTable(c),
      node('p', 'A Bridge Protocol Data Unit (BPDU) carries the advertised cost. Add the receiving cost at the peer. A sender shows its outgoing report only. Earlier reports predate the loss.'),
      node('p', 'Each bridge ID (BID) pairs priority, including the VLAN number, with a Media Access Control (MAC) address. Cisco Rapid Per-VLAN Spanning Tree Plus elects a root per instance here.'));
    notes.replaceChildren(receipts(c));
  }
  function tagbridge(c: TagbridgeChart) {
    scope.textContent = 'C06 · ' + (c.vid ? 'VLAN ' + c.vid : 'Inspect only') + ' · Revision ' + c.loom.configurationRevision + ' · ' + c.wire;
    service.textContent = '◇ No host reply measured';
    service.className = '';
    tagbridgeArtwork(engraving);
    const ports = pair(layer() === 'cables' || c.ends.every(p => p.member));
    for (const p of c.ends) {
      mount(ports, p.id, p.name, layer() === 'cables' ? '●' : !c.vid ? '—' : p.member ? String(c.vid) : '×',
        'Carrier up · ' + (c.vid ? 'VLAN ' + c.vid + ' · ' : '') + p.treatment);
      const cable = node('li', node('strong', p.name + ' · ' + p.id), ' · ' + c.medium + ' · allows ' + p.allowed.join(', ') + ' · native ' + p.native);
      cables.append(cable);
    }
    key.textContent = layer() === 'cables' ? '● Carrier up · One trunk joins the looms. The port table lists the six copper station links.'
      : 'A number marks membership in the active VLAN. × Excluded · — Inspection only. Check both allowed lists.';
    end.options(Object.fromEntries(c.ends.map(p => [p.id, p.name + ' loom'])), end.select.value);
    readAloud.hidden = true;
    record.replaceChildren(tagTable(c));
    notes.replaceChildren(node('p', c.result), node('p', 'On this 802.1Q trunk each loom assigns an untagged arrival to its own native VLAN. Access jacks carry ordinary data untagged. These trials have forwarding ports and independent empty switch tables.'));
  }
  function read() {
    const ex = current();
    identity.textContent = [exercise, observation, overlay].map(dial => dial.select.selectedOptions[0]!.textContent).join(' · ') + ' · Attempt 1';
    engraving.replaceChildren();
    art.replaceChildren(engraving);
    buttons.clear();
    cables.replaceChildren();
    art.dataset['scene'] = ex;
    if (ex === 'tagbridge') {
      chart = tagbridgeObservation(observation.select.value as Trial);
      tagbridge(chart);
    } else {
      chart = canopyObservation(ex, Number(observation.select.value));
      canopy(chart);
    }
    inspect();
  }
  function choose() {
    const ex = current();
    if (ex === 'tagbridge') {
      observation.options(trials);
      overlay.options({ cables: overlays.cables, membership: overlays.membership }, layer() === 'tree' ? 'membership' : layer());
    } else {
      observation.options(Object.fromEntries(steps[ex].map((title, i) => [i, i + ' · ' + title])));
      overlay.options(overlays, layer());
    }
    read();
  }
  exercise.select.onchange = choose;
  observation.select.onchange = overlay.select.onchange = read;
  end.select.onchange = inspect;
  choose();
  return book;
}

// Preserve a reader’s selections on page turns in this tab. Never read or
// write a player profile, a game journal, local storage or browser history.
let leaf: HTMLElement | undefined;
export const networkMap: ManualChapter = {
  id: 'network', title: 'Cables, districts and trees', section: 'Maps & layouts',
  render: () => leaf ??= instrument(),
};
