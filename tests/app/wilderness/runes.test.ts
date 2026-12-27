// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { runeColumns, runeRows, runeSheet } from '../../../src/app/wilderness/runes.ts';

const read = (path: string) => readFileSync(path, 'utf8');
const book = JSON.parse(read('assets-src/spec007/images/runes.json'));
const survey: Record<string, string> = JSON.parse(read('assets-src/spec007/rooms/W21/survey.json')).runes;
const drawing = read('assets-src/spec007/images/runes.svg');
const digits = [...'0123456789abcdef'];
// Conventional seven-segment shapes, kept apart from the register on purpose.
const shapes = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg',
  'abcefg','cdefg','adef','bcdeg','adefg','aefg'];
const segments: Record<string, string> = { a:'02', b:'25', c:'58', d:'68', e:'36', f:'03', g:'35' };

type Point = [number, number];
type Line = [Point, Point];
const pairs = (path: string) => [...path].slice(1).map((c, i) => path[i]! + c);
const normal = (lines: string[]) => lines.map(l => [...l].sort().join('')).sort().join(' ');
const plain = (i: number) => normal([...shapes[i]!].map(k => segments[k]!));

/** Turn a drawn path back into lattice strokes. */
function strokes(d: string, x: number, across: number) {
  const { step, tile } = book.sheet;
  return normal(d.split('M').slice(1).flatMap(run => pairs(run.split('L').map(p => {
    const [px, py] = p.split(' ').map(Number);
    return String((px! - x) / across + 1 + 3 * ((py! - tile[1] / 2) / step + 1));
  }).join(''))));
}

// Lattice units are one vertical step. The W21 columns are 0.6 apart and its strokes 0.236 thick.
const thickness = 2 * .118;
const at = (c: string): Point => [Number(c) % 3 * .6, Math.floor(Number(c) / 3)];
const lines = (path: string) => pairs(path).map(p => [at(p[0]!), at(p[1]!)] as Line);
function distance([x, y]: Point, [[ax, ay], [bx, by]]: Line) {
  const u = bx - ax, v = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * u + (y - ay) * v) / (u * u + v * v)));
  return Math.hypot(x - ax - t * u, y - ay - t * v);
}
/** The farthest any part of one rune lies from the other, in stroke widths. */
function separation(a: string, b: string) {
  const reach = (from: Line[], to: Line[]) => Math.max(...from.flatMap(([p, q]) => Array.from({ length: 41 }, (_, i) =>
    Math.min(...to.map(l => distance([p[0] + (q[0] - p[0]) * i / 40, p[1] + (q[1] - p[1]) * i / 40], l))))));
  const [s, t] = [lines(a), lines(b)];
  return Math.max(reach(s, t), reach(t, s)) / thickness;
}

interface Rune { digit: string; path: string; plain: string; binary: string; decimal: number; say: string }
function problems(runes: Rune[], svg = drawing, rows = runeRows()) {
  const found: string[] = [];
  if (runes.map(r => r.digit).join('') !== digits.join('')) found.push('digits');
  for (const [i, digit] of digits.entries()) {
    const rune = runes[i], bits = i.toString(2).padStart(4, '0');
    if (!rune?.say || rune.digit !== digit || rune.binary !== bits || rune.decimal !== i) found.push(digit + ' register text');
    if (rows[i]?.join('|') !== [digit, rune?.say, bits, i].join('|')) found.push(digit + ' reader text');
    if (rune?.path !== survey[digit]) found.push(digit + ' registered strokes');
    const tile = svg.split('<g id="rune-' + digit + '"')[1]?.split('</g>')[0] ?? '';
    const path = (kind: string) => tile.match(new RegExp('class="' + kind + '" d="([^"]+)"'))?.[1] ?? '';
    const place = 'translate(' + i % 4 * book.sheet.tile[0] + ' ' + Math.floor(i / 4) * book.sheet.tile[1] + ')';
    if (!tile.includes(place)) found.push(digit + ' tile position');
    if (strokes(path('rune'), book.sheet.runeX, book.sheet.runeStep) !== normal(pairs(survey[digit]!))) found.push(digit + ' drawn rune');
    if (strokes(path('digit'), book.sheet.digitX, book.sheet.digitStep) !== plain(i)) found.push(digit + ' drawn digit');
    for (const other of runes.slice(0, i)) {
      if (rune && separation(rune.path, other.path) <= 1) found.push(other.digit + digit + ' confusable');
    }
  }
  if (new Set(runes.map(r => r.say)).size !== 16) found.push('repeated name');
  return found;
}
const altered = (change: (runes: Rune[]) => void) => {
  const runes: Rune[] = structuredClone(book.runes);
  change(runes);
  return problems(runes);
};

it('gives every rune a digit, spoken name, binary and decimal value, and the registered strokes', () => {
  expect(problems(book.runes)).toEqual([]);
  expect(runeColumns).toEqual(['Digit', 'Rune and name', 'Binary', 'Value']);
});

it('refuses a rune that loses its text', () => {
  expect(altered(r => { r[5]!.say = ''; })).toEqual(['5 register text', '5 reader text']);
  expect(altered(r => { r[12]!.binary = '1101'; })).toEqual(['c register text']);
  expect(altered(r => { r[13]!.say = 'bravo'; })).toEqual(['d reader text', 'repeated name']);
  expect(altered(r => { r.pop(); })).toContain('f register text');
  expect(problems(book.runes, drawing, runeRows().map((row, i) => i === 9 ? ['', ...row.slice(1)] : row))).toEqual(['9 reader text']);
  expect(problems(book.runes, drawing, runeRows().slice(0, 15))).toEqual(['f reader text']);
});

it('refuses a changed, exchanged or missing glyph', () => {
  expect(altered(r => { r[1]!.path = '1438'; })).toEqual(['1 registered strokes']);
  const path = survey['a']!;
  expect(altered(r => { r[11]!.path = path; })).toEqual(['b registered strokes', 'ab confusable']);
  // Drawn backwards the line looks the same, so only the register differs.
  expect(altered(r => { r[11]!.path = [...path].reverse().join(''); })).toEqual(['b registered strokes', 'ab confusable']);
  const swapped = drawing.replace('id="rune-3"', 'id="rune-x"').replace('id="rune-e"', 'id="rune-3"').replace('id="rune-x"', 'id="rune-e"');
  expect(problems(book.runes, swapped)).toEqual(expect.arrayContaining(['3 drawn rune', '3 drawn digit', 'e drawn rune', 'e drawn digit']));
  expect(problems(book.runes, drawing.replace(/(id="rune-7"[\s\S]*?)<path class="digit"[^>]+>/, '$1'))).toEqual(['7 drawn digit']);
  expect(problems(book.runes, drawing.replace(/(id="rune-7"[\s\S]*?)<path class="rune"[^>]+>/, '$1'))).toEqual(['7 drawn rune']);
});

it('keeps the runes apart and names the one close pair', () => {
  const close = digits.flatMap((a, i) => digits.slice(i + 1).map(b => [a, b, separation(survey[a]!, survey[b]!)] as const))
    .filter(([, , gap]) => gap < 2);
  // a and f differ by little more than one stroke. The reader says so. Every other pair clears two.
  expect(close.map(([a, b]) => [a, b])).toEqual([book.closestPair]);
  expect(close[0]![2]).toBeGreaterThan(1.2);
  expect(read('src/app/wilderness/gates-stations.ts')).toContain('those for a and f are close. Always read the digit.');
});

it('matches both room recipes and uses no rune anywhere else', () => {
  for (const file of ['W21/lagoon.py', 'region-6/gates.py']) {
    const source = read('assets-src/spec007/rooms/' + file);
    const list = source.match(/^glyphs=\[([^\]]+)\]/m)![1]!.match(/\d+/g);
    expect(list).toEqual(digits.map(k => survey[k]));
    expect(source.match(/^bits=\[([^\]]+)\]/m)![1]!.match(/[a-g]+/g)).toEqual(shapes);
  }
  const files = ['src/app/wilderness', 'src/ui/wilderness', 'src/manual/wilderness', 'content/spec007', 'assets-src/spec007/rooms/region-6']
    .flatMap(folder => readdirSync(folder, { recursive: true, encoding: 'utf8' }).map(name => folder + '/' + name))
    .filter(name => /\.(ts|css|svg|json|html|py)$/.test(name) && !name.endsWith('region-6/gates.py'));
  expect(files.length).toBeGreaterThan(150);
  const cut = new RegExp('[\\u16a0-\\u16ff]|\\b(?:' + digits.map(k => survey[k]).join('|') + ')\\b');
  expect(files.filter(name => cut.test(read(name)))).toEqual([]);
  expect(files.filter(name => read(name).includes('images/runes/'))).toEqual(['src/app/wilderness/runes.ts']);
});

it('ships the pinned lossless picture', () => {
  for (const { path, bytes, sha256 } of Object.values<{ path: string; bytes: number; sha256: string }>(book.files)) {
    const data = readFileSync(path);
    expect([data.length, createHash('sha256').update(data).digest('hex')], path).toEqual([bytes, sha256]);
  }
  expect(book.files.export.path).toBe('public/' + runeSheet);
  const webp = readFileSync(book.files.export.path);
  expect(webp.toString('latin1', 12, 16)).toBe('VP8L');
  const packed = webp.readUInt32LE(21);
  expect([(packed & 0x3fff) + 1, (packed >> 14 & 0x3fff) + 1]).toEqual([1024, 896]);
});
