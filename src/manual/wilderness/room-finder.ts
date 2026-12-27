// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.
import atlas from '../../../content/spec007/map.json' with { type: 'json' };
import { chapters as manuscript } from './manuscript';
import { roomAddress } from './navigation';

export const place = (id: string) => {
  const room = atlas.rooms.find(entry => entry.id === id)!;
  return roomAddress(id)!.code + ' · ' + room.name;
};
/** Chapters that send the reader to this room, in reading order. */
export const chaptersAbout = (id: string) => {
  const hash = JSON.stringify(roomAddress(id)!.hash);
  return manuscript.filter(chapter => JSON.stringify(chapter.body).includes(hash));
};
export const roadsFrom = (id: string) => atlas.edges
  .flatMap(({ from, to }) => from === id ? [to] : to === id ? [from] : []).sort();
