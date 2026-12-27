// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { Object3D } from 'three';
import { frameClock } from '../../../src/presentation/wilderness/scenery/clock.ts';
import { choose, register } from '../../../src/presentation/wilderness/scenery/library.ts';
import { pose } from '../../../src/presentation/wilderness/scenery/pose.ts';

/** A window whose frames advance only when the test asks. */
function page() {
  const frames = new Map<number, FrameRequestCallback>();
  let now = 0, serial = 0;
  return {
    frames,
    win: {
      performance: { now: () => now },
      requestAnimationFrame(step: FrameRequestCallback) { frames.set(++serial, step); return serial; },
      cancelAnimationFrame(id: number) { frames.delete(id); },
    },
    tick(ms = 16) {
      now += ms;
      const due = [...frames.values()];
      frames.clear();
      for (const step of due) step(now);
    },
  };
}
afterEach(() => { vi.unstubAllGlobals(); });

it('runs every due step in one native frame and draws once after them', () => {
  const { win, frames, tick } = page(), order: string[] = [];
  const clock = frameClock(win, () => order.push('draw'));
  for (const name of ['walk','cue','gesture']) clock.requestAnimationFrame(() => { order.push(name); clock.redraw(); });
  clock.redraw();
  clock.redraw();
  expect(frames.size).toBe(1);
  tick();
  expect(order).toEqual(['walk','cue','gesture','draw']);
  expect(frames.size).toBe(0);
  tick(500);
  expect(order).toHaveLength(4);
});

it('keeps native cancellation, defers a new step and forgets work on disposal', () => {
  const { win, frames, tick } = page(), order: string[] = [], draw = vi.fn();
  const clock = frameClock(win, draw);
  let second = 0;
  clock.requestAnimationFrame(() => { order.push('first'); clock.cancelAnimationFrame(second);
    clock.requestAnimationFrame(() => order.push('later')); });
  second = clock.requestAnimationFrame(() => order.push('cancelled'));
  tick();
  expect(order).toEqual(['first']);
  tick();
  expect(order).toEqual(['first','later']);
  expect(draw).not.toHaveBeenCalled();
  clock.cancelAnimationFrame(clock.requestAnimationFrame(() => order.push('never')));
  expect(frames.size).toBe(0);
  clock.redraw();
  clock.flush();
  expect(draw).toHaveBeenCalledTimes(1);
  expect(frames.size).toBe(0);
  clock.requestAnimationFrame(() => order.push('retired'));
  clock.redraw();
  clock.dispose();
  expect(frames.size).toBe(0);
  clock.requestAnimationFrame(() => order.push('retired'));
  clock.redraw();
  clock.flush();
  tick();
  expect(order).toEqual(['first','later']);
  expect(draw).toHaveBeenCalledTimes(1);
});

it('still draws and keeps later frames when one step throws', () => {
  const { win, frames, tick } = page(), draw = vi.fn();
  const clock = frameClock(win, draw);
  clock.requestAnimationFrame(() => { clock.redraw(); throw Error('step'); });
  expect(() => tick()).toThrow('step');
  expect(frames.size).toBe(1);
  tick();
  expect(draw).toHaveBeenCalledTimes(1);
});

it('moves eleven cued parts with one draw per frame, reverses and lands exactly', () => {
  const { win, frames, tick } = page(), draw = vi.fn();
  const observer = { refresh: () => {} };
  vi.stubGlobal('MutationObserver', class {
    constructor(refresh: () => void) { observer.refresh = refresh; }
    observe() {}
    disconnect() {}
  });
  const room = new Object3D();
  const parts = Array.from({ length: 11 }, (_, i) => {
    const part = new Object3D();
    part.position.set(i, 1, 2);
    part.userData = { cue: 'open', value: 'true', effect: i % 2 ? 'raise' : 'across', by: .5 + i };
    room.add(part);
    return part;
  });
  const section = { dataset: { open: 'false' } as Record<string, string>, ownerDocument: { defaultView: win } } as unknown as HTMLElement;
  const canvas = { dataset: {} } as unknown as HTMLCanvasElement;
  let reduced = false;
  const clock = frameClock(win, draw);
  const effect = pose(room, section, canvas, () => reduced, clock.redraw, clock);
  const set = (open: boolean) => { section.dataset['open'] = String(open); observer.refresh(); };
  const offset = () => parts.map((p, i) => i % 2 ? p.position.y - 1 : p.position.x - i);
  expect(frames.size).toBe(0);
  set(true);
  let ticks = 0;
  while (frames.size) { tick(); ticks++; }
  expect(ticks).toBeGreaterThan(20);
  expect(draw).toHaveBeenCalledTimes(ticks);
  offset().forEach((d, i) => expect(d).toBeCloseTo(.5 + i, 12));
  set(false);
  for (let i = 0; i < 8; i++) tick();
  const middle = offset();
  expect(middle[0]).toBeGreaterThan(0);
  expect(middle[0]).toBeLessThan(.5);
  set(true);
  expect(offset()).toEqual(middle);
  while (frames.size) tick();
  offset().forEach((d, i) => expect(d).toBeCloseTo(.5 + i, 12));
  draw.mockClear();
  reduced = true;
  set(false);
  expect(offset()).toEqual(parts.map(() => 0));
  tick();
  expect(draw).toHaveBeenCalledTimes(1);
  expect(frames.size).toBe(0);
  reduced = false;
  set(true);
  tick();
  effect.dispose();
  clock.dispose();
  expect(frames.size).toBe(0);
});

it('lets one room choose its own file and refuses real duplicates', () => {
  const id = 'spec007:PROP-discard-funnel';
  const shared = register([{ [id]: 'assets/spec007/props/W06/props.glb', other: 'assets/other.glb' }]);
  const own = { W24: { [id]: 'assets/spec007/props/W24/reuse/discard-funnel.glb' } } as const;
  expect(choose('W24', shared, [own]).get(id)).toBe(own.W24[id]);
  expect(choose('W24', shared, [own]).get('other')).toBe('assets/other.glb');
  expect(choose('W06', shared, [own]).get(id)).toBe('assets/spec007/props/W06/props.glb');
  expect(choose('W24', shared, []).get(id)).toBe('assets/spec007/props/W06/props.glb');
  expect(shared.get(id)).toBe('assets/spec007/props/W06/props.glb');
  expect(() => choose('W24', shared, [own, { W24: { [id]: 'assets/second.glb' } }])).toThrow('Duplicate assembly ' + id + ' in W24');
  expect(() => choose('W24', shared, [{ W24: { [id]: 'assets/spec007/props/W06/props.glb' } }])).toThrow('Duplicate assembly');
  expect(() => choose('W24', shared, [{ ['W2' as 'W02']: {} }])).toThrow('Unknown room');
  expect(() => register([{ [id]: 'assets/a.glb' }, { [id]: 'assets/b.glb' }])).toThrow('Duplicate assembly ' + id);
});
