// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// From the repository root, check that Volume III's pictures match a fresh
// export of the whole original. --write makes or restores the WebP files.
//   node assets-src/spec007/images/export-volume3.mjs [--write]
// Records, size and settings: volume3.receipt.json and volume3.NOTICE.md.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {dirname} from 'node:path'

const I='assets-src/spec007/images/volume3/', O='public/guides/wilderness/'
// The frontispiece sits in a book page about 530 CSS pixels wide, so 1248 is
// 2.3 times its width. A chapter opener is at most 760 pixels wide, so 1200 is
// 1.6 times. Both lose nothing a reader can see and stay lazy below the fold.
export const pictures=[
  {id:'frontispiece',source:I+'frontispiece-a.png',target:O+'frontispiece.webp',original:[1248,1248],settings:['-q','72']},
  ...['first-steps','controls','fieldcraft','i-borderlands','ii-cartographers','iii-forest','iv-sovereign','v-highways','vi-hexadecimal','vii-edge','accord','verdict','saving'].map(id=>(
    {id:'opener-'+id,source:I+`opener-${id}.png`,target:O+`openers/${id}.webp`,original:[1536,1024],settings:['-q','76','-resize','1200','800']}))]
const write=process.argv.includes('--write')
assert.equal(execFileSync('cwebp',['-version'],{encoding:'utf8'}).split('\n')[0],'1.6.0')
let sum=0
for(const {source,target,original,settings} of pictures){
  const png=readFileSync(source)
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[...original,2],source+' size or color type')
  const made=execFileSync('cwebp',['-quiet','-m','6','-sharp_yuv',...settings,source,'-o','-'],{maxBuffer:8e6})
  if(write&&!(existsSync(target)&&readFileSync(target).equals(made))){
    mkdirSync(dirname(target),{recursive:true})
    writeFileSync(target,made)
  }
  assert.ok(readFileSync(target).equals(made),target+' differs')
  sum+=made.length
  console.log(made.length,target)
}
console.log(pictures.length,'pictures match,',sum,'bytes')
