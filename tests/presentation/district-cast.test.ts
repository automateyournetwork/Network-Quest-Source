// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Matrix4, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import allocation from '../../assets-src/spec002/asset-manifest.json';
import first from '../../assets-src/spec002/characters/roster-01-05.json';
import second from '../../assets-src/spec002/characters/roster-06-12.json';
import district from '../../assets-src/spec002/characters/roster-13-19.json';
import people from '../../content/spec002/characters.json';
import { registerResident, residents } from '../../src/ui/iron-cast';
import type { IronView } from '../../src/ui/iron-model';
import { registerIronScene } from '../../src/ui/iron-scene';
import { Silhouette, walkingMarks } from './district-silhouette';

const digest = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));
async function load(file: string) {
  const data = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(file)).buffer,'');
  data.scene.updateMatrixWorld(true);
  return data;
}

it('matches seven original masters to the assigned stations, export paths, portraits and compendium entries', () => {
  const assigned = allocation.assets.filter(a => a.batch === 'T113');
  expect(digest(district.allocation)).toBe(district.allocationSha256);
  expect(district.characters.map(c => c.roster)).toEqual([13,14,15,16,17,18,19]);
  const cast = [...first.characters,...second.characters,...district.characters];
  for (const key of ['assetId','residentId','sourceSha256','exportSha256'] as const)
    expect(new Set(cast.map(c=>c[key])).size).toBe(19);
  expect(assigned).toHaveLength(7);
  for (const [i,a] of assigned.entries()) {
    const c=district.characters[i]!;
    expect(c).toMatchObject({ assetId:a.assetId, runtimeId:a.assetId, roomId:a.roomId,
      residentId:a.semanticIdentity, semanticIdentity:a.semanticIdentity, title:a.title,
      role:expect.stringMatching(/\S/), use:a.use, limitation:a.limitation, author:a.author,
      source:a.source, export:a.export, rights:a.rights, license:'CC-BY-4.0', compendium:'content/spec002/characters.json' });
    expect(people.residents.find(p=>p.id===c.residentId)).toMatchObject({name:c.title,roomId:c.roomId,
      role:c.role,dialogue:c.dialogue,note:c.fieldNote});
    expect(allocation.assets.find(p=>p.assetId===c.portraitSubject)).toMatchObject({kind:'portrait',roomId:c.roomId});
    expect(c.textPath).toContain(c.title);
    expect(digest(c.source)).toBe(c.sourceSha256);
    expect(digest(c.roomSource)).toBe(c.roomSourceSha256);
    expect(digest(c.export)).toBe(c.exportSha256);
    expect(readFileSync(c.export).length).toBe(c.exportBytes);
    expect(c.exportBytes).toBeLessThan(1024*1024);
  }
});

for (const c of district.characters) {
  it(c.title+' holds its bearing surface and shade throughout both gestures', async () => {
    const code=c.roomId.slice(-3);
    const role=residents[code]!.find(r=>c.assetId.endsWith(r.tag))!;
    expect(role.actions).toEqual(c.clips);
    expect('spec002:CHAR-'+role.slug).toBe(c.residentId);
    expect(c.export).toBe('public/assets/spec002/characters/'+role.slug+'/rig.glb');
    const {scene:room}=await load('public/assets/spec002/rooms/'+code+'/room.glb');
    const {camera,item}=registerIronScene(room,code);
    const {scene,animations}=await load(c.export);
    const survey=JSON.parse(readFileSync(c.survey,'utf8'));
    expect(survey).toMatchObject({assetId:c.assetId,roomId:c.roomId,camera:c.camera,clips:c.clips,
      sourceSha256:c.sourceSha256,exportSha256:c.exportSha256,semanticIdentity:c.semanticIdentity});
    expect(camera.name).toEqual(c.camera);
    expect(camera.right-camera.left).toBe(20);
    const heads: Vector3[]=[];
    for (const [key,[x,y]] of Object.entries(survey.anchors as Record<string,[number,number]>)) {
      const anchor=room.getObjectByName(key)!;
      const p=anchor.position.clone().project(camera);
      expect((1+p.x)*600).toBeCloseTo(x,2);
      expect((1-p.y)*270).toBeCloseTo(y,2);
      if (/_walk_|_photon_/.test(key))
        heads.push(anchor.position.clone().add(new Vector3(0,key.includes('photon')?1.32:1.53,0)).project(camera));
    }
    expect(heads).toHaveLength(8);
    const bearings=Object.values(survey.contacts as Record<string,{on:string;gapMm:number}>);
    expect(bearings).toHaveLength(c.roster===15?4:2);
    for (const {on,gapMm} of bearings) {
      expect(gapMm).toBeLessThan(1);
      expect(on).toMatch(c.roster===15?/^(Perch top|Riveted plaque)/:/^Cross oak/);
    }
    expect(survey.bevels).toBeGreaterThan(0);
    expect(animations.map(a=>a.name)).toEqual(c.clips);
    const study=room.getObjectByName(code+'_resident_'+role.tag);
    expect(()=>registerResident(room,code,role,scene,animations.slice(0,1))).toThrow('Missing');
    expect(study?.visible).not.toBe(false);
    const pin=item(role.tag);
    expect(pin.name).toBe(c.anchor);
    const player=registerResident(room,code,role,scene,animations);
    expect(study?.visible).not.toBe(true);
    expect(player.body.position.equals(pin.position)).toBe(true);
    const shadow=player.body.getObjectByName(role.tag+'_shade') as Mesh;
    scene.updateMatrixWorld(true);
    const fixed=shadow.matrixWorld.clone();
    const meshes: Mesh[]=[];
    scene.traverseVisible(m=>{if(m instanceof Mesh)meshes.push(m);});
    expect(meshes).toHaveLength(survey.importedColourMeshes);
    expect(meshes.reduce((n,m)=>n+m.geometry.index!.count/3,0)).toBe(survey.importedTriangles);
    for (const m of meshes) {
      const g=m.geometry;
      expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count);
      g.computeBoundingBox();
      if(m!==shadow)expect(Math.min(...g.boundingBox!.getSize(new Vector3()).toArray())).toBeGreaterThan(.02);
    }
    const alpha=shadow.geometry.getAttribute('color');
    const falloff=Array.from({length:alpha.count},(_,i)=>alpha.getW(i));
    expect(Math.min(...falloff)).toBe(0);
    expect(Math.max(...falloff)).toBeGreaterThan(.6);
    const lens=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const q=new Vector3(), clip=new Matrix4();
    const angles=()=>player.body.children.filter(child=>child!==shadow).flatMap(child=>child.quaternion.toArray());
    const settled=[];
    for(const take of c.clips) {
      expect(player.select(take)).toBe(.75);
      player.seek(0);
      const start=angles();
      let margin=Infinity, motion=0;
      for(let frame=0;frame<=18;frame++) {
        player.seek(frame/24);
        scene.updateMatrixWorld(true);
        expect(shadow.matrixWorld.equals(fixed)).toBe(true);
        motion=Math.max(motion,...angles().map((v,i)=>Math.abs(v-start[i]!)));
        for(const mesh of meshes) {
          const pos=mesh.geometry.getAttribute('position');
          clip.multiplyMatrices(lens,mesh.matrixWorld);
          for(let i=0;i<pos.count;i++) {
            q.fromBufferAttribute(pos,i).applyMatrix4(clip);
            for(const head of heads)margin=Math.min(margin,Math.max(
              Math.abs(head.x-q.x)*600-16,Math.abs(head.y-q.y)*270-15));
          }
        }
      }
      expect(motion).toBeGreaterThan(.01);
      expect(margin).toBeGreaterThan(4);
      settled.push(angles());
    }
    expect(settled[1]).not.toEqual(settled[0]);
    player.dispose();
  });
}

for(const code of ['C04','C05','C06','C07']) {
  it(code+' keeps each new silhouette clear of residents, travellers and their equipment', async () => {
    const {scene:room}=await load('public/assets/spec002/rooms/'+code+'/room.glb');
    const {camera}=registerIronScene(room,code);
    const walkers=walkingMarks(room,camera,code,(await load('public/assets/models/CH01.glb')).scene,
      (await load('public/assets/models/CH03.glb')).scene);
    const cast=new Map<string,Silhouette>();
    for(const role of residents[code]!) {
      const asset=await load('public/assets/spec002/characters/'+role.slug+'/rig.glb');
      const player=registerResident(room,code,role,asset.scene,asset.animations);
      const mask=new Silhouette(camera);
      for(const clip of role.actions) {
        player.select(clip);
        for(let frame=0;frame<=18;frame++) {
          player.seek(frame/24);
          mask.add(player.body);
        }
      }
      cast.set(role.tag,mask);
      player.dispose();
    }
    for(const actor of district.characters.filter(c=>c.roomId.endsWith(code))) {
      const tag=actor.assetId.slice(-4), mask=cast.get(tag)!;
      expect(mask.pixels.length).toBeGreaterThan(0);
      for(const [name,other] of [...walkers,...cast]) {
        // Include the spare third mark in the two-stop waterfront rooms.
        if (name===tag) continue;
        expect(other.pixels.length).toBeGreaterThan(0);
        expect(mask.overlap(other),tag+' and '+name).toBe(0);
      }
    }
  });
}

it('binds work gestures to current observations without awarding evidence or deciding a result', () => {
  function pose(room:string,switches:Record<string,boolean>,action?:string) {
    const view: IronView=Object.freeze({mode:'illustrated',walk:'entry',switches:Object.freeze(switches),
      ...(action?{pose:action}:{})});
    return residents[room]!.filter(r=>district.characters.some(c=>c.assetId.endsWith(r.tag))).map(r=>r.pose(view));
  }
  for(const phase of ['Stand','Call','Wait','Listen','Stamp'])
    expect(pose('C04',{},phase)).toEqual([phase==='Call'||phase==='Wait'?'Raise':'Stand']);
  expect(pose('C05',{desk:true})).toEqual(['Stand','Stand']);
  expect(pose('C05',{swapped:true})).toEqual(['Paint','Stand']);
  expect(pose('C05',{office:true})).toEqual(['Stand','Trill']);
  expect(pose('C05',{office:true,swapped:true})).toEqual(['Paint','Trill']);
  for(const end of ['west','east'])expect(pose('C06',{[end]:true})).toEqual(['Stand','Stand']);
  for(const tag of ['idle','empty','plain','ten','twenty'])
    expect(pose('C06',{east:true,west:true,[tag]:true})).toEqual(['Sound',['ten','twenty'].includes(tag)?'Stitch':'Stand']);
  expect(pose('C07',{open:true})).toEqual(['Stand','Stand']);
  expect(pose('C07',{alder:true})).toEqual(['Seal','Stand']);
  expect(pose('C07',{open:true,offline:true})).toEqual(['Stand','Report']);
  expect(pose('C07',{birch:true,offline:true})).toEqual(['Seal','Report']);
});
