// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Region names and illustrations: CC-BY-4.0.
import { wildernessMap } from '../../state/wilderness/gates.ts';
import { lessMotion } from './motion.ts';
import './regions.css';

/** Names and swatches from the production roster, dark to light. */
export const regions = [
  { id: 'I', name: 'Borderlands', palette: ['#37594b', '#a39974', '#e4ab66', '#eed9ab'] },
  { id: 'II', name: 'Cartographer’s Kingdom', palette: ['#492d24', '#9b5b2b', '#d8b559', '#f4e7bd'] },
  { id: 'III', name: 'The Forest', palette: ['#133934', '#427a53', '#b4bb63', '#e6dc9d'] },
  { id: 'IV', name: 'Sovereign Realms', palette: ['#542c60', '#b44243', '#da953d', '#e3bbae'] },
  { id: 'V', name: 'Hidden Highways', palette: ['#192c3c', '#466375', '#b76636', '#f4c76d'] },
  { id: 'VI', name: 'Hexadecimal Dominion', palette: ['#172350', '#50429e', '#39bdc7', '#b3f6db'] },
  { id: 'VII', name: 'Edge of the World', palette: ['#24384c', '#527b85', '#cd725a', '#f6c78a'] },
] as const;
/** How long a card stays, how long it takes to fade, and the pause that
 * lets a reader finish the room heading before the region is named. */
export const cardTimes = { stay: 2800, fade: 300, say: 500 } as const;
export const regionArt = (index: number) => 'assets/spec007/images/regions/region-' + (index + 1) + '.webp';

const regionOf = (roomId: string | null | undefined) => {
  const id = roomId && wildernessMap.room(roomId)?.region;
  return regions.findIndex(region => region.id === id);
};

/** The region being entered, or -1. A walk, the Atlas and a confirmed return
 * all count, on every visit. The same region never announces itself again. */
export function crossing(from: string | null | undefined, to: string) {
  const next = regionOf(to);
  return next === regionOf(from) ? -1 : next;
}

/** One lifetime per adventure. `last` is the room the expedition already
 * stood in, so resuming or restoring it is not an arrival. A new expedition
 * has none. Call arrive only after the room is installed and has focus. */
export function createRegionCards(doc: Document, last: string | null | undefined) {
  let room = last;
  let clear: (() => void) | undefined;

  function show(place: HTMLElement, index: number) {
    const { id, name, palette } = regions[index]!;
    const make = (tag: 'div' | 'p', style: string, text = '') => {
      const node = doc.createElement(tag);
      node.className = 'nq-region-' + style;
      node.textContent = text;
      return node;
    };
    const card = make('div', 'card'), plate = make('div', 'plate'), art = doc.createElement('img');
    // The spoken line is separate, so the picture card stays out of the
    // reading order and closing it early never cuts the announcement short.
    const said = make('p', 'said');
    said.setAttribute('role', 'status');
    card.setAttribute('aria-hidden', 'true');
    card.dataset['region'] = id;
    if (lessMotion(place, doc.defaultView!.matchMedia('(prefers-reduced-motion: reduce)').matches)) card.dataset['still'] = '';
    palette.forEach((ink, i) => card.style.setProperty('--ink-' + i, ink));
    art.alt = '';
    art.onerror = () => art.remove();
    art.src = import.meta.env.BASE_URL + regionArt(index);
    plate.append(art, make('p', 'number', 'Region ' + id), make('p', 'name', name));
    card.append(plate);
    place.after(card, said);

    const timers = [
      setTimeout(() => { said.textContent = 'Region ' + (index + 1) + ': ' + name + '.'; }, cardTimes.say),
      setTimeout(() => { card.dataset['leaving'] = ''; }, cardTimes.stay),
      setTimeout(dismiss, cardTimes.stay + cardTimes.fade),
    ];
    // Listen without cancelling anything. A key, or a press outside the plate,
    // closes the card and still does its ordinary job in the room. A press on
    // the plate only closes it, once complete, so it cannot fall through to a
    // control the player could not see.
    function input(event: Event) {
      if (!(event as KeyboardEvent).repeat && !plate.contains(event.target as Node)) dismiss();
    }
    plate.onclick = dismiss;
    function dismiss() {
      doc.removeEventListener('keydown', input, true);
      doc.removeEventListener('pointerdown', input, true);
      plate.onclick = art.onerror = null;
      card.remove();
    }
    doc.addEventListener('keydown', input, true);
    doc.addEventListener('pointerdown', input, true);
    clear = () => {
      timers.forEach(clearTimeout);
      dismiss();
      said.remove();
    };
  }

  function dispose() {
    clear?.();
    clear = undefined;
  }
  return {
    /** The installed room, as the host element that holds its controls. */
    arrive(place: HTMLElement, roomId: string) {
      const index = crossing(room, roomId);
      room = roomId;
      dispose();
      if (index >= 0) show(place, index);
    },
    dispose,
  };
}
