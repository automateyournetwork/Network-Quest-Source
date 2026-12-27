// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import first from '../../../src/presentation/wilderness/scenery/library/props-1.ts';
import library from '../../../src/presentation/wilderness/scenery/library/props-2.ts';
import { register } from '../../../src/presentation/wilderness/scenery/library.ts';

const files = register([library]);
const rooms = ['W06','W07','W08'];
const key = (room: string) => 'assets/spec007/props/' + room + '/props.glb';
const data = (url: string) => Uint8Array.from(readFileSync('public/' + url));
const gltf = (url: string) => new GLTFLoader().parseAsync(data(url).buffer, '');
const stage = async (room: string) => (await gltf('assets/spec007/rooms/' + room + '/room.glb')).scene;
const bench = async (room: string) => (await gltf(key(room))).scene;
const extras = (scene: Object3D, name: string) => scene.getObjectByName(name)!.userData;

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
/** Metres beyond the registered width, depth and height. */
function excess(model: Object3D, mount: Object3D) {
  const [w,d,h]: [number,number,number] = mount.userData['bounds'];
  const o = mount.getWorldPosition(new Vector3());
  const { min, max } = new Box3().setFromObject(model, true);
  return Math.max(o.x-w/2-min.x, max.x-o.x-w/2, o.z-d/2-min.z, max.z-o.z-d/2, o.y-min.y, max.y-o.y-h);
}

it('registers 36 new designs once, with one file for each room', () => {
  expect(files.size).toBe(36);
  expect(new Set(files.values())).toEqual(new Set(rooms.map(key)));
  expect(register([first, library]).size).toBe(86);
  expect(() => register([library, library])).toThrow('Duplicate assembly');
});

it('leaves the fourteen Hall props inside the approved W05 room', async () => {
  const book = JSON.parse(readFileSync('assets-src/spec007/inventory.json', 'utf8')) as {
    assets: { id: string; task: string; roomId: string; node: string; reference?: { exportSha256: string } }[] };
  const rows = book.assets.filter(a => a.task === 'T180' && a.roomId === 'spec007:W05');
  expect(rows).toHaveLength(14);
  const url = 'assets/spec007/rooms/W05/room.glb';
  const sha = createHash('sha256').update(data(url)).digest('hex');
  const { scene } = await gltf(url);
  for (const row of rows) {
    expect(row.reference!.exportSha256).toBe(sha);
    expect(files.has(row.id)).toBe(false);
    const model = scene.getObjectByName(row.node)!;
    expect(model.userData['assetId']).toBe(row.id);
    expect(new Box3().setFromObject(model).isEmpty()).toBe(false);
  }
});

for (const room of rooms) {
  it(room + ' puts each prop on its own mount and retires its study', async () => {
    const scene = await stage(room);
    const mounts = props(scene);
    const studies = new Set<string>();
    scene.traverse(n => { if (n.userData['replaceWith']) studies.add(n.userData['replaceWith']); });
    const models = (await bench(room)).children.slice();
    expect(models).toHaveLength(12);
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

it('moves only on readings that the room has already disclosed', async () => {
  const cues: Record<string, string[]> = {};
  for (const room of rooms) {
    (await bench(room)).traverse(({ name, userData: { cue, value, effect } }) => {
      if (cue) (cues[room] ??= []).push([name, cue, value, effect].join(' '));
    });
    cues[room]?.sort();
  }
  // Nothing on the causeway or reel may answer the pending route question.
  expect(cues).toEqual({
    W06: ['W06_bridge_arm cut true turn', 'W06_far_leaf cut true turn',
      'W06_parted_chains cut true reveal', 'W06_taut_chains cut true retire'],
    W08: ['W08_counterweight phase proven raise', 'W08_estate_east unfolded true across',
      'W08_estate_west unfolded true across', 'W08_stowed_stair phase proven retire'],
  });
});

it('drops the new span about the original hinge and leaves the returned-probe arm to the room', async () => {
  const scene = await stage('W06');
  const mount = props(scene).get('spec007:PROP-distant-drawbridge')!;
  const old = scene.getObjectByName('W06_far_leaf')!;
  const pivot = old.getWorldPosition(new Vector3());
  const by: number = old.userData['by'];
  const model = (await bench('W06')).getObjectByName('W06_distant_drawbridge')!;
  mount.add(model);
  scene.updateMatrixWorld(true);
  const leaf = model.getObjectByName('W06_far_leaf')!;
  expect(leaf.getWorldPosition(new Vector3()).distanceTo(pivot)).toBeLessThan(.0001);
  expect(leaf.userData['by']).toBe(by);
  leaf.rotation.z += by;
  scene.updateMatrixWorld(true);
  expect(excess(model, mount)).toBeLessThan(.0002);
  const signal = extras(scene, 'W06_return_signal');
  expect(signal).toMatchObject({ cue: 'recovered', value: 'true' });
  expect(signal['replaceWith']).toBeUndefined();
});

it('sinks the pad once, through the room mount', async () => {
  const mount = props(await stage('W07')).get('spec007:PROP-sixteenth-lily-pad')!;
  expect(mount.userData).toMatchObject({ cue: 'sunk', value: 'true', effect: 'raise', by: -1.43 });
  const pad = (await bench('W07')).getObjectByName('W07_sixteenth_lily_pad')!;
  pad.traverse(node => expect(node.userData['cue']).toBeUndefined());
  // The whole platform goes under the pond surface at zero.
  mount.position.y += mount.userData['by'];
  mount.add(pad);
  mount.updateWorldMatrix(true, true);
  expect(new Box3().setFromObject(pad, true).max.y).toBeLessThan(0);
});

it('parts both estates inside the stage and trades stowed treads for the room stair', async () => {
  const scene = await stage('W08');
  const mounts = props(scene);
  const ballroom = mounts.get('spec007:PROP-separated-ballroom')!;
  const models = await bench('W08');
  const model = models.getObjectByName('W08_separated_ballroom')!;
  ballroom.add(model);
  const gap = () => {
    scene.updateMatrixWorld(true);
    const [west, east] = ['west','east'].map(s => new Box3().setFromObject(model.getObjectByName('W08_estate_' + s)!, true));
    return east!.min.x - west!.max.x;
  };
  const closed = gap();
  for (const [side, by] of [['west',-.663],['east',.663]] as const) {
    const estate = model.getObjectByName('W08_estate_' + side)!;
    expect(estate.userData['by']).toBe(by);
    estate.position.x += by;
  }
  expect(gap() - closed).toBeCloseTo(1.326, 4);
  expect(excess(model, ballroom)).toBeLessThan(.0002);
  expect(extras(models, 'W08_stowed_stair')).toMatchObject({ cue: 'phase', value: 'proven', effect: 'retire' });
  expect(extras(scene, 'W08_stairs')).toMatchObject({ cue: 'phase', value: 'proven', effect: 'reveal' });
});
