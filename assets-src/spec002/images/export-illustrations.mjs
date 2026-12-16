// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Run from the repository root. --write restores only T120's 47 new WebPs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const book = JSON.parse(readFileSync(new URL('illustrations.json',import.meta.url)));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function checked(entry) {
  const bytes = readFileSync(entry.path);
  assert.equal(bytes.byteLength,entry.bytes,entry.path);
  assert.equal(digest(bytes),entry.sha256,entry.path);
  return bytes;
}
const inventory = JSON.parse(checked(book.inventory));
const canopy = JSON.parse(checked(book.canopy));
const cast = book.rosters.flatMap(r=>JSON.parse(checked(r)).characters);
const rows = inventory.assets.filter(a=>a.batch==='T120');
assert.equal(rows.length,49);
assert.deepEqual(rows.map(a=>a.assetId),book.assets.map(a=>a.assetId));
for (const values of [book.assets.map(a=>a.output.sha256),book.assets.map(a=>a.runtime.slot)]) {
  assert.equal(new Set(values).size,49);
}
const generations = [...book.assets,...book.rejected];
for (const key of [a=>a.eventId,a=>a.original.sha256,a=>a.request.sha256,a=>a.receipt.sha256]) {
  assert.equal(new Set(generations.map(key)).size,generations.length);
}
const hints = new Set();
for (const a of generations) {
  const call = JSON.parse(checked(a.request)), result = JSON.parse(checked(a.receipt));
  assert(call.prompt.trim() && call.transparent_background===false);
  assert.equal(result.eventId,a.eventId);
  assert.equal(result.tool,book.generator);
  assert.equal(result.completedUtc.slice(0,10),a.date);
  assert(result.startedUtc<=result.completedUtc);
  assert(!result.outputHint.includes('/Users/'));
  const hint = result.outputHint.match(/\/exec-[a-f0-9-]+\.png/)[0];
  assert(!hints.has(hint));
  hints.add(hint);
  if (a.eventId.startsWith('T120-')) {
    assert.deepEqual(a.inputs,[]);
    assert.deepEqual(Object.keys(call).sort(),['prompt','transparent_background']);
  }
  for (const input of a.inputs) { checked(input); checked(input.from); }
  const png = checked(a.original);
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.equal(png[25],2);
  assert.equal(a.original.alpha,false);
  assert.equal(png.readUInt32BE(16),a.original.width);
  assert.equal(png.readUInt32BE(20),a.original.height);
}
for (const [i,a] of book.assets.entries()) {
  const row=rows[i], prior=canopy.assets.find(p=>p.assetId===a.assetId);
  const {original,output}=a;
  for (const key of ['assetId','kind','title','roomId','author','rights','reviewOwner','subject']) {
    assert.equal(a[key],row[key],a.assetId+' '+key);
  }
  assert.deepEqual([original.path,output.path,a.runtime.placement],[row.source,row.export,row.use]);
  assert.equal(inventory.assets.find(m=>m.assetId===a.roomModel).camera,a.camera);
  if (prior) {
    for (const [key,value] of Object.entries(prior)) assert.deepEqual(a[key],value,key);
  } else {
    assert(a.eventId.startsWith('T120-'));
    assert.equal(output.path,'public/assets/spec002/images/'+(a.kind==='portrait'?'portraits':'illustrations')+'/'+a.runtime.slot+'.webp');
  }
  if (a.kind==='portrait') {
    const resident=cast.find(r=>r.assetId===a.subject);
    assert.equal(a.residentId,resident.residentId);
    assert.equal(a.compendiumRoomId,resident.roomId);
    assert.equal(resident.portraitSubject ?? resident.residentId.replace(':CHAR-',':ASSET-PORTRAIT-'),a.assetId);
  } else {
    for (const id of a.visualModels) {
      const tool=inventory.assets.find(m=>m.assetId===id);
      assert.equal(tool.kind,'prop-model');
      assert.equal(tool.roomId,a.roomId);
    }
  }
  assert.equal(original.width*output.height,original.height*output.width);
  assert.deepEqual([output.width,output.height,output.alpha],[a.kind==='portrait'?384:576,384,false]);
  const encoded = execFileSync('cwebp',['-quiet','-q','90','-m','6','-resize',String(output.width),
    String(output.height),'-alpha_q','100','-o','-',original.path]);
  assert.equal(digest(encoded),output.sha256,output.path);
  if (!prior && process.argv.includes('--write')) {
    mkdirSync(dirname(output.path),{recursive:true});
    writeFileSync(output.path,encoded);
  }
  assert(encoded.equals(checked(output)));
  console.log(a.eventId,output.bytes,output.sha256);
}
console.log(book.assets.length,'verified WebPs,',book.rejected.length,'unused generation.');
