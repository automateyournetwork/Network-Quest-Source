// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Matrix4, Mesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import allocation from '../../assets-src/spec002/asset-manifest.json';
import roster from '../../assets-src/spec002/characters/roster-01-05.json';
import people from '../../content/spec002/characters.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createQuayPress } from '../../src/state/quay';
import type { CampaignState } from '../../src/state/types';
import { residents, registerResident } from '../../src/ui/iron-cast';
import { registerIronScene } from '../../src/ui/iron-scene';
import { readWaterfront } from '../../src/ui/waterfront';

const digest = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));
async function load(file: string) {
  const bytes = readFileSync(file);
  const result = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  result.scene.updateMatrixWorld(true);
  return result;
}
const shapes = (root: Object3D) => {
  const meshes: Mesh[] = [];
  root.traverseVisible(part => { if (part instanceof Mesh) meshes.push(part); });
  return meshes;
};
const triangles = (root: Object3D) => shapes(root).reduce((n,m) =>
  n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count)/3,0);

it('matches all five frozen actor identities, including the retained witness and its separate resident record', async () => {
  const rows = allocation.assets.filter(a => a.batch === 'T111');
  expect(rows).toHaveLength(5);
  expect(roster.characters.map(a => a.assetId)).toEqual(rows.map(a => a.assetId));
  for (const key of ['sourceSha256','exportSha256','residentId'] as const)
    expect(new Set(roster.characters.map(a => a[key])).size).toBe(5);
  for (const [index,actor] of roster.characters.entries()) {
    const row = rows[index]!;
    expect(actor).toMatchObject({assetId:row.assetId,roomId:row.roomId,title:row.title,
      source:row.source,export:row.export,semanticIdentity:row.semanticIdentity,use:row.use,limitation:row.limitation});
    expect(people.residents.find(person => person.id === actor.residentId))
      .toMatchObject({name:actor.title,roomId:actor.roomId,role:actor.role});
    expect(digest(actor.source)).toBe(actor.sourceSha256);
    expect(digest(actor.export)).toBe(actor.exportSha256);
    expect(actor.exportBytes).toBe(readFileSync(actor.export).length);
    expect(actor.exportBytes).toBeLessThan(1024*1024);
    const rig = await load(actor.export);
    expect(rig.animations.map(clip => clip.name)).toEqual(actor.clips);
    if (actor.roster === 3) {
      expect(actor).toMatchObject({runtimeId:'spec002:spanning-tree',sourceSha256:row.sourceSha256,exportSha256:row.exportSha256});
    } else {
      expect(actor.runtimeId).toBe(row.assetId);
      const role = residents[row.roomId.slice(-3)]!.find(a => row.assetId.endsWith(a.tag))!;
      expect(role.actions).toEqual(actor.clips);
      expect(actor.export).toBe('public/assets/spec002/characters/'+role.slug+'/rig.glb');
    }
  }
});

for (const actor of roster.characters.filter(a => a.roster !== 3)) {
  const code = actor.roomId.slice(-3);
  const role = residents[code]!.find(a => actor.assetId.endsWith(a.tag))!;
  const rig = await load(actor.export);
  const room = (await load('public/assets/spec002/rooms/'+code+'/room.glb')).scene;
  const { camera, item } = registerIronScene(room,code);
  const survey = JSON.parse(readFileSync(actor.survey,'utf8'));
  const pin = item(role.tag);
  const model = rig.scene.getObjectByName(role.tag+'_body')!;

  describe(code + ' · ' + actor.title, () => {
    it('rejects missing actions, a wrong resident and a missing placement before hiding a study', () => {
      const register = () => registerResident(room, code, role, rig.scene, rig.animations);
      expect(() => registerResident(room, code, role, rig.scene, [])).toThrow('Missing');
      const id = model.userData['subject'];
      model.userData['subject'] = 'spec002:CHAR-other';
      expect(register).toThrow('Unregistered');
      model.userData['subject'] = id;
      pin.name = 'absent';
      expect(register).toThrow('Unregistered');
      pin.name = actor.anchor;
      expect(room.getObjectByName(code+'_resident_'+role.tag)?.visible).not.toBe(false);
    });

    it('holds the base and shade, preserves clearance and samples every hinge through the registered camera', () => {
      const player = registerResident(room,code,role,rig.scene,rig.animations);
      rig.scene.updateMatrixWorld(true);
      expect(player.body.position.equals(pin.position)).toBe(true);
      expect(room.getObjectByName(code+'_resident_'+role.tag)?.visible).not.toBe(true);
      expect(camera.name).toBe(actor.camera);
      expect(camera.right-camera.left).toBe(roster.camera.widthMeters);
      for (const [name,[x,y]] of Object.entries(survey.anchors as Record<string,[number,number]>)) {
        const point = room.getObjectByName(name)!.position.clone().project(camera);
        expect((1+point.x)*600).toBeCloseTo(x,2);
        expect((1-point.y)*270).toBeCloseTo(y,2);
      }
      const contacts = Object.values(survey.contacts as Record<string,{gapMm:number}>);
      expect(contacts.length).toBeGreaterThanOrEqual(2);
      for (const contact of contacts) expect(contact.gapMm).toBeLessThan(1);
      expect(triangles(rig.scene)).toBe(survey.importedTriangles);
      const depth = new Vector3();
      for (const mesh of shapes(player.body)) {
        expect(mesh.geometry.getAttribute('color').count).toBe(mesh.geometry.getAttribute('position').count);
        mesh.geometry.computeBoundingBox();
        mesh.geometry.boundingBox!.getSize(depth);
        if (mesh.name !== role.tag+'_shade') expect(Math.min(...depth.toArray())).toBeGreaterThan(.02);
      }
      const shade = player.body.getObjectByName(role.tag+'_shade') as Mesh;
      expect(shade.geometry.index!.count).toBeGreaterThan(6);
      const head = room.children.filter(part => part.name.startsWith(code+'_walk_') || part.name.startsWith(code+'_photon_'))
        .map(mark => mark.position.clone().add(new Vector3(0,mark.name.includes('photon') ? 1.32 : 1.53,0)).project(camera));
      expect(head.length).toBeGreaterThanOrEqual(6);
      const lens = new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      const clip = new Matrix4(), point = new Vector3();
      const base = model.matrixWorld.clone(), patch = shade.matrixWorld.clone();
      const joints = model.children.filter(part => part !== shade);
      const rotations = () => joints.flatMap(part => part.quaternion.toArray());
      for (const name of actor.clips) {
        const length = player.select(name);
        expect(length).toBe(.75);
        player.seek(0);
        const start = rotations();
        let movement = 0, gap = Infinity, farthest = 0;
        for (let frame=0; frame<=18; frame++) {
          player.seek(frame/24);
          rig.scene.updateMatrixWorld(true);
          expect(model.matrixWorld.equals(base)).toBe(true);
          expect(shade.matrixWorld.equals(patch)).toBe(true);
          movement = Math.max(movement,...rotations().map((n,i) => Math.abs(n-start[i]!)));
          for (const mesh of shapes(model)) {
            const vertices = mesh.geometry.getAttribute('position');
            clip.multiplyMatrices(lens,mesh.matrixWorld);
            for (let i=0;i<vertices.count;i++) {
              point.fromBufferAttribute(vertices,i).applyMatrix4(clip);
              farthest = Math.max(farthest,Math.abs(point.x),Math.abs(point.y));
              for (const at of head) gap = Math.min(gap,
                Math.max(Math.abs(at.x-point.x)*600-16,Math.abs(at.y-point.y)*270-15));
            }
          }
        }
        expect(movement,name).toBeGreaterThan(.01);
        expect(gap,name).toBeGreaterThan(4);
        expect(farthest,name).toBeLessThan(1);
        const last = rotations();
        player.select('Stand');player.seek(.3);
        player.select(name);player.seek(length);
        expect(rotations()).toEqual(last);
      }
      player.dispose();
    });
  });
}

it('gives the Seal only observed gestures, with no ARP on a hit and no stamp on a timeout', () => {
  const run = structuredClone((example as unknown as CampaignState).episodes.spec002.activeRun);
  const press = createQuayPress({ ...run, journal:{...run.journal,evidence:[]}, completedObjectiveIds:['spec002:O01','spec002:O02'] },
    [], () => true, () => { throw Error('No award on this route'); });
  const read = () => readWaterfront(press).pose;
  for (const trial of ['miss','unanswered','hit'] as const) {
    expect(press.load('peer',trial,'00:00:00:00:00:00')).toBe(true);
    expect(read()).toBe('Stand');
    if (trial !== 'hit') {
      expect(press.ask('00:00:00:00:00:00','192.0.2.20')).toBe(false);
      expect(read()).toBe('Stand');
      expect(press.ask('ff:ff:ff:ff:ff:ff','192.0.2.20')).toBe(true);
      expect(read()).toBe('Call');
      expect(press.listen()).toBe(true);
      expect(read()).toBe(trial === 'miss' ? 'Listen' : 'Wait');
    }
    if (trial !== 'unanswered') {
      expect(press.stamp('00:00:5e:00:53:0b','192.0.2.20')).toBe(true);
      expect(read()).toBe('Stamp');
    }
    expect(readWaterfront(press).switches['filed']).toBe(false);
    press.reset();
    expect(read()).toBe('Stand');
  }
});
