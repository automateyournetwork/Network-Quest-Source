// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-2a.ts';

const load = (file: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const id = (slug: string) => 'spec007:MODEL-' + slug;
const pair = 'assets/spec007/characters/henry-and-harriet/rig.glb';
const files = { maskwell: 'assets/spec007/characters/maskwell/rig.glb', henry: pair, harriet: pair } as const;
type Slug = keyof typeof files;
const room = (code: string) => load('assets/spec007/rooms/' + code + '/room.glb');
const tagged = (scene: Object3D, field: string, key: string) =>
  scene.getObjectsByProperty('isObject3D', true).filter(o => o.userData[field] === key);
const at = (root: Object3D, name: string) => root.getObjectByName(root.name + '_' + name)!;
async function rig(slug: Slug) {
  const { scene, animations } = await load(files[slug]);
  const [root, ...extra] = tagged(scene, 'assetId', id(slug));
  expect(extra).toEqual([]);
  return { root: root!, animations };
}

it('registers only the three new models and leaves the W05 cast in its room', async () => {
  expect(cast).toEqual(Object.fromEntries(Object.entries(files).map(([slug, file]) => [id(slug), file])));
  const { scene } = await room('W05');
  for (const slug of ['adjacent-annie', 'lady-ada', 'longshot']) {
    expect(cast).not.toHaveProperty([id(slug)]);
    expect(tagged(scene, 'assetId', id(slug)).map(o => o.name)).toEqual(['W05_' + slug.replaceAll('-', '_')]);
  }
});

it('gives each character one mount in the whole Wilderness', async () => {
  const seen: Record<string, string[]> = {};
  const rooms = readdirSync('public/assets/spec007/rooms').filter(code => /^W\d\d$/.test(code)).sort();
  expect(rooms).toHaveLength(24);
  for (const code of rooms) {
    // Read the glTF header only. Mount IDs live in the node extras.
    const data = readFileSync('public/assets/spec007/rooms/' + code + '/room.glb');
    const { nodes } = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { nodes: { extras?: { mountId?: string } }[] };
    for (const { extras } of nodes) if (extras?.mountId && extras.mountId in cast) (seen[extras.mountId] ??= []).push(code);
  }
  expect(seen).toEqual({ [id('maskwell')]: ['W02'], [id('henry')]: ['W03'], [id('harriet')]: ['W03'] });
});

it('gives the two hippos one skeleton, separate meshes and separate takes', async () => {
  const henry = await rig('henry'), harriet = await rig('harriet');
  const joints = (root: Object3D) => root.getObjectsByProperty('isObject3D', true)
    .map(o => o.name.slice(root.name.length + 1)).filter(Boolean).sort();
  expect(joints(henry.root)).toEqual(['ear_l', 'ear_r', 'foot', 'head', 'jaw', 'lid_l', 'lid_r']);
  expect(joints(harriet.root)).toEqual(joints(henry.root));
  const sizes = [henry, harriet].map(({ root }) => new Box3().setFromObject(root, true).getSize(new Vector3()));
  // Broad and low against narrow and tall.
  expect(sizes[0]!.x / sizes[0]!.y).toBeGreaterThan(1.2);
  expect(sizes[1]!.x / sizes[1]!.y).toBeLessThan(1);
  const takes = [henry, harriet].map(({ root, animations }) => casting('W03', root, animations)!);
  expect(takes.map(t => [t.key, t.value])).toEqual([['active', 'Harriet'], ['active', 'Harriet']]);
  expect(new Set(henry.animations.map(a => a.name)).size).toBe(2);
  takes.forEach(t => t.dispose());
});

it('keeps both hippos level and awake until the room names Harriet', async () => {
  for (const slug of ['henry', 'harriet'] as const) {
    const { root, animations } = await rig(slug);
    const take = casting('W03', root, animations)!;
    take.sample(0);
    root.traverse(o => { if (o !== root) expect(o.quaternion.angleTo(root.quaternion)).toBeLessThan(1e-6); });
    take.dispose();
  }
  const { root, animations } = await rig('harriet'), take = casting('W03', root, animations)!;
  const rest = at(root, 'foot').getWorldPosition(new Vector3());
  let lift = 0;
  for (let i = 0; i <= 18; i++) {
    take.sample(take.duration * i / 18);
    lift = Math.max(lift, at(root, 'foot').getWorldPosition(new Vector3()).y - rest.y);
    expect(new Box3().setFromObject(root, true).min.y).toBeGreaterThan(-.001);
  }
  const planted = at(root, 'foot').getWorldPosition(new Vector3());
  expect(lift).toBeGreaterThan(.15);
  expect(planted.y).toBeCloseTo(rest.y, 4);
  expect(planted.z - rest.z).toBeCloseTo(.19, 4);
  take.dispose();
});

it('unrolls Maskwell only for the settled survey, one hoop after another', async () => {
  const { root, animations } = await rig('maskwell');
  const take = casting('W02', root, animations)!;
  expect([take.key, take.value]).toEqual(['phase', 'settled']);
  const height = () => at(root, 'head').getWorldPosition(new Vector3()).y;
  const curled = height();
  take.sample(take.duration);
  expect(height() - curled).toBeGreaterThan(.2);
  for (let i = 1; i <= 5; i++) expect(at(root, 'hoop_' + i).quaternion.w).toBeLessThan(.9999);
  take.sample(0);
  expect(height()).toBeCloseTo(curled, 5);
  take.dispose();
});

for (const [slug, code] of [['maskwell', 'W02'], ['henry', 'W03'], ['harriet', 'W03']] as const) {
  it(slug + ' fits the mount in ' + code + ' on every frame', async () => {
    const { root, animations } = await rig(slug);
    const [mount, ...extra] = tagged((await room(code)).scene, 'mountId', id(slug));
    expect(extra).toEqual([]);
    const [w, d, h] = mount!.userData['bounds'];
    expect(casting('W01', root, animations)).toBeUndefined();
    const take = casting(code, root, animations)!;
    root.removeFromParent();
    for (let i = 0; i <= 18; i++) {
      take.sample(take.duration * i / 18);
      root.updateMatrixWorld(true);
      const box = new Box3().setFromObject(root, true);
      expect(Math.abs(box.min.y)).toBeLessThan(.001);
      expect(box.max.y).toBeLessThan(h + .001);
      expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(w / 2 + .001);
      expect(box.max.z - box.min.z).toBeLessThan(d + .001);
    }
    take.dispose();
    mount!.add(root);
    expect(root.getWorldPosition(new Vector3()).distanceTo(mount!.getWorldPosition(new Vector3()))).toBe(0);
  });
}
