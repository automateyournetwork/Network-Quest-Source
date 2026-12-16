// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Texture, type Object3D, type OrthographicCamera } from 'three';
import { decodeRoomImage, startMediaDeadline } from '../presentation/recovery';
import { canopyImage, canopyPaintings } from './canopy-art-index';

export interface PaintingStatus {
  blocked: boolean;
  suffix: string;
  failed(): void;
}

const plates = ['tramways', 'haulage', 'mooring'] as const;
type Plate = typeof plates[number];

/** Coordinates follow the 1200-unit horizontal survey. Keep the skyline
 * behind the highest girder and the two front corners below the walks.
 * A taller window reveals more of the tramways above the station roofs. */
export function artPlacement(name: Plate, frameHeight: number) {
  switch (name) {
    case 'tramways': return { x: 636, y: 289, width: 1494, depth: 116 };
    case 'haulage': return { x: 59, y: 270 + frameHeight / 2 - 30, width: 171, depth: 4 };
    case 'mooring': return { x: 1125, y: 270 + frameHeight / 2 - 34, width: 174, depth: 3 };
  }
}

/** Start only after the camera, controls and modeled fallback are in
 * place. Swap all three paintings together. Late loads never restore a
 * retired canvas, erase a newer observation or switch detail settings. */
export function mountCanopyArt(canvas: HTMLCanvasElement, camera: OrthographicCamera, skyline: Object3D,
  owner: AbortSignal, status: PaintingStatus, redraw: () => void) {
  const meshes = new Map<Plate, Mesh<PlaneGeometry, MeshBasicMaterial>>();
  let pending: AbortController | undefined;
  const geometry = new PlaneGeometry(1, 1);

  function clear() {
    const previous = pending;
    pending = undefined;
    previous?.abort();
    for (const mesh of meshes.values()) {
      camera.remove(mesh);
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
    geometry.dispose();
    meshes.clear();
    skyline.visible = true;
    delete canvas.dataset['art'];
  }
  owner.addEventListener('abort', clear, { once: true });

  function position() {
    const unit = camera.right / 600;
    for (const [name, mesh] of meshes) {
      const { x, y, width, depth } = artPlacement(name, 2 * camera.top / unit);
      const [w, h] = canopyPaintings[name];
      mesh.scale.set(width * unit, width * h / w * unit, 1);
      mesh.position.set((x - 600) * unit, (270 - y) * unit, -depth);
    }
  }

  async function load(batch: AbortController) {
    // An image decode can stay pending after its src is removed. Report
    // the failure at the deadline even if the browser never settles it.
    function fail() {
      if (pending !== batch) return;
      clear();
      canvas.dataset['art'] = 'fallback';
      status.failed();
    }
    const stop = startMediaDeadline(fail);
    batch.signal.addEventListener('abort', stop, { once: true });
    try {
      const images = await Promise.all(plates.map(async name => {
        const img = canvas.ownerDocument.createElement('img');
        await decodeRoomImage(img, canopyImage(name) + status.suffix, batch.signal);
        const [width, height] = canopyPaintings[name];
        if (img.naturalWidth !== width || img.naturalHeight !== height) throw Error('Unexpected Canopy art size');
        return { name, img };
      }));
      batch.signal.throwIfAborted();
      for (const { name, img } of images) {
        const map = new Texture(img);
        map.colorSpace = SRGBColorSpace;
        map.needsUpdate = true;
        const front = name !== 'tramways';
        const mesh = new Mesh(geometry, new MeshBasicMaterial({ map, color: front ? 0xffffff : 0xcee1ef, transparent: front, depthWrite: !front }));
        mesh.name = 'C09_paint_' + name;
        meshes.set(name, mesh);
        camera.add(mesh);
      }
      position();
      skyline.visible = false;
      canvas.dataset['art'] = 'ready';
      redraw();
    } catch {
      fail();
    } finally {
      stop();
      if (pending === batch) pending = undefined;
    }
  }

  return (low: boolean) => {
    if (owner.aborted) return;
    if (low) {
      if (pending || meshes.size) clear();
    } else if (meshes.size) position();
    else if (!pending && !status.blocked) {
      canvas.dataset['art'] = 'loading';
      pending = new AbortController();
      void load(pending);
    }
  };
}
