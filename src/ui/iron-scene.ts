// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {
  AdditiveBlending, Box3, CanvasTexture, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial,
  type Object3D, OrthographicCamera, PlaneGeometry, Scene, Sprite, SpriteMaterial, Vector3, WebGLRenderer,
} from 'three';
import { ironWalk } from './iron-walk';
import { fitIronProps, loadIronProps } from './iron-props';
import { createRoomResource } from '../presentation/three-room';
import { playResidents, registerResident, residents } from './iron-cast';
import { mountIronArt } from './iron-art';
import { ironPoints, type IronPoint, type IronView } from './iron-model';

/** A workshop is one registered camera, a magnifier, switchable groups and
 * replaceable cast. Missing fittings fall back to the matching engraving. */
export function registerIronScene(room: Object3D, code: string) {
  function item(key: string) {
    const object = room.getObjectByName(code + '_' + key);
    if (!object) throw Error('Missing ' + code + ' fitting ' + key);
    return object;
  }
  const camera = item('camera'), lens = item('lens');
  if (!(camera instanceof OrthographicCamera && lens instanceof OrthographicCamera)) throw Error('Missing workshop camera');
  const fittings = room.children.filter(child => child.name.startsWith(code + '_switch_'));
  const tailoring = item('tailoring'), trim = item('ornament');
  // A phone can bring the bench forward only as far as the outermost
  // registered prop, traveller or resident permits. Use one stable framing
  // for the entire walk. The separate magnifier keeps its surveyed lens.
  let phoneZoom = 1.18;
  room.traverse(node => {
    if (!/^C\d\d_(?:CH\d+|PR\d+|(?:tool|walk|photon|door)_\w+)$/.test(node.name)) return;
    const edge = Math.abs(node.position.x);
    if (edge) phoneZoom = Math.max(1, Math.min(phoneZoom, camera.right * .92 / edge));
  });
  return {
    camera, lens, item,
    frame(width: number, height: number) {
      const phone = width <= 480 && height / width >= .55;
      camera.zoom = phone ? phoneZoom : 1;
      const half = camera.right * height / width;
      // Show more skyline above the rafters, never the void below the deck.
      const lift = phone ? Math.max(0, half / camera.zoom - camera.right * .47) : 0;
      camera.top = lift + half;
      camera.bottom = lift - half;
      camera.updateProjectionMatrix();
    },
    set(view: IronView, placeTailoring = true) {
      trim.visible = view.mode !== 'low';
      const values = view.switches;
      for (const group of fittings) {
        const name = group.name.slice(code.length + 8);
        if (!Object.hasOwn(values, name)) throw Error('Unbound ' + code + ' fitting ' + name);
        group.visible = values[name]!;
      }
      const mark = item('walk_' + view.walk);
      if (placeTailoring) {
        tailoring.position.copy(mark.position);
        tailoring.rotation.y = mark.userData['heading'];
      }
      return { mark, tailoring, flutter: item('photon_' + view.walk) };
    },
  };
}

// A single silhouette texture per falloff. The light can clear a caged
// lamp, but each mobile shadow sits on the same deck as the boots.
function wash(doc: Document, centre: string, mid: string) {
  const tile = doc.createElement('canvas');
  tile.width = tile.height = 96;
  const brush = tile.getContext('2d')!;
  const gradient = brush.createRadialGradient(48,48,0,48,48,48);
  gradient.addColorStop(0,centre);
  gradient.addColorStop(.4,mid);
  gradient.addColorStop(1,mid.slice(0,7) + '00');
  brush.fillStyle = gradient;
  brush.fillRect(0,0,96,96);
  return new CanvasTexture(tile);
}
function lighting(doc: Document, scene: Scene, code: string) {
  const key = new DirectionalLight(0xffd89e, 2.7), rim = new DirectionalLight(0xb2f6ff, 1.85);
  key.position.set(-3,5,4);
  rim.position.set(2,1,-4);
  const dark = wash(doc, '#07131de8','#07131dc0'), amber = wash(doc,'#ffd47bac','#e46f182b');
  const ground = new MeshBasicMaterial({ map: dark, transparent:true, depthWrite:false });
  const geometry = new PlaneGeometry(1.35,.94);
  const boots = new Mesh(geometry,ground);
  boots.rotation.x = -Math.PI / 2;
  const wings = boots.clone();
  wings.scale.setScalar(.68);
  const flare = new SpriteMaterial({ map:amber, blending:AdditiveBlending, depthWrite:false, depthTest:false });
  const lights: Sprite[] = [];
  scene.traverse(object => {
    if (object.name.startsWith(code + '_glow_')) {
      const lamp = new Sprite(flare);
      lamp.scale.setScalar(object.userData['radius'] * 9);
      lamp.position.copy(object.position);
      lights.push(lamp);
    }
  });
  scene.add(key,rim,new HemisphereLight(0xc8f8ff,0xffbb82,1.52),boots,wings,...lights);
  return {
    boots,wings,lights,
    dispose() { for (const asset of [geometry, dark, amber, ground, flare]) asset.dispose(); },
  };
}
export async function openIronScene(host: HTMLElement, code: string, owner: AbortSignal, onLost: () => void,
  cameo: HTMLCanvasElement, artUnavailable: (failed:boolean) => void) {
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
      throw Error('Workshop model unavailable');
    }
    release.push(() => asset.dispose(value));
    return value.gltf;
  }
  try {
    const roles = residents[code] ?? [];
    const [set, walker, scout, cast, props] = await Promise.all([
      load('spec002:' + code, 'public/assets/spec002/rooms/' + code + '/room.glb', 'room-architecture'),
      load('spec001:CH01', 'public/assets/models/CH01.glb', 'character-placement'),
      load('spec001:CH03', 'public/assets/models/CH03.glb', 'character-placement'),
      Promise.all(roles.map(role => load('spec002:ASSET-' + role.tag,
        'public/assets/spec002/characters/' + role.slug + '/rig.glb', 'character-placement'))),
      loadIronProps(code, load),
    ]);
    signal.throwIfAborted();
    const apprentice = walker.scene, photon = scout.scene;
    const room = set.scene;
    const survey = registerIronScene(room,code);
    const {camera,lens} = survey;
    const scene = new Scene();
    const fittings = fitIronProps(room, code, props);
    scene.add(room,apprentice,photon,...props.map(prop => prop.scene));
    const actors = cast.map((asset, index) => {
      // The earlier Recursive rig carried its own trial camera and scarf.
      // Keep the named actor. Its surveyed room now owns the costume trim.
      if (code === 'C11' && roles[index]!.tag === 'CH04') {
        for (const child of asset.scene.children) if (child.name.startsWith('C11_')) child.visible = false;
      }
      scene.add(asset.scene);
      return registerResident(room, code, roles[index]!, asset.scene, asset.animations);
    });
    const witness = actors.find(actor => actor.role.tag === 'CH04');
    const light = lighting(doc,scene,code);
    release.push(light.dispose);
    // Keep travellers and shadows off the wider magnifier plates. The
    // Court lens takes in both pans, and the vat lens covers both jacks.
    if (code === 'C05' || code === 'C07' || code === 'C10' || code === 'C12' || actors.length) {
      camera.layers.enable(1);
      for (const actor of [apprentice,photon,survey.item('tailoring'),light.boots,light.wings,...actors.map(a => a.body)]) {
        actor.traverse(part => part.layers.set(1));
      }
    }
    const canvas = doc.createElement('canvas');
    canvas.className = 'iron-model';
    canvas.dataset['camera'] = camera.name;
    const renderer = new WebGLRenderer({canvas, antialias:true, alpha:true});
    release.push(() => {
      canvas.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    });
    canvas.addEventListener('webglcontextlost',onLost,{signal});
    host.append(canvas);
    const at = new Vector3();
    // Project the same surveyed tool sockets and actor rigs that the
    // camera actually renders, including phone zoom and walking Photon.
    const heads = actors.map(actor => {
      const bounds = new Box3().setFromObject(actor.body);
      return { actor, height: Math.min(2.05, Math.max(0, bounds.max.y - actor.body.position.y)) };
    });
    function projectTargets() {
      const points = new Map<string, IronPoint>();
      function put(name: string, object: Object3D, lift = 0) {
        object.getWorldPosition(at);
        at.y += lift;
        at.project(camera);
        if (at.z >= -1 && at.z <= 1 && Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1)
          points.set(name, { x: (1 + at.x) / 2, y: (1 - at.y) / 2 });
      }
      for (const key of ['tool_0','tool_1','tool_2']) put(key, survey.item(key), code === 'C07' ? .55 : code === 'C03' ? .35 : 1.6);
      put('photon', photon, 1.22);
      for (const { actor, height } of heads) {
        if (actor.body.visible) put('spec002:CHAR-' + actor.role.slug, actor.body, height);
      }
      ironPoints.set(host, points);
    }
    const keeper = actors.find(actor => actor.role.cameo);
    const brush = keeper ? cameo.getContext('2d') : null;
    // A single render supplies the room and the open press. Copy before
    // WebGL presents and clears the frame. The camera and pins do not move.
    function paint() {
      renderer.render(scene,camera);
      if (!brush || !keeper?.role.cameo) return;
      const { size, lift } = keeper.role.cameo;
      keeper.body.getWorldPosition(at).project(camera);
      const unit = canvas.width*camera.zoom/1200, side = unit * size;
      const x = (1+at.x)*canvas.width/2 - side/2;
      const y = (1-at.y)*canvas.height/2 - side/2 - lift*unit;
      brush.clearRect(0,0,cameo.width,cameo.height);
      brush.drawImage(canvas,x,y,side,side,0,0,cameo.width,cameo.height);
      cameo.hidden = false;
    }
    const gestures = actors.length ? playResidents(canvas, actors, paint, onLost, signal) : undefined;
    if (gestures) release.push(gestures.dispose);

    const art = mountIronArt(canvas,camera,lens,survey.item('sky'),code,signal,paint,artUnavailable);
    const travel = ironWalk(canvas, walker, scout, survey.item('tailoring'), light, () => {
      paint();
      projectTargets();
      host.dispatchEvent(new Event('iron-travel'));
    }, onLost, signal, code);
    release.push(travel.dispose);
    let last = '';
    return {
      dispose, retryArt: art.retry,
      draw(view: IronView, width: number, height: number) {
        const low = view.mode === 'low';
        const ratio = low ? .72 : Math.min(1.5, doc.defaultView?.devicePixelRatio ?? 1);
        const rendered = !!witness && host.parentElement?.dataset['witness'] === 'ready';
        const key = JSON.stringify([view,width,height,ratio,rendered]);
        if (last === key) return;
        const { mark, flutter } = survey.set(view, false);
        fittings.show(view.switches);
        if (witness) {
          witness.body.visible = !!view.switches['hearing'] && !rendered;
          canvas.dataset['witness'] = witness.body.visible ? 'rig' : rendered ? 'sprite' : 'absent';
        }
        travel.place(mark.position, flutter.position, mark.userData['heading'], -mark.userData['heading'], low, view.walk);
        for (const lamp of light.lights) lamp.visible = !low;
        renderer.setSize(Math.round(width*ratio), Math.round(height*ratio), false);
        canvas.dataset['detail'] = low ? 'low' : 'full';
        survey.frame(width, height);
        art.show(low);
        if (gestures) gestures.show(view);
        else renderer.render(scene,camera);
        projectTargets();
        if (code === 'C03') {
          survey.item('door_2').getWorldPosition(at).project(camera);
          host.parentElement!.style.setProperty('--door-height', (1 - at.y) * 50 + '%');
        }
        last = key;
      },
      // Render the magnifier into the same context. Copy immediately and
      // restore the full shot before the browser presents the next frame.
      inspect(detail: HTMLCanvasElement) {
        const brush = detail.getContext('2d');
        if (!brush || !last || lens === camera) return;
        const aspect = lens.right/lens.top;
        const width = Math.min(canvas.width, Math.floor(canvas.height * aspect));
        const height = Math.round(width / aspect);
        detail.width = width;
        detail.height = height;
        detail.dataset['camera'] = lens.name;
        renderer.setViewport(0,0,width,height);
        renderer.render(scene,lens);
        brush.drawImage(canvas, 0,canvas.height-height,width,height,0,0,width,height);
        renderer.setViewport(0,0,canvas.width,canvas.height);
        renderer.render(scene,camera);
        detail.hidden = false;
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
