// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import atlas from '../../../content/spec007/map.json' with { type: 'json' };
import type { ManualChapter } from '../chapters';
import { bookLink, node } from '../reference';
import { facing, fieldsOf, ipv4, ipv6, mpls, size, span, type BenchModel } from './bench-fields';
import type { Fault, openBench } from './bench-viewer';
import './bench.css';

// Volume III · three headers from the harbor, taken apart. The page is
// complete without the models. A model and its viewer load when it is opened.
type Link = { readonly href: string; readonly label: string; readonly newTab?: true };
type Line = readonly (string | Link)[];
export type BenchSection = {
  readonly id: string;
  readonly heading: string;
  readonly model: BenchModel;
  readonly about: string;
  readonly still: { readonly width: number; readonly height: number; readonly alt: string; readonly caption: string };
  readonly questions: readonly (readonly [question: string, answer: string])[];
  readonly links: readonly Line[];
};

const see = (id: string, label: string): Link => ({ href: '#' + id, label });
const faq = (code: string): Line => [{ href: '../../guides/wilderness/faq.txt', label: 'Spoiler FAQ', newTab: true },
  ` gives the room’s answers and opens in a new tab. Find [${code}].`];
function place(code: string): Link {
  const room = atlas.rooms.find(({ id }) => id === 'spec007:' + code);
  if (!room) throw Error('Missing Wilderness room for the bench: ' + code);
  return see('atlas/' + code, code + ' · ' + room.name);
}

const opening = [
  'Somebody has taken three headers apart and left the pieces on the counter. Lift one out, see what it says, then find its place again. Nothing here will be delivered, so take your time.',
  'Each small square on a model is one bit. The numbers in a picture match the numbers in the list beside it. The letters on this bench are made up, and no room asks for their values. Nothing you do here earns a proof or touches your save.',
] as const;

export const sections: readonly BenchSection[] = [
  { id: 'bench/ipv4', heading: 'The IPv4 drum', model: ipv4,
    about: 'The drum has five rows, and the header is sent one row after another. A red pointer marks the end where each row begins. Turn the drum to bring up the next row.',
    still: { width: 960, height: 1140,
      alt: 'Six views of a drum between two posts. Each of the first five shows one row of enamel fields above a strip of small squares. The sixth shows the end cap with a ring of five tall pegs and ten short ones. The numbers 1 to 14 point to the fields in the list.',
      caption: 'One view for each row, then the end cap.' },
    questions: [
      ['Lift field 12, the source address. What else is on its row?', 'Nothing. A row holds 32 bits, and an address fills all of them. The destination fills the next row in the same way.'],
      ['The letter has two addresses. Can you find a subnet mask?', 'There isn’t one on the drum. The header doesn’t carry a mask, a gateway or a MAC address. Whoever reads it has to know those already, or ask somebody.'],
      ['Look at the pegs on the end cap. Five stand tall and ten are short. What are the short ones for?', 'Options. A header can have up to ten more rows, and each short peg keeps a place for one. This letter has no options, so its header stops after the fifth row.'],
    ],
    links: [
      ['Watch a header change hands in ', see('letter', 'Two envelopes, one letter'), '.'],
      ['Then visit ', place('W01'), '.'],
      faq('EW01'),
    ] },
  { id: 'bench/ipv6', heading: 'The IPv6 chain', model: ipv6,
    about: 'The tall crystal is the IPv6 header. Two smaller headers are hinged on behind it. The flag at the end stands for the message inside.',
    still: { width: 960, height: 1140,
      alt: 'Three views of a crystal header on a rail. The whole chain reads 6, 0, 60 and 17 from left to right. Below it, the numbers 1 to 8 point to the fields of the tall header and 9 to 14 to the fields of the two small ones.',
      caption: 'The whole chain, then the first header and the two behind it.' },
    questions: [
      ['The signs behind the crystal read 0, 60 and 17. Where else can you find each number?', 'In the Next Header field of the header in front. Lift fields 5, 9 and 12 in turn. Each one names whatever comes next, and the last names the message.'],
      ['Fields 10 and 13 give a length of 0. Are those headers empty?', 'No. Count the squares on one of them. There are 64, which makes 8 bytes. The length counts only what comes after those first 8.'],
      ['Put this beside the drum. Which IPv4 check has no place here?', 'The header checksum. No field in this chain covers the header with a check of its own.'],
    ],
    links: [
      ['Write out an address in ', see('dominion', 'Eight groups under the northern lights'), ', then take it through ', see('citadel', 'A skywalk and a return slip'), '.'],
      ['Then visit ', place('W22'), '.'],
      faq('EW22'),
    ] },
  { id: 'bench/mpls', heading: 'The MPLS spindle', model: mpls,
    about: 'Two rings share a spindle. Each ring is one entry in a label stack. A router reads the top ring first, and the letter waits underneath.',
    still: { width: 960, height: 700,
      alt: 'Two views of a spindle with two rings. The front view shows a narrow gold field on each ring, with a dark stud above and a white stud below. The back view shows the long label field on each ring. The numbers 1 to 8 point to the fields in the list.',
      caption: 'The front of the spindle, then the back.' },
    questions: [
      ['Compare the two rings. Which field says whether there is another entry below?', 'S, a single bit. On the top ring it is 0 and the stud is dark. On the bottom ring it is 1 and the stud is white.'],
      ['Lift a label and look for an address. Did you find one?', 'No. A label is a number that two neighbours have agreed on. You need the receiving router’s table to know what it stands for.'],
      ['Count the squares round one ring. Where have you seen that number before?', 'There are 32, the same as one row of the IPv4 drum. An entry takes 4 bytes, and each extra ring adds another 4.'],
    ],
    links: [
      ['See a stack at work in ', see('labels', 'Montgomery punches a ticket'), '.'],
      ['Then visit ', place('W18'), '.'],
      faq('EW18'),
    ] },
];

const faults: Record<Fault, string> = {
  missing: 'The model didn’t arrive.',
  wrong: 'The file that arrived isn’t this model.',
  webgl: 'This browser can’t draw the model.',
};
const complete = ' The picture and list have every field. You can also try again.';

function write(parent: HTMLElement, line: Line) {
  for (const word of line) {
    if (typeof word === 'string') { parent.append(word); continue; }
    const link = bookLink(word.href, word.label);
    if (word.newTab) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    parent.append(link);
  }
  return parent;
}

/** A list of every field. The roles stay when a narrow page stacks the cells. */
function register(model: BenchModel, name: string) {
  const cell = (tag: 'th' | 'td', role: string, ...parts: (string | HTMLElement)[]) => {
    const item = node(tag, ...parts);
    item.setAttribute('role', role);
    if (tag === 'th') item.setAttribute('scope', role === 'columnheader' ? 'col' : 'row');
    return item;
  };
  const row = (...cells: HTMLElement[]) => { const line = node('tr', ...cells); line.setAttribute('role', 'row'); return line; };
  const head = node('thead', row(...['No.', 'Field', 'Size', 'Place', 'Value'].map(title => cell('th', 'columnheader', title))));
  head.setAttribute('role', 'rowgroup');
  const table = node('table', node('caption', name), head);
  table.setAttribute('role', 'table');
  let number = 0;
  for (const { name, fields } of model.groups) {
    const body = node('tbody');
    body.setAttribute('role', 'rowgroup');
    if (model.groups.length > 1) {
      const title = cell('th', 'rowheader', name);
      title.setAttribute('scope', 'rowgroup');
      title.setAttribute('colspan', '5');
      title.setAttribute('aria-colspan', '5');
      const line = row(title);
      line.className = 'bench-group';
      body.append(line);
    }
    for (const field of fields) {
      const what = node('small', field.note);
      body.append(row(cell('td', 'cell', String(++number)), cell('th', 'rowheader', field.name), cell('td', 'cell', size(field)),
        cell('td', 'cell', span(field)), cell('td', 'cell', node('b', field.value), ' ', what)));
    }
    table.append(body);
  }
  return table;
}

function button(label: string, action: () => void) {
  const control = node('button', label);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

type Bench = HTMLElement & { retire?: (() => void) | undefined };
function workbench(bench: Bench, { heading, model }: BenchSection) {
  const fields = fieldsOf(model);
  const name = heading.replace(/^The /, 'the ');
  const stage = node('div');
  stage.className = 'bench-stage';
  const status = node('p');
  status.className = 'bench-status';
  status.setAttribute('role', 'status');
  const choice = node('select', new Option('Nothing lifted', ''));
  let parent: HTMLElement = choice;
  let last = '';
  for (const [i, field] of fields.entries()) {
    if (model.groups.length > 1 && field.group !== last) {
      const shelf = node('optgroup');
      shelf.label = last = field.group;
      choice.append(parent = shelf);
    }
    parent.append(new Option(i + 1 + ' · ' + field.name, String(i)));
  }
  let active: AbortController | undefined;
  let view: Awaited<ReturnType<typeof openBench>> | undefined;
  let lifted = -1;

  function raise(index: number) {
    if (!view) return;
    if (index < 0 && lifted < 0) { status.textContent = 'Nothing is lifted.'; return; }
    const before = fields[lifted];
    lifted = index;
    choice.value = index < 0 ? '' : String(index);
    view.raise(index);
    const field = fields[index];
    status.textContent = field
      ? `${index + 1} · ${field.name}${model.groups.length > 1 ? ', ' + field.group : ''}. ${size(field)}, ${span(field)}. It reads ${field.value}. ${field.note}`
      : `${before!.name} is back in place.`;
    keepInView();
  }
  function turn(way: 1 | -1) {
    if (!view) return;
    status.textContent = facing(model, view.rotate(way));
    keepInView();
  }
  choice.addEventListener('change', () => raise(choice.value === '' ? -1 : Number(choice.value)));
  const pick = node('label', node('span', 'Lift a field'), choice);
  // Rolling the drum backwards brings up the row that is sent next.
  const ways = model.id === 'ipv4' ? [['Previous row', 1], ['Next row', -1]] as const : [['Turn left', -1], ['Turn right', 1]] as const;
  const controls = node('div', pick,
    button('Previous field', () => raise(lifted < 0 ? fields.length - 1 : (lifted + fields.length - 1) % fields.length)),
    button('Next field', () => raise((lifted + 1) % fields.length)),
    ...ways.map(([name, way]) => button(name, () => turn(way))),
    button('Put it back', () => raise(-1)),
    button('Start again', () => {
      if (!view) return;
      lifted = -1;
      choice.value = '';
      view.reset();
      status.textContent = 'Every field is back and the model faces you.';
      keepInView();
    }));
  controls.className = 'bench-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', heading + ' controls');
  const panel = node('div', stage, controls);
  panel.className = 'bench-panel';
  panel.hidden = true;

  // Keep the model on screen with the control in use, when both fit.
  function keepInView() {
    const bar = document.querySelector('.toolbar')!;
    const top = (getComputedStyle(bar).position === 'sticky' ? Math.max(0, bar.getBoundingClientRect().bottom) : 0) + 8, bottom = innerHeight - 8;
    const from = stage.getBoundingClientRect().top, held = document.activeElement;
    const ends = [status, controls, held && controls.contains(held) ? held : stage].map(el => el.getBoundingClientRect().bottom);
    const end = ends.find(edge => edge - from <= bottom - top);
    if (end === undefined) return;
    const delta = from < top ? from - top : Math.max(0, end - bottom);
    if (delta) window.scrollBy({ top: delta, behavior: 'instant' });
  }

  function close(message = '', label = 'Open ' + name) {
    const inside = panel.contains(document.activeElement);
    active?.abort();
    active = view = undefined;
    lifted = -1;
    choice.value = '';
    if (bench.retire === retire) bench.retire = undefined;
    panel.hidden = true;
    toggle.textContent = label;
    toggle.setAttribute('aria-expanded', 'false');
    status.textContent = message;
    if (inside) toggle.focus();
  }
  const retire = () => close();
  async function open() {
    // Closing a bench higher up would move this one under the reader's finger.
    const spot = toggle.getBoundingClientRect().top;
    bench.retire?.();
    active = new AbortController();
    const { signal } = active;
    bench.retire = retire;
    toggle.textContent = 'Close ' + name;
    toggle.setAttribute('aria-expanded', 'true');
    status.textContent = 'Opening the model…';
    controls.inert = true;
    panel.hidden = false;
    window.scrollBy({ top: toggle.getBoundingClientRect().top - spot, behavior: 'instant' });
    keepInView();
    const fail = (reason: string) => { if (!signal.aborted) close(reason + complete, 'Try ' + name + ' again'); };
    try {
      const viewer = await import('./bench-viewer');
      signal.throwIfAborted();
      const opened = await viewer.openBench(stage, model, import.meta.env.BASE_URL + 'guides/wilderness/bench/' + model.file + '.glb', signal,
        { lost: () => fail('The browser stopped drawing the model.'), pick: index => raise(index === lifted ? -1 : index) });
      if (signal.aborted) return;
      view = opened;
      controls.inert = false;
      status.textContent = 'Ready. Choose a field, or tap one on the model.';
    } catch (error) {
      const fault = error instanceof Error && 'fault' in error ? error.fault as Fault : 'missing';
      fail(faults[fault]);
    }
  }
  const toggle = button('Open ' + name, () => { if (active) close(); else void open(); });
  toggle.className = 'bench-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  const work = node('div', toggle, panel, status);
  work.className = 'bench-work';
  work.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !active || event.defaultPrevented) return;
    event.preventDefault();
    close();
  });
  return work;
}

function render(subheading: 'h2' | 'h3' | 'h4' = 'h2') {
  // Printing puts the other chapters round this one and keeps it in place.
  // Only a real page turn takes it out, and that frees the open model.
  const tag = 'nq-field-bench';
  if (!customElements.get(tag)) customElements.define(tag, class extends HTMLElement {
    retire?: (() => void) | undefined;
    disconnectedCallback() { this.retire?.(); }
  });
  const bench = document.createElement(tag) as Bench;
  bench.className = 'manual-notes field-bench';
  bench.append(...opening.map(text => node('p', text)));
  for (const section of sections) {
    const { id, heading, model, about, still, questions, links } = section;
    const title = node(subheading, heading);
    title.id = id;
    const picture = node('img');
    picture.src = import.meta.env.BASE_URL + 'guides/wilderness/bench/' + model.file + '.webp';
    picture.width = still.width; picture.height = still.height;
    picture.loading = 'lazy';
    picture.alt = still.alt;
    const missing = node('p', node('strong', 'Picture missing. '), still.alt);
    missing.hidden = true;
    picture.addEventListener('error', () => { picture.hidden = true; missing.hidden = false; });
    picture.addEventListener('load', () => { picture.hidden = false; missing.hidden = true; });
    const figure = node('figure', picture, missing, node('figcaption', still.caption));
    const sent = node('p', 'As sent, in hexadecimal', ...model.bytes.map(bytes => node('code', bytes)));
    sent.className = 'bench-sent';
    const asked = node('div', ...questions.map(([question, answer]) => {
      const print = node('p', answer);
      print.className = 'bench-print';
      return node('div', node('details', node('summary', question), node('p', answer)), print);
    }));
    asked.className = 'bench-questions';
    const more = node('ul', ...links.map(line => write(node('li'), line)));
    const article = node('section', title, node('p', about),
      node('div', node('div', figure, workbench(bench, section)), node('div', register(model, heading + ', in the order it is sent'), sent), asked), more);
    article.dataset['bench'] = model.id;
    article.setAttribute('aria-labelledby', id);
    bench.append(article);
  }
  return bench;
}

/** The body holds what navigation and the tests need: each address, its links and its words. */
export const fieldBench: ManualChapter & { readonly body: readonly object[] } = {
  id: 'bench', title: 'The trail inspection bench', section: 'In the field', render,
  body: [...opening.map(paragraph => ({ paragraph: [paragraph] })),
    ...sections.map(({ id, heading, about, still, questions, links }) => ({ id, heading, about, still, questions, links }))],
};
