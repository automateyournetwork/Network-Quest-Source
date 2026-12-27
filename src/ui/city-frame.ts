// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { ContentRegistry } from '../content/registry';
import type { CityCompanions } from '../state/city-companions';
import { station } from '../state/city-walk';
import docket from '../../content/spec002/items/hearing-docket.json';
import { containWindowTab, isEditingControl, isPlainShortcut, readingSpace } from './accessibility';
import type { mountCityCompendium } from './city-compendium';
import { mountCityPointers } from './city-pointers';
import { posternEvidence, recordedFields } from './exchange-notebook';
import { commandControl, commandEmblem, gameStage, gameToolbar, keepFocusInView } from './game-frame';
import './city-frame.css';

/** Use the station's original buttons so a shortcut, a touch and a scene
 * selection share one action, including each instrument's guards and focus. */
export function mountCityFrame(scene: HTMLElement, journey: HTMLElement, book: CityCompanions,
  compendium: ReturnType<typeof mountCityCompendium>, roomId: string, registry?: ContentRegistry) {
  const room = scene.querySelector<HTMLElement>('.iron-room')!;
  const doc = room.ownerDocument;
  const old = room.querySelector<HTMLElement>('.canopy-rail')!;
  const commands = old.querySelector<HTMLElement>('.canopy-commands')!;
  const response = old.querySelector<HTMLElement>('.canopy-output')!;
  const stage = gameStage(doc);
  const scroll = doc.createElement('div');
  const surface = doc.createElement('div');
  scroll.className = 'city-scroll';
  keepFocusInView(scroll);
  surface.className = 'city-surface';
  surface.dataset['room'] = roomId.slice(-3);
  scroll.append(surface);
  stage.append(scroll);
  for (const element of [...room.children]) {
    if (element !== old && !element.matches('h1,dialog')) surface.append(element);
  }
  if (!scene.inert) surface.append(journey);
  response.classList.add('nq-shell-status');
  const result = surface.querySelector('.post-caption');
  if (result) response.append(result);
  // A flex gap is silent. Keep a real space between fields so Orca reads
  // “Handover desk You reach…” when the whole status is announced.
  for (const group of [response, ...response.querySelectorAll('.canopy-indicators')]) {
    for (const field of [...group.children].slice(1)) {
      field.before(readingSpace(doc));
    }
  }
  response.tabIndex = 0;
  stage.append(response);
  // Match the lift's selection feedback. Keep the Canopy's live port
  // reading in view, since its active leaf also determines the experiment.
  const action = response.querySelector<HTMLElement>('.canopy-target');
  if (action && !surface.querySelector('.canopy-stage')) {
    commands.addEventListener('click', event => {
      const verb = (event.target as Element).closest('button[aria-pressed=true]')?.getAttribute('aria-label');
      if (verb) action.textContent = verb + ' selected.';
    });
  }

  const inventory = doc.createElement('button');
  inventory.setAttribute('aria-label', 'Inventory');
  inventory.setAttribute('aria-keyshortcuts', 'I');
  inventory.onclick = () => open('inventory', inventory);
  const party = doc.createElement('button');
  party.setAttribute('aria-label', 'Party');
  party.onclick = () => compendium.party(party);
  commands.querySelector('[aria-keyshortcuts="N"]')!.before(inventory);
  commands.append(party);
  commands.className = 'nq-shell-controls';
  commands.setAttribute('aria-label', 'Adventure controls');
  for (const button of [...commands.querySelectorAll('button')]) {
    const name = button.getAttribute('aria-label')!;
    const { wrapper, label, key } = commandControl(button);
    button.className = '';
    label.textContent = name;
    const shortcut = button.getAttribute('aria-keyshortcuts');
    key.hidden = !shortcut;
    // The letter is a separate keycap, not part of the label spoken by
    // voice control. The same shortcut is exposed by aria-keyshortcuts.
    if (shortcut) key.dataset['key'] = shortcut;
    if (!button.hasAttribute('aria-pressed')) button.setAttribute('aria-haspopup', 'dialog');
    commandEmblem(button, name.toLowerCase());
    commands.append(wrapper);
  }
  const toolbar = gameToolbar(commands, open);
  old.replaceWith(stage, toolbar);
  room.addEventListener('keydown', e => {
    if (e.key.toLowerCase() !== 'i' || !isPlainShortcut(e) || !(e.target instanceof Element) ||
        isEditingControl(e.target) || room.querySelector('dialog[open]') || room.closest('[hidden],[inert]')) return;
    e.preventDefault();
    inventory.click();
  });

  const markers = mountCityPointers(scene, compendium.talk);
  function open(id: 'inventory' | 'scene' | 'evidence', opener: HTMLButtonElement) {
    const state = book.read();
    if (!state || !room.isConnected || room.closest('[hidden],[inert]') || scene.querySelector('dialog[open]')) return;
    const run = state.episodes.spec002.activeRun;
    const panel = doc.createElement('dialog');
    panel.className = 'city-window';
    const label = { inventory: 'Inventory', scene: 'Scene objects and exits', evidence: 'Evidence and captions' }[id];
    panel.setAttribute('aria-label', label);
    const bar = doc.createElement('div');
    bar.className = 'nq-window-bar';
    const title = doc.createElement('h2');
    title.textContent = { inventory: 'Inventory', scene: 'Scene', evidence: 'Evidence' }[id];
    const close = doc.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.setAttribute('aria-label', 'Close ' + label);
    close.onclick = () => panel.close();
    bar.append(title, close);
    panel.append(bar);
    const line = (text: string, heading = false) => {
      const row = doc.createElement(heading ? 'h3' : 'p');
      row.textContent = text;
      panel.append(row);
    };
    if (id === 'inventory') {
      const entries = [...state.player.inventory, ...run.issuedInventory];
      if (!entries.length) line('Your satchel is empty.');
      for (const { itemId, quantity } of entries) {
        const item = registry?.record(itemId);
        const name = item?.kind === 'item' ? item.name : itemId === docket.id ? docket.name : itemId.split('ITEM-').at(-1)!;
        line(name + (quantity > 1 ? ' × ' + quantity : ''), true);
        if (item?.kind === 'item') line(item.description);
      }
      line('Use the tools at each station to work in Iron City. Your Underworld items travel with you.');
    } else if (id === 'scene') {
      line(station(roomId).name, true);
      line(station(roomId).scene);
      const mode = [...surface.querySelectorAll('select')].find(select =>
        ['illustrated', 'low', 'text'].every(value => select.querySelector('option[value="' + value + '"]')));
      if (mode) {
        const views = doc.createElement('div');
        views.className = 'city-choices';
        for (const option of mode.options) {
          const button = doc.createElement('button');
          button.type = 'button';
          button.textContent = option.textContent;
          button.setAttribute('aria-pressed', String(option.selected));
          button.onclick = () => {
            panel.close();
            mode.value = option.value;
            mode.dispatchEvent(new Event('change', { bubbles: true }));
            opener.focus();
          };
          views.append(button);
        }
        panel.append(views);
      }
      line('Choose a target for the selected verb. Press Escape to return to the room and change verbs.');
      const choices = doc.createElement('div');
      choices.className = 'city-choices';
      for (const target of markers.choices()) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.textContent = target.label;
        button.onclick = () => { panel.close(); target.activate(); };
        choices.append(button);
      }
      panel.append(choices);
      // Forward through the live street signs. The same ticket, entitlement,
      // confirmation and fallback checks apply here as on the room artwork.
      const exits = doc.createElement('div');
      exits.className = 'city-choices';
      const signs = '.city-passages > button, .city-exits, .city-journey > div > button:first-child, [data-wilderness-routes]';
      for (const sign of surface.querySelectorAll<HTMLButtonElement>(signs)) {
        if (sign.closest('[hidden], [inert], dialog:not([open])')) continue;
        const exit = doc.createElement('button');
        exit.type = 'button';
        const to = sign.dataset['to'];
        const via = sign.querySelector('small[aria-hidden]')?.textContent;
        exit.textContent = to ? 'Walk to ' + station(to).name : sign.textContent?.trim() ?? '';
        if (sign.disabled && via) exit.textContent += ' · ' + via;
        else if (via) exit.setAttribute('aria-description', via);
        exit.disabled = sign.disabled;
        if (sign.hasAttribute('aria-haspopup')) exit.setAttribute('aria-haspopup', 'dialog');
        exit.onclick = () => {
          if (!sign.isConnected || sign.disabled || sign.closest('[hidden], [inert]')) return;
          panel.close();
          sign.focus({ preventScroll: true });
          sign.click();
        };
        exits.append(exit);
      }
      if (exits.childElementCount) {
        line('Exits', true);
        panel.append(exits);
      }
    } else {
      const caption = stage.querySelector('.nq-media-caption')?.textContent;
      if (caption) line(caption);
      for (const reading of stage.querySelectorAll('.post-caption,.post-mark,.city-scenery,.canopy-line,.canopy-target,.canopy-indicators')) {
        if (reading.textContent) line(reading.textContent.trim());
      }
      const rows = run.journal.evidence;
      line('Recorded observations', true);
      if (!rows.length) line('No observations recorded yet.');
      for (const record of [...rows].reverse()) {
        if (record.roomId === 'spec002:C12' && record.stepId === 'gateway-received' && record.result === 'local-receipt') {
          panel.append(posternEvidence(doc, record));
          continue;
        }
        line([record.roomId.slice(-3), record.stepId.replace(/^spec002:/, ''), record.result.replaceAll('-', ' '),
          record.stale ? 'Earlier reading' : 'Current'].join(' · '), true);
        for (const [name, value] of recordedFields(record.fields)) line(name + ' · ' + value);
      }
    }
    panel.onkeydown = e => { e.stopPropagation(); containWindowTab(e, panel); };
    panel.onclose = () => panel.remove();
    room.append(panel);
    opener.focus({ preventScroll: true });
    panel.showModal();
  }
  return markers;
}
