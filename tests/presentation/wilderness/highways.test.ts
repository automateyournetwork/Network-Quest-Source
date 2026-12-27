// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Mesh, OrthographicCamera, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';

const stations = {
  W17: ['gregory','piston','wheel','portal','ipsum','lizzie'],
  W18: ['montgomery','signal','claw','sid','vex','evan','perry','bridget','veronica'],
};
type Room = keyof typeof stations;
type Placement = [number,number,number,number,number,number,string];
const mounts: Record<Room,Record<string,Placement>> = JSON.parse(
  readFileSync('assets-src/spec007/rooms/region-5/mounts.json','utf8'),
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
      expect(installed).toHaveLength(1);
      for (const shape of installed) expect(shape).toBeInstanceOf(Mesh);
    }
  });
}

it('keeps the moving evidence inside its original physical control in both poses', async () => {
  for (const id of Object.keys(stations) as Room[]) {
    const { position, camera, node } = await stage(id);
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
      if (effect==='turn') end.copy(position(part)).add(local.clone().applyAxisAngle(new Vector3(0,0,1),by));
      for (const point of [start,end]) {
        const delta = point.project(camera).sub(center);
        expect(Math.abs(delta.x)*600+22,part).toBeLessThan(30*w);
        expect(Math.abs(delta.y)*276+22,part).toBeLessThan(30*h);
      }
    }
    if (id==='W17') {
      inside('gregory','singing_letter','song','true');
      inside('gregory','oversize','dropped','true');
      inside('gregory','outer_packet','song','true');
      inside('portal','north_light','open','true');
      inside('portal','protocol_disc','sample','true');
      const nearby = sceneDetails();
      expect(nearby).toEqual(['spec007:PROP-error-telegram-drum','spec007:PROP-protocol-type-punch']);
    } else {
      inside('montgomery','refusal','refused','true');
      inside('montgomery','receipts','arrived','true');
      inside('claw','transport_tag','arrived','true');
      inside('claw','customer_tag','arrived','true');
      inside('claw','transport_number','arrived','true');
      inside('claw','customer_RED','first','RED');
      inside('claw','customer_BLUE','first','BLUE');
      inside('signal','gate_arm','road','true');
      inside('signal','gate_arm','road','true',new Vector3(-1.293,0,0));
      inside('veronica','tenant_receipt','ticket','true');
      expect(sceneDetails()).toEqual([]);
    }
    function sceneDetails() {
      return node('architecture').children.flatMap(o => {
        const id = o.userData['nearby'];
        return id ? [id] : [];
      }).sort();
    }
  }
});

it('puts the 24-window signal over Vex in its own physical hit and leaves the W24 arm to the road', async () => {
  const { node, position, camera } = await stage('W18');
  const flag = position('prop_validity_semaphore').add(new Vector3(0,1.368,0)).project(camera);
  const cradle = position('prop_nested_baggage_cradle').project(camera);
  expect(flag.y).toBeGreaterThan(cradle.y);
  expect(Math.abs(flag.x-cradle.x)).toBeLessThan(.05);
  for (const station of ['signal','vex']) {
    const control = 'control_'+station;
    const [w,h] = node(control).userData['size'];
    const delta = position(control).project(camera).sub(flag);
    const margin = Math.min(30*w-600*Math.abs(delta.x),30*h-276*Math.abs(delta.y));
    if (station==='vex') expect(margin).toBeGreaterThan(22);
    else expect(margin).toBeLessThan(-22);
  }
  expect(node('gate_arm').userData).toMatchObject({cue:'road',value:'true',effect:'turn'});
  expect(node('prop_validity_semaphore').userData).not.toHaveProperty('cue');
});

it('carries the same cream-eared visitor between the Ministry and the Express', () => {
  const id = 'spec007:MODEL-veronica-the-vrf-rabbit';
  const prior = JSON.parse(readFileSync('assets-src/spec007/rooms/region-4/mounts.json','utf8')).W15[id];
  expect(mounts.W18[id]!.slice(3,6)).toEqual(prior.slice(3,6));
  expect(mounts.W18[id]!.slice(0,3)).not.toEqual(prior.slice(0,3));
});
