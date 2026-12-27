// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Keep this table data-only. The game can bookmark a page without importing
// a reader, atlas, game state or the other volumes' manuscripts.
import { wildernessGuide } from './edition';

export const books = {
  underworld: { prefix: 'spec001:', url: 'manual/', faq: 'guides/network-quest-faq.txt', sheet: 'guides/titans-field-sheet.pdf' },
  'iron-city': { prefix: 'spec002:', url: 'manual/iron-city/', faq: 'guides/iron-city-faq.txt',
    sheet: wildernessGuide ? 'guides/combined/iron-city-field-sheet.pdf' : 'guides/iron-city-field-sheet.pdf' },
  wilderness: { prefix: 'spec007:', url: 'manual/wilderness/', faq: 'guides/wilderness/faq.txt',
    sheet: 'guides/wilderness/route-ticket.pdf', worksheets: 'guides/wilderness/worksheets.pdf' },
} as const;

export type Volume = keyof typeof books;
export type EarlierVolume = Exclude<Volume, 'wilderness'>;

export function roomAddress(id: string) {
  const volume: Volume = id.startsWith(books.underworld.prefix) ? 'underworld'
    : id.startsWith(books.wilderness.prefix) ? 'wilderness' : 'iron-city';
  const book = books[volume];
  const code = id.slice(book.prefix.length);
  const number = code.slice(1);
  const letter = { underworld: 'R', 'iron-city': 'C', wilderness: 'W' }[volume];
  if (id !== book.prefix + letter + number || !/^[0-9]{2}$/.test(number)
      || Number(number) < 1 || Number(number) > (volume === 'wilderness' ? 24 : 12)) return;
  const hash = '#atlas/' + code;
  // The original FAQ pairs adjacent stops until the last two rooms.
  const first = Number(number) <= 10 && Number(number) % 2 === 0 ? String(Number(number) - 1).padStart(2, '0') : number;
  const heading = volume === 'underworld' ? '[W' + first + '] R' + first
    : (volume === 'iron-city' ? '[IC' : '[EW') + number + '] ' + code;
  return { id, volume, code, hash, url: book.url + hash, faq: book.faq, heading };
}

export function roomAtHash(hash: string, volume: Volume = 'underworld') {
  if (!hash.startsWith('#atlas/')) return;
  return roomAddress(books[volume].prefix + hash.slice('#atlas/'.length))?.id;
}
