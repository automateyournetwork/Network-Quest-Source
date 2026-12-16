// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Use the real shared controls. Inspect the preview/commit boundary without
// persistence or a media device. The production city rehearsal uses real PATCHes.
import { createServer } from 'vite';
import { chromium, firefox, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const server = await createServer({
  configFile:'vite.config.ts', envDir:false, appType:'custom', logLevel:'error',
  server:{ host:'127.0.0.1', port:0, hmr:false },
});
server.middlewares.use('/ranges', (_, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(`<!doctype html><html lang="en"><title>Sound and reading</title>
    <main class="nq-game"></main>
    <script type="module">
      import {createPresentationControls} from './src/ui/settings.ts';
      const events = [], root = document.querySelector('main');
      const prefs = {musicVolume:.3175, effectsVolume:.3175, voiceVolume:.3175, textScale:1.3175,
                     captions:true, reducedMotion:'on'};
      const ctrl = createPresentationControls(document,{
        preview(patch){events.push(['preview', patch])},
        change(patch){events.push(['change', patch]);Object.assign(prefs,patch)},
        reload(){throw Error('unexpected reload')}
      });
      window.paint = (state={})=>ctrl.render(root,prefs,'',{authenticated:true,busy:false,reviewRequired:false,...state});
      window.take = ()=>events.splice(0);
      window.paint();
    </script></html>`);
});

const summary = [];
try {
  await server.listen();
  const url='http://127.0.0.1:'+server.httpServer.address().port+server.config.base+'ranges';
  for(const [engine,mute] of [[chromium,{args:['--mute-audio']}],
    [firefox,{firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}}]]){
    const browser=await engine.launch({headless:true,...mute});
    try{
      const page=await browser.newPage({reducedMotion:'reduce'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(url);
      for(const [name,key] of [['Music volume','musicVolume'],['Effects volume','effectsVolume'],
        ['Voice volume','voiceVolume'],['Text size','textScale']]){
        const slider=page.getByRole('slider',{name});
        const min=key==='textScale'?1:0;
        const at=x=>Number((min+x).toFixed(4));
        const take=()=>page.evaluate(()=>window.take());
        const check=async(value,changed)=>{
          const target=at(value);
          await expect(slider).toHaveValue(String(target));
          await expect(slider).toHaveAttribute('aria-valuetext',Math.round(target*100)+'%');
          expect(await take()).toEqual(changed?[['preview',{[key]:target}],['change',{[key]:target}]]:[]);
        };
        const step=async(button,x,changed=true)=>{
          await slider.press(button);
          await check(x,changed);
          await expect(slider).toBeFocused();
        };
        await expect(slider).toHaveAttribute('step','any');
        await check(.3175,false);
        for(const [button,x] of [['ArrowLeft',.3075],['ArrowUp',.3175],['PageDown',.2175],
          ['ArrowRight',.2275],['PageUp',.3275],['ArrowDown',.3175],['Home',0]])await step(button,x);
        await step('ArrowDown',0,false);
        await step('PageDown',0,false);
        await step('ArrowUp',.01);
        await step('PageDown',0);
        await step('End',1);
        await step('PageUp',1,false);
        await step('ArrowRight',1,false);
        await step('ArrowLeft',.99);
        await step('PageUp',1);
        await slider.fill(String(at(.3175)));
        await check(.3175,true);
        await slider.focus();
        for(const modifier of ['altKey','ctrlKey','metaKey','shiftKey','isComposing']){
          const untouched=await slider.evaluate((el,m)=>el.dispatchEvent(new KeyboardEvent('keydown',
            {bubbles:true,cancelable:true,key:'ArrowDown',[m]:true})),modifier);
          expect(untouched).toBe(true);
          await check(.3175,false);
        }
        for(const state of [{busy:true},{reviewRequired:true}]){
          await page.evaluate(s=>window.paint(s),state);
          await expect(slider).toHaveAttribute('aria-disabled','true');
          await expect(slider).toBeFocused();
          await page.keyboard.press('ArrowRight');
          await page.keyboard.press('PageDown');
          await check(.3175,false);
          const others=page.locator('input[type=range]:disabled');
          await expect(others).toHaveCount(3);
          await others.first().dispatchEvent('keydown',{key:'ArrowLeft'});
          expect(await take()).toEqual([]);
          await page.evaluate(()=>window.paint());
          await check(.3175,false);
        }
        await step('ArrowUp',.3275);
        summary.push({engine:engine.name(),version:browser.version(),name,start:at(.3175),final:at(.3275),
          exactPreviewAndChange:true,limits:true,nativeHomeEnd:true,locked:true,modifiers:true});
      }
      expect(errors).toEqual([]);
    }finally{await browser.close()}
  }
}finally{await server.close()}
if(process.env.NQ_RANGE_REPORT)writeFileSync(process.env.NQ_RANGE_REPORT,JSON.stringify(summary,null,2)+'\n');
console.log('Verified all four presentation sliders in muted Chromium and Firefox.');
