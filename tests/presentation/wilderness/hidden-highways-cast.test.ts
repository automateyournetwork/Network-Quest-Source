// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-5a.ts';

const load = (file: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const id = (slug: string) => 'spec007:MODEL-' + slug;
const room = (code: string) => load('assets/spec007/rooms/' + code + '/room.glb');
const all = (scene: Object3D) => scene.getObjectsByProperty('isObject3D', true);
const visits = [
  ['gregory-the-gre-mole', 'W17', ['song', 'true']],
  ['ipsum-the-ipsec-pangolin', 'W17', ['sample', 'true']],
  ['montgomery-the-mpls-platypus', 'W18', ['arrived', 'true']],
  ['hexadecimal-hector-the-sixteen-horned-stag', 'W19', ['open', 'true']],
  ['colonel-colon', 'W19', ['faint', 'true']],
] as const;
type Slug = typeof visits[number][0];

async function open(slug: Slug) {
  const { scene, animations } = await load('assets/spec007/characters/' + slug + '/rig.glb');
  const root = scene.children[0]!, take = casting(visits.find(v => v[0] === slug)![1], root, animations)!;
  const pose = (seconds: number) => { take.sample(seconds); root.updateMatrixWorld(true); };
  /** One named joint's own mesh, without the parts that hang from it. */
  const box = (part: string) => new Box3().setFromObject(root.getObjectByName(root.name + '_' + part)!, true);
  const at = (part: string) => root.getObjectByName(root.name + '_' + part)!.getWorldPosition(new Vector3());
  pose(0);
  return { root, take, pose, box, at, end: take.duration };
}

it('registers the five new models once each', () => {
  expect(cast).toEqual(Object.fromEntries(visits.map(([slug]) => [id(slug), 'assets/spec007/characters/' + slug + '/rig.glb'])));
  const folder = 'src/presentation/wilderness/scenery/library/';
  for (const file of readdirSync(folder).filter(f => f.endsWith('.ts') && f !== 'cast-5a.ts'))
    for (const key of Object.keys(cast)) expect(readFileSync(folder + file, 'utf8'), file).not.toContain(key + "'");
});

for (const [slug, code, cue] of visits) {
  it(slug + ' follows one reading that ' + code + ' already publishes', async () => {
    const { root, take } = await open(slug);
    expect(root.userData['performance'].rooms).toEqual({ [code]: cue });
    expect([take.key, take.value]).toEqual(cue);
    expect(readFileSync('src/app/wilderness/' + code + '.ts', 'utf8')).toContain("scene.dataset['" + cue[0] + "'] = String(");
    const signals = all((await room(code)).scene).filter(o => o.userData['cue'] === cue[0] && o.userData['value'] === cue[1]);
    expect(signals.length).toBeGreaterThan(0);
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

it('throws Gregory’s free mitt from his knee to his cap and keeps the other on the shovel', async () => {
  const { take, pose, box, end } = await open('gregory-the-gre-mole');
  const free = box('forearm_west').getCenter(new Vector3()), held = box('arm_east').getCenter(new Vector3());
  pose(end);
  expect(box('forearm_west').getCenter(new Vector3()).y - free.y).toBeGreaterThan(1.2);
  expect(box('arm_east').getCenter(new Vector3()).distanceTo(held)).toBeLessThan(.02);
  take.dispose();
});

it('unrolls Ipsum at both ends and opens a case that holds nothing', async () => {
  const { root, take, pose, box, end } = await open('ipsum-the-ipsec-pangolin');
  const width = new Box3().setFromObject(root, true).getSize(new Vector3()).x, head = box('neck').max.y;
  pose(end);
  expect(new Box3().setFromObject(root, true).getSize(new Vector3()).x - width).toBeGreaterThan(.7);
  expect(box('neck').max.y - head).toBeGreaterThan(.5);
  // Only the case front, neck and tail move. Nothing in the case is a separate part.
  expect(root.children.map(o => o.name.slice(root.name.length + 1)).sort()).toEqual(['case_front', 'neck', 'tail']);
  take.dispose();
});

it('opens Montgomery’s seven tickets from one stack to a wide fan', async () => {
  const { root, take, pose, box, end } = await open('montgomery-the-mpls-platypus');
  const parts = [1, 2, 3, 4, 5, 6, 7].map(n => 'ticket_' + n);
  const centres = () => parts.map(p => box(p).getCenter(new Vector3()));
  const spread = () => { const xs = centres().map(p => p.x); return Math.max(...xs) - Math.min(...xs); };
  expect(spread()).toBeLessThan(.15);
  const width = new Box3().setFromObject(root, true).max.x;
  pose(end);
  expect(spread()).toBeGreaterThan(1.5);
  expect(new Box3().setFromObject(root, true).max.x).toBeGreaterThan(width);
  take.dispose();
});

/** Horns are separate shells in each fan mesh. Vertices split by finish are joined by position. */
function shells(mesh: Mesh) {
  const at = mesh.geometry.attributes['position']!, index = mesh.geometry.index!, parent = new Map<string, string>();
  const key = (i: number) => [at.getX(i), at.getY(i), at.getZ(i)].map(v => v.toFixed(4)).join();
  const find = (k: string): string => { let r = k; while (parent.get(r)! !== r) r = parent.get(r)!; return r; };
  for (let i = 0; i < at.count; i++) parent.set(key(i), key(i));
  for (let i = 0; i < index.count; i += 3)
    for (const j of [1, 2]) parent.set(find(key(index.getX(i + j))), find(key(index.getX(i))));
  const groups = new Map<string, Vector3[]>();
  for (const k of parent.keys()) {
    const root = find(k);
    groups.set(root, [...groups.get(root) ?? [], new Vector3(...k.split(',').map(Number) as [number, number, number])]);
  }
  return [...groups.values()];
}

it('gives Hector two mirrored fans of eight equal horns and lifts all sixteen', async () => {
  const { root, take, pose, box, at, end } = await open('hexadecimal-hector-the-sixteen-horned-stag');
  const crown = box('head').max.y, chin = at('head').y, hoof = box('shin_west').min.y;
  for (const side of ['west', 'east']) {
    const fan = root.getObjectByName(root.name + '_fan_' + side) as Mesh;
    // A horn is a nine-point spindle: a four-corner foot, a four-corner waist and one tip.
    const horns = shells(fan).filter(points => points.length === 9);
    const lengths = horns.map(points => Math.max(...points.flatMap(a => points.map(b => a.distanceTo(b)))));
    expect(lengths).toHaveLength(16); // Eight faces, each with one longer dark outline behind it.
    lengths.sort((a, b) => a - b);
    const faces = lengths.slice(0, 8), outlines = lengths.slice(8);
    for (const group of [faces, outlines]) expect(group.at(-1)! - group[0]!).toBeLessThan(.001);
    expect(outlines[0]! - faces.at(-1)!).toBeGreaterThan(.02);
  }
  pose(end);
  expect(box('head').max.y - crown).toBeGreaterThan(.6);
  expect(at('head').y - chin).toBeGreaterThan(.2);
  expect(box('shin_west').min.y - hoof).toBeGreaterThan(.5);
  take.dispose();
});

it('lays the Colonel flat with both boots up and his eyes shut', async () => {
  const { root, take, pose, box, at, end } = await open('colonel-colon');
  const tall = new Box3().setFromObject(root, true).getSize(new Vector3()), lids = at('lids').sub(at('head')).length();
  expect(tall.y).toBeGreaterThan(2 * tall.x);
  pose(end);
  const flat = new Box3().setFromObject(root, true).getSize(new Vector3());
  expect(flat.x).toBeGreaterThan(1.8 * flat.y);
  for (const leg of ['leg_west', 'leg_east']) expect(box(leg).max.x).toBeGreaterThan(1);
  expect(box('leg_east').max.y).toBeGreaterThan(at('head').y);
  expect(at('lids').sub(at('head')).length()).not.toBeCloseTo(lids, 2);
  take.dispose();
});
