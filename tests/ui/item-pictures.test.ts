// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { itemPicture, newlyPictured } from '../../src/ui/wilderness/item-pictures.ts';

const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
interface Row { id: string; task: string; part: number; itemId?: string; caseId: string; award: string; source: string; target: string; runtime: string }
const rows = json<{ assets: Row[] }>('assets-src/spec007/inventory.json').assets.filter(r => r.task === 'T188');
const items = json<{ items: { id: string; caseId: string; award: string }[] }>('content/spec007/items.json').items;
const folder = 'src/ui/wilderness/';
const parts = readdirSync(folder).flatMap(name => /^item-pictures-(\d)\.json$/.exec(name)?.[1] ?? []).map(Number);

describe('Item pictures', () => {
  it.each(parts)('part %i lists its own items, each with its own checked file', part => {
    const ids = json<string[]>(folder + 'item-pictures-' + part + '.json');
    const own = rows.filter(r => r.part === part && r.itemId);
    expect(ids).toEqual(own.map(r => r.itemId));
    for (const row of own) {
      const item = items.find(i => i.id === row.itemId)!;
      expect([item.caseId, item.award]).toEqual([row.caseId, row.award]);
      expect(itemPicture(item.id)).toBe(row.runtime);
      const web = readFileSync(row.target), png = readFileSync(row.source);
      expect([web.subarray(0, 4).toString(), web.subarray(8, 12).toString()]).toEqual(['RIFF', 'WEBP']);
      expect(web.byteLength).toBeLessThan(48 * 1024);
      const stem = row.source.replace(/\.png$/, '');
      const back = json<{ sha256: string; requestSha256: string }>(stem + '.return.json');
      expect([hash(png), hash(readFileSync(stem + '.request.json'))]).toEqual([back.sha256, back.requestSha256]);
    }
  });
  it('gives no two items the same picture', () => {
    const files = rows.filter(r => existsSync(r.target)).map(r => hash(readFileSync(r.target)));
    expect(files.length).toBeGreaterThanOrEqual(12);
    expect(new Set(files).size).toBe(files.length);
  });
  it('knows nothing of an item without a picture', () => {
    const plain = items.filter(i => !parts.some(p => rows.some(r => r.part === p && r.itemId === i.id)));
    for (const { id } of plain) expect(itemPicture(id)).toBeUndefined();
    expect(itemPicture('spec001:lamp')).toBeUndefined();
  });
  it('announces only pictured items that were not held before', () => {
    const [compass, stamp, unknown] = ['spec007:item-pathfinders-compass', 'spec007:item-arp-seals-stamp', 'spec007:item-none'] as const;
    expect(newlyPictured([], [compass, unknown, stamp])).toEqual([compass, stamp]);
    expect(newlyPictured([compass], [compass, stamp])).toEqual([stamp]);
    expect(newlyPictured([compass, stamp], [compass, stamp])).toEqual([]);
  });
});
