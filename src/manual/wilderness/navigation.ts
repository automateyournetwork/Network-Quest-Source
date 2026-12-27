// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import { books, roomAddress as lookup, roomAtHash as atHash } from '../room-address';
import type { ManualChapter } from '../chapters';
import type { Bookmarks } from '../reader';
import { fieldBench } from './bench';
import { chapters as cast } from './cast';
import { chapters as manuscript } from './manuscript';
import { references } from './reference';
import { walkthroughs } from './walkthrough';

// Use the very same bookmarks as the title, Game, Guides and Notebook.
export const book = books.wilderness;
export const atlasTitle = 'The Illustrated Wilderness Atlas';
export const firstRoom = 'spec007:W01';

export function roomAddress(id: string) {
  const address = lookup(id);
  return address?.volume === 'wilderness' ? address : undefined;
}

export const roomAtHash = (hash: string) => atHash(hash, 'wilderness');

type Writing = ManualChapter & { readonly body: readonly object[] };
const [volumes, ...back] = references;
if (volumes?.id !== 'volumes') throw Error('Volume III must open with its contents.');
const opening = manuscript.findIndex(chapter => chapter.id === 'controls') + 1;
const field = manuscript.findIndex(chapter => chapter.id === 'fieldcraft') + 1;

/** The whole volume in reading order. The reader binds its atlas at 'atlas'. */
export const chapters: readonly (ManualChapter | 'atlas')[] = [
  volumes, ...manuscript.slice(0, opening), 'atlas', ...manuscript.slice(opening, field), fieldBench,
  ...manuscript.slice(field), ...walkthroughs, ...cast, ...back,
];

export const contents: readonly (readonly [id: string, title: string])[] = chapters
  .filter(page => page !== volumes)
  .map(page => page === 'atlas' ? ['atlas', atlasTitle] : [page.id, page.title]);

/** Every ID printed inside a chapter: headings, step lists, entries and shelves. */
function printed(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(printed);
  if (!value || typeof value !== 'object') return [];
  const id = 'id' in value && typeof value.id === 'string' ? [value.id] : [];
  return [...id, ...Object.values(value).flatMap(printed)];
}

/** Bookmarks such as glossary/W05 and walk-X1-steps, with the chapter that holds each. */
export const places: ReadonlyMap<string, string> = new Map([...references, ...manuscript, fieldBench, ...walkthroughs, ...cast]
  .flatMap((page: Writing) => printed(page.body).map(id => [id, page.id] as const)));

export const bookmarks: Bookmarks = {
  atlasTitle, roomAddress, roomAtHash,
  chapterOf: place => places.get(place),
};
