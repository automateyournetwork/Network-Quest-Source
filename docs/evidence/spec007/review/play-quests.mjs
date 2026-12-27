// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Optional work across mounted rooms, including retained progress after travel.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {chromium,expect} from '@playwright/test'
import assert from 'node:assert/strict'

const cards=JSON.parse(readFileSync('content/spec007/quests.json','utf8')).quests
const paths={
  SQ01:[['Read the server slips','Router · 192.0.2.54'],
    ['Read the server slips','Router · 10.40.0.1','120 min and 60 min']],
  SQ02:[['Pull the proxy string','Gary’s far foot'],
    ['Unhook Proxy ARP','Pull the proxy string','Gary’s near foot','Ask for 10.20.0.1']],
  SQ03:[['Cut a /24 sign'],['Cut a /25 sign','Pass the sign','Cut the bridge sign']],
  SQ04:[['RFC 1918'],['Shared','RFC 1918','Loopback','RFC 1918','Link-local','RFC 1918']],
  SQ05:[['Right ferry'],['Left ferry','Change the destination to .8','No, pairs can share']],
  SQ06:[['Open the first doll','Open the second doll','Open the third doll','The first pointer · .88'],
    ['Open the first doll','Open the second doll','Open the third doll','The neighbour · .6','Use the /25']],
  SQ07:[['Three teeth · 300 ms','Set 395 ms'],['Three teeth · 300 ms','Set 0.390 seconds','Session up']],
  SQ08:[['Lift both grates · Output enabled'],['Lower both grates · Passive','R’s pond · 172.16.2.0/24','Leave from R','Check the return']],
  SQ09:[['Admit types 4 and 5 too'],['Keep both type 3 cards','Keep only the default'],'The lid springs open'],
  SQ10:[['Send type 7 across'],['Print type 5','Keep it inside','Check the range'],'A soggy original'],
  SQ11:[['Stuck already'],['Active · Still waiting','Stuck at R11','Replay with a route reply'],'One second short'],
  SQ12:[['A standby router'],['The shared LAN','Cinder at L1','Dune at L2'],'No third router'],
  SQ13:[['West · 64501','East · 64502'],['West · 64501','Canopy · 64503'],'Returned by claw','Two invitations delivered'],
  SQ14:[['Q by sticker'],['P by length','Q by preference'],'Just a sticker','A vote for the longer road'],
  SQ15:[['Return blocked'],['Return offered',visit=>visit==='dual'?'Deny tag 88':'Deny tag 77'],'The scroll comes back','The hook catches'],
  SQ16:[['Endpoint · 10.18.0.7'],['Exit router','Same exit'],'The arrow points astray','Two cousins, one exit'],
}
export async function sideQuests({page,room,engine,width,test,check,visit,retained=false}){
  const list=Object.keys(cards).filter(k=>cards[k].roomId==='spec007:'+room)
  if((engine===chromium)===(width===320))list.reverse()
  const button=name=>page.getByRole('button',{name,exact:true})
  const press=name=>button(name).click()
  const dialog=page.locator('dialog[open]').last()
  const sheet=dialog.locator('.nq-quest')
  for(const key of list){
    const entry=cards[key].entry
    const label='Side quest · '+cards[key].title
    const [wrong,correct,explanation,result]=paths[key]
    const begin=async done=>{
      await press(entry.split(' ')[0])
      await press(entry)
      const link=button(label+(done?' · Complete':''))
      await expect(link).toHaveCount(1)
      await link.click()
      await expect(sheet).toHaveAttribute('data-quest','spec007:'+key)
    }
    if(retained){
      await begin(true)
      await press(wrong[0])
      await press('Retry quest')
      await press('Back to room')
      await begin(true)
      await page.keyboard.press('Escape')
      continue
    }
    await begin(false)
    const first=await sheet.innerText()
    await check(page,width)
    for(const a of wrong) await press(a)
    if(explanation) await expect(sheet).toContainText(explanation)
    await expect(sheet).not.toContainText('Side quest complete')
    await page.keyboard.press('Escape')
    await expect(button(entry)).toBeFocused()
    await begin(false)
    assert.equal(await sheet.innerText(),first)
    for(const a of correct) await press(typeof a==='function'?a(visit):a)
    await expect(sheet).toContainText('Side quest complete')
    if(result) await expect(sheet).toContainText(result)
    await check(page,width)
    await page.screenshot({path:join(test,'quest-'+key+'-'+engine.name()+width+'.png')})
    await press('Back to room')
    await expect(button(entry)).toBeFocused()
  }
}
