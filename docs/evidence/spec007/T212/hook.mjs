// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// W24.ts needs these exact lines to stage the endings and debriefs. The
// coordinator owns the shared files, so tests apply them to a build in RAM.
//   node hook.mjs check      each line applies once, or is already in place
//   node hook.mjs installed  fails unless every line is already in the file
//   node hook.mjs apply      writes the lines (coordinator, once)
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

const room='src/app/wilderness/W24.ts'
export const hooks={
  [room]:[
    ["import { harborStation } from './harbor-station.ts';\n",
      "import { createEndings } from '../../presentation/wilderness/endings.ts';\nimport { harborStation } from './harbor-station.ts';\n"],
    ["  let desk=createVerdict(host,offer,account);\n",
      "  let desk=createVerdict(host,offer,account);\n  const staged=createEndings(doc);\n"],
    ["      parts.push(p('O24 · Signed '+verdictTitles[option]+'. Hearing closed.'),\n        ...letterLog(",
      "      parts.push(p('O24 · Signed '+verdictTitles[option]+'. Hearing closed.'),staged.debrief(option),\n        ...letterLog("],
    ["      parts.push(...charter(doc,option,record.postern));\n",
      "      parts.push(...staged.ending(option,charter(doc,option,record.postern)));\n"],
    ["  return ()=>{station?.dispose();hearing?.dispose();desk.dispose();text.dispose();scene.remove();};\n",
      "  return ()=>{station?.dispose();hearing?.dispose();desk.dispose();staged.dispose();text.dispose();scene.remove();};\n"],
  ],
}
/** Unchanged once the lines are in the file. */
export function connect(path,code){
  for(const [before,next] of hooks[path]){
    if(code.includes(next))continue
    assert.equal(code.split(before).length,2,path+' moved: '+before)
    code=code.replace(before,()=>next)
  }
  return code
}
export const connected=()=>({name:'ending-hooks',enforce:'pre',load(id){
  const path=Object.keys(hooks).find(p=>resolve(p)===id)
  if(path)return connect(path,readFileSync(path,'utf8'))
}})
const mode=process.argv[2]
if(mode)for(const path of Object.keys(hooks)){
  const code=readFileSync(path,'utf8'),done=connect(path,code)
  if(mode==='check')console.log(path,done===code?'already in place':'lines apply once each')
  else if(mode==='installed'){if(done!==code){console.error(path+' is missing hook lines');process.exit(1)}console.log(path,'installed')}
  else if(mode==='apply'){writeFileSync(path,done);console.log(path,done===code?'already in place':'applied')}
}
