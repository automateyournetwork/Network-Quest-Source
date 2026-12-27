// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// In-memory test bundle for individual views in the shipped CSS. No server,
// live sessions, mutating requests or test hooks in the game.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { build } from 'vite'
import { chromium, firefox } from 'playwright'
import { paintedContrast } from '../../../../tests/e2e/support/painted-contrast.ts'
import { AxeBuilder } from '@axe-core/playwright'

export async function compareViews(source, check) {
  const entry = resolve('docs/evidence/spec007/review/guest-component.js')
  const styles = ['styles','ui/app-shell','app/application','ui/styles/layout',
                  'ui/styles/frame','ui/styles/commands','ui/styles/windows','ui/styles/targets']
  const plan = await build({
    configFile: false, publicDir: false, logLevel: 'error',
    plugins: [{name: 'exercise-only', resolveId(id){ if (id===entry) return entry }, load(id) {
      if (id === entry) return styles.map(file => 'import "/src/'+file+'.css"').join('\n')+'\n'+source
    }}],
    build: { write:false, minify:false, rolldownOptions:{input:entry} }
  })
  const { output } = Array.isArray(plan) ? plan[0] : plan
  const assets = new Map(output.map(r => ['/'+r.fileName,r]))
  const script = output.find(x=>x.type === 'chunk' && x.isEntry)
  const css = output.filter(x=>x.fileName.endsWith('.css')).map(x=>'<link rel="stylesheet" href="/'+x.fileName+'">').join('')
  const html = '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><title>Guest lesson</title>'+css+
    '<style>html,body{height:auto;overflow:auto}body{margin:0}main{min-width:0;display:block;padding:4px}</style>'+
    '<main><h1>Postern</h1></main><script type="module" src="/'+script.fileName+'"></script></html>'
  const base = 'http://127.0.0.1:49326/'
  for (const engine of [chromium,firefox]) {
    const opts = engine === chromium ? {args:['--mute-audio']} : {firefoxUserPrefs:{'media.volume_scale':'0.0'}}
    const browser = await engine.launch({headless:true, ...opts})
    try {
      const context = await browser.newContext({serviceWorkers:'block', viewport:{width:960,height:660}, reducedMotion:'reduce'})
      const problems = []
      await context.route('**/*',async route=>{
        const request=route.request()
        const url=new URL(request.url())
        if (!request.url().startsWith(base) || request.method()!=='GET') {
          problems.push('external or write')
          return route.abort()
        }
        if (url.pathname==='/') return route.fulfill({body:html,contentType:'text/html; charset=utf-8'})
        const record=assets.get(url.pathname)
        if (record?.type==='chunk') return route.fulfill({body:record.code,contentType:'application/javascript; charset=utf-8'})
        if (record?.type==='asset' && record.fileName.endsWith('.css')) return route.fulfill({body:record.source,contentType:'text/css; charset=utf-8'})
        if (record?.type==='asset') return route.fulfill({body:Buffer.from(record.source)})
        if (url.pathname!=='/favicon.ico') problems.push(url.pathname)
        return route.fulfill({status:404,body:''})
      })
      const page = await context.newPage()
      page.setDefaultTimeout(6000)
      page.on('pageerror',e=>problems.push(String(e)))
      await page.goto(base)
      assert.deepEqual(problems,[])
      async function rules(selector) {
        const audit=await new AxeBuilder({page}).include(selector)
          .withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()
        const simplify = v=>[v.id, v.nodes.map(n=>n.target.join(' ')).slice(0,4)]
        console.log(engine.name(), 'axe checks',audit.passes.length,'incomplete', audit.incomplete.map(v=>v.id))
        assert.deepEqual(audit.violations.map(simplify),[])
      }
      await check(page,engine.name(),rules)
      assert.deepEqual(problems,[])
    } finally { await browser.close() }
  }
}

export async function paintedSamples(page,engine,root,selectors) {
  const samples = []
  await page.mouse.move(1,1)
  for (const part of selectors) {
    const selector = root + ' ' + part
    const sample = await paintedContrast(page.locator(selector).first(), selector)
    assert(sample.solidGlyphPixels > 0 && sample.contrast >= 4.5 && !sample.obscured.length,
      JSON.stringify({part,sample}))
    samples.push(sample.contrast)
  }
  console.log(engine,root,'painted text',samples.length,'minimum', Math.min(...samples).toFixed(2))
}
