// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Walk the actual portal and return from the runestones. Use a fresh guest each time.
import {chromium,firefox,expect} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {deliver} from './play-passage.mjs'
export async function speak({page,dialog,width}) {
  const press=name=>page.getByRole('button',{name,exact:true}).click()
  const choose=(field,value)=>dialog.locator('input[name="'+field+'"][value="'+value+'"]').check()
  const fill=(field,value)=>dialog.locator('input[name="'+field+'"]').fill(value)
  await press('Use')
  await press('Use rune gate')
  await fill('answer','2001:db8::ff00::8329')
  await press('Inscribe this address')
  await expect(dialog).toContainText('Colonel Colon faints')
  await press('Retry this seal')
  for(const answer of ['2001:db8::ff00:42:8329','2001:db8::1:0:0:1','2001:db8:0:1:1:1:1:1']) {
    await fill('answer',answer)
    await press('Inscribe this address')
  }
  await choose('valid','no')
  await press('Test the inscription')
  await choose('equal','yes')
  await press('Compare the reflections')
  await fill('iid',width===320?'200:5EFF:FE00:530A':'0200:5eff:fe00:530a')
  await fill('address','2001:db8:19:0:200:5eff:fe00:530a')
  await press('Raise the final seal')
  await press('File O19')
  await expect(dialog).toContainText('2001:db8:19:0:200:5eff:fe00:530a')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width)
  await page.keyboard.press('Escape')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const folder=process.argv[2]
  for(const engine of [chromium,firefox]) {
    const browser=await engine.launch({headless:true})
    try {
      for(const width of [1280,320]) {
        const page=await browser.newPage({viewport:{width,height:720},serviceWorkers:'block',reducedMotion:'reduce'})
        page.setDefaultTimeout(7000)
        const errors=[]
        page.on('pageerror',e=>errors.push(e.message))
        await page.route(/^https?:/,r=>{errors.push('network');return r.abort()})
        const dialog=page.locator('dialog[open]').last()
        const stage=page.locator('.nq-guest-stage')
        const press=name=>page.getByRole('button',{name,exact:typeof name==='string'}).click()
        const menu=async()=>{await press('Game');await press('Northern portal')}
        const context={page,dialog,width}
        for(const city of [false,true]) {
          const sample=city?'?city':''
          await page.goto(pathToFileURL(folder+'/Try the runestones.html').href+sample)
          await expect(stage).toHaveAttribute('data-room','W19')
          if(!city) await page.screenshot({path:folder+'/W19-'+engine.name()+width+'.png'})
          await speak(context)
          await page.goto(pathToFileURL(folder+'/Through the northern portal.html').href+sample)
          await expect(stage).toHaveAttribute('data-room','W17')
          await menu()
          await expect(dialog.getByRole('button',{name:/^Walk to W19/})).toHaveCount(0)
          await expect(dialog).toContainText('O17')
          await page.keyboard.press('Escape')
          await deliver({...context,bytes:city?1400:1476})
          await menu()
          await press(/^Walk to W19/)
          await expect(stage).toHaveAttribute('data-room','W19')
          await speak(context)
          await menu()
          await expect(dialog).toContainText('Complete · The Gates of Hexadecimal')
          await press(/^Walk to W17/)
          await expect(stage).toHaveAttribute('data-room','W17')
          await menu()
          await expect(dialog).toContainText('Complete · The Labyrinth Beneath the Mountains')
          await press(/^Walk to W19/)
          await expect(stage).toHaveAttribute('data-room','W19')
          await menu()
          await expect(dialog).toContainText('Complete · The Gates of Hexadecimal')
          await page.reload()
          await menu()
          await expect(dialog.getByRole('button',{name:/^Walk to W19/})).toHaveCount(0)
        }
        assert.deepEqual(errors,[])
        await page.close()
        console.log(engine.name(),width,'W19 from both arrivals, both portal walks, revisit and reset')
      }
    } finally {await browser.close()}
  }
}
