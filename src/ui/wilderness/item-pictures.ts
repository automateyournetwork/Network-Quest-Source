// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import book from '../../../content/spec007/items.json' with { type: 'json' };
import { lessMotion } from '../../presentation/wilderness/motion.ts';
import './item-pictures.css';

// Each later part adds one file that lists its item IDs. Nothing else changes.
const parts = import.meta.glob<readonly string[]>('./item-pictures-?.json', { eager: true, import: 'default' });
const pictured = new Set(Object.values(parts).flat());
const names = new Map(book.items.map(item => [item.id, item.name]));
/** The pause that lets a reader finish the room's own result first. */
export const sayAfter = 600;

export const itemPicture = (id: string) => pictured.has(id)
  ? 'assets/spec007/images/illustrations/' + id.slice('spec007:'.length) + '.webp' : undefined;

function picture(doc: Document, id: string) {
  const path = itemPicture(id);
  if (!path) return;
  const img = doc.createElement('img');
  img.className = 'nq-item-picture';
  // The name always stands beside it. A missing or broken file leaves no trace.
  img.alt = '';
  img.width = img.height = 288;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.draggable = false;
  img.onerror = () => img.remove();
  img.src = import.meta.env.BASE_URL + path;
  return img;
}

/** Give an owned item's own heading its picture. Without one it stays as it was. */
export function addItemPicture(heading: HTMLElement, id: string) {
  const img = picture(heading.ownerDocument, id);
  if (img) heading.prepend(img);
}

/** Items the second list has and the first does not, if they have a picture. */
export function newlyPictured(before: readonly string[], after: readonly string[]) {
  return after.filter(id => !before.includes(id) && pictured.has(id));
}

/** Call once a field result is saved, with the items held before and after.
 * Every such result is filed in the room's reading window. The card joins the
 * flow under its title bar, so it covers nothing, holds no control, takes no
 * focus and leaves with that window. */
export function showNewItems(root: HTMLElement, before: readonly string[], after: readonly string[]) {
  const ids = newlyPictured(before, after);
  if (!ids.length) return;
  const doc = root.ownerDocument;
  // The room first redraws its own window for the result.
  setTimeout(() => {
    const reader = root.querySelector<HTMLElement>('dialog.nq-guest-reader[open]');
    const bar = reader?.querySelector('.nq-guest-reader-bar');
    if (!reader || !bar) return;
    const make = (tag: 'div' | 'p' | 'ul' | 'li', style: string, text = '') => {
      const node = doc.createElement(tag);
      node.className = style;
      node.textContent = text;
      return node;
    };
    const card = make('div', 'nq-new-items'), shown = make('div', 'nq-new-items-shown');
    const list = make('ul', 'nq-new-items-list'), said = make('p', 'nq-new-items-said');
    // The sight of it is hidden from a screen reader, which hears `said` once.
    shown.setAttribute('aria-hidden', 'true');
    said.setAttribute('role', 'status');
    if (lessMotion(reader, doc.defaultView!.matchMedia('(prefers-reduced-motion: reduce)').matches)) card.dataset['still'] = '';
    for (const id of ids) {
      const row = make('li', 'nq-new-item', names.get(id));
      addItemPicture(row, id);
      list.append(row);
    }
    shown.append(make('p', 'nq-new-items-title', 'Added to Inventory'), list);
    card.append(shown, said);
    bar.after(card);
    setTimeout(() => { said.textContent = 'Added to Inventory: ' + ids.map(id => names.get(id)).join(', ') + '.'; }, sayAfter);
  });
}
