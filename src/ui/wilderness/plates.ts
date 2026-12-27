// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { parseIpv4Prefix } from '../../domain/network/ipv4.ts';
import type { GuestContext } from '../../app/wilderness/guest-room.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import type { WildernessAccord } from '../../state/wilderness/campaign-types.ts';
import { appendAddressText } from './address-groups.ts';
import './plates.css';

type Point = readonly [number, number];
/** Positions run from 0 to 100 across and down the square picture. */
export type Shape =
  | { readonly kind: 'arrow' | 'line'; readonly points: readonly Point[]; readonly dashed?: boolean }
  | { readonly kind: 'block'; readonly prefix: string; readonly within: string; readonly dashed?: boolean };
export interface Plate {
  readonly id: string;
  readonly deck: string;
  readonly case: string;
  /** The proof that settles this case. Before it, nothing is shown or fetched. */
  readonly needs: string;
  /** Words in the title of the room window that reviews the case. */
  readonly window: string;
  /** The reading to follow in that window. Without a match the plate goes last. */
  readonly after?: string;
  /** The example's source branch, independent of the player's signature. */
  readonly exampleAccord?: WildernessAccord['option'];
  readonly title: string;
  readonly lead: string;
  /** Paths into the locked deck. A script copies `values` from them, never a hand. */
  readonly from: Readonly<Record<string, string>>;
  readonly values: Readonly<Record<string, string | number>>;
  /** In reading order. Each may put its number and a short tag on the picture. */
  readonly notes: readonly { readonly text: string; readonly tags?: readonly { readonly at: Point; readonly text?: string }[] }[];
  readonly shapes: readonly Shape[];
}

// Each later part adds one file. Nothing else changes.
const parts = import.meta.glob<readonly Plate[]>('./plates-?.json', { eager: true, import: 'default' });
export const plates = Object.values(parts).flat();
export const platePicture = (id: string) => 'assets/spec007/images/illustrations/' + id + '.webp';

/** `{key}` is a locked value as written. `{key:n}` groups a large number. */
export function fill(plate: Plate, text: string) {
  return text.replace(/\{(\w+)(:n)?\}/g, (_, key: string, grouped?: string) => {
    const value = plate.values[key];
    if (value === undefined) throw Error(plate.id + ' has no value ' + key);
    return grouped ? Number(value).toLocaleString('en-US') : String(value);
  });
}

/** Halve the square once for each extra bit, across and then down, so equal
 * areas hold equal numbers of addresses. Returns x, y, width and height. */
export function plot(prefix: string, within: string): readonly [number, number, number, number] {
  const block = parseIpv4Prefix(prefix), parent = parseIpv4Prefix(within);
  if (block.outcome !== 'accepted' || parent.outcome !== 'accepted'
    || block.first < parent.first || block.last > parent.last) throw Error(prefix + ' is outside ' + within);
  let x = 0, y = 0, width = 100, height = 100, rest = block.first - parent.first, size = parent.last - parent.first + 1;
  for (let bit = parent.length; bit < block.length; bit++) {
    size /= 2;
    const second = rest >= size;
    if (second) rest -= size;
    if ((bit - parent.length) % 2) { height /= 2; if (second) y += height; }
    else { width /= 2; if (second) x += width; }
  }
  return [x, y, width, height];
}

function drawing(doc: Document, plate: Plate) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  for (const shape of plate.shapes) {
    let d: string;
    if (shape.kind === 'block') {
      const [x, y, w, h] = plot(fill(plate, shape.prefix), fill(plate, shape.within));
      d = `M${x + .6} ${y + .6}h${w - 1.2}v${h - 1.2}h${1.2 - w}z`;
    } else {
      d = 'M' + shape.points.map(p => p.join(' ')).join('L');
      if (shape.kind === 'arrow') {
        const [[ax, ay], [x, y]] = shape.points.slice(-2) as [Point, Point];
        const turn = Math.atan2(y - ay, x - ax);
        const wing = (side: number) => [x - 4 * Math.cos(turn + side), y - 4 * Math.sin(turn + side)].map(n => n.toFixed(2)).join(' ');
        d += `M${wing(.6)}L${x} ${y}L${wing(-.6)}`;
      }
    }
    // A dark line beneath the bright one keeps it clear on any painting.
    for (const style of ['nq-plate-under', 'nq-plate-line']) {
      const path = doc.createElementNS(ns, 'path');
      path.setAttribute('class', style);
      path.setAttribute('d', d);
      if (shape.dashed && style === 'nq-plate-line') path.dataset['dashed'] = '';
      svg.append(path);
    }
  }
  return svg;
}

/** The picture is scenery. The list beside it states the whole case as text,
 * so a screen reader hears that alone, and a missing file loses no fact. */
export function plateFigure(doc: Document, plate: Plate, signed?: WildernessAccord['option']) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, style = '') => {
    const node = doc.createElement(tag);
    if (style) node.className = style;
    return node;
  };
  const figure = make('section', 'nq-plate'), body = make('div', 'nq-plate-body');
  const heading = make('h3'), lead = make('p'), view = make('div', 'nq-plate-view'), list = make('ol');
  figure.dataset['plate'] = plate.id;
  figure.setAttribute('aria-label', plate.title);
  const example = make('span', 'nq-plate-example');
  example.textContent = plate.exampleAccord && signed
    ? 'You signed the ' + signed + ' Accord.'
    : 'Worked example';
  heading.textContent = plate.title;
  appendAddressText(lead, fill(plate, plate.lead));
  view.setAttribute('aria-hidden', 'true');
  const img = make('img');
  img.alt = '';
  img.width = img.height = 768;
  img.decoding = 'async';
  img.draggable = false;
  img.onerror = () => img.remove();
  img.src = import.meta.env.BASE_URL + platePicture(plate.id);
  view.append(img, drawing(doc, plate));
  for (const [i, note] of plate.notes.entries()) {
    const line = make('li');
    appendAddressText(line, fill(plate, note.text), 'nq-plate-address');
    list.append(line);
    for (const { at: [x, y], text } of note.tags ?? []) {
      const tag = make('span', 'nq-plate-tag'), number = make('b');
      number.textContent = String(i + 1);
      tag.style.left = x + '%';
      tag.style.top = y + '%';
      tag.append(number);
      if (text) {
        const words = make('span');
        words.textContent = fill(plate, text);
        tag.append(words);
      }
      view.append(tag);
    }
  }
  body.append(view, list);
  figure.append(example, heading, lead, body);
  return figure;
}

/** Give a room's own review window its plate, once the room has settled that case. */
export function withPlates(ctx: GuestContext, field: FieldworkHost, roomId: string): GuestContext {
  const own = plates.filter(plate => 'spec007:' + plate.case.replace(/^N(W\d\d)\..*/, '$1') === roomId);
  if (!own.length) return ctx;
  return { ...ctx, open(title, contents, ...rest) {
    const segment = field.current()?.episodes.spec007.activeRun?.activeSegment, proofs = segment?.proofs ?? {};
    // O24 is the signature on the verdict, not a stored proof.
    const settled = (needs: string) => Object.hasOwn(proofs, needs) || needs === 'spec007:O24' && !!segment?.choices['spec007:EW-B2'];
    for (const plate of own) {
      if (!title.includes(plate.window) || !settled(plate.needs)) continue;
      const figure = plateFigure(ctx.doc, plate, segment?.choices?.['spec007:EW-B1']?.option);
      const reading = plate.after && contents.querySelector(plate.after);
      if (reading) reading.after(figure);
      else contents.append(figure);
    }
    ctx.open(title, contents, ...rest);
  } };
}
