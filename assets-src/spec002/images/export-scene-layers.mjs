// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Run at the project root. --write restores T119 outputs only. C09 is read-only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const book = JSON.parse(readFileSync(new URL('scene-layers.json',import.meta.url)));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function checked(entry) {
  const bytes = readFileSync(entry.path);
  assert.equal(bytes.byteLength,entry.bytes,entry.path);
  assert.equal(digest(bytes),entry.sha256,entry.path);
  return bytes;
}
function alpha(entry) {
  const samples = execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-i',entry.path,
    '-vf','alphaextract','-f','rawvideo','-pix_fmt','gray','-'],{maxBuffer:2*1024*1024});
  assert.equal(samples.length,entry.width*entry.height,entry.path);
  let clear = 0, dense = 0;
  for (const a of samples) {
    if (a === 0) clear++;
    if (a >= 224) dense++;
  }
  assert(clear > .01*samples.length && dense > .01*samples.length,entry.path);
  return [clear,dense];
}

const register = JSON.parse(checked(book.inventory));
const reference = JSON.parse(checked(book.canopy));
const rows = register.assets.filter(row=>row.batch==='T119');
assert.equal(rows.length,36);
assert.deepEqual(book.assets.map(a=>a.assetId),rows.map(r=>r.assetId));
assert.deepEqual(book.cameras.map(c=>c.assetId),register.batches.T119.cameras);
for (const view of book.cameras) {
  checked(view.survey);
  checked(view.source);
  checked(view.model);
}
for (const values of [book.assets.map(a=>a.original.sha256),book.assets.map(a=>a.output.sha256),
  book.assets.map(a=>a.eventId),book.assets.map(a=>a.runtime.slot)]) assert.equal(new Set(values).size,36);
const hints = new Set();
for (const [index,asset] of book.assets.entries()) {
  const {request,receipt,original,output,plane,roomId} = asset;
  const row = rows[index];
  const legacy = roomId === 'spec002:C09';
  assert.deepEqual([roomId,plane,original.path,output.path],[row.roomId,row.plane,row.source,row.export]);
  if (legacy) {
    const prior = reference.assets.find(a=>a.assetId===row.assetId);
    for (const [key,value] of Object.entries(prior)) assert.deepEqual(asset[key],value,key);
  } else {
    assert.equal(output.path,'public/assets/spec002/images/'+roomId.slice(-3)+'/'+plane+'.webp');
  }
  const input = checked(original);
  assert.equal(input.subarray(1,4).toString(),'PNG');
  assert.equal(input.readUInt32BE(16),original.width);
  assert.equal(input.readUInt32BE(20),original.height);
  assert.equal(input[25],plane==='distance'?2:6);
  assert.equal(original.width*output.height,original.height*output.width);
  assert.equal(original.alpha,plane!=='distance');
  assert.equal(original.alpha,output.alpha);
  const call = JSON.parse(checked(request)), result = JSON.parse(checked(receipt));
  assert.deepEqual(asset.inputs,[]);
  assert.deepEqual(Object.keys(call).sort(),['prompt','transparent_background']);
  assert(call.prompt.trim());
  assert.equal(call.transparent_background,original.alpha);
  assert.equal(result.eventId,asset.eventId);
  assert.equal(result.tool,book.generator);
  assert.equal(result.completedUtc.slice(0,10),asset.date);
  assert(result.startedUtc <= result.completedUtc);
  const hint = result.outputHint.match(/\/exec-[a-f0-9-]+\.png/)[0];
  assert(!hints.has(hint));
  hints.add(hint);

  const encoded = execFileSync('cwebp',['-quiet','-q','90','-m','6','-resize',String(output.width),
    String(output.height),'-alpha_q','100','-o','-',original.path]);
  assert.equal(digest(encoded),output.sha256,output.path);
  if (!legacy && process.argv.includes('--write')) {
    mkdirSync(dirname(output.path),{recursive:true});
    writeFileSync(output.path,encoded);
  }
  assert(encoded.equals(checked(output)));
  const counts = original.alpha ? {original:alpha(original),output:alpha(output)} : {};
  console.log(asset.eventId,output.bytes,output.sha256,JSON.stringify(counts));
}
