// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { GuestContext } from '../../src/app/wilderness/guest-room.ts';
import type { FieldworkHost } from '../../src/state/wilderness/fieldwork.ts';
import { wildernessMap } from '../../src/state/wilderness/gates.ts';
import { fill, platePicture, plates, plot, withPlates, type Plate } from '../../src/ui/wilderness/plates.ts';

const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
interface Row { id: string; part: number; task: string; category?: string; caseId: string; deck: string; source: string; target: string; runtime: string; roomId: string }
const rows = json<{ assets: Row[] }>('assets-src/spec007/inventory.json').assets.filter(r => r.task === 'T188' && r.category === 'diagnostic');
const folder = 'src/ui/wilderness/';
const parts = readdirSync(folder).flatMap(name => /^plates-(\d)\.json$/.exec(name)?.[1] ?? []).map(Number);
const words = (p: Plate) => [p.title, p.lead, ...p.notes.flatMap(n => [n.text, ...(n.tags ?? []).map(t => t.text ?? '')]),
  ...p.shapes.flatMap(s => s.kind === 'block' ? [s.prefix, s.within] : [])];

describe('Diagnostic plates', () => {
  it.each(parts)('part %i holds exactly its own cases', part => {
    const own = rows.filter(r => r.part === part);
    const made = json<Plate[]>(folder + 'plates-' + part + '.json');
    expect(made.map(p => ['spec007:ILLUSTRATION-' + p.id, p.case, p.deck]).sort()).toEqual(own.map(r => [r.id, r.caseId, r.deck]).sort());
  });
  it.each(plates.map(p => [p.id, p] as const))('%s draws only values of its locked case', (id, plate) => {
    const row = rows.find(r => r.id === 'spec007:ILLUSTRATION-' + id)!;
    const path = 'tests/fixtures/spec007/' + plate.deck + '/cases.json';
    expect(readFileSync('docs/evidence/spec007/oracle-lock.json', 'utf8')).toContain(hash(path));
    const deck = json<{ cases: { id: string }[] }>(path);
    const root: unknown = { ...deck, case: deck.cases.find(c => c.id === plate.case) };
    for (const [key, from] of Object.entries(plate.from)) {
      const locked = from.split('/').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], root);
      expect(plate.values[key], key).toBe(locked);
    }
    expect(Object.keys(plate.values)).toEqual(Object.keys(plate.from));
    for (const text of words(plate)) {
      // A digit outside the braces would be typed by hand.
      expect(text.replace(/\{\w+(:n)?\}/g, '')).not.toMatch(/\d/);
      expect(() => fill(plate, text)).not.toThrow();
    }
    const used = words(plate).join(' ');
    for (const key of Object.keys(plate.from)) expect(used).toMatch(new RegExp('\\{' + key + '(:n)?\\}'));
    expect(plate.needs).toBe(wildernessMap.room(row.roomId)!.objectiveId);
    expect(platePicture(id)).toBe(row.runtime);
    const web = readFileSync(row.target);
    expect([web.subarray(0, 4).toString(), web.subarray(8, 12).toString()]).toEqual(['RIFF', 'WEBP']);
    expect(web.byteLength).toBeLessThan(128 * 1024);
    const stem = row.source.replace(/\.png$/, '');
    const back = json<{ sha256: string; requestSha256: string }>(stem + '.return.json');
    expect([hash(row.source), hash(stem + '.request.json')]).toEqual([back.sha256, back.requestSha256]);
  });
  it('draws every address block to scale, without gap or overlap', () => {
    const plate = plates.find(p => p.id === 'farm-boundaries')!;
    const blocks = plate.shapes.flatMap(s => s.kind === 'block' ? [fill(plate, s.prefix)] : []);
    const boxes = blocks.map(b => plot(b, '10.20.0.0/24'));
    boxes.forEach(([, , w, h], i) => expect(w * h / 1e4).toBeCloseTo(2 ** (24 - Number(blocks[i]!.split('/')[1])), 9));
    expect(boxes.reduce((n, [, , w, h]) => n + w * h, 0)).toBeCloseTo(1e4, 6);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
      expect(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]).toBe(true);
    }
    expect(() => plot('10.21.0.0/25', '10.20.0.0/24')).toThrow();
  });
  it('groups large numbers only when asked, and refuses an unknown value', () => {
    const plate = { ...plates[0]!, values: { ms: 10000, vni: 10050 } };
    expect(fill(plate, '{ms:n} ms · VNI {vni}')).toBe('10,000 ms · VNI 10050');
    expect(() => fill(plate, '{other}')).toThrow();
  });
  it('leaves every window alone until the room has settled the case', () => {
    const open = vi.fn();
    const ctx = { open } as unknown as GuestContext;
    // Any attempt to add a plate to this pane would throw.
    const pane = {} as HTMLElement;
    const host = (proofs: Record<string, string> | null) => ({ current: () => proofs && { episodes: { spec007: { activeRun: { activeSegment: { proofs } } } } } }) as unknown as FieldworkHost;
    for (const proofs of [null, {}, { 'spec007:O02': 'a' }]) withPlates(ctx, host(proofs), 'spec007:W01').open('Attempt 1 · Outer Postern', pane);
    withPlates(ctx, host({ 'spec007:O01': 'a' }), 'spec007:W01').open('The Seal’s cache', pane);
    expect(open).toHaveBeenCalledTimes(4);
    expect(withPlates(ctx, host({}), 'spec007:W99')).toBe(ctx);
    expect(() => withPlates(ctx, host({ 'spec007:O01': 'a' }), 'spec007:W01').open('Attempt 1 · Outer Postern', pane)).toThrow();
  });
});
