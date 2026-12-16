// Copyright 2026 John Capobianco and Network Quest contributors.
// Code: Apache-2.0. Original writing: CC BY 4.0.
import { books, roomAddress } from '../manual/room-address';
import { containWindowTab } from './accessibility';

type Address = NonNullable<ReturnType<typeof roomAddress>>;

export function createGuideLinks(doc: Document, initialRoom: string | null = null) {
  const element = doc.createElement('nav');
  element.className = 'nq-guide-links';
  element.setAttribute('aria-label', 'Guide links');
  const note = doc.createElement('p');
  note.textContent = 'Links open in a new tab. Return here to keep playing.';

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
    const book = books[address.volume];
    const city = address.volume === 'iron-city';
    const page = doc.createElement('section');
    page.dataset['volume'] = address.volume;
    const title = doc.createElement(here ? 'h3' : 'h2');
    title.textContent = city ? 'Volume II · The Iron City' : 'Volume I · The Underworld';
    page.append(title);
    function add(label: string, path: string) {
      const link = doc.createElement('a');
      link.textContent = label;
      link.href = import.meta.env.BASE_URL + path;
      link.target = '_blank';
      link.rel = 'noopener';
      page.append(link);
    }
    if (here) {
      const marker = doc.createElement('span');
      marker.textContent = address.code;
      title.append(marker);
      add('Open this room in the field guide', address.url);
    }
    add(city && !here ? 'Iron City field guide' : 'Field guide & maps', book.url);
    if (!city) {
      add('Access & saving', 'manual/#access');
      add('Canopy and Layers 3–7', 'manual/#dispatches');
    }
    if (here) add((city ? 'Switchmaster’s' : 'Titan’s') + ' foldout field sheet (PDF)', book.sheet);
    else add('Atlas · ' + address.code, address.url);
    add(city && !here ? 'Iron City FAQ (spoilers)' : 'ASCII walkthrough (spoilers)', address.faq);
    const lookup = doc.createElement('p');
    const code = doc.createElement('strong');
    code.textContent = address.heading;
    lookup.append('In the FAQ, find “', code, here ? '” for this room.' : '”.');
    page.append(lookup);
    return page;
  }

  // Before Continue there is no active room. Show the published starting
  // pages even if an account has a later save, or a previous game just ended.
  function setRoom(id: string | null) {
    const room = id && roomAddress(id);
    if (room) element.replaceChildren(note, leaf(room, true));
    else element.replaceChildren(note, leaf(roomAddress('spec001:R01')!, false), leaf(roomAddress('spec002:C01')!, false));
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
