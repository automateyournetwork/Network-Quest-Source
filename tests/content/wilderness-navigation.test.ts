// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import atlas from '../../content/spec007/map.json';
import * as lookup from '../../src/manual/room-address';
import { guideDestinations } from '../../src/ui/guide-links';
import { index, pathfinder, volumes, volumesTitle } from '../../src/manual/reference';
import { fieldBench } from '../../src/manual/wilderness/bench';
import { chapters as castChapters } from '../../src/manual/wilderness/cast';
import { chapters as manuscript } from '../../src/manual/wilderness/manuscript';
import { atlasTitle, bookmarks, chapters, contents, firstRoom, places, roomAddress, roomAtHash } from '../../src/manual/wilderness/navigation';
import { chapters as written, contents as printedContents, references } from '../../src/manual/wilderness/reference';
import { chaptersAbout, roadsFrom } from '../../src/manual/wilderness/room-finder';
import { walkthroughs } from '../../src/manual/wilderness/walkthrough';

const page = readFileSync('manual/wilderness/index.html', 'utf8');
const ids = ['title', 'volumes', ...contents.map(([id]) => id)];
const base = 'https://guide.invalid/nested/game/';

/** Every link address written in a chapter's text. */
function hrefs(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(hrefs);
  if (!value || typeof value !== 'object') return [];
  return [...'href' in value && typeof value.href === 'string' ? [value.href] : [], ...Object.values(value).flatMap(hrefs)];
}

describe('Volume III navigation and bookmarks', () => {
  it('binds every written chapter once, with the bench after fieldcraft and the walkthroughs before the map key', () => {
    const bound = chapters.map(chapter => chapter === 'atlas' ? 'atlas' : chapter.id);
    expect(bound).toEqual(ids.slice(1));
    expect(new Set(bound).size).toBe(bound.length);
    // Nothing the authors wrote is lost or moved relative to its neighbours.
    const walks = walkthroughs.map(walk => walk.id);
    const cast = castChapters.map(chapter => chapter.id);
    expect(bound.filter(id => id !== 'atlas' && id !== 'bench' && !walks.includes(id) && !cast.includes(id))).toEqual(written.map(chapter => chapter.id));
    expect(walks.length).toBeGreaterThan(0);
    expect(bound.slice(bound.indexOf('saving') + 1, bound.indexOf('map-key'))).toEqual([...walks, ...cast]);
    expect(bound.slice(0, 5)).toEqual(['volumes', 'first-steps', 'origins', 'controls', 'atlas']);
    expect(bound.slice(5, 8)).toEqual(['fieldcraft', 'bench', 'roads']);
    expect(contents.find(([id]) => id === 'atlas')).toEqual(['atlas', atlasTitle]);
  });

  it('keeps the contents page and the earlier volumes’ shelf equal to the bound order', () => {
    expect(pathfinder).toEqual(contents);
    expect(printedContents).toEqual(contents);
    expect(Object.keys(index)).toEqual(['underworld', 'iron-city']);
  });

  it('files each printed ID under one chapter, clear of the reader’s own IDs', () => {
    const bodies = [...references, ...manuscript, fieldBench, ...walkthroughs, ...castChapters];
    const printed = bodies.flatMap(({ body }) => [...JSON.stringify(body).matchAll(/"id":"([^"]+)"/g)].map(match => match[1]!));
    expect(new Set(printed).size).toBe(printed.length);
    expect([...places.keys()].sort()).toEqual([...printed].sort());
    for (const [place, chapter] of places) {
      expect(place).toMatch(/^[\w/-]+$/);
      expect(ids, place).toContain(chapter);
      expect(ids, place).not.toContain(place);
      expect(bookmarks.chapterOf(place)).toBe(chapter);
    }
    const taken = [...page.matchAll(/ id="([^"]+)"/g)].map(match => match[1]!);
    for (const id of taken) expect(places.has(id), id).toBe(false);
    // The title spread gives up its ID when the reader starts.
    for (const id of taken) if (id !== 'title') expect(ids, id).not.toContain(id);
    for (const [place, chapter] of [['map-key/gates', 'map-key'], ['glossary/W05', 'glossary'], ['volumes/answers', 'volumes'], ['names/tickets', 'names']]) {
      expect(places.get(place!)).toBe(chapter);
    }
    for (const bad of ['', 'glossary/W25', 'glossary/', 'map-key/gates/', 'walk-X9', 'constructor']) expect(bookmarks.chapterOf(bad), bad).toBeUndefined();
  });

  it('resolves all 24 rooms to their planned address and one FAQ heading', () => {
    const lines = readFileSync('public/guides/wilderness/faq.txt', 'ascii').split('\n');
    expect(atlas.rooms).toHaveLength(24);
    for (const { id } of atlas.rooms) {
      const code = id.split(':')[1]!, address = roomAddress(id)!;
      expect(address).toMatchObject({ code, hash: '#atlas/' + code, url: 'manual/wilderness/#atlas/' + code });
      expect(roomAtHash(address.hash)).toBe(id);
      expect(lines.filter(line => line.startsWith(address.heading + ' '))).toHaveLength(1);
      // Same hash, other volumes: never a room there.
      for (const volume of ['underworld', 'iron-city'] as const) expect(lookup.roomAtHash(address.hash, volume)).toBeUndefined();
    }
    expect(roomAddress(firstRoom)?.code).toBe('W01');
    for (const bad of ['', '#atlas', '#atlas/', '#atlas/W00', '#atlas/W25', '#atlas/w05', '#atlas/W5', '#atlas/W05/', '#atlas/C04', '#atlas/R04', '#atlas/%5705', '#atlas/spec007:W05']) {
      expect(roomAtHash(bad), bad).toBeUndefined();
    }
  });

  it('shares every bookmark with the in-game guide without importing a reader into the game', () => {
    expect(Object.keys(lookup.books)).toEqual(['underworld', 'iron-city', 'wilderness']);
    for (const { id } of atlas.rooms) {
      const address = lookup.roomAddress(id)!;
      expect(address).toEqual(roomAddress(id));
      expect(lookup.roomAtHash(address.hash, 'wilderness')).toBe(id);
      for (const here of [true, false]) {
        const links = guideDestinations(address, here);
        expect(links[here ? 0 : 1]?.[1]).toBe(address.url);
        expect(links.map(([, path]) => path)).toContain(address.faq);
        expect(links.map(([, path]) => path)).toContain(lookup.books.wilderness.sheet);
        expect(links.map(([, path]) => path)).toContain(lookup.books.wilderness.worksheets);
      }
    }
    for (const id of ['W01', 'spec001:W01', 'spec002:W01', 'spec007:W25', 'spec007:W1', 'spec007:W00', 'spec007:W01\n'])
      expect(lookup.roomAddress(id), id).toBeUndefined();
    for (const id of ['spec001:R01', 'spec002:C01']) expect(roomAddress(id), id).toBeUndefined();
  });

  it('gives each room card its roads and every chapter that points to it', () => {
    let ends = 0;
    for (const { id } of atlas.rooms) {
      const roads = roadsFrom(id);
      ends += roads.length;
      for (const next of roads) expect(roadsFrom(next)).toContain(id);
      const code = id.split(':')[1]!;
      expect(chaptersAbout(id).map(chapter => chapter.id), code)
        .toEqual(manuscript.filter(chapter => hrefs(chapter.body).includes('#atlas/' + code)).map(chapter => chapter.id));
      expect(chaptersAbout(id).length, code).toBeGreaterThan(0);
    }
    expect(ends).toBe(2 * atlas.edges.length);
  });

  it('writes every link as a relative address that some volume can open', () => {
    const own = [...new Set([...references, ...manuscript, fieldBench, ...walkthroughs, ...castChapters].flatMap(({ body }) => hrefs(body)))];
    const fixed = [...page.matchAll(/ href="([^"]+)"/g)].map(match => match[1]!).filter(href => !href.startsWith('/src/'));
    for (const href of [...own, ...fixed]) {
      if (href.startsWith('https://')) continue;
      expect(href).not.toMatch(/^\//);
      const url = new URL(href, base + 'manual/wilderness/');
      expect(url.href.startsWith(base), href).toBe(true);
      const file = url.href.slice(base.length).split('#')[0]!, id = url.hash.slice(1);
      if (file === 'manual/wilderness/') {
        expect(ids.includes(id) || places.has(id) || !!roomAtHash(url.hash) || id === 'book', href).toBe(true);
      } else if (file === 'manual/' || file === 'manual/iron-city/') {
        const volume = file === 'manual/' ? 'underworld' as const : 'iron-city' as const;
        const known = ['', 'title', 'volumes', ...index[volume].map(([id]) => id)];
        expect(known.includes(id) || !!lookup.roomAtHash(url.hash, volume), href).toBe(true);
      } else if (file) expect(() => readFileSync('public/' + file), href).not.toThrow();
    }
  });

  it('binds the ordinary game and all three guides without a draft flag', async () => {
    expect(volumesTitle).toBe('Three field guides');
    for (const earlier of ['underworld', 'iron-city'] as const) expect(volumes(earlier).title).toBe(volumesTitle);
    expect(page).toContain('Campaign data 3.0.0');
    expect(page).not.toMatch(/local draft|not published/i);
    const release = readFileSync('vite.config.ts', 'utf8');
    expect(release).not.toContain('VITE_WILDERNESS_GUIDE');
    const config = (await import('../../vite.config')).default;
    expect(config.build?.rolldownOptions?.input).toEqual({
      index: expect.stringMatching(/\/index\.html$/),
      manual: expect.stringMatching(/\/manual\/index\.html$/),
      ironCityGuide: expect.stringMatching(/\/manual\/iron-city\/index\.html$/),
      wildernessGuide: expect.stringMatching(/\/manual\/wilderness\/index\.html$/),
    });
    expect(lookup.books['iron-city'].sheet).toBe('guides/combined/iron-city-field-sheet.pdf');
  });
});
