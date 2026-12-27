// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { cityDirections, cityExits, crewAccess, station } from '../state/city-walk';
import type { CityEpilogue } from '../state/city-epilogue';
import type { CityRun } from '../state/types';
import { containWindowTab, isEditingControl, isPlainShortcut } from './accessibility';
import { choiceLabel } from './campaign-progress';
import { commandIcon } from './canopy-etching';

export interface CityTravel {
  run: CityRun;
  wildernessConnected?: boolean;
  epilogue?: CityEpilogue | null;
  walk: (roomId: string) => void;
  view: { mode: string };
  encounter?(speaker: string): void;
  hearShutdown?(): boolean;
}

export function guidance(run: CityRun) {
  const crew = crewAccess(run);
  const route = (id: string) => {
    const turns = cityDirections(run, 'spec002:' + id);
    return turns ? turns.join(' → ') || 'Here at ' + station(run.roomId).name : 'Finish the current ticket first';
  };
  const done = (id: string) => run.completedObjectiveIds.includes('spec002:' + id);
  if (!done('O01')) return ['Collect both frame receipts. ' + route('C02')];
  if (!done('O02')) return ['Earn the bell stamp. ' + route('C03')];
  const districts = [
    ...(!done('O03') ? ['Ask the Seal about the gateway. ' + route('C04')] : []),
    ...(!done('O04') ? ['Check the district. ' + route('C05'), 'Read the trunk tag. ' + route('C06')] : []),
    ...(!done('O05') ? ['Compare the IDs. ' + route('C07'), 'Inspect all six ends. ' + route('C09')] : []),
  ];
  if (districts.length) return districts;
  if (!crew) return ['Review both crew orders. ' + route('C09')];
  if (crew.closed) {
    const verdict = run.choices['IC-B2']?.option;
    return [choiceLabel(verdict) + '. ' + route(verdict === 'IC-E3' ? 'C11' : 'C12')];
  }
  if (!crew.completed) return [crew.charter.job + '. ' + route(crew.charter.roomId.slice(8))];
  if (done('O06') && crew.hallAction) return ['Press 6 to read the crew’s next order at the messenger station. R · Talk to The Recursive.'];
  return [(done('O06') ? 'The docket is bound. ' : 'Bind the hearing docket with Use and 5. ') + route('C11')];
}

export function cityKey(button: HTMLButtonElement, key: string, inside: HTMLElement = button) {
  button.setAttribute('aria-keyshortcuts', key);
  const cap = button.ownerDocument.createElement('kbd');
  cap.className = 'canopy-key';
  cap.dataset['key'] = key;
  cap.setAttribute('aria-hidden', 'true');
  inside.append(cap);
}

/** Keep a changing reading or a street name in the description. The command
 * itself comes from the text on the button. A directly referenced hidden
 * reading still contributes its text to the accessible description. */
export function describeIndication(button: HTMLButtonElement, reading: HTMLElement, id: string) {
  reading.id = id;
  reading.setAttribute('aria-hidden', 'true');
  button.setAttribute('aria-describedby', id);
}

/** Each place has a few direct walking targets, never a map teleport. */
export function cityPassages(doc: Document, { run, walk }: CityTravel, close?: () => void) {
  const nav = doc.createElement('nav');
  nav.className = 'city-passages';
  nav.setAttribute('aria-label', 'City exits');
  const routes = cityExits(run);
  for (const [index, { destination, passage, needs }] of routes.entries()) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.dataset['to'] = destination.id;
    const label = doc.createElement('span'), street = doc.createElement('small');
    if (run.roomId === 'spec002:C12') {
      street.textContent = 'Walk to ';
      label.append(street, destination.name);
      button.setAttribute('aria-description', passage);
    } else {
      street.textContent = (needs ? 'Needs ' + needs.slice(8) + ' · ' : 'Via ') + passage;
      describeIndication(button, street, 'city-street-' + destination.id.slice(8));
      // The walking boot carries the verb on the narrow street signs.
      const action = doc.createElement('span');
      action.className = 'canopy-heading';
      action.textContent = 'Walk to ';
      label.append(street, action, destination.name);
    }
    button.append(commandIcon(doc, 'Walk'), label);
    button.disabled = !!needs;
    cityKey(button, String(index + 1));
    button.onclick = () => {
      if (!button.isConnected || button.disabled || button.closest('[inert],[hidden]')) return;
      close?.();
      walk(destination.id);
    };
    nav.append(button);
  }
  return nav;
}

export function routeKey(nav: HTMLElement, event: KeyboardEvent) {
  if (!isPlainShortcut(event) || !(event.target instanceof Element) || isEditingControl(event.target)) return;
  const index = ['1','2','3','4'].indexOf(event.key);
  const button = nav.children[index];
  if (!(button instanceof HTMLButtonElement) || button.disabled) return;
  event.preventDefault();
  button.focus();
  button.click();
}

/** In the Canopy, number keys name the six ends. A separate sign gives the
 * street names their own focus context and leaves the current prediction intact. */
export function canopyExits(room: HTMLElement, travel: CityTravel) {
  const doc = room.ownerDocument;
  const open = doc.createElement('button');
  open.type = 'button';
  open.className = 'city-exits';
  open.textContent = 'Exits ';
  open.setAttribute('aria-haspopup', 'dialog');
  cityKey(open, 'E');
  const dialog = doc.createElement('dialog');
  dialog.className = 'city-wayboard';
  dialog.setAttribute('aria-label', 'Canopy exits');
  const heading = doc.createElement('h2');
  heading.textContent = 'Walk from the Canopy';
  const explanation = doc.createElement('details');
  const summary = doc.createElement('summary');
  summary.textContent = 'Look up the next lessons';
  explanation.append(summary);
  const close = doc.createElement('button');
  close.type = 'button';
  close.textContent = 'Stay at the Canopy';
  close.onclick = () => dialog.close();
  const nav = cityPassages(doc, travel, () => dialog.close());
  dialog.append(heading, explanation, nav, close);
  room.append(dialog);
  open.onclick = () => {
    if (!open.isConnected || room.querySelector('dialog[open]')) return;
    open.focus();
    // A field test can earn O05 while the player stays in this room.
    explanation.replaceChildren(summary);
    for (const line of guidance(travel.run)) {
      const tip = doc.createElement('p');
      tip.textContent = line;
      explanation.append(tip);
    }
    explanation.open = false;
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  dialog.onkeydown = event => {
    containWindowTab(event, dialog);
    routeKey(nav, event);
  };
  return open;
}
