// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Award, inspect, retire and repeat through the connected guest controls only.
import {chromium,firefox,expect} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [file,views] = process.argv.slice(2)
const url=pathToFileURL(file)
const invite='spec007:item-quartermasters-invitation'

async function journey(browser,engine,whole) {
  const width=whole?1280:390
  const page=await browser.newPage({viewport:{width,height:whole?720:844},reducedMotion:'reduce',serviceWorkers:'block'})
  const errors=[]
  await page.route(/^https?:/,route=>{errors.push('network');return route.abort()})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(7000)
  const button=name=>page.getByRole('button',{name,exact:true})
  const press=name=>button(name).press('Enter')
  const use=async name=>{await press('Use');await press('Use '+name)}
  const key=key=>page.keyboard.press(key)
  const back=()=>key('Escape')
  const dialog=page.locator('dialog[open]').last()
  const stage=page.locator('.nq-guest-stage')
  const save=async label=>{
    if(views) await page.screenshot({path:join(views,[engine.name(),'journey',width,label].join('-')+'.png')})
  }
  async function inventory(total,kept,won,label='') {
    await press('Inventory')
    const list=dialog.locator('details[data-item]')
    await expect(list).toHaveCount(total)
    await expect(dialog.locator('[data-state=history]')).toHaveCount(kept)
    await expect(dialog.locator('[data-state=current]')).toHaveCount(total-kept)
    const all=(await list.evaluateAll(nodes=>nodes.map(n=>n.dataset.item))).sort()
    assert.equal(new Set(all).size,total)
    assert.equal(all.includes(invite),won)
    if(won) {
      const invitation=dialog.locator('[data-item="'+invite+'"]')
      await dialog.getByRole('searchbox').fill('O24')
      await expect(dialog.locator('details[data-item]:visible')).toHaveCount(1)
      await invitation.locator(':scope > summary').press('Enter')
      await invitation.getByText('Does the invitation certify delivery?').press('Enter')
      await expect(invitation).toContainText('The ship marks a future boundary')
      await expect(invitation).toHaveAttribute('data-state',kept?'history':'current')
      if(label) await save(label)
    }
    if(label==='re-earned') await expect(dialog).toContainText('Gary sent the NQ letter')
    await back()
    await expect(button('Inventory')).toBeFocused()
    return all
  }
  const pick=(name,value)=>dialog.locator('input[name="'+name+'"][value="'+value+'"]').check()
  const select=(name,value)=>dialog.locator('select[name="'+name+'"]').selectOption(value)
  try {
    if(whole) {
      // The supplied snapshots predate tool issuance. Incomplete arrivals
      // share a destination with the others but have different evidence.
      for(const [sample,n,absent] of [['creek',29,['O07']],['pending',25,['O10','O11','O15']],['tunnel',29,['X6']]]) {
        url.search='?visit='+sample
        await page.goto(url.href)
        await expect(stage).toHaveAttribute('data-room','W24')
        const received=await inventory(n,0,false)
        await press('Inventory')
        for(const id of absent) await expect(dialog.locator('[data-award="spec007:'+id+'"]')).toHaveCount(0)
        await back()
        assert.deepEqual(await inventory(n,0,false),received)
      }
    }
    url.search=whole?'?visit=dual':'?visit=link'
    await page.goto(url.href)
    await expect(stage).toHaveAttribute('data-room','W24')
    const prior=await inventory(30,0,false)
    await use('Quartermaster')
    await press('X7 · Investigate the silent kingdom')
    await press('Use loan station')
    await press('First watch')
    await press('Run ping')
    await press('Check service record')
    await press('Read access list')
    await press('File a denial')
    await expect(dialog).toContainText('Filed with the Quartermaster')
    await back()
    assert.deepEqual(await inventory(30,0,false),prior)
    await use('Last Router')
    const title=whole?'The Responsible Closure':'The Master of Two Worlds'
    await select('policy','reject')
    await select('summary',whole?'withdrawn':'restored')
    if(!whole) await select('families','both')
    await select('prediction','L')
    await press('Send the letter')
    if(whole) {
      for(const field of ['risk','finding','retest']) await select(field,'gap')
      await press('Prepare report for Atlas')
    }
    await press('Review '+title)
    await expect(button('Back to preparation')).toBeFocused()
    await back()
    await press('Review '+title)
    await press('Sign '+title)
    await press('Continue')
    await expect(dialog).toContainText('Quartermaster’s Invitation')
    if(whole) await expect(dialog).toContainText('unverified')
    await back()
    const all=await inventory(31,0,true,'signed')
    assert.deepEqual(all,[...prior,invite].sort())
    await press('Game')
    await press('Expedition register')
    const action=whole?'Replay the Wilderness':'Return to the Observatory'
    await press(action)
    await expect(button('Back to preparation')).toBeFocused()
    await key('Tab')
    await expect(button(action)).toBeFocused()
    await key('Enter')
    await expect(stage).toHaveAttribute('data-room',whole?'W01':'W09')
    if(await button('Keep playing').isVisible()) await press('Keep playing')
    assert.deepEqual(await inventory(31,whole?31:20,true,'retired'),all)
    await press('Game')
    await press('Walk or use the Atlas')
    const tally=await dialog.locator('p').filter({hasText:/^Completed puzzles/}).innerText()
    assert.equal((tally.match(/W\d\d(?= · )/g)??[]).length,whole?0:8)
    await expect(button('Fast travel to W24')).toHaveCount(0)
    await back()
    if(whole){
      await press('Look')
      await press('Look at NQ letter')
      await use('NQ letter')
      await pick('sender','192.0.2.31')
      await pick('gateway','192.0.2.1')
      await press('Hand the letter to Gary')
      await press('Talk')
      await press('Talk to ARP Seal')
      await use('ARP Seal')
      await pick('nextHop','203.0.113.2')
      await press('Ask the Seal to resolve it')
      await press('Use NQ letter')
      await pick('arrivingDestinationMac','02:00:00:00:10:01')
      await press('Next choice')
      await pick('departingDestinationMac','02:00:00:00:30:02')
      await pick('departingSourceMac','02:00:00:00:30:01')
      await press('Next choice')
      await pick('sourceIp','192.0.2.31')
      await pick('destinationIp','198.51.100.7')
      await press('Next choice')
      await pick('ttl','63')
      await press('Seal and send')
      await expect(dialog).toContainText('O01 complete')
      await back()
      assert.deepEqual(await inventory(31,28,true,'re-earned'),all)
    }
    assert.deepEqual(errors,[])
    console.log(engine.name(),width,title,action,'passed')
  } finally { await page.close() }
}
for(const engine of [chromium,firefox]) {
  const browser=await engine.launch({headless:true,...engine===chromium?{args:['--mute-audio']}:
    {firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}}})
  try { for(const whole of [true,false]) await journey(browser,engine,whole) }
  finally { await browser.close() }
}
