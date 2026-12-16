// Copyright 2026 John Capobianco and Network Quest contributors.
// SPDX-License-Identifier: Apache-2.0
// Authoring entry only. Draw with the game adapters, including the Hall
// player's real held exposure and the Canopy's camera vignette.
import { enamel } from './atlas-enamel.mjs';
import { PropertyBinding, Scene, Vector3 } from 'three';
import { openIronScene } from '../../../src/ui/iron-scene';
import { openCanopy } from '../../../src/ui/canopy-scene';
import { readCanopy } from '../../../src/state/canopy-reading';
import { mountWitness } from '../../../src/presentation/iron-city-scenes';
import '../../../src/ui/canopy-scene.css';

const W = 1280, H = 720;
const round = n => Math.round(n * 1000) / 1000;
const xy = v => [round((1 + v.x) * W/2), round((1 - v.y) * H/2)];

function survey({ scene, camera, renderer }, code, pins, sprite) {
  if (camera.name !== code + '_camera' || !camera.isOrthographicCamera ||
      camera.right !== 10 || camera.top !== 5.625) throw Error('Wrong survey for ' + code);
  const find = name => {
    const obj = scene.getObjectByName(PropertyBinding.sanitizeNodeName(name));
    if (!obj) throw Error('Missing ' + name);
    return obj;
  };
  const point = node => xy(node.getWorldPosition(new Vector3()).project(camera));
  const anchors = Object.fromEntries(pins.map(name=>[name,point(find(name))]));
  const poses = renderer.domElement.dataset;
  const shot = document.createElement('canvas');
  shot.width = W; shot.height = H;
  const ctx = shot.getContext('2d',{willReadFrequently:true});
  const rect = sprite?.getBoundingClientRect();
  const crop = rect && [rect.x,rect.y,rect.width,rect.height].map(n => round(n/2));
  // Coverage is measured on a private copy before the edge vignette, with
  // the real witness layer on top. This never supplies pixels to the plates.
  function read(omitSheet = false) {
    renderer.render(scene,camera);
    ctx.clearRect(0,0,W,H);
    ctx.drawImage(renderer.domElement,0,0,W,H);
    if (sprite && !omitSheet) ctx.drawImage(sprite,...crop);
    return ctx.getImageData(0,0,W,H).data;
  }
  const complete = read();
  for (let i=3; i<complete.length; i+=4) {
    if (complete[i] !== 255) throw Error(code + ' uncovered pixel ' + Math.floor(i/4));
  }
  function coverage(...names) {
    const nodes = names.map(find);
    const visible = nodes.map(node=>node.visible);
    for (const node of nodes) node.visible = false;
    const sample = read(nodes.length === 0);
    nodes.forEach((node,index)=>node.visible=visible[index]);
    let pixels=0, left=W, top=H, right=-1, bottom=-1;
    for (let i=0; i<complete.length; i+=4) {
      if (Math.abs(complete[i] - sample[i]) < 8 && Math.abs(complete[i+1] - sample[i+1]) < 8 &&
          Math.abs(complete[i+2] - sample[i+2]) < 8) continue;
      const x = i/4 % W, y = Math.floor(i/(4*W));
      left=Math.min(x,left); top=Math.min(y,top);
      right=Math.max(x,right); bottom=Math.max(y,bottom);
      pixels++;
    }
    if (!pixels) return {pixels, bounds:null, point:null};
    // A label leader should terminate on the model, even for an open
    // hoop whose origin or bounding-box centre falls in empty space.
    let distance=Infinity, point;
    for (let y=top; y<=bottom; y++) for (let x=left; x<=right; x++) {
      const d=(2*x-left-right)**2+(2*y-top-bottom)**2;
      if (d>=distance) continue;
      const i=(y*W+x)*4;
      if (Math.abs(complete[i] - sample[i]) >= 8 || Math.abs(complete[i+1] - sample[i+1]) >= 8 ||
          Math.abs(complete[i+2] - sample[i+2]) >= 8) {
        distance=d;
        point=[x,y];
      }
    }
    return { pixels, bounds:[left,top,right,bottom], point };
  }
  const bodies = {};
  const stage = (tag, anchor, pose, ...parts) => {
    bodies[tag] = {anchor,pose,...coverage(...parts)};
  };
  stage('apprentice',code+'_walk_entry','Stand','CH01_ROOT',code+'_tailoring');
  stage('photon',code+'_photon_entry','Hover','CH03_ROOT');
  if (code === 'C09') stage('CH03','C09_tree',poses.pose,'C09_arboreal');
  else poses.cast.split(' ').forEach((tag,index) => {
    const anchor=code+'_'+tag;
    if (tag==='CH04') {
      if (poses.witness!=='sprite' || find(tag+'_body').visible || sprite?.dataset.frame!=='19') {
        throw Error('Missing or doubled Hall witness');
      }
      stage(tag,anchor,'Held exposure 19');
      bodies[tag].frame = 19;
      bodies[tag].rect = crop;
    } else {
      if (!find(tag+'_body').visible) throw Error('Hidden resident ' + tag);
      stage(tag,anchor,poses.pose.split(' ')[index],tag+'_body');
    }
  });
  const props = {}, layers = {};
  const subjects = [];
  scene.traverse(node => {
    if (/^PR\d{3}_prop$/.test(node.name) || node.name.startsWith(code+'_paint_')) subjects.push(node);
  });
  for (const node of subjects) {
    const contribution = coverage(node.name);
    if (node.name.startsWith('PR')) {
      props[node.userData.assetId] = {
        anchor:node.userData.anchor, xy:point(node), enabled:node.visible, ...contribution,
      };
    } else {
      layers[node.name] = {
        centre:point(node), spanPx:[round(node.scale.x*64),round(node.scale.y*64)],
        depthM:-node.position.z, ...contribution,
      };
    }
  }
  if (read().some((value,i)=>value!==complete[i])) throw Error('The clean repeat moved in ' + code);
  return { anchors, bodies, props, layers, triangles:renderer.info.render.triangles };
}

window.expose = async (code, pose, pins, names) => {
  const controller = new AbortController();
  const failure = reason => { throw Error('Missing ' + reason + ' in ' + code); };
  const tree = code === 'C09';
  const stage=document.createElement('main'), host=document.createElement('div');
  stage.className = tree ? 'canopy-stage' : 'city-street';
  stage.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  host.className = tree ? 'canopy-scenery' : 'city-print';
  document.body.append(stage);
  stage.append(host);
  // One private document per plate. Observe only the scene actually drawn.
  let shot;
  Scene.prototype.onAfterRender = (renderer,scene,camera) => { shot={renderer,scene,camera}; };
  const lost = () => failure('WebGL context');
  const adapter = tree
    ? await openCanopy(host,controller.signal,lost,{blocked:false,suffix:'',failed:()=>failure('sky')})
    : await openIronScene(host,code,controller.signal,lost,document.createElement('canvas'),
        failed=>{ if (failed) failure('sky'); });
  host.dataset.model = 'ready';
  const draw = () => {
    if (tree) adapter.draw(readCanopy(pose.exercise,pose.step,pose.attempt),null,innerWidth,innerHeight,false,pose.pin);
    else adapter.draw(pose,innerWidth,innerHeight);
  };
  draw();
  if (code==='C11') {
    const witness=mountWitness(host,document.createElement('button'),draw);
    witness.draw(pose.mode);
  }
  const canvas = host.querySelector('canvas[data-camera]');
  const start=performance.now();
  while (canvas.dataset.art!=='ready' || canvas.dataset.rig!=='still' ||
      (code==='C11' && !host.querySelector('.hall-performance[data-frame="19"]'))) {
    if (performance.now()-start>13000) failure('full-detail presentation');
    await new Promise(requestAnimationFrame);
  }
  if (canvas.dataset.detail!=='full' || canvas.width!==2*W || canvas.height!==2*H) failure('twofold sampling');
  const result=survey(shot,code,pins,host.querySelector('canvas.hall-performance'));
  if (tree) {
    const reading=readCanopy(pose.exercise,pose.step,pose.attempt);
    result.observation={
      vid:reading.vid, revision:reading.revision, confirmed:reading.confirmed,
      ends:reading.leaves.map(({id,name,peerId,spanId,up,end})=>({
        id,name,peerId,spanId,up,role:end.role,state:end.state,eligible:end.ordinaryDataEligible,
        anchor:'C09_leaf_'+id,
      })),
    };
  }
  result.labels=enamel(stage,code,result,names);
  const rect=canvas.getBoundingClientRect();
  if (rect.left || rect.top || rect.width!==2*W || rect.height!==2*H) failure('edge-to-edge layout');
  return result;
};
