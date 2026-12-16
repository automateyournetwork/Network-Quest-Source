// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {
  AdditiveBlending, CanvasTexture, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, type Object3D, OrthographicCamera,
  PlaneGeometry, Scene, Sprite, SpriteMaterial, Vector3, WebGLRenderer,
} from 'three';
import { mountCanopyArt, type PaintingStatus } from './canopy-art';
import { fitIronProps, loadIronProps } from './iron-props';
import { createRoomResource } from '../presentation/three-room';
import { leafOrder, type CanopyReading, type Leaf } from '../state/canopy-reading';
import { setCanopyProps } from './canopy-props';
import { bindWitness, conductWitness } from './canopy-rig';

const routes = ['AB', 'AC', 'BC', 'A1C2'] as const;

/** Every circuit below is driven by the same observation as the HTML leaves.
 * A transfer exchanges two leads and removes Birch from the exercise.
 * A powered span, a forwarding pair and a matched receipt are independent. */
export function registerCanopy(room: Object3D) {
  function item(name: string) {
    const found = room.getObjectByName('C09_' + name);
    if (!found) throw Error('Missing Canopy fitting ' + name);
    return found;
  }
  const shot = item('camera');
  if (!(shot instanceof OrthographicCamera)) throw Error('Missing Canopy camera');
  const lights = item('Alder_lights'), receipt = item('receipt');
  const ends = leafOrder.map(id => ({ id, branch: item('branch_' + id) }));
  const circuits = routes.map(route => ({
    route, shell: item('span_' + route), core: item('lit_' + route),
    dark: item('down_' + route), marks: item('transit_' + route),
  }));
  return {
    item, shot,
    show(view: CanopyReading) {
      receipt.visible = view.confirmed;
      lights.visible = view.leaves.some(leaf => leaf.id === 'A1' && leaf.online);
      for (const { id, branch } of ends) branch.visible = view.leaves.some(leaf => leaf.id === id);
      for (const { route, shell, core, dark, marks } of circuits) {
        const line = view.leaves.find(leaf =>
          leaf.spanId === route || (route === 'AC' && leaf.spanId === 'A2C1'));
        shell.visible = !!line;
        core.visible = !!line?.up;
        dark.visible = !!line && !line.up;
        marks.visible = !!line?.transits;
      }
    },
  };
}

// Complement the baked station lighting with ground contact for the two
// movable cast members. Neither carries any signal or link evidence.
function contact(doc: Document, scene: Scene) {
  const image = doc.createElement('canvas');
  image.width = image.height = 64;
  const ctx = image.getContext('2d')!;
  const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#07131de8');
  fade.addColorStop(.48, '#07131da8');
  fade.addColorStop(1, '#07131d00');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  const map = new CanvasTexture(image);
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const geometry = new PlaneGeometry(1.35, .94);
  const boots = new Mesh(geometry, material);
  boots.rotation.x = -Math.PI / 2;
  const wings = boots.clone();
  wings.scale.setScalar(.68);
  scene.add(boots, wings);
  return { boots, wings, dispose() { material.dispose(); geometry.dispose(); map.dispose(); } };
}

function lampGlass(doc: Document, scene: Scene) {
  const image = doc.createElement('canvas');
  image.width = image.height = 96;
  const ctx = image.getContext('2d')!;
  const fade = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  fade.addColorStop(0, '#ffd47bac');
  fade.addColorStop(.17, '#ff8c236c');
  fade.addColorStop(.4, '#e46f182b');
  fade.addColorStop(1, '#c6611100');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 96, 96);
  const map = new CanvasTexture(image);
  const material = new SpriteMaterial({ map, blending: AdditiveBlending, depthWrite: false, depthTest: false });
  const lamps: Sprite[] = [];
  scene.traverse(object => {
    if (!object.name.startsWith('C09_glow_')) return;
    const sprite = new Sprite(material);
    sprite.scale.setScalar(object.userData['radius'] * 9);
    sprite.position.copy(object.position);
    lamps.push(sprite);
  });
  scene.add(...lamps);
  return {
    show(visible: boolean) { for (const lamp of lamps) lamp.visible = visible; },
    dispose() { material.dispose(); map.dispose(); },
  };
}

export async function openCanopy(host: HTMLElement, owner: AbortSignal, onLost: () => void, art: PaintingStatus) {
  const doc = host.ownerDocument;
  const cancel = new AbortController();
  const signal = AbortSignal.any([owner, cancel.signal]);
  const release: (() => void)[] = [];
  function dispose() {
    cancel.abort();
    for (const close of release.splice(0)) close();
  }
  async function load(contentId: string, exportPath: string, use: 'room-architecture' | 'prop-placement' | 'character-placement') {
    const asset = createRoomResource({
      assetId: contentId, contentId, exportPath, interactiveOrEvidence: false,
      use,
    }, import.meta.env.BASE_URL, doc);
    const { value } = await asset.load(signal);
    if (signal.aborted || value.kind !== 'model') {
      asset.dispose(value);
      throw Error('Canopy model unavailable');
    }
    release.push(() => asset.dispose(value));
    return value.gltf;
  }
  try {
    const [{ scene: room }, { scene: apprentice }, { scene: photon }, tree, props] = await Promise.all([
      load('spec002:C09', 'public/assets/spec002/rooms/C09/canopy.glb', 'room-architecture'),
      load('spec001:CH01', 'public/assets/models/CH01.glb', 'character-placement'),
      load('spec001:CH03', 'public/assets/models/CH03.glb', 'character-placement'),
      load('spec002:spanning-tree', 'public/assets/spec002/characters/spanning-tree/rig.glb', 'character-placement'),
      loadIronProps('C09', load),
    ]);
    signal.throwIfAborted();
    const { item, shot, show } = registerCanopy(room);
    const scene = new Scene();
    const keyLight = new DirectionalLight(0xffd89e, 2.7);
    keyLight.position.set(-3, 5, 4);
    const rim = new DirectionalLight(0xb2f6ff, 1.85);
    rim.position.set(2, 1, -4);
    scene.add(room, apprentice, photon, keyLight, rim, new HemisphereLight(0xc8f8ff, 0xffbb82, 1.52));
    const fittings = fitIronProps(room, 'C09', props);
    scene.add(...props.map(prop => prop.scene));
    const tailoring = item('tailoring');
    const light = lampGlass(doc, scene);
    release.push(light.dispose);
    const shadow = contact(doc, scene);
    release.push(shadow.dispose);
    const canvas = doc.createElement('canvas');
    canvas.className = 'canopy-model';
    canvas.dataset['camera'] = shot.name;
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    release.push(() => {
      canvas.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    });
    canvas.addEventListener('webglcontextlost', onLost, { signal });
    host.append(canvas);
    const paint = mountCanopyArt(canvas, shot, item('sky'), signal, art, () => {
      try { renderer.render(scene, shot); } catch { onLost(); }
    });
    const actor = bindWitness(tree.scene, tree.animations);
    item('witness').visible = false;
    scene.add(tree.scene);
    const witness = conductWitness(canvas, actor, () => renderer.render(scene, shot), onLost, signal);
    release.push(witness.dispose);
    const stage = host.parentElement!;
    const leaves = Array.from(stage.querySelectorAll<HTMLElement>('.canopy-leaf'));
    const signs = Array.from(stage.querySelectorAll<HTMLElement>('.canopy-station'));

    let layout = '';
    function position(width: number, height: number, low: boolean) {
      const ratio = low ? .72 : Math.min(1.5, doc.defaultView?.devicePixelRatio ?? 1);
      const next = [width, height, ratio].join('/');
      if (layout === next) return;
      layout = next;
      renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
      canvas.dataset['detail'] = low ? 'low' : 'full';
      // Keep the horizontal survey. Wider screens reveal less girder below
      // the apron, while taller ones reveal the upper transmission lines.
      shot.top = shot.right * height / width;
      shot.bottom = -shot.top;
      shot.updateProjectionMatrix();
      scene.updateMatrixWorld(true);
      const at = new Vector3();
      function place(node: HTMLElement, anchor: Object3D) {
        anchor.getWorldPosition(at).project(shot);
        node.style.setProperty('--model-column', (1 + at.x) * 50 + '%');
        node.style.setProperty('--model-row', (1 - at.y) * 50 + '%');
      }
      for (const leaf of leaves) place(leaf, item('leaf_' + leaf.dataset['leaf']));
      for (const [i, sign] of signs.entries()) place(sign, item('station_' + 'ABC'[i]));
    }

    let previous = '';
    return {
      dispose,
      retryPaint() { if (canvas.dataset['detail'] === 'full') paint(false); },
      draw(view: CanopyReading, walked: Leaf | null, width: number, height: number, low: boolean, pin: Leaf | null) {
        const location = walked?.[0] ?? 'entry';
        const key = [width, height, low, view.exercise, view.attempt, view.step, view.confirmed, location, pin].join('/');
        if (key === previous) return;
        position(width, height, low);
        paint(low);
        light.show(!low);
        item('ornament').visible = !low;
        show(view);
        setCanopyProps(fittings, item, view, pin);
        const mark = item('walk_' + location).position;
        const facing = location === 'B' || location === 'A' ? 1 : -1;
        apprentice.position.copy(mark);
        apprentice.rotation.y = .36 * facing;
        tailoring.position.copy(mark);
        tailoring.rotation.y = apprentice.rotation.y;
        photon.position.copy(item('photon_' + location).position);
        photon.rotation.y = location === 'A' || location === 'C' ? .37 : -.37;
        shadow.boots.position.copy(mark);
        shadow.boots.position.y += .025;
        shadow.wings.position.copy(photon.position);
        shadow.wings.position.y = mark.y + .025;
        witness.show(view, low);
        previous = key;
      },
    };
  } catch (err) {
    dispose();
    throw err;
  }
}
