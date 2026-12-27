// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { connect, hooks } from '../../../docs/evidence/spec007/T213/hook.mjs';
import { bundles, finished, label, next, scenes, skip, start, visible, voice } from '../../../src/presentation/wilderness/crossing';
import { keys } from '../../../src/presentation/wilderness/endings';
import { portraitOf } from '../../../src/presentation/wilderness/portraits';
import { harborDoor } from '../../../src/state/wilderness/follow-up';
import { boundary } from '../../../src/app/wilderness/harbor-readings';

const code = readFileSync('src/presentation/wilderness/crossing.ts', 'utf8');
const options = Object.keys(keys) as (keyof typeof keys)[];
const all = (o: (typeof options)[number]) => scenes(o).flatMap(s => [s.title, ...s.words]).join(' ');

describe('Crossing · what it shows', () => {
  it('records the Quartermaster’s bundle log exactly as the forward contract does', () => {
    expect(bundles.received).toEqual([1, 3, 4, 3]);
    expect(bundles.missing).toEqual([2]);
    expect(bundles.question).toBe('Who makes sure everything arrives?');
    for (const o of options) expect(all(o)).toContain(bundles.question);
  });
  it('has three scenes for every verdict, and only the last differs by verdict', () => {
    for (const o of options) expect(scenes(o)).toHaveLength(3);
    expect(scenes('spec007:EW-E1')).toEqual(scenes('spec007:EW-E3'));
    expect(scenes('spec007:EW-E1').slice(0, 2)).toEqual(scenes('spec007:EW-E4').slice(0, 2));
    expect(scenes('spec007:EW-E1')[2]).not.toEqual(scenes('spec007:EW-E4')[2]);
    expect(all('spec007:EW-E4')).toContain('Responsible Closure');
  });
  it('is labeled a future boundary that is not playable, and the shared state agrees', () => {
    expect(harborDoor).toMatchObject({ layer: 4, status: 'future boundary', playable: false });
    expect(label.badge).toMatch(/^Future boundary · Layer 4 · not in this build$/);
    expect(label.promise).toMatch(/nothing to play/);
    expect(boundary).toContain('future boundary');
    expect(boundary).toContain('no passage or transport puzzle');
  });
  it('promises nothing playable and names no transport mechanism or answer', () => {
    for (const o of options) {
      expect(all(o) + label.promise).not.toMatch(/\b(coming soon|next level|available now|sequence number|retransmi\w*|acknowledg\w*|handshake|window size|TCP|UDP)\b/i);
      expect(all(o)).not.toMatch(/\b(play|unlock|buy|sail|sails)\b/i);
    }
    expect(label.promise).toMatch(/^There is nothing to play/);
  });
  it('speaks only the installed missing-bundle line, with the Quartermaster’s portrait', () => {
    const cue = voice('missing-bundle');
    expect(cue?.speaker).toBe('The Quartermaster');
    expect(portraitOf(cue!.speaker, 'W24')).toBeDefined();
    expect(scenes('spec007:EW-E1').filter(s => s.voice).map(s => s.voice)).toEqual(['missing-bundle']);
    // Playable at the debrief on every verdict (its room cue is "signed").
    expect(cue!.after).toMatchObject({ key: 'signed', values: ['true'] });
  });
});

describe('Crossing · the skip and the steps', () => {
  it('steps one scene at a time and stops at the last', () => {
    let p = start;
    expect([visible(p, 3), finished(p, 3)]).toEqual([1, false]);
    p = next(next(next(p, 3), 3), 3);
    expect([visible(p, 3), finished(p, 3)]).toEqual([3, true]);
  });
  it('shows every scene on a skip and never loses one', () => {
    expect([visible(skip(start), 3), finished(skip(start), 3)]).toEqual([3, true]);
    expect(visible({ seen: 0, skipped: false }, 3)).toBe(1);
    expect(visible({ seen: 9, skipped: false }, 3)).toBe(3);
  });
});

describe('Crossing · what this file may and may not do', () => {
  it('uses no sound, network, storage or timers of its own, and writes no state', () => {
    for (const word of ['AudioContext', 'new Audio', 'fetch(', 'XMLHttpRequest', 'setTimeout', 'setInterval', 'localStorage', 'sessionStorage', 'sendBeacon', 'indexedDB'])
      expect(code, word).not.toContain(word);
    expect(code).not.toMatch(/state\/wilderness\/(?!follow-up|verdict)/);
  });
  it('attaches to endings.ts at the marked place with six lines that apply once and strip cleanly', () => {
    const path = 'src/presentation/wilderness/endings.ts', original = readFileSync(path, 'utf8');
    const done = connect(path, original);
    expect(connect(path, done)).toBe(done);
    expect(hooks[path]!).toHaveLength(6);
    expect(done).toContain('crossing?.mount(box, option);');
    // The marker stays, and the mount sits after it is meant to.
    expect(done.split('T213 · THE GREAT CROSSING ATTACHES HERE').length).toBe(2);
    const stripped = hooks[path]!.reduce((c: string, [before, after]: string[]) => c.replace(after!, before!), done);
    expect(stripped).not.toContain('createCrossing');
    expect(stripped).not.toContain('crossing?.');
    expect(connect(path, stripped)).toBe(done);
  });
});
