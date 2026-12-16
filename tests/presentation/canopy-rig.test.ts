// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OrthographicCamera, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lastStep, leafOrder, readCanopy } from '../../src/state/canopy-reading';
import { bindWitness, witnessPose } from '../../src/ui/canopy-rig';
import { registerCanopy } from '../../src/ui/canopy-scene';
import { settledTree } from '../fixtures/spec002/tree-stable.json';
import { linkLoss, rootLoss } from '../fixtures/spec002/tree-events.json';

async function load(file: string) {
  const buffer = readFileSync('public/assets/spec002/' + file);
  expect(buffer.length).toBeLessThanOrEqual(4 * 1024 * 1024);
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(buffer).buffer, '');
  gltf.scene.updateMatrixWorld(true);
  return gltf;
}

const room = (await load('rooms/C09/canopy.glb')).scene;
const { item, shot, show } = registerCanopy(room);
const rig = await load('characters/spanning-tree/rig.glb');
const part = (name: string) => rig.scene.getObjectByName('C09_' + name) as SkinnedMesh;
const actor = bindWitness(rig.scene, rig.animations);

function pose(seconds: number) {
  actor.seek(seconds);
  rig.scene.updateMatrixWorld(true);
}
function at(name: string) {
  return part('clock').skeleton.getBoneByName(name)!.getWorldPosition(new Vector3());
}

describe('C09 · the Spanning Tree witnesses the observation', () => {
  it('opens only the stamp on the recorded return, including replay and reverse seeks', () => {
    const initial = readCanopy('span', 0);
    for (const leaf of initial.leaves) {
      expect(leaf.end.role).toBe(settledTree.ends[leaf.id].role);
      expect(leaf.end.state).toBe(settledTree.ends[leaf.id].state);
    }
    expect(initial.leaves.find(leaf => leaf.id === 'C2')!.up).toBe(true);
    expect(witnessPose(initial)).toEqual({ cue: 'Listen', route: '' });
    for (const type of ['span', 'root', 'crossed', 'vlan'] as const) {
      const reference = type === 'span' ? linkLoss : type === 'root' ? rootLoss : null;
      const sequence = Array.from({ length: lastStep(type)+1 }, (_, step) => step);
      for (const step of [...sequence, ...sequence.slice().reverse(), 0]) {
        const view = readCanopy(type, step);
        const stamp = reference && step === reference.reply.step
          ? reference.reply.hops.map(hop => hop[0]![0]).join('') : '';
        const evidence = witnessPose(view);
        expect(evidence.route).toBe(stamp);
        show(view);
        actor.choose(evidence);
        pose(1);
        expect(part('frond').visible).toBe(!!stamp);
        expect(part('ink_ABC').visible).toBe(stamp === 'ABC');
        expect(part('ink_BC').visible).toBe(stamp === 'BC');
        expect(item('receipt').visible).toBe(!!stamp);
        expect(leafOrder.filter(id => item('branch_' + id).visible)).toEqual(view.leaves.map(l => l.id));
      }
    }
    const receipt = readCanopy('span', 4);
    expect(witnessPose({ ...receipt, confirmed: false }).route).toBe('');
    expect(witnessPose({ ...receipt, traffic: null }).route).toBe('');
    expect(witnessPose(readCanopy('root', 0, 2))).toEqual({ cue: 'Listen', route: '' });
  });

  it('moves the actual skinned armature and restores the same pose after interrupted playback', () => {
    expect(part('clock')).toBeInstanceOf(SkinnedMesh);
    expect(part('clock').skeleton.bones.length).toBeGreaterThanOrEqual(22);
    const gesture = witnessPose(readCanopy('span', 4));
    const duration = actor.choose(gesture);
    pose(0);
    const pupil = at('Pupil_E'), elbow = at('Wrist_W2');
    pose(.42);
    expect(at('Pupil_E').distanceTo(pupil)).toBeGreaterThan(.02);
    expect(at('Wrist_W2').distanceTo(elbow)).toBeGreaterThan(.01);
    pose(duration);
    const held = at('Mask');
    actor.choose(witnessPose(readCanopy('span', 1)));
    pose(.2);
    expect(at('Mask').distanceTo(held)).toBeGreaterThan(.03);
    actor.choose(gesture);
    pose(duration);
    expect(at('Mask').distanceTo(held)).toBeLessThan(.00001);
    expect(() => bindWitness(rig.scene, rig.animations.filter(a => a.name !== 'Probe'))).toThrow('Probe');
  });

  it('keeps the deck contact, six socket labels and all eight cast marks clear in each camera pose', () => {
    expect(shot).toBeInstanceOf(OrthographicCamera);
    // 1200 × 540 registered coordinates, including a rim around each button.
    const screen = (p: Vector3) => p.project(shot).multiply(new Vector3(600, -270, 1)).add(new Vector3(600, 270, 0));
    const guards = [
      ...leafOrder.map(id => ({ name: id, point: screen(item('leaf_' + id).position.clone()), w: 48, h: 24 })),
      ...['entry', 'A', 'B', 'C'].flatMap(loc =>
        ([['walk_', 1.53], ['photon_', 1.32]] as const).map(([prefix, y]) => {
          const name = prefix + loc;
          return { name, point: screen(item(name).position.clone().add(new Vector3(0, y, 0))), w: 16, h: 15 };
        })),
    ];
    const clearance = guards.map(() => Infinity);
    const point = new Vector3();
    const fixed = new Map<number, Vector3>();
    const body = part('clock');
    let drift = 0;
    for (let step = 0; step <= 4; step++) {
      const duration = actor.choose(witnessPose(readCanopy('span', step)));
      for (let tick = 0; tick <= 24; tick++) {
        pose(duration * tick / 24);
        for (const mesh of [body, part('frond'), part('ink_ABC')]) {
          if (!mesh.visible) continue;
          const count = mesh.geometry.getAttribute('position').count;
          for (let i = 0; i < count; i++) {
            mesh.getVertexPosition(i, point);
            if (mesh === body) {
              if (!tick && !step && point.y < .33) fixed.set(i, point.clone());
              const base = fixed.get(i);
              if (base) drift = Math.max(drift, base.distanceTo(point));
            }
            screen(point);
            for (let j = 0; j < guards.length; j++) {
              const g = guards[j]!;
              clearance[j] = Math.min(clearance[j]!, Math.max(Math.abs(point.x-g.point.x)-g.w,
                Math.abs(point.y-g.point.y)-g.h));
            }
          }
        }
      }
    }
    expect(fixed.size).toBeGreaterThan(50);
    expect(drift).toBeLessThan(.0001);
    guards.forEach(({ name }, i) => expect(clearance[i], name).toBeGreaterThan(8));
  }, 20_000);
});
