// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { Box3, MathUtils, Mesh, OrthographicCamera, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { faceElevation, type Instrument } from './bench-poses';

// The portable props carry their own amber key, cool rim and occlusion in
// COLOR_0. Keep that bake, the surveyed local pivot and just one press die.
export async function openInstrument(host: HTMLElement, instrument: Instrument, url: string,
  signal: AbortSignal, onLost: () => void) {
  const source = await fetch(url, { signal });
  if (!source.ok) throw Error('Missing instrument');
  const bytes = await source.arrayBuffer();
  signal.throwIfAborted();
  const { scene } = await new GLTFLoader().parseAsync(bytes, new URL('.', source.url).href);
  let renderer: WebGLRenderer | undefined;
  let resize: ResizeObserver | undefined;
  const canvas = document.createElement('canvas');
  function release() {
    resize?.disconnect();
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.remove();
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
    const { id, anchor, shutter } = instrument;
    const pivot = scene.getObjectByName(id + '_prop');
    const visible = new Set([id + '_body']);
    if (shutter) visible.add(id + '_if_' + shutter);
    if (!pivot || pivot.userData['assetId'] !== 'spec002:ASSET-' + id || pivot.userData['anchor'] !== anchor)
      throw Error('Wrong instrument');
    for (const part of pivot.children) {
      part.visible = visible.delete(part.name);
      if (part.visible && (!(part instanceof Mesh) || !part.geometry.hasAttribute('color'))) {
        throw Error('Incomplete enamel');
      }
    }
    if (visible.size) throw Error('Missing instrument parts');

    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!context) throw Error('WebGL2 unavailable');
    renderer = new WebGLRenderer({ canvas, context });
    const output = renderer;
    output.setClearColor(0, 0);
    output.setPixelRatio(Math.min(devicePixelRatio, 2));
    canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('webglcontextlost', onLost);
    const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 20);
    const rad = MathUtils.degToRad;
    let yaw: number = instrument.yaw, tilt: number = instrument.tilt;
    let lastWidth = 0, lastHeight = 0;
    // Fit the visible vertices. A rotated bounding box leaves particularly
    // large empty corners around the thin, bent leaf and its mounting lug.
    const point = new Vector3(), box = new Box3();
    function draw() {
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height || signal.aborted) return;
      camera.rotation.set(-rad(faceElevation), 0, 0);
      camera.rotateY(rad(yaw));
      camera.rotateX(-rad(tilt));
      camera.position.set(0, 0, 8).applyQuaternion(camera.quaternion);
      camera.updateMatrixWorld();
      box.makeEmpty();
      scene.traverseVisible(part => {
        if (!(part instanceof Mesh)) return;
        const vertices = part.geometry.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(camera.matrixWorldInverse);
          box.expandByPoint(point);
        }
      });
      const aspect = width / height;
      const size = box.getSize(point);
      const half = Math.max(size.y, size.x / aspect) * .59;
      const centre = box.getCenter(point);
      camera.top = centre.y + half;
      camera.bottom = centre.y - half;
      camera.right = centre.x + half * aspect;
      camera.left = centre.x - half * aspect;
      camera.updateProjectionMatrix();
      if (width !== lastWidth || height !== lastHeight) {
        output.setSize(width, height, false);
        lastWidth = width; lastHeight = height;
      }
      output.render(scene, camera);
    }
    function rotate(horizontal: number, vertical: number) {
      yaw = (yaw + horizontal) % 360;
      // All six faces of the die read along the horizontal axle. A half
      // roll presents 03 upright, like lifting the drum by its thumb grip.
      tilt = id === 'PR026' ? (tilt + vertical) % 360 : MathUtils.clamp(tilt + vertical, -80, 80);
      draw();
    }
    function flip() {
      if (id === 'PR026') rotate(0, 180);
      else rotate(180, 0);
    }
    function reset() {
      yaw = instrument.yaw;
      tilt = instrument.tilt;
      draw();
    }
    let drag: PointerEvent | undefined;
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      drag = event;
    });
    canvas.addEventListener('pointermove', event => {
      if (drag?.pointerId !== event.pointerId) return;
      rotate((drag.clientX - event.clientX) * .6, (event.clientY - drag.clientY) * .5);
      drag = event;
    });
    canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
    host.append(canvas);
    draw();
    resize = new ResizeObserver(draw);
    resize.observe(host);
    signal.addEventListener('abort', release, { once: true });
    return { rotate, reset, flip };
  } catch (error) {
    release();
    throw error;
  }
}
