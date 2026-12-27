// Copyright 2026 John Capobianco and Network Quest contributors.
// Code: Apache-2.0. Original writing: CC BY 4.0.
import { boundary, door } from '../../content/spec002/world.json';
import { posternReading } from '../state/postern';
import { containWindowTab } from './accessibility';
import { notebookGuides } from './guide-links';
import type { CityTravel } from './city-passages';
import { assignments, place, walkChart, walkKey, walkSurvey } from './city-walk-map';

// Native focus scrolling can stop with part of a wrapped row still clipped.
// Move just the notebook, leaving the street and its current verb in place.
function reveal(dialog: HTMLDialogElement, control: HTMLElement) {
  const frame = dialog.getBoundingClientRect(), box = control.getBoundingClientRect();
  const ring = 9;
  if (box.top - ring < frame.top) dialog.scrollTop -= Math.ceil(frame.top - box.top + ring);
  else if (box.bottom + ring > frame.bottom) dialog.scrollTop += Math.ceil(box.bottom + ring - frame.bottom);
}

type MapVisit = Pick<CityTravel, 'run' | 'wildernessConnected'>;

export function posternDirections(run: CityTravel['run']) {
  const order = posternReading(run);
  if (order.kind === 'waiting') return 'Visit C11 for a signed ruling before taking the road to W01.';
  if (order.kind === 'shutdown') return 'W01 · Sealed. The stair back to the Hall stays open.';
  if (!order.lead) return 'For W01, choose Send to the gateway at the C12 handover desk.';
  if (!order.earned) return 'For W01, check the local receipt at C12, then choose File the handover.';
  return 'W01 · The Outer Postern. At C12 choose Check Wilderness routes.';
}

function notebookMap(dialog: HTMLDialogElement, { run, wildernessConnected }: MapVisit) {
  const doc = dialog.ownerDocument;
  const map = walkSurvey(run, wildernessConnected);
  const page = doc.createElement('section');
  if (!map.here) return;
  page.className = 'city-map-page';
  page.setAttribute('aria-label', 'Walk map');
  const paper = doc.createElement('div'), notes = doc.createElement('div');
  const title = doc.createElement('h3');
  title.textContent = 'Walk map · ' + map.stops.length + ' of 12 visited';
  const origin = doc.createElement('p');
  origin.className = 'walk-location';
  origin.textContent = 'You are here · ' + place(run.roomId);
  const { chart, mark } = walkChart(doc, map, highlight);
  paper.append(title, origin, chart, walkKey(doc, map));
  const detail = doc.createElement('div');
  detail.setAttribute('aria-live', 'polite');
  detail.setAttribute('aria-atomic', 'true');
  const index = doc.createElement('details');
  const summary = doc.createElement('summary');
  summary.textContent = 'Places visited · Text list';
  const list = doc.createElement('ol');
  const buttons = new Map<string, HTMLButtonElement>();
  for (const { id } of map.stops) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = place(id);
    button.onclick = () => {
      highlight(id);
      // A longer list of streets above can push the chosen row off the paper.
      button.focus({ preventScroll: true });
      reveal(dialog, button);
    };
    const item = doc.createElement('li');
    item.append(button);
    list.append(item);
    buttons.set(id, button);
  }
  index.append(summary, list);
  function highlight(id: string) {
    mark(id);
    for (const [target, button] of buttons) button.setAttribute('aria-pressed', String(id === target));
    const heading = doc.createElement('h3');
    heading.textContent = place(id);
    const passages = doc.createElement('ul');
    function street(text: string) {
      const row = doc.createElement('li');
      row.textContent = text;
      passages.append(row);
    }
    for (const edge of map.streets) {
      if (edge.from !== id && edge.to !== id) continue;
      const forward = edge.from === id;
      const stamp = forward && edge.needs ? ' · Needs ' + edge.needs.slice(-3) : '';
      street(edge.name + ' → ' + place(forward ? edge.to : edge.from) + stamp);
    }
    if (id === door.to) street('Return to ' + place(door.from));
    if (id === boundary.roomId && wildernessConnected) street(posternDirections(run));
    detail.replaceChildren(heading, 'Known passages', passages);
    if (!passages.children.length) detail.append('No adjoining visits yet.');
  }
  highlight(run.roomId);
  const instructions = doc.createElement('p');
  instructions.textContent = 'Select a place to read its streets. Walk in the room to add new places.';
  notes.append(detail, instructions, index, assignments(doc, map));
  page.append(paper, notes);
  return page;
}

/** Turn a page inside the existing dialog. Keep its live editors, selections,
 * observations and native return target mounted throughout the excursion. */
export function bindWalkMap(dialog: HTMLDialogElement, binding: HTMLElement, travel: MapVisit) {
  const button = dialog.ownerDocument.createElement('button');
  button.type = 'button';
  button.className = 'city-map-tab';
  button.setAttribute('aria-expanded', 'false');
  button.textContent = 'Walk map';
  // The Exchange reuses this binding for its instruments. Hide both
  // notebook controls together when that dialog holds a different tool.
  const tabs = dialog.ownerDocument.createElement('span');
  tabs.className = 'city-book-tabs';
  tabs.append(notebookGuides(dialog, travel.run.roomId), button);
  binding.append(tabs);
  let back: (() => void) | undefined;
  button.onclick = () => {
    if (back) { back(); return; }
    const offset = dialog.scrollTop;
    const sheets = Array.from(dialog.children).filter((el): el is HTMLElement =>
      el instanceof HTMLElement && el !== binding && !el.hidden);
    const page = notebookMap(dialog, travel);
    if (!page) return;
    for (const el of sheets) el.hidden = true;
    dialog.append(page);
    button.textContent = 'Back to notebook';
    button.setAttribute('aria-expanded', 'true');
    button.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    const cancel = (event: Event) => { event.preventDefault(); back?.(); };
    const trap = (event: KeyboardEvent) => containWindowTab(event, dialog);
    const close = () => { if (!dialog.open) back?.(); };
    const focus = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement && target.matches(':focus-visible')) reveal(dialog, target);
    };
    dialog.addEventListener('focusin', focus);
    dialog.addEventListener('cancel', cancel);
    dialog.addEventListener('close', close);
    dialog.addEventListener('keydown', trap);
    back = () => {
      back = undefined;
      dialog.removeEventListener('focusin', focus);
      dialog.removeEventListener('cancel', cancel);
      dialog.removeEventListener('close', close);
      dialog.removeEventListener('keydown', trap);
      page.remove();
      for (const el of sheets) el.hidden = false;
      button.textContent = 'Walk map';
      button.setAttribute('aria-expanded', 'false');
      if (dialog.open) {
        button.focus({ preventScroll: true });
        dialog.scrollTop = offset;
        reveal(dialog, button);
      }
    };
  };
  return tabs;
}
