// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {chromium,firefox,expect} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export async function ride({page,stage,dialog,press,back,width,engine,test,essentials=false}) {
  await expect(stage).toHaveAttribute('data-room','W18')
  await expect(stage).toContainText('Push, Swap, Pop')
  await page.screenshot({path:test+'/train-'+engine.name()+width+'.png'})
  await press('Use')
  await press('Use Montgomery')
  const check=(name,value)=>dialog.locator('input[name="'+name+'"][value="'+value+'"]').check()
  const blueFirst=engine===firefox
  const order=blueFirst?'BLUE':'RED'
  const answers={order,uniqueBy:'RD',importBy:'RT',switchBy:'top-label',steps:'path',
    afterPhp:'service-only',wireOverhead:'50',minimumIpMtu:'1550',ipEnvelope:'inner-frame'}
  const submit=async (red,blue)=>{
    for(const n of red) await check('RED','64496:'+n)
    for(const n of blue) await check('BLUE','64496:'+n)
    for(const [k,v] of Object.entries(answers)) await check(k,v)
    await press('Run the Express')
  }
  await submit([102],[112])
  await expect(dialog).toContainText('foreign route')
  await expect(stage).not.toContainText('O18 verified')
  await press('Retry the Express')
  await expect(dialog).toContainText('Attempt 1 · stale')
  await submit(width===320?[111]:[101,111],width===390?[102,112]:[112])
  await expect(dialog).toContainText('E-red')
  await expect(dialog).toContainText('E-blue')
  await expect(dialog).toContainText('1514 + 8 + 8 + 20')
  await press('File O18')
  await expect(dialog).toContainText('O18 verified')
  await back()
  await expect(stage).toContainText('O18 verified')
  if(essentials){
    await expect(stage).not.toContainText('X4 verified')
    return
  }
  const routed=width===390 || width===1280 && blueFirst
  const visit=(width===320)!==blueFirst
  await press('Use Veronica')
  await press(visit?'Visit W15':'Borrow at W18')
  await press(routed?'Compare routing':'Compare the bridge')
  await expect(dialog).toContainText(visit?'W15 · Ministry':'W18 · Loan')
  await check('intervention',routed?'vrf':width===1280?'west':'east')
  await press('Test the repair')
  await expect(dialog.getByRole('button',{name:'File X4'})).toHaveCount(0)
  for(const item of routed?['tenant','overlay','client','path']:['overlay','path']) {
    await press('Read '+item)
  }
  await press('File X4')
  await expect(dialog).toContainText('X4 verified')
  await expect(dialog).toContainText(routed?'A receives the RED reply':'A receives the bridge reply')
  await back()
  await expect(stage).toContainText('X4 verified')
}

export async function returnToTrain({stage,dialog,press,back,essentials=false}) {
  await expect(stage).toContainText('O18 verified')
  if(essentials) await expect(stage).not.toContainText('X4 verified')
  else await expect(stage).toContainText('X4 verified')
  await press('Use')
  await press('Use Montgomery')
  await expect(dialog).toContainText('Retained report')
  await expect(dialog).toContainText('64496:111')
  await expect(dialog).toContainText('64496:112')
  await back()
}

if(import.meta.main) {
  const test=process.argv[2]
  const local=pathToFileURL(test+'/Try the train.html').href
  for(const engine of [chromium,firefox]) {
    const browser=await engine.launch({headless:true})
    try {
      for(const [width,height] of [[1280,720],[390,844],[320,640]]) {
        const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'})
        const errors=[]
        page.on('pageerror',e=>errors.push(e.message))
        await page.route(/^https?:/,r=>{errors.push('network');return r.abort()})
        page.setDefaultTimeout(6000)
        const press=name=>page.getByRole('button',{name,exact:true}).click()
        const stage=page.locator('.nq-guest-stage'),dialog=page.locator('dialog[open]').last()
        const back=()=>page.keyboard.press('Escape')
        const context={page,stage,dialog,press,back,width,engine,test}
        await page.goto(local+(width===390?'?city':''))
        const before=await page.evaluate(()=>window.report())
        assert.equal(before.rows.length,0)
        await ride(context)
        const saved=await page.evaluate(()=>window.report())
        assert.equal(saved.open,false)
        assert.equal(saved.installs,before.installs+2)
        assert.deepEqual(saved.rows.map(r=>r.id),[saved.core,saved.ticket])
        assert.deepEqual(saved.rows[0].fields.arrivals,engine===firefox?['BLUE','RED']:['RED','BLUE'])
        await page.evaluate(()=>window.revisit())
        await returnToTrain(context)
        assert.deepEqual(await page.evaluate(()=>window.report()),saved)
        await page.reload()
        assert.equal((await page.evaluate(()=>window.report())).rows.length,0)
        assert.deepEqual(errors,[])
        await page.close()
        console.log(engine.name(),width,'train, ticket, retained targets and reset')
      }
    } finally {await browser.close()}
  }
}
