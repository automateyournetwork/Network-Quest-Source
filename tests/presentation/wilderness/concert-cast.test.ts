// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-4b.ts';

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
const visits = [['lord-local-preference','W14',['vote','P']],['natalie-the-newt','W15',['bound','true']],
  ['natalie-the-newt','W23',['joined','true']],['veronica-the-vrf-rabbit','W15',['tables','true']],
  ['veronica-the-vrf-rabbit','W18',['ticket','true']],['pimothy-the-pim-penguin','W16',['filed','true']],
  ['rupert-the-rp-red-panda','W16',['tree','shared']]] as const;
const slugs = [...new Set(visits.map(v => v[0]))];
async function open(slug: typeof visits[number][0], code: string = visits.find(v => v[0] === slug)![1]) {
  const { scene, animations } = await rig(slug), root = scene.children[0]!;
  return { root, take: casting(code, root, animations)! };
}
const pair = (root: Object3D, name: string, score: (p: Vector3, side: number) => number) =>
  [-1, 1].map(side => follow(root, name + (side < 0 ? '_l' : '_r'), p => score(p, side)));
/** Both sides match across the middle. Returns how high their upper edges stand. */
function even(root: Object3D, name: string) {
  const a = box(root, name + '_l'), b = box(root, name + '_r');
  expect(Math.abs(a.max.y - b.max.y)).toBeLessThan(.02);
  expect(Math.abs(a.min.x + b.max.x)).toBeLessThan(.02);
  return Math.min(a.max.y, b.max.y);
}
function mirrored([left, right]: (() => Vector3)[]) {
  const a = left!(), b = right!();
  expect(Math.abs(a.x + b.x)).toBeLessThan(.02);
  expect(Math.abs(a.y - b.y)).toBeLessThan(.02);
}

it('registers the five new models once each', () => {
  expect(cast).toEqual(Object.fromEntries(slugs.map(slug => [id(slug), 'assets/spec007/characters/' + slug + '/rig.glb'])));
  const folder = 'src/presentation/wilderness/scenery/library/';
  for (const file of readdirSync(folder).filter(f => f.endsWith('.ts') && f !== 'cast-4b.ts'))
    for (const key of Object.keys(cast)) expect(readFileSync(folder + file, 'utf8'), file).not.toContain(key + "'");
});

for (const [slug, code, cue] of visits) {
  it(slug + ' has one cue in ' + code + ' and fits its mount on every frame', async () => {
    const { root, take } = await open(slug, code);
    expect([take.key, take.value]).toEqual(cue);
    expect(root.userData['performance'].rooms).toEqual(
      Object.fromEntries(visits.filter(v => v[0] === slug).map(v => [v[1], v[2]])));
    const mounts = all((await room(code)).scene).filter(o => o.userData['mountId'] === id(slug));
    expect(mounts).toHaveLength(1);
    expect(readFileSync('src/app/wilderness/' + code + '.ts', 'utf8')).toMatch(RegExp("dataset\\['" + cue[0] + "'\\]|\\b" + cue[0] + '\\b'));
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

it('keeps Lord Local Preference even on both sides, folded and open', async () => {
  const { root, take } = await open('lord-local-preference');
  // Whole parts, because one tracked point can sit on an elbow.
  const low = ['forearm','fore'].map(name => even(root, name));
  take.sample(take.duration);
  ['forearm','fore'].forEach((name, i) => expect(even(root, name) - low[i]!, name).toBeGreaterThan(.4));
  take.dispose();
});

it('raises both of Natalie’s cuffs together', async () => {
  const { root, take } = await open('natalie-the-newt');
  const low = even(root, 'arm');
  take.sample(take.duration);
  expect(even(root, 'arm') - low).toBeGreaterThan(.5);
  take.dispose();
});

it('opens Veronica’s two halves by the same amount and lifts both ears', async () => {
  const { root, take } = await open('veronica-the-vrf-rabbit');
  const halves = pair(root, 'half', (p, s) => p.x * s), ears = pair(root, 'lop', p => -p.y);
  mirrored(halves);
  const wide = halves[1]!().x, low = ears.map(e => e().y);
  take.sample(take.duration);
  mirrored(halves);
  expect(halves[1]!().x - wide).toBeGreaterThan(.2);
  ears.forEach((e, i) => expect(e().y - low[i]!).toBeGreaterThan(.5));
  take.dispose();
});

it('holds Pimothy’s baton upright until he bows with both feet planted', async () => {
  const { root, take } = await open('pimothy-the-pim-penguin');
  const crest = follow(root, 'head', p => p.y), tip = follow(root, 'baton', p => p.y), up = crest(), high = tip();
  take.sample(take.duration);
  expect(up.y - crest().y).toBeGreaterThan(.2);
  expect(high.y - tip().y).toBeGreaterThan(.8);
  expect((root as Mesh).position.length()).toBe(0);
  take.dispose();
});

it('curls Rupert’s tail low at rest and lifts it for the shared tree', async () => {
  const { root, take } = await open('rupert-the-rp-red-panda');
  const top = () => box(root, 'tail_6').max.y, low = top();
  take.sample(take.duration);
  expect(top() - low).toBeGreaterThan(.8);
  take.dispose();
});
