// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import cues from '../../../src/presentation/wilderness/sound/rooms-3.json' with { type: 'json' };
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
const phases = (...names: string[]) => names.map(phase => ({ phase }));

describe('Room sound · W13 to W18 moments', () => {
  it('gives each of the twenty effects one exact moment', () => {
    expect(placed).toHaveLength(20);
    for (const { when } of placed) expect(when.to).toBeTruthy();
  });

  it('stays silent for a wrong answer and the fresh attempt after it', () => {
    expect(walk('W13', ...phases('repair', 'failed', 'ready', 'diagnose')).flat()).toEqual([]);
    expect(walk('W13', ...phases('resolve', 'failed', 'ready')).flat()).toEqual([]);
    expect(walk('W14', ...phases('choose', 'failed', 'ready')).flat()).toEqual([]);
    expect(walk('W14', ...phases('remove', 'failed', 'ready')).flat()).toEqual([]);
    expect(walk('W15', ...phases('relay', 'failed', 'ready')).flat()).toEqual([]);
    expect(walk('W18', ...phases('ready', 'failed', 'ready')).flat()).toEqual([]);
  });

  it('follows the steps the rooms disclose', () => {
    expect(walk('W13', ...phases('repair', 'inherit', 'resolve', 'loop', 'compare', 'proven')))
      .toEqual([['greet'], [], ['wing'], [], []]);
    expect(walk('W14', ...phases('ready', 'choose', 'remove', 'origins', 'compare', 'proven')))
      .toEqual([['seal'], ['lectern'], ['sash'], [], []]);
    const no = { tables: 'false', bound: 'false', books: 'false' }, all = { tables: 'true', bound: 'true', books: 'true' };
    expect(walk('W15', { phase: 'ready', ...no }, { phase: 'plan', ...no }, { phase: 'relay', ...all },
      { phase: 'compare', ...all }, { phase: 'proven', ...all }))
      .toEqual([['policy-leaf'], ['drawer', 'binding', 'return-book'], [], []]);
    // The labels are heard in the order they travel.
    expect(walk('W18', ...phases('ready', 'compare', 'proven')))
      .toEqual([['punch', 'change-tag', 'claw', 'platform'], []]);
  });

  it('measures a long letter without passing it, and needs a listener for a receipt', () => {
    const start = { limit: 'false', song: 'false', sample: 'false' };
    expect(walk('W17', start, { ...start, limit: 'true' }, start, { ...start, limit: 'true', song: 'true' }))
      .toEqual([['gauge'], [], ['gauge', 'small']]);
    const seat = { filed: 'false', report: 'false', receipt: 'false' };
    expect(walk('W16', seat, { ...seat, report: 'true' }, { ...seat, report: 'true', receipt: 'true' }, seat))
      .toEqual([['join'], ['receipt'], []]);
  });
});
