// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Dynamic entry. Only the requested room and assemblies with matching mounts load.
import {
  AmbientLight, DirectionalLight, Mesh, OrthographicCamera, Scene, Texture, Vector3,
  WebGLRenderer, type Object3D,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { lessMotion } from '../motion.ts';
import { paintLayers } from '../scene-layers.ts';
import { player } from './actors.ts';
import { frameClock } from './clock.ts';
import { choose, register, type Library, type RoomLibrary } from './library.ts';
import type { Targets } from './room.ts';
import { projectButtons } from './targets.ts';
import { casting, perform } from './performance.ts';
import { pose } from './pose.ts';

const shared = register(Object.values(import.meta.glob<Library>('./library/*.ts', { eager: true, import: 'default' })));
const choices = Object.values(import.meta.glob<RoomLibrary>('./library/rooms/*.ts', { eager: true, import: 'default' }));

function free(file: GLTF) {
  file.scene.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
      material.dispose();
    }
  });
}

/** Abort owns all pending work. A late parse can never replace a newer room. */
function models(signal: AbortSignal) {
  const loader = new GLTFLoader();
  const pending = new Map<string, Promise<GLTF>>();
  const files: GLTF[] = [];
  signal.addEventListener('abort', () => {
    files.forEach(free);
    files.length = 0;
    pending.clear();
  }, { once: true });
  async function read(url: string) {
    const response = await fetch(import.meta.env.BASE_URL + url, { signal });
    if (!response.ok) throw new Error('Unavailable ' + url);
    const gltf = await loader.parseAsync(await response.arrayBuffer(), '');
    if (signal.aborted) { free(gltf); signal.throwIfAborted(); }
    files.push(gltf);
    return gltf;
  }
  return (url: string) => {
    if (!pending.has(url)) pending.set(url, read(url));
    return pending.get(url)!;
  };
}

async function furnish(roomId: string, room: Object3D, read: ReturnType<typeof models>) {
  const library = choose(roomId, shared, choices);
  const mounts = new Map<string, Object3D>();
  room.traverse(node => {
    const id = node.userData['mountId'];
    if (!id || !library.has(id)) return;
    if (mounts.has(id)) throw new Error('Duplicate mount ' + id);
    mounts.set(id, node);
  });
  const parts = await Promise.all([...mounts].map(async ([id, anchor]) => {
    const file = await read(library.get(id)!);
    let found: Object3D | undefined;
    file.scene.traverse(node => {
      if (node.userData['assetId'] === id) {
        if (found) throw new Error('Duplicate assembly ' + id);
        found = node;
      }
    });
    if (!found) throw new Error('Missing assembly ' + id);
    return { model: found, anchor, take: casting(roomId,found,file.animations) };
  }));
  for (const { anchor, model } of parts) anchor.add(model);
  room.traverse(node => {
    if (mounts.has(node.userData['replaceWith'])) node.visible = false;
  });
  return { mounts, cast:parts.flatMap(p => p.take ?? []) };
}

export async function stage(id: string, host: HTMLElement, targets: Targets,
  signal: AbortSignal, lost: () => void, stop: () => string) {
  const read = models(signal);
  const [chamber, apprentice, photon] = await Promise.all([
    read('assets/spec007/rooms/' + id + '/room.glb'), read('assets/models/CH01.glb'), read('assets/models/CH03.glb'),
  ]);
  const room = chamber.scene;
  const lens = chamber.cameras[0];
  if (!(lens instanceof OrthographicCamera) || lens.name !== id + '_camera' ||
      room.getObjectByName(id + '_architecture')?.userData['assetId'] !== 'spec007:ASSET-ARCH-' + id)
    throw new Error('Wrong room or camera');
  const { mounts, cast } = await furnish(id, room, read);
  signal.throwIfAborted();
  const camera = lens;
  const halfHeight = camera.top;
  room.updateMatrixWorld(true);
  function node(name: string) {
    const found = room.getObjectByName(id + '_' + name);
    if (!found) throw new Error('Missing station ' + name);
    return found;
  }
  const stops = new Map(['entry', ...Object.keys(targets)].map(place => [place, {
    foot: node('walk_' + place).getWorldPosition(new Vector3()),
    scout: node('photon_' + place).getWorldPosition(new Vector3()),
  }]));
  const win = host.ownerDocument.defaultView!;
  const section = host.parentElement!;
  const canvas = host.ownerDocument.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!context) throw new Error('WebGL unavailable');
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  // Release a partially installed view as well as one that made it to ready.
  signal.addEventListener('abort', () => {
    renderer.dispose();
    if (!context.isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }, { once: true });
  const scene = new Scene();
  const key = new DirectionalLight(0xffdfb8, 2.32), rim = new DirectionalLight(0x9dfcf4, 1.36);
  key.position.set(-3,5,6);
  rim.position.set(3,6,-4);
  const traveler = player(apprentice, 'walk'), scout = player(photon, 'fly');
  scene.add(room, traveler.root, scout.root, key, rim, new AmbientLight(0xfff1db, 1.42));
  const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => lessMotion(host, motion.matches);
  let frame = 0;
  // Resizing clears the canvas, so apply a new size with the draw that fills it.
  let size: [number, number] | undefined;
  const clock = frameClock(win, () => {
    if (signal.aborted) return;
    if (size) {
      renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, 1.5));
      renderer.setSize(...size, false);
      size = undefined;
    }
    renderer.render(scene, camera);
  });
  const { redraw } = clock;
  function arrive() {
    clock.cancelAnimationFrame(frame);
    traveler.move(1, 0);
    scout.move(1, 0);
    delete canvas.dataset['walking'];
    redraw();
  }
  function walk(place: string, instant: boolean) {
    const dest = stops.get(place)!;
    canvas.dataset['at'] = place;
    controls.highlight(place);
    clock.cancelAnimationFrame(frame);
    const duration = traveler.aim(dest.foot) * 1000 / 5.4;
    scout.aim(dest.scout);
    if (instant || reduced() || duration < 1) return arrive();
    const begin = win.performance.now();
    let previous = begin;
    canvas.dataset['walking'] = 'true';
    function step(now: number) {
      if (signal.aborted) return;
      const amount = Math.max(0, now - begin) / duration;
      if (amount >= 1 || reduced()) return arrive();
      const dt = Math.max(0, now - previous) / 1000;
      previous = now;
      traveler.move(amount, dt);
      scout.move(amount, dt);
      redraw();
      frame = clock.requestAnimationFrame(step);
    }
    frame = clock.requestAnimationFrame(step);
  }
  const controls = projectButtons(host, targets, node, camera, room);
  function layout() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height || signal.aborted) return;
    size = [width, height];
    const ratio = width / height;
    camera.right = Math.max(10, halfHeight * ratio);
    camera.left = -camera.right;
    camera.top = camera.right / ratio;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    controls.layout(width, height);
    redraw();
  }
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset['assemblies'] = [...mounts.keys()].join(' ');
  canvas.addEventListener('webglcontextlost', lost, { signal });
  motion.addEventListener('change', arrive, { signal });
  host.append(canvas);
  paintLayers(id, { host, canvas, room, redraw, signal });
  const retire = perform(cast, section, reduced, redraw, clock);
  const effect = pose(room, section, canvas, reduced, redraw, clock);
  const observer = new ResizeObserver(layout);
  observer.observe(host);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    clock.dispose();
    effect.dispose();
    retire?.();
    traveler.dispose();
    scout.dispose();
    controls.dispose();
    scene.clear();
  }, { once: true });
  layout();
  walk(stop(), true);
  clock.flush();
  return (place: string) => walk(place, false);
}
