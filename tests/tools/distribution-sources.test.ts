// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import record from '../../docs/source-derivatives.json' with { type: 'json' };
import one from '../../assets-src/source-index.json' with { type: 'json' };
import two from '../../assets-src/iron-city-source-index.json' with { type: 'json' };
import { distributionHash, distributionSize, verifiedOriginal } from '../../tools/distribution-sources.ts';

it('lists the exact cleaned source paths with no duplicates', () => {
  const rows = record.files;
  expect(new Set(rows.map(row => row.path)).size).toBe(416);
  expect(rows.length).toBe(416);
  const count = (kind: string) => rows.filter(row => row.kind === kind).length;
  expect([count('blender-folders'), count('png-file-field'), count('audio-working-folder')]).toEqual([370,39,3]);
  expect(count('public-source-address')).toBe(4);
});
it('binds the actual bytes of each distribution copy to both source identities', () => {
  for (const row of record.files) {
    const data = readFileSync(row.path);
    const digest = createHash('sha256').update(data).digest('hex');
    expect(data.length).toBe(distributionSize(row.path,row.original.bytes));
    expect(digest).toBe(distributionHash(row.path,row.original.sha256));
    expect(verifiedOriginal(row.path,digest)).toBe(row.original.sha256);
    expect(digest).not.toBe(row.original.sha256);
    expect(row.distributed).toEqual({ bytes: data.length, sha256: digest });
  }
}, 60000);
it('uses the distributed hashes and lengths in two disjoint download indexes', () => {
  const files = new Map([...one.files,...two.files].map(row => [row.path,row]));
  expect(files.size).toBe(3097);
  for (const row of record.files) expect(files.get(row.path)).toMatchObject(row.distributed);
});
it('rejects reintroduction of the original path metadata and unregistered bytes', () => {
  for (const row of record.files) {
    expect(() => verifiedOriginal(row.path, row.original.sha256)).toThrow();
    expect(() => verifiedOriginal(row.path, '0'.repeat(64))).toThrow();
    expect(() => distributionHash(row.path, row.distributed.sha256)).toThrow();
    expect(distributionSize(row.path, row.original.bytes + 1)).toBe(-1);
  }
});
it('does not translate an unrelated path carrying a known digest', () => {
  const row = record.files[0]!;
  expect(verifiedOriginal('unrelated',row.distributed.sha256)).toBe(row.distributed.sha256);
  expect(distributionHash('unrelated',row.original.sha256)).toBe(row.original.sha256);
});
