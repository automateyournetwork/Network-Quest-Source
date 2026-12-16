// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Complete bookmarks are relative to the game base. Neither book needs
// the other book's world data, and the game need not load either reader.
export type Volume = 'underworld' | 'iron-city';

export const books = {
  underworld: { prefix: 'spec001:', url: 'manual/', faq: 'guides/network-quest-faq.txt', sheet: 'guides/titans-field-sheet.pdf' },
  'iron-city': { prefix: 'spec002:', url: 'manual/iron-city/', faq: 'guides/iron-city-faq.txt', sheet: 'guides/iron-city-field-sheet.pdf' },
} as const;

export function roomAddress(id: string) {
  const volume: Volume = id.startsWith(books.underworld.prefix) ? 'underworld' : 'iron-city';
  const book = books[volume];
  const code = id.slice(book.prefix.length);
  const number = code.slice(1);
  if (id !== book.prefix + (volume === 'underworld' ? 'R' : 'C') + number
      || !/^(?:0[1-9]|1[0-2])$/.test(number)) return;
  const hash = '#atlas/' + code;
  // The original FAQ pairs adjacent stops until the last two rooms.
  const first = Number(number) <= 10 && Number(number) % 2 === 0 ? String(Number(number) - 1).padStart(2, '0') : number;
  const heading = volume === 'underworld' ? '[W' + first + '] R' + first : '[IC' + number + '] ' + code;
  return { id, volume, code, hash, url: book.url + hash, faq: book.faq, heading };
}

export function roomAtHash(hash: string, volume: Volume = 'underworld') {
  if (!hash.startsWith('#atlas/')) return;
  return roomAddress(books[volume].prefix + hash.slice('#atlas/'.length))?.id;
}
