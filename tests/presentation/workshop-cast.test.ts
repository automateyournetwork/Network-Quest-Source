// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Matrix4, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import register from '../../assets-src/spec002/asset-manifest.json';
import originals from '../../assets-src/spec002/characters/roster-01-05.json';
import roster from '../../assets-src/spec002/characters/roster-06-12.json';
import characters from '../../content/spec002/characters.json';
import { residents, registerResident } from '../../src/ui/iron-cast';
import type { IronView } from '../../src/ui/iron-model';
import { registerIronScene } from '../../src/ui/iron-scene';

const hash = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));
const load = async (path: string) => {
  const data = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, '');
  data.scene.updateMatrixWorld(true);
  return data;
};

it('keeps seven distinct registered models, their working roles, limits and compendium pages', () => {
  expect(hash(roster.allocation)).toBe(roster.allocationSha256);
  const assigned = register.assets.filter(a => a.batch === 'T112');
  expect(assigned).toHaveLength(7);
  expect(roster.characters.map(c => c.roster)).toEqual([6, 7, 8, 9, 10, 11, 12]);
  for (const key of ['assetId','residentId','sourceSha256','exportSha256'] as const) {
    expect(new Set([...originals.characters,...roster.characters].map(row => row[key])).size).toBe(12);
  }
  for (const [i, row] of assigned.entries()) {
    const c = roster.characters[i]!;
    expect(c).toMatchObject({ assetId:row.assetId, runtimeId:row.assetId, roomId:row.roomId,
      semanticIdentity:row.semanticIdentity, residentId:row.semanticIdentity, source:row.source, export:row.export,
      title:row.title, use:row.use, limitation:row.limitation, author:row.author, license:'CC-BY-4.0' });
    expect(characters.residents.find(r => r.id === c.residentId)).toMatchObject({
      name:c.title, roomId:c.roomId, role:c.role, dialogue:expect.stringMatching(/\S/), note:expect.stringMatching(/\S/),
    });
    expect(hash(c.source)).toBe(c.sourceSha256);
    expect(hash(c.export)).toBe(c.exportSha256);
    expect(readFileSync(c.export).length).toBe(c.exportBytes);
    expect(c.exportBytes).toBeLessThan(1024*1024);
  }
});

for (const c of roster.characters) {
  it(c.title + ' stands on the surveyed mark, keeps the contact patch still and clears all traveller heads', async () => {
    const code = c.roomId.slice(-3);
    const role = residents[code]!.find(actor => c.assetId.endsWith(actor.tag))!;
    expect(role.actions).toEqual(c.clips);
    expect('spec002:CHAR-' + role.slug).toBe(c.residentId);
    expect(c.export).toBe('public/assets/spec002/characters/' + role.slug + '/rig.glb');
    const { scene:room } = await load('public/assets/spec002/rooms/' + code + '/room.glb');
    const { camera, item } = registerIronScene(room,code);
    const { scene, animations } = await load(c.export);
    const survey = JSON.parse(readFileSync(c.survey,'utf8'));
    expect(survey).toMatchObject({ camera:c.camera, sourceSha256:c.sourceSha256, exportSha256:c.exportSha256,
      assetId:c.assetId, roomId:c.roomId, clips:c.clips, semanticIdentity:c.semanticIdentity });
    expect(camera.name).toEqual(c.camera);
    expect(camera.right-camera.left).toBe(20);
    const marks = Object.entries(survey.anchors as Record<string, [number,number]>);
    for (const [key,[x,y]] of marks) {
      const p = room.getObjectByName(key)!.position.clone().project(camera);
      expect((1+p.x)*600).toBeCloseTo(x,2);
      expect((1-p.y)*270).toBeCloseTo(y,2);
    }
    const contacts = Object.values(survey.contacts as Record<string,{on:string;gapMm:number}>);
    expect(contacts.length).toBe([7,11].includes(c.roster) ? 2 : 4);
    for (const contact of contacts) {
      expect(contact.gapMm).toBeLessThan(1);
      expect(contact.on).toMatch(/^(Contact plane|Cross oak|Saddle|Step cover)/);
    }
    expect(animations.map(a=>a.name)).toEqual(c.clips);
    expect(() => registerResident(room,code,role,scene,animations.slice(0,1))).toThrow('Missing');
    const pin = item(role.tag);
    expect(pin.name).toBe(c.anchor);
    const player = registerResident(room,code,role,scene,animations);
    const shade = player.body.getObjectByName(role.tag+'_shade') as Mesh;
    scene.updateMatrixWorld(true);
    const patch = shade.matrixWorld.clone();
    const hinges = player.body.children.filter(n => n !== shade);
    expect(player.body.position.equals(pin.position)).toBe(true);
    const meshes: Mesh[] = [];
    scene.traverseVisible(m => { if (m instanceof Mesh) meshes.push(m); });
    expect(meshes).toHaveLength(survey.importedColourMeshes);
    expect(meshes.reduce((n,m)=>n+m.geometry.index!.count/3,0)).toBe(survey.importedTriangles);
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.getAttribute('color').count).toBe(mesh.geometry.getAttribute('position').count);
      if (mesh!==shade) expect(Math.min(...mesh.geometry.boundingBox!.getSize(new Vector3()).toArray())).toBeGreaterThan(.02);
    }
    const tint = shade.geometry.getAttribute('color');
    const alpha = Array.from({length:tint.count},(_,index)=>tint.getW(index));
    expect(Math.min(...alpha)).toBe(0);
    expect(Math.max(...alpha)).toBeGreaterThan(.6);

    const heads = marks.filter(([key])=>/_walk_|_photon_/.test(key)).map(([key])=>
      room.getObjectByName(key)!.position.clone().add(new Vector3(0,key.includes('photon')?1.32:1.53,0)).project(camera));
    expect(heads).toHaveLength(8);
    const lens = new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const position = new Vector3(), matrix = new Matrix4();
    const angles = () => hinges.flatMap(h => h.quaternion.toArray());
    const settled = [];
    for (const take of c.clips) {
      expect(player.select(take)).toBe(.75);
      player.seek(0);
      const start = angles();
      let margin = Infinity, movement = 0;
      for (let frame=0;frame<=18;frame++) {
        player.seek(frame/24);
        scene.updateMatrixWorld(true);
        expect(shade.matrixWorld.equals(patch)).toBe(true);
        movement = Math.max(movement,...angles().map((v,i)=>Math.abs(v-start[i]!)));
        for (const m of meshes) {
          const vertices = m.geometry.getAttribute('position');
          matrix.multiplyMatrices(lens,m.matrixWorld);
          for (let i=0;i<vertices.count;i++) {
            position.fromBufferAttribute(vertices,i).applyMatrix4(matrix);
            for (const head of heads) margin = Math.min(margin,Math.max(
              Math.abs(position.x-head.x)*600-16,Math.abs(position.y-head.y)*270-15));
          }
        }
      }
      expect(movement).toBeGreaterThan(.01);
      expect(margin).toBeGreaterThan(4);
      settled.push(angles());
    }
    expect(settled[1]).not.toEqual(settled[0]);
    player.dispose();
  });
}

it('selects gestures without changing the reading, including an unsuccessful test, no ingress and a silent ARP request', () => {
  const play = (room:string, switches:Record<string,boolean>, walk='entry', pose?:string) => {
    const view:IronView = Object.freeze({mode:'illustrated',walk,switches:Object.freeze(switches),...(pose?{pose}:{})});
    return residents[room]!.filter(actor=>roster.characters.some(c=>c.assetId.endsWith(actor.tag))).map(actor=>actor.pose(view));
  };
  expect(play('C01',{glass_up:true})).toEqual(['Stand','Stand']);
  expect(play('C01',{meter_fail:true})).toEqual(['Inspect','Stand']);
  expect(play('C01',{meter_pass:true},'2')).toEqual(['Inspect','Present']);
  expect(play('C02',{loaded:true})).toEqual(['Count','Measure','Stand']);
  expect(play('C02',{loaded:true,printed:true,stamped:false})).toEqual(['Count','Measure','Compare']);
  expect(play('C03',{out_3:true})).toEqual(['Stand']);
  expect(play('C03',{in_4:true})).toEqual(['Ring']);
  for (const step of ['Stand','Wait','Call','Listen','Stamp'])
    expect(play('C04',{},'entry',step)).toEqual([['Listen','Stamp'].includes(step)?'Consult':'Stand']);
});
