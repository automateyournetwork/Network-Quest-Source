// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import first from '../../../src/presentation/wilderness/scenery/library/props-1.ts';
import second from '../../../src/presentation/wilderness/scenery/library/props-2.ts';
import third from '../../../src/presentation/wilderness/scenery/library/props-3.ts';
import library from '../../../src/presentation/wilderness/scenery/library/props-4.ts';
import { register } from '../../../src/presentation/wilderness/scenery/library.ts';

const files = register([library]);
const counts: Record<string, number> = { W13: 12, W14: 12, W15: 14, W16: 12 };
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

it('registers 50 new designs once, with one file for each room', () => {
  expect(files.size).toBe(50);
  expect(new Set(files.values())).toEqual(new Set(rooms.map(key)));
  expect(register([first, second, third, library]).size).toBe(185);
  expect(() => register([library, library])).toThrow('Duplicate assembly');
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
  // The library and the concert keep every mechanism in the room.
  expect(cues).toEqual({
    W13: ['W13_astrolabe_retire joined true retire', 'W13_astrolabe_reveal joined true reveal',
      'W13_catch_retire reset true retire', 'W13_catch_reveal reset true reveal',
      'W13_crest_folded reset true retire', 'W13_crest_open reset true reveal',
      'W13_error_window reset true reveal', 'W13_subcode_window reset true reveal'],
    W14: ['W14_sash_silk vote P retire'],
  });
});

it('leaves the moving evidence in the rooms', async () => {
  const kept: Record<string, string[]> = {
    W13: ['W13_market_open_packet', 'W13_bad_peer_observed', 'W13_clapper_arm', 'W13_west_draw', 'W13_east_draw', 'W13_return_embers'],
    W14: ['W14_offer_clip', 'W14_vote_P', 'W14_vote_Q', 'W14_ribbon_end_1', 'W14_ribbon_end_-1', 'W14_certified'],
    W15: ['W15_book_red', 'W15_book_blue', 'W15_shutter_red', 'W15_shutter_blue', 'W15_service_seal'],
    W16: ['W16_pointer', 'W16_read_shared', 'W16_read_solo', 'W16_duplicate', 'W16_echo_shutter', 'W16_new_join'],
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

it('leaves the policy hooks standing when the sash comes off', async () => {
  const sash = (await bench('W14')).getObjectByName('W14_treaty_sash')!;
  const silk = sash.getObjectByName('W14_sash_silk')!;
  const hooks = new Box3().setFromObject(sash, true);
  silk.removeFromParent();
  const left = new Box3().setFromObject(sash, true);
  expect(left.min.x).toBeCloseTo(hooks.min.x, 4);
  expect(left.max.x).toBeCloseTo(hooks.max.x, 4);
  expect(left.max.y).toBeGreaterThan(.7);
});
