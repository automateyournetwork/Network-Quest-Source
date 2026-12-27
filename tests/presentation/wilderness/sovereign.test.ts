// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Mesh, OrthographicCamera, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';

const stations = {
  W13: ['porter','kite','baron','phoenix','sand'],
  W14: ['stair','preston','crabs','lord','mirror','phoenix'],
  W15: ['passport','library','villages','quill','polly','rita'],
  W16: ['organ','baton','shells','pimothy','rupert','harmonium'],
};
type Room = keyof typeof stations;
type Placement = [number,number,number,number,number,number,string];
const mounts: Record<Room,Record<string,Placement>> = JSON.parse(
  readFileSync('assets-src/spec007/rooms/region-4/mounts.json','utf8'),
);

async function stage(room: Room) {
  const data = readFileSync('public/assets/spec007/rooms/' + room + '/room.glb');
  const { scene, cameras } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
  scene.updateMatrixWorld(true);
  const camera = cameras[0]!;
  expect(cameras.map(c => c.name)).toEqual([room+'_camera']);
  expect(camera).toBeInstanceOf(OrthographicCamera);
  const node = (part: string) => scene.getObjectByName(room+'_'+part)!;
  const position = (part: string) => node(part).getWorldPosition(new Vector3());
  return { scene, camera, node, position };
}

for (const id of Object.keys(stations) as Room[]) {
  it(id + ' preserves the actor pairs, station controls and all registered fittings', async () => {
    const { scene, camera, node, position } = await stage(id);
    const keys = stations[id];
    const objects = scene.getObjectsByProperty('isObject3D',true);
    for (const kind of ['walk','photon','control','label']) {
      const prefix = id+'_'+kind+'_';
      const names = objects.filter(n => n.name.startsWith(prefix)).map(n => n.name.slice(prefix.length));
      const places = kind==='walk'||kind==='photon' ? ['entry',...keys] : [...keys];
      expect(names.sort()).toEqual(places.sort());
      for (const place of places) {
        const p = position(kind+'_'+place);
        if (kind==='walk') expect(p.y).toBeCloseTo(0);
        if (kind==='control') expect(node(kind+'_'+place).userData['hit']).toBe(place);
        p.project(camera);
        expect(Math.max(Math.abs(p.x),Math.abs(p.y))).toBeLessThan(1);
      }
    }
    const anchors = objects.filter(n => n.userData['mountId']);
    const fittings = objects.filter(n => n.userData['replaceWith']);
    const expected = Object.keys(mounts[id]).sort();
    expect(anchors.map(n => n.userData['mountId']).sort()).toEqual(expected);
    expect([...new Set(fittings.map(n => n.userData['replaceWith']))].sort()).toEqual(expected);
    for (const anchor of anchors) {
      const key = anchor.userData['mountId'];
      const [x,y,z,w,d,h,station] = mounts[id][key]!;
      expect(keys).toContain(station);
      expect(anchor.userData['station']).toBe(station);
      expect(anchor.getWorldPosition(new Vector3()).distanceTo(new Vector3(x,z,-y))).toBeLessThan(.001);
      expect(anchor.userData['bounds']).toEqual([w,d,h]);
      const installed = fittings.filter(n => n.userData['replaceWith']===key);
      expect(installed).toHaveLength(key==='spec007:PROP-barons-double-awning' ? 2 : 1);
      for (const shape of installed) expect(shape).toBeInstanceOf(Mesh);
    }
  });
}

it('keeps the same Phoenix in the Bazaar and Parliament with room-specific pivots', () => {
  const guardian = 'spec007:MODEL-border-guardian-phoenix';
  const a = mounts.W13[guardian]!, b = mounts.W14[guardian]!;
  expect(a.slice(3)).toEqual(b.slice(3));
  expect(a.slice(0,3)).not.toEqual(b.slice(0,3));
});

it('keeps the moving evidence inside its original physical control in both poses', async () => {
  for (const id of Object.keys(stations) as Room[]) {
    const { position, camera, node } = await stage(id);
    // These offsets are in the local GLB basis. The forest pointer sits
    // left of its pivot. The stage moves the pivot to turn the page.
    function inside(key: string, part: string, cue: string, value: string, local = new Vector3()) {
      const control = node('control_'+key);
      const center = position('control_'+key).project(camera);
      const [w,h] = control.userData['size'];
      const item = node(part);
      expect(item.userData).toMatchObject({cue,value});
      const { effect, by } = item.userData;
      const start = position(part).add(local);
      const end = start.clone();
      if (effect==='raise') end.y += by;
      if (effect==='across') end.x += by;
      for (const point of [start,end]) {
        const delta = point.project(camera).sub(center);
        expect(Math.abs(delta.x)*600+22,part).toBeLessThan(30*w);
        expect(Math.abs(delta.y)*276+22,part).toBeLessThan(30*h);
      }
    }
    switch (id) {
      case 'W13':
        for (const part of ['market_open_packet','bad_peer_observed']) inside('baron',part,'reset','true');
        for (const part of ['west_draw','east_draw','market_seal']) inside('baron',part,'joined','true');
        inside('baron','exchange','open','true');
        break;
      case 'W14':
        inside('lord','offer_clip','vote','P');
        inside('lord','vote_Q','vote','Q');
        inside('lord','vote_P','vote','P');
        inside('lord','certified','settled','true');
        break;
      case 'W15':
        for (const color of ['red','blue']) {
          inside('library','shutter_'+color,color,'true');
          inside('library','book_'+color,color,'true');
        }
        inside('library','service_seal','settled','true');
        break;
      case 'W16':
        inside('pimothy','pointer','tree','solo',new Vector3(-.759,0,.083));
        inside('pimothy','read_shared','tree','shared');
        inside('pimothy','read_solo','tree','solo');
        inside('pimothy','duplicate','filed','true');
        inside('pimothy','finale','filed','true');
        inside('harmonium','new_join','ticket','true');
    }
  }
});
