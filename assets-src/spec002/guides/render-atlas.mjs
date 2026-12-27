// Copyright 2026 John Capobianco and Network Quest contributors.
// SPDX-License-Identifier: Apache-2.0
// node assets-src/spec002/guides/render-atlas.mjs FRESH_OUTPUT_DIRECTORY [--combined]
// Never replace a reviewed edition in place. See atlas.md for the workflow.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { chromium } from 'playwright';
import { build } from 'vite';

const folder = 'assets-src/spec002/guides/';
const root = resolve(import.meta.dirname,'../../..');
const combined=process.argv[3]==='--combined';
assert.equal(process.argv.length,combined?4:3,'Specify a new staging directory, optionally followed by --combined.');
const output = resolve(process.argv[2]);
mkdirSync(output);
process.chdir(root);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const file = (path,bytes=readFileSync(path)) => ({path,bytes:bytes.length,sha256:digest(bytes)});
function verify(path,hash) {
  const entry=file(path);
  assert.equal(entry.sha256,hash,'Unregistered bytes in '+path);
  return entry;
}
function stage(path,data) {
  const filename=join(output,path);
  mkdirSync(dirname(filename),{recursive:true});
  writeFileSync(filename,data,{flag:'wx'});
  return file(path,data);
}
const records = new Map();
function source(path) {
  records.set(path,file(path));
  return JSON.parse(readFileSync(path));
}
const inventory=source('assets-src/spec002/asset-manifest.json');
const booked=inventory.additionalRenditions.filter(entry=>entry.batch==='T131');
const world=source('content/spec002/world.json');
const views=source(folder+'atlas-poses.json');
const fields=source(folder+'atlas-key.json');
const rooms=source('assets-src/spec002/images/scene-layers.json');
const shared=source('assets-src/manifest.json').assets;
const witness=source('assets-src/spec002/characters/recursive/hearing.json');
const residents=['01-05','06-12','13-19','20-25'].flatMap(group=>
  source('assets-src/spec002/characters/roster-'+group+'.json').characters);
const instruments=['C01-C03','C04-C06','C07-C09','C10-C12'].flatMap(group=>
  source('assets-src/spec002/props/'+group+'.json').assets);
assert.deepEqual([world.rooms.length,booked.length,rooms.cameras.length,rooms.assets.length,residents.length,instruments.length],
  [12,24,12,36,25,150]);

const surveyFile=join(output,'native.json');
execFileSync('blender',['--background','--factory-startup','--disable-autoexec','-noaudio','-t','2',
  '--python-exit-code','1','--python',folder+'survey-atlas.py','--',surveyFile],{stdio:'inherit'});
const cameras=JSON.parse(readFileSync(surveyFile));
rmSync(surveyFile);

// Compile only the scene entry and its actual imports, entirely in memory.
// A page can request exactly its own registered files. There is no server.
const origin='https://atlas.invalid/';
const result=await build({
  configFile:false,envDir:false,envPrefix:[],publicDir:false,logLevel:'error',
  build:{target:'es2022',write:false,lib:{entry:folder+'atlas-stage.mjs',formats:['es']}},
});
const chunks=[result].flat().flatMap(build=>build.output);
const script=chunks.find(item=>item.type==='chunk' && item.isEntry);
const sheet=chunks.find(item=>item.fileName.endsWith('.css'));
assert(script && sheet);
for (const module of Object.keys(script.modules)) {
  const path=relative(root,module);
  if (/^(src|content)\//.test(path)) records.set(path,file(path));
}
for (const path of ['package-lock.json',...['render-atlas.mjs','survey-atlas.py','atlas-stage.mjs','atlas-enamel.mjs'].map(x=>folder+x)]) {
  records.set(path,file(path));
}
const pageSource='<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="stage.css">'+
  '<style>body{margin:0}main,main>div{position:absolute;inset:0}canvas{display:block}</style></head>'+
  '<body class="nq-city-visit" data-motion="on"><script type="module" src="stage.js"></script></body></html>';
const webp=execFileSync('cwebp',['-version'],{encoding:'utf8'}).trim();
const encode=['-quiet','-q','95','-m','6','-sharp_yuv'];
const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal']});

async function expose(code,pose,pins,paths,boundary) {
  const page=await browser.newPage({viewport:{width:2560,height:1440},deviceScaleFactor:1,
    reducedMotion:'reduce',serviceWorkers:'block'});
  const failures=[], seen=new Set();
  page.on('pageerror',error=>failures.push(error.message));
  try {
    await page.route('**/*',route=>{
      const url=route.request().url();
      if (url===origin) return route.fulfill({contentType:'text/html',body:pageSource});
      if (url===origin+'stage.js') return route.fulfill({contentType:'text/javascript',body:script.code});
      if (url===origin+'stage.css') return route.fulfill({contentType:'text/css',body:sheet.source});
      const path='public/'+url.slice(origin.length);
      if (url.startsWith(origin) && paths.has(path)) {
        seen.add(path);
        return route.fulfill({path});
      }
      failures.push(url);
      return route.abort();
    });
    await page.goto(origin);
    assert.deepEqual(failures,[]);
    const shot=await page.evaluate(args=>window.expose(...args),[code,pose,pins,{...fields[code],boundary}]);
    const png=await page.screenshot({animations:'disabled',omitBackground:true});
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[2560,1440]);
    assert.deepEqual(failures,[]);
    assert.deepEqual(seen,paths);
    return {shot,png};
  } finally { await page.close(); }
}

function passages(roomId,pins) {
  // Only late-city exits have named sockets. Earlier passage buttons
  // belong to the command layer. Exchange p1–p5 are switch ports.
  return [...world.walkEdges,world.door].filter(edge=>[edge.from,edge.to].includes(roomId)).map(edge=>{
    const forward=edge.from===roomId, to=forward?edge.to:edge.from;
    const anchor=roomId.slice(-3)+'_exit_'+to.slice(-3);
    return {name:edge.name,to,requires:forward?edge.requires:undefined,anchor:Object.hasOwn(pins,anchor)?anchor:null};
  });
}

async function render({id:roomId,name,instrument},crossing) {
  const code=roomId.slice(-3);
  const camera=rooms.cameras.find(row=>row.roomId===roomId);
  const pose=views[code];
  const {pins,...native}=cameras[roomId];
  const keys=Object.keys(pins);
  assert.equal(native.name,camera.camera);
  const model=verify(camera.model.path,camera.model.sha256);
  verify(camera.survey.path,camera.survey.sha256);
  const paths=new Set([model.path]);
  function input({assetId,title,source,sourceSha256,export:path,exportSha256}) {
    paths.add(path);
    return {assetId,title,source:verify(source,sourceSha256),model:verify(path,exportSha256)};
  }
  const companions=inventory.shared.filter(row=>['spec001:ASSET-CH01','spec001:ASSET-CH03'].includes(row.assetId))
    .map(row=>{
      const credit=shared.find(a=>a.assetId===row.assetId);
      return input({...row,sourceSha256:credit.sources.find(s=>s.file.path===row.source).file.sha256,
        exportSha256:credit.exports.find(e=>e.file.path===row.export).file.sha256});
    });
  const actors=residents.filter(row=>row.roomId===roomId).map(input);
  const sprite=code==='C11' ? input(witness) : undefined;
  const tools=instruments.filter(row=>row.roomId===roomId);
  const props=tools.map(input);
  const panels=rooms.assets.filter(row=>row.roomId===roomId).map(layer=>{
    const {assetId,title,runtime,original,output}=layer;
    paths.add(output.path);
    return {assetId,title,slot:runtime.slot,original:verify(original.path,original.sha256),
      painting:verify(output.path,output.sha256)};
  });
  const boundary=roomId===world.boundary.roomId?world.boundary:null;
  const {shot,png}=await expose(code,pose,keys,paths,crossing?{...boundary,notice:crossing.sign}:boundary);
  const maxError=Math.max(...keys.map(key=>Math.hypot(...shot.anchors[key].map((v,i)=>v-pins[key][i]))));
  assert(maxError<.01,code+' Blender/GLB projection error '+maxError);
  const cast=[...companions,...actors].map(actor=>{
    const tag=actor.assetId.startsWith('spec002:') ? actor.assetId.slice(-4) :
      actor.assetId.endsWith('01')?'apprentice':'photon';
    const body=shot.bodies[tag];
    assert(body?.pixels && shot.anchors[body.anchor],actor.assetId);
    return {...actor,...body,...(tag==='CH04'?{performance:sprite}:{})};
  });
  assert.equal(cast.length,Object.keys(shot.bodies).length);
  const layers=panels.map(panel=>{
    const visible=shot.layers[panel.slot];
    assert(visible?.pixels,panel.slot);
    return {...panel,...visible};
  });
  assert.equal(layers.length,3);
  assert.equal(Object.keys(shot.props).length,props.length);
  const fittings=props.map((prop,i)=>{
    const tool=tools[i], placement=shot.props[prop.assetId];
    assert.equal(placement.anchor,tool.anchor);
    assert(placement.xy.every((n,k)=>Math.abs(n-tool.plateXY[k]*1280/1200-(k?72:0))<.025),prop.title);
    const conditional=fields[code].hidden?.[prop.assetId.slice(-5)];
    assert.equal(!!placement.pixels,!conditional,prop.title);
    assert.equal(placement.enabled,!conditional,prop.title);
    return {...prop,...placement,conditional};
  });
  const {alt,context,features,stations,ports}=fields[code];
  const landmarks=features.map(tag=>{
    const item=fittings.find(row=>row.assetId.endsWith('-'+tag));
    assert(item?.point,code+' landmark '+tag);
    return {assetId:item.assetId,label:item.title,point:item.point};
  });
  const marks=(labels,kind)=>labels?.map((label,i)=>{
    const anchor=code+'_'+kind+'_'+(kind==='door'?i:'ABC'[i]);
    assert(shot.anchors[anchor],anchor);
    return {label,anchor};
  });
  const exports=[];
  for (const [format,width,height] of [['plate',1280,720],['thumbnail',320,180]]) {
    const path='public/guides/iron-city/'+code+'-'+format+'.webp';
    const entry=booked.find(a=>a.export===path);
    assert(entry && entry.source===camera.source.path && entry.roomId===roomId && entry.derivedFrom[0]===camera.assetId);
    const bytes=execFileSync('cwebp',[...encode,'-resize',String(width),String(height),'-o','-','--','-'],
      {input:png,maxBuffer:8*1024*1024});
    assert.equal(bytes.subarray(8,16).toString(),'WEBPVP8 ',code+' requires an opaque still');
    if (crossing) exports.push({derivedFrom:entry.assetId,
      ...stage(path.replace('guides/','guides/combined/'),bytes),width,height});
    else exports.push({assetId:entry.assetId,kind:entry.kind,derivedFrom:entry.derivedFrom,title:entry.title,
      ...stage(path,bytes),width,height});
  }
  console.log(code,cast.length+' actors',fittings.filter(item=>item.pixels).length+' visible props',exports[0].bytes+' bytes');
  return {roomId,name,instrument,alt,context,pose,
    camera:{...native,assetId:camera.assetId,source:camera.source,model,survey:camera.survey,
      maxAnchorErrorPx:+maxError.toFixed(5),anchors:shot.anchors},
    cast,landmarks,props:fittings,layers,labels:shot.labels,doors:passages(roomId,shot.anchors),
    exchangeDoors:marks(ports,'door'),stations:marks(stations,'station'),observation:shot.observation,
    future:roomId===world.boundary.roomId?world.boundary:undefined,triangles:shot.triangles,exports};
}

try {
  const plates=[];
  for (const room of world.rooms) plates.push(await render(room));
  assert.equal(new Set(plates.flatMap(row=>row.exports.map(entry=>entry.sha256))).size,24);
  const register={
    schemaVersion:1,episodeId:'spec002',task:'T131',requirements:['GUIDE-03','IC-A09'],date:'2026-12-13',
    author:'John Capobianco / Network Quest',credit:'Copyright 2026 John Capobianco and Network Quest contributors.',
    license:'CC-BY-4.0',notices:['LICENSE-ASSETS','THIRD_PARTY_NOTICES.md','docs/evidence/spec002/source-rights.md'],
    changes:'Codex-assisted render of the registered furnished sets and paintings through the game cameras. Twofold sampling without controls. The Exchange port names, Canopy names and Postern boundary are set into their original enamel faces. No new models, generated images or quota credit.',
    origin:'The linked cast, instrument, scenery and sprite records retain the original source terms. Credit the artists, preserve notices and identify changes. No exclusivity is claimed for generated inputs.',
    coordinates:'1280 × 720 top left, 64 px per metre. For a same-camera frame of width w and height h use x*w/1280 and h/2+(y-360)*w/1280. Thumbnails divide both coordinates by four.',
    registration:'anchors come from the live GLB projection checked against Blender. Prop xy is a fitted pivot. Point is a visible sample nearest the bounds centre. Bounds are inclusive. Hidden variants have no sample. A door without a socket is a passage-list action.',
    coverage:'Each pixels count measures RGB channel differences of at least 8 in a 1280 × 720 canvas after removing only that subject. Includes the held sprite, excludes the static lettering and Canopy CSS vignette. The export uses the restored full scene.',
    tools:{node:process.version,browser:browser.version(),renderer:'Three.js r187, Chromium headless, ANGLE Metal',
      input:[2560,1440],webp,encode},
    inputs:[...records.values()].sort((a,b)=>a.path<b.path?-1:1),
    ownerReview:'pending',rooms:plates,
  };
  const reference=stage(folder+'room-plates.json',Buffer.from(JSON.stringify(register,null,2)+'\n'));
  if (combined) {
    // A second exposure uses the same set and camera. The reviewed standalone
    // signs and artwork keep their original files, hashes and decisions.
    const crossing={to:'spec007:W01',sign:'Level 3 routes',
      context:'The Quiet Crown example awaits a local receipt. W01 needs a signed service ruling and a filed handover. IC-E3 seals it.'};
    const room=world.rooms.find(entry=>entry.id===world.boundary.roomId);
    const approved=plates.find(entry=>entry.roomId===room.id);
    const proof=await render(room,crossing);
    for (const field of ['camera','cast','props','layers','doors','pose','landmarks','triangles']) {
      assert.deepEqual(proof[field],approved[field],field);
    }
    const signs=proof.labels.map(({text,rect:[x,y,w,h]})=>({name:text.replaceAll('\n',' '),x:x+w/2,y:y+h/2}));
    const index=stage('src/manual/iron-city/postern-signs.json',Buffer.from(JSON.stringify(signs,null,2)+'\n'));
    const receipt={
      date:'2026-12-26',license:register.license,credit:register.credit,ownerReview:'pending',
      changes:'Combined campaign Postern lettering and two-way route guidance. No new media credit.',
      roomId:room.id,crossing,reference,labels:proof.labels,index,
      inputs:[file(folder+'render-field-sheet.py'),file('assets-src/spec007/guides/render-city-sheet.py'),
        file('content/spec002/world.json'),file('content/spec002/canopy-tree.json'),file('content/spec002/topologies.json')],
      exports:[...proof.exports,{derivedFrom:'spec002:ASSET-GUIDE-two-sided-field-sheet',
        ...file('public/guides/combined/iron-city-field-sheet.pdf')}],
    };
    stage('assets-src/spec007/guides/city-postern.json',Buffer.from(JSON.stringify(receipt,null,2)+'\n'));
  }
} finally { await browser.close(); }
