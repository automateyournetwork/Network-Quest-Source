// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-3a.ts';

const load = (file: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const id = (slug: string) => 'spec007:MODEL-' + slug;
const rig = (slug: string) => load('assets/spec007/characters/' + slug + '/rig.glb');
const room = (code: string) => load('assets/spec007/rooms/' + code + '/room.glb');
const all = (scene: Object3D) => scene.getObjectsByProperty('isObject3D', true);
function box(root: Object3D, name: string) {
  root.updateMatrixWorld(true); // A part can hang from another moving joint.
  return new Box3().setFromObject(root.getObjectByName(root.name + '_' + name)!, true);
}
/** Follow one point of a part, chosen in the rest pose. */
function follow(root: Object3D, name: string, score: (p: Vector3) => number) {
  const mesh = root.getObjectByName(root.name + '_' + name) as Mesh, points = mesh.geometry.attributes['position']!;
  const read = (i: number) => { root.updateMatrixWorld(true); return new Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld); };
  let best = 0;
  for (let i = 1; i < points.count; i++) if (score(read(i)) > score(read(best))) best = i;
  return () => read(best);
}
const visits = [['biff-the-hummingbird','W06'],['ripley','W07'],['prince-ripley-ii','W08'],
  ['professor-osprey','W09'],['professor-osprey','W22'],['dijkstra-the-spider','W09']] as const;
const cues: Record<string, Record<string, readonly [string, string]>> = {
  'biff-the-hummingbird': { W06: ['heartbeat','true'] }, ripley: { W07: ['sunk','true'] }, 'prince-ripley-ii': { W08: ['phase','proven'] },
  'professor-osprey': { W09: ['full','true'], W22: ['full','true'] }, 'dijkstra-the-spider': { W09: ['web','split'] },
};

it('registers the five new models once each', () => {
  expect(cast).toEqual(Object.fromEntries(Object.keys(cues).map(slug => [id(slug), 'assets/spec007/characters/' + slug + '/rig.glb'])));
  const folder = 'src/presentation/wilderness/scenery/library/';
  for (const file of readdirSync(folder).filter(f => f.endsWith('.ts') && f !== 'cast-3a.ts'))
    for (const key of Object.keys(cast)) expect(readFileSync(folder + file, 'utf8'), file).not.toContain(key + "'");
});

for (const [slug, code] of visits) {
  it(slug + ' takes only its disclosed cue in ' + code, async () => {
    const { scene, animations } = await rig(slug), root = scene.children[0]!, cue = cues[slug]![code];
    expect(root.userData['performance'].rooms).toEqual(cues[slug]);
    const take = casting(code, root, animations);
    expect(take && [take.key, take.value]).toEqual(cue);
    // The room source writes that attribute itself.
    if (cue) expect(readFileSync('src/app/wilderness/' + code + '.ts', 'utf8')).toContain("scene.dataset['" + cue[0] + "']");
    take?.dispose();
  });

  it(slug + ' stays inside its ' + code + ' mount on every frame', async () => {
    const { scene, animations } = await rig(slug), root = scene.children[0]!;
    const found = all((await room(code)).scene).filter(o => o.userData['mountId'] === id(slug));
    expect(found).toHaveLength(1);
    const [w, d, h] = found[0]!.userData['bounds'];
    root.userData['performance'].rooms = { [code]: ['probe', 'true'] };
    const take = casting(code, root, animations)!, whole = new Box3();
    for (let i = 0; i <= 18; i++) {
      take.sample(take.duration * i / 18);
      root.updateMatrixWorld(true);
      whole.union(new Box3().setFromObject(root, true));
    }
    expect(whole.min.y).toBeGreaterThan(-.001);
    expect(whole.min.y).toBeLessThan(.01);
    expect(whole.max.y).toBeLessThan(h + .001);
    expect(Math.max(-whole.min.x, whole.max.x)).toBeLessThan(w / 2 + .001);
    expect(whole.max.z - whole.min.z).toBeLessThan(d + .001);
    take.dispose();
    found[0]!.add(root);
    expect(root.getWorldPosition(new Vector3()).distanceTo(found[0]!.getWorldPosition(new Vector3()))).toBe(0);
  });
}

it('tips Ripley’s skiff off his palm', async () => {
  const { scene, animations } = await rig('ripley'), root = scene.children[0]!, take = casting('W07', root, animations)!;
  const mast = follow(root, 'skiff', p => p.y), keel = follow(root, 'skiff', p => -p.y);
  expect(mast().y - keel().y).toBeGreaterThan(.4);
  take.sample(take.duration);
  expect(Math.abs(mast().x - keel().x)).toBeGreaterThan(Math.abs(mast().y - keel().y));
  take.dispose();
});

it('keeps the prince behind his mask until the take, then clears both eyes', async () => {
  const { scene, animations } = await rig('prince-ripley-ii'), root = scene.children[0]!, take = casting('W08', root, animations)!;
  const mask = follow(root, 'mask_arm', p => p.x), brow = follow(root, 'head', p => p.y - 9 * Math.abs(p.x - .31));
  const gap = mask().y - brow().y, height = brow().y;
  take.sample(take.duration);
  expect(brow().y - height).toBeGreaterThan(.1);
  expect(mask().y - brow().y - gap).toBeGreaterThan(.2);
  take.dispose();
});

it('levels Osprey’s wings in both rooms', async () => {
  for (const code of ['W09','W22']) {
    const { scene, animations } = await rig('professor-osprey'), root = scene.children[0]!, take = casting(code, root, animations)!;
    const slope = () => Math.abs(box(root, 'wing_east').max.y - box(root, 'wing_west').max.y);
    const chalk = box(root, 'chalk_leg').max.y;
    expect(slope()).toBeGreaterThan(.3);
    take.sample(take.duration);
    expect(slope()).toBeLessThan(.1);
    expect(box(root, 'chalk_leg').max.y - chalk).toBeGreaterThan(.1);
    take.dispose();
  }
});

it('lifts two pairs of Dijkstra’s feet evenly, below the room’s web', async () => {
  const { scene, animations } = await rig('dijkstra-the-spider'), root = scene.children[0]!, take = casting('W09', root, animations)!;
  const sides = ['silk_west_shins','silk_east_shins'];
  for (const s of sides) expect(box(root, s).min.y).toBeLessThan(.02);
  take.sample(take.duration);
  const [west, east] = sides.map(s => box(root, s));
  expect(west!.min.y).toBeGreaterThan(.8);
  expect(west!.min.y).toBeCloseTo(east!.min.y, 4);
  expect(west!.max.y).toBeCloseTo(east!.max.y, 4);
  take.dispose();
});

it('folds Biff’s raised fans low and lifts his mallet', async () => {
  const { scene, animations } = await rig('biff-the-hummingbird'), root = scene.children[0]!, take = casting('W06', root, animations)!;
  const wings = ['wing_west','wing_east'], mallet = follow(root, 'mallet', p => p.x), low = mallet().y;
  const crown = box(root, 'head').max.y, before = wings.map(w => box(root, w));
  take.sample(take.duration);
  const after = wings.map(w => box(root, w));
  // Raised, the fans reach his crown. Folded, they stay below his eyes.
  for (const b of before) expect(b.max.y).toBeGreaterThan(crown - .1);
  for (const [i, a] of after.entries()) {
    expect(a.max.y).toBeLessThan(1.35);
    expect(before[i]!.min.y - a.min.y).toBeGreaterThan(.4);
  }
  expect(after[0]!.min.y).toBeCloseTo(after[1]!.min.y, 3);
  expect(mallet().y - low).toBeGreaterThan(.2);
  take.dispose();
});
