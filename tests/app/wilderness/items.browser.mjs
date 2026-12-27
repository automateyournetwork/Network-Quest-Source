// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Exercise the offline expedition, with no browser profiles or save endpoint.
import { chromium,firefox,expect } from '@playwright/test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [file,views] = process.argv.slice(2)
const url = pathToFileURL(file)
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8')
const cards = JSON.parse(readFileSync('content/spec007/items.json','utf8')).items
const letters = {direct:'An unstamped NQ letter',span:'restored city span',courier:'Birch carried',
  archive:'an archived copy',compact:'a supplied example'}
const visits = [['W05','link',1280,720,100],['W21','dual',1440,900,100],
  ['W05','dual',390,844,100],['W21','link',320,640,200]]
async function exercise(engine,browser,[room,example,width,height,scale]) {
  const touch=width<500
  const page = await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce',serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route(/^https?:/,r=>{errors.push('network');return r.abort()})
  page.setDefaultTimeout(8000)
  const button = name=>page.getByRole('button',{name,exact:true})
  const press = name=>button(name).press('Enter')
  const key = k=>page.keyboard.press(k)
  const dialog = page.getByRole('dialog',{name:'Inventory',exact:true})
  const list = dialog.locator('details[data-item]')
  const stage = page.locator('.nq-guest-stage')
  const toolbar = page.locator('.nq-game-toolbar:visible button:visible')
  const bounds = ()=>toolbar.evaluateAll(bs=>bs.map(b=>[b.offsetLeft,b.offsetTop,b.offsetWidth,b.offsetHeight]))
  const picture = async tag=>{
    if(views) await page.screenshot({path:join(views,[engine.name(),room,width,scale,tag].join('-')+'.png')})
  }
  const audit = async()=>{
    if(!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({content:axe})
    const issues=await dialog.evaluate(async d=>({
      width:d.scrollWidth>d.clientWidth+1,
      narrow:[...d.querySelectorAll('summary,input,button')].filter(b=>b.checkVisibility()&&(b.offsetWidth<44||b.offsetHeight<44)).map(b=>b.textContent),
      violations:(await window.axe.run(d,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}))
        .violations.map(v=>[v.id,v.nodes[0].target])
    }))
    assert.deepEqual(issues,{width:false,narrow:[],violations:[]})
  }
  try {
    url.search = room==='W01' ? '?origin='+example : '?visit='+example+'&room='+room
    await page.goto(url.href)
    await expect(stage).toHaveAttribute('data-room',room)
    if(scale>100) {
      await press('Sound and reading')
      await page.getByLabel('Text size').selectOption(String(scale))
      await key('Escape')
    }
    const before=await bounds()
    assert.equal(before.length,10)
    const caption=await page.locator('.nq-guest-line').textContent()
    if(touch) await button('Inventory').tap()
    else await press('Inventory')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('h2')).toBeFocused()
    if(room==='W01') {
      await expect(list).toHaveCount(0)
      await expect(dialog).toContainText(letters[example])
      await expect(dialog).toContainText('Wilderness tools · 0 of 33')
      if(example==='direct'||example==='archive') await picture(example)
    } else {
      await expect(dialog).toContainText(room==='W05'?'Three petitioners':'tusk projector')
      const tour = cards.filter(c=>!['spec007:X3','spec007:X8','spec007:O24'].includes(c.award))
      assert.equal(tour.length,30)
      assert.deepEqual((await list.evaluateAll(nodes=>nodes.map(n=>n.dataset.item))).sort(),tour.map(c=>c.id).sort())
      await expect(dialog.locator('[data-state=current]')).toHaveCount(30)
      await expect(dialog).toContainText('Wilderness tools · 30 of 33')
      await picture('tools')
      const search = dialog.getByRole('searchbox',{name:'Find a tool'})
      await key('Tab')
      await expect(button('Back to room')).toBeFocused()
      await key('Tab')
      await expect(search).toBeFocused()
      await search.fill('X7')
      await expect(dialog.locator('[role=status]')).toContainText('No tools match')
      await search.fill(room==='W05'?'Ribbit’s':'O21')
      await expect(dialog.locator('details[data-item]:visible')).toHaveCount(1)
      const target = tour.find(item=>item.id.endsWith(room==='W05'?'ribbits-ledger':'glowing-lantern'))
      const detail = dialog.locator('[data-item="'+target.id+'"]')
      await key('Tab')
      const summary=detail.locator(':scope > summary')
      await expect(summary).toBeFocused()
      if(touch) await summary.tap()
      else await key('Enter')
      await expect(detail.locator(':scope > p')).toHaveText(target.sample)
      await key('Tab')
      const question=detail.getByText(target.question,{exact:true})
      await expect(question).toBeFocused()
      await key('Enter')
      await expect(detail.getByText(target.reading,{exact:true})).toBeVisible()
      await picture('reading')
      await key('Tab')
      await expect(detail.getByText('Source and sample')).toBeFocused()
      await key('Space')
      await expect(detail).toContainText(target.source.reference)
      await audit()
      await search.fill('')
      await expect(dialog.locator('details[data-item]:visible')).toHaveCount(30)
      for(const row of tour) {
        const entry=dialog.locator('[data-item="'+row.id+'"]')
        await expect(entry).toHaveAttribute('data-award',row.award)
        await expect(entry.locator('summary strong')).toHaveText(row.name)
        if(!await entry.evaluate(e=>e.open)) await entry.locator(':scope > summary').press('Enter')
        for(const nested of await entry.locator('details').all()) {
          if(!await nested.evaluate(e=>e.open)) await nested.locator('summary').press('Enter')
        }
        await expect(entry.locator('p').first()).toHaveText(row.sample)
        await expect(entry.getByText(row.source.reference,{exact:true})).toBeVisible()
      }
    }
    await audit()
    await key('Escape')
    await expect(button('Inventory')).toBeFocused()
    assert.deepEqual(await bounds(),before)
    assert.equal(await page.locator('.nq-guest-line').textContent(),caption)
    await expect(stage).toHaveAttribute('data-room',room)
    assert.deepEqual(errors,[])
    console.log(engine.name(),browser.version(),room,example,width,height,scale,'passed')
  } finally { await page.close() }
}

for(const engine of [chromium,firefox]) {
  const browser=await engine.launch({headless:true,...engine===chromium ? {args:['--mute-audio']} :
    {firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}}})
  try {
    for(const origin of Object.keys(letters)) await exercise(engine,browser,['W01',origin,1280,720,100])
    for(const visit of visits) await exercise(engine,browser,visit)
  } finally { await browser.close() }
}
