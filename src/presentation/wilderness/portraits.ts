// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { publicPaths } from '../../config.ts';
import './portraits.css';

export interface Portrait {
  readonly id: string;
  readonly characterId: string;
  readonly name: string;
  /** Set for another form of the same character, shown only in its rooms. */
  readonly form?: string;
  /** Other names the Party and Voices lists print for the same character. */
  readonly names?: readonly string[];
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly rooms: readonly string[];
  /** By room, the opening words of every printed line this character speaks. */
  readonly lines?: Readonly<Record<string, readonly string[]>>;
}
interface Room {
  readonly doc: Document;
  readonly stage: HTMLElement;
  say(text: string): void;
  open(title: string, contents: HTMLElement, ...rest: never[]): void;
}

// Each production part installs one list. A character without a portrait has
// no entry, and every function below then leaves the page exactly as it was.
const parts = import.meta.glob<readonly Portrait[]>('./portraits-?.json', { eager: true, import: 'default' });
const book = Object.values(parts).flat();
const side = 384;

/** The ordinary portrait, or the form in which this character speaks here. */
export function portraitOf(name: string, room = '') {
  const own = book.filter(p => p.name === name || p.names?.includes(name));
  return own.find(p => p.form && p.lines?.[room]) ?? own.find(p => !p.form);
}
export function speakerOf(room: string, text: string) {
  const line = text.replace(/^\d+ of \d+ · /, '');
  return book.find(p => p.lines?.[room]?.some(start => line.startsWith(start)));
}

/** The name or the line beside it says who this is, so the picture is silent. */
function picture(doc: Document, portrait: Portrait, failed: () => void) {
  const img = doc.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  img.draggable = false;
  img.width = img.height = side;
  img.className = 'nq-face';
  img.dataset['portrait'] = portrait.id;
  img.onload = () => { if (img.naturalWidth !== side || img.naturalHeight !== side) failed(); };
  img.onerror = failed;
  img.src = publicPaths.gameBase + portrait.path;
  return img;
}

/** Set a known character's portrait beside these words. Without one, or when
 * its file fails, the words keep their ordinary layout. */
export function beside(doc: Document, name: string, room: string, ...words: HTMLElement[]) {
  const portrait = portraitOf(name, room);
  if (!portrait) return words;
  const card = doc.createElement('div'), text = doc.createElement('div');
  const plain = () => { img.remove(); card.className = text.className = 'nq-faceless'; };
  const img = picture(doc, portrait, plain);
  card.className = 'nq-speaker';
  text.append(...words);
  card.append(img, text);
  return [card];
}

/** Show who says the caption. The strip keeps its height, so the scene and its
 * signs keep their size. On a wide screen the picture stands beside the strip,
 * on a phone inside it. It covers no control, never cuts the words short, and
 * leaves with its line. */
function caption(doc: Document, stage: HTMLElement, speaker: Portrait) {
  const host = stage.closest<HTMLElement>('.nq-game-stage');
  const strip = host?.querySelector(':scope > .nq-shell-status');
  if (!host || !strip) return;
  const line = strip.querySelector('.nq-guest-line');
  const cut = (box: Element | null) => !!box && box.scrollHeight > box.clientHeight + 1;
  const img = picture(doc, speaker, leave);
  const resized = new ResizeObserver(place), replaced = new MutationObserver(() => {
    if (!host!.contains(line)) leave();
  });
  // A room can place its buttons just after the caption. Look for room again.
  const moved = new MutationObserver(place);
  function leave() {
    resized.disconnect();
    moved.disconnect();
    replaced.disconnect();
    img.remove();
  }
  function place() {
    if (!host!.contains(line)) { leave(); return; }
    const frame = host!.getBoundingClientRect();
    if (frame.width < 600) {
      if (img.parentElement !== strip) strip!.prepend(img);
      if (cut(strip!) || cut(line)) leave();
      return;
    }
    if (img.parentElement !== host) strip!.after(img);
    const words = strip!.getBoundingClientRect(), right = words.left - 8, bottom = frame.bottom - 8;
    const controls = [...host!.querySelectorAll('button')].map(b => b.getBoundingClientRect()).filter(b => b.width);
    const size = [84, 64, 52].find(side => right - side >= frame.left + 4 && !controls.some(b =>
      b.right > right - side - 2 && b.left < right + 2 && b.bottom > bottom - side - 2 && b.top < bottom + 2));
    if (!size) { leave(); return; }
    img.style.inlineSize = size + 'px';
    img.style.left = right - size - frame.left - host!.clientLeft + 'px';
  }
  replaced.observe(strip, { childList: true });
  resized.observe(strip);
  resized.observe(host);
  moved.observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'hidden'] });
  place();
}

/** Follow the spoken lines of one room. The room itself needs no change. */
export function withPortraits<T extends Room>(ctx: T, room: string): T {
  const { doc, stage } = ctx;
  if (!book.some(p => p.lines?.[room])) return ctx;
  function follow(sample: HTMLElement) {
    const card = doc.createElement('div');
    let shown: Portrait | undefined, img: HTMLImageElement | undefined;
    function plain() {
      img?.remove();
      img = undefined;
      card.className = 'nq-faceless';
    }
    function show() {
      const next = speakerOf(room, sample.textContent ?? '');
      if (next === shown) return;
      shown = next;
      plain();
      if (!next) return;
      const face = picture(doc, next, () => { if (img === face) plain(); });
      img = face;
      card.className = 'nq-speaker';
      card.prepend(face);
    }
    sample.replaceWith(card);
    card.append(sample);
    show();
    new MutationObserver(show).observe(sample, { childList: true, subtree: true, characterData: true });
  }
  return {
    ...ctx,
    say(text: string) {
      ctx.say(text);
      const speaker = speakerOf(room, text);
      if (speaker) caption(doc, stage, speaker);
    },
    open(title: string, contents: HTMLElement, ...rest: never[]) {
      for (const sample of contents.querySelectorAll<HTMLElement>('[role=status]')) {
        // Only a conversation can hold a spoken line. Desks keep their reports.
        if (!sample.parentElement?.querySelector(':scope > details')) continue;
        follow(sample);
      }
      for (const line of contents.querySelectorAll<HTMLElement>(':scope > p')) if (speakerOf(room, line.textContent ?? '')) follow(line);
      ctx.open(title, contents, ...rest);
    },
  };
}

/** The Compendium shows who belongs to the current room, by name. */
export function appendFaces(pane: HTMLElement, room: string) {
  const here = book.filter(p => p.rooms.includes(room));
  const local = here.filter(p => p.form || !here.some(q => q.form && q.characterId === p.characterId));
  if (!local.length) return;
  const doc = pane.ownerDocument;
  const heading = doc.createElement('h3'), list = doc.createElement('ul');
  heading.textContent = 'Faces in this tale';
  list.className = 'nq-faces';
  for (const portrait of local) {
    const row = doc.createElement('li'), name = doc.createElement('span');
    name.textContent = portrait.name + (portrait.form ? ' · ' + portrait.form : '');
    const img = picture(doc, portrait, () => img.remove());
    row.append(img, name);
    list.append(row);
  }
  pane.append(heading, list);
}
