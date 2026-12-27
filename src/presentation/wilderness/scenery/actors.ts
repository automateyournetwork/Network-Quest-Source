// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { AnimationMixer, CircleGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

/** The original animated stand-alone players. Keep Photon's own aerial offset. */
export function player(file: GLTF, clip: 'walk' | 'fly') {
  const root = new Group();
  const body = file.scene;
  root.name = clip === 'walk' ? 'Apprentice' : 'Photon';
  const mixer = new AnimationMixer(body);
  const movement = file.animations.find(a => a.name === clip);
  if (!movement) throw new Error('Missing ' + clip);
  const action = mixer.clipAction(movement);
  const shadow = new Mesh(new CircleGeometry(clip === 'walk' ? .41 : .2, 24),
    new MeshBasicMaterial({ color: 0x210c14, opacity: clip === 'walk' ? .56 : .32, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.y = .79;
  root.add(body, shadow);
  const start = new Vector3(), end = new Vector3();
  return {
    root,
    aim(point: Vector3) {
      start.copy(root.position);
      end.copy(point);
      body.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
      return start.distanceTo(end);
    },
    move(amount: number, dt: number) {
      root.position.lerpVectors(start, end, amount);
      shadow.position.y = .048 - root.position.y;
      if (amount < 1) {
        action.play();
        mixer.update(dt);
      } else {
        action.stop();
        mixer.update(0);
        body.rotation.y = -.25;
      }
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(body);
      shadow.material.dispose();
      shadow.geometry.dispose();
    },
  };
}
