// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { distributionSize, distributionHash } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import rooms from '../../content/spec002/world.json';
import inventory from '../../assets-src/spec002/asset-manifest.json';
import atlas from '../../assets-src/spec002/guides/room-plates.json';
import combined from '../../assets-src/spec007/guides/city-postern.json';
import signs from '../../src/manual/iron-city/postern-signs.json';
import witness from '../../assets-src/spec002/characters/recursive/hearing.json';
import { readCanopy } from '../../src/state/canopy-reading';

type FileRecord = { path:string; bytes:number; sha256:string };
function verify(file: FileRecord) {
  const bytes = readFileSync(file.path);
  expect(bytes.length,file.path).toBe(distributionSize(file.path, file.bytes));
  expect(createHash('sha256').update(bytes).digest('hex'),file.path).toBe(distributionHash(file.path, file.sha256));
  return bytes;
}

it('binds the three combined Postern derivatives independently of the approved Volume II artwork', () => {
  expect(combined.roomId).toBe(rooms.boundary.roomId);
  expect(combined.license).toBe('CC-BY-4.0');
  expect(combined.crossing).toMatchObject({to:'spec007:W01',sign:'Level 3 routes'});
  expect(combined.crossing.context).toMatch(/signed service ruling and a filed handover.*IC-E3 seals/);
  expect(combined.labels.map(row=>row.text)).toEqual(['Endless\nWilderness','Level 3 routes']);
  expect(signs).toEqual(combined.labels.map(({text,rect:[x,y,w,h]}) => ({
    name:text.replaceAll('\n',' '),x:x!+w!/2,y:y!+h!/2,
  })));
  expect(combined.reference.path).toBe('assets-src/spec002/guides/room-plates.json');
  for (const row of [combined.reference,combined.index,...combined.inputs,...combined.exports]) verify(row);
  expect(combined.exports.map(row=>row.path)).toEqual([
    'public/guides/combined/iron-city/C12-plate.webp',
    'public/guides/combined/iron-city/C12-thumbnail.webp',
    'public/guides/combined/iron-city-field-sheet.pdf',
  ]);
  for (const row of combined.exports) {
    const original = inventory.additionalRenditions.find(item=>item.assetId===row.derivedFrom)!;
    expect(row.path.replace('/combined/', '/')).toBe(original.export);
    const bytes=verify(row);
    expect(bytes.equals(readFileSync(original.export))).toBe(false);
    if (row.path.endsWith('.pdf')) {
      expect(bytes.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(2);
      expect(row.sha256).toBe('646297a5590b24477574ad4c359f7b470ef60ecf6f4efc39002655619cb6c7c8');
    } else {
      expect(bytes.toString('ascii',8,16)).toBe('WEBPVP8 ');
      expect([bytes.readUInt16LE(26),bytes.readUInt16LE(28)]).toEqual([row.width,row.height]);
    }
  }
});

interface Node {
  name:string;
  translation?:number[];
  rotation?:number[];
  camera?:number;
  extras?:{offset:number[];anchor:string};
}
function glb(bytes:Buffer): {nodes:Node[]; cameras:{orthographic:{xmag:number}}[]} {
  expect(bytes.toString('ascii',0,4)).toBe('glTF');
  return JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
}

it('matches the 24 reserved derivatives to their furnished cameras and real WebP dimensions',()=>{
  const planned=inventory.additionalRenditions.filter(slot=>slot.batch==='T131');
  expect(planned).toHaveLength(24);
  expect(atlas.rooms.map(r=>r.roomId)).toEqual(rooms.rooms.map(r=>r.id));
  expect(atlas.license).toBe('CC-BY-4.0');
  const images = new Set<string>();
  // Check the actual room-camera and painting sources as well as the guide producer.
  // A transitive import unrelated to rendering is checked separately at release.
  for (const file of atlas.inputs) {
    if (file.path.startsWith('assets-src/spec002/guides/') ||
        /^src\/ui\/(?:iron-(art|cast|props|scene)|canopy(?:-[a-z-]+)?|brass-exchange)\.(css|ts)$/.test(file.path)) verify(file);
  }
  for (const room of atlas.rooms) {
    const code=room.roomId.slice(-3);
    expect(room.exports.map(e=>e.path)).toEqual(['plate','thumbnail'].map(k=>'public/guides/iron-city/'+code+'-'+k+'.webp'));
    for (const [index,image] of room.exports.entries()) {
      const reservation=planned.find(row=>row.assetId===image.assetId);
      expect(reservation).toMatchObject({roomId:room.roomId,export:image.path,title:image.title,kind:image.kind,
        source:room.camera.source.path,derivedFrom:[room.camera.assetId]});
      const bytes=verify(image);
      expect(bytes.toString('ascii',0,4)).toBe('RIFF');
      expect(bytes.readUInt32LE(4)).toBe(bytes.length-8);
      expect(bytes.toString('ascii',8,16)).toBe('WEBPVP8 ');
      expect([bytes.readUInt16LE(26),bytes.readUInt16LE(28)]).toEqual([image.width,image.height]);
      expect([image.width,image.height]).toEqual(index?[320,180]:[1280,720]);
      images.add(image.sha256);
    }
  }
  expect(images.size).toBe(24);
});

it('projects every survey mark and fitted prop independently from its actual glTF transform',()=>{
  let anchors=0, tools=0;
  const absent:string[]=[];
  for (const room of atlas.rooms) {
    const {camera}=room;
    verify(camera.source);
    verify(camera.survey);
    const set=glb(verify(camera.model));
    const frame=set.nodes.find(n=>n.name===room.roomId.slice(-3)+'_camera')!;
    expect(frame.name).toBe(camera.name);
    const width=set.cameras[frame.camera!]!.orthographic.xmag*2;
    expect(width).toBe(20);
    expect(width).toBe(camera.orthographicWidthM);
    const eye=new Vector3().fromArray(frame.translation!);
    const inverse=new Quaternion().fromArray(frame.rotation!).invert();
    const socket=(name:string)=>new Vector3().fromArray(set.nodes.find(n=>n.name===name)!.translation??[0,0,0]);
    function check(name:string,point:Vector3,xy:number[]) {
      const local=point.sub(eye).applyQuaternion(inverse);
      expect(Math.hypot(640+1280*local.x/width-xy[0]!,360-1280*local.y/width-xy[1]!),name).toBeLessThan(.01);
    }
    for (const [name,xy] of Object.entries(camera.anchors)) {
      check(name,socket(name),xy);
      anchors++;
    }
    for (const prop of room.props) {
      verify(prop.source);
      const tag=prop.assetId.slice(-5);
      const pivot=glb(verify(prop.model)).nodes.find(n=>n.name===tag+'_prop')!.extras!;
      expect(pivot.anchor).toBe(prop.anchor);
      check(tag,socket(pivot.anchor).add(new Vector3().fromArray(pivot.offset)),prop.xy);
      if (!prop.enabled) absent.push(tag);
      expect(prop.pixels>0).toBe(prop.enabled);
      expect(Boolean(prop.point)).toBe(prop.enabled);
      tools++;
    }
    for (const mark of room.landmarks) {
      const subject=room.props.find(row=>row.assetId===mark.assetId)!;
      expect(subject.enabled).toBe(true);
      expect([mark.label,mark.point]).toEqual([subject.title,subject.point]);
    }
  }
  expect([anchors,tools]).toEqual([447,150]);
  expect(absent).toEqual(['PR109','PR118']);
});

it('keeps the cast and three paintings per room, counting the held Hall performance once',()=>{
  const observed:string[]=[];
  for (const room of atlas.rooms) {
    expect(room.cast.slice(0,2).map(c=>c.assetId)).toEqual(['spec001:ASSET-CH01','spec001:ASSET-CH03']);
    for (const member of room.cast) {
      verify(member.source);
      verify(member.model);
      expect(member.pixels).toBeGreaterThan(0);
      expect(Object.hasOwn(room.camera.anchors,member.anchor)).toBe(true);
      if (member.assetId.startsWith('spec002:')) observed.push(member.assetId);
    }
    expect(room.layers).toHaveLength(3);
    for (const layer of room.layers) {
      verify(layer.original);
      verify(layer.painting);
      expect(layer.pixels).toBeGreaterThan(0);
    }
  }
  expect(observed.sort()).toEqual(inventory.assets.filter(row=>row.kind==='character-model').map(a=>a.assetId).sort());
  const hall=atlas.rooms.find(r=>r.roomId==='spec002:C11')!;
  const actor=hall.cast.find(member=>member.assetId==='spec002:ASSET-CH04')!;
  const held = actor as typeof actor & {
    performance:{assetId:string;source:FileRecord;model:FileRecord}; frame:number; rect:number[];
  };
  expect(held.performance).toBeDefined();
  verify(held.performance.source);
  verify(held.performance.model);
  expect(held.performance.assetId).toBe(witness.assetId);
  expect(held.frame).toBe(witness.holds['Two lights']);
  const [x,y,w,h]=witness.crop;
  const expected=[x!*16/15,72+y!*16/15,w!*16/15,h!*16/15];
  held.rect.forEach((n,i)=>expect(Math.abs(n-expected[i]!)).toBeLessThan(.02));
});

it('keeps streets, five Exchange port names, six bridge ends and the future road separate',()=>{
  const routes=[...rooms.walkEdges,rooms.door];
  for (const room of atlas.rooms) {
    const here=room.roomId;
    const exits=routes.filter(r=>r.from===here || r.to===here);
    expect(room.doors.map(d=>[d.name,d.to])).toEqual(exits.map(d=>[d.name,d.from===here?d.to:d.from]));
    for (const door of room.doors) if (door.anchor) expect(room.camera.anchors).toHaveProperty(door.anchor);
    const anchors:Record<string,number[]>=room.camera.anchors;
    for (const label of room.labels) {
      const [x,y,w,h]=label.rect;
      const [cx,cy]=anchors[label.anchor]!;
      expect(Math.hypot(x!+w!/2-cx!,y!+h!/2-cy!-label.offsetY)).toBeLessThan(.03);
      expect(x!>=0 && y!>=0 && x!+w!<=1280 && y!+h!<=720).toBe(true);
    }
  }
  const names=(code:string)=>atlas.rooms.find(r=>r.roomId==='spec002:'+code)!.labels.map(l=>l.text);
  expect(names('C03')).toEqual(['p1 · A','p2 · B','p3 · Dyers','p4 · Quiet','p5 · Trunk']);
  expect(names('C12')).toEqual(['Endless\nWilderness','Future realm']);
  const tree=atlas.rooms.find(r=>r.roomId==='spec002:C09')!;
  const reference=readCanopy('span',0);
  expect(names('C09')).toEqual(['Alder','Birch','Cedar','A1','A2','B1','B2','C1','C2']);
  expect(tree.observation).toEqual({vid:10,revision:1,confirmed:false,
    ends:reference.leaves.map(({id,name,peerId,spanId,up,end})=>({
      id,name,peerId,spanId,up,role:end.role,state:end.state,eligible:end.ordinaryDataEligible,anchor:'C09_leaf_'+id,
    }))});
});
