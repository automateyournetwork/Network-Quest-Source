// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldBook, FieldMark, FieldPage, GuestRoomId } from '../../state/wilderness/notebook.ts';
import { addressReading } from './console.ts';
import sketch from './field-map.svg?raw';
import './notebook.css';

type Note = FieldBook['history'][number];
type Leaf = 'Field notes' | 'Great Atlas' | 'My notes';
interface Support {
  readonly caption: string;
  readonly journal: { text: string };
  readonly askHint?: (opener: HTMLElement, trigger?: MouseEvent) => void;
}

const labels = { observed: 'Observed', failed: 'Prediction missed', retry: 'Fresh attempt', proof: 'Proof' };
const next = {
  W01: 'Look at the NQ letter. Which neighbour can help it cross the river?',
  W02: 'Use the folding fence. Find the patch of hillside that two families claim.',
  W05: 'Use Longshot’s desk. The witnesses will show you their maps if you ask.',
};

function fieldLine(mark: FieldMark) {
  if (mark.kind === 'survey') {
    return 'Surveyed land · ' + mark.plots.map(plot => plot.family + ' ' + plot.prefix).join(' · ');
  }
  const road = mark.port + ' to ' + mark.nextHop + ' · ' + mark.mac;
  if (mark.kind === 'neighbour') return 'Road drawn · ARP neighbour on ' + road + '. Only ARP has crossed at this step.';
  const prefix = mark.via === 'ospf' ? 'Settlement lit · OSPF ' : 'Installed ' + mark.via + ' ';
  return prefix + mark.prefix + ' · Road drawn via ' + road + '. Local send from '
    + mark.source + ' toward ' + mark.destination + ' · TTL ' + mark.ttl + '.';
}

/** Keep each octet or byte intact. The visible literal remains selectable. */
export function writeFieldLine(target: HTMLElement, text: string) {
  const doc = target.ownerDocument;
  const parts = text.split(/((?:\d+\.){3}\d+(?:\/\d+)?|(?:[0-9a-f]{2}:){5}[0-9a-f]{2})/i);
  for (const [i, part] of parts.entries()) {
    if (i % 2 === 0) { target.append(part); continue; }
    const literal = doc.createElement('span');
    literal.className = 'nq-field-address';
    literal.setAttribute('role', 'img');
    literal.setAttribute('aria-label', addressReading(part) ?? part);
    for (const octet of part.split(/(?<=[.:])|(?=\/)/)) {
      if (literal.childNodes.length) literal.append(doc.createElement('wbr'));
      literal.append(octet);
    }
    target.append(literal);
  }
}

function proofLabel(page: FieldPage) {
  if (page.proof) return '✓ ' + page.proof.slice(8) + ' verified';
  return page.latest?.entry.configuration === 'unequal' ? 'Practice · No proof' : 'Proof pending';
}

/** Reading and writing a personal note never call an adventure action. */
export function fieldNotebook(doc: Document, book: FieldBook, room: GuestRoomId, support: Support) {
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', name = '') {
    const el = doc.createElement(tag);
    if (name) el.className = 'nq-field-' + name;
    if (text) el.textContent = text;
    return el;
  }
  function button(label: string, action: (event: MouseEvent) => void) {
    const control = element('button', label);
    control.type = 'button';
    control.onclick = action;
    return control;
  }
  const notebook = element('div', '', 'book');
  const bar = element('nav', '', 'tabs');
  bar.setAttribute('aria-label', 'Notebook pages');
  const paper = element('section', '', 'paper');
  const tabs = new Map<Leaf, HTMLButtonElement>();
  let chosen = book.pages.find(page => page.id === room);
  let showMap = true;

  function line(text: string, style = '') {
    const p = element('p', '', style);
    writeFieldLine(p, text);
    return p;
  }
  function ledger(notes: readonly Note[]) {
    const list = element('ol', '', 'ledger');
    list.reversed = true;
    for (const { entry, current, number, proof } of [...notes].reverse()) {
      const item = element('li');
      item.value = number;
      const status = proof ? 'Proof · ' + proof : labels[entry.kind];
      item.dataset['kind'] = entry.kind;
      const heading = element('strong', [entry.observer, 'Attempt ' + entry.attempt,
        current ? status : 'Stale · ' + status].join(' · '));
      item.append(heading, line(entry.caption));
      const mark = entry.mark;
      if (mark) item.append(line(fieldLine(mark), 'measurement'));
      const context = [entry.room, entry.family === 'ipv4' ? 'IPv4' : 'IPv6', 'Profile ' + entry.profile,
        'Configuration ' + entry.configuration];
      if (mark && mark.kind !== 'survey') context.push('VRF ' + mark.vrf, mark.atMs + ' ms', 'Step ' + mark.step);
      item.append(element('p', context.join(' · '), 'source'));
      list.append(item);
    }
    return list;
  }

  function fieldNotes() {
    paper.append(element('h3', chosen ? chosen.id + ' · ' + chosen.site.name : 'Fieldwork unavailable'));
    if (book.pages.length > 1 || (!chosen && book.pages.length)) {
      const places = element('nav', '', 'places');
      places.setAttribute('aria-label', 'Visited rooms');
      for (const page of book.pages) {
        const open = button(page.id, () => { chosen = page; turn('Field notes'); });
        open.setAttribute('aria-pressed', String(page === chosen));
        places.append(open);
      }
      paper.append(places);
    }
    if (!chosen) {
      paper.append(line('This stop has no field notes yet. Check the scene again or choose another stop in Game.'));
      return;
    }
    const { id, site, records, latest } = chosen;
    paper.append(line(site.task), element('strong', proofLabel(chosen), 'stamp'));
    if (id === room && support.caption && !latest?.entry.caption.startsWith(support.caption)) {
      paper.append(line('Heard here · ' + support.caption, 'heard'));
    }
    if (!latest) paper.append(line(next[id], 'lead'), line('Your first observation will go here.'));
    else paper.append(ledger(records.filter(note => note.current)));
    const previous = records.filter(note => !note.current);
    if (previous.length) {
      const details = element('details', '', 'history');
      details.append(element('summary', 'Stale readings · ' + previous.length),
        line('Earlier attempts stay here for comparison. Only the current attempt supplies the Atlas.'), ledger(previous));
      paper.append(details);
    }
  }

  function mapDrawing() {
    // The room list below carries the same names, states, walking exits and observations.
    const drawing = element('div', '', 'sketch');
    drawing.setAttribute('aria-hidden', 'true');
    drawing.innerHTML = sketch;
    for (const page of book.pages) {
      const mark = drawing.querySelector<SVGGElement>('[data-site="' + page.id + '"]')!;
      mark.dataset['known'] = 'true';
      mark.dataset['here'] = String(page.id === room);
      mark.dataset['verified'] = String(!!page.proof);
      if (page.proof) mark.querySelector('text')!.setAttribute('x', '-18');
      mark.dataset['ink'] = String(!!page.marks.length);
    }
    for (const unknown of drawing.querySelectorAll('[data-site]:not([data-known])')) unknown.remove();
    if (book.pages.some(page => page.id === 'W01') && book.pages.some(page => page.id === 'W02')) {
      drawing.dataset['path'] = 'true';
    }
    return drawing;
  }

  function siteReport(page: FieldPage) {
    const { id, site, marks } = page;
    const stop = element('li');
    stop.append(element('h5', id + ' · ' + site.name + (id === room ? ' · You are here' : '')),
      element('strong', proofLabel(page), 'stamp'));
    const exits = site.exits.map(exit => {
      const known = book.pages.find(other => other.id === exit);
      if (known) return exit + ' ' + known.site.name;
      if (exit === 'W04') return 'W04 gate closed until O04 · Repair the Broken Bridge';
      return exit + (exit === 'W01' || exit === 'W02' ? ' unexplored' : ' outside this trip');
    });
    stop.append(line('Walking exits · ' + exits.join(' · ')));
    if (id === 'W05') stop.append(line('Game opens this hearing separately. The bridge gate stays closed.'));
    if (!marks.length) stop.append(line('No network marks yet.', 'lead'));
    else {
      const readings = element('ul', '', 'marks');
      for (const { number, entry } of marks) {
        const row = element('li');
        row.append(element('strong', 'Reading ' + number + ' · ' + entry.observer + ' · Attempt ' + entry.attempt),
          line(fieldLine(entry.mark!)));
        readings.append(row);
      }
      stop.append(readings);
      stop.append(line(id === 'W02' ? 'A survey records plots. No route was installed.'
        : 'A local neighbour or send leaves delivery and return unverified.', 'lead'));
    }
    stop.append(button('Read ' + id + ' notes', () => { chosen = page; turn('Field notes'); }));
    return stop;
  }

  function atlas() {
    const heading = element('h3', 'The Great Atlas');
    const switcher = element('nav', '', 'places');
    switcher.setAttribute('aria-label', 'Atlas view');
    for (const name of ['Map', 'Room list']) {
      const choice = button(name, () => { showMap = name === 'Map'; turn('Great Atlas'); });
      choice.setAttribute('aria-pressed', String(showMap === (name === 'Map')));
      switcher.append(choice);
    }
    paper.append(heading, switcher);
    if (showMap) paper.append(mapDrawing());
    paper.append(line('Footpaths join places. Each network mark belongs to one test at one counter.', 'lead'));
    const groups = new Map<string, HTMLUListElement>();
    for (const page of book.pages) {
      const { region } = page.site;
      let list = groups.get(region);
      if (!list) {
        const chapter = element('section', '', 'region');
        chapter.setAttribute('aria-label', region);
        list = element('ul');
        groups.set(region, list);
        chapter.append(element('h4', region), list);
        paper.append(chapter);
      }
      list.append(siteReport(page));
    }
  }

  function personal() {
    const label = element('label', 'My field notes');
    const writing = element('textarea');
    writing.rows = 6;
    writing.maxLength = 4096;
    writing.placeholder = 'What would you try next?';
    writing.value = support.journal.text;
    writing.oninput = () => { support.journal.text = writing.value; };
    label.append(writing);
    paper.append(element('h3', 'My notes'), line('Jot down a hunch or an unfinished lead. These notes travel with you until you leave or reload this guest trip.'),
      label, line('Only observations from the room can change the Atlas.', 'lead'));
  }

  function turn(name: Leaf, focus = true) {
    for (const [key, tab] of tabs) tab.setAttribute('aria-pressed', String(key === name));
    paper.replaceChildren();
    paper.setAttribute('aria-label', name);
    if (name === 'Field notes') fieldNotes();
    else if (name === 'Great Atlas') atlas();
    else personal();
    if (focus) {
      const heading = paper.querySelector('h3')!;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      const dialog = notebook.closest('dialog');
      if (dialog) {
        dialog.scrollTop = 0;
        if (heading.getBoundingClientRect().bottom > dialog.getBoundingClientRect().bottom - 16) {
          heading.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
      }
    }
  }
  for (const name of ['Field notes', 'Great Atlas', 'My notes'] as const) {
    const open = button(name, () => turn(name));
    tabs.set(name, open);
    bar.append(open);
  }
  if (support.askHint) {
    const ask = button('Ask for a hint', event => support.askHint?.(ask, event));
    bar.append(ask);
  }
  notebook.append(bar, paper);
  turn('Field notes', false);
  return notebook;
}
