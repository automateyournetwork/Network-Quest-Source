// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import first from '../../../src/presentation/wilderness/scenery/library/cast-1a.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-1b.ts';

const load = (file: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const id = (slug: string) => 'spec007:MODEL-' + slug;
const rig = (slug: string) => load('assets/spec007/characters/' + slug + '/rig.glb');
const room = (code: string) => load('assets/spec007/rooms/' + code + '/room.glb');
const mounts = (scene: Object3D, key: string) => scene.getObjectsByProperty('isObject3D', true).filter(o => o.userData['mountId'] === key);
const at = (root: Object3D, name: string) => root.getObjectByName(root.name + '_' + name)!.getWorldPosition(new Vector3());

it('registers only the two new models and leaves the W05 cast in its room', async () => {
  expect(cast).toEqual(Object.fromEntries(['count-downula','gary-the-gateway'].map(slug =>
    [id(slug), 'assets/spec007/characters/' + slug + '/rig.glb'])));
  expect(Object.keys(first).filter(key => key in cast)).toEqual([]);
  const { scene } = await room('W05');
  for (const slug of ['echo-the-bat','professor-ribbit','fibber']) {
    expect(cast).not.toHaveProperty([id(slug)]);
    expect(scene.getObjectsByProperty('isObject3D', true).filter(o => o.userData['assetId'] === id(slug)).map(o => o.name))
      .toEqual(['W05_' + slug.replaceAll('-', '_')]);
  }
});

it('stamps Gary’s receipt only for the opened letter and leaves the slip on the floor', async () => {
  const { scene, animations } = await rig('gary-the-gateway');
  const root = scene.children[0]!, take = casting('W01', root, animations)!;
  expect([take.key, take.value]).toEqual(['opened', 'true']);
  const rest = at(root, 'stamp_foot');
  let raised = 0;
  for (let i = 0; i <= 18; i++) {
    take.sample(take.duration * i / 18);
    raised = Math.max(raised, at(root, 'stamp_foot').y - rest.y);
    expect(new Box3().setFromObject(root, true).min.y).toBeGreaterThan(-.001);
  }
  expect(raised).toBeGreaterThan(.1);
  // The finished still shows the impression, so the foot must stay up.
  expect(at(root, 'stamp_foot').y - rest.y).toBeGreaterThan(.1);
  // Frame 8 is the contact. The foot returns to its exact floor height there.
  take.sample(7 / 24);
  expect(at(root, 'stamp_foot').distanceTo(rest)).toBeLessThan(.0001);
  take.dispose();
});

it('snuffs one of the Count’s eight candles only after the send', async () => {
  const { scene, animations } = await rig('count-downula');
  const root = scene.children[0]!, take = casting('W01', root, animations)!;
  expect([take.key, take.value]).toEqual(['sent', 'true']);
  const light = at(root, 'first_light'), bell = at(root, 'snuffer');
  take.sample(take.duration);
  // The flame drops inside its own candle while the bell covers the wick.
  expect(light.y - at(root, 'first_light').y).toBeCloseTo(.115, 4);
  expect(bell.y - at(root, 'snuffer').y).toBeCloseTo(.245, 4);
  expect(animations[0]!.tracks.map(t => t.name.split('.')[0]!.replace(root.name + '_', '')).sort())
    .toEqual(['first_light', 'head', 'head', 'snuffer']);
  take.sample(0);
  expect(at(root, 'first_light').distanceTo(light)).toBeLessThan(.0001);
  take.dispose();
});

for (const [slug, code] of [['gary-the-gateway','W01'],['count-downula','W01'],['count-downula','W07'],['count-downula','W24']] as const) {
  it(slug + ' fits its mount in ' + code, async () => {
    const { scene, animations } = await rig(slug), root = scene.children[0]!;
    const [mount, ...extra] = mounts((await room(code)).scene, id(slug));
    expect(extra).toEqual([]);
    const [w, d, h] = mount!.userData['bounds'];
    const take = casting(code, root, animations);
    expect(!!take).toBe(code === 'W01');
    for (let i = 0; i <= (take ? 18 : 0); i++) {
      take?.sample(take.duration * i / 18);
      root.updateMatrixWorld(true);
      const box = new Box3();
      root.traverse(o => {
        if (!(o instanceof Mesh)) return;
        const xyz = o.geometry.attributes['position']!, v = new Vector3();
        for (let k = 0; k < xyz.count; k++) {
          v.fromBufferAttribute(xyz, k).applyMatrix4(o.matrixWorld);
          // The W01 working height ends at his toes. The slim rod rises
          // through the lane hook to meet the branch and spar elsewhere.
          if (slug === 'count-downula' && code === 'W01' && v.y > h + .001) {
            expect(Math.max(Math.abs(v.x), Math.abs(v.z))).toBeLessThan(.15);
            expect(v.y).toBeLessThan(2.41);
          } else box.expandByPoint(v);
        }
      });
      expect(box.min.y).toBeGreaterThan(-.001);
      expect(box.min.y).toBeLessThan(.06);
      expect(box.max.y).toBeLessThan(h + .001);
      expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(w / 2 + .001);
      expect(box.max.z - box.min.z).toBeLessThan(d + .001);
    }
    take?.dispose();
    mount!.add(root);
    expect(root.getWorldPosition(new Vector3()).distanceTo(mount!.getWorldPosition(new Vector3()))).toBe(0);
  });
}
