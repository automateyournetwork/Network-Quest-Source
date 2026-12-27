// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {expect} from '@playwright/test'
import assert from 'node:assert/strict'

async function enter({stage,press}) {
  await expect(stage).toHaveAttribute('data-room','W21')
  await expect(stage.locator('.w21-room')).toHaveAttribute('data-art','ready',{timeout:15000})
  await expect(stage.locator('canvas')).toHaveCount(1)
  const props=stage.locator('.w21-contact')
  await expect(props).toHaveCount(18)
  const initial=await props.evaluateAll(nodes=>nodes.map(n=>n.dataset.model))
  for(const name of ['Walk','Look','Talk','Use']) {
    await press(name)
    assert.deepEqual(await props.evaluateAll(nodes=>nodes.map(n=>n.dataset.model)),initial)
  }
  await press('Use Friendship dock')
}
export async function teach(context) {
  const {page,stage,dialog,press,back,width,engine,test,signingChoice}=context
  await enter(context)
  const select=async entries=>{
    for(const [name,value] of Object.entries(entries)) await dialog.locator('select[name="'+name+'"]').selectOption(value)
    await press('Test prediction')
    await press('Skip to verdict')
  }
  const prediction={trial:signingChoice==='DUAL'?'periodic':'solicited',other:width===320?'none':'fan',
    seal:'IPv4-ARP-broadcast',nadia:'IPv6-NS',group:'ff02::1:ffcd:1234',mac:'33:33:ff:cd:12:34',
    reply:'unicast-NA',address:'autonomous-prefix-after-DAD',dhcpv6:'other',defaultSource:'RA'}
  await select({...prediction,group:'ff02::1'})
  await expect(dialog).toContainText('Try another prediction')
  if(context.second) {
    // Returning friends stay recruited even when a new trial needs a retry.
    await expect(stage.locator('.w21-room')).toHaveAttribute('data-joined','true')
    const before=JSON.parse(await page.evaluate(()=>window.readInventorySample()))
    assert.equal(before.episodes.spec007.activeRun.activeSegment.proofs['spec007:O21'],undefined)
  } else await expect(stage.locator('.w21-room')).not.toHaveAttribute('data-joined','true')
  await press('Try again')
  await select(prediction)
  await expect(stage.locator('.w21-room')).toHaveAttribute('data-joined','true')
  if(context.second) {
    const after=JSON.parse(await page.evaluate(()=>window.readInventorySample()))
    assert.ok(after.episodes.spec007.activeRun.activeSegment.proofs['spec007:O21'])
  }
  await press('Replay')
  await press('Skip to verdict')
  await back()
  await expect(stage.locator('.w21-contact')).toHaveCount(18)
  await page.screenshot({path:test+'/dock-'+engine.name()+width+'.png'})
}
export async function compare(context) {
  const {dialog,back}=context
  await enter(context)
  await expect(dialog).toContainText('Compare Neighbours')
  await expect(dialog).toContainText('IPv4')
  await expect(dialog).toContainText('IPv6')
  await back()
}
