// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
  BasicShadowMap, DirectionalLight, HemisphereLight, Light, Mesh, PCFShadowMap,
  RectAreaLight, Scene, Vector3, type WebGLRenderer,
} from 'three';
import lift from '../../content/spec001/presentation/R01.json';
import { lightRoom } from '../../src/presentation/room-light';

// Only the shadow switch belongs to the renderer. Exercise real Three.js lights,
// targets and shadow-camera matrices without requiring a display or WebGL.
function renderer() {
  return { shadowMap: { enabled: false, type: BasicShadowMap } } as WebGLRenderer;
}

function illumination(scene: Scene) {
  return scene.children.filter(node => node instanceof Light).map(light => ({
    type: light.type, color: light.color.getHex(), intensity: light.intensity,
    position: light.position.toArray(), rotation: light.quaternion.toArray(),
  }));
}

describe('room lighting', () => {
  it('covers the authored lift and its clues with one bounded, single-update shadow map', () => {
    const scene = new Scene(), webgl = renderer();
    const shaft = lightRoom(scene, webgl, true, true)!;
    expect(scene.children.filter(node => node.castShadow)).toEqual([shaft]);
    expect(shaft.target.parent).toBe(scene);
    expect(webgl.shadowMap).toMatchObject({ enabled: true, type: PCFShadowMap });
    expect(shaft.shadow.mapSize.toArray()).toEqual([1024, 1024]);
    expect(shaft.shadow.autoUpdate).toBe(false);
    expect(shaft.shadow.needsUpdate).toBe(true);
    scene.updateMatrixWorld();
    shaft.shadow.updateMatrices(shaft);
    for (const { position } of [...lift.models, ...lift.anchors]) {
      const point = new Vector3().fromArray(position).project(shaft.shadow.camera);
      expect(Math.max(...point.toArray().map(Math.abs)), 'lift position ' + position.join(',')).toBeLessThan(1);
    }
    expect(scene.children.some(node => node instanceof Mesh)).toBe(false);
  });

  it('keeps the warm shaft and under-deck reflection in low detail while clearing renderer shadows', () => {
    const webgl = renderer(), high = new Scene(), low = new Scene();
    lightRoom(high, webgl, true, true);
    expect(webgl.shadowMap.enabled).toBe(true);
    const shaft = lightRoom(low, webgl, true, false)!;
    expect(webgl.shadowMap.enabled).toBe(false);
    expect(shaft.castShadow).toBe(false);
    expect(shaft.shadow.map).toBeNull();
    expect(shaft.color.r).toBeGreaterThan(shaft.color.b);
    expect(low.children.some(node => node instanceof RectAreaLight && node.position.y < 0)).toBe(true);
    expect(illumination(low)).toEqual(illumination(high));
  });

  it.each([true, false])('keeps other rooms on their three panels without a lift shaft (high = %s)', high => {
    const webgl = renderer(), scene = new Scene();
    lightRoom(new Scene(), webgl, true, true);
    expect(lightRoom(scene, webgl, false, high)).toBeUndefined();
    expect(webgl.shadowMap.enabled).toBe(false);
    expect(scene.children.some(node => node.castShadow || node instanceof DirectionalLight)).toBe(false);
    expect(scene.children.filter(node => node instanceof HemisphereLight)).toHaveLength(1);
    expect(scene.children.filter(node => node instanceof RectAreaLight)).toHaveLength(3);
  });
});
