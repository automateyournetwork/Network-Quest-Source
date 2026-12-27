// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import mounts from '../../../assets-src/spec007/rooms/region-3/mounts.json';

const rooms = {
  W09: ['spider','orrery','osprey','roost','prism'],
  W10: ['dora','easel','conch','ram','nessa','toll'],
  W11: ['eddie','hub','query','sia','compass','abacus'],
  W12: ['ibis','guardian','tray','press','dial','chisel'],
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

for (const room of ['W09','W10','W11','W12'] as const) {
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

it('distinguishes Full from SPF and tears the C–B strand at both ends', async () => {
  const {node,origin,inside} = await load('W09');
  expect(node('unmatched').userData).toMatchObject({cue:'full',value:'true',effect:'retire'});
  expect(node('matched').userData).toMatchObject({cue:'full',value:'true',effect:'reveal'});
  for (const edge of ['AC','CB','BD','AB','CE','DE','CD'])
    expect(node('lit_' + edge).userData).toMatchObject({cue:edge.toLowerCase(),value:'true',effect:'reveal'});
  const ends = [node('silk_end_0'),node('silk_end_1')];
  const segment = origin('silk_end_1').sub(origin('silk_end_0')).multiplyScalar(.5);
  const seam = () => ends[0]!.localToWorld(segment.clone()).distanceTo(ends[1]!.localToWorld(segment.clone().negate()));
  expect(seam()).toBeLessThan(.001);
  for (const end of ends) {
    expect(end.userData).toMatchObject({cue:'cut',value:'true',effect:'turn'});
    end.rotation.z += end.userData['by'];
  }
  expect(seam()).toBeGreaterThan(.95);
  const packet = node('harp_packet');
  expect(inside('spider',origin('harp_packet'))).toBe(true);
  packet.position.y += packet.userData['by'];
  expect(inside('spider',origin('harp_packet'))).toBe(true);
  expect(inside('spider',origin('control_roost'))).toBe(false);
});

it('rotates the pointer toward Bruno while the packet waits for the filter', async () => {
  const {node,origin,inside} = await load('W10');
  for (const [person,cue] of [['Bruno','designated'],['R1','backup']]) {
    expect(node('tablet_' + person).userData).toMatchObject({cue,value:person,effect:'reveal'});
    expect(node('empty_' + person).userData).toMatchObject({cue,value:person,effect:'retire'});
    expect(origin('tablet_' + person).distanceTo(origin('empty_' + person))).toBeLessThan(.001);
  }
  const pointer = node('promotion');
  expect(pointer.userData).toMatchObject({cue:'designated',value:'Bruno',effect:'turn'});
  const tip = () => pointer.localToWorld(new Vector3(0,.504,-.22));
  const start = tip();
  expect(inside('dora',start)).toBe(true);
  pointer.rotation.z += pointer.userData['by'];
  expect(tip().x).toBeLessThan(start.x-.39);
  expect(inside('dora',tip())).toBe(true);
  const packet = node('council_packet');
  expect(packet.userData).toMatchObject({cue:'sifted',value:'true',effect:'raise'});
  expect(inside('dora',origin('council_packet'))).toBe(true);
  packet.position.y += packet.userData['by'];
  expect(inside('dora',origin('council_packet'))).toBe(true);
  expect(inside('easel',origin('council_packet'))).toBe(false);
});

it('lowers both bridge halves before the party lookup slides the case across', async () => {
  const {node,origin,inside} = await load('W11');
  for (const [side,sign] of [['west',1],['east',-1]] as const) {
    const hinge = node('cut_' + side);
    expect(hinge.userData).toMatchObject({cue:'slide',value:'true',effect:'turn'});
    const end = () => hinge.localToWorld(new Vector3(1.75*sign,0,0));
    const top = end();
    hinge.rotation.z += hinge.userData['by'];
    expect(end().y).toBeLessThan(top.y-1);
  }
  const packet = node('party_packet');
  expect(packet.userData).toMatchObject({cue:'route',value:'Y',effect:'across'});
  expect(node('party_window').userData).toMatchObject({cue:'route',value:'Y',effect:'reveal'});
  expect(inside('eddie',origin('party_packet'))).toBe(true);
  packet.position.x += packet.userData['by'];
  expect(origin('party_packet').x).toBeCloseTo(origin('party_window').x,3);
  expect(inside('eddie',origin('party_packet'))).toBe(true);
  packet.position.x += 2;
  expect(inside('eddie',origin('party_packet'))).toBe(false);
});

it('keeps the relief branch-specific, shows the bytes on inspection and lowers the crown only on the second loss', async () => {
  const {node,origin,inside,all} = await load('W12');
  const relief = 'spec007:PROP-desert-core-relief';
  const pair = all.filter(o => [o.userData['mountId'],o.userData['replaceWith']].includes(relief));
  expect(pair).toHaveLength(2);
  for (const part of pair) expect(part.userData).toMatchObject({cue:'core',value:'true',effect:'reveal'});
  const cover = node('frame_cover');
  expect(cover.userData).toMatchObject({cue:'tablet',value:'true',effect:'raise'});
  expect(node('llc').userData).toMatchObject({cue:'tablet',value:'true',effect:'reveal'});
  expect(inside('tray',origin('frame_cover'))).toBe(true);
  cover.position.y += cover.userData['by'];
  expect(origin('frame_cover').y).toBeGreaterThan(origin('llc').y+.74);
  expect(inside('tray',origin('frame_cover'))).toBe(true);
  expect(inside('tray',origin('llc'))).toBe(true);
  expect(inside('press',origin('llc'))).toBe(false);
  expect(node('east_lamp').userData).toMatchObject({cue:'east',value:'true',effect:'retire'});
  expect(node('west_lamp').userData).toMatchObject({cue:'losses',value:'2',effect:'retire'});
  expect(node('reed_letter').userData).toMatchObject({cue:'released',value:'true',effect:'retire'});
  const crown = node('upper_crown');
  expect(crown.userData).toMatchObject({replaceWith:'spec007:MODEL-the-double-crowned-sphinx',
    cue:'losses',value:'2',effect:'raise',by:-.718});
  expect(inside('guardian',origin('upper_crown'))).toBe(true);
  crown.position.y += crown.userData['by'];
  expect(inside('guardian',origin('upper_crown'))).toBe(true);
});
