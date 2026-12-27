// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { ironStop, ironTrail, ironWalk } from '../../src/ui/iron-walk';

function model(path: string) {
  const bytes = Uint8Array.from(readFileSync('public/assets/' + path + '.glb'));
  return new GLTFLoader().parseAsync(bytes.buffer, '');
}

async function stage(code = 'C01') {
  let frame: FrameRequestCallback | undefined;
  const city = { dataset: { motion: 'system' } };
  const system = { matches: false };
  const doc = Object.assign(new EventTarget(), { defaultView: {
    matchMedia: () => system,
    requestAnimationFrame(callback: FrameRequestCallback) { frame = callback; return 1; },
    cancelAnimationFrame() { frame = undefined; },
    performance: { now: () => 0 },
  } });
  const canvas = { ownerDocument: doc, closest: () => city, dataset: {} } as unknown as HTMLCanvasElement;
  const [walker, scout] = await Promise.all([model('models/CH01'), model('models/CH03')]);
  const tailoring = new Object3D(), boots = new Object3D(), wings = new Object3D();
  const controller = new AbortController();
  const travel = ironWalk(canvas, walker, scout, tailoring, { boots, wings },
    () => {}, () => { throw Error('walk failed'); }, controller.signal, code);
  return {
    travel, city, walker, scout, tailoring, boots, wings, doc, system, canvas,
    pending: () => !!frame,
    tick(now: number) {
      const next = frame;
      frame = undefined;
      next!(now);
    },
  };
}

for (let i = 1; i <= 12; i++) {
  const code = 'C' + String(i).padStart(2, '0');
  it(code + ' walks and flies between stations, survives redraw and leaves no loop at rest', async () => {
    const room = await model('spec002/rooms/' + code + (i === 9 ? '/canopy' : '/room'));
    const { travel, tick, walker, scout, tailoring, boots, wings, pending } = await stage(code);
    const point = (id: string) => room.scene.getObjectByName(code + '_' + id)!.position;
    const place = (name: string) => travel.place(point('walk_' + name), point('photon_' + name), .36, -.36, false, name);
    place('entry');
    expect(pending()).toBe(false);
    for (const mark of i === 9 ? ['A', 'B', 'C'] : ['0', '1', '2']) {
      const start = walker.scene.position.clone();
      const { stop: end, hover } = ironStop(code, mark, point('walk_' + mark), point('photon_' + mark));
      if (code === 'C09') {
        const publicWalk = { A: [0, .002, 1.11], B: [-8.53, .002, -1.01], C: [6.56, .002, 1.58] };
        expect(end.toArray()).toEqual(publicWalk[mark as keyof typeof publicWalk]);
        expect(point('walk_' + mark).z).toBeLessThan(-1.5);
      } else if (code === 'C03' && mark === '1') {
        expect(end.z).toBe(.11);
        expect(point('walk_1').z).toBeLessThan(-.5);
      } else {
        expect(end).toEqual(point('walk_' + mark));
        expect(hover).toEqual(point('photon_' + mark));
      }
      const path = ironTrail(code, start, end);
      const mid = Math.max(.36, path.getLength() / 5.4) * 500;
      place(mark);
      tick(mid);
      expect(walker.scene.position.distanceTo(path.getPointAt(.5))).toBeLessThan(.0001);
      expect(tailoring.position).toEqual(walker.scene.position);
      expect(boots.position.x).toBe(tailoring.position.x);
      expect(wings.position.x).toBe(scout.scene.position.x);
      place(mark);
      tick(mid * 2 + 1);
      expect(walker.scene.position).toEqual(end);
      expect(scout.scene.position.distanceTo(hover)).toBeLessThan(.0001);
      expect(tailoring.rotation.y).toBe(.36);
      expect(pending()).toBe(false);
    }
    travel.dispose();
  });
}

it('holds on backgrounding, redirects from the current pose and respects motion settings and cleanup', async () => {
  const { travel, tick, walker, city, doc, system, pending } = await stage();
  const place = (x: number, low = false) => travel.place(new Vector3(x), new Vector3(x + 1), .36, -.36, low, String(x));
  place(0);
  place(10);
  tick(500);
  doc.dispatchEvent(new Event('visibilitychange'));
  tick(8000);
  expect(walker.scene.position.x).toBeCloseTo(2.7);
  place(-4);
  expect(walker.scene.position.x).toBeCloseTo(2.7);
  city.dataset.motion = 'on';
  tick(8200);
  expect(walker.scene.position.x).toBe(-4);
  expect(pending()).toBe(false);
  city.dataset.motion = 'system';
  system.matches = true;
  place(2);
  expect(pending()).toBe(false);
  system.matches = false;
  place(4, true);
  expect(pending()).toBe(false);
  place(7);
  expect(pending()).toBe(true);
  travel.dispose();
  expect(pending()).toBe(false);
});

it('turns into the aisle, keeps the current heading on reversal and lets Photon swap shoulders', async () => {
  const { travel, tick, walker, scout, tailoring, canvas, pending } = await stage();
  const place = (x: number, side: number) => travel.place(new Vector3(x), new Vector3(x + side), -.36, .36, false, String(x));
  place(0, 1);
  place(5.4, -1);
  expect(walker.scene.rotation.y).toBe(-.36);
  tick(80);
  expect(walker.scene.rotation.y).toBeGreaterThan(-.36);
  expect(walker.scene.rotation.y).toBeLessThan(Math.PI / 2);
  tick(500);
  expect(walker.scene.rotation.y).toBeCloseTo(Math.PI / 2);
  expect(scout.scene.position.distanceTo(walker.scene.position)).toBeGreaterThan(.9);
  expect(canvas.dataset['playerFoot']).toBe('2.700,0.000,0.000');
  place(0, 1);
  expect(walker.scene.position.x).toBeCloseTo(2.7);
  expect(tailoring.rotation.y).toBeCloseTo(Math.PI / 2);
  tick(250);
  expect(walker.scene.rotation.y).toBeCloseTo(-Math.PI / 2);
  tick(500);
  expect(walker.scene.rotation.y).toBe(-.36);
  expect(canvas.dataset['walking']).toBeUndefined();
  expect(pending()).toBe(false);
  travel.dispose();
});
