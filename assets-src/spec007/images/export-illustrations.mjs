// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// From the repository root, check that a part's illustrations match a fresh
// export of the whole original. --write makes or restores the WebP files.
//   node assets-src/spec007/images/export-illustrations.mjs 1 [--write]
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {dirname} from 'node:path'

// Twice the largest size on screen, 144 pixels in an open inventory row.
export const size=288
export const settings=['-quiet','-m','6','-q','88','-alpha_q','100','-resize',String(size),String(size)]
const part=Number(process.argv[2]), write=process.argv.includes('--write')
const rows=JSON.parse(readFileSync('assets-src/spec007/inventory.json')).assets.filter(a=>a.task==='T188'&&a.part===part)
assert.ok(rows.length,'Name part 1, 2, 3 or 4')
assert.equal(execFileSync('cwebp',['-version'],{encoding:'utf8'}).split('\n')[0],'1.6.0')
let sum=0
for(const {source,export:target} of rows){
  const png=readFileSync(source)
  // Width, height and color type 6, which has an alpha channel.
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[1248,1248,6],source)
  const made=execFileSync('cwebp',[...settings,source,'-o','-'],{maxBuffer:4e6})
  if(write&&!(existsSync(target)&&readFileSync(target).equals(made))){
    mkdirSync(dirname(target),{recursive:true})
    writeFileSync(target,made)
  }
  assert.ok(readFileSync(target).equals(made),target+' differs')
  sum+=made.length
  console.log(made.length,target.split('/').pop())
}
console.log('Part',part,'·',rows.length,'illustrations match,',sum,'bytes')
