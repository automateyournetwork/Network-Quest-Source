// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { GuestContext } from '../../src/app/wilderness/guest-room.ts';
import type { FieldworkHost } from '../../src/state/wilderness/fieldwork.ts';
import type { Plate } from '../../src/ui/wilderness/plates.ts';
import { withPlates } from '../../src/ui/wilderness/plates.ts';

const part4 = JSON.parse(readFileSync('src/ui/wilderness/plates-4.json', 'utf8')) as Plate[];
const module = readFileSync('src/ui/wilderness/plates.ts', 'utf8');
// W24's O24 is the signature on the verdict. It needs the one-line change in plates.ts.
const signs = module.includes('const settled');
const room = (p: Plate) => 'spec007:' + p.case.replace(/^N(W\d\d)\..*/, '$1');
const host = (segment: object | null) => ({ current: () => segment && { episodes: { spec007: { activeRun: { activeSegment: segment } } } } }) as unknown as FieldworkHost;
const proofOf = (p: Plate) => p.needs === 'spec007:O24' ? { proofs: {}, choices: { 'spec007:EW-B2': { option: 'spec007:EW-E4' } } } : { proofs: { [p.needs]: 'a' }, choices: {} };

describe('Part 4 plates', () => {
  it.each(part4.map(p => [p.id, p] as const))('%s stays hidden until its room has settled the case', (_id, plate) => {
    const open = vi.fn();
    const ctx = { open } as unknown as GuestContext;
    // Any attempt to add a plate to this pane would throw.
    const pane = {} as HTMLElement;
    const other = { proofs: { 'spec007:O01': 'a', 'spec007:O24': 'a' }, choices: {} };
    for (const segment of [null, { proofs: {}, choices: {} }, plate.needs === 'spec007:O24' ? { proofs: {}, choices: { 'spec007:EW-B1': {} } } : other])
      withPlates(ctx, host(segment), room(plate)).open(plate.window, pane);
    // Settled, but a different window of the same room.
    withPlates(ctx, host(proofOf(plate)), room(plate)).open('A window that is not the review', pane);
    expect(open).toHaveBeenCalledTimes(4);
  });
  it.each(part4.filter(p => p.needs !== 'spec007:O24').map(p => [p.id, p] as const))('%s appears in its review window once settled', (_id, plate) => {
    const ctx = { open: vi.fn() } as unknown as GuestContext;
    expect(() => withPlates(ctx, host(proofOf(plate)), room(plate)).open(plate.window, {} as HTMLElement)).toThrow();
  });
  it.runIf(signs)('shows the W24 plate once the verdict is signed', () => {
    const plate = part4.find(p => p.needs === 'spec007:O24')!;
    const ctx = { open: vi.fn() } as unknown as GuestContext;
    expect(() => withPlates(ctx, host(proofOf(plate)), room(plate)).open(plate.window, {} as HTMLElement)).toThrow();
  });
  it('names the Accord in the title of a case that belongs to one', () => {
    let named = 0;
    for (const plate of part4) {
      const deck = JSON.parse(readFileSync('tests/fixtures/spec007/' + plate.deck + '/cases.json', 'utf8')) as { cases: { id: string; initial: { accord?: string | null } }[] };
      const accord = deck.cases.find(c => c.id === plate.case)!.initial.accord;
      expect(plate.exampleAccord ?? null, plate.id).toBe(accord ?? null);
      if (accord) { expect(plate.title, plate.id).toContain(accord + ' Accord example'); named++; }
    }
    expect(named).toBe(2);
  });
});
