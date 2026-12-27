// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {chromium,firefox,expect} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export async function deliver({page,dialog,width,bytes}) {
  const press=name=>page.getByRole('button',{name,exact:true}).click()
  const send=async n=>{
    await dialog.locator('input[name="mtu"]').fill(String(n))
    await press('Send the singing letter')
  }
  await press('Use')
  await press('Use Gregory')
  await send('67')
  await expect(dialog.locator('input[name="mtu"]')).toHaveAttribute('aria-invalid','true')
  await send(1477)
  await expect(dialog.getByRole('button',{name:'File O17 and open W19'})).toHaveCount(0)
  await press('Retry the passage')
  await send(bytes)
  for(const [field,value] of [['heard','exposed'],['need','confidentiality'],['protocol','41']]) {
    await dialog.locator('input[name="'+field+'"][value="'+value+'"]').check()
  }
  await press('Try the northern portal')
  await expect(dialog).toContainText('1476 bytes maximum')
  await expect(dialog).toContainText('1436')
  await press('File O17 and open W19')
  await expect(dialog).toContainText('maximum inner IP MTU 1476')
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
        const url=pathToFileURL(folder+'/Try the Labyrinth.html').href
        const dialog=page.locator('dialog[open]').last()
        for(const city of [false,true]) {
          await page.goto(url+(city?'?city':''))
          await expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room','W17')
          if(!city) await page.screenshot({path:folder+'/W17-'+engine.name()+width+'.png'})
          await deliver({page,dialog,width,bytes:city?1400:1476})
          await page.reload()
          await page.getByRole('button',{name:'Use',exact:true}).click()
          await page.getByRole('button',{name:'Use Gregory',exact:true}).click()
          await expect(dialog.locator('input[name="mtu"]')).toHaveValue('')
        }
        assert.deepEqual(errors,[])
        await page.close()
        console.log(engine.name(),width,'W17 direct and earlier City, retry, two sizes and reset')
      }
    } finally {await browser.close()}
  }
}
