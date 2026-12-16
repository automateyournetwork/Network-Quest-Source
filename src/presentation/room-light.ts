// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import * as THREE from 'three';

/** A cool reflected sky, the amber shaft opening and a strip of returning
 * light below the rim. Other rooms retain their registered panel lights. */
export function lightRoom(scene: THREE.Scene, renderer: THREE.WebGLRenderer, lift: boolean, high: boolean) {
  const shadows = lift && high;
  renderer.shadowMap.enabled = shadows;
  scene.add(lift
    ? new THREE.HemisphereLight(0x9dc2de, 0x8e7262, 1.32)
    : new THREE.HemisphereLight(0xb6d5e3, 0x182532, 1));
  const panel = (x: number, y: number, z: number, tx: number, ty: number, tz: number,
    color: number, intensity: number, width: number, height = width) => {
    const light = new THREE.RectAreaLight(color, intensity, width, height);
    light.position.set(x, y, z);
    light.lookAt(tx, ty, tz);
    scene.add(light);
  };
  if (lift) {
    panel(3, 4, 10, 5, 1, 3, 0xffcf92, 3.2, 6, 3);
    panel(10, 5, 1, 5, 1, 3, 0x75b9da, 5.2, 6, 6);
    panel(4, 5, -4, 5, 1, 3, 0x98ecd9, 9, 7, 3);
    panel(4, -1.8, 10, 4, -.4, 6, 0xf2b580, 2.0, 12, 2.2);
  } else {
    panel(1, 9, 3, 4, 0, 3, 0xffc78a, 10, 7);
    panel(10, 8, 1, 5, 1, 3, 0x80c2ff, 8, 6);
    panel(5, 7, -4, 5, 1, 3, 0xccffe6, 14, 5);
    return undefined;
  }
  const shaft = new THREE.DirectionalLight(0xffdcaa, 2.72);
  shaft.position.set(-2.5, 10, 7);
  shaft.target.position.set(5, 0, 3);
  shaft.castShadow = shadows;
  if (shadows) {
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Only fixed equipment casts into this map. Never bake an animated pose.
    Object.assign(shaft.shadow.camera, { left: -7, right: 7, top: 6.5, bottom: -6.5, near: .5, far: 24 });
    shaft.shadow.camera.updateProjectionMatrix();
    shaft.shadow.mapSize.set(1024, 1024);
    shaft.shadow.radius = 3;
    shaft.shadow.normalBias = .014;
    shaft.shadow.bias = -.00035;
    shaft.shadow.autoUpdate = false;
    shaft.shadow.needsUpdate = true;
  }
  scene.add(shaft, shaft.target);
  return shaft;
}
