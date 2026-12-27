// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { GuestVerb } from '../../app/wilderness/guest-room.ts';
import type { LanternEvent } from '../../domain/network/ndp.ts';
import type { HallOptions, HallPlace, HallScene } from '../../app/wilderness/W05.ts';
import type { LanternPlace, LanternScene, W21Options } from '../../app/wilderness/W21.ts';
import { roomViews, type RoomView } from './room-views.ts';
import './room-text.css';

type Mode = 'picture' | 'text';
export function stillPicture(plate: HTMLElement, attribute: 'scenery' | 'art' | 'mode') {
  plate.dataset[attribute] = 'low';
  return { dispose() { delete plate.dataset[attribute]; } };
}

interface Picture<P, E> {
  visit?(place: P, verb: GuestVerb): void;
  dispatch?(event: E): void;
  dispose?(): void;
}

const hall = {
  rib: 'Compare all offers, installed routes and exclusions.',
  fib: 'Trace a prefix to its next hop. Check equal-cost paths.',
  rack: 'Match an interface and neighbour to the outgoing frame.',
  press: 'Check for a reply separately from the local send.',
  desk: 'Hear the witnesses, predict each route and send the letters.',
} satisfies Record<HallPlace, string>;

const lanterns = {
  shoal: 'Compare multicast listeners and the frames they receive.',
  shell: 'Follow a neighbour’s answer and cache state over time.',
  buoy: 'Check who sent the router message and who may accept it.',
  canopy: 'Read the advertisement, flags and default router lifetime.',
  sewing: 'Check whether the host may form its own address.',
  mirror: 'Look for another owner before using a tentative address.',
  dock: 'Compare ARP and NDP. Test the Seal’s prediction.',
} satisfies Record<LanternPlace, string>;

/** Keep the live heading, the actual action targets and their openers. A switch
 * never remounts a room, submits a prediction or replays a dispatch. */
export function tableView<P extends string, E>(
  host: HTMLElement, targets: Readonly<Record<P, HTMLButtonElement>>, index: Record<P, string>,
  initial: Mode, picture?: (low: boolean) => Picture<P, E> | void,
) {
  const doc = host.ownerDocument;
  const room = host.parentElement!;
  const heading = room.querySelector<HTMLElement>(':scope > header, :scope > .w21-title')!;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => {
    const node = doc.createElement(tag);
    node.textContent = text;
    return node;
  };
  const board = make('section');
  board.className = 'nq-room-text';
  board.setAttribute('aria-label', room.getAttribute('aria-label')!);
  const summary = make('div');
  summary.className = 'nq-room-summary';
  const lead = make('p', 'Look for evidence. Use to predict. Walk or Talk to visit a station.');
  const table = make('table');
  table.setAttribute('aria-label', 'Station guide');
  const labels = table.createTHead().insertRow();
  for (const label of ['Station', 'What to check']) {
    const column = make('th', label);
    column.scope = 'col';
    labels.append(column);
  }
  const body = table.createTBody();
  const rows = (Object.keys(index) as P[]).map(place => {
    const row = body.insertRow();
    const name = make('th');
    name.scope = 'row';
    const note = make('td', index[place]);
    note.id = 'nq-guide-' + place;
    const marker = make('strong');
    note.prepend(marker);
    row.append(name, note);
    const button = targets[place];
    return { place, name, marker, note, button, description: button.getAttribute('aria-describedby') };
  });
  // Retain table semantics when narrow layouts stack a row into two lines.
  for (const [selector, role] of [
    ['thead, tbody', 'rowgroup'], ['tr', 'row'], ['thead th', 'columnheader'], ['tbody th', 'rowheader'], ['td', 'cell'],
  ] as const) {
    for (const element of table.querySelectorAll(selector)) element.setAttribute('role', role);
  }
  board.append(summary, lead, table);

  const switchBack = make('button', 'Picture scene');
  switchBack.type = 'button';
  summary.append(switchBack);

  const parked = new Map<HTMLElement, Comment>();
  function move(node: HTMLElement, parent: HTMLElement) {
    const slot = doc.createComment('room target');
    parked.set(node, slot);
    node.replaceWith(slot);
    parent.prepend(node);
  }
  function restore() {
    for (const { button, description } of rows) {
      if (description === null) button.removeAttribute('aria-describedby');
      else button.setAttribute('aria-describedby', description);
    }
    for (const [node, slot] of parked) slot.replaceWith(node);
    parked.clear();
    board.remove();
    room.hidden = false;
  }
  let rendering: Picture<P, E> | void;
  let walked: P | undefined;
  function show(mode: RoomView) {
    rendering?.dispose?.();
    rendering = undefined;
    if (mode === 'text') {
      move(heading, summary);
      for (const { button, name, note, description } of rows) {
        move(button, name);
        button.setAttribute('aria-describedby', [description, note.id].filter(Boolean).join(' '));
      }
      room.hidden = true;
      room.after(board);
    } else {
      restore();
      if (picture) {
        rendering = picture(mode === 'low');
        if (walked !== undefined) rendering?.visit?.(walked, 'walk');
      } else room.classList.remove('nq-hall-placed');
    }
    room.parentElement!.scrollTop = 0;
  }
  const views = roomViews(room, initial, !!picture, show);
  switchBack.onclick = () => {
    views.picture();
    (walked === undefined ? rows[0]!.button : targets[walked]).focus();
  };
  return {
    // A decision can change what a station offers while this table is open.
    // Keep every button, focus target and location marker in place.
    describe(index: Record<P, string>) {
      for (const row of rows) row.note.replaceChildren(row.marker, index[row.place]);
    },
    visit(place: P, verb: GuestVerb) {
      if (verb === 'walk') {
        walked = place;
        for (const row of rows) {
          row.marker.textContent = row.place === place ? 'Here · ' : '';
          if (row.place === place) row.button.setAttribute('aria-current', 'location');
          else row.button.removeAttribute('aria-current');
        }
      }
      rendering?.visit?.(place, verb);
    },
    dispatch(event: E) { rendering?.dispatch?.(event); },
    dispose() {
      rendering?.dispose?.();
      rendering = undefined;
      views.dispose();
      for (const row of rows) row.button.removeAttribute('aria-current');
      restore();
    },
  };
}

export function withHallText(options: HallOptions = {}, initial: Mode = 'text'): HallOptions {
  const { scene } = options;
  return { ...options, scene(host, targets): HallScene {
    return tableView<HallPlace, number>(host, targets, hall, initial, scene && (low => {
      if (!low) return scene(host, targets);
      host.parentElement!.classList.remove('nq-hall-placed');
      return stillPicture(host, 'mode');
    }));
  } };
}

export function withLanternText(options: W21Options = {}, initial: Mode = 'text'): W21Options {
  const { scene } = options;
  return { ...options, scene(host, targets): LanternScene {
    return tableView<LanternPlace, LanternEvent>(host, targets, lanterns, initial, scene && (low => {
      if (!low) return scene(host, targets);
      // Both the local reader and a packaged game can live under a nested base.
      const still = stillPicture(host.parentElement!, 'art');
      const root = import.meta.env.BASE_URL + 'assets/spec007/images/layers/W21-';
      host.style.backgroundImage = 'url("' + root + 'middle.webp"), url("' + root + 'distance.webp")';
      return { dispose() {
        host.style.removeProperty('background-image');
        still.dispose();
      } };
    }));
  } };
}
