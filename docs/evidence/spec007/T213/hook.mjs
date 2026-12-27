// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// endings.ts needs these exact lines to attach the Great Crossing (T213) at its
// marked place. The coordinator owns the shared file, so tests apply them in RAM.
//   node hook.mjs check      each line applies once, or is already in place
//   node hook.mjs installed  fails unless every line is already in the file
//   node hook.mjs apply      writes the lines (coordinator, once)
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

const file='src/presentation/wilderness/endings.ts'
export const hooks={
  [file]:[
    ["import { lessMotion } from './motion.ts';\n",
      "import { createCrossing, type Crossing } from './crossing.ts';\nimport { lessMotion } from './motion.ts';\n"],
    ["export function crossingBoundary(doc: Document, option: VerdictOption) {\n",
      "export function crossingBoundary(doc: Document, option: VerdictOption, crossing?: Crossing) {\n"],
    ["  return box;\n}\n\n/** The scenes belong to one open reading window.",
      "  crossing?.mount(box, option);\n  return box;\n}\n\n/** The scenes belong to one open reading window."],
    ["  const cleanups = new Set<() => void>();\n  let lines = 0;\n",
      "  const cleanups = new Set<() => void>();\n  const crossing = createCrossing(doc);\n  let lines = 0;\n"],
    ["box.append(stage(script, option, undefined, false), crossingBoundary(doc, option));",
      "box.append(stage(script, option, undefined, false), crossingBoundary(doc, option, crossing));"],
    ["    dispose() { for (const f of cleanups) f(); cleanups.clear(); },\n",
      "    dispose() { for (const f of cleanups) f(); cleanups.clear(); crossing.dispose(); },\n"],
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
export const connected=()=>({name:'crossing-hooks',enforce:'pre',load(id){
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
