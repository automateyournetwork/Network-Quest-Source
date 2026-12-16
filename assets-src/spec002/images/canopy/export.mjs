// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Run at the repository root. Compare by default, regenerate with --write.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { strict as assert } from 'node:assert';

const manifest = JSON.parse(readFileSync(new URL('manifest.json', import.meta.url), 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const read = entry => {
  const data = readFileSync(entry.path);
  assert.equal(data.byteLength, entry.bytes, entry.path);
  assert.equal(hash(data), entry.sha256, entry.path);
  return data;
};
const seen = new Set();
for (const asset of manifest.assets) {
  const { name, original, output, request, receipt, inputs } = asset;
  const input = read(original);
  assert.equal(input.subarray(1,4).toString(), 'PNG');
  assert.equal(input.readUInt32BE(16), original.width);
  assert.equal(input.readUInt32BE(20), original.height);
  assert.equal(input[25], original.alpha ? 6 : 2);
  assert(!seen.has(original.sha256));
  seen.add(original.sha256);
  const call = JSON.parse(read(request));
  const returned = JSON.parse(read(receipt));
  assert.equal(returned.eventId, asset.eventId);
  assert.equal(call.transparent_background, original.alpha);
  assert.deepEqual(call.referenced_image_paths ?? [], inputs.map(entry => entry.path));
  for (const entry of inputs) { read(entry); read(entry.from); }
  const bytes = execFileSync('cwebp', ['-quiet', '-q', '90', '-m', '6',
    '-resize', String(output.width), String(output.height), '-alpha_q', '100', '-o', '-', original.path]);
  assert.equal(hash(bytes), output.sha256, 'Output differs. Check cwebp version and the source.');
  if (process.argv.includes('--write')) {
    mkdirSync(dirname(output.path), {recursive:true});
    writeFileSync(output.path, bytes);
  }
  assert(bytes.equals(read(output)));
  console.log(name, output.width, output.height, bytes.length, hash(bytes));
}
