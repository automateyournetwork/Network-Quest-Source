// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { casting, perform } from '../../../src/presentation/wilderness/scenery/performance.ts';
import cast from '../../../src/presentation/wilderness/scenery/library/cast-1a.ts';

const load = (file: string) => new GLTFLoader().parseAsync(
  Uint8Array.from(readFileSync('public/' + file)).buffer, '');
const stage = (slug: string) => load('assets/spec007/characters/' + slug + '/rig.glb');
const scenes = [
  ['atlas-the-antlered-moose','W01','opened','true'],
  ['the-lost','W01','sent','true'],
  ['the-lost','W06','cut','true'],
  ['the-black-hole','W06','phase','proven'],
  ['border-guardian-phoenix','W13','reset','true'],
  ['border-guardian-phoenix','W14','settled','true'],
] as const;

it('registers four independent models, keeping Nadia in W21', () => {
  const slugs = new Set(scenes.map(([slug]) => slug));
  expect(cast).toEqual(Object.fromEntries([...slugs].map(slug =>
    ['spec007:MODEL-' + slug, 'assets/spec007/characters/' + slug + '/rig.glb'])));
});

for (const [slug,room,key,value] of scenes) {
  it(room + ' performs ' + slug + ' at the actual mount on ' + key, async () => {
    const {scene,animations} = await stage(slug);
    const architecture = await load('assets/spec007/rooms/' + room + '/room.glb');
    const id = 'spec007:MODEL-' + slug;
    const root = scene.children[0]!;
    expect(scene.children).toHaveLength(1);
    expect(root.userData['assetId']).toBe(id);
    expect(root.position.length()).toBe(0);
    const mount = architecture.scene.getObjectsByProperty('isObject3D',true)
      .find(o => o.userData['mountId'] === id)!;
    const [w,d,h] = mount.userData['bounds'];
    const pose = casting(room,root,animations)!;
    expect(pose.key).toBe(key);
    expect(pose.value).toBe(value);
    expect(pose.duration).toBeGreaterThan(.3);
    expect(pose.duration).toBeLessThan(2);
    expect(casting('W05',root,animations)).toBeUndefined();
    const marker = () => root.getObjectsByProperty('isObject3D',true)
      .map(o => o.localToWorld(new Vector3(.32,.22,.13)));
    const initial = marker();
    let peak = 0;
    for (let i=0; i<=16; i++) {
      pose.sample(pose.duration*i/16);
      const box = new Box3().setFromObject(root,true);
      expect(box.min.y).toBeGreaterThan(-.001);
      if (i===0) expect(box.min.y).toBeLessThan(.01);
      expect(box.max.y).toBeLessThan(h+.001);
      expect(Math.max(Math.abs(box.min.x),box.max.x)).toBeLessThan(w/2+.001);
      expect(box.max.z-box.min.z).toBeLessThan(d+.001);
      const change = Math.max(...marker().map((v,j) => v.distanceTo(initial[j]!)));
      if (i===16) expect(change).toBeGreaterThan(.035);
      peak = Math.max(peak,change);
    }
    expect(peak).toBeGreaterThan(.08);
    pose.sample(0);
    expect(Math.max(...marker().map((v,j) => v.distanceTo(initial[j]!)))).toBeLessThan(.0001);
    mount.add(root);
    expect(root.getWorldPosition(new Vector3()).distanceTo(mount.getWorldPosition(new Vector3()))).toBe(0);
    pose.dispose();
  });
}

it('rejects a missing take, a substituted joint and a clip from another root', async () => {
  const {scene,animations} = await stage('the-lost');
  const other = await stage('the-black-hole');
  const root = scene.children[0]!;
  expect(() => casting('W06',root,[])).toThrow();
  expect(() => casting('W06',root,other.animations)).toThrow();
  const tampered = animations[0]!.clone();
  tampered.tracks[0]!.name = 'keeper_badge.quaternion';
  expect(() => casting('W06',root,[tampered])).toThrow();
  expect(casting('W06',other.scene,other.animations)).toBeUndefined();
});

// Use a real loaded joint and a controllable visibility clock to exercise
// reversals between animation frames, independent of browser scheduling.
it('holds a backgrounded take, reverses from its live sample, honours reduced motion and retires', async () => {
  const {scene,animations} = await stage('the-lost');
  const root = scene.children[0]!;
  const take = casting('W06',root,animations)!;
  const face = root.getObjectByName('W01_the_lost_fleeting_face')!;
  const home = face.position.clone();
  take.sample(take.duration);
  const end = face.position.clone();
  expect(home.distanceTo(end)).toBeGreaterThan(.02);
  const observer = {refresh:()=>{},stop:vi.fn()};
  vi.stubGlobal('MutationObserver',class {
    constructor(refresh: () => void) { observer.refresh=refresh; }
    observe() {}
    disconnect() { observer.stop(); }
  });
  try {
    const frames = new Map<number,FrameRequestCallback>();
    let now = 0, serial = 0, reduced = false;
    const doc = Object.assign(new EventTarget(),{
      hidden:false,
      defaultView:{
        performance:{now:()=>now},
        requestAnimationFrame(callback: FrameRequestCallback) {
          frames.set(++serial,callback);
          return serial;
        },
        cancelAnimationFrame(id: number) {frames.delete(id);},
      },
    });
    const tick = (ms: number) => {
      now+=ms;
      const callbacks=[...frames.values()];
      frames.clear();
      for(const next of callbacks)next(now);
    };
    const section = {dataset:{cut:'false'},ownerDocument:doc};
    const update = (cut: boolean) => {
      section.dataset.cut=String(cut);
      observer.refresh();
    };
    const draw = vi.fn();
    const retire = perform([take],section as unknown as HTMLElement,()=>reduced,draw)!;
    expect(face.position.distanceTo(home)).toBeLessThan(.0001);
    expect(frames.size).toBe(0);
    update(true);
    tick(300);
    const middle = face.position.clone();
    expect(middle.distanceTo(home)).toBeGreaterThan(.001);
    expect(middle.distanceTo(end)).toBeGreaterThan(.001);
    doc.hidden=true;
    doc.dispatchEvent(new Event('visibilitychange'));
    tick(9000);
    expect(frames.size).toBe(0);
    expect(face.position).toEqual(middle);
    doc.hidden=false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(face.position).toEqual(middle);
    update(false);
    expect(face.position).toEqual(middle);
    tick(175);
    expect(face.position).not.toEqual(middle);
    tick(125);
    expect(frames.size).toBe(0);
    expect(face.position.distanceTo(home)).toBeLessThan(.0001);
    update(true);
    tick(150);
    reduced=true;
    tick(1);
    expect(face.position).toEqual(end);
    expect(frames.size).toBe(0);
    update(false);
    expect(face.position.distanceTo(home)).toBeLessThan(.0001);
    expect(frames.size).toBe(0);
    reduced=false;
    update(true);
    tick(100);
    expect(frames.size).toBe(1);
    retire();
    const calls=draw.mock.calls.length;
    expect(observer.stop).toHaveBeenCalledOnce();
    doc.dispatchEvent(new Event('visibilitychange'));
    tick(1000);
    expect(frames.size).toBe(0);
    expect(draw).toHaveBeenCalledTimes(calls);
  } finally {
    vi.unstubAllGlobals();
  }
});
