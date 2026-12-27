// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// node assets-src/spec007/images/export-portraits.mjs PART [--write]
// Check one part of T187 and rebuild its new WebPs byte for byte. --write
// saves the exports. The accepted G3 portraits are read, never rebuilt here.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'

const part=Number(process.argv[2]), write=process.argv.includes('--write')
const sha=data=>createHash('sha256').update(data).digest('hex')
export const settings=['-quiet','-m','6','-q','88','-resize','384','0']
const rows=JSON.parse(execFileSync('python3',['-IB','tools/wilderness-media.py','list','T187',String(part)]))
assert.equal(execFileSync('cwebp',['-version'],{encoding:'utf8'}).split('\n')[0],'1.6.0')
const seen=new Set(), once=value=>{assert.ok(!seen.has(value),'duplicate '+value);seen.add(value)}
let total=0
for(const row of [...rows.assets,...rows.additional]){
  const original=row.editedSource??row.source, png=readFileSync(original)
  assert.equal(png.subarray(1,4).toString(),'PNG')
  assert.equal(png.readUInt32BE(16),png.readUInt32BE(20),original+' is not square')
  assert.equal(png[25],2,original+' has alpha')
  once(sha(png))
  const request=readFileSync(original.replace(/png$/,'request.json')), made=JSON.parse(readFileSync(original.replace(/png$/,'return.json')))
  if(row.reference){
    assert.equal(sha(png),row.reference.sourceSha256)
    assert.equal(sha(readFileSync(row.export)),row.reference.exportSha256)
    once(row.reference.exportSha256)
  }else{
    assert.equal(made.sha256,sha(png))
    assert.equal(made.bytes,png.length)
    assert.equal(made.requestSha256,sha(request))
    const web=execFileSync('cwebp',[...settings,original,'-o','-'],{maxBuffer:1e7})
    if(write&&!existsSync(row.export)){mkdirSync(dirname(row.export),{recursive:true});writeFileSync(row.export,web)}
    assert.ok(web.equals(readFileSync(row.export)),row.export+' differs from its original')
    once(sha(web))
  }
  const web=readFileSync(row.export), info=execFileSync('webpinfo',[row.export],{encoding:'utf8'})
  assert.match(info,/Width: 384\b/)
  assert.match(info,/Height: 384\b/)
  assert.ok(!info.includes('Alpha: 1'))
  total+=web.length
  console.log(sha(web),String(web.length).padStart(6),row.reference?'G3 ':'new',row.export)
}
console.log(rows.assets.length,'portraits and',rows.additional.length,'variants match ·',total,'bytes')
