// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-3b.ts';

const load = (file: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const id = (slug: string) => 'spec007:MODEL-' + slug;
const room = (code: string) => load('assets/spec007/rooms/' + code + '/room.glb');
const all = (scene: Object3D) => scene.getObjectsByProperty('isObject3D', true);
const visits = [
  ['dora-the-dr-dragon', 'W10', ['designated', 'Bruno']],
  ['abraham-the-abr-ram', 'W10', ['range', 'true']],
  ['zero-the-white-stag', 'W10', ['sifted', 'true']],
  ['eddie-the-eigrp-kangaroo', 'W11', ['slide', 'true']],
  ['felix-the-feasible-fox', 'W11', ['traily', 'true']],
] as const;
type Slug = typeof visits[number][0];

async function open(slug: Slug) {
  const { scene, animations } = await load('assets/spec007/characters/' + slug + '/rig.glb');
  const root = scene.children[0]!, take = casting(visits.find(v => v[0] === slug)![1], root, animations)!;
  const pose = (seconds: number) => { take.sample(seconds); root.updateMatrixWorld(true); };
  const box = (part: string) => new Box3().setFromObject(root.getObjectByName(root.name + '_' + part)!, true);
  /** Follow one point of a part, chosen in the rest pose. */
  const follow = (part: string, score: (p: Vector3) => number) => {
    const mesh = root.getObjectByName(root.name + '_' + part) as Mesh, points = mesh.geometry.attributes['position']!;
    const read = (i: number) => new Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld);
    let best = 0;
    for (let i = 1; i < points.count; i++) if (score(read(i)) > score(read(best))) best = i;
    return () => read(best);
  };
  pose(0);
  return { root, take, pose, box, follow, end: take.duration };
}

it('registers the five new models once each', () => {
  expect(cast).toEqual(Object.fromEntries(visits.map(([slug]) => [id(slug), 'assets/spec007/characters/' + slug + '/rig.glb'])));
  const folder = 'src/presentation/wilderness/scenery/library/';
  for (const file of readdirSync(folder).filter(f => f.endsWith('.ts') && f !== 'cast-3b.ts'))
    for (const key of Object.keys(cast)) expect(readFileSync(folder + file, 'utf8'), file).not.toContain(key + "'");
});

for (const [slug, code, cue] of visits) {
  it(slug + ' follows one reading that ' + code + ' already publishes', async () => {
    const { root, take } = await open(slug);
    expect(root.userData['performance'].rooms).toEqual({ [code]: cue });
    expect([take.key, take.value]).toEqual(cue);
    const source = readFileSync('src/app/wilderness/' + code + '.ts', 'utf8');
    expect(source).toContain(cue[0] === 'traily' ? "dataset['trail' + peer.toLowerCase()]" : "dataset['" + cue[0] + "']");
    // The Council's range has a sound but no moving part of its own.
    const signals = all((await room(code)).scene).filter(o => o.userData['cue'] === cue[0] && o.userData['value'] === cue[1]);
    expect(signals.length > 0).toBe(cue[0] !== 'range');
    take.dispose();
  });

  it(slug + ' stays inside its ' + code + ' mount on every frame', async () => {
    const { root, take, pose, end } = await open(slug);
    const found = all((await room(code)).scene).filter(o => o.userData['mountId'] === id(slug));
    expect(found).toHaveLength(1);
    const [w, d, h] = found[0]!.userData['bounds'], whole = new Box3();
    for (let i = 0; i <= 18; i++) {
      pose(end * i / 18);
      whole.union(new Box3().setFromObject(root, true));
    }
    expect(whole.min.y).toBeGreaterThan(-.001);
    expect(whole.min.y).toBeLessThan(.06);
    expect(whole.max.y).toBeLessThan(h + .001);
    expect(Math.max(-whole.min.x, whole.max.x)).toBeLessThan(w / 2 + .001);
    expect(whole.max.z - whole.min.z).toBeLessThan(d + .001);
    take.dispose();
    found[0]!.add(root);
    expect(root.getWorldPosition(new Vector3()).distanceTo(found[0]!.getWorldPosition(new Vector3()))).toBe(0);
  });
}

it('raises Dora’s baton from her side to her brow', async () => {
  const { take, pose, box, follow, end } = await open('dora-the-dr-dragon');
  const tip = follow('baton_arm', p => -p.x), low = tip().y, wing = box('wing_west').max.y;
  pose(end);
  expect(tip().y - low).toBeGreaterThan(.8);
  expect(box('wing_west').max.y - wing).toBeGreaterThan(.4);
  take.dispose();
});

it('hides Abraham’s blank roll behind the bridge until a range is sent', async () => {
  const { take, pose, box, follow, end } = await open('abraham-the-abr-ram');
  // The roll hangs from the yoke, so measure the yoke's highest stone alone.
  const stone = follow('yoke', p => p.y);
  expect(box('summary_roll').max.y).toBeLessThan(stone().y);
  const nose = box('head').min.y;
  pose(end);
  expect(box('summary_roll').max.y - follow('yoke', p => p.y)().y).toBeGreaterThan(.1);
  expect(box('head').min.y - nose).toBeGreaterThan(.1);
  take.dispose();
});

it('lifts Zero’s ring out of the bow', async () => {
  const { take, pose, follow, end } = await open('zero-the-white-stag');
  const crown = follow('head', p => p.y), from = crown();
  pose(end);
  expect(from.x - crown().x).toBeGreaterThan(.5);
  expect(crown().y).toBeGreaterThan(from.y);
  take.dispose();
});

it('raises Eddie’s bell and both ears', async () => {
  const { take, pose, box, end } = await open('eddie-the-eigrp-kangaroo');
  const bell = box('bell_arm').max.y, ears = ['ear_west', 'ear_east'].map(k => box(k).max.y);
  pose(end);
  expect(box('bell_arm').max.y - bell).toBeGreaterThan(.8);
  ['ear_west', 'ear_east'].forEach((k, i) => expect(box(k).max.y - ears[i]!).toBeGreaterThan(.4));
  take.dispose();
});

it('stands Felix’s brush at a right angle', async () => {
  const { root, take, pose, follow, end } = await open('felix-the-feasible-fox');
  const tip = follow('brush', p => p.x), hinge = root.getObjectByName(root.name + '_brush')!.getWorldPosition(new Vector3());
  const lying = tip().sub(hinge);
  pose(end);
  const standing = tip().sub(hinge);
  expect(Math.abs(new Vector3(lying.x, lying.y, 0).angleTo(new Vector3(standing.x, standing.y, 0)) - Math.PI / 2)).toBeLessThan(.002);
  expect(standing.y).toBeGreaterThan(1.3);
  take.dispose();
});
