// Copyright 2026 John Capobianco and Network Quest contributors.
// Code: Apache-2.0. Original writing: CC BY 4.0.
import { books, roomAddress } from '../manual/room-address';
import { wildernessLinks } from './wilderness/guides';
import { containWindowTab, readingSpace } from './accessibility';

type Address = NonNullable<ReturnType<typeof roomAddress>>;

/** Every shelf puts the same controls, account help and room link in reach. */
export function guideDestinations(address: Address, here: boolean) {
  const book = books[address.volume];
  const city = address.volume === 'iron-city', wild = address.volume === 'wilderness';
  const cover = wild ? 'Pathfinder’s field guide' : city && !here ? 'Iron City field guide' : 'Field guide & maps';
  const links: (readonly [string, string])[] = here
    ? [['Open this room in the field guide', address.url], [cover, book.url]]
    : [[cover, book.url], ['Atlas · ' + address.code, address.url]];
  links.push(['Walk, Look, Talk & Use', book.url + '#controls'],
    ['Access & saving', book.url + (city || wild ? '#saving' : '#access')]);
  if (wild) links.push(...wildernessLinks);
  else links.push(
    city ? ['A letter from the Switchmaster', book.url + '#first-steps'] : ['Canopy and Layers 3–7', book.url + '#dispatches'],
    [(city ? 'Switchmaster’s' : 'Titan’s') + ' foldout field sheet (PDF)', book.sheet],
    [city && !here ? 'Iron City FAQ (spoilers)' : 'ASCII walkthrough (spoilers)', address.faq],
  );
  return links;
}

export function createGuideLinks(doc: Document, initialRoom: string | null = null) {
  const element = doc.createElement('nav');
  element.className = 'nq-guide-links';
  element.setAttribute('aria-label', 'Guide links');
  const note = doc.createElement('p');
  note.append(readingSpace(doc), 'Links open in a new tab. Return here to keep playing.');

  // Firefox can stop with only the first line of a large link in view.
  // Scroll just the owning window, leaving the notebook behind it in place.
  element.addEventListener('focusin', ({ target }) => {
    if (!(target instanceof HTMLAnchorElement) || !target.matches(':focus-visible')) return;
    const pane = element.closest<HTMLElement>('.nq-frame-window, dialog');
    if (!pane) return;
    const bar = pane.querySelector<HTMLElement>(':scope > .nq-window-bar');
    const frame = pane.getBoundingClientRect(), link = target.getBoundingClientRect();
    const top = bar && !bar.hidden && getComputedStyle(bar).position === 'sticky'
      ? bar.getBoundingClientRect().bottom : frame.top;
    if (link.top < top + 6) pane.scrollTop -= Math.ceil(top + 6 - link.top);
    else if (link.bottom > frame.bottom - 6) pane.scrollTop += Math.ceil(link.bottom - frame.bottom + 6);
  });

  function leaf(address: Address, here: boolean) {
    const city = address.volume === 'iron-city';
    const page = doc.createElement('section');
    page.dataset['volume'] = address.volume;
    const title = doc.createElement(here ? 'h3' : 'h2');
    title.textContent = address.volume === 'wilderness' ? 'Volume III · The Endless Wilderness'
      : city ? 'Volume II · The Iron City' : 'Volume I · The Underworld';
    page.append(title);
    function add(label: string, path: string) {
      const link = doc.createElement('a');
      link.textContent = label;
      link.href = import.meta.env.BASE_URL + path;
      link.target = '_blank';
      link.rel = 'noopener';
      page.append(readingSpace(doc), link);
    }
    if (here) {
      const marker = doc.createElement('span');
      marker.textContent = address.code;
      // Keep the separator in the heading's text node. A standalone
      // whitespace node between grid items disappears from Firefox's tree.
      title.textContent += ' ';
      title.append(marker);
    }
    for (const [label, path] of guideDestinations(address, here)) add(label, path);
    const lookup = doc.createElement('p');
    const code = doc.createElement('strong');
    code.textContent = address.heading;
    lookup.append('In the FAQ, find “', code, here ? '” for this room.' : '”.');
    page.append(readingSpace(doc), lookup);
    return page;
  }

  // The title always starts at the first room, even with a later save.
  const starts = [roomAddress('spec001:R01')!, roomAddress('spec002:C01')!, roomAddress('spec007:W01')!];
  function setRoom(id: string | null) {
    const room = id ? roomAddress(id) : undefined;
    const otherBooks = starts.filter(start => start.volume !== room?.volume).map(start => leaf(start, false));
    element.replaceChildren(note);
    if (!room) {
      element.append(...otherBooks);
    } else {
      const others = doc.createElement('details');
      const label = doc.createElement('summary');
      label.textContent = 'Other field guides';
      others.append(label, ...otherBooks);
      element.append(leaf(room, true), others);
    }
  }
  setRoom(initialRoom);
  return { element, setRoom };
}

/** A native notebook makes the frame behind it inert. Open a second native
 * dialog within the binding so the live editor and its return target stay put. */
export function notebookGuides(notebook: HTMLDialogElement, roomId: string) {
  const doc = notebook.ownerDocument;
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = 'Guides';
  button.setAttribute('aria-haspopup', 'dialog');
  button.onclick = () => {
    const dialog = doc.createElement('dialog');
    dialog.setAttribute('aria-label', 'Player guides');
    const bar = doc.createElement('div');
    bar.className = 'nq-window-bar';
    const heading = doc.createElement('h2');
    heading.textContent = 'Player guides';
    const close = doc.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.setAttribute('aria-label', 'Close Player guides');
    close.onclick = () => dialog.close();
    bar.append(heading, close);
    dialog.append(bar, createGuideLinks(doc, roomId).element);
    dialog.addEventListener('keydown', event => {
      event.stopPropagation();
      containWindowTab(event, dialog);
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    notebook.append(dialog);
    button.focus({ preventScroll: true });
    dialog.showModal();
  };
  return button;
}
