// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { wildernessSlotSummary } from '../../../src/ui/wilderness/slot.ts';

function load(name: string): WildernessSnapshot {
  return JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
}

describe('T067 · one slot across three realms', () => {
  it('describes each realm without presenting the retired choices as active', () => {
    const original = load('maximum');
    const before = JSON.stringify(original);
    const view = wildernessSlotSummary(original)!;
    expect(view.location).toBe('Wilderness · W24');
    expect(view.underworld).toContain('R12 · Last outcome E02 (copper)');
    expect(view.city).toContain('C12 · Span Works · IC-E1');
    expect(view.crossing).toMatch(/Handover filed/);
    expect(view.wilderness).toMatch(/W24.*IC-E1.*Link-State Accord.*EW-E3 · The Master of Two Worlds/);
    expect(view.history).toEqual([
      'Run 1 · Segment 1 · Link-State Accord · EW-E1 · The Long Road Home',
      'Run 2 · Segment 1 · DUAL Accord · EW-E2 · The Living Wilderness',
    ]);
    expect(JSON.stringify(original)).toBe(before);
  });
  it('distinguishes the direct start from earning either earlier visit', () => {
    const view = wildernessSlotSummary(load('minimum'))!;
    expect(view.underworld).toBe('Unvisited');
    expect(view.city).toBe('Unvisited');
    expect(view.wilderness).toBe('W01 · Origin Direct start · supplied letter · The Blank Atlas · No accord · No verdict');
    expect(view.crossing).toMatch(/needs a signed service ruling/);
  });
  it('keeps an unstarted expedition separate from W01', () => {
    const view = wildernessSlotSummary(load('unstarted'))!;
    expect(view.location).toBe('Underworld · R01');
    expect(view.wilderness).toBe('Unvisited');
  });
  it.each([['archive','archived copy'], ['compact','supplied example']] as const)(
    'shows the current shutdown independently of the %s letter', (name, letter) => {
      const view = wildernessSlotSummary(load(name))!;
      expect(view.city).toContain('IC-E3');
      expect(view.crossing).toContain('seals the Postern');
      expect(view.wilderness).toContain('Dead Letter · ' + letter);
    });
  it.each(['returned', 'replayed'])('labels choices as historical after %s', name => {
    const view = wildernessSlotSummary(load(name))!;
    expect(view.history).toEqual(name === 'returned'
      ? ['Run 1 · Segment 1 · Link-State Accord · EW-E4 · The Responsible Closure']
      : ['Run 1 · Segment 1 · DUAL Accord · No verdict', 'Run 1 · Segment 2 · No accord · No verdict']);
    expect(view.wilderness).toContain('No accord · No verdict');
    expect(view.location).toContain(name === 'returned' ? 'W09' : 'W01');
  });
  it('never projects an unverified room, signature or schema', () => {
    const sample = load('maximum');
    const run = sample.episodes.spec007.activeRun!;
    const replaced = { ...run, activeSegment: { ...run.activeSegment, proofs:{} } };
    for (const activeRun of [replaced, { ...run,roomId:'spec007:W25' }]) {
      expect(wildernessSlotSummary({ ...sample, episodes:{ ...sample.episodes,
        spec007:{ ...sample.episodes.spec007, activeRun } } })).toBeNull();
    }
    const future = load('maximum');
    Object.assign(future, { saveSchemaVersion:4 });
    expect(wildernessSlotSummary(future)).toBeNull();
  });
});
