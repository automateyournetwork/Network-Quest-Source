// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Keep a small navigable selection of unchanged PNGs and both complete capture ledgers.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const [baseline, candidate, output] = process.argv.slice(2);
assert(baseline && candidate && output, 'Expected baseline shots, candidate shots, output directory');
const keep = new Set(['title', 'arrival', 'look', 'photon', 'notebook', 'workshop', 'scenic'].map(name => name + '-1280x720.png'));
keep.add('arrival-390x844.png');
let reference;
for (const [label, path] of [['before', baseline], ['after', candidate]]) {
  const ledger = await readFile(join(path, 'capture.json'));
  const { views, chromium, platform, arch, muted, reducedMotion, deviceScaleFactor, base } = JSON.parse(ledger);
  const conditions = { chromium, platform, arch, muted, reducedMotion, deviceScaleFactor, base, files: views.map(v => v.file) };
  assert(muted && reducedMotion && deviceScaleFactor === 1 && new Set(conditions.files).size === 32);
  if (reference) assert.deepEqual(conditions, reference);
  reference = conditions;
  const shots = [];
  for (const view of views) {
    assert(/^[a-z]+-\d+x\d+\.png$/.test(view.file));
    const bytes = await readFile(join(path, view.file));
    assert.equal(hash('sha256', bytes), view.sha256);
    const [, width, height] = view.file.match(/-(\d+)x(\d+)/);
    assert.equal(bytes.readUInt32BE(16), +width);
    assert.equal(bytes.readUInt32BE(20), +height);
    if (label === 'after' && view.file.startsWith('arrival-')) assert.equal(view.mounts.length, 17);
    if (keep.has(view.file)) shots.push([view.file, bytes]);
  }
  assert.equal(shots.length, keep.size);
  const target = join(output, label);
  await mkdir(target, { recursive: true });
  for (const [file, bytes] of shots) await writeFile(join(target, file), bytes);
  await writeFile(join(target, 'capture.json'), ledger);
  console.log(label, views.length, 'verified,', shots.length, 'selected');
}
