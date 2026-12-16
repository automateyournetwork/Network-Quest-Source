// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import allocation from '../../assets-src/spec002/asset-manifest.json';
import first from '../../assets-src/spec002/characters/roster-01-05.json';
import second from '../../assets-src/spec002/characters/roster-06-12.json';
import district from '../../assets-src/spec002/characters/roster-13-19.json';
import final from '../../assets-src/spec002/characters/roster-20-25.json';
import people from '../../content/spec002/characters.json';
import { registerResident, residents } from '../../src/ui/iron-cast';
import { fitIronProps, loadIronProps } from '../../src/ui/iron-props';
import { registerIronScene } from '../../src/ui/iron-scene';
import { Silhouette, walkingMarks } from './district-silhouette';

const hash = (file: string) => verifiedOriginal(file, createHash('sha256').update(readFileSync(file)).digest('hex'));
async function load(file: string) {
  const asset = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(file)).buffer,'');
  asset.scene.updateMatrixWorld(true);
  return asset;
}

it('fills exactly the last six assignments with distinct masters, exports, roles and notes', () => {
  const assigned = allocation.assets.filter(a => a.batch === 'T114');
  expect(hash(final.allocation)).toBe(final.allocationSha256);
  expect(final.characters.map(c => c.roster)).toEqual([20,21,22,23,24,25]);
  const all = [...first.characters,...second.characters,...district.characters,...final.characters];
  for (const key of ['assetId','residentId','sourceSha256','exportSha256'] as const)
    expect(new Set(all.map(c=>c[key])).size).toBe(25);
  expect(assigned).toHaveLength(6);
  for (const [i,a] of assigned.entries()) {
    const c = final.characters[i]!;
    expect(c).toMatchObject({assetId:a.assetId,roomId:a.roomId,runtimeId:a.assetId,
      semanticIdentity:a.semanticIdentity,residentId:a.semanticIdentity,title:a.title,
      use:a.use,limitation:a.limitation,author:a.author,source:a.source,export:a.export,
      rights:a.rights,license:'CC-BY-4.0',compendium:'content/spec002/characters.json'});
    expect(people.residents.find(p=>p.id===c.residentId)).toMatchObject({
      name:c.title,roomId:c.roomId,role:c.role,dialogue:c.dialogue,note:c.fieldNote});
    expect(allocation.assets.find(p=>p.assetId===c.portraitSubject)).toMatchObject({kind:'portrait',roomId:c.roomId});
    expect(c.textPath).toContain(c.title);
    expect(hash(c.source)).toBe(c.sourceSha256);
    expect(hash(c.roomSource)).toBe(c.roomSourceSha256);
    expect(hash(c.export)).toBe(c.exportSha256);
    expect(readFileSync(c.export).length).toBe(c.exportBytes);
    expect(c.exportBytes).toBeLessThan(1024*1024);
  }
});

for (const c of final.characters) {
  it(c.title+' replaces a single study on successful registration and holds the surveyed contact through both clips', async () => {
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
    expect(camera.name).toBe(c.camera);
    expect(camera.right-camera.left).toBe(20);
    expect(Object.keys(survey.anchors)).toHaveLength(9);
    for (const [key,[x,y]] of Object.entries(survey.anchors as Record<string,[number,number]>)) {
      const position=room.getObjectByName(key)!.position.clone().project(camera);
      expect((1+position.x)*600).toBeCloseTo(x,2);
      expect((1-position.y)*270).toBeCloseTo(y,2);
    }
    const feet=Object.values(survey.contacts as Record<string,{on:string;gapMm:number}>);
    expect(feet).toHaveLength([3,2,6,2,2,2][c.roster-20]!);
    for (const {on,gapMm} of feet) {
      expect(gapMm).toBeLessThan(1);
      expect(on).toMatch(c.roster===20?/^(Antenna boss\.007|Flight rail)$/:c.roster===21?/^Crossbar$/:/^Cross oak\./);
    }
    expect(survey.bevels).toBeGreaterThan(0);
    expect(animations.map(a=>a.name)).toEqual(c.clips);
    const study=item('resident_'+role.tag);
    expect(()=>registerResident(room,code,role,scene,animations.slice(0,1))).toThrow('Missing');
    expect(study.visible).toBe(true);
    const pin=item(role.tag);
    expect(pin.name).toBe(c.anchor);
    const player=registerResident(room,code,role,scene,animations);
    expect(study.visible).toBe(false);
    expect(player.body.position.equals(pin.position)).toBe(true);
    const shadow=player.body.getObjectByName(role.tag+'_shade') as Mesh;
    const meshes: Mesh[]=[];
    scene.traverseVisible(o=>{if(o instanceof Mesh)meshes.push(o);});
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
    scene.updateMatrixWorld(true);
    const fixed=shadow.matrixWorld.clone();
    const angles=()=>player.body.children.filter(child=>child!==shadow).flatMap(child=>child.quaternion.toArray());
    const settled=[];
    for (const take of c.clips) {
      expect(player.select(take)).toBe(.75);
      player.seek(0);
      const start=angles();
      let motion=0;
      for(let frame=0;frame<=18;frame++) {
        player.seek(frame/24);
        scene.updateMatrixWorld(true);
        expect(shadow.matrixWorld.equals(fixed)).toBe(true);
        motion=Math.max(motion,...angles().map((v,i)=>Math.abs(v-start[i]!)));
      }
      expect(motion).toBeGreaterThan(.01);
      settled.push(angles());
    }
    expect(settled[1]).not.toEqual(settled[0]);
    player.dispose();
  });
}

for (const code of ['C08','C10','C11','C12']) {
  it(code+' keeps every moving figure clear of the travellers, neighbouring residents and separate props', async () => {
    const {scene:room}=await load('public/assets/spec002/rooms/'+code+'/room.glb');
    const {camera}=registerIronScene(room,code);
    const masks=walkingMarks(room,camera,code,(await load('public/assets/models/CH01.glb')).scene,
      (await load('public/assets/models/CH03.glb')).scene);
    const props=await loadIronProps(code,(_id,file)=>load(file));
    fitIronProps(room,code,props);
    expect(props).toHaveLength(code==='C11'?11:code==='C12'?8:12);
    for(const prop of props) {
      // Include every shutter, even mutually exclusive positions. Ignore
      // contact fades on the floor just as for the residents' shadows.
      const contact=prop.scene.getObjectByName(prop.tag+'_contact');
      if(contact && code!=='C08')contact.visible=false;
      const body=new Silhouette(camera).add(prop.scene);
      if(code!=='C08') for(const [name,other] of masks) {
        expect(body.overlap(other),prop.tag+' and '+name).toBe(0);
      }
      masks.set(prop.tag,body);
    }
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
      masks.set(role.tag,mask);
      player.dispose();
    }
    for(const {tag} of residents[code]!) { // Include the returning witness.
      const mask=masks.get(tag)!;
      expect(mask.pixels.length).toBeGreaterThan(0);
      for(const [name,other] of masks) {
        if(name===tag)continue;
        expect(other.pixels.length).toBeGreaterThan(0);
        // The Swift wears the independent numbered tag in front of its leg.
        if(tag==='CH20' && name==='PR099') {
          expect(mask.overlap(other)).toBeGreaterThan(0);
          expect(mask.overlap(other)).toBeLessThan(other.pixels.length/2);
        } else expect(mask.overlap(other),tag+' and '+name).toBe(0);
      }
    }
  });
}

it('keeps work gestures separate from delivery, signature and proof', () => {
  function pose(room:string,switches:Record<string,boolean>,walk='entry') {
    const view=Object.freeze({mode:'illustrated',walk,switches:Object.freeze(switches)});
    return residents[room]!.map(r=>r.pose(view));
  }
  for(const room of ['C08','C10','C11','C12']) expect(pose(room,{})).toEqual(residents[room]!.map(()=>'Stand'));
  expect(pose('C08',{excellent:true,closed:true})).toEqual(['Lift','Stand']);
  expect(pose('C08',{excellent:true,closed:false,absent:true})).toEqual(['Lift','Consult']);
  expect(pose('C10',{covered:false,unread:true})).toEqual(['Stand','Inspect']);
  expect(pose('C10',{covered:false,unread:false,stopped:true,empty:true})).toEqual(['Weigh','Inspect']);
  for (const outcome of ['confirmed','silent']) {
    expect(pose('C11',{hearing:true,[outcome]:true},'1')).toEqual(['Offer','Reflect']);
    expect(pose('C11',{hearing:false,[outcome]:true})).toEqual(['Stand','Stand']);
  }
  expect(pose('C11',{hearing:true,pending:true},'1')).toEqual(['Offer','Stand']);
  expect(pose('C12',{sealed:true,received:false})).toEqual(['Stand']);
  expect(pose('C12',{received:true,unfiled:true})).toEqual(['Receive']);
});
