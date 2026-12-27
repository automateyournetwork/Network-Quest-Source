// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The cast pages take their names, roles, limits and rooms from the game's own
// files. These checks fail if a page, a picture or a name drifts from them.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import atlas from '../../content/spec007/map.json';
import production from '../../content/spec007/production.json';
import pictures from '../../src/manual/wilderness/cast-pictures.json';
import { cast, castChapter, chapters, companionChapter, companions, helps, pages, plainer, type CastPage } from '../../src/manual/wilderness/cast';
import { chapters as manuscript } from '../../src/manual/wilderness/manuscript';
import { companions as party } from '../../src/manual/wilderness/reference';
import { walkthroughs } from '../../src/manual/wilderness/walkthrough';
import { index } from '../../src/manual/reference';
import { roomAtHash } from '../../src/manual/room-address';
import { createWildernessParty } from '../../src/state/wilderness/party';
import { game } from '../app/wilderness/road-campaign';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types';

type Receipt = { id: string; characterId: string; title: string; runtime: string;
  export: { path: string; sha256: string; bytes: number } };
const read = (path: string) => readFileSync(path);
const parts = [1, 2, 3, 4, 5].map(n => JSON.parse(read(`assets-src/spec007/images/portraits.part-${n}.json`).toString()) as
  { assets: Receipt[]; additional: Receipt[] });
const portraitReceipts = parts.flatMap(part => part.assets);
const variantReceipts = parts.flatMap(part => part.additional);
const runtime = (n: number) => JSON.parse(read(`src/presentation/wilderness/portraits-${n}.json`).toString()) as
  { id: string; name: string; form?: string; names?: string[]; rooms: string[]; path: string }[];
const faces = [1, 2, 3, 4, 5].flatMap(runtime);
const maximum: WildernessSnapshot = JSON.parse(read('specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json').toString());
const characters = new Map(production.characters.map(row => [row.id, row]));
const everything = (page: CastPage) => [page.name, page.role, page.limit, page.party ?? '', page.joins?.help ?? '',
  ...[page.picture, ...page.variants].flatMap(shot => [shot.form, shot.alt, shot.source?.label ?? ''])].join('\n');

describe('Volume III · companion and cast pages', () => {
  it('matches every character, including residents without a new portrait', () => {
    expect(portraitReceipts).toHaveLength(75);
    expect(variantReceipts).toHaveLength(6);
    expect(companions.map(page => page.characterId)).toEqual(production.companions.map(row => row.characterId));
    expect(companions).toHaveLength(8);
    expect(cast).toHaveLength(84);
    expect(pages).toHaveLength(92);
    expect(pages.map(page => page.characterId).sort()).toEqual(production.characters.map(row => row.id).sort());
    expect(new Set(pages.map(page => page.characterId)).size).toBe(pages.length);
    expect(new Set(pages.map(page => page.slug)).size).toBe(pages.length);
    expect(companions.filter(page => page.picture.source).map(page => page.name).sort()).toEqual(['Photon the Firefly', 'The ARP Seal']);
    for (const page of pages) {
      const row = characters.get(page.characterId)!;
      expect('spec007:COMPENDIUM-' + page.slug).toBe(row.compendiumId);
      expect(page.rooms.map(room => 'spec007:' + room)).toEqual(row.roomIds);
    }
  });

  it('shows every portrait and every variant once, and the files are the ones in the receipts', () => {
    const shown = pages.flatMap(page => [page.picture, ...page.variants]).filter(shot => !shot.source);
    expect(shown.map(shot => shot.assetId).sort()).toEqual([...portraitReceipts, ...variantReceipts].map(row => row.id).sort());
    const byId = new Map([...portraitReceipts, ...variantReceipts].map(row => [row.id, row]));
    for (const shot of shown) {
      const receipt = byId.get(shot.assetId)!;
      expect(shot.src).toBe('../../' + receipt.runtime);
      const file = 'public/' + receipt.runtime;
      expect(existsSync(file), file).toBe(true);
      expect(createHash('sha256').update(read(file)).digest('hex'), file).toBe(receipt.export.sha256);
    }
    for (const page of pages) {
      for (const shot of page.variants) {
        expect(byId.get(shot.assetId)!.characterId, shot.assetId).toBe(page.characterId);
        expect(shot.form, shot.assetId).not.toBe('');
      }
      if (!page.picture.source) expect(byId.get(page.picture.assetId)!.characterId).toBe(page.characterId);
    }
    expect(production.variants.map(row => row.id).sort()).toEqual(variantReceipts.map(row => row.id).sort());
    expect(production.variants).toHaveLength(6);
  });

  it('uses all seven returning portraits and their own earlier book', () => {
    const shared = (JSON.parse(read('assets-src/spec007/inventory.json').toString()) as {
      shared: { id: string; characterId: string; class: string; export: { path: string; sha256: string } }[]
    }).shared.filter(row => row.class === 'portrait');
    expect(shared).toHaveLength(7);
    expect(Object.keys(pictures.returning).sort()).toEqual(shared.map(row => row.characterId).sort());
    for (const row of shared) {
      const { picture } = pages.find(page => page.characterId === row.characterId)!;
      expect(picture.assetId).toBe(row.id);
      expect(picture.src).toBe(row.export.path.replace('public/', '../../'));
      expect(picture.source?.href.startsWith(row.id.startsWith('spec001:') ? '../#' : '../iron-city/#')).toBe(true);
      expect(createHash('sha256').update(read(row.export.path)).digest('hex')).toBe(row.export.sha256);
    }
  });

  it('shows ten distinct speaking props from their own room plates and links back to the Atlas', () => {
    const plates = JSON.parse(read('assets-src/spec007/guides/plates.json').toString()) as {
      rooms: Record<string, { exports: Record<string, string> }>
    };
    const details = pages.filter(page => page.picture.detail);
    expect(details).toHaveLength(10);
    expect(Object.keys(pictures.details).sort()).toEqual(details.map(page => page.picture.assetId).sort());
    const windows = new Set<string>();
    for (const { characterId, picture, rooms: [code] } of details) {
      expect(picture.assetId).toBe(characters.get(characterId)!.speakingPropId);
      const site = production.rooms.find(row => row.id === 'spec007:' + code)!;
      const prop = site.props.find(p => p.id === picture.assetId)!;
      expect(picture.source).toEqual({ href: '#atlas/' + code, label: prop.name + ' · ' + code });
      const path = 'public/guides/wilderness/' + code + '-plate.webp';
      expect(picture.src).toBe(path.replace('public/', '../../'));
      expect(createHash('sha256').update(read(path)).digest('hex')).toBe(plates.rooms[code!]!.exports[path]);
      const { left, top, side } = picture.detail!;
      expect(left >= 0 && top >= 0 && side > 0 && left + side <= 1280 && top + side <= 720).toBe(true);
      windows.add([code, left, top, side].join('/'));
    }
    expect(windows.size).toBe(details.length);
  });

  it('uses the same spelling of every name as the game', () => {
    for (const page of pages) {
      expect(page.name, page.slug).toBe(characters.get(page.characterId)!.name);
      const own = faces.filter(face => face.id === page.picture.assetId);
      if (!page.picture.source) {
        expect(own, page.slug).toHaveLength(1);
        expect(own[0]!.name, page.slug).toBe(page.name);
      }
      for (const shot of page.variants) {
        const face = faces.filter(row => row.id === shot.assetId);
        expect(face, shot.assetId).toHaveLength(1);
        expect(face[0]!.name, shot.assetId).toBe(page.name);
        expect(face[0]!.form, shot.assetId).toBe(shot.form);
        expect(shot.rooms, shot.assetId).toEqual(face[0]!.rooms);
      }
      if (!page.picture.source) expect(page.rooms, page.slug).toEqual(own[0]!.rooms);
    }
    // The Party list may print a shorter name. Both must be the game's own.
    const roster = createWildernessParty(game(maximum)).roster()!.filter(member => member.meet);
    expect(companions.map(page => [page.party ?? page.name, page.joins!.meet, page.joins!.at]).sort())
      .toEqual([...party].map(([name, meet, joins]) => [name, meet, joins]).sort());
    expect(companions.map(page => [page.party ?? page.name, page.joins!.meet, page.joins!.at]).sort())
      .toEqual(roster.map(member => [member.name, member.meet, member.available]).sort());
    for (const page of pages) for (const code of page.rooms) {
      expect(atlas.rooms.some(room => room.id === 'spec007:' + code), page.slug + ' ' + code).toBe(true);
    }
  });

  it('gives every character a role, a limitation, a room and a picture text, and lists each override', () => {
    for (const page of pages) {
      expect(page.role.trim().length, page.slug).toBeGreaterThan(20);
      expect(page.limit.trim().length, page.slug).toBeGreaterThan(20);
      expect(page.rooms.length, page.slug).toBeGreaterThan(0);
      for (const shot of [page.picture, ...page.variants]) {
        expect(shot.alt.length, shot.assetId).toBeGreaterThan(60);
        expect(shot.alt, shot.assetId).toMatch(/[.]$/);
        expect(shot.alt, shot.assetId).not.toMatch(/^(an? )?(image|picture|portrait|photo)\b/i);
        expect(shot.alt, shot.assetId).not.toMatch(/\b(TODO|TBD|placeholder|alt text)\b/i);
      }
      if (page.kind === 'companion') expect(page.joins!.help.length, page.slug).toBeGreaterThan(20);
    }
    // One text for each of the 81 pictures, and nothing left over.
    expect(Object.keys(pictures.alt).sort()).toEqual([...portraitReceipts, ...variantReceipts]
      .map(row => row.id.replace(/^spec007:(PORTRAIT|VARIANT)-/, '')).sort());
    // Only the listed characters differ from the game's wording, and none keeps the line it replaced.
    const changed = pages.filter(page => {
      const row = characters.get(page.characterId)!;
      return page.role !== row.role || page.limit !== row.limit;
    }).map(page => page.slug);
    expect(changed.sort()).toEqual(Object.keys(plainer).sort());
    for (const [slug, swap] of Object.entries(plainer)) {
      const page = pages.find(row => row.slug === slug)!;
      const row = characters.get(page.characterId)!;
      if (swap.role) { expect(swap.role).not.toBe(row.role); expect(page.role).toBe(swap.role); }
      if (swap.limit) { expect(swap.limit).not.toBe(row.limit); expect(page.limit).toBe(swap.limit); }
    }
    expect(Object.keys(plainer)).toHaveLength(15);
    // The eight companion notes are the book's own, and none keeps the game's imperative note.
    expect(Object.keys(helps).sort()).toEqual(production.companions.map(row => row.characterId).sort());
    for (const row of production.companions) {
      expect(helps[row.characterId], row.characterId).not.toBe(row.help);
      expect(companions.find(page => page.characterId === row.characterId)!.joins!.help).toBe(helps[row.characterId]);
    }
  });

  it('does not print the briefs, the solving steps or the lines that name a room’s answer', () => {
    const text = pages.map(everything).join('\n');
    for (const row of production.characters) {
      expect(text, row.name).not.toContain(row.meet);
      expect(text, row.name).not.toContain(row.art);
    }
    const heldBack = ['wrongly accused', 'priority zero', 'VLAN 40', 'configure a relay', 'snooping binding', 'Bad Peer AS',
      'peer AS in OPEN', 'consumes part of the MTU', 'no confidentiality', 'link-local source', 'canonical writing leaves', 'learns its new port',
      'on redemption', 'prior recruit state'];
    for (const phrase of heldBack) expect(text, phrase).not.toContain(phrase);
    for (const page of pages) expect(page.joins?.help ?? '', page.slug).not.toMatch(/\b(answer is|the answer)\b/i);
  });

  it('orders the cast by the room where you first meet each character and binds two chapters', () => {
    const codes = cast.map(page => Number(page.rooms[0]!.slice(1)));
    expect([...codes].sort((a, b) => a - b)).toEqual(codes);
    expect(chapters.map(chapter => chapter.id)).toEqual(['companions', 'cast']);
    expect(chapters).toEqual([companionChapter, castChapter]);
    const taken = new Set([...manuscript, ...walkthroughs].map(chapter => chapter.id));
    for (const { id } of chapters) expect(taken.has(id), id).toBe(false);
    expect(companionChapter.title).toBe('Companions and guides');
    expect(castChapter.title).toBe('The cast of the Wilderness');
  });

  it('prints unique bookmarks and links only to rooms and volumes that exist', () => {
    const printed = chapters.flatMap(({ body }) => [...JSON.stringify(body).matchAll(/"id":"([^"]+)"/g)].map(match => match[1]!));
    expect(new Set(printed).size).toBe(printed.length);
    expect(printed).toHaveLength(companions.length + cast.length + new Set(cast.map(page => page.rooms[0])).size);
    for (const id of printed) expect(id).toMatch(/^(companions|cast)\/[\w-]+$/);
    const hrefs = (value: unknown): string[] => Array.isArray(value) ? value.flatMap(hrefs)
      : value && typeof value === 'object' ? [...'href' in value && typeof value.href === 'string' ? [value.href] : [], ...Object.values(value).flatMap(hrefs)] : [];
    const here = new Set(printed.map(id => '#' + id));
    for (const { body } of chapters) for (const href of hrefs(body)) {
      if (href.startsWith('#atlas/')) expect(atlas.rooms.some(room => room.id === 'spec007:' + href.slice(7)), href).toBe(true);
      else if (href.startsWith('#')) expect(here.has(href) || ['#company', '#cast', '#companions', '#colophon/wilderness'].includes(href), href).toBe(true);
      else if (href.includes('/#atlas/')) expect(roomAtHash(href.slice(href.indexOf('#')), href.startsWith('../iron-city/') ? 'iron-city' : 'underworld')).toBeDefined();
      else if (href.startsWith('../iron-city/#')) expect(index['iron-city'].some(([id]) => id === href.slice(14)), href).toBe(true);
      else if (href.startsWith('../#')) expect(index.underworld.some(([id]) => id === href.slice(4)), href).toBe(true);
      else throw Error('Unexpected address ' + href);
    }
    for (const id of ['company', 'colophon/wilderness']) expect(manuscript.some(chapter => chapter.id === id) || id.includes('/')).toBe(true);
  });

  it('keeps motion, fixed sizes and colour-only meaning out of the style sheet', () => {
    const css = read('src/manual/wilderness/cast.css').toString();
    expect(css).not.toMatch(/\b(animation|transition|@keyframes|autoplay)\b/);
    expect(css).not.toMatch(/overflow(-x)?:\s*(scroll|auto)/);
    expect(css).toMatch(/min-height:\s*44px/);
    expect(css).toMatch(/max-width|width:\s*100%/);
    expect(css).not.toMatch(/\bwidth:\s*\d+px/);
  });
});
