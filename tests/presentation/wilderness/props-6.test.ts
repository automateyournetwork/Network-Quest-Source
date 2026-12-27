// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import first from '../../../src/presentation/wilderness/scenery/library/props-1.ts';
import second from '../../../src/presentation/wilderness/scenery/library/props-2.ts';
import third from '../../../src/presentation/wilderness/scenery/library/props-3.ts';
import fourth from '../../../src/presentation/wilderness/scenery/library/props-4.ts';
import library from '../../../src/presentation/wilderness/scenery/library/props-6.ts';
import { register } from '../../../src/presentation/wilderness/scenery/library.ts';

const files = register([library]);
const counts: Record<string, number> = { W19: 12, W20: 12, W22: 12, W23: 12 };
const rooms = Object.keys(counts);
const key = (room: string) => 'assets/spec007/props/' + room + '/props.glb';
const load = async (url: string) =>
  (await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + url)).buffer, '')).scene;
const stage = (room: string) => load('assets/spec007/rooms/' + room + '/room.glb');
const bench = (room: string) => load(key(room));

function props(scene: Object3D) {
  const mounts = new Map<string, Object3D>();
  scene.traverse(node => {
    const id: string | undefined = node.userData['mountId'];
    if (!id?.startsWith('spec007:PROP-')) return;
    expect(mounts.has(id)).toBe(false);
    mounts.set(id, node);
  });
  return mounts;
}
/** Metres beyond the registered width, depth and height, hidden states included. */
function excess(model: Object3D, mount: Object3D) {
  const [w,d,h]: [number,number,number] = mount.userData['bounds'];
  const o = mount.getWorldPosition(new Vector3());
  const { min, max } = new Box3().setFromObject(model, true);
  return Math.max(o.x-w/2-min.x, max.x-o.x-w/2, o.z-d/2-min.z, max.z-o.z-d/2, o.y-min.y, max.y-o.y-h);
}

it('registers 48 new designs once, with one file for each room', () => {
  expect(files.size).toBe(48);
  expect(new Set(files.values())).toEqual(new Set(rooms.map(key)));
  expect(register([first, second, third, fourth, library]).size).toBe(233);
  expect(() => register([library, library])).toThrow('Duplicate assembly');
  // The crystal chamber keeps the props of its own room master.
  expect([...files.values()].some(url => url.includes('W21'))).toBe(false);
});

for (const room of rooms) {
  it(room + ' puts each prop on its own mount and retires its study', async () => {
    const scene = await stage(room);
    const mounts = props(scene);
    const studies = new Set<string>();
    scene.traverse(n => { if (n.userData['replaceWith']) studies.add(n.userData['replaceWith']); });
    const models = (await bench(room)).children.slice();
    expect(models).toHaveLength(counts[room]!);
    for (const model of models) {
      const id: string = model.userData['assetId'];
      const mount = mounts.get(id)!;
      expect(mounts.delete(id)).toBe(true);
      expect(studies.has(id)).toBe(true);
      expect(files.get(id)).toBe(key(room));
      expect(model.name).toBe(room + '_' + id.slice('spec007:PROP-'.length).replaceAll('-','_'));
      expect(model.position.toArray()).toEqual([0,0,0]);
      model.traverse(node => {
        expect(node.userData['mountId']).toBeUndefined();
        if (node !== model) expect(node.userData['assetId']).toBeUndefined();
        if (node instanceof Mesh) {
          expect(node.geometry.index?.count).toBeGreaterThan(0);
          expect(node.geometry.getAttribute('color').count).toBe(node.geometry.getAttribute('position').count);
        }
      });
      mount.add(model);
      scene.updateMatrixWorld(true);
      expect(excess(model, mount), id).toBeLessThan(.0002);
    }
    expect(mounts.size).toBe(0);
  });
}

it('changes only with a reading that the room shows at the same moment', async () => {
  const cues: Record<string, string[]> = {};
  for (const room of rooms) {
    const shown = new Set<string>();
    (await stage(room)).traverse(({ userData: { cue, value, replaceWith } }) => {
      if (cue && !replaceWith) shown.add(cue + ' ' + value);
    });
    (await bench(room)).traverse(({ name, userData: { cue, value, effect } }) => {
      if (!cue) return;
      expect(shown.has(cue + ' ' + value), name).toBe(true);
      (cues[room] ??= []).push([name, cue, value, effect].join(' '));
    });
    cues[room]?.sort();
  }
  // Every other mechanism stays in the room.
  expect(cues).toEqual({ W20: ['W20_ferry_hull free true across'] });
});

it('moves the ferry as far as its study did, inside its own mount', async () => {
  const scene = await stage('W20');
  const id = 'spec007:PROP-effies-island-ferry';
  const steps: number[] = [];
  scene.traverse(({ userData: { replaceWith, cue, by } }) => { if (replaceWith === id && cue === 'free') steps.push(by); });
  const boats = await bench('W20');
  const hull = boats.getObjectByName('W20_ferry_hull')!;
  expect(steps).toEqual([hull.userData['by']]);
  const mount = props(scene).get(id)!;
  mount.add(boats.getObjectByName('W20_effies_island_ferry')!);
  hull.position.x += hull.userData['by'];
  scene.updateMatrixWorld(true);
  expect(excess(hull, mount)).toBeLessThan(.0002);
});

it('leaves the moving evidence in the rooms', async () => {
  const kept: Record<string, string[]> = {
    W19: ['W19_restored', 'W19_letter_seal', 'W19_west_bolt', 'W19_east_bolt', ...Array.from({ length: 8 }, (_, i) => 'W19_align_' + i)],
    W20: ['W20_mail', 'W20_mooring', 'W20_tied', 'W20_wake'],
    W22: ['W22_west_joint', 'W22_east_joint', 'W22_synchronised', 'W22_first_piece', 'W22_last_piece', 'W22_receiver', 'W22_stranded'],
    W23: ['W23_village_span', 'W23_press_span', 'W23_postcard', 'W23_binding', 'W23_dots', 'W23_fans', 'W23_cuff_1', 'W23_cuff_-1', 'W23_direct_cab'],
  };
  for (const room of rooms) {
    const scene = await stage(room);
    for (const name of kept[room]!) {
      const { cue, replaceWith } = scene.getObjectByName(name)!.userData;
      expect(cue, name).toBeTruthy();
      expect(replaceWith, name).toBeUndefined();
    }
  }
});

it('uses solid glass, so no reading depends on transparency', async () => {
  for (const room of rooms) (await bench(room)).traverse(node => {
    if (!(node instanceof Mesh)) return;
    for (const m of [node.material].flat()) expect([m.transparent, m.opacity, m.transmission ?? 0], node.name).toEqual([false, 1, 0]);
  });
});
