// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import world from '../../content/spec001/world.json';

const browser = readFileSync('public/guides/network-quest-faq.txt', 'utf8');
const codes = ['ACC', 'KEY', 'LIB', 'MAP', 'W01', 'W03', 'W05', 'W07', 'W09', 'W11', 'W12', 'RIP',
  'SQ1', 'SQ2', 'SQ3', 'SQ4', 'MG1', 'MG2', 'MG3', 'NQ!', 'WHO', 'PTY', 'SAV', 'FAQ', 'END'];

it('the combined web guide keeps the printable spoiler index, every jump and the full walkthrough', () => {
  const text = browser;
  expect(text).toMatch(/^[\x20-\x7e\n]+\n$/);
  expect(Math.max(...text.split('\n').map(line => line.length))).toBeLessThanOrEqual(77);
  const index = text.slice(0, text.indexOf('\n[ACC]'));
  expect(index).toContain('FULL SPOILERS');
  expect(index).toContain('free to read and print');
  expect([...index.matchAll(/\[([A-Z0-9!]{3})\]/g)].map(m => m[1])).toEqual(codes);
  expect([...text.matchAll(/^\[([A-Z0-9!]{3})\] /gm)].map(m => m[1])).toEqual(codes);
  const rooms = [...text.matchAll(/^\[W(\d\d)\] R(\d\d)(?: \/ R(\d\d))?/gm)];
  for (const [, chapter, first] of rooms) expect(chapter).toBe(first);
  expect(rooms.flatMap(([, , first, second]) => second ? [first, second] : [first]))
    .toEqual(world.rooms.map(room => room.shortId.slice(1)));
  for (const { name } of world.characters) expect(text.toLowerCase()).toContain(name.toLowerCase());
  for (const path of ['#access', '#saving', '#atlas/R04', '#bench', '#dispatches']) expect(text).toContain('manual/' + path);
  expect(text).toContain('guides/titans-field-sheet.pdf');
  expect(text).toContain('END OF FILE');
});

it('maps the fourteen passages and the scenic return trips to authored exits', () => {
  const map = browser.slice(browser.indexOf('\n[MAP]'), browser.indexOf('\n[W01]'));
  for (const room of world.rooms) expect(map).toContain(room.shortId + ' ' + room.name.replace(/^The /, ''));
  const exits = new Set(world.walkEdges.flatMap(({ from, to, bidirectional }) => {
    const a = from.split(':')[1], b = to.split(':')[1];
    return bidirectional ? [a + '>' + b, b + '>' + a] : [a + '>' + b];
  }));
  const mapped = new Set<string>();
  // Each ASCII branch beginning with a '+' leaves the Workshop (R02).
  for (const line of map.split('\n')) {
    const route: string[] = line.match(/R\d\d/g) ?? [];
    if (line.includes('+--')) route.unshift('R02');
    for (let i = 1; i < route.length; i++) {
      const pair = route[i - 1] + '>' + route[i];
      if (line.includes(' > ')) expect(exits.has(pair), pair).toBe(true);
      else if (line.includes('--')) {
        mapped.add(pair);
        mapped.add(route[i] + '>' + route[i - 1]);
      }
    }
  }
  expect(mapped.size).toBe(28);
  expect(mapped).toEqual(exits);
});

it('distinguishes web access, launch reset, purchase recovery and the independent story', () => {
  const reading = browser.replace(/\s+/g, ' ');
  for (const phrase of ['Official web edition', 'Three free rooms', 'Nine scenic visits',
    'US$4.99 once, plus applicable tax', 'purchasing web account', 'Steam purchases are separate',
    'Level 2 alone costs US$6.99', 'buy both for US$10.78', 'Add Level 2 for US$5.79', 'Add Level 1 for US$3.79',
    'within 7 days of purchase', 'A separate purchase and the save stay intact.', 'Start Level 2',
    'W01-W03 are free to play', 'Only Layers 4 through 7 are previews', 'manual/iron-city/#atlas/C01', 'guides/iron-city-faq.txt',
    'a room can stay scenic until you finish earlier work', 'Check purchase', "Don't pay twice",
    'December 12, 2026, the paid web launch reset prelaunch Level 1 adventures',
    'Accounts and settings stayed intact', 'There is no second reset', 'same provider and account',
    'Two full-price orders cost US$11.98 before tax', 'Wait until your first unlock appears',
    'Google or GitHub', 'Each account has one slot', 'Autosave is off by default', 'Retry pending save',
    'All twelve rooms are part of the story in the independent build']) expect(reading).toContain(phrase);
});

it('every printed walkthrough points back to the three playable worlds', () => {
  const guides = ['guides/network-quest-faq.txt', 'guides/iron-city-faq.txt', 'guides/wilderness/faq.txt'];
  const atlases = ['manual/#atlas/R01', 'manual/iron-city/#atlas/C01', 'manual/wilderness/#atlas/W01'];
  for (const path of guides) {
    const text = readFileSync('public/' + path, 'utf8');
    const links = text.split('\n').map(line => line.trim().split(/\s+/)[0]);
    for (const link of [...guides, ...atlases]) expect(links, path).toContain(link);
    expect(text, path).toContain('Three-world update');
    expect(text.replace(/\s+/g, ' '), path).toMatch(/Play Level 1 later.{1,160}Game > Resume earlier adventure.{1,80}At R12, choose Walk to Threshold Customs\. You rejoin your city run at C01/);
    expect(text.replace(/\s+/g, ' '), path).not.toMatch(/layers? 3 (?:through|to) 7 are previews|this edition accompanies the two-realm game/i);
  }
});

it('gives the same web offer, sign-in, purchase recovery and travel steps in every volume', () => {
  for (const book of ['network-quest-faq', 'iron-city-faq', 'wilderness/faq']) {
    const text = readFileSync('public/guides/' + book + '.txt', 'utf8').replace(/\s+/g, ' ');
    for (const word of ['W01-W03', 'W04-W24', 'Scenic tour', 'Level access and prices', 'Google', 'GitHub',
      'US$4.99', 'US$6.99', 'US$3.79', 'US$5.79', 'US$10.78', 'US$9.99 separately', 'Levels 1 and 2 only',
      'before tax', 'Check purchase', "Don't pay twice", 'Leave tour', 'Walk or use the Atlas', '7 days',
      'Expedition register', 'Cancel']) expect(text, book).toContain(word);
    expect(text, book).not.toMatch(/Local build|Local review edition|source for the earlier two-realm edition/i);
    if (book !== 'wilderness/faq') expect(text, book).toContain('Public source for Network Quest https://github.com/automateyournetwork/Network-Quest-Source');
  }
});

it('keeps the shared offer in the web readers and out of independent manuals', async () => {
  try {
    vi.stubEnv('VITE_EPISODE_ONE_EDITION', 'web');
    vi.resetModules();
    const { webAccess } = await import('../../src/manual/web-access');
    const text = webAccess.flat().join(' ');
    for (const phrase of ['Level access and prices', 'W01–W03 free', 'W04–W24 offer a Scenic tour',
      'US$4.99', 'US$6.99', 'Levels 1 and 2 for US$10.78', 'Add Level 2 for US$5.79', 'Add Level 1 for US$3.79',
      'Level 3 costs US$9.99 separately', 'Google or GitHub', 'Check purchase', 'Don’t pay twice',
      'Leave tour, then Walk or use the Atlas', 'choose Cancel', 'within 7 days of purchase']) {
      expect(text).toContain(phrase);
    }
    vi.stubEnv('VITE_EPISODE_ONE_EDITION', undefined);
    vi.resetModules();
    expect((await import('../../src/manual/web-access')).webAccess).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});
