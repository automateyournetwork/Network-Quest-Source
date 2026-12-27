// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Presentation only. The practice controls, tables and verdicts remain in W05.
import { lessMotion } from './motion.ts';
import {
  AmbientLight, AnimationMixer, CircleGeometry, DirectionalLight, Group, Mesh,
  MeshBasicMaterial, OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { HallOptions, HallPlace, HallScene } from '../../app/wilderness/W05.ts';
import './hall-scene.css';

const asset = import.meta.env.BASE_URL + 'assets/';
const deployed = {
  room: asset + 'spec007/rooms/W05/room.glb',
  apprentice: asset + 'models/CH01.glb',
  photon: asset + 'models/CH03.glb',
};
const places = ['rib', 'fib', 'rack', 'desk', 'press'] as const;
type Stop = HallPlace | 'entry';
type Targets = Readonly<Record<HallPlace, HTMLButtonElement>>;

export interface HallStage {
  readonly host: HTMLElement;
  readonly room: Group;
  readonly camera: OrthographicCamera;
  readonly scene: Scene;
  readonly motion: MediaQueryList;
  /** Redraw on a pose or layer change. No permanent animation loop. */
  redraw(): void;
}
export interface HallArt {
  readonly urls?: typeof deployed;
  /** Adapters may add layers or pose joints. Release their own resources on dispose. */
  readonly decorate?: (stage: HallStage) => HallScene;
}

function release(group: Group) {
  group.traverse(node => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) material.dispose();
  });
}

function player(scene: Scene, file: GLTF, clip: 'walk' | 'fly') {
  const root = new Group();
  const model = file.scene;
  root.name = clip === 'walk' ? 'Apprentice' : 'Photon';
  root.add(model);
  scene.add(root);
  const mixer = new AnimationMixer(model);
  const motion = file.animations.find(a => a.name === clip);
  if (!motion) throw new Error('Missing movement');
  const action = mixer.clipAction(motion);
  const shadow = new Mesh(new CircleGeometry(clip === 'walk' ? .422 : .212, 32),
    new MeshBasicMaterial({ color: 0x210c14, opacity: clip === 'walk' ? .55 : .3, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.y = .78;
  root.add(shadow);
  const start = new Vector3(), end = new Vector3();
  let heading = -.25;
  function move(amount: number, dt: number) {
    root.position.lerpVectors(start, end, amount);
    shadow.position.y = .046 - root.position.y;
    if (amount < 1) {
      action.play();
      model.rotation.y = heading;
      mixer.update(dt);
    } else {
      action.stop();
      mixer.update(0);
      model.rotation.y = -.25;
    }
  }
  return {
    root,
    aim(point: Vector3) {
      start.copy(root.position);
      end.copy(point);
      heading = Math.atan2(end.x - start.x, end.z - start.z);
      return start.distanceTo(end);
    },
    move,
    free() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      shadow.material.dispose();
      shadow.geometry.dispose();
    },
  };
}

/** The registered Blender camera is the source of label positions and walk contacts. */
function install(host: HTMLElement, targets: Targets, renderer: WebGLRenderer, files: GLTF[], art: HallArt): HallScene {
  const [hall, apprentice, photon] = files;
  const lens = hall?.cameras[0];
  if (!hall || !(lens instanceof OrthographicCamera) || !apprentice || !photon) throw new Error('Incomplete Hall');
  const room = hall.scene;
  room.updateMatrixWorld(true);
  function anchor(name: string) {
    const node = room.getObjectByName('W05_' + name);
    if (!node) throw new Error('Missing anchor ' + name);
    return node.getWorldPosition(new Vector3());
  }
  const labels = places.map(id => ({
    node: targets[id], point: anchor('label_' + id), pin: anchor('control_' + id),
    short: ({ desk: 'Desk', rib: 'RIB', fib: 'FIB', rack: 'Rack', press: 'Press' })[id],
  }));
  for (const name of [...places, 'entry']) {
    anchor('walk_' + name);
    anchor('photon_' + name);
  }

  const scene = new Scene(), camera = lens;
  scene.add(room);
  const key = new DirectionalLight(0xffdfb8, 2.32), rim = new DirectionalLight(0x9dfcf4, 1.36);
  key.position.set(-3, 5, 6);
  rim.position.set(3, 6, -4);
  scene.add(key, rim, new AmbientLight(0xfff1db, 1.42));
  const traveler = player(scene, apprentice, 'walk'), scout = player(scene, photon, 'fly');
  const allowed = host.ownerDocument.defaultView!;
  const motion = allowed.matchMedia('(prefers-reduced-motion: reduce)');
  let previous = 0;
  let frame = 0, duration = 0, elapsed = 0, closed = false;
  const canvas = renderer.domElement;
  host.append(canvas);
  canvas.setAttribute('aria-hidden', 'true');
  function redraw() {
    if (!closed) renderer.render(scene, camera);
  }
  function resize() {
    if (closed) return;
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(allowed.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    const ratio = width / height;
    camera.right = Math.max(10, 4.6 * ratio);
    camera.left = -camera.right;
    camera.top = camera.right / ratio;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    for (const { node, point, pin, short } of labels) {
      const { x, y } = point.clone().project(camera);
      node.style.setProperty('--hall-x', (50 + 50 * x) + '%');
      node.style.setProperty('--hall-y', (50 - 50 * y) + '%');
      const spot = pin.clone().project(camera);
      node.dataset['tag'] = short;
      node.style.setProperty('--hall-pin-x', (.5 * (spot.x - x) * width) + 'px');
      node.style.setProperty('--hall-pin-y', (.5 * (y - spot.y) * height) + 'px');
      node.style.setProperty('--hall-unit', (width / (camera.right * 2)) + 'px');
    }
    redraw();
  }
  function paint(amount: number, dt: number) {
    traveler.move(amount, dt);
    scout.move(amount, dt);
    redraw();
  }
  function finish() {
    allowed.cancelAnimationFrame(frame);
    paint(1, 0);
  }
  function step(now: number) {
    if (closed) return;
    const dt = Math.max(0, (now - previous) / 1000);
    previous = now;
    elapsed += dt;
    if (elapsed >= duration || lessMotion(host, motion.matches)) return finish();
    paint(elapsed / duration, dt);
    frame = allowed.requestAnimationFrame(step);
  }
  function walk(id: Stop) {
    allowed.cancelAnimationFrame(frame);
    const distance = traveler.aim(anchor('walk_' + id));
    scout.aim(anchor('photon_' + id));
    if (id === 'entry' || lessMotion(host, motion.matches) || distance < .01) return finish();
    duration = Math.max(.22, distance / 5.4);
    elapsed = 0;
    previous = allowed.performance.now();
    frame = allowed.requestAnimationFrame(step);
  }

  walk('entry');
  resize();
  const addon = art.decorate?.({ host, scene, room, camera, motion, redraw });
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  motion.addEventListener('change', finish);
  return {
    visit(place, verb) {
      if (closed) return;
      if (verb === 'walk') walk(place);
      addon?.visit?.(place, verb);
      redraw();
    },
    dispatch(count) {
      if (!closed) addon?.dispatch?.(count);
    },
    dispose() {
      closed = true;
      observer.disconnect();
      motion.removeEventListener('change', finish);
      allowed.cancelAnimationFrame(frame);
      addon?.dispose();
      traveler.free();
      scout.free();
      for (const { node } of labels) {
        delete node.dataset['tag'];
        for (const key of ['x', 'y', 'pin-x', 'pin-y', 'unit']) node.style.removeProperty('--hall-' + key);
      }
      scene.clear();
      canvas.remove();
    },
  };
}

export function createHallScene(art: HallArt = {}): NonNullable<HallOptions['scene']> {
  return (host, targets) => {
    const doc = host.ownerDocument;
    const message = doc.createElement('p');
    message.className = 'nq-map-room-state';
    message.setAttribute('role', 'status');
    const retry = doc.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry the 3D Hall';
    host.append(message);
    const hall = host.closest<HTMLElement>('.nq-hall')!;
    const urls = art.urls ?? deployed;
    let cancel: (() => void) | undefined;
    let closed = false;
    let last: HallPlace | undefined;
    let layer: HallScene | undefined;
    function load() {
      if (closed) return;
      cancel?.();
      const controller = new AbortController();
      const { signal } = controller;
      const files: GLTF[] = [];
      const canvas = doc.createElement('canvas');
      let renderer: WebGLRenderer | undefined;
      function releaseCurrent() {
        controller.abort();
        clearTimeout(timer);
        canvas.removeEventListener('webglcontextlost', lost);
        layer?.dispose();
        layer = undefined;
        files.forEach(file => release(file.scene));
        renderer?.dispose();
        // Release Three's remaining context-owned placeholders on this retired canvas.
        if (renderer && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
        canvas.remove();
      }
      function lost(event?: Event) {
        event?.preventDefault();
        if (signal.aborted || closed) return;
        releaseCurrent();
        cancel = undefined;
        hall.classList.remove('nq-hall-placed');
        host.dataset['mode'] = 'fallback';
        message.replaceChildren('3D unavailable. The tables and hearing still work. ', retry);
      }
      const timer = setTimeout(lost, 12_000);
      cancel = releaseCurrent;
      host.dataset['mode'] = 'loading';
      message.textContent = 'Opening the 3D Hall…';
      canvas.addEventListener('webglcontextlost', lost);
      const loader = new GLTFLoader();
      async function read(url: string) {
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error('Missing scene');
        const gltf = await loader.parseAsync(await response.arrayBuffer(), '');
        if (signal.aborted) { release(gltf.scene); return; }
        files.push(gltf);
        return gltf;
      }
      void Promise.all([read(urls.room), read(urls.apprentice), read(urls.photon)]).then(all => {
        if (signal.aborted || closed) return;
        const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
        if (!gl) return lost();
        renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
        hall.classList.add('nq-hall-placed');
        layer = install(host, targets, renderer, all.filter((x): x is GLTF => !!x), art);
        clearTimeout(timer);
        if (last) layer.visit?.(last, 'walk');
        host.dataset['mode'] = 'ready';
        message.textContent = '';
      }).catch(() => lost());
    }
    retry.onclick = () => { targets[last ?? 'desk'].focus(); load(); };
    load();
    return {
      visit(place, verb) {
        if (verb === 'walk') last = place;
        layer?.visit?.(place, verb);
      },
      dispatch(count) { layer?.dispatch?.(count); },
      dispose() {
        if (closed) return;
        closed = true;
        cancel?.();
        message.remove();
        retry.onclick = null;
      },
    };
  };
}

