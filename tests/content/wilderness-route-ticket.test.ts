// Copyright 2026 John Capobianco and Network Quest contributors. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import ticket from '../../assets-src/spec007/guides/route-ticket.json';
import { regions } from '../../src/manual/wilderness/reference';
import { networkSheets } from '../../src/manual/wilderness/overlays';

it('keeps the printed region key, five prompts and AS and VRF diagrams in step with the book', () => {
  expect(Object.entries(ticket.regions).map(([id, name]) => [id, name.join(' ')]))
    .toEqual(regions.map(({ id, name }) => [id, name]));
  expect(ticket.prompts).toHaveLength(5);
  expect(readFileSync('src/manual/wilderness/manuscript.ts', 'utf8')).toContain(ticket.prompts.join(' '));
  const views = networkSheets();
  const as = views.find(view => view.room === 'W14')!;
  expect(as.note).toContain(ticket.W14.prefix);
  expect(as.rows.map(row => [row[0], row[2]]))
    .toEqual(Object.entries(ticket.W14.offers).map(([name, path]) => [name, path.join(' → ')]));
  for (const [name, table] of Object.entries(ticket.W18.tables)) {
    const view = views.find(view => view.room === 'W18' && view.title.includes(name))!;
    expect(view.note).toContain(ticket.W18.prefix);
    expect(view.rows.at(-2)?.[1]).toBe(String(table.service));
    expect(view.rows.at(-1)?.[2]).toBe(table.port);
  }
});

it('keeps the verified map inputs and landscape insert together', () => {
  // After changes render again, run docs/evidence/spec007/T202/check.py
  // and visually inspect both sides before reviewing these digests.
  const digest = (name: string) => createHash('sha256').update(readFileSync(name)).digest('hex');
  expect(digest('content/spec007/map.json')).toBe('2ccfc7800227b376595047f8ddd3648341ff940d7c15a258242dbaf3bd071878');
  expect(digest('assets-src/spec007/guides/route-ticket.json')).toBe('d493b112934a0cea05f1825498263f8476ade4d9f8f88111209be33d88dc6288');
  expect(digest('assets-src/spec007/guides/render-route-ticket.py')).toBe('4e4780632e2da01eedf6788bdd9fd6abf96f5097faa438a6bbc4545dbe1bae15');
  const pdf = 'public/guides/wilderness/route-ticket.pdf';
  expect(digest(pdf)).toBe('ebed181e99dfc606cc3d91f7bfc2a17b8b881405da381aafca6d1b9d704afe69');
  const body = readFileSync(pdf, 'latin1');
  expect(body.match(/\/Type \/Page\b/g)).toHaveLength(2);
  expect(body.match(/\/MediaBox \[ ?0 0 792 612 ?\]/g)).toHaveLength(2);
});
