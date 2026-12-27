// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {expect} from '@playwright/test'

export async function finishTemples({press,choose,dialog,stage,back,width}) {
  await press('Use')
  await press('Use Isidora')
  await press('Lift the link carving')
  await choose('afi','private')
  await choose('area','full')
  await choose('system',width===320?'192168001001':'1921.6800.1001')
  await choose('selector','00')
  await choose('frame',width===320?'stack':'llc')
  await press('Fit the inscription')
  await choose('l1',width===320?'Gate Reed':'Reed Gate')
  await choose('l2','Gate East West')
  for(const [i,label] of ['Open the twin crown gate','Lower the east branch','Lower the west branch'].entries()) {
    await choose('att',i===2?'clear':'set')
    await choose('via',i===2?'Gate':'Sphinx')
    await press(label)
  }
  await expect(dialog).toContainText('Gate · 12')
  await press('Send the route to Reed')
  await expect(dialog).toContainText('O12 verified')
  await back()
  await expect(stage).toContainText('O12 verified')
}

export async function finishBazaar({press,choose,dialog,stage,back,width}) {
  await press('Use')
  await press('Use Baron von BGP')
  await press('Inspect the failed opening')
  await expect(dialog).toContainText('Layer 4 teaser')
  await expect(dialog).toContainText('Bad Peer AS')
  await choose('fault','B-expects-wrong-AS')
  await choose('end','Idle')
  await press('Explain the reset')
  await choose('as',width===320?'passport':'64496')
  await choose('end','Established')
  await press('Amend the register')
  await choose('address','192.0.2.2')
  await choose('use','no')
  await press('Send the route inland')
  await expect(dialog).toContainText('unreachable')
  await choose('fix',width===320?'igp':'self')
  await choose('use','yes')
  await press('Check the new next hop')
  await choose('loop','no')
  await press('Check the second offer')
  await press('Open the Bazaar')
  await expect(dialog).toContainText('O13 verified')
  await back()
  await expect(stage).toContainText('O13 verified')
}

export async function finishCouncil({press,choose,dialog,stage,back,signingChoice}) {
  await press('Use')
  await press('Use Dora')
  for(const [s,dr,bdr] of [[42,'R3','R2'],[62,'R3','R2'],[112,'R2','Bruno'],[162,'Bruno','R1']]) {
    await choose('dr'+s,dr)
    await choose('bdr'+s,bdr)
  }
  await press('Hold the election')
  await expect(dialog).toContainText('Area 1')
  for(const id of ['local-router','local-lan','remote-network','remote-asbr','outside-route','stub-exit']) {
    await choose(id,['remote-asbr','outside-route'].includes(id)?'block':'keep')
  }
  await press('Sift the announcements')
  if(signingChoice==='Link-State') {
    await expect(dialog).toContainText('10.20.0.0/16')
    await choose('discard','on')
    for(const [i,destination] of ['Orchard','Tower','Null0','Backbone'].entries()) await choose('probe'+i,destination)
    await press('Send the summary')
    await expect(dialog).toContainText('10.20.2.7')
  } else {
    await expect(dialog).toContainText('closed')
    await expect(dialog.getByRole('button',{name:'Send the summary'})).toHaveCount(0)
  }
  await press('File the minutes')
  await expect(dialog).toContainText('O10 verified')
  await back()
  await expect(stage).toContainText('O10 verified')
}

export async function finishPass({press,choose,dialog,stage,back,signingChoice}) {
  await press('Use')
  await press('Use Eddie')
  await expect(dialog).toContainText('show ip eigrp topology all-links')
  await choose('X','successor')
  await choose('Y','feasible-backup')
  await choose('Z','fails-feasibility')
  await choose('sharing','XY')
  await choose('via','Y')
  await choose('query','no')
  await press('Test variance 2')
  await expect(dialog).toContainText('X and Y')
  await press('Lose X')
  await expect(dialog).toContainText('passive')
  await press('Send the party')
  await expect(dialog).toContainText('Gi0/1')
  if(signingChoice==='DUAL') {
    await expect(dialog.getByRole('button',{name:'File O11'})).toHaveCount(0)
    await choose('East','stub')
    await choose('West','stub')
    await choose('summary','on')
    await press('Test the boundary')
    await expect(dialog).toContainText('Null0')
  } else {
    await expect(dialog).toContainText('closed')
    await expect(dialog.getByRole('button',{name:'Test the boundary'})).toHaveCount(0)
  }
  await press('File O11')
  await expect(dialog).toContainText('O11 verified')
  await back()
  await expect(stage).toContainText('O11 verified')
}

export async function finishParliament({press,choose,dialog,stage,back}) {
  await press('Use')
  await press('Use Lord Local Preference')
  await press('Read the offers')
  await choose('path','Q')
  await choose('decisive','localPref')
  await press('Give the floor')
  await expect(dialog).toContainText('Q takes the floor')
  await choose('path','P')
  await choose('decisive','asLength')
  await press('Unhook the sash')
  await expect(dialog).toContainText('P takes the floor')
  for(const [row,state] of [['match','Valid'],['longer','Invalid'],['other','Invalid'],['outside','NotFound']]) {
    await choose(row,state)
  }
  await press('Check the origins')
  await expect(dialog).toContainText('NotFound')
  await press('Settle Parliament')
  await expect(dialog).toContainText('O14 verified')
  await back()
  await expect(stage).toContainText('O14 verified')
}
