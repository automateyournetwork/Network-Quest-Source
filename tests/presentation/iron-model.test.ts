// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Mesh, Raycaster, Vector2, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { registerIronScene } from '../../src/ui/iron-scene';

async function load(file: string) {
  const bytes = readFileSync('public/assets/' + file);
  expect(bytes.byteLength).toBeLessThanOrEqual(4 * 1024 * 1024);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.updateMatrixWorld(true);
  return scene;
}

function triangles(root: Object3D) {
  let total = 0;
  root.traverseVisible(object => {
    if (object instanceof Mesh) total += (object.geometry.index?.count ?? object.geometry.getAttribute('position').count)/3;
  });
  return total;
}

const cast = triangles(await load('models/CH01.glb')) + triangles(await load('models/CH03.glb'));
const halls = [
  ['C01', [240,600,960], 1,10, ['meter_unread','meter_pass','meter_fail','glass_unread','glass_up','glass_down']],
  ['C02', [240,600,960], 11,25, ['loaded','printed','stamped']],
  ['C03', [360,600,840], 26,41, [0,1,2,3,4].flatMap(i => ['in_'+i,'out_'+i])],
  ['C04', [225,552,952], 42,54, ['peer','gateway','filed','plain']],
  ['C05', [418,554,690], 55,66, ['original','swapped','desk','office']],
  ['C06', [344,588,832], 67,80, ['west','east','idle','empty','ten','twenty','plain']],
  ['C07', [210,600,990], 81,92, ['online','offline','open','alder','birch']],
  ['C08', [326,600,874], 93,104, ['unknown','excellent','closed','absent','pending','west','east',
    'covered','ten','twenty','idle','ack','silent','receipt','empty']],
  ['C10', [405,600,795], 120,131, ['covered','unread','stopped','single','double','pending','empty','delivered',
    'm1_up','m1_down','m1_idle','m1_carries','m2_up','m2_down','m2_idle','m2_carries']],
  ['C11', [216,588,990], 132,142, ['idle','hearing','works','escort','crown','branch','isolated','covered','active',
    'original','reassigned','spare','fitted','out','confirmed','silent','pending','vacant']],
  ['C12', [177,516,1008], 143,150, ['waiting','sealed','isolated','crown','branch','letter','received','unfiled','filed']],
] as const;

for (const [code, columns, first, last, switches] of halls) {
  const room = await load('spec002/rooms/'+code+'/room.glb');
  const { camera, lens, item, set, frame } = registerIronScene(room,code);
  const off = Object.fromEntries(switches.map(key=>[key,false]));

  describe(code + ' in the combined game', () => {
    it('retains every resident, traveller mark, instrument and prop on phones and restores the wide shot', () => {
      const lensBefore = lens.projectionMatrix.clone();
      const mobileRatio = code === 'C03' ? 5 / 3 : 7 / 4;
      for (const width of [303,314,372,384]) {
        frame(width,width/mobileRatio);
        expect(camera.zoom).toBeGreaterThanOrEqual(1);
        if (code === 'C03') expect(camera.zoom).toBeGreaterThan(1.1);
        const targets = room.children.filter(n => /^C\d\d_(?:CH\d+|PR\d+|(?:tool|walk|photon|door)_\w+)$/.test(n.name));
        expect(targets.length).toBeGreaterThan(last-first+8);
        for (const target of targets) {
          const point = target.position.clone().project(camera);
          expect(Math.max(Math.abs(point.x), Math.abs(point.y)),target.name).toBeLessThan(1);
        }
      }
      frame(1200,540);
      expect(camera.zoom).toBe(1);
      expect(camera.top).toBeCloseTo(4.5);
      expect(camera.bottom).toBeCloseTo(-4.5);
      expect(lens.projectionMatrix).toEqual(lensBefore);
    });

    it('aligns the main shot, tool columns and magnifier independently of display scale', () => {
      expect(camera.right-camera.left).toBe(20);
      const glass = item('focus').position.clone().project(lens);
      // Float32 camera transforms must center the stamp to 0.1 pixel even at 4K.
      expect(Math.abs(glass.x)*3840/2).toBeLessThan(.1);
      expect(Math.abs(glass.y)*3840/3.25/2).toBeLessThan(.1);
      expect(lens.right/lens.top).toBeCloseTo(3.25,5);
      columns.forEach((u,i) => expect((1+item('tool_'+i).position.clone().project(camera).x)*600).toBeCloseTo(u,2));
      for (let i=first; i<=last; i++) {
        const id = 'PR'+String(i).padStart(3,'0');
        const seat = item(id);
        expect(seat.userData['subject']).toBe('spec002:ASSET-'+id);
        const point = seat.position.clone().project(camera);
        expect(Math.abs(point.x),id).toBeLessThan(1);
        expect(Math.abs(point.y),id).toBeLessThan(1);
      }
    });

    it('keeps every switch independent of ornament and fails closed on missing observations', () => {
      expect(()=>set({mode:'illustrated',walk:'entry',switches:{}})).toThrow('Unbound');
      for (const selected of switches) {
        for (const mode of ['illustrated','low']) {
          set({mode,walk:'entry',switches:{...off,[selected]:true}});
          expect(item('ornament').visible).toBe(mode==='illustrated');
          for (const key of switches) expect(item('switch_'+key).visible).toBe(selected===key);
          expect(triangles(item('switch_'+selected))).toBeGreaterThan(0);
          expect(triangles(room)+cast).toBeLessThan(500_000);
        }
      }
    });

    it('places the boots on the deck, keeps the tailoring attached and both faces in view', () => {
      const ray = new Raycaster();
      for (const walk of ['entry','0','1','2']) {
        const {mark,tailoring,flutter} = set({walk,mode:'illustrated',switches:off});
        expect(mark.position.distanceTo(tailoring.position)).toBe(0);
        expect(Math.abs(tailoring.rotation.y)).toBeCloseTo(.36);
        ray.set(mark.position.clone().add(new Vector3(0,.04,0)),new Vector3(0,-1,0));
        const deck = ray.intersectObject(item('works'))[0]!;
        expect(Math.abs(deck.point.y-mark.position.y),walk).toBeLessThan(.02);
        for (const [actor,eye] of [[mark,1.53],[flutter,1.32]] as const) {
          const target = actor.position.clone().add(new Vector3(0,eye,0));
          const p = target.clone().project(camera);
          expect(Math.max(Math.abs(p.x),Math.abs(p.y))).toBeLessThan(1);
          ray.setFromCamera(new Vector2(p.x,p.y),camera);
          const hit = ray.intersectObjects(room.children.filter(o=>o.visible && o!==tailoring),false)[0];
          expect(hit?.distance ?? Infinity,actor.name).toBeGreaterThan(ray.ray.origin.distanceTo(target));
        }
      }
    });
  });
}
