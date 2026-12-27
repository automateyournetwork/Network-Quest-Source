// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Expected names come from the game, its policy and its content files. Rename
// something in the game and the matching check here fails until the book agrees.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import atlas from '../../content/spec007/map.json';
import catalog from '../../content/spec007/catalog.json';
import dispatches from '../../content/spec007/dispatches.json';
import discoveries from '../../content/spec007/discoveries.json';
import items from '../../content/spec007/items.json';
import practices from '../../content/spec007/practices.json';
import quests from '../../content/spec007/quests.json';
import { glossary as cityGlossary } from '../../src/manual/iron-city/reference';
import { index } from '../../src/manual/reference';
import { fieldBench } from '../../src/manual/wilderness/bench';
import { chapters as castChapters } from '../../src/manual/wilderness/cast';
import { chapters as manuscript } from '../../src/manual/wilderness/manuscript';
import { chapters, companions, contents, extras, glossary, marks, references, regions, tickets,
  verdicts, accords, returns } from '../../src/manual/wilderness/reference';
import { walkthroughs } from '../../src/manual/wilderness/walkthrough';
import { regions as cards } from '../../src/presentation/wilderness/regions';
import { policy } from '../../src/services/wilderness-rules';
import { createWildernessParty } from '../../src/state/wilderness/party';
import { titles } from '../../src/state/wilderness/verdict-docket';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types';
import { wildernessAtlasView } from '../../src/ui/wilderness/atlas';
import { game } from '../app/wilderness/road-campaign';

type Word = string | { href: string; label: string; newTab?: true };
const label = (word: Word) => typeof word === 'string' ? word : word.label;
const lines = (id: string): Word[][] => references.find(page => page.id === id)!.body.flatMap((block): Word[][] =>
  'heading' in block ? [[block.heading]]
    : 'paragraph' in block ? [[...block.paragraph]]
    : 'entries' in block ? block.entries.map(([term, ...rest]) => [term, ' | ', ...rest])
    : 'links' in block ? block.links.map(link => [link])
    : block.shelf.flatMap(book => [[book.heading], [book.about], ...book.links.map(link => [link])]));
const page = (id: string) => lines(id).map(line => line.map(label).join('')).join('\n');
/** The one line whose term matches, so a note can't pass by sitting elsewhere. */
const row = (id: string, term: string) => {
  const found = page(id).split('\n').filter(line => line.startsWith(term + ' | '));
  expect(found, id + ' · ' + term).toHaveLength(1);
  return found[0]!;
};
const headings = (id: string) => references.find(page => page.id === id)!.body
  .flatMap((block): readonly { heading: string; id: string }[] => 'heading' in block ? [block] : 'shelf' in block ? block.shelf : []);
const whole = references.map(({ id, title }) => title + '\n' + page(id)).join('\n');
const code = (id: string) => id.replace(/^spec007:/, '');
const roomName = (id: string) => code(id) + ' · ' + atlas.rooms.find(room => room.id === 'spec007:' + code(id))!.name;
const of = (kind: string) => catalog.entries.filter(entry => entry.kind === kind).map(entry => code(entry.id));
const source = (path: string) => readFileSync(path, 'utf8');
const game007 = 'src/app/wilderness/';
const maximum: WildernessSnapshot = JSON.parse(source(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json'));

describe('Volume III · contents, map key, names, glossary and credits', () => {
  it('lists every chapter of all three volumes once, under stable addresses', () => {
    expect(chapters.map(chapter => chapter.id))
      .toEqual(['volumes', ...manuscript.map(chapter => chapter.id), 'map-key', 'names', 'glossary', 'colophon']);
    // The Atlas follows the controls, the bench follows fieldcraft and the
    // walkthroughs follow the manuscript.
    const bound: { id: string; title: string }[] = chapters.slice(1);
    bound.splice(manuscript.length, 0, ...walkthroughs, ...castChapters);
    bound.splice(manuscript.findIndex(chapter => chapter.id === 'fieldcraft') + 1, 0, fieldBench);
    bound.splice(manuscript.findIndex(chapter => chapter.id === 'controls') + 1, 0, { id: 'atlas', title: 'The Illustrated Wilderness Atlas' });
    expect(contents).toEqual(bound.map(chapter => [chapter.id, chapter.title]));
    const shelf = lines('volumes').flat().flatMap(word => typeof word === 'string' ? [] : [word]);
    const expected = [
      ...index.underworld.map(([id, title]) => ({ href: '../#' + id, label: title })),
      ...index['iron-city'].map(([id, title]) => ({ href: '../iron-city/#' + id, label: title })),
      ...contents.map(([id, title]) => ({ href: '#' + id, label: title })),
    ];
    expect(shelf.slice(0, expected.length)).toEqual(expected);
    const ids = [...chapters.map(chapter => chapter.id), ...references.flatMap(({ id }) => headings(id).map(h => h.id))];
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('contents'); // Already names the reader dialog.
    for (const { id } of references) for (const heading of headings(id)) expect(heading.id).toMatch(RegExp('^' + id + '/[\\w-]+$'));
  });

  it('links only to chapters, rooms and files that exist', () => {
    const here = new Set([...chapters.map(chapter => '#' + chapter.id), ...contents.map(([id]) => '#' + id), ...references.flatMap(({ id }) => headings(id).map(h => '#' + h.id)),
      ...atlas.rooms.map(room => '#atlas/' + code(room.id))]);
    const earlier = new Set([...index.underworld.map(([id]) => '../#' + id), ...index['iron-city'].map(([id]) => '../iron-city/#' + id),
      '../iron-city/#atlas/C12']);
    for (const word of references.flatMap(({ id }) => lines(id)).flat()) {
      if (typeof word === 'string') continue;
      expect(word.label.trim(), word.href).not.toBe('');
      if (word.href.startsWith('../../')) {
        const [name, section] = word.href.slice(6).split('#');
        expect(existsSync('public/' + name), word.href).toBe(true);
        if (section) expect(source('public/' + name), word.href).toContain('id="' + section + '"');
      }
      else if (!word.href.startsWith('https://')) expect(here.has(word.href) || earlier.has(word.href), word.href).toBe(true);
      expect(!!word.newTab, word.href).toBe(/^(?:\.\.\/\.\.\/|https:)/.test(word.href));
      // A repeated room label has to carry the game's own title.
      const room = word.href.match(/^#atlas\/(W\d\d)$/)?.[1];
      if (room && !word.label.startsWith('Find ')) expect(word.label).toBe(roomName(room));
    }
  });

  it('names the regions, rooms, gates and ink marks as the game draws them', () => {
    expect(regions).toEqual(cards.map(({ id, name }) => ({ id, name,
      rooms: atlas.rooms.filter(room => room.region === id).map(room => code(room.id)) })));
    expect(regions.flatMap(region => region.rooms)).toEqual(of('room'));
    for (const { id, name } of cards) expect(page('map-key')).toContain('Region ' + id + ' · ' + name);
    for (const room of atlas.rooms) expect(page('map-key').split('\n')).toContain(roomName(room.id));
    for (const gate of atlas.gates) {
      const line = row('map-key', 'Into ' + code(gate.to));
      for (const id of [...gate.requires, ...gate.from]) expect(line).toContain(code(id));
    }
    expect(page('map-key').match(/^Into W/gm)).toHaveLength(atlas.gates.length);
    const shown = new Map(wildernessAtlasView(maximum)!.marks.map(mark => [mark.name, mark.symbol]));
    expect(new Map(marks.map(([symbol, name]) => [name, symbol]))).toEqual(shown);
    const legend = source('src/ui/wilderness/atlas.ts'), journal = source('src/ui/wilderness/field-journal.ts');
    for (const term of ['Double ring', 'Dashes', 'Unexplored']) {
      row('map-key', term);
      expect(legend, term).toContain(term);
    }
    for (const term of ['Open leads', 'Stale readings', 'Help history', 'Past segments', 'Compare a reading', 'hypothesis']) {
      expect(journal, term).toContain(term);
      expect(page('map-key').toLowerCase(), term).toContain(term.toLowerCase());
    }
    const objectives = of('objective');
    expect(page('map-key')).toContain('so on up to ' + objectives.at(-1));
    expect(page('map-key')).toContain(objectives[0] + '–' + objectives.at(-2));
  });

  it('gives the letters, Accords, verdicts and both returns their game titles and terms', () => {
    for (const [key, route] of Object.entries(dispatches.routes)) {
      const line = row('names', route.title);
      expect(line).toContain(roomName(route.roomId));
      if (key.startsWith('IC-')) expect(line).toContain(key);
    }
    const rulings = source('src/ui/campaign-progress.ts');
    for (const [, id, name] of page('names').matchAll(/Follows (IC-E\d), ([^.,]+)/g)) expect(rulings).toContain(id + ' · ' + name);
    expect(accords.map(([name]) => name)).toEqual(Object.keys(policy.choices.accords));
    for (const [name, { assignment }] of Object.entries(policy.choices.accords)) {
      const mine = code(assignment.subjectId).replace('O', 'W');
      const other = Object.entries(policy.choices.accords).find(([key]) => key !== name)![1];
      expect(row('names', name + ' Accord')).toMatch(RegExp('gets his .* at ' + mine + '.* at ' + code(other.assignment.subjectId).replace('O', 'W') + ' closes'));
      expect(dispatches.accords[name as keyof typeof dispatches.accords]).toContain(mine);
    }
    expect(source(game007 + 'observatory-reader.ts')).toContain('Cartographers’ Accord');
    expect(verdicts.map(([id, name]) => ['spec007:' + id, name])).toEqual(Object.entries(titles));
    expect(verdicts.map(([id]) => id)).toEqual(of('verdict'));
    for (const [id, name] of verdicts) row('names', name + ' · ' + id);
    const register = source('src/ui/wilderness/slot.ts');
    for (const [i, kind] of (['return', 'replay'] as const).entries()) {
      const [name, room, note] = returns[i]!, rule = policy.history[kind], kept: readonly string[] = rule.retained;
      expect(register).toContain(kind + ": '" + name + "'");
      expect('spec007:' + room).toBe(rule.roomId);
      const lost = of('objective').filter(id => !kept.includes('spec007:' + id));
      expect(note).toContain('Retires ' + lost[0] + '–' + lost.at(-1));
      const gone = of('ticket').filter(id => !kept.includes('spec007:' + id));
      expect(note).toContain(gone.length === tickets.length ? 'every ticket' : gone[0] + '–' + gone.at(-1));
      for (const id of of('ticket').filter(id => !gone.includes(id))) expect(note.split('Earned')[1]).toContain(id);
    }
  });

  it('matches each ticket to its title, rooms and requirement in play', () => {
    const readers = Object.fromEntries(readdirSync(game007).filter(name => name.endsWith('.ts')).map(name => [name, source(game007 + name)]));
    const desks = { X1: 'W04.ts', X2: 'gatehouse-reader.ts', X3: 'island-reader.ts', X4: 'tenant-reader.ts',
      X5: 'concert-reader.ts', X6: 'messenger-reader.ts', X7: 'harbor-station.ts', X8: 'wan-reader.ts' };
    expect(tickets.map(([id]) => id)).toEqual(of('ticket'));
    const needs = policy.choices.verdicts, always = needs['spec007:EW-E1'].ticketIds.map(code);
    const master = needs['spec007:EW-E3'].ticketIds.map(code);
    for (const [id, name, rooms, note] of tickets) {
      expect(readers[desks[id]], id).toContain(name);
      const line = row('names', id + ' · ' + name);
      for (const room of rooms) expect(line).toContain(roomName(room));
      const need = always.includes(id) ? /^Required\. Counts through O\d\d\.$/ : master.includes(id) ? /^Needed only for The Master of Two Worlds/ : /^Optional\./;
      expect(note, id).toMatch(need);
    }
  });

  it('lists the Party roster with its rooms, joining points and the optional totals', () => {
    const roster = createWildernessParty(game(maximum)).roster()!.filter(member => member.meet);
    expect([...companions].map(([name, meet, joins]) => [name, meet, joins]).sort())
      .toEqual(roster.map(member => [member.name, member.meet, member.available]).sort());
    for (const [name] of companions) row('names', name);
    expect(extras).toEqual({ practices: Object.keys(practices.rooms).length, quests: Object.keys(quests.quests).length,
      discoveries: discoveries.discoveries.length, items: items.items.length });
  });

  it('files the words by room, points at a real control and agrees with Volume II', () => {
    expect(glossary.map(station => station.room)).toEqual(of('room'));
    const entries = glossary.flatMap(station => station.entries);
    expect(new Set(entries.map(([term]) => term)).size).toBe(entries.length);
    for (const [term, meaning] of entries) expect(meaning, term).toMatch(/^[A-Z/].*\.$/s);
    const stations: Record<string, string> = { W03: 'gatehouse-stations.ts', W21: 'lantern-trials.ts', W23: 'universes-stations.ts' };
    for (const { room, look } of glossary) {
      const control = look.match(/^(?:Look at|Use) ([^.]+)\. .*\?|^(?:Look at|Use) ([^.]+)\. .*\.$/)!;
      const name = control[1] ?? control[2]!;
      const text = source(game007 + room + '.ts') + (stations[room] ? source(game007 + stations[room]) : '');
      expect(text.includes("'" + name + "'") , room + ' · ' + name).toBe(true);
    }
    // The same abbreviation must open out the same way in both volumes.
    const spelled = (terms: readonly string[]) => new Map(terms.flatMap(term => {
      const [short, long] = term.split(' · ');
      return long ? [[short!, long.toLowerCase()] as const] : [];
    }));
    const city = spelled(cityGlossary.flatMap(station => station.entries.map(([term]) => term)));
    const shared = [...spelled(entries.map(([term]) => term))].filter(([short]) => city.has(short));
    expect(shared.map(([short]) => short)).toEqual(expect.arrayContaining(['ARP', 'MTU']));
    for (const [short, long] of shared) expect(long, short).toBe(city.get(short));
  });

  it('keeps answers, finds, keepsakes and endings out of the open pages', () => {
    // The manuscript's own rule, then every hidden title in the content files.
    expect(whole).not.toMatch(/(?:\d{1,3}\.){3}\d{1,3}|(?:[\da-f]{2}:){5}[\da-f]{2}|2001:db8|\b(?:64510|64498|1476|1,476|10050|10051|401|402)\b|tag (?:77|88)|VLAN \d|TTL \d|(?:[A-Z] → ){2}|living globe|1, 3, 4, 3|Quartermaster.s Invitation/i);
    for (const { title, fact } of discoveries.discoveries) {
      expect(whole).not.toContain(title);
      expect(whole).not.toContain(fact);
    }
    for (const { name } of items.items) if (name !== 'The Great Atlas') expect(whole).not.toContain(name);
    for (const route of Object.values(dispatches.routes)) for (const text of [route.reply, route.report, route.filed]) expect(whole).not.toContain(text);
  });

  it('dates the edition, credits who the records credit and admits what is open', () => {
    const credits = page('colophon');
    expect(credits).toContain('Campaign data ' + policy.contentVersion);
    for (const [file, mark] of [['network-quest-faq', 'Edition 1.2, 15 DEC 2026'], ['iron-city-faq', 'Campaign data 2.0.0'],
      ['wilderness/faq', 'Campaign data ' + policy.contentVersion]] as const) {
      expect(credits).toContain(mark);
      expect(source('public/guides/' + file + '.txt').replaceAll(' | ', ', '), file).toContain(mark);
    }
    for (const [, book] of page('volumes').matchAll(/\[([A-Z]+\d*)\]/g))
      expect(['network-quest-faq', 'iron-city-faq', 'wilderness/faq'].some(file =>
        RegExp('^\\[' + book + '\\]', 'm').test(source('public/guides/' + file + '.txt'))), book).toBe(true);
    for (const [part, records, names] of [
      ['Paintings', ['images/NOTICE.md'], ['OpenAI', 'Codex']],
      ['Music', ['audio/NOTICE.md', 'audio/music/NOTICE.md'], ['Codex', 'Claude']],
      ['Room sound', ['audio/NOTICE.md', 'audio/foley/NOTICE.md'], ['Codex', 'Claude']],
      ['Voices', ['audio/NOTICE.md'], ['Kokoro']],
      ['Props', ['props/README.md'], ['Codex', 'Claude']],
      ['Inspection bench', ['props/README.md'], ['Claude']],
      ['Characters', ['characters/cast-1a-NOTICE.md', 'characters/cast-1b-NOTICE.md'], ['Codex', 'Claude']],
    ] as const) for (const name of names) {
      expect(row('colophon', part)).toContain(name);
      expect(records.map(path => source('assets-src/spec007/' + path)).join('\n'), part).toContain(name);
    }
    // This edition is also used for preflight builds. The gate ledger and
    // the actual release date belong to the operator, never to the reader.
    expect(credits).toContain('Three-world edition · December 2026');
    expect(credits).not.toMatch(/Local review edition|has not been published|\bT\d{3}\b|wait for his review/);
    expect(whole).not.toMatch(/\S+@\S+\.\w+/);
  });
});
