// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { distributionHash } from '../../../tools/distribution-sources.ts';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-5b.ts';

const load = (file: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const id = (slug: string) => 'spec007:MODEL-' + slug;
const room = (code: string) => load('assets/spec007/rooms/' + code + '/room.glb');
const all = (scene: Object3D) => scene.getObjectsByProperty('isObject3D', true);
const visits = [
  ['effie-eighty', 'W20', ['free', 'true']],
  ['janus-the-jaguar', 'W23', ['joined', 'true']],
  ['the-quartermaster', 'W24', ['signed', 'true']],
] as const;
type Slug = typeof visits[number][0];

async function open(slug: Slug) {
  const { scene, animations } = await load('assets/spec007/characters/' + slug + '/rig.glb');
  const root = scene.children[0]!, take = casting(visits.find(v => v[0] === slug)![1], root, animations)!;
  const pose = (seconds: number) => { take.sample(seconds); root.updateMatrixWorld(true); };
  const part = (name: string) => root.getObjectByName(root.name + '_' + name) as Mesh;
  /** One part alone, without the joints it carries. */
  const box = (name: string) => {
    const mesh = name ? part(name) : root as Mesh, points = mesh.geometry.attributes['position']!, out = new Box3();
    for (let i = 0; i < points.count; i++) out.expandByPoint(new Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld));
    return out;
  };
  pose(0);
  return { root, take, pose, part, box, end: take.duration };
}

it('registers the three new models once each and neither G3 model', () => {
  expect(cast).toEqual(Object.fromEntries(visits.map(([slug]) => [id(slug), 'assets/spec007/characters/' + slug + '/rig.glb'])));
  const folder = 'src/presentation/wilderness/scenery/library/';
  for (const file of readdirSync(folder).filter(f => f.endsWith('.ts'))) {
    const text = readFileSync(folder + file, 'utf8');
    for (const key of Object.keys(cast)) if (file !== 'cast-5b.ts') expect(text, file).not.toContain(key + "'");
    for (const slug of ['raymond-the-ra-anglerfish', 'slaac-the-self-dressing-sloth']) expect(text, file).not.toContain(id(slug) + "'");
  }
});

it('verifies the registered W21 source copy and the unchanged Raymond and Slaac model', async () => {
  const rows = JSON.parse(readFileSync('assets-src/spec007/inventory.json', 'utf8')).assets
    .filter((row: { task: string; part: number; reference?: object }) => row.task === 'T178' && row.part === 2 && row.reference);
  expect(rows).toHaveLength(2);
  const { scene } = await load('assets/spec007/rooms/W21/room.glb');
  for (const { id: key, node, source, target, reference } of rows) {
    const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
    expect([sha(source), sha(target)]).toEqual([distributionHash(source, reference.sourceSha256), reference.exportSha256]);
    expect(all(scene).filter(o => o.userData['assetId'] === key).map(o => o.name)).toEqual([node]);
  }
});

for (const [slug, code, cue] of visits) {
  it(slug + ' follows one reading that ' + code + ' already publishes', async () => {
    const { root, take } = await open(slug);
    expect(root.userData['performance'].rooms).toEqual({ [code]: cue });
    expect([take.key, take.value]).toEqual(cue);
    expect(readFileSync('src/app/wilderness/' + code + '.ts', 'utf8')).toContain("dataset['" + cue[0] + "']");
    // The room's own scenery already answers to the same reading.
    const signals = all((await room(code)).scene).filter(o => o.userData['cue'] === cue[0] && o.userData['value'] === cue[1]);
    expect(signals.length).toBeGreaterThan(0);
    take.dispose();
  });

  it(slug + ' stays inside its ' + code + ' mount on every frame', async () => {
    const { root, take, pose, end } = await open(slug);
    const found = all((await room(code)).scene).filter(o => o.userData['mountId'] === id(slug));
    expect(found).toHaveLength(1);
    const [w, d, h] = found[0]!.userData['bounds'], whole = new Box3(), frames = Math.round(end * 24);
    for (let i = 0; i <= frames; i++) {
      pose(end * i / frames);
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

it('stands Effie up and hoists the parcel clear of her head, feet planted', async () => {
  const { take, pose, part, box, end } = await open('effie-eighty');
  const parcel = box('parcel').max.y, eyes = box('head').max.y;
  const grip = ['l', 'r'].map(s => box('hand_' + s).max.y);
  const foot = (s: string) => { const b = box('shin_' + s); return [b.min.x, b.max.x, b.min.y]; }, feet = ['l', 'r'].map(foot);
  // At rest the rim hides the top of her eyes.
  expect(box('parcel').min.y).toBeLessThan(eyes);
  pose(end);
  expect(box('parcel').max.y - parcel).toBeGreaterThan(.5);
  expect(box('head').max.y - eyes).toBeGreaterThan(.25);
  for (const [i, s] of ['l', 'r'].entries()) expect(Math.abs(foot(s)[2]! - feet[i]![2]!)).toBeLessThan(.03);
  // Both hands rise with the parcel they carry.
  const heave = box('parcel').max.y - parcel;
  for (const [i, s] of ['l', 'r'].entries()) expect(Math.abs(box('hand_' + s).max.y - grip[i]! - heave)).toBeLessThan(.1);
  expect(part('parcel').parent!.name).toBe('W20_effie_eighty');
  take.dispose();
});

it('gives Janus two equal halves at every frame', async () => {
  const { root, take, pose, part, box, end } = await open('janus-the-jaguar');
  const names = root.getObjectsByProperty('isMesh', true).filter(o => o !== root).map(o => o.name.slice(root.name.length + 1));
  const left = names.filter(n => /_l\d?$/.test(n));
  expect(left).toHaveLength(8);
  for (let i = 0; i <= 18; i++) {
    pose(end * i / 18);
    const mirrored = (a: Box3, b: Box3) => {
      for (const [p, q] of [[a.min.x, -b.max.x], [a.max.x, -b.min.x], [a.min.y, b.min.y], [a.max.y, b.max.y], [a.min.z, b.min.z], [a.max.z, b.max.z]])
        expect(Math.abs(p! - q!)).toBeLessThan(.002);
    };
    for (const n of left) mirrored(box(n), box(n.replace(/_l(\d?)$/, '_r$1')));
    for (const n of ['', ...names.filter(n => !/_[lr]\d?$/.test(n))]) mirrored(box(n), box(n));
  }
  // Same colours on both sides too: the light differs, the paint does not.
  for (const n of left) expect(part(n).geometry.index!.count).toBe(part(n.replace(/_l(\d?)$/, '_r$1')).geometry.index!.count);
  take.dispose();
});

it('opens both of Janus’s fans from behind his flanks', async () => {
  const { take, pose, box, end } = await open('janus-the-jaguar');
  const fans = ['l', 'r'].flatMap(s => [0, 1, 2, 3, 4].map(i => 'fan_' + s + i));
  for (const n of fans) expect(box(n).max.y).toBeLessThan(1.6);
  pose(end);
  for (const n of fans) expect(box(n).max.y).toBeGreaterThan(1.9);
  expect(box('fan_r0').max.x).toBeGreaterThan(1.9);
  expect(box('fan_l0').min.x).toBeLessThan(-1.9);
  take.dispose();
});

it('takes the Quartermaster’s cap off his head and keeps it in his wing', async () => {
  const { take, pose, box, end } = await open('the-quartermaster');
  const centre = (n: string) => box(n).getCenter(new Vector3());
  const from = centre('cap'), grip = () => box('forewing').distanceToPoint(centre('cap')), held = grip();
  expect(box('cap').intersectsBox(box('head'))).toBe(true);
  pose(end);
  expect(from.x - centre('cap').x).toBeGreaterThan(.9);
  expect(box('cap').max.x).toBeLessThan(box('head').min.x + .08);
  expect(grip()).toBeLessThan(held + .15);
  take.dispose();
});

it('gives all four verdicts the same single take', async () => {
  const { root, take } = await open('the-quartermaster');
  const { scene, animations } = await load('assets/spec007/characters/the-quartermaster/rig.glb');
  expect(animations).toHaveLength(1);
  expect(Object.keys(root.userData['performance'].rooms)).toEqual(['W24']);
  // `signed` is true for any verdict. Verdict, globe, filed and ready are never read.
  expect(readFileSync('src/app/wilderness/W24.ts', 'utf8')).toContain("scene.dataset['signed']=String(!!verdict);");
  expect(scene.getObjectsByProperty('isObject3D', true).some(o => o.userData['cue'])).toBe(false);
  expect(take.duration).toBeLessThan(1);
  take.dispose();
});
