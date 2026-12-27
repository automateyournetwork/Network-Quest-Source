// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Reopen a real signed guest, confirm the scope and earn a new O09.
import assert from 'node:assert/strict'
import {expect} from '@playwright/test'
import {join} from 'node:path'

const objective=i=>'O'+String(i).padStart(2,'0')
const range=(lo,hi)=>Array.from({length:hi-lo+1},(_,i)=>objective(i+lo))
const register='Expedition register'
const narrower='Return to the Observatory'
const all='Replay the Wilderness'
async function open(c) {
  await c.press('Game')
  await c.press(register)
  await expect(c.btn('Keep playing')).toBeVisible()
}
async function compare(c,{action,current,keep,retire,offset}){
  const {btn,page,press,audit}=c
  const back=btn('Back to preparation')
  await press(action)
  await expect(back).toBeFocused()
  const warning=page.locator('[id^="nq-register-warning-"]')
  await expect(warning).toContainText(action+'?')
  await expect(warning).toContainText('Current choices · '+current)
  await expect(warning).toContainText('This changes only your adventure in this tab.')
  if(action===all) {
    const title=c.dispatchTitle??'The Blank Atlas'
    await expect(warning).toContainText(title)
    await expect(warning).toContainText(title==='The Blank Atlas'
      ?'Historical exercise · no new dispatch':'Eligible dispatch')
  }
  for(const [name,ids] of [['kept',keep],['retired',retire]]){
    const prefix='Earned credit '+name+' · '
    const row=warning.locator('p').filter({hasText:prefix})
    await expect(row).toHaveText(prefix+(ids.length?[...ids].sort().join(', '):'None'))
  }
  await audit()
  if(offset===0) await page.screenshot({path:join(c.test,'scope-'+c.engine.name()+c.width+'.png')})
}
async function prepare(c,expectations) {
  const {btn,press,page,stage,back,audit}=c
  const location=await stage.getAttribute('data-room')
  await open(c)
  const {action}=expectations
  for(const key of ['Escape','Enter']){
    await compare(c,{...expectations,offset:0})
    await page.keyboard.press(key)
    await expect(btn(action)).toBeFocused()
    await expect(btn('Back to preparation')).toHaveCount(0)
    await expect(stage).toHaveAttribute('data-room',location)
  }
  await press('Keep playing')
  if(location!=='W24') await c.atlas('W24')
  await press('Use')
  await press('Use Hearing docket')
  await expect(c.dialog).toContainText('Hearing closed')
  await expect(c.dialog).toContainText(c.title)
  await back()
  if(location!=='W24') await c.atlas(location)
  await open(c)
  await compare(c,{...expectations,offset:1})
  await page.keyboard.press('Tab')
  await expect(btn(action)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(stage).toHaveAttribute('data-room',action===narrower?'W09':'W01')
  if(await btn('Keep playing').isVisible()) await press('Keep playing')
  await audit()
}
export async function earnWeb({press,dialog,choose,width}){
  await expect(dialog).not.toContainText('O09 verified')
  await expect(dialog).not.toContainText('Cartographers’ Accord')
  await press('Compare the neighbours')
  const fill=(key,n)=>dialog.locator('input[name="'+key+'"]').fill(String(n))
  await fill('area',0)
  for(const side of ['before','after']) {
    const before=side==='before'
    for(const [router,n] of Object.entries({B:before?8:10,C:5,D:before?9:11,E:7})) await fill(side+router,n)
    for(const route of before?['ACBD']:width===320?['ACED','ABD']:['ABD','ACED']) await choose(side+'Path',route)
  }
  await press('Repair and send Hellos')
  await expect(dialog).toContainText('Full')
  await expect(dialog).not.toContainText('Revision 1 installed')
  await press('Run SPF from A')
  await expect(dialog).toContainText('Revision 1 installed')
  await expect(dialog).not.toContainText('Revision 2 installed')
  await press('Cut C–B')
  await press('Recalculate the web')
  await expect(dialog).toContainText('Revision 2 installed')
  await expect(dialog).not.toContainText('Cartographers’ Accord')
  await press('File both trees')
  await expect(dialog).toContainText('O09 verified')
  await expect(dialog).toContainText('Cartographers’ Accord')
}

export async function exerciseRegister(c) {
  const {title,index,visit,page,engine,width,menu,dialog,press,btn,back,audit}=c
  const accord=visit==='link'?'Link-State':'DUAL'
  const other=visit==='link'?'DUAL':'Link-State'
  const onlyReturn=!process.argv.includes('--whole-replay')
  const early=[...range(1,8),'X1','X2']
  if(c.fromFirst&&!c.essentials) early.push('X3','X8')
  const later=range(9,24)
  if(!c.essentials) later.push('X4','X5','X6','X7')
  else if(c.requiredTunnel) later.push('X6')
  const current=accord+' Accord · EW-E'+index+' · '+title
  const action=onlyReturn?narrower:all
  const retire=onlyReturn?later:[...early,...later]
  const book=async label=>{
    await press('Compendium')
    const pages=dialog.locator('article[data-discovery]')
    const ids=await pages.evaluateAll(rows=>rows.map(row=>row.dataset.discovery).sort())
    const summaries=await pages.locator('h4').allTextContents()
    assert.equal(ids.length,summaries.length)
    for(const text of summaries) assert.ok(text.endsWith(' · '+label),text)
    await back()
    return ids
  }
  const findings=await book('Current')
  if(c.fromFirst) assert.equal(findings.length,c.essentials?0:2)
  const fields=page.locator('.nq-register-book .nq-register-sheet dl dd')
  await open(c)
  const before=await fields.allTextContents()
  assert.equal(before.length,3)
  await press('Keep playing')
  await prepare(c,{action,current,keep:onlyReturn?early:[],retire})
  assert.deepEqual(await book('History'),findings)
  await menu()
  const tally=await dialog.locator('p').filter({hasText:/^Completed puzzles/}).innerText()
  assert.deepEqual(tally.match(/W\d\d(?= · )/g)??[],onlyReturn?range(1,8).map(k=>k.replace('O','W')):[])
  // The same run remembers its roads. Credit and access are decided anew.
  await expect(dialog).toContainText((onlyReturn?'24':'1')+' / 24 discovered')
  const indexList=dialog.locator('select')
  const places=await indexList.locator('option').evaluateAll(rows=>rows.map(row=>row.value))
  assert.equal(places.includes('spec007:W24'),onlyReturn)
  if(onlyReturn) {
    await indexList.selectOption('spec007:W08')
    await expect(btn('Fast travel to W08')).toBeVisible()
    await indexList.selectOption('spec007:W24')
    await expect(dialog).toContainText('Region VII · Closed')
  }
  await expect(btn('Fast travel to W24')).toHaveCount(0)
  await back()
  if(onlyReturn) {
    await press('Use')
    await press('Use Dijkstra')
    await expect(btn(/^Review .* Accord$/)).toHaveCount(0)
    await earnWeb(c)
    const letter=dialog.locator('.nq-dispatch')
    await expect(letter.locator('h3')).not.toContainText(title)
    await expect(letter).toContainText(c.dispatchTitle??'The Blank Atlas')
    await letter.locator('summary').filter({hasText:'Archived endings'}).click()
    const record=letter.locator('summary').filter({hasText:title})
    await expect(record).toContainText('Run 1 · Segment 1')
    await expect(record).toContainText(accord+' Accord')
    await record.click()
    const archived=letter.locator('details details details')
    await archived.locator('summary').filter({hasText:'Earlier dispatch record'}).click()
    if(c.record) {
      await expect(archived.locator('p')).toHaveText(c.record)
      await expect(archived.locator('p').last()).toBeVisible()
    }
    await audit()
    await page.screenshot({path:join(c.test,'history-'+engine.name()+width+'.png')})
    await press('Review '+other+' Accord')
    await expect(btn('Back to preparation')).toBeFocused()
    await press('Sign the '+other+' Accord')
    await expect(dialog).toContainText(other+' Accord already signed')
    await back()
    await open(c)
    await compare(c,{action,current:other+' Accord · No verdict',keep:early,retire:['O09'],offset:2})
    await back()
    await press('Keep playing')
  } else {
    await expect(c.stage).toContainText('Look at the NQ letter')
    await open(c)
    await expect(btn(narrower)).toHaveCount(0)
    await expect(btn(all)).toHaveCount(0)
    const after=await fields.allTextContents()
    assert.deepEqual(after.slice(0,2),before.slice(0,2))
    const dispatch=c.dispatchTitle??'The Blank Atlas'
    assert.ok(after[2].startsWith('W01 · ')&&after[2].includes(dispatch))
    assert.equal(after[2].includes('Historical exercise · no new dispatch'),dispatch==='The Blank Atlas')
    assert.ok(after[2].endsWith(' · No accord · No verdict'))
    const archive=page.locator('.nq-register-book details')
    await archive.locator('summary').filter({hasText:'Past Wilderness segments (1)'}).click()
    const saved=archive.locator('li')
    await expect(saved).toHaveCount(1)
    await expect(saved).toContainText('Run 1 · Segment 1 · '+current)
    await expect(saved).toContainText(dispatch)
    await expect(saved).toContainText('Credit at retirement · '+[...retire].sort().join(', '))
    await saved.locator('p').last().scrollIntoViewIfNeeded()
    await audit()
    await page.screenshot({path:join(c.test,'archive-'+engine.name()+width+'.png')})
    await press('Keep playing')
  }
  console.log(engine.name(),width,title,action,onlyReturn?'new '+other+' Accord':'new expedition')
}
