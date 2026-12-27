// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, expect, it } from 'vitest';
import registered from '../../../assets-src/spec007/rooms/region-7/mounts.json';

const keys = ['router','docket','count','pair','quarter','ship'];
const mounts = registered.W24;
let all: Object3D[];
let node: (name: string) => Object3D;
let origin: (name: string) => Vector3;
let inside: (key: string, world: Vector3) => boolean;

beforeAll(async () => {
  const bytes = Uint8Array.from(readFileSync('public/assets/spec007/rooms/W24/room.glb'));
  const {scene,cameras} = await new GLTFLoader().parseAsync(bytes.buffer,'');
  scene.updateMatrixWorld(true);
  expect(cameras.map(c => c.name)).toEqual(['W24_camera']);
  const camera = cameras[0]!;
  all = scene.getObjectsByProperty('isObject3D',true);
  node = name => scene.getObjectByName('W24_' + name)!;
  origin = name => node(name).getWorldPosition(new Vector3());
  // The same 44 px sample as the forest stages, on the authored plate.
  inside = (key,world) => {
    const [w,h] = node('control_' + key).userData['size'];
    const delta = world.clone().project(camera).sub(origin('control_' + key).project(camera));
    return Math.abs(delta.x)*600 + 22 <= w*30 && Math.abs(delta.y)*276 + 22 <= h*30;
  };
});

it('pairs every harbor station with contacts, a companion, a label and its registered mounts', () => {
  for (const kind of ['walk','photon','label','control']) {
    const prefix = 'W24_' + kind + '_';
    const names = all.filter(n => n.name.startsWith(prefix)).map(n => n.name.slice(prefix.length));
    expect(names.sort()).toEqual([...keys,...kind === 'walk' || kind === 'photon' ? ['entry'] : []].sort());
  }
  for (const key of ['entry',...keys]) {
    expect(origin('walk_' + key).y).toBeCloseTo(0);
    expect(origin('photon_' + key).y).toBeGreaterThan(1);
  }
  const anchors = all.filter(o => o.userData['mountId']);
  const studies = new Set(all.map(o => o.userData['replaceWith']).filter(Boolean));
  expect(anchors.map(o => o.userData['mountId']).sort()).toEqual(Object.keys(mounts).sort());
  expect([...studies].sort()).toEqual(Object.keys(mounts).sort());
  for (const [id,box] of Object.entries(mounts)) {
    const anchor = anchors.find(o => o.userData['mountId'] === id)!;
    const [x,y,z,w,d,h,key] = box;
    expect(keys).toContain(key);
    expect(anchor.userData).toMatchObject({station:key,bounds:[w,d,h]});
    expect(anchor.getWorldPosition(new Vector3()).distanceTo(new Vector3(Number(x),Number(z),-Number(y)))).toBeLessThan(.001);
  }
});

it('raises NQ for a sent letter and lights the separate reply lamp only for the return', () => {
  const letter = node('buoy_letter');
  expect(letter.userData).toMatchObject({cue:'out',value:'true',effect:'raise'});
  expect(node('out_light').userData).toMatchObject({cue:'out',value:'true',effect:'reveal'});
  for (const name of ['reply_light','reply_impression'])
    expect(node(name).userData).toMatchObject({cue:'reply',value:'true',effect:'reveal'});
  expect(node('return_vane').userData).toMatchObject({cue:'reply',value:'true',effect:'turn'});
  expect(inside('quarter',origin('buoy_letter'))).toBe(true);
  letter.position.y += letter.userData['by'];
  expect(inside('quarter',origin('buoy_letter'))).toBe(true);
  expect(inside('quarter',origin('reply_light'))).toBe(true);
  expect(origin('reply_light').x - origin('out_light').x).toBeGreaterThan(4);
  expect(inside('quarter',origin('control_docket'))).toBe(false);
});

it('hangs one evidence tag for each fieldwork proof beside the Accord and the ready lamp', () => {
  const places = new Set<string>();
  for (let i = 1; i <= 23; i++) {
    const id = String(i).padStart(2,'0'), tag = 'proof_' + id;
    expect(node(tag).userData).toMatchObject({cue:'o' + id,value:'true',effect:'reveal',
      replaceWith:'spec007:PROP-harbor-hearing-desk'});
    expect(inside('docket',origin(tag))).toBe(true);
    places.add(origin(tag).toArray().map(v => v.toFixed(3)).join());
  }
  expect(places.size).toBe(23);
  expect(node('accord_ribbon').userData).toMatchObject({cue:'accord',value:'true',effect:'reveal'});
  expect(node('docket_ready').userData).toMatchObject({cue:'ready',value:'true',effect:'reveal'});
});

it('flies every verdict from the same yard and gives Closure its own report, lid and lamps', () => {
  const emblems = {verdict_road:['verdict','road'],verdict_living:['verdict','living'],
    verdict_worlds:['globe','true'],verdict_closure:['filed','true']};
  const spots = Object.entries(emblems).map(([name,[cue,value]]) => {
    expect(node(name).userData).toMatchObject({cue,value,effect:'reveal'});
    return origin(name);
  });
  for (const spot of spots) expect(spot.distanceTo(spots[0]!)).toBeLessThan(.001);
  // Each ending also changes something on the quay beside its emblem.
  for (const [name,cue,value] of [['night_watch','verdict','road'],['living_breakwater','verdict','living'],
    ['antler_path','verdict','living'],['joined_families','globe','true'],['chest_report','filed','true'],
    ['filing_watch','filed','true']]) expect(node(name!).userData).toMatchObject({cue,value,effect:'reveal'});
  const lid = node('chest_lid');
  expect(lid.userData).toMatchObject({cue:'filed',value:'true',effect:'raise'});
  expect(inside('docket',origin('chest_lid'))).toBe(true);
  lid.position.y += lid.userData['by'];
  expect(inside('docket',origin('chest_lid'))).toBe(true);
  // Any signature closes the console and grants the same invitation.
  for (const name of ['hearing_closed','invitation','cargo_numbers'])
    expect(node(name).userData).toMatchObject({cue:'signed',value:'true',effect:'reveal'});
  expect(node('idle_flags').userData).toMatchObject({cue:'signed',value:'true',effect:'retire'});
});

it('keeps the future ship behind a boom that no observation or verdict can open', () => {
  for (const name of ['future_ship','harbor_boom']) {
    const part = node(name);
    expect(part).toBeDefined();
    part.traverse(o => expect(o.userData['cue']).toBeUndefined());
  }
  expect(origin('harbor_boom').z).toBeGreaterThan(origin('future_ship').z);
  expect(inside('ship',origin('harbor_boom'))).toBe(true);
});
