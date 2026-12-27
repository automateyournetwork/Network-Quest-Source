// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import first from '../../../src/presentation/wilderness/scenery/library/props-1.ts';
import second from '../../../src/presentation/wilderness/scenery/library/props-2.ts';
import library from '../../../src/presentation/wilderness/scenery/library/props-3.ts';
import { register } from '../../../src/presentation/wilderness/scenery/library.ts';

const files = register([library]);
const counts: Record<string, number> = { W09: 13, W10: 12, W11: 12, W12: 12 };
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

it('registers 49 new designs once, with one file for each room', () => {
  expect(files.size).toBe(49);
  expect(new Set(files.values())).toEqual(new Set(rooms.map(key)));
  expect(register([first, second, library]).size).toBe(135);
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
    (await stage(room)).traverse(({ userData: { cue, value } }) => { if (cue) shown.add(cue + ' ' + value); });
    (await bench(room)).traverse(({ name, userData: { cue, value, effect } }) => {
      if (!cue) return;
      expect(shown.has(cue + ' ' + value), name).toBe(true);
      (cues[room] ??= []).push([name, cue, value, effect].join(' '));
    });
    cues[room]?.sort();
  }
  // The council never moves by itself. No prop answers the election, the
  // forecast, the feasibility test or the tablet.
  expect(cues).toEqual({
    W09: ['W09_parted_string cut true reveal', 'W09_whole_string cut true retire'],
    W11: ['W11_fallen_slate slide true reveal', 'W11_poised_slate slide true retire'],
    W12: ['W12_sun_shaft losses 2 retire'],
  });
});

it('leaves the moving evidence in the rooms', async () => {
  const kept: Record<string, string[]> = {
    W09: ['W09_matched', 'W09_unmatched', 'W09_silk_end_0', 'W09_silk_end_1', 'W09_lit_AC'],
    W10: ['W10_promotion', 'W10_council_packet', 'W10_painted_ribbon', 'W10_tablet_Bruno', 'W10_empty_R1'],
    W11: ['W11_cut_west', 'W11_cut_east', 'W11_caught_packs', 'W11_party_packet', 'W11_safe_boundary'],
    W12: ['W12_signal', 'W12_quiet_disk', 'W12_withdrawn', 'W12_frame_cover', 'W12_llc', 'W12_reed_letter'],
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

it('frames the room sun from behind', async () => {
  const scene = await stage('W12');
  const mount = props(scene).get('spec007:PROP-attachment-sun-disk')!;
  const model = (await bench('W12')).getObjectByName('W12_attachment_sun_disk')!;
  mount.add(model);
  scene.updateMatrixWorld(true);
  const sun = scene.getObjectByName('W12_signal')!.getWorldPosition(new Vector3());
  const toward = new Vector3(0, .4, Math.sqrt(.84));
  const up = new Vector3(0, Math.sqrt(.84), -.4);
  let nearest = -Infinity;
  model.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const position = node.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld).sub(sun);
      if (Math.hypot(p.x, p.dot(up)) < .57) nearest = Math.max(nearest, p.dot(toward));
    }
  });
  expect(nearest).toBeGreaterThan(-Infinity);
  expect(nearest).toBeLessThan(0);
});

it('shows the core relief only through the room branch', async () => {
  const mount = props(await stage('W12')).get('spec007:PROP-desert-core-relief')!;
  expect(mount.userData).toMatchObject({ cue: 'core', value: 'true', effect: 'reveal' });
  (await bench('W12')).getObjectByName('W12_desert_core_relief')!.traverse(node =>
    expect(node.userData['cue']).toBeUndefined());
});
