// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-2b.ts';

const load = (file: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const id = (slug: string) => 'spec007:MODEL-' + slug;
const rig = (slug: string) => load('assets/spec007/characters/' + slug + '/rig.glb');
const room = (code: string) => load('assets/spec007/rooms/' + code + '/room.glb');
const all = (scene: Object3D) => scene.getObjectsByProperty('isObject3D', true);
const at = (root: Object3D, name: string) => root.getObjectByName(root.name + '_' + name)!.getWorldPosition(new Vector3());
const box = (root: Object3D, name: string) => new Box3().setFromObject(root.getObjectByName(root.name + '_' + name)!, true);
/** Follow one point of a part, chosen in the rest pose. */
function follow(root: Object3D, name: string, score: (p: Vector3) => number) {
  const mesh = root.getObjectByName(root.name + '_' + name) as Mesh, points = mesh.geometry.attributes['position']!;
  const read = (i: number) => { root.updateMatrixWorld(true); return new Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld); };
  let best = 0;
  for (let i = 1; i < points.count; i++) if (score(read(i)) > score(read(best))) best = i;
  return () => read(best);
}
const visits = [['victor-the-vrrp-vulture','W03'],['barry-the-backhoe-beaver','W04'],['deputy-dai-the-bloodhound','W04'],
  ['hector-the-helpful-heron','W04'],['sir-static','W06']] as const;

it('registers the five new models once each', async () => {
  expect(cast).toEqual(Object.fromEntries(visits.map(([slug]) => [id(slug), 'assets/spec007/characters/' + slug + '/rig.glb'])));
  const folder = 'src/presentation/wilderness/scenery/library/';
  for (const file of readdirSync(folder).filter(f => f.endsWith('.ts') && f !== 'cast-2b.ts'))
    for (const key of Object.keys(cast)) expect(readFileSync(folder + file, 'utf8'), file).not.toContain(key + "'");
});

for (const [slug, code, cue] of [['barry-the-backhoe-beaver','W04',['carrier','true']],
  ['hector-the-helpful-heron','W04',['lease','true']],['sir-static','W06',['recovered','true']]] as const) {
  it(slug + ' answers the same reading as the room’s own signal', async () => {
    const { scene, animations } = await rig(slug), take = casting(code, scene.children[0]!, animations)!;
    expect([take.key, take.value]).toEqual(cue);
    expect(scene.children[0]!.userData['performance'].rooms).toEqual({ [code]: cue });
    const signals = all((await room(code)).scene).filter(o => o.userData['cue'] === cue[0] && o.userData['value'] === cue[1]);
    expect(signals.length).toBeGreaterThan(0);
    take.dispose();
  });
}

it('lifts Barry’s bucket out of the trench and turns its mouth up', async () => {
  const { scene, animations } = await rig('barry-the-backhoe-beaver');
  const root = scene.children[0]!, take = casting('W04', root, animations)!;
  const heel = follow(root, 'bucket', p => -p.y), edge = follow(root, 'bucket', p => -p.x);
  const low = heel().y, teeth = edge().y;
  expect(low).toBeLessThan(.2);
  take.sample(take.duration);
  expect(heel().y - low).toBeGreaterThan(.4);
  expect(edge().y - teeth).toBeGreaterThan(.4);
  // No part of the scoop is still down in the trench.
  expect(box(root, 'bucket').min.y).toBeGreaterThan(.4);
  take.sample(0);
  expect(heel().y).toBeCloseTo(low, 5);
  take.dispose();
});

it('keeps Hector’s lease card inside the satchel until the check reports one', async () => {
  const { scene, animations } = await rig('hector-the-helpful-heron');
  const root = scene.children[0]!, take = casting('W04', root, animations)!;
  const lip = 1.36, card = () => box(root, 'lease_card').max.y;
  expect(card()).toBeLessThan(lip - .02);
  const tip = follow(root, 'head', p => -p.x), bill = tip().y;
  take.sample(take.duration);
  expect(card()).toBeGreaterThan(lip + .15);
  expect(bill - tip().y).toBeGreaterThan(.3);
  take.dispose();
});

it('raises Sir Static’s visor and sign together', async () => {
  const { scene, animations } = await rig('sir-static');
  const root = scene.children[0]!, take = casting('W06', root, animations)!;
  const sign = at(root, 'sign_arm').y, lip = follow(root, 'visor', p => p.z - p.y), down = lip().y;
  take.sample(take.duration);
  expect(at(root, 'sign_arm').y - sign).toBeCloseTo(.24, 3);
  expect(lip().y - down).toBeGreaterThan(.2);
  take.dispose();
});

for (const [slug, code, cue, part] of [['victor-the-vrrp-vulture','W03',['roost','true'],'wing_east'],
  ['deputy-dai-the-bloodhound','W04',['exception','permit'],'head']] as const) {
  it(slug + ' waits for the decision his own desk prints', async () => {
    const { scene, animations } = await rig(slug), root = scene.children[0]!;
    expect(root.userData['performance'].rooms).toEqual({ [code]: cue });
    const take = casting(code, root, animations)!, rest = box(root, part);
    expect([take.key, take.value]).toEqual(cue);
    take.sample(take.duration);
    expect(box(root, part).equals(rest)).toBe(false);
    take.dispose();
    // The room starts without the value, so a new visit opens at rest.
    const source = readFileSync('src/app/wilderness/' + code + '.ts', 'utf8');
    expect(source.match(RegExp("dataset\\['" + cue[0] + "'\\]", 'g'))).toHaveLength(1);
  });
}

for (const [slug, code] of visits) {
  it(slug + ' stays inside its ' + code + ' mount on every frame', async () => {
    const { scene, animations } = await rig(slug), root = scene.children[0]!;
    const found = all((await room(code)).scene).filter(o => o.userData['mountId'] === id(slug));
    expect(found).toHaveLength(1);
    const [w, d, h] = found[0]!.userData['bounds'];
    root.userData['performance'].rooms = { [code]: ['probe', 'true'] };
    const take = casting(code, root, animations)!;
    const whole = new Box3();
    for (let i = 0; i <= 18; i++) {
      take.sample(take.duration * i / 18);
      root.updateMatrixWorld(true);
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
