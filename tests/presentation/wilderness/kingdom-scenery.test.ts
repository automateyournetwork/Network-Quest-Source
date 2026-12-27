// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import mounts from '../../../assets-src/spec007/rooms/region-2/mounts.json';

const rooms = {
  W06: ['bridge','knight','biff','hole','wheel'],
  W07: ['frog','paddle','buoy','boat','count'],
  W08: ['prince','summy','pond','horn','roulette','card'],
};

async function load(room: keyof typeof rooms) {
  const bytes = Uint8Array.from(readFileSync('public/assets/spec007/rooms/' + room + '/room.glb'));
  const {scene,cameras} = await new GLTFLoader().parseAsync(bytes.buffer,'');
  scene.updateMatrixWorld(true);
  expect(cameras.map(c => c.name)).toEqual([room + '_camera']);
  const camera = cameras[0]!;
  const all = scene.getObjectsByProperty('isObject3D',true);
  const node = (name: string) => scene.getObjectByName(room + '_' + name)!;
  const origin = (name: string) => node(name).getWorldPosition(new Vector3());
  // Test against the authored plate, preserving at least a 44 px square at
  // the sample. The desktop checks also use the scaled real DOM hit areas.
  const inside = (key: string, world: Vector3) => {
    const ref = 'control_' + key;
    const [w,h] = node(ref).userData['size'];
    const delta = world.clone().project(camera).sub(origin(ref).project(camera));
    return Math.abs(delta.x)*600 + 22 <= w*30 && Math.abs(delta.y)*276 + 22 <= h*30;
  };
  return {all,node,inside,origin};
}

for (const room of ['W06','W07','W08'] as const) {
  it(room + ' pairs every station with a floor contact, companion, label and correctly sized mounts', async () => {
    const {all,origin} = await load(room);
    const keys = rooms[room];
    for (const kind of ['walk','photon','label','control']) {
      const prefix = room + '_' + kind + '_';
      const names = all.filter(n => n.name.startsWith(prefix)).map(o => o.name.slice(prefix.length));
      const expected = kind === 'walk' || kind === 'photon' ? [...keys,'entry'] : [...keys];
      expect(names.sort()).toEqual(expected.sort());
    }
    for (const key of ['entry',...keys]) {
      expect(origin('walk_' + key).y).toBeCloseTo(0);
      expect(origin('photon_' + key).y).toBeGreaterThan(1);
    }
    const anchors = all.filter(o => o.userData['mountId']);
    const studies = new Set(all.map(o => o.userData['replaceWith']).filter(Boolean));
    expect(anchors.map(o => o.userData['mountId']).sort()).toEqual(Object.keys(mounts[room]).sort());
    expect([...studies].sort()).toEqual(Object.keys(mounts[room]).sort());
    for (const [id,box] of Object.entries(mounts[room])) {
      const anchor = anchors.find(o => o.userData['mountId'] === id)!;
      const [x,y,z,w,d,h,key] = box;
      expect(keys).toContain(key);
      expect(anchor.userData).toMatchObject({station:key,bounds:[w,d,h]});
      expect(anchor.getWorldPosition(new Vector3()).distanceTo(new Vector3(Number(x),Number(z),-Number(y)))).toBeLessThan(.001);
    }
  });
}

it('the far hinge drops toward water, the packet remains usable and repair alone cannot hoist the semaphore', async () => {
  const {node,inside,origin} = await load('W06');
  expect(node('return_signal').userData).toMatchObject({cue:'recovered',value:'true',effect:'turn'});
  expect(node('keeper_badge').userData).toMatchObject({cue:'phase',value:'proven',effect:'reveal'});
  expect(inside('bridge',origin('pinned_packet'))).toBe(true);
  const leaf = node('far_leaf');
  expect(leaf.userData).toMatchObject({cue:'cut',effect:'turn',value:'true'});
  const timber = () => leaf.localToWorld(new Vector3(1.03,.213,0));
  const before = timber();
  expect(inside('bridge',before)).toBe(true);
  leaf.rotation.z += leaf.userData['by'];
  const after = timber();
  expect(before.y - after.y).toBeCloseTo(.75,2);
  expect(inside('bridge',after)).toBe(true);
  expect(inside('bridge',origin('control_wheel'))).toBe(false);
});

it('the sixteenth pad sinks with its eventual replacement while the number stays reachable above water', async () => {
  const {node,inside,origin} = await load('W07');
  expect(inside('frog',origin('mail_packet'))).toBe(true);
  const sinking = {cue:'sunk',effect:'raise',value:'true',by:-1.43};
  expect(node('mount_03').userData).toMatchObject({...sinking,mountId:'spec007:PROP-sixteenth-lily-pad'});
  expect(node('study_sixteenth_lily_pad').userData).toMatchObject(sinking);
  const sign = node('sixteen');
  expect(sign.userData).toMatchObject({...sinking,by:-.486});
  expect(inside('frog',origin('sixteen'))).toBe(true);
  sign.position.y += sign.userData['by'];
  expect(inside('frog',origin('sixteen'))).toBe(true);
  sign.position.y -= 2;
  expect(inside('frog',origin('sixteen'))).toBe(false);
});

it('the two mansions part in opposite directions and the staircase waits for both walks', async () => {
  const {node,inside,origin} = await load('W08');
  expect(inside('prince',origin('invitation'))).toBe(true);
  expect(node('stairs').userData).toMatchObject({cue:'phase',effect:'reveal',value:'proven'});
  for (const [key,direction] of [['estate_east',1],['estate_west',-1]] as const) {
    const house = node(key);
    expect(house.userData).toMatchObject({cue:'unfolded',effect:'across',value:'true',by:.663*direction});
    const test = () => inside('prince',origin(key).add(new Vector3(0,.966,0)));
    expect(test()).toBe(true);
    house.position.x += house.userData['by'];
    expect(test()).toBe(true);
    house.position.x += direction;
    expect(test()).toBe(false);
  }
});
