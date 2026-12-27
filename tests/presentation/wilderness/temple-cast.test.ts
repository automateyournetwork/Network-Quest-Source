// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-4a.ts';

const load = (file: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const id = (slug: string) => 'spec007:MODEL-' + slug;
const rig = (slug: string) => load('assets/spec007/characters/' + slug + '/rig.glb');
const room = (code: string) => load('assets/spec007/rooms/' + code + '/room.glb');
const all = (scene: Object3D) => scene.getObjectsByProperty('isObject3D', true);
const box = (root: Object3D, name: string) => {
  root.updateMatrixWorld(true);
  return new Box3().setFromObject(root.getObjectByName(root.name + '_' + name)!, true);
};
/** Follow one point of a part, chosen in the rest pose. */
function follow(root: Object3D, name: string, score: (p: Vector3) => number) {
  const mesh = root.getObjectByName(root.name + '_' + name) as Mesh, points = mesh.geometry.attributes['position']!;
  const read = (i: number) => { root.updateMatrixWorld(true); return new Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld); };
  let best = 0;
  for (let i = 1; i < points.count; i++) if (score(read(i)) > score(read(best))) best = i;
  return () => read(best);
}
const visits = [['sia-the-frozen-sloth','W11',['answered','true']],['isidora-the-ibis','W12',['released','true']],
  ['the-double-crowned-sphinx','W12',['losses','2']],['baron-von-bgp','W13',['joined','true']],
  ['porter-the-pigeon','W13',['reset','true']]] as const;
async function open(slug: typeof visits[number][0]) {
  const { scene, animations } = await rig(slug), root = scene.children[0]!;
  return { root, take: casting(visits.find(v => v[0] === slug)![1], root, animations)! };
}

it('registers the five new models once each', () => {
  expect(cast).toEqual(Object.fromEntries(visits.map(([slug]) => [id(slug), 'assets/spec007/characters/' + slug + '/rig.glb'])));
  const folder = 'src/presentation/wilderness/scenery/library/';
  for (const file of readdirSync(folder).filter(f => f.endsWith('.ts') && f !== 'cast-4a.ts'))
    for (const key of Object.keys(cast)) expect(readFileSync(folder + file, 'utf8'), file).not.toContain(key + "'");
});

for (const [slug, code, cue] of visits) {
  it(slug + ' has one cue in ' + code + ' and fits its mount on every frame', async () => {
    const { root, take } = await open(slug);
    expect([take.key, take.value]).toEqual(cue);
    expect(root.userData['performance'].rooms).toEqual({ [code]: cue });
    const nodes = all((await room(code)).scene), mounts = nodes.filter(o => o.userData['mountId'] === id(slug));
    expect(mounts).toHaveLength(1);
    // The Query desk publishes SIA's value. The others share a signal with their room's model.
    if (code === 'W11') expect(readFileSync('src/app/wilderness/pass-stations.ts','utf8')).toContain("ridge.dataset['answered'] =");
    else expect(nodes.some(o => o.userData['cue'] === cue[0] && o.userData['value'] === cue[1])).toBe(true);
    const [w, d, h] = mounts[0]!.userData['bounds'], whole = new Box3();
    for (let i = 0; i <= 18; i++) {
      take.sample(take.duration * i / 18);
      root.updateMatrixWorld(true);
      whole.union(new Box3().setFromObject(root, true));
    }
    expect(whole.min.y).toBeGreaterThan(-.001);
    expect(whole.min.y).toBeLessThan(.01);
    expect(whole.max.y).toBeLessThan(h);
    expect(Math.max(-whole.min.x, whole.max.x)).toBeLessThan(w / 2);
    expect(whole.max.z - whole.min.z).toBeLessThan(d);
    take.dispose();
  });
}

it('keeps SIA’s eyes shut and the hook empty until a reply', async () => {
  const { root, take } = await open('sia-the-frozen-sloth');
  const lash = follow(root, 'lid_l', p => p.z - p.y), slip = follow(root, 'arm', p => -p.x), low = lash().y, tucked = slip();
  // The slip lies inside the curled body at rest.
  expect(tucked.y).toBeLessThan(.9);
  take.sample(take.duration);
  expect(lash().y - low).toBeGreaterThan(.2);
  expect(slip().y).toBeGreaterThan(1.6);
  take.dispose();
});

it('ends Isidora’s bill at the letter and swings it clear when the letter goes', async () => {
  const { root, take } = await open('isidora-the-ibis'), { scene, cameras } = await room('W12');
  scene.updateMatrixWorld(true);
  const camera = cameras[0]!;
  camera.updateMatrixWorld(true);
  const mount = all(scene).find(o => o.userData['mountId'] === id('isidora-the-ibis'))!;
  const letter = new Box3().setFromObject(scene.getObjectByName('W12_reed_letter')!, true);
  mount.add(root);
  const tip = follow(root, 'head', p => -p.y), seen = (p: Vector3) => p.clone().project(camera);
  const lower = seen(letter.min), upper = seen(letter.max), at = seen(tip());
  expect(at.x).toBeGreaterThan(lower.x);
  expect(at.x).toBeLessThan(upper.x);
  expect(at.y).toBeLessThan(upper.y + .03);
  expect(at.y).toBeGreaterThan(lower.y);
  const down = tip();
  take.sample(take.duration);
  expect(tip().y - down.y).toBeGreaterThan(.5);
  take.dispose();
});

it('sinks the tall crown inside the wide one, which keeps its place', async () => {
  const { root, take } = await open('the-double-crowned-sphinx');
  // The rim is the head's own highest point. A box would include the crown it carries.
  const edge = follow(root, 'head', p => p.y), rim = () => edge().y, top = () => box(root, 'tall_crown').max.y;
  const wide = rim(), before = top();
  expect(before - wide).toBeGreaterThan(.6);
  take.sample(take.duration);
  expect(before - top()).toBeGreaterThan(.7);
  expect(top()).toBeLessThan(rim());
  expect(Math.abs(rim() - wide)).toBeLessThan(.08);
  take.dispose();
});

it('raises the Baron’s invitation above his brow and lifts both moustaches', async () => {
  const { root, take } = await open('baron-von-bgp');
  const card = () => box(root, 'invitation').getCenter(new Vector3()).y, low = card();
  const tips = [follow(root, 'moustache_l', p => -p.x), follow(root, 'moustache_r', p => p.x)], rest = tips.map(t => t().y);
  expect(low).toBeLessThan(1.3);
  take.sample(take.duration);
  expect(card() - low).toBeGreaterThan(.9);
  tips.forEach((t, i) => expect(t().y - rest[i]!).toBeGreaterThan(.2));
  take.dispose();
});

it('bows Porter toward the Baron with both feet planted', async () => {
  const { root, take } = await open('porter-the-pigeon');
  const crest = follow(root, 'head', p => p.y), up = crest();
  take.sample(take.duration);
  expect(crest().x - up.x).toBeGreaterThan(.7);
  expect(up.y - crest().y).toBeGreaterThan(.2);
  // The feet belong to the root, which carries no animation.
  expect((root as Mesh).position.length()).toBe(0);
  take.dispose();
});
