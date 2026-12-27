// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Compare geometry and hit-test the centers of the ten command buttons. No learner or save actions.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { measureFrame } from './frame-geometry.mjs'
const starting = JSON.parse(readFileSync(new URL('./opening-frame.json', import.meta.url)))
const commands = ['Walk', 'Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party', 'Scene', 'Evidence']
export async function checkToolbar(page, engine) {
  const prior = page.viewportSize()
  const actual = await measureFrame(page)
  const baseline = starting.engines[engine]
  const results = []
  try {
    for (const spec of [[1280, 720], [1440, 900], [390, 844], [320, 640]]) {
      const [width, height] = spec
      assert.deepEqual(actual[width], baseline[width], engine + ' shared controls at ' + width)
      await page.setViewportSize({width, height})
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      const rail = page.locator('.nq-game-toolbar:visible')
      const buttons = rail.locator('button:visible')
      assert.equal(await buttons.count(), commands.length)
      const report = []
      for (let i=0;i<commands.length;i++) {
        const control = buttons.nth(i)
        const details = await control.evaluate((button) => {
          const {left,top,width,height} = button.getBoundingClientRect()
          const point = document.elementFromPoint(left+width/2, top+height/2)
          const name = button.getAttribute('aria-label') ?? (button.querySelector('span') ?? button).textContent.trim()
          const rect = {w:Math.round(width), h:Math.round(height)}
          return {name, ...rect, disabled: button.disabled, hit: !!point && button.contains(point), offscreen:
            left < -1 || top < -1 || left + width > innerWidth + 1 || top + height > innerHeight + 1}
        })
        report.push(details)
      }
      const obscured = report.filter(item => !item.hit || item.offscreen)
      assert.deepEqual(obscured, [], 'Obstructed command at ' + width)
      assert.deepEqual(report.map(x => x.name === 'Field notebook' ? 'Notebook' : x.name), commands)
      results.push({width, minWidth:Math.min(...report.map(x=>x.w)),
        minHeight: Math.min(...report.map(x=>x.h)), obscured, names: report.map(x=>x.name)})
    }
    return results
  } finally {
    await page.setViewportSize(prior)
  }
}
