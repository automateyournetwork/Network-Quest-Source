// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Raycaster, Vector2, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lastStep, leafOrder, readCanopy } from '../../src/state/canopy-reading';
import { leafAnchors } from '../../src/ui/canopy-etching';
import { registerCanopy } from '../../src/ui/canopy-scene';

async function load(path: string) {
  const bytes = readFileSync('public/assets/' + path);
  expect(bytes.byteLength).toBeLessThanOrEqual(4 * 1024 * 1024);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.updateMatrixWorld(true);
  return scene;
}

function triangles(root: Object3D) {
  let count = 0;
  root.traverseVisible(node => {
    if (node instanceof Mesh) count += (node.geometry.index?.count ?? node.geometry.getAttribute('position').count) / 3;
  });
  return count;
}

const room = await load('spec002/rooms/C09/canopy.glb');
const apprentice = await load('models/CH01.glb');
const photon = await load('models/CH03.glb');
const { item, shot, show } = registerCanopy(room);

describe('C09 camera export', () => {
  it('registers the six sockets and station names to the original etched view', () => {
    const targets = { ...Object.fromEntries(leafOrder.map(id => ['leaf_' + id, leafAnchors[id]])),
      station_A: [600, 108], station_B: [180, 302.4], station_C: [1020, 302.4] };
    for (const [id, xy] of Object.entries(targets)) {
      const point = item(id).position.clone().project(shot);
      expect((1 + point.x) * 600).toBeCloseTo(xy[0]!, 2);
      expect((1 - point.y) * 270).toBeCloseTo(xy[1]!, 2);
    }
    expect(triangles(item('witness'))).toBeGreaterThan(0);
    expect(triangles(item('ornament'))).toBeGreaterThan(0);
  });

  it('keeps the active glass distinct from ordinary transit and from a matched letter', () => {
    const circuits = ['AB', 'AC', 'BC', 'A1C2'];
    for (const exercise of ['span', 'root', 'crossed', 'vlan'] as const) {
      for (let step = 0; step <= lastStep(exercise); step++) {
        const view = readCanopy(exercise, step);
        show(view);
        expect(item('receipt').visible).toBe(view.confirmed);
        expect(item('Alder_lights').visible).toBe(exercise !== 'root' || step === 0);
        for (const end of leafOrder) {
          expect(item('branch_' + end).visible).toBe(exercise !== 'crossed' || !end.startsWith('B'));
        }
        for (const circuit of circuits) {
          const matches = view.leaves.filter(p => p.spanId === circuit || (p.spanId === 'A2C1' && circuit === 'AC'));
          expect(item('span_' + circuit).visible).toBe(matches.length === 2);
          expect(item('lit_' + circuit).visible).toBe(matches.some(p => p.up));
          expect(item('down_' + circuit).visible).toBe(matches.some(p => !p.up));
          expect(item('transit_' + circuit).visible).toBe(matches.some(p => p.transits));
        }
        expect(triangles(room) + triangles(apprentice) + triangles(photon)).toBeLessThan(500000);
      }
    }
    show(readCanopy('span', 0));
    expect(item('lit_BC').visible).toBe(true);
    expect(item('transit_BC').visible).toBe(false);
    show(readCanopy('span', 2));
    expect(item('lit_AC').visible).toBe(false);
    expect(item('transit_BC').visible).toBe(true);
    expect(item('receipt').visible).toBe(false);
    show(readCanopy('span', 4));
    expect(item('receipt').visible).toBe(true);
  });

  it('grounds each walk and keeps the cast clear of opaque architecture and live branches', () => {
    expect(new Box3().setFromObject(apprentice, true).min.y).toBeCloseTo(0, 4);
    const ray = new Raycaster();
    for (const location of ['entry', 'A', 'B', 'C']) {
      const mark = item('walk_' + location).position;
      ray.set(mark.clone().add(new Vector3(0, .04, 0)), new Vector3(0, -1, 0));
      const floor = ray.intersectObject(item('works'), true)[0]!;
      expect(Math.abs(floor.point.y - mark.y), location).toBeLessThan(.02);
      // CH01 face and CH03 head, measured in their shared local poses.
      for (const [anchor, height] of [['walk_', 1.53], ['photon_', 1.32]] as const) {
        const centre = item(anchor + location).position.clone().add(new Vector3(0, height, 0));
        const p = centre.clone().project(shot);
        ray.setFromCamera(new Vector2(p.x, p.y), shot);
        for (const exercise of ['span', 'crossed', 'root'] as const) {
          show(readCanopy(exercise, 1));
          const opaque = room.children.filter(object => object.visible && object !== item('tailoring'));
          const hit = ray.intersectObjects(opaque, false)[0];
          expect(hit?.distance ?? Infinity, anchor + location + '/' + exercise + '/' + hit?.object.name)
            .toBeGreaterThan(ray.ray.origin.distanceTo(centre));
        }
      }
    }
  });
});
