// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {expect} from '@playwright/test'

export async function finishMinistry({press,choose,dialog,stage,back,width,signingChoice}) {
  const dual=signingChoice==='DUAL'
  const tag=dual?'88':'77', source=dual?'EIGRP':'OSPF'
  await press('Use')
  await press('Use library')
  if(!signingChoice) {
    await expect(dialog).toContainText('W09')
    await expect(dialog.getByRole('radio')).toHaveCount(0)
    await back()
    return
  }
  for(const wrong of [true,false]) {
    if(!wrong) await press('Use library')
    await press('Read both requests')
    if(!wrong) await expect(dialog).toContainText('Attempt 1 · stale')
    const plan={tables:'separate',imports:'both',acl:'permit-first',form:width===320?'named':'numbered',
      first:dual?'BLUE':'RED',replies:'both',key:'globals'}
    for(const [name,value] of Object.entries(plan)) await choose(name,value)
    await press('Send both requests')
    for(const address of ['203.0.113.20','203.0.113.21']) await expect(dialog).toContainText(address)
    const policy={same:'both',asymmetric:'loose',source,mark:'yes',deny:wrong?(dual?'77':'88'):tag}
    for(const [name,value] of Object.entries(policy)) await choose(name,value)
    await press('Check the return policy')
    await expect(dialog).toContainText(source+' · tag '+tag)
    if(wrong) {
      await expect(dialog).toContainText('Check your prediction')
      await press('Start a fresh attempt')
      await expect(stage).toContainText('Attempt 2')
    }
  }
  await press('File both returns')
  await expect(dialog).toContainText('O15 verified')
  await back()
  await expect(stage.locator('.seal')).toBeVisible()
}
