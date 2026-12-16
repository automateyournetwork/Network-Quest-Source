// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {
  CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, OrthographicCamera,
  PlaneGeometry, Scene, SRGBColorSpace, WebGLRenderer
} from 'three';

// The printed leaf bends around its stitched edge. All reading and navigation
// stay in the DOM, including when the browser cannot allocate a WebGL context.
let renderer: WebGLRenderer | undefined;
let unavailable = false;

function printedLeaf(title: string, guide: string, plate: HTMLImageElement | null) {
  const paper = document.createElement('canvas');
  paper.width = 640; paper.height = 800;
  const pen = paper.getContext('2d')!;
  pen.fillStyle = '#f2e6ca';
  pen.fillRect(0, 0, paper.width, paper.height);
  if (plate?.complete && plate.naturalWidth) {
    pen.drawImage(plate, 34, 36, 572, 716);
  } else {
    pen.fillStyle = '#614d39'; pen.font = '17px monospace';
    pen.fillText('NETWORK QUEST', 50, 60);
    pen.fillRect(50, 77, 540, 1); pen.fillRect(50, 731, 540, 1);
    pen.fillStyle = '#28483f'; pen.textAlign = 'center';
    pen.font = 'italic 42px Georgia'; pen.fillText(title, 320, 370, 530);
    pen.font = '18px Georgia'; pen.fillText(guide, 320, 423, 530);
  }
  const map = new CanvasTexture(paper);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export function turnLeaf(host: HTMLElement, forward: boolean, title: string, guide: string, plate: HTMLImageElement | null) {
  const noop = () => {};
  if (unavailable || !host.isConnected) return noop;
  if (!renderer) {
    try {
      renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.domElement.className = 'turn-canvas';
      renderer.domElement.setAttribute('aria-hidden', 'true');
    } catch { unavailable = true; return noop; }
  }
  const output = renderer;
  const width = host.clientWidth;
  const height = Math.min(host.clientHeight, Math.max(380, width * .56), window.innerHeight);
  if (!width || !height) return noop;
  output.setSize(width, height, false);
  output.domElement.style.height = height + 'px';
  host.append(output.domElement);
  const texture = printedLeaf(title, guide, plate);
  const scene = new Scene();
  const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, .1, 4 * width);
  camera.position.z = width * 2;
  const geometry = new PlaneGeometry(1, height, 44, 1);
  const material = new MeshBasicMaterial({ map: texture, side: DoubleSide, toneMapped: false });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const vertex = geometry.getAttribute('position');
  const original = vertex.clone();
  const start = performance.now();
  let frame = 0;
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    output.domElement.remove();
    geometry.dispose(); material.dispose(); texture.dispose();
  };
  const draw = (now: number) => {
    const t = Math.min(1, (now - start) / 480);
    const ease = t * t * (3 - 2 * t);
    const angle = Math.PI * (forward ? ease : 1 - ease);
    for (let i = 0; i < vertex.count; i++) {
      const fraction = original.getX(i) + .5;
      const bend = angle + Math.sin(angle) * fraction * .65;
      const radius = fraction * width / 2;
      vertex.setXYZ(i, radius * Math.cos(bend), original.getY(i) * (1 + .05 * fraction * Math.sin(bend)), radius * Math.sin(bend));
    }
    vertex.needsUpdate = true;
    material.color.setScalar(.99 - Math.sin(angle) * .25);
    output.render(scene, camera);
    if (t < 1) frame = requestAnimationFrame(draw);
    else cleanup();
  };
  frame = requestAnimationFrame(draw);
  return cleanup;
}
