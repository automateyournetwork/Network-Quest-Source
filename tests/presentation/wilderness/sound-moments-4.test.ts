// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import cues from '../../../src/presentation/wilderness/sound/rooms-4.json' with { type: 'json' };
import { crossed, type Trigger } from '../../../src/presentation/wilderness/sound/observations';

const placed = cues.flatMap(cue => 'when' in cue && cue.when
  ? [{ name: cue.path.split('/').slice(-2).join('/').replace('.mp3', ''), when: cue.when as Trigger }] : []);
type Reading = Record<string, string>;
/** Walk a room through its readings and name the effects each step plays. */
function walk(room: string, ...steps: Reading[]) {
  const own = placed.filter(p => p.name.startsWith(room));
  return steps.slice(1).map((next, i) => own.filter(({ when }) =>
    crossed(when, steps[i]![when.key], next[when.key])).map(p => p.name.slice(4)));
}
const count = (key: string, ...numbers: number[]) => numbers.map(n => ({ [key]: String(n) }));

describe('Room sound · W19 to W24 moments', () => {
  it('gives each of the twenty effects one exact moment', () => {
    expect(placed).toHaveLength(20);
    for (const { when } of placed) expect(when.to).toBeTruthy();
  });

  it('follows accepted seals, checks and readings in the Dominion', () => {
    expect(walk('W19', ...count('seals', 0, 1, 2, 3, 4, 5, 6)))
      .toEqual([['collapse'], [], ['cut-rune'], [], ['align'], []]);
    expect(walk('W20', { checks: '0', free: 'false' }, { checks: '1', free: 'false' }, { checks: '2', free: 'true' },
      { checks: '3', free: 'true' }, { checks: '4', free: 'true' })).toEqual([[], ['ferry'], ['rope'], []]);
    expect(walk('W22', { tests: '0', full: 'false' }, { tests: '1', full: 'false' }, { tests: '2', full: 'true' },
      { tests: '3', full: 'true' }, { tests: '4', full: 'true' })).toEqual([[], ['adjacent'], ['fracture', 'rebuild'], []]);
    expect(walk('W23', { readings: '0', joined: 'false' }, { readings: '1', joined: 'false' }, { readings: '2', joined: 'true' },
      { readings: '3', joined: 'true' })).toEqual([['answer-dns'], ['bridge', 'return-current'], []]);
  });

  it('stays silent for a wrong answer, which leaves every count in place, and for a fresh attempt', () => {
    expect(walk('W19', ...count('seals', 0, 0, 0)).flat()).toEqual([]);
    expect(walk('W20', ...count('checks', 2, 2)).flat()).toEqual([]);
    expect(walk('W22', { tests: '2', full: 'true' }, { tests: '0', full: 'false' }).flat()).toEqual([]);
    expect(walk('W23', { readings: '1', joined: 'false' }, { readings: '0', joined: 'false' }).flat()).toEqual([]);
  });

  it('reads a published value once while it stays the same', () => {
    for (const { when } of placed) expect(crossed(when, when.to, when.to)).toBe(false);
  });

  it('names each lantern frame when it is shown, whatever the prediction', () => {
    const seen = (...names: string[]) => names.map(name => ({ seen: name }));
    expect(walk('W21', {}, ...seen('arp.ask', 'arp.answer', 'group.derived', 'ns.lookup', 'na.answer')))
      .toEqual([['call'], ['stamp'], ['shoal'], ['fan'], ['pearl']]);
    expect(walk('W21', { place: 'shoal' }, { place: 'dock' }, { place: 'shoal' })).toEqual([['hinge'], []]);
  });

  it('gives every ending of W24 the same seal and judges none', () => {
    const open = { out: 'false', reply: 'false', signed: 'false' };
    // The leak carries the letter away. The gap lets it land without an answer.
    const plans = { leak: open, gap: { ...open, out: 'true' }, both: { ...open, out: 'true', reply: 'true' } };
    expect(walk('W24', open, plans.leak).flat()).toEqual([]);
    expect(walk('W24', open, plans.gap).flat()).toEqual(['outward']);
    expect(walk('W24', open, plans.both).flat()).toEqual(['outward', 'reply']);
    for (const plan of Object.values(plans)) expect(walk('W24', plan, { ...plan, signed: 'true' }).flat()).toEqual(['file']);
  });
});
