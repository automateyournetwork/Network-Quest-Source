// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// From the repository root, check that each named room's layers match a fresh
// export of the whole original. --write makes or restores the WebP files.
//   node assets-src/spec007/images/export-layers.mjs W01 W02 W03 W04 [--write]
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'

export const settings=['-quiet','-m','6','-q','86','-alpha_q','100','-resize','1440','600']
const rooms=process.argv.slice(2).filter(a=>/^W\d\d$/.test(a)), write=process.argv.includes('--write')
assert.ok(rooms.length&&!rooms.includes('W05')&&!rooms.includes('W21'),'Name rooms other than W05 and W21')
assert.equal(execFileSync('cwebp',['-version'],{encoding:'utf8'}).split('\n')[0],'1.6.0')
for(const room of rooms){
  let sum=0
  for(const level of ['distance','middle','near']){
    const source='assets-src/spec007/images/layers/'+room+'-'+level+'.png'
    const target='public/assets/spec007/images/layers/'+room+'-'+level+'.webp'
    const png=readFileSync(source)
    // Width, height and color type. The distance is opaque.
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[1920,800,level==='distance'?2:6],source)
    const made=execFileSync('cwebp',[...settings,source,'-o','-'],{maxBuffer:4e6})
    if(write&&!(existsSync(target)&&readFileSync(target).equals(made)))writeFileSync(target,made)
    assert.ok(readFileSync(target).equals(made),target+' differs')
    sum+=made.length
  }
  console.log(room,'three layers match,',sum,'bytes')
}
