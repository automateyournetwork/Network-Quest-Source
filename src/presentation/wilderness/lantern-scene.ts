// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// W21 visual companion. Only W21.ts owns the interaction and observation history.
import { lessMotion } from './motion.ts';
import {
  AmbientLight, AnimationMixer, CircleGeometry, DirectionalLight, Group, Mesh,
  MeshBasicMaterial, OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { LanternPlace, LanternScene, LanternTargets, W21Options } from '../../app/wilderness/W21.ts';
import './lantern-scene.css';

const asset = import.meta.env.BASE_URL + 'assets/';
const defaults = {
  room: asset + 'spec007/rooms/W21/room.glb',
  apprentice: asset + 'models/CH01.glb',
  photon: asset + 'models/CH03.glb',
  seal: asset + 'spec002/characters/arp-seal/rig.glb',
};

/** Project the same native control over its prop and lead speaker. The
 * dimensions and vertical adjustment use the Blender drawing's 60 pt/m. */
const shapes: readonly [LanternPlace, string, number, number, number][] = [
  ['shoal', 'listening_shoal', 176, 67, 12], ['shoal', 'tusk_projector', 70, 57, 0],
  ['shoal', 'ethernet_reef_press', 72, 45, 0], ['shoal', 'jellyfish_membership_canopy', 72, 82, 7],
  ['shell', 'answer_shell', 87, 72, -19], ['shell', 'neighbour_tide_pendulum', 68, 51, -16],
  ['buoy', 'router_question_buoy', 75, 74, -4], ['buoy', 'trusted_jetty_grille', 64, 46, 0],
  ['canopy', 'anglers_announcement_canopy', 78, 55, -5], ['canopy', 'raymond', 106, 101, 0],
  ['canopy', 'lifetime_water_drop', 63, 64, 0],
  ['sewing', 'autonomous_sewing_frame', 96, 110, 0], ['sewing', 'slaac', 89, 89, -6],
  ['mirror', 'duplicate_fitting_mirror', 88, 80, 0],
  ['dock', 'seal', 129, 134, -52], ['dock', 'nadia', 157, 128, 0],
  ['dock', 'seals_beach_chair', 55, 89, -21], ['dock', 'friendship_dock', 76, 45, -17],
];

export interface LanternStage {
  readonly host: HTMLElement;
  readonly scene: Scene;
  readonly room: Group;
  readonly camera: OrthographicCamera;
  readonly seal: GLTF;
  readonly motion: MediaQueryList;
  redraw(): void;
}
export interface LanternArt {
  readonly urls?: typeof defaults;
  /** A registered layer or rig retains responsibility for its own resources. */
  readonly decorate?: (stage: LanternStage) => LanternScene;
}

function release(file: GLTF) {
  file.scene.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
  });
}

/** Advance the original walk/fly tracks only while crossing the landing. */
function mover(file: GLTF, clip: 'walk' | 'fly', landing: number) {
  const mount = new Group();
  mount.name = clip === 'walk' ? 'Apprentice' : 'Photon';
  const body = file.scene;
  const mixer = new AnimationMixer(body);
  const track = file.animations.find(animation => animation.name === clip);
  if (!track) throw new Error('Missing traveller animation');
  const action = mixer.clipAction(track);
  const rest = clip === 'walk' ? -.29 : -.34;
  const contact = new Mesh(new CircleGeometry(clip === 'walk' ? .38 : .19, 24),
    new MeshBasicMaterial({ color: 0x110f34, transparent: true, opacity: clip === 'walk' ? .59 : .32, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  mount.add(body, contact);
  const start = new Vector3(), end = new Vector3();
  return {
    mount,
    aim(point: Vector3) {
      start.copy(mount.position);
      end.copy(point);
      body.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
      return start.distanceTo(end);
    },
    advance(fraction: number, delta: number) {
      mount.position.lerpVectors(start, end, fraction);
      contact.position.y = landing - mount.position.y + .03;
      if (fraction < 1) {
        action.play();
        mixer.update(delta);
      } else {
        action.stop();
        mixer.update(0);
        body.rotation.y = rest;
      }
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(body);
      contact.geometry.dispose();
      contact.material.dispose();
    },
  };
}

function occupy(host: HTMLElement, targets: LanternTargets, renderer: WebGLRenderer,
  files: GLTF[], art: LanternArt): LanternScene {
  const [chamber, traveller, guide, seal] = files;
  const camera = chamber?.cameras[0];
  if (!(camera instanceof OrthographicCamera) || !chamber || !traveller || !guide || !seal) throw new Error('Missing cast');
  const room = chamber.scene, scene = new Scene();
  room.updateMatrixWorld(true);
  function anchor(key: string) {
    const point = room.getObjectByName('W21_' + key);
    if (!point) throw new Error('Missing station ' + key);
    return point.getWorldPosition(new Vector3());
  }
  function pair(key: string) {
    return { foot: anchor('walk_' + key), wing: anchor('photon_' + key) };
  }
  const entry = pair('entry');
  const stations = (Object.keys(targets) as LanternPlace[]).map(id => ({
    id, target: targets[id], point: anchor('pin_' + id), ...pair(id),
  }));
  const contacts = shapes.map(([id, name, width, height, offset]) => {
    const span = host.ownerDocument.createElement('span');
    span.setAttribute('aria-hidden', 'true');
    span.className = 'w21-contact';
    span.dataset['model'] = name;
    return { span, target: targets[id], point: anchor(name), label: anchor('pin_' + id), width, height, offset };
  });
  const win = host.ownerDocument.defaultView!;
  const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
  // The room and the returning Seal have baked lighting. These lamps light
  // the two travellers and maintain their warm appearance in the new region.
  const sun = new DirectionalLight(0xffe1c2, 2.38), rim = new DirectionalLight(0x93fff6, 1.42);
  sun.position.set(-4, 6, 5);
  rim.position.set(4, 5, -3);
  seal.scene.position.copy(anchor('seal'));
  const walkers = [mover(traveller, 'walk', entry.foot.y), mover(guide, 'fly', entry.foot.y)] as const;
  scene.add(room, seal.scene, walkers[0].mount, walkers[1].mount, sun, rim, new AmbientLight(0xe6eeff, 1.52));
  const canvas = renderer.domElement;
  host.append(canvas);
  for (const { target, span } of contacts) target.append(span);
  const lens = camera;
  let ended = false, frame = 0;
  function redraw() {
    if (!ended) renderer.render(scene, lens);
  }
  function layout() {
    const { clientWidth: w, clientHeight: h } = host;
    if (ended || !w || !h) return;
    renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    const ratio = w / h;
    lens.right = Math.max(10, ratio * 500 / 120);
    lens.left = -lens.right;
    lens.top = lens.right / ratio;
    lens.bottom = -lens.top;
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    for (const { target, point } of stations) {
      const pos = point.clone().project(lens);
      target.style.setProperty('--w21-x', (50 + 50 * pos.x) + '%');
      target.style.setProperty('--w21-y', (50 - 50 * pos.y) + '%');
    }
    const scale = w / (lens.right * 120);
    for (const { span, point, label, width, height, offset } of contacts) {
      const delta = point.clone().project(lens).sub(label.clone().project(lens));
      span.style.left = 'calc(50% + ' + (delta.x * w / 2) + 'px)';
      span.style.top = 'calc(50% + ' + (offset * scale - delta.y * h / 2) + 'px)';
      span.style.width = width * scale + 'px';
      span.style.height = height * scale + 'px';
    }
    redraw();
  }
  function arrive() {
    win.cancelAnimationFrame(frame);
    for (const player of walkers) player.advance(1, 0);
    redraw();
  }
  function travel({foot, wing}: ReturnType<typeof pair>, instant: boolean) {
    win.cancelAnimationFrame(frame);
    const duration = walkers[0].aim(foot) / 5.4;
    walkers[1].aim(wing);
    if (instant || lessMotion(host, motion.matches) || duration < .01) return arrive();
    const begin = win.performance.now();
    let prior = begin;
    function step(now: number) {
      if (ended) return;
      const amount = Math.max(0, now - begin) / (1000 * duration);
      if (amount >= 1 || lessMotion(host, motion.matches)) return arrive();
      for (const player of walkers) player.advance(amount, Math.max(0, now - prior) / 1000);
      prior = now;
      redraw();
      frame = win.requestAnimationFrame(step);
    }
    frame = win.requestAnimationFrame(step);
  }
  layout();
  travel(entry, true);
  const addon = art.decorate?.({ host, room, scene, camera, seal, motion, redraw });
  const size = new ResizeObserver(layout);
  size.observe(host);
  motion.addEventListener('change', arrive);
  return {
    visit(place, verb) {
      if (ended) return;
      if (verb === 'walk') travel(stations.find(s => s.id === place)!, false);
      addon?.visit?.(place, verb);
      redraw();
    },
    dispatch(event) {
      if (ended) return;
      addon?.dispatch?.(event);
      redraw();
    },
    dispose() {
      ended = true;
      size.disconnect();
      motion.removeEventListener('change', arrive);
      win.cancelAnimationFrame(frame);
      addon?.dispose?.();
      for (const player of walkers) player.dispose();
      for (const { span } of contacts) span.remove();
      for (const { target } of stations) {
        target.style.removeProperty('--w21-x');
        target.style.removeProperty('--w21-y');
      }
      canvas.remove();
      scene.clear();
    },
  };
}

export function createLanternScene(art: LanternArt = {}): NonNullable<W21Options['scene']> {
  return (host, targets) => {
    const urls = art.urls ?? defaults;
    const room = host.parentElement!, doc = host.ownerDocument;
    // The canvas is decorative and aria-hidden. Progress and retry live
    // outside that subtree to keep the button accessible when WebGL fails.
    const message = doc.createElement('div'), retry = doc.createElement('button');
    message.className = 'w21-loading';
    message.setAttribute('role', 'status');
    retry.type = 'button';
    retry.textContent = 'Retry 3D';
    room.append(message);
    let closed = false;
    let stop: (() => void) | undefined;
    let stage: LanternScene | undefined, position: LanternPlace | undefined;
    function load() {
      if (closed) return;
      stop?.();
      room.dataset['art'] = 'loading';
      message.textContent = 'Lighting the lanterns…';
      const controller = new AbortController(), { signal } = controller;
      const loader = new GLTFLoader(), files: GLTF[] = [];
      const canvas = doc.createElement('canvas');
      let renderer: WebGLRenderer | undefined;
      function free() {
        controller.abort();
        clearTimeout(timer);
        canvas.removeEventListener('webglcontextlost', fallback);
        stage?.dispose?.();
        stage = undefined;
        files.forEach(release);
        // A decoration may refuse the candidate while it is mounting.
        for (const target of Object.values(targets)) {
          target.querySelectorAll('.w21-contact').forEach(part => part.remove());
          target.style.removeProperty('--w21-x');
          target.style.removeProperty('--w21-y');
        }
        renderer?.dispose();
        // Release Three's remaining context-owned placeholders on this retired canvas.
        if (renderer && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
        canvas.remove();
      }
      function fallback(event?: Event) {
        event?.preventDefault();
        if (closed || signal.aborted) return;
        free();
        stop = undefined;
        room.dataset['art'] = 'fallback';
        message.replaceChildren('3D unavailable. All seven stations still work. ', retry);
      }
      const timer = setTimeout(fallback, 12_000);
      stop = free;
      canvas.addEventListener('webglcontextlost', fallback);
      async function read(url: string) {
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error('Lantern asset unavailable');
        const file = await loader.parseAsync(await response.arrayBuffer(), '');
        if (signal.aborted) release(file);
        else files.push(file);
        return file;
      }
      void Promise.all([urls.room, urls.apprentice, urls.photon, urls.seal].map(read)).then(loaded => {
        if (closed || signal.aborted) return;
        const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
        if (!gl) return fallback();
        renderer = new WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
        stage = occupy(host, targets, renderer, loaded, art);
        clearTimeout(timer);
        if (position) stage.visit?.(position, 'walk');
        room.dataset['art'] = 'ready';
        message.replaceChildren();
      }).catch(() => fallback());
    }
    retry.onclick = () => { targets[position ?? 'dock'].focus(); load(); };
    load();
    return {
      visit(place, verb) {
        if (verb === 'walk') position = place;
        stage?.visit?.(place, verb);
      },
      dispatch(event) { stage?.dispatch?.(event); },
      dispose() {
        if (closed) return;
        closed = true;
        stop?.();
        retry.onclick = null;
        message.remove();
        delete room.dataset['art'];
      },
    };
  };
}
