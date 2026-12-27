// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import library from '../../../src/presentation/wilderness/scenery/library/props-1.ts';
import { register } from '../../../src/presentation/wilderness/scenery/library.ts';

const files = register([library]);
const chair = 'spec007:PROP-seals-beach-chair';
const data = (url: string) => Uint8Array.from(readFileSync('public/' + url));
const gltf = (url: string) => new GLTFLoader().parseAsync(data(url).buffer, '');
const key = (room: string) => 'assets/spec007/props/' + room + '/props.glb';
const rooms = ['W01','W02','W03','W04'];
function expectLocalGeometry(parent: Object3D, available: [number,number,number]) {
  const [w,d,h] = available;
  const {min,max} = new Box3().setFromObject(parent,true);
  expect(Math.max(Math.abs(min.x),Math.abs(max.x))).toBeLessThanOrEqual(w/2+.0001);
  expect(Math.max(Math.abs(min.z),Math.abs(max.z))).toBeLessThanOrEqual(d/2+.0001);
  expect(min.y).toBeCloseTo(0,3);
  expect(max.y).toBeLessThanOrEqual(h+.0001);
  expect(max.y).toBeGreaterThan(.1);
}

it('keeps one ID per design, with one local file per room and a small chair return', () => {
  expect(files.size).toBe(50);
  expect(new Set(files.values())).toEqual(new Set([...rooms.map(key),'assets/spec007/props/W01/reuse/seals-beach-chair.glb']));
  expect(files.get(chair)).toBe('assets/spec007/props/W01/reuse/seals-beach-chair.glb');
  expect(() => register([library,library])).toThrow('Duplicate assembly');
});

for (const room of rooms) {
  it(room+' brings each prop to the T167 stop exactly once', async () => {
    const {scene} = await gltf('assets/spec007/rooms/'+room+'/room.glb');
    const expected = new Map<string,Object3D>();
    scene.traverse(node => {
      const id: string | undefined = node.userData['mountId'];
      if (id?.startsWith('spec007:PROP-')) {
        expect(expected.has(id)).toBe(false);
        expected.set(id,node);
      }
    });
    const roots = (await gltf(key(room))).scene.children.slice();
    if (room==='W01') roots.push(...(await gltf(files.get(chair)!)).scene.children);
    expect(roots.length).toBe(room==='W01'||room==='W03' ? 13 : 12);
    for (const model of roots) {
      const id: string = model.userData['assetId'];
      const anchor = expected.get(id)!;
      expect(expected.delete(id)).toBe(true);
      expectLocalGeometry(model,anchor.userData['bounds']);
      expect(anchor.userData['station']).toBeTruthy();
      const station = scene.getObjectByName(room+'_control_'+anchor.userData['station']);
      expect(station).toBeDefined();
      if (id!==chair) {
        expect(files.get(id)).toBe(key(room));
        expect(model.position.toArray()).toEqual([0,0,0]);
        expect(model.name).toBe(room+'_'+id.slice('spec007:PROP-'.length).replaceAll('-','_'));
      }
      model.traverse(node => {
        expect(node.userData['mountId']).toBeUndefined();
        if (node!==model) expect(node.userData['assetId']).toBeUndefined();
        if (node instanceof Mesh) {
          expect(node.geometry.index?.count).toBeGreaterThan(0);
          expect(node.geometry.getAttribute('color').count).toBe(node.geometry.getAttribute('position').count);
        }
      });
      const position = anchor.getWorldPosition(new Vector3());
      anchor.add(model);
      if (id!==chair) expect(model.getWorldPosition(new Vector3()).distanceTo(position)).toBeCloseTo(0);
    }
    expect(expected.size).toBe(0);
  });
}

it('leaves the W21 folding joint, both meshes and their material colours intact', async () => {
  const old = (await gltf('assets/spec007/rooms/W21/room.glb')).scene;
  const url = files.get(chair)!;
  const {scene} = await gltf(url);
  expect(data(url).byteLength).toBeLessThan(64*1024);
  expect(scene.children.length).toBe(1);
  const model = scene.children[0]!;
  expect(model.name).toBe('W21_seals_beach_chair');
  expect(model.userData).toMatchObject({assetId:chair,cue:'chair',effect:'reveal',value:'true'});
  expect(model.position.y).toBeCloseTo(23/60);
  expect(model.children.map(n=>n.name)).toEqual(['Chair_fold']);
  for (const child of [model,...model.children]) {
    const original = old.getObjectByName(child.name)!;
    if (!(child instanceof Mesh && original instanceof Mesh)) throw new Error('Lost chair face');
    if (child!==model) expect(child.position).toEqual(original.position);
    expect(child.geometry.index?.array).toEqual(original.geometry.index?.array);
    for (const channel of ['position','color']) {
      expect(child.geometry.getAttribute(channel).array).toEqual(original.geometry.getAttribute(channel).array);
    }
  }
});

it('keeps the sixteen padding teeth and one-hop snuffer distinct from opening the letter', async () => {
  const {scene} = await gltf(key('W01'));
  const teeth = scene.getObjectByName('W01_padding_comb')!.children;
  expect(teeth).toHaveLength(16);
  expect(new Set(teeth.map(n=>n.position.x)).size).toBe(16);
  for (const tooth of teeth) expect(tooth.userData).toMatchObject({cue:'opened',effect:'raise',value:'true'});
  expect(scene.getObjectByName('W01_hop')!.userData).toMatchObject({cue:'sent',effect:'turn',value:'true'});
  expect(scene.getObjectByName('W01_snuff')!.userData).toMatchObject({cue:'sent',effect:'raise',value:'true'});
  expect(scene.getObjectByName('W01_postmark')).toBeUndefined();
});

it('changes the source port at takeover and keeps the host mapping still', async () => {
  const {scene} = await gltf(key('W03'));
  const map = scene.getObjectByName('W03_host_mapping_book')!;
  map.traverse(node => expect(node.userData['cue']).toBeUndefined());
  expect(scene.getObjectByName('W03_port_indication')!.userData)
    .toMatchObject({cue:'active',value:'Harriet',effect:'turn'});
  expect(scene.getObjectByName('W03_active_crest')!.userData)
    .toMatchObject({cue:'active',value:'Harriet',effect:'across'});
});

it('keeps three work orders separate from three observed service indications', async () => {
  const {scene} = await gltf(key('W04'));
  for (const [component,cue] of [['splice','fiber'],['missing_tooth','trunk'],['scoop','helper'],
    ['open_shutter_1','carrier'],['tree_state','tagged'],['lease_hand','lease']]) {
    expect(scene.getObjectByName('W04_'+component)!.userData).toMatchObject({cue,value:'true'});
  }
  for (const cue of ['carrier','tagged','lease']) {
    expect(scene.getObjectByName('W04_bay_'+cue)!.userData).toMatchObject({cue,value:'true',effect:'reveal'});
  }
  expect(scene.getObjectByName('W04_lease_request_pad')!.children.map(n=>n.name))
    .toEqual(['W04_option_1','W04_option_3','W04_option_6']);
});
