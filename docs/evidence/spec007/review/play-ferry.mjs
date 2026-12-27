// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Test the cove in isolation or on the Postern walk.
import {chromium,firefox,expect} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export async function cross({page,dialog,width}) {
  const press=name=>page.getByRole('button',{name,exact:true}).click()
  const choose=(name,value)=>dialog.locator('input[name="'+name+'"][value="'+value+'"]').check()
  const send=async source=>{
    await choose('source',source)
    await press('Send the Echo')
  }
  const cards=async(...options)=>{
    for(const [i,v] of options.entries()) await choose('card'+i,v)
    await press('Check the labels')
  }
  await press('Use')
  await press('Use Effie’s ferry')
  await choose('result','drop')
  await press('Launch the ferry')
  await expect(dialog).toContainText('Type 1 Code 2')
  await send('2001:db8:20:3::e1')
  await expect(dialog).toContainText('no return route')
  await press('Retry this check')
  const routed=width===320?'2001:db8:20:1::e1':'2001:db8:20:1::e2'
  const site=width===320?'fd4b:7e23:91ac:1::e2':'fd4b:7e23:91ac:1::e1'
  await send(routed)
  await expect(dialog).toContainText('Hop Limit 63')
  await send('fe80::e1')
  await expect(dialog).toContainText('Hop Limit 64')
  await send(site)
  await cards('documentation','local','private')
  await cards('undefined','broadcast','routers')
  await expect(dialog).toContainText('IPv6 has no broadcast')
  await press('Retry this check')
  await cards('undefined','nodes','routers')
  await cards('loopback','unspecified','tower-b')
  await expect(dialog).toContainText('Three round trips')
  await press('File O20')
  for(const text of ['O20 verified',routed,site]) await expect(dialog).toContainText(text)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=width)
  await page.keyboard.press('Escape')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const out=process.argv[2]
  for(const engine of [chromium,firefox]) {
    const browser=await engine.launch({headless:true})
    try {
      for(const width of [1280,320]) {
        const page=await browser.newPage({viewport:{width,height:720},reducedMotion:'reduce',serviceWorkers:'block'})
        const errors=[]
        page.setDefaultTimeout(7000)
        page.on('pageerror',e=>errors.push(e.message))
        await page.route(/^https?:/,r=>{errors.push('network');return r.abort()})
        const dialog=page.locator('dialog[open]').last()
        const stage=page.locator('.nq-guest-stage')
        for(const query of ['','?city']) {
          await page.goto(pathToFileURL(out+'/Try the ferry.html').href+query)
          await expect(stage).toHaveAttribute('data-room','W20')
          if(!query) await page.screenshot({path:out+'/W20-'+engine.name()+width+'.png'})
          await cross({page,dialog,width})
          const report=await page.evaluate(()=>window.report())
          assert.ok(report.core&&report.passage)
          assert.equal(report.rows.length,1)
          assert.equal(report.rows[0].attempt,3)
          await page.reload()
          await expect(stage).toHaveAttribute('data-room','W20')
          assert.equal((await page.evaluate(()=>window.report())).rows.length,0)
        }
        assert.deepEqual(errors,[])
        await page.close()
        console.log(engine.name(),width,'W20 both arrivals, retries and reset')
      }
    } finally {await browser.close()}
  }
}
