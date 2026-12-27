// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// From the repository root, verify the retained generation records and all T089 exports.
// --write restores those WebPs from the indexed PNGs. It never changes the originals or Seal.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const book = JSON.parse(readFileSync(new URL('reference.json', import.meta.url)));
const hash = data => createHash('sha256').update(data).digest('hex');
function read(file) {
  const data = readFileSync(file.path);
  assert.equal(data.length, file.bytes, file.path);
  assert.equal(hash(data), file.sha256, file.path);
  return data;
}
const production = JSON.parse(read(book.production));
const portraits = production.portraits.filter(p => p.production === 'G3');
const expected = new Map(portraits.map(p => [p.id, [p.roomId, p.characterId, p.id.split('PORTRAIT-')[1]]]));
assert.equal(expected.size, 13);
const rooms = ['W05', 'W21'];
for (const room of rooms) {
  for (const role of ['distance', 'middle', 'near']) {
    const name = room + '-' + role;
    expected.set('spec007:LAYER-' + name, ['spec007:' + room, null, name]);
  }
}
assert.equal(book.assets.length, expected.size);
assert.equal(book.generator, 'OpenAI image_gen__imagegen');
const copies = new Map(JSON.parse(readFileSync('docs/wilderness-copies.json')).files.map(({ path, distributed }) =>
  [path, { path, ...distributed }]));
const jobs = [...book.assets, ...book.rejected];
assert.equal(jobs.length, 20);
for (const key of [j => j.request.sha256, j => j.receipt.sha256, j => j.original.sha256]) {
  assert.equal(new Set(jobs.map(key)).size, jobs.length);
}
for (const job of jobs) {
  const { original } = job;
  const request = JSON.parse(read(job.request));
  const receipt = JSON.parse(read(copies.get(job.receipt.path) ?? job.receipt));
  assert.deepEqual(job.inputs, []);
  assert.deepEqual(Object.keys(request).sort(), ['prompt', 'transparent_background']);
  assert.ok(request.prompt.trim());
  assert.equal(request.transparent_background, original.alpha);
  assert.equal(receipt.tool, book.generator);
  assert.equal(receipt.startedUtc.slice(0, 10), book.date);
  assert.ok(receipt.startedUtc <= receipt.completedUtc);
  assert.deepEqual(receipt.returnedKeys, ['image_url', 'output_hint']);
  // The public copies omit the generator execution IDs and workstation hints.
  const png = read(original);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [original.width, original.height, original.alpha ? 6 : 2]);
  assert.equal(job.request.path, original.path.replace(/\.png$/, '.request.json'));
  assert.equal(job.receipt.path, original.path.replace(/\.png$/, '.return.json'));
}
assert.equal(book.inherited.length, 1);
const inherited = book.inherited[0];
const city = JSON.parse(read(inherited.register)).assets.find(a => a.assetId === 'spec002:ASSET-PORTRAIT-arp-seal');
assert.equal(inherited.assetId, city.assetId);
assert.deepEqual(inherited.output, city.output);
assert.deepEqual(inherited.original, city.original);
read(inherited.original);
read(inherited.output);
assert.equal(new Set(book.assets.map(a => a.output.sha256)).size, 19);
assert.equal(execFileSync('cwebp', ['-version'], { encoding:'utf8' }).split('\n')[0], '1.6.0');
for (const item of book.assets) {
  const { assetId, runtime, original, output } = item;
  const name = runtime.slot;
  assert.deepEqual(expected.get(assetId), [item.roomId, item.characterId, name]);
  expected.delete(assetId);
  assert.equal(item.license, 'CC-BY-4.0');
  assert.ok(item.author && item.rights && item.reviewOwner && runtime.placement && !runtime.interactiveOrEvidence);
  const portrait = !!item.characterId;
  const file = (portrait ? 'portraits/' : 'layers/') + name;
  assert.equal(item.kind, portrait ? 'portrait' : 'scene-layer');
  assert.equal(original.path, 'assets-src/spec007/images/' + file + '.png');
  assert.equal(output.path, 'public/assets/spec007/images/' + file + '.webp');
  assert.equal(output.width, portrait ? 384 : 1440);
  assert.equal(output.alpha, !portrait && !name.endsWith('-distance'));
  assert.equal(output.alpha, original.alpha);
  assert.ok(Math.abs(output.width * original.height / original.width - output.height) < 1);
  const encoded = execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '88', '-resize', String(output.width),
    '0', original.path, '-o', '-']);
  assert.equal(hash(encoded), output.sha256, output.path);
  if (process.argv.includes('--write')) {
    mkdirSync(dirname(output.path), { recursive:true });
    writeFileSync(output.path, encoded);
  }
  assert.ok(encoded.equals(read(output)));
  const info = execFileSync('webpinfo', [output.path], { encoding:'utf8' });
  assert.equal(info.includes('Alpha: 1'), output.alpha);
  assert.equal(Number(info.match(/Width: (\d+)/)[1]), output.width);
  assert.equal(Number(info.match(/Height: (\d+)/)[1]), output.height);
}
assert.equal(expected.size, 0);
console.log('20 distinct generation records, 19 matching WebPs, one rejection, one unchanged inherited portrait.');
for (const room of rooms) {
  const images = [...book.assets, inherited].filter(item => item.roomId === 'spec007:' + room);
  const sum = (list, key) => list.reduce((total, { output }) => total + key(output), 0);
  const layers = images.filter(a => a.kind === 'scene-layer');
  console.log(room, 'layers', sum(layers, a => a.bytes), 'bytes, with all portraits',
    sum(images, a => a.bytes), 'bytes, one RGBA copy of each', sum(images, a => 4 * a.width * a.height), 'bytes');
}
