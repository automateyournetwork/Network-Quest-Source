// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {
  Box3, BufferGeometry, DirectionalLight, HemisphereLight, Material, Mesh, Object3D,
  OrthographicCamera, Scene, Texture, Vector3, WebGLRenderer
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function disposeModel(model: Object3D) {
  const geometry = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    geometry.add(part.geometry);
    for (const paint of Array.isArray(part.material) ? part.material : [part.material]) materials.add(paint);
  });
  for (const paint of materials) {
    for (const value of Object.values(paint)) if (value instanceof Texture) textures.add(value);
    paint.dispose();
  }
  for (const shape of geometry) shape.dispose();
  for (const texture of textures) texture.dispose();
}

export async function mountBenchViewer(host: HTMLElement, url: string, signal: AbortSignal, onLost: () => void) {
  const source = await fetch(url, { signal });
  if (!source.ok) throw new Error('Specimen model unavailable');
  const data = await source.arrayBuffer();
  signal.throwIfAborted();
  const { scene: model } = await new GLTFLoader().parseAsync(data, new URL('.', source.url).href);
  let output: WebGLRenderer | undefined;
  let resize: ResizeObserver | undefined;
  function release() {
    resize?.disconnect();
    if (output) {
      output.domElement.removeEventListener('webglcontextlost', onLost);
      output.domElement.remove();
      output.dispose();
      output.forceContextLoss();
    }
    disposeModel(model);
  }
  try {
    signal.throwIfAborted();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!context) throw new Error('WebGL2 unavailable');
    output = new WebGLRenderer({ canvas, context });
    const renderer = output;
    renderer.setClearColor(0, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('webglcontextlost', onLost);
    const scene = new Scene();
    const bounds = new Box3().setFromObject(model, true);
    if (bounds.isEmpty()) throw new Error('Specimen has no visible geometry');
    const center = bounds.getCenter(new Vector3());
    scene.add(model, new HemisphereLight(0xfff3db, 0xbdc8c7, 2.35));
    for (const [tint, brightness, x, y, z] of [[0xffebd2, 2.8, 3, 5, 4], [0xc6e5ff, 1.8, -3, 2, -2]] as const) {
      const lamp = new DirectionalLight(tint, brightness);
      lamp.position.set(x, y, z);
      scene.add(lamp);
    }
    const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 100);
    const corners: Vector3[] = [];
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) corners.push(new Vector3(x, y, z));
    }
    let yaw = 20, pitch = 15;
    const radians = Math.PI / 180;
    function draw() {
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height || signal.aborted) return;
      const azimuth = yaw * radians, elevation = pitch * radians;
      camera.position.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation)).multiplyScalar(8).add(center);
      camera.lookAt(center);
      camera.updateMatrixWorld();
      const aspect = width / height;
      const extents = new Box3().setFromPoints(corners.map(point => point.clone().applyMatrix4(camera.matrixWorldInverse)));
      const halfHeight = Math.max(extents.max.y, -extents.min.y, extents.max.x / aspect, -extents.min.x / aspect) * 1.12;
      camera.top = halfHeight; camera.bottom = -halfHeight;
      camera.right = halfHeight * aspect; camera.left = -camera.right;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);
    }
    const rotate = (horizontal: number, vertical: number) => {
      yaw = (yaw + horizontal) % 360;
      pitch = Math.max(-65, Math.min(75, pitch + vertical));
      draw();
    };
    const reset = () => { yaw = 20; pitch = 15; draw(); };
    let drag: { x: number; y: number; pointer: number } | null = null;
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
    });
    canvas.addEventListener('pointermove', event => {
      if (drag?.pointer !== event.pointerId) return;
      rotate((drag.x - event.clientX) * .55, (event.clientY - drag.y) * .45);
      drag = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    host.append(canvas);
    draw();
    resize = new ResizeObserver(draw);
    resize.observe(host);
    signal.addEventListener('abort', release, { once: true });
    return { rotate, reset };
  } catch (error) {
    release();
    throw error;
  }
}
