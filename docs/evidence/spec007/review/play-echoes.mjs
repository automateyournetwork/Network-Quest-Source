// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {expect} from '@playwright/test'
export async function finishConcert({press,choose:pick,dialog,stage,back:close,width,instrument,essentials=false}) {
  await press('Use')
  async function score() {
    await press('Use Pimothy')
    for(const key of ['song','other']) await pick(key,'01:00:5e:01:01:01')
    await pick('count','32')
    await pick('ports','audience router')
    await press('Seat the audience')
    for(const [t,root,label] of [[11,'192.0.2.16','Conduct the shared tree'],[13,'198.51.100.16','Switch to the source tree']]) {
      await pick('target',root)
      await pick('beat'+t,'forward')
      await pick('beat'+(t+1),'drop')
      await press(label)
    }
    await expect(stage).not.toContainText('O16 verified')
    await press('File the concert score')
    await expect(dialog).toContainText('O16 verified')
    await close()
  }
  async function ticket() {
    await press('Use X5 harmonium')
    await press('Read the silent clock')
    await expect(dialog.locator('[name=route][value=visit]')).toHaveCount(instrument==='visit'?1:0)
    await pick('route',instrument)
    await pick('remedy',width===320?'static':'renew')
    await pick('listen','listen')
    await press('Play a new copy')
    await pick('count','32')
    for(const k of ['flood','local']) await pick(k,'audience monitor other router')
    await pick('claim','yes')
    await expect(stage).not.toContainText('X5 verified')
    await press('File X5')
    await expect(dialog).toContainText('X5 verified')
    await close()
  }
  if(essentials){
    await score()
    await expect(stage).toContainText('O16 verified')
    await expect(stage).not.toContainText('X5 verified')
    return
  }
  for(const act of instrument==='loan'?[score,ticket]:[ticket,score]) await act()
  for(const name of ['O16','X5']) await expect(stage).toContainText(name+' verified')
}
