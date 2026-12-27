// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { Box3, MathUtils, Mesh, type Object3D, OrthographicCamera, Raycaster, Vector2, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fieldsOf, liftPose, type BenchModel } from './bench-fields';

export type Fault = 'missing' | 'wrong' | 'webgl';
export class BenchFault extends Error {
  readonly fault: Fault;
  constructor(fault: Fault) { super(fault); this.fault = fault; }
}

// The harbor camera looks down this far, and the light is painted for it.
export const pitch = -.4115;
export const lift = .2;
const { degToRad, radToDeg, euclideanModulo, clamp } = MathUtils;

/** One model on one canvas. Aborting the signal frees both. */
export async function openBench(host: HTMLElement, model: BenchModel, url: string, signal: AbortSignal,
  on: { lost(): void; pick(field: number): void }) {
  // Ask again on Retry, so a failed answer is not reused.
  const bytes = await fetch(url, { signal, cache: 'no-cache' }).then(source => {
    if (!source.ok) throw new BenchFault('missing');
    return source.arrayBuffer();
  }).catch(() => { signal.throwIfAborted(); throw new BenchFault('missing'); });
  signal.throwIfAborted();
  const { scene } = await new GLTFLoader().parseAsync(bytes, '').catch(() => { throw new BenchFault('wrong'); });
  const canvas = document.createElement('canvas');
  const badge = document.createElement('span');
  let renderer: WebGLRenderer | undefined, resize: ResizeObserver | undefined, frame = 0;
  function release() {
    cancelAnimationFrame(frame);
    resize?.disconnect();
    canvas.removeEventListener('webglcontextlost', on.lost);
    canvas.remove();
    badge.remove();
    scene.traverse(part => {
      if (!(part instanceof Mesh)) return;
      part.geometry.dispose();
      for (const material of [part.material].flat()) material.dispose();
    });
    renderer?.dispose();
    renderer?.forceContextLoss();
  }

  try {
    signal.throwIfAborted();
    const root = scene.getObjectByName(model.root);
    const found = fieldsOf(model).map(field => ({ ...field, part: scene.getObjectByName(field.node) }));
    const { turn } = model;
    const barrel = turn.node ? scene.getObjectByName(turn.node) : undefined;
    if (root?.userData['assetId'] !== model.assetId || (turn.node && !barrel)
      || found.some(({ part }) => !(part instanceof Mesh) || !part.geometry.hasAttribute('color'))) throw new BenchFault('wrong');
    const fields = found.map(({ part, pull }) => {
      const mesh = part as Mesh;
      mesh.geometry.computeBoundingBox();
      return { mesh, rest: mesh.position.clone(), pull: new Vector3(...pull) };
    });

    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!context) throw new BenchFault('webgl');
    const output = renderer = new WebGLRenderer({ canvas, context });
    output.setClearColor(0, 0);
    output.setPixelRatio(Math.min(devicePixelRatio, 2));
    canvas.setAttribute('aria-hidden', 'true');
    badge.setAttribute('aria-hidden', 'true');
    badge.className = 'bench-badge';
    badge.hidden = true;
    canvas.addEventListener('webglcontextlost', on.lost);

    scene.updateMatrixWorld(true);
    const middle = new Box3().setFromObject(scene, true).getCenter(new Vector3()), corner = new Vector3();
    const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 40);
    camera.rotation.order = 'YXZ';
    function aim(yaw: number) {
      camera.rotation.set(pitch, yaw, 0);
      camera.position.set(0, 0, 10).applyQuaternion(camera.quaternion).add(middle);
      camera.updateMatrixWorld();
    }

    // angle turns the part, yaw moves the camera, up lifts each field.
    type Pose = { angle: number; yaw: number; up: readonly number[] };
    const start = (): Pose => ({ angle: 0, yaw: 0, up: fields.map(() => 0) });
    let now = start(), goal = now, lifted = -1;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    function arrange(pose: Pose) {
      if (barrel && turn.node) barrel.rotation[turn.axis] = pose.angle;
      for (const [i, { mesh, rest, pull }] of fields.entries()) mesh.position.copy(rest).addScaledVector(pull, lift * pose.up[i]!);
      scene.updateMatrixWorld(true);
      aim(pose.yaw);
    }
    // Frame every pose the buttons can reach. Nothing is cropped, and the
    // model keeps its size while a field is out.
    const frameBox = new Box3();
    const looks = turn.node === null ? [turn.least, 0, turn.most].map(yaw => ({ ...start(), yaw: degToRad(yaw) }))
      : [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ ...start(), angle: i * Math.PI / 4 }));
    for (const pose of [...looks, ...fieldsOf(model).map((field, at) => ({ ...liftPose(model, field, pitch), up: fields.map((_, i) => i === at ? 1 : 0) }))]) {
      arrange(pose);
      scene.traverse(part => {
        if (!(part instanceof Mesh)) return;
        const points = part.geometry.getAttribute('position');
        for (let i = 0; i < points.count; i++) frameBox.expandByPoint(corner.fromBufferAttribute(points, i).applyMatrix4(part.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
      });
    }
    const reach = frameBox.getSize(new Vector3()), centre = frameBox.getCenter(new Vector3());

    let lastWidth = 0, lastHeight = 0;
    function draw() {
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height || signal.aborted) return;
      arrange(now);
      const aspect = width / height, half = Math.max(reach.y, reach.x / aspect) * .53;
      camera.top = centre.y + half; camera.bottom = centre.y - half;
      camera.right = centre.x + half * aspect; camera.left = centre.x - half * aspect;
      camera.updateProjectionMatrix();
      if (width !== lastWidth || height !== lastHeight) {
        output.setSize(width, height, false);
        lastWidth = width; lastHeight = height;
      }
      output.render(scene, camera);
      badge.hidden = lifted < 0;
      if (lifted < 0) return;
      const { mesh } = fields[lifted]!, shape = mesh.geometry.boundingBox!;
      let left = Infinity, right = -Infinity, top = -Infinity;
      for (let i = 0; i < 8; i++) {
        corner.set(shape[i & 1 ? 'max' : 'min'].x, shape[i & 2 ? 'max' : 'min'].y, shape[i & 4 ? 'max' : 'min'].z);
        mesh.localToWorld(corner).project(camera);
        left = Math.min(left, corner.x); right = Math.max(right, corner.x); top = Math.max(top, corner.y);
      }
      badge.textContent = String(lifted + 1);
      const edge = badge.offsetWidth / 2 + 4;
      badge.style.left = clamp((left + right + 2) / 4 * width, edge, width - edge) + 'px';
      badge.style.top = clamp((1 - top) / 2 * height - badge.offsetHeight / 2 - 4, badge.offsetHeight / 2 + 4, height - edge) + 'px';
    }
    function move(next: Pose, instant = calm.matches) {
      cancelAnimationFrame(frame);
      goal = next;
      if (instant) { now = next; draw(); return; }
      const from = now, began = performance.now();
      function step(time: number) {
        const t = clamp((time - began) / 280, 0, 1), ease = 1 - (1 - t) ** 3;
        now = t === 1 ? next : { angle: MathUtils.lerp(from.angle, next.angle, ease), yaw: MathUtils.lerp(from.yaw, next.yaw, ease),
          up: next.up.map((up, i) => MathUtils.lerp(from.up[i]!, up, ease)) };
        draw();
        if (t < 1) frame = requestAnimationFrame(step);
      }
      frame = requestAnimationFrame(step);
    }
    /** The same angle by the short way round. */
    const near = (angle: number) => goal.angle + euclideanModulo(angle - goal.angle + Math.PI, 2 * Math.PI) - Math.PI;

    /** Bring a field to the front and out. −1 puts the last one back. */
    function raise(index: number) {
      lifted = index;
      const up = fields.map((_, i) => i === index ? 1 : 0);
      if (index < 0) return move({ ...goal, up });
      const pose = liftPose(model, fieldsOf(model)[index]!, pitch);
      move({ angle: near(pose.angle), yaw: pose.yaw, up });
    }
    /** One step either way. Returns the new angle in degrees. */
    function rotate(way: 1 | -1) {
      if (turn.node === null) {
        const degrees = clamp((Math.round(radToDeg(goal.yaw) / turn.step) + way) * turn.step, turn.least, turn.most);
        move({ ...goal, yaw: degToRad(degrees) });
        return degrees;
      }
      const degrees = (Math.round(radToDeg(goal.angle) / turn.step) + way) * turn.step;
      move({ ...goal, angle: degToRad(degrees), yaw: 0 });
      return degrees;
    }
    function reset() { lifted = -1; move({ ...start(), angle: near(0) }); }

    let drag: { id: number; x: number; y: number; far: number } | undefined;
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, far: 0 };
    });
    canvas.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const across = event.clientX - drag.x, down = event.clientY - drag.y;
      drag = { ...drag, x: event.clientX, y: event.clientY, far: drag.far + Math.abs(across) + Math.abs(down) };
      // A shaky tap still picks a field.
      if (drag.far < 6) return;
      if (turn.node === null) move({ ...goal, yaw: clamp(goal.yaw - across * .006, degToRad(turn.least), degToRad(turn.most)) }, true);
      else move({ ...goal, angle: goal.angle + (across + (turn.axis === 'x' ? down : 0)) * .01 }, true);
    });
    const aimAt = new Raycaster();
    canvas.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId || drag.far >= 6) return;
      const box = canvas.getBoundingClientRect();
      aimAt.setFromCamera(new Vector2((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2), camera);
      const hit: Object3D | undefined = aimAt.intersectObject(scene, true)[0]?.object;
      const index = fields.findIndex(({ mesh }) => mesh === hit);
      if (index >= 0) on.pick(index);
    });
    canvas.addEventListener('lostpointercapture', () => { drag = undefined; });

    host.append(canvas, badge);
    draw();
    resize = new ResizeObserver(draw);
    resize.observe(host);
    signal.addEventListener('abort', release, { once: true });
    return { raise, rotate, reset };
  } catch (error) {
    release();
    throw error;
  }
}
