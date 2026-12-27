// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Follow the same open roads in an empty guest, exercising each station on a copy.
import {chromium,firefox,expect} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const books=JSON.parse(readFileSync('content/spec007/practices.json','utf8')).rooms
const planned=JSON.parse(readFileSync('content/spec007/production.json','utf8')).rooms
const retry='Retry practice'
const lift=['Lift DISCOVER','Lift OFFER','Lift REQUEST','Lift ACK']
const paddle=['Turn without a guard','Try omission','Try poison reverse']
const groups=[
  [[['Keep all 46 bytes'],'wrap the packing'],[['Peel off the zero padding'],'teeth stop at NQ']],
  [[['Set the first peg at .253'],'between plots'],[['Set the first peg at .254','Keep the old plot fenced'],'same bridge twice'],
   [['Set the first peg at .254','Mark the old plot free'],'gains two squares']],
  [[['Turn preemption on','Harriet'],'Henry is Active'],[['Turn preemption off','Henry'],'Harriet is Active'],
   [['Turn preemption on','Henry'],'pennon agrees'],[['Turn preemption off','Harriet'],'pennon agrees']],
  [[[...lift,'10.40.0.30'],'lease predates'],[[...lift,'10.40.0.31'],'start time match']],
  [[['198.51.100.0/24'],'Arm held'],[['198.51.100.0/25','198.51.100.0/24','0.0.0.0/0'],'Three arms released']],
  [[['Down at 301 ms'],'Check the starting tick'],[['Down at 300 ms','Down at 300 ms'],'Check the latest heartbeat'],
    [['Catch a later heartbeat','Down at 395 ms'],'Check the reset'],
    [['Catch a later heartbeat','Down at 390 ms'],'A fresh deadline'],
    [['Down at 300 ms','Still up'],'The neighbour still answers']],
  [[[...paddle,'B → C at 16'],'That warns C'],[[...paddle,'C → B at 16'],'B takes down the sign']],
  [[['Compare automatic folding','172.16.0.0/16'],'The whole valley again'],
    [['Compare automatic folding','172.16.2.0/23'],'Just the cousins']],
  [[['Pull C–B','B costs 8'],'A → C → B'],
   [['Pull C–B','B costs 10','Only via E'],'A → B → D'],
   [['Pull C–B','B costs 10','Keep both branches'],'ECMP']],
  [[['Admit Bruno','Seat Bruno now'],'62 s · DR R3 · backup R2'],
   [['Admit Bruno','Keep both seated','Promote Bruno'],'112 s · DR R2 · backup Bruno'],
   [['Admit Bruno','Keep both seated','Promote R2','Follow the second vacancy'],'priority 0']],
  [[['Y and Z'],'30 = 30'],[['Y only','Share with Z'],'20 < 30'],
    [['Y only','Keep Z in reserve'],'X and Y']],
  [[['Area 03.4900.01'],'three bytes'],[['Area 49.0001','An IPv4 header'],'No IP header'],
    [['Area 49.0001','LLC carries IS-IS'],'192.0.2.12']],
  [[['B’s OPEN'],'A accepted B’s OPEN'],[['A’s OPEN','Bad Peer AS'],'No OPEN arrived'],
    [['A’s OPEN','Lost connection'],'125 s · Established']],
  [[['Q by LOCAL_PREF'],'Weight comes first'],[['P by Weight','P by AS_PATH'],'The treaty still applies'],
    [['P by Weight','Q by LOCAL_PREF','U by MED'],'Skip MED'],
    [['P by Weight','Q by LOCAL_PREF','V by eBGP'],'V takes the floor']],
  [[['Renumber only'],'No replies'],[['Move permit to 90','BLUE then RED'],'Check the global addresses'],
    [['Move deny to 120','RED then BLUE'],'BLUE via Bell'],[['Move permit to 90','RED then BLUE'],'RED via Rose']],
  [[['Point north'],'Rupert is west'],[['Point west','Point west'],'The root changed'],
    [['Point west','Point north','Forward the late copy'],'West is stale'],
    [['Point west','Point north','Drop the late copy'],'14 ms · west · drop']],
  [[['1477 bytes'],'Too tall'],[['1476 bytes','Delivered'],'Stopped at west'],
    [['1476 bytes','ICMP 3/4 · MTU 1476','ICMP reaches the sender'],'Look at the filter'],
    [['1476 bytes','ICMP 3/4 · MTU 1476','No reply'],'The return filter']],
  [[['402 above 160'],'The top tag matters'],[['160 above 402','160 above 240'],'Leave the service tag'],
    [['160 above 402','240 above 402','3 above 402'],'The unprinted tag'],[['160 above 402','240 above 402','No labels'],'One pop too many'],
    [['160 above 402','240 above 402','402 alone'],'BLUE gets the trunk']],
  [[['Three hidden groups'],'Count the visible zero'],
    [['Two hidden groups','2001:db8::ff00:0042:8329'],'Two extra zeros'],
    [['Two hidden groups','2001:db8::ff00:42:8328'],'A different address'],
    [['Two hidden groups','2001:db8::ff00:42:8329'],'A single sash']],
  [[['fe80::1'],'Two candidates'],[['fe80::1%eth1','fe80::1%eth1'],'Back at the ferry'],
    [['fe80::1%eth1','FE80:0:0:0:0:0:0:0001%1'],'R.west found'],
    [['fe80::1%eth1','fe80::1%eth0'],'R.west found']],
  [[['Wear it at 1199 ms'],'Still tentative'],
    [['Wait through 1200 ms','Wear the duplicate'],'Another host answered'],
    [['Wait through 1200 ms','Leave it unassigned'],'A sleeve set aside']],
  [[['Omit the exit'],'Two possible links'],[['Gi0/1 · fe80::2','Gi0/1 · fe80::2'],'Back to Spire'],
    [['Gi0/1 · FE80:0:0:0:0:0:0:2','Gi0/2 · fe80::2'],'Ferry takes the second letter'],
    [['Gi0/1 · fe80::2','Gi0/2 · fe80::2'],'Ferry takes the second letter']],
  [[['b17 · port 40017'],'A different client'],[['b23 · port 40023','Require NAT64'],'A native road is open'],
    [['b23 · port 40023','Try native IPv6'],'No native IPv6 address'],
    [['b23 · port 40023','Take native IPv4'],'Two replies, one translator']],
  [[['Hop two is down'],'A star is a timeout'],
    [['Insufficient evidence','A rule denied the probe'],'No denial on file'],
    [['Insufficient evidence','Insufficient evidence','Read the filter log'],'Two confirmed drops']],
]
const tagList=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']
const axe=readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8')
const check=async(page,width)=>{
  if(!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({content:axe})
  const info=await page.evaluate(async values=>({
    w:document.documentElement.scrollWidth,
    overflow:[...document.querySelectorAll('dialog[open],.nq-practice,.nq-quest')].some(d=>d.scrollWidth>d.clientWidth+1),
    issues:(await window.axe.run(document,{runOnly:{type:'tag',values}})).violations.map(v=>[v.id,v.nodes[0].target])
  }),tagList)
  assert.deepEqual(info,{w:width,overflow:false,issues:[]})
}
export async function practise({page,engine,width,room,test}) {
  const fixture=planned.find(p=>p.id==='spec007:'+room)
  const row=books[room]
  assert.equal(row.id,fixture.practice.id)
  const cases=groups[Number(room.slice(1))-1]
  const btn=name=>page.getByRole('button',{name,exact:true})
  const press=name=>btn(name).click()
  const escape=()=>page.keyboard.press('Escape')
  const dialog=page.locator('dialog[open]').last()
  const sheet=dialog.locator('.nq-practice')
  const enter=async()=>{
    await press(row.entry.split(' ')[0])
    await press(row.entry)
    await press('Practice · '+fixture.practice.title)
    await expect(sheet).toHaveAttribute('data-practice',fixture.practice.id)
    await expect(sheet).toHaveAttribute('data-prop',fixture.practice.propId)
    await expect(sheet).toContainText(row.prompt)
  }
  const name=room+'-'+engine.name()+width
  const stage=page.locator('.nq-guest-stage')
  await expect(stage).toHaveAttribute('data-room',room)
  await enter()
  const start=await sheet.innerText()
  await check(page,width)
  await page.screenshot({path:join(test,'start-'+name+'.png')})
  await press(cases.at(-1)[0][0])
  await escape()
  await expect(btn(row.entry)).toBeFocused()
  await enter()
  for(const [actions,result] of cases) {
    assert.equal(await sheet.innerText(),start)
    for(const a of actions){
      await press(a)
      if(a==='Lift OFFER') await expect(sheet).toContainText('no fresh binding')
    }
    await expect(sheet).toContainText(result)
    await check(page,width)
    if(actions===cases.at(-1)[0]) await page.screenshot({path:join(test,'finish-'+name+'.png')})
    await press(retry)
  }
  assert.equal(await sheet.innerText(),start)
  await press('Back to room')
  await expect(btn(row.entry)).toBeFocused()
  await expect(stage).toHaveAttribute('data-room',room)
  console.log(engine.name(),width,room,cases.length,'practice routes passed')
}
if(import.meta.main) {
  const [folder,file='hall-walk.html']=process.argv.slice(2)
  const extra=process.argv.includes('--quests')&&await import('./play-quests.mjs')
  for(const engine of [chromium,firefox]) {
    const browser=await engine.launch({headless:true,...engine===chromium?{args:['--mute-audio']}:
      {firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}}})
    try{
      for(const [width,height] of [[1280,720],[390,844],[320,640]]){
        const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'})
        const errors=[]
        page.on('pageerror',e=>errors.push(e.message))
        await page.route(/^https?:/,r=>{errors.push('network');return r.abort()})
        page.setDefaultTimeout(4800)
        await page.goto(pathToFileURL(join(folder,file)).href)
        const button=name=>page.getByRole('button',{name,exact:typeof name==='string'})
        const dialog=page.locator('dialog[open]').last()
        const roads=async()=>{
          await button('Game').click()
          await button('Walk or use the Atlas').click()
          await expect(dialog).toContainText('Completed puzzles · No completed puzzles yet')
        }
        for(const room of ['W01','W02','W03','W04']){
          if(room!=='W01'){
            await roads()
            await button(new RegExp('^Walk to '+room)).click()
          }
          const c={page,engine,width,room,test:folder,check}
          if(extra&&width===390) await extra.sideQuests(c)
          await practise(c)
          if(extra&&width!==390) await extra.sideQuests(c)
        }
        await roads()
        await expect(dialog).toContainText('4 / 24 discovered')
        await expect(button(/^Walk to W05/)).toHaveCount(0)
        await expect(dialog).toContainText('Road closed.')
        if(extra){
          for(const room of ['W01','W04','W02']){
            if(room!=='W01') await roads()
            await dialog.locator('select').selectOption('spec007:'+room)
            await button('Fast travel to '+room).click()
            await extra.sideQuests({page,engine,width,room,test:folder,check,retained:true})
          }
          await roads()
          console.log(engine.name(),width,'4 side quests retained after travel')
        }
        assert.deepEqual(errors,[])
        console.log(engine.name(),width,'4 stations, 11 routes, no puzzle credit, W05 closed')
        await page.close()
      }
    }finally{await browser.close()}
  }
}
