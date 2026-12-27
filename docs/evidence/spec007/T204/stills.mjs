// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Draws the three bench pictures from the accepted T185 models with the game's
// three.js in a blank muted page, then numbers the fields as the page lists them.
//   node docs/evidence/spec007/T204/stills.mjs FOLDER [--check]
// --check compares the result with public/guides/wilderness/bench.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'vite';
import { benches, fieldsOf } from '../../../../src/manual/wilderness/bench-fields.ts';

const folder = process.argv[2], home = 'public/guides/wilderness/bench/';
mkdirSync(folder, { recursive: true });
const pin = path => { const data = readFileSync(path); return { path, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') }; };
const deg = Math.PI / 180;
// Each view: where it goes, what the camera frames (nodes, or the whole model),
// how the part is turned and which fields are numbered on which side. A line
// ends in the middle of a field, or as far down as aim says to clear a stud.
const views = {
  ipv4: [960, 1140, [...[[1, 2, 3, 4, 5], [6, 7, 8], [9, 10, 11], [12], [13]].map((above, i) =>
    ({ at: [i % 2 * 480, Math.floor(i / 2) * 380, 480, 380], pad: [22, 96, 22, 14], frame: ['W24_ipv4_barrel'], angle: -i * 72 * deg, above })),
    { at: [480, 760, 480, 380], pad: [22, 96, 22, 14], frame: ['W24_ipv4_barrel'], yaw: 1, above: [14] }]],
  ipv6: [960, 1140, [{ at: [0, 0, 960, 520], pad: [30, 24, 30, 20] },
    { at: [0, 520, 480, 620], pad: [84, 90, 84, 30], frame: 'W24_ipv6_base', above: [1, 2, 3], left: [4, 5, 7], right: [6, 8] },
    { at: [480, 520, 480, 620], pad: [72, 30, 72, 110], frame: ['W24_ipv6_hop_by_hop', 'W24_ipv6_destination_options'], below: [9, 10, 11, 12, 13, 14] }]],
  mpls: [960, 700, [{ at: [0, 0, 480, 700], pad: [40, 110, 40, 110], above: [2, 3, 4], below: [6, 7, 8], aim: { 3: .1, 7: .68 } },
    { at: [480, 0, 480, 700], pad: [40, 110, 40, 110], angle: 151.9 * deg, above: [1], below: [5] }]],
};
const source = `import {Box3,OrthographicCamera,Scene,Vector3,WebGLRenderer,WebGLRenderTarget,MeshBasicMaterial,Color} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const renderer=new WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}); renderer.setClearColor(0,0);
window.sheet=async({bytes,width,height,views,fields,turn})=>{
  const model=(await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')).scene, scene=new Scene(); scene.add(model);
  const page=document.createElement('canvas'); page.width=width; page.height=height; const ink=page.getContext('2d');
  const paper=ink.createLinearGradient(0,0,0,height); paper.addColorStop(0,'#cdbf9d'); paper.addColorStop(1,'#b3a481'); ink.fillStyle=paper; ink.fillRect(0,0,width,height);
  const spots=[];
  for(const {at:[x,y,w,h],pad:[pl,pt,pr,pb],frame,angle=0,yaw=0,left=[],right=[],above=[],below=[],aim={}} of views){
    if(turn) model.getObjectByName(turn.node).rotation[turn.axis]=angle;
    model.updateMatrixWorld(true);
    const camera=new OrthographicCamera(-1,1,1,-1,.01,40); camera.rotation.set(-.4115,yaw,0,'YXZ');
    const c=new Box3().setFromObject(model,true).getCenter(new Vector3()); camera.position.set(0,0,10).applyQuaternion(camera.quaternion).add(c); camera.updateMatrixWorld();
    const box=new Box3(),p=new Vector3();
    for(const root of frame?[frame].flat().map(n=>model.getObjectByName(n)):[model]) root.traverse(n=>{ if(!n.isMesh)return; const v=n.geometry.attributes.position;
      for(let i=0;i<v.count;i++) box.expandByPoint(p.fromBufferAttribute(v,i).applyMatrix4(n.matrixWorld).applyMatrix4(camera.matrixWorldInverse)); });
    const size=box.getSize(new Vector3()),scale=Math.min((w-pl-pr)/size.x,(h-pt-pb)/size.y),mid=box.getCenter(new Vector3());
    const cx=pl+(w-pl-pr)/2,cy=pt+(h-pt-pb)/2;
    camera.left=mid.x-cx/scale; camera.right=mid.x+(w-cx)/scale; camera.top=mid.y+cy/scale; camera.bottom=mid.y-(h-cy)/scale; camera.updateProjectionMatrix();
    renderer.setPixelRatio(1); renderer.setSize(w*2,h*2,false); renderer.render(scene,camera);
    ink.drawImage(renderer.domElement,x,y,w,h);
    // The middle of what can be seen of each numbered field.
    const target=new WebGLRenderTarget(w,h),black=new MeshBasicMaterial({color:0,side:2}),white=new MeshBasicMaterial({color:0xffffff,side:2}),paint=new Map();
    const find=n=>{ const chosen=model.getObjectByName(fields[n-1]); model.traverse(o=>{ if(o.isMesh){ if(!paint.has(o))paint.set(o,o.material); o.material=o===chosen?white:black; } });
      renderer.setRenderTarget(target); renderer.render(scene,camera); const px=new Uint8Array(w*h*4); renderer.readRenderTargetPixels(target,0,0,w,h,px); renderer.setRenderTarget(null);
      const seen=[]; for(let i=0;i<px.length;i+=4) if(px[i]>127) seen.push([i/4%w,h-1-Math.floor(i/4/w)]);
      const mean=k=>seen.reduce((sum,s)=>sum+s[k],0)/seen.length,mx=mean(0); let my=mean(1);
      if(aim[n]){ const down=seen.map(s=>s[1]),top=Math.min(...down); my=top+(Math.max(...down)-top)*aim[n]; }
      const best=seen.reduce((a,b)=>(b[0]-mx)**2+(b[1]-my)**2<(a[0]-mx)**2+(a[1]-my)**2?b:a,seen[0]);
      return {n,pixels:seen.length,x:x+best[0],y:y+best[1]}; };
    const r=27;
    const place=(ids,line,key)=>{ const found=ids.map(find).sort((a,b)=>a[key]-b[key]); const lo=(key==='x'?x:y)+r+8,hi=(key==='x'?x+w:y+h)-r-8,gap=2*r+8;
      const spot=found.map(f=>f[key]); for(let pass=0;pass<200;pass++){ for(let i=1;i<spot.length;i++){ const d=gap-(spot[i]-spot[i-1]); if(d>0){spot[i]+=d/2;spot[i-1]-=d/2;} } for(let i=0;i<spot.length;i++) spot[i]=Math.min(hi-(spot.length-1-i)*gap,Math.max(lo+i*gap,spot[i])); }
      found.forEach((f,i)=>spots.push({...f,bx:key==='x'?spot[i]:line,by:key==='x'?line:spot[i]})); };
    place(above,y+r+8,'x'); place(below,y+h-r-8,'x'); place(left,x+r+8,'y'); place(right,x+w-r-8,'y');
    model.traverse(o=>{ if(paint.has(o)) o.material=paint.get(o); }); target.dispose();
  }
  ink.fillStyle='#fff6df'; for(const {at:[x,y,w,h]} of views){ if(x+w<width) ink.fillRect(x+w-2,y,4,h); if(y+h<height) ink.fillRect(x,y+h-2,w,4); }
  const r=27;
  for(const [color,wide] of [['#fff6df',7],['#1c2630',3]]) for(const s of spots){ ink.strokeStyle=ink.fillStyle=color; ink.lineWidth=wide; ink.beginPath(); ink.moveTo(s.bx,s.by); ink.lineTo(s.x,s.y); ink.stroke(); ink.beginPath(); ink.arc(s.x,s.y,wide===7?8:5.5,0,7); ink.fill(); }
  ink.font='700 34px Avenir Next, Arial, sans-serif'; ink.textAlign='center'; ink.textBaseline='middle';
  for(const s of spots){ ink.fillStyle='#fff6df'; ink.beginPath(); ink.arc(s.bx,s.by,r,0,7); ink.fill(); ink.fillStyle='#1c2630'; ink.beginPath(); ink.arc(s.bx,s.by,r-4,0,7); ink.fill(); ink.fillStyle='#fff6df'; ink.fillText(s.n,s.bx,s.by+2); }
  return {png:page.toDataURL('image/png').split(',')[1],spots};
};`;
const entry = resolve('docs/evidence/spec007/T204/virtual-stills.js');
const made = await build({ configFile: false, logLevel: 'error', publicDir: false, plugins: [{ name: 'virtual', resolveId: id => id === entry ? id : null, load: id => id === entry ? source : null }],
  build: { write: false, lib: { entry, formats: ['iife'], name: 'stills' } } });
const code = [made].flat()[0].output.find(file => file.type === 'chunk').code;
const browser = await chromium.launch({ args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const options = ['-quiet', '-q', '90', '-m', '6', '-sharp_yuv', '-metadata', 'none'], stills = [];
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.abort());
  await page.setContent('<!doctype html>');
  await page.addScriptTag({ content: code });
  for (const model of benches) {
    const [width, height, list] = views[model.id], fields = fieldsOf(model), glb = home + model.file + '.glb';
    const { png, spots } = await page.evaluate(job => window.sheet(job), { bytes: [...readFileSync(glb)], width, height, views: list,
      fields: fields.map(field => field.node), turn: model.turn.node === null ? null : model.turn });
    // Every field is numbered once, at a place where it can be seen.
    assert.deepEqual(spots.map(spot => spot.n).sort((a, b) => a - b), fields.map((_, i) => i + 1));
    assert.ok(spots.every(spot => spot.pixels > 150), JSON.stringify(spots));
    const name = model.file + '.webp', file = join(folder, name);
    const sheet = join(folder, model.file + '.png');
    writeFileSync(sheet, Buffer.from(png, 'base64'));
    execFileSync('cwebp', [...options, sheet, '-o', file]);
    if (process.argv.includes('--check')) assert.ok(readFileSync(file).equals(readFileSync(home + name)), name + ' differs');
    stills.push({ id: 'spec007:STILL-' + model.file, model: pin(glb), still: { ...pin(file), path: home + name, width, height }, fields: spots.length });
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
writeFileSync(join(folder, 'stills.json'), JSON.stringify({
  credit: 'Network Quest — John Capobianco and contributors, 2026. Modeling and code assistance by Claude.', license: 'CC-BY-4.0', scripts: 'Apache-2.0',
  source: pin('assets-src/spec007/props/W24/props.blend'), method: 'Rendered from the accepted T185 models with three.js and numbered on a canvas. No image generator.',
  chromium: browser.version(), encoder: execFileSync('cwebp', ['-version'], { encoding: 'utf8' }).split('\n')[0], options, stills }, null, 1) + '\n');
console.log(stills.map(({ still }) => still.path + ' ' + still.bytes + ' ' + still.sha256).join('\n'));
