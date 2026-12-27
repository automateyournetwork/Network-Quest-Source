// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { connect, hooks } from '../../../docs/evidence/spec007/T212/hook.mjs';
import { finished, keys, next, scripts, skip, spoken, start, visible } from '../../../src/presentation/wilderness/endings';
import { portraitOf } from '../../../src/presentation/wilderness/portraits';
import { endings as narration } from '../../../src/app/wilderness/harbor-readings';

const code = readFileSync('src/presentation/wilderness/endings.ts', 'utf8');
const options = Object.keys(keys) as (keyof typeof keys)[];
const all = [...Object.values(scripts.ending), ...Object.values(scripts.debrief)];

describe('Endings · what plays for which verdict', () => {
  it('has one ending and one debrief for each of the four verdicts, and two kinds of debrief', () => {
    expect(options).toEqual(['spec007:EW-E1', 'spec007:EW-E2', 'spec007:EW-E3', 'spec007:EW-E4']);
    expect(Object.keys(narration)).toEqual(options);
    expect(new Set(Object.values(scripts.ending).map(s => s.id)).size).toBe(4);
    // The three delivery verdicts share one debrief. The closure has its own.
    expect(new Set(Object.values(scripts.debrief).map(s => s.title))).toEqual(new Set(['Safe debrief', 'Safe debrief · The Responsible Closure']));
    expect(scripts.debrief.road.beats).toEqual(scripts.debrief.worlds.beats);
    expect(scripts.debrief.closure.beats).not.toEqual(scripts.debrief.road.beats);
  });
  it('titles each ending exactly as the hearing does', () => {
    const titles = ['The Long Road Home', 'The Living Wilderness', 'The Master of Two Worlds', 'The Responsible Closure'];
    expect(options.map(o => scripts.ending[keys[o]].title)).toEqual(titles);
  });
  it('plays each installed W24 voice line for the verdict whose room cue it belongs to', () => {
    for (const option of options) {
      const key = keys[option];
      for (const script of [scripts.ending[key], scripts.debrief[key]]) {
        for (const cue of spoken(script)) {
          expect(cue, script.id).toBeDefined();
          // The line is listed by the room only once it has earned it.
          const values = cue!.after!.values;
          expect(values.includes(key) || cue!.after!.key === 'signed', script.id + ' ' + cue!.id).toBe(true);
        }
      }
    }
    const used = new Set(all.flatMap(s => spoken(s).map(c => c!.id.slice('spec007:VOICE-W24-'.length))));
    expect([...used].sort()).toEqual(['closure-log', 'delivery-log', 'long-road-home', 'living-wilderness', 'master-of-two-worlds',
      'missing-bundle', 'responsible-closure'].sort());
  });
  it('never gives the ending line of another verdict', () => {
    const own = (key: string) => spoken(scripts.ending[key as keyof typeof scripts.ending]).flatMap(c => c!.after!.values);
    for (const key of ['road', 'living', 'worlds', 'closure']) expect(own(key)).toEqual([key]);
    expect(spoken(scripts.debrief.closure).map(c => c!.after!.values.join())).toEqual(['closure', 'true']);
    expect(spoken(scripts.debrief.worlds).map(c => c!.after!.values.join())).toEqual(['road,living,worlds', 'true']);
  });
  it('gives every speaker an installed portrait and every scene a text picture', () => {
    for (const script of all) {
      expect(script.picture.length).toBeGreaterThan(30);
      for (const cue of spoken(script)) expect(portraitOf(cue!.speaker, 'W24'), cue!.speaker).toBeDefined();
    }
  });
  it('starts each ending with the room’s own narration and each debrief with a spoken line', () => {
    for (const s of Object.values(scripts.ending)) expect(s.beats.map(b => !!b.voice)).toEqual([false, true]);
    for (const s of Object.values(scripts.debrief)) expect(s.beats.every(b => b.voice)).toBe(true);
  });
});

describe('Endings · the skip and the steps', () => {
  it('starts on the first scene, steps one at a time and stops at the last', () => {
    let p = start;
    expect([visible(p, 3), finished(p, 3)]).toEqual([1, false]);
    p = next(p, 3);
    expect(visible(p, 3)).toBe(2);
    p = next(next(next(p, 3), 3), 3);
    expect([visible(p, 3), finished(p, 3)]).toEqual([3, true]);
  });
  it('shows every scene at once on a skip, and never loses one', () => {
    const p = skip(start);
    expect([visible(p, 4), finished(p, 4)]).toEqual([4, true]);
    expect(visible(skip(next(start, 4)), 4)).toBe(4);
    expect(visible({ seen: 0, skipped: false }, 4)).toBe(1);
    expect(visible({ seen: 99, skipped: false }, 4)).toBe(4);
    expect(finished(start, 1)).toBe(true);
  });
});

describe('Endings · what this file may and may not do', () => {
  it('uses sound only through the room’s own panels', () => {
    for (const word of ['AudioContext', 'new Audio', 'fetch(', 'XMLHttpRequest', 'setTimeout', 'setInterval', 'localStorage', 'sendBeacon'])
      expect(code, word).not.toContain(word);
  });
  it('marks one place for the Great Crossing and stops at it', () => {
    expect(code.split('T213 · THE GREAT CROSSING ATTACHES HERE').length).toBe(2);
    expect(code).toContain("box.dataset['slot'] = 'great-crossing'");
  });
  it('applies its room lines once each and changes nothing else in W24', () => {
    const path = 'src/app/wilderness/W24.ts', original = readFileSync(path, 'utf8');
    const done = connect(path, original);
    expect(connect(path, done)).toBe(done);
    expect(hooks[path]!).toHaveLength(5);
    // Taking the five lines back out leaves the room as it was, and putting them in again gives the same file.
    const stripped = hooks[path]!.reduce((c: string, [before, after]: string[]) => c.replace(after!, before!), done);
    expect(stripped).not.toContain('staged');
    expect(stripped).not.toContain('createEndings');
    expect(stripped).toContain("parts.push(...charter(doc,option,record.postern));");
    expect(connect(path, stripped)).toBe(done);
  });
});
