// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import returning from '../../../src/presentation/wilderness/scenery/library/returning.ts';
import { register } from '../../../src/presentation/wilderness/scenery/library.ts';

const rooms = {
  W01: ['gary','letter','seal','proxy'],
  W02: ['maskwell','fences','quilt','cottage','bridge'],
  W03: ['cart','henry','harriet','seal','victor','llamas','vector','dot','rudy'],
  W04: ['bench','barry','seal','deputy','file'],
};

function model(url: string) {
  const data = Uint8Array.from(readFileSync('public/' + url));
  return new GLTFLoader().parseAsync(data.buffer, '');
}

it('resolves the returning Seal by its original assembly and rejects a second owner', async () => {
  const library = register([returning]);
  const id = 'spec002:ASSET-CH02';
  const file = await model(library.get(id)!);
  expect(file.scene.getObjectByName('CH02_body')?.userData['assetId']).toBe(id);
  expect(() => register([returning,returning])).toThrow('Duplicate assembly ' + id);
});

for (const [room, keys] of Object.entries(rooms)) {
  it(room + ' has one pair of actors per stop and one physical control per station', async () => {
    const { scene, cameras } = await model('assets/spec007/rooms/' + room + '/room.glb');
    scene.updateMatrixWorld(true);
    expect(cameras.map(c => c.name)).toEqual([room + '_camera']);
    const camera = cameras[0]!;
    const points = (kind: string) => {
      const matches = scene.getObjectsByProperty('isObject3D',true)
        .filter(node => node.name.startsWith(room + '_' + kind + '_'));
      return matches.map(node => node.name.slice(room.length + kind.length + 2)).sort();
    };
    const point = (key: string) => scene.getObjectByName(room + '_' + key)!.getWorldPosition(new Vector3());
    expect(points('walk')).toEqual(['entry',...keys].sort());
    expect(points('photon')).toEqual(['entry',...keys].sort());
    expect(points('control')).toEqual([...keys].sort());
    expect(points('label')).toEqual([...keys].sort());
    for (const key of keys) {
      const label = point('label_' + key).project(camera);
      expect(Math.abs(label.x)).toBeLessThan(1);
      expect(Math.abs(label.y)).toBeLessThan(1);
      expect(point('walk_' + key).y).toBeCloseTo(0);
    }
    if (room === 'W01') {
      // The physical letter rises after send. Both wrappers must still be
      // inside the same native control with a selectable margin.
      const hit = scene.getObjectByName('W01_control_letter')!;
      const [width,height] = hit.userData['size'];
      const center = point('control_letter').project(camera);
      for (const wrap of ['arrival_wrap','outgoing_wrap']) {
        const delta = point(wrap).project(camera).sub(center);
        expect(Math.abs(delta.x)*600 + 22).toBeLessThan(width*30);
        expect(Math.abs(delta.y)*276 + 22).toBeLessThan(height*30);
      }
    }
  });
}
