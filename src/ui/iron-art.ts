// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {
  Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Texture, type Object3D, type OrthographicCamera,
} from 'three';
import { decodeRoomImage, startMediaDeadline } from '../presentation/recovery';

export const plateSizes = { distance:[1600,800], middle:[480,320], near:[384,256] } as const;
type Plane = keyof typeof plateSizes;
const planes = ['distance','middle','near'] as const;
// A browser can retain a valid image with the wrong dimensions across
// scene disposal. Reuse the repaired URL for this document and room.
const recoveryKeys = new WeakMap<Document,Map<string,string>>();
// Drawing units on the room's 1200 × 540 survey. The main camera is 65 m
// from the centre of the set. The arch at the Postern has a real valley
// behind it, so its painting must pass between the pines and the gate.
interface Layout {
  distance: [x:number, y:number, width:number, depth:number];
  middle: [x:number, y:number, width:number, depth:number];
  near: [x:number, offset:number, width:number, anchor?:'top'];
}
export const ironPaintings: Readonly<Record<string,Layout>> = {
  C01:{distance:[600,277,1360,84],middle:[425,103,189,73],near:[815,19,168]},
  C02:{distance:[406,248,1598,84],middle:[770,159,126,73],near:[563,40,162]},
  C03:{distance:[674,297,1386,84],middle:[143,238,91,70],near:[70,32,139]},
  C04:{distance:[615,235,1352,84],middle:[800,278,165,70],near:[1130,31,167]},
  C05:{distance:[607,282,1340,84],middle:[490,112,132,72],near:[97,31,210]},
  C06:{distance:[600,266,1350,84],middle:[164,125,192,76],near:[1133,33,140]},
  C07:{distance:[600,276,1340,84],middle:[380,161,197,74],near:[57,68,226,'top']},
  C08:{distance:[620,280,1348,84],middle:[424,54,173,76],near:[152,28,161]},
  C10:{distance:[605,270,1320,84],middle:[1052,170,149,73],near:[99,32,190]},
  C11:{distance:[600,278,1320,84],middle:[778,145,131,73],near:[1111,108,178,'top']},
  C12:{distance:[554,221,1460,71.9],middle:[182,202,124,68],near:[147,22,180]},
};

export function ironImage(code: string, name: Plane) {
  return import.meta.env.BASE_URL + 'assets/spec002/images/' + code + '/' + name + '.webp';
}

export function ironPlacement(layout: Layout, name: Plane, frameHeight: number) {
  const [w,h] = plateSizes[name];
  if (name === 'near') {
    const [x,offset,width,anchor] = layout.near;
    const y = anchor === 'top' ? 270-frameHeight/2+offset : 270+frameHeight/2-offset;
    return { x, y, width, height:width*h/w, depth:4 };
  }
  const [x,y,span,depth] = layout[name];
  const width = name === 'distance' ? Math.max(span,1200+2*Math.abs(x-600),(frameHeight+2*Math.abs(y-270))*w/h) : span;
  return { x, y, width, height:width*h/w, depth };
}

/** Paint the main view only. Keep the registered magnifier, original
 * skyline, switches and all readings available through a lost painting. */
export function mountIronArt(canvas: HTMLCanvasElement, camera: OrthographicCamera, lens: OrthographicCamera,
  skyline: Object3D, code: string, owner: AbortSignal, redraw: () => void, unavailable: (failed:boolean) => void) {
  owner.throwIfAborted();
  const layout = ironPaintings[code]!;
  if (!layout) throw Error('Unregistered city paintings');
  const meshes = new Map<Plane,Mesh<PlaneGeometry,MeshBasicMaterial>>();
  const keys = recoveryKeys.get(canvas.ownerDocument) ?? new Map<string,string>();
  recoveryKeys.set(canvas.ownerDocument,keys);
  let pending: AbortController | undefined;
  let blocked = false;
  const geometry = new PlaneGeometry(1,1);
  // Layer 1 carries the residents. Reserve 2 for the painted room and
  // 3 for the plain distant architecture in the close-up.
  const roomLayers = camera.layers.mask, lensLayers = lens.layers.mask;
  camera.layers.enable(2);
  lens.layers.enable(3);
  const original = skyline.layers.mask;
  function clear() {
    const previous = pending;
    pending = undefined;
    previous?.abort();
    for (const mesh of meshes.values()) {
      camera.remove(mesh);
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
    meshes.clear();
    geometry.dispose();
    skyline.layers.mask = original;
    if (blocked) unavailable(false);
    blocked = false;
    delete canvas.dataset['art'];
  }
  owner.addEventListener('abort', () => {
    clear();
    camera.layers.mask = roomLayers;
    lens.layers.mask = lensLayers;
  }, {once:true});

  function position() {
    const unit = camera.right/600;
    const centre = (camera.top + camera.bottom)/2;
    const half = (camera.top - camera.bottom)/(2*camera.zoom);
    for (const [name,mesh] of meshes) {
      const edge = name === 'near' && layout.near[3] !== 'top' ? half - centre : half + centre;
      const {x,y,width,height,depth} = ironPlacement(layout,name,2*edge/unit);
      mesh.position.set((x-600)*unit,(270-y)*unit,-depth);
      mesh.scale.set(width*unit,height*unit,1);
    }
  }
  async function load(batch: AbortController) {
    function fail() {
      if (pending !== batch) return;
      clear();
      blocked = true;
      keys.set(code,'?retry=' + crypto.randomUUID());
      canvas.dataset['art'] = 'fallback';
      unavailable(true);
    }
    const stop = startMediaDeadline(fail);
    batch.signal.addEventListener('abort',stop,{once:true});
    try {
      const suffix = keys.get(code) ?? '';
      const images = await Promise.all(planes.map(async name => {
        const img = canvas.ownerDocument.createElement('img');
        await decodeRoomImage(img,ironImage(code,name)+suffix,batch.signal);
        const [width,height] = plateSizes[name];
        if (img.naturalWidth !== width || img.naturalHeight !== height) throw Error('Unexpected city painting size');
        return { img, name };
      }));
      batch.signal.throwIfAborted();
      for (const {img,name} of images) {
        const map = new Texture(img);
        map.colorSpace = SRGBColorSpace;
        map.needsUpdate = true;
        const front = name !== 'distance';
        const color = front ? name === 'near' ? 0xffefdb : 0xd7e9ee : 0xbdd3e7;
        const mesh = new Mesh(geometry,new MeshBasicMaterial({map,color,transparent:front,depthWrite:!front}));
        mesh.name = code + '_paint_' + name;
        mesh.layers.set(2);
        camera.add(mesh);
        meshes.set(name,mesh);
      }
      position();
      skyline.layers.set(3);
      canvas.dataset['art'] = 'ready';
      redraw();
    } catch {
      fail();
    } finally {
      stop();
      if (pending === batch) pending = undefined;
    }
  }
  function show(low:boolean) {
    if (owner.aborted) return;
    if (low) {
      if (pending || blocked || meshes.size) clear();
    } else if (meshes.size) position();
    else if (!pending && !blocked) {
      canvas.dataset['art'] = 'loading';
      pending = new AbortController();
      void load(pending);
    }
  }
  return {
    show,
    retry() {
      if (!blocked || owner.aborted) return;
      clear();
      show(false);
    },
  };
}
