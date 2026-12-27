// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {chromium,firefox,expect} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

async function open({stage,press}) {
  await expect(stage).toHaveAttribute('data-room','W22')
  await press('Use')
  await press('Use Osprey’s globe')
}
const identity=width=>width===320?'0.0.0.1':width===390?'203.0.113.254':'192.0.2.23'
export async function recalculate(context) {
  const {page,engine,test,dialog,press,choose,back,width,signingChoice,stage}=context
  await expect(stage).toHaveAttribute('data-room','W22')
  await expect(stage).toContainText('The Great Recalculation')
  if(signingChoice) await page.screenshot({path:test+'/citadel-'+engine.name()+width+'.png'})
  await open(context)
  if(!signingChoice) {
    await expect(dialog).toContainText('W09')
    await expect(dialog.getByRole('radio')).toHaveCount(0)
    await back()
    await expect(stage).not.toContainText('O22 verified')
    return
  }
  await choose('defaultPort','Gi0/1')
  await choose('specificPort','Gi0/2')
  await press('Test both routes')
  await dialog.getByRole('textbox').fill(identity(width))
  await choose('source','fe80::a')
  await press('Form the adjacency')
  await expect(dialog).toContainText('Full')
  if(signingChoice==='DUAL') {
    await choose('backup','Y')
    await choose('reason','reported-below-fd')
    await press('Rebuild with DUAL')
  } else {
    await choose('paths','both')
    await press('Rebuild with SPF')
  }
  await choose('predict','drop-and-ptb')
  await press('Send 1,281 bytes')
  await expect(dialog).toContainText('Packet Too Big')
  await expect(dialog).toContainText('1,500 → 1,280')
  await expect(stage).not.toContainText('O22 verified')
  await choose('split',width===390?'fit':'balanced')
  await press('Retest from S')
  await expect(dialog).toContainText('1,233')
  await expect(dialog).toContainText(identity(width))
  await expect(stage).not.toContainText('O22 verified')
  await press('File O22')
  await expect(dialog).toContainText('O22 verified')
  await back()
  await expect(stage).toContainText('O22 verified')
}
export async function reviewCrystal(context) {
  const {dialog,back,width,stage}=context
  await expect(stage).toContainText('O22 verified')
  await open(context)
  await expect(dialog).toContainText('Retained report')
  await expect(dialog).toContainText(identity(width))
  await expect(dialog.getByRole('radio')).toHaveCount(0)
  await back()
}

if(import.meta.main) {
  const test=process.argv[2]
  const file=pathToFileURL(test+'/Try the Citadel.html').href
  for(const engine of [chromium,firefox]) {
    const browser=await engine.launch({headless:true})
    try {
      for(const [width,height] of [[1280,720],[390,844],[320,640]]) {
        const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'})
        const errors=[]
        page.on('pageerror',e=>errors.push(e.message))
        await page.route(/^https?:/,r=>{errors.push('network');return r.abort()})
        page.setDefaultTimeout(7000)
        const press=name=>page.getByRole('button',{name,exact:true}).click()
        const stage=page.locator('.nq-guest-stage'),dialog=page.locator('dialog[open]').last()
        const back=()=>page.keyboard.press('Escape')
        const choose=(k,v)=>dialog.locator('input[name="'+k+'"][value="'+v+'"]').check()
        for(const signingChoice of [null,'DUAL','Link-State']) {
          await page.goto(file+(signingChoice?'?accord='+signingChoice:''))
          const c={page,stage,dialog,press,choose,back,width,engine,test,signingChoice}
          const first=await page.evaluate(()=>window.report())
          assert.equal(first.accord,signingChoice)
          assert.equal(first.rows.length,0)
          await recalculate(c)
          const done=await page.evaluate(()=>window.report())
          if(signingChoice) {
            assert.equal(done.installs,first.installs+1)
            assert.equal(done.rows.length,1)
            assert.equal(done.rows[0].fields.routerId,identity(width))
            await page.evaluate(()=>window.revisit())
            await reviewCrystal(c)
            assert.deepEqual(await page.evaluate(()=>window.report()),done)
          } else assert.deepEqual(done,first)
          await page.reload()
          await expect(stage).toHaveAttribute('data-room','W22')
          await expect(stage).not.toContainText('O22 verified')
        }
        assert.deepEqual(errors,[])
        await page.close()
        console.log(engine.name(),width,'unsigned and both Accords, alternate IDs and reset')
      }
    } finally {await browser.close()}
  }
}
