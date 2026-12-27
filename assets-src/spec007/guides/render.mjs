// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { chromium } from '@playwright/test';
import { build } from 'vite';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const cache = '.local/spec007/T199';
mkdirSync(cache,{recursive:true});
const {output} = await build({configFile:false,envDir:false,envPrefix:[],publicDir:false,logLevel:'error',
  build:{write:false,cssCodeSplit:false,rolldownOptions:{input:'assets-src/spec007/guides/plate.js'}}});
const css = output.find(x=>x.fileName.endsWith('.css')).source;
const js = output.find(x=>x.isEntry);
const inputs = Object.keys(js.modules).filter(path=>path.startsWith(process.cwd()+'/src/')).map(path=>path.slice(process.cwd().length+1)).sort();
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const rows = paths => Object.fromEntries(paths.map(path=>[path,hash(path)]));
const browser = await chromium.launch({headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
const receipt = {browser:browser.version(),renderer:rows([...inputs,'assets-src/spec007/guides/plate.js','assets-src/spec007/guides/render.mjs','package-lock.json']),rooms:{}};
try {
  const page = await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce',serviceWorkers:'block'});
  const files = new Set(), errors = [];
  page.on('pageerror',e=>{ console.error(e.message); errors.push(e.message); });
  await page.route('**/*', route=>{
    const u = new URL(route.request().url());
    if (u.origin !== 'http://127.0.0.1') return route.abort();
    if (u.pathname==='/') return route.fulfill({contentType:'text/html',body:`<!doctype html><style>${css}
      body{margin:0} #plate{position:relative;width:1280px;height:720px;overflow:hidden}
      </style><main class="nq-guest-stage"><section><div id="plate"></div></section></main><script type="module" src="/plate.js"></script>`});
    if(u.pathname==='/plate.js') return route.fulfill({contentType:'text/javascript',body:js.code});
    if(!/^\/assets\/[\w./-]+\.(glb|webp)$/.test(u.pathname)) return route.abort();
    const path = 'public'+u.pathname;
    files.add(path);
    return route.fulfill({path});
  });
  for (let i=1;i<=24;i++) {
    const id = 'W'+String(i).padStart(2,'0');
    files.clear();
    await page.goto('http://127.0.0.1/?'+id);
    try {
      await page.waitForFunction(n=>document.querySelector('#plate canvas') && document.querySelectorAll('img[data-layer]').length===n,id==='W05'?5:4,{timeout:8000});
    } catch(e) { console.log(id, await page.locator('body').innerText()); throw e; }
    const assemblies = await page.evaluate(async()=>{
      await Promise.all([...document.images].map(image=>image.decode()));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const canvas = document.querySelector('#plate canvas');
      if(canvas.width!==1280 || canvas.height!==720) throw Error('Bad canvas '+canvas.width+'x'+canvas.height);
      return canvas.dataset.assemblies?.split(' ') ?? [];
    });
    assert.deepEqual(errors,[]);
    const model = 'public/assets/spec007/rooms/'+id+'/room.glb';
    assert(files.has(model) && files.has('public/assets/models/CH01.glb') && files.has('public/assets/models/CH03.glb'));
    for(const layer of ['distance','middle','near']) assert(files.has('public/assets/spec007/images/layers/'+id+'-'+layer+'.webp'));
    if(!['W05','W21'].includes(id)) assert(assemblies.length>0);
    const png = cache+'/'+id+'.png';
    await page.locator('#plate').screenshot({path:png});
    const exports = [];
    for (const [name,w,h] of [['plate',1280,720],['thumbnail',320,180]]) {
      const path = 'public/guides/wilderness/'+id+'-'+name+'.webp';
      execFileSync('cwebp',['-quiet','-q','90','-m','6','-resize',String(w),String(h),png,'-o',path]);
      const info = execFileSync('webpinfo',[path],{encoding:'utf8'});
      assert(info.includes('Width: '+w) && info.includes('Height: '+h));
      exports.push(path);
    }
    receipt.rooms[id]={assemblies,source:rows(['assets-src/spec007/rooms/'+id+'/room.blend',...Array.from(files).sort()]),exports:rows(exports)};
    console.log(id, assemblies.length, files.size);
  }
  writeFileSync('assets-src/spec007/guides/plates.json',JSON.stringify(receipt,null,2)+'\n');
} finally { await browser.close(); }
