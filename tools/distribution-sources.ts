// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Match *both* recorded identities of a distribution copy. Never treat original bytes as a sanitized file.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const bytes = readFileSync(new URL('../docs/source-derivatives.json', import.meta.url));
if (createHash('sha256').update(bytes).digest('hex') !== 'e6a9b49dc9916b33c122bb4e53256d597d65994840dabbec47793f7f429cae20') throw Error('Distribution register changed');
type Identity = { sha256: string; bytes: number };
type Entry = { path: string; original: Identity; distributed: Identity };
const records: Entry[] = JSON.parse(bytes.toString('utf8')).files;
const versions = new Map(records.map(entry => [entry.path, entry]));
if (versions.size !== 416 || records.length !== 416) throw Error('Incomplete distribution register');

// The production records and the owner's dated disposition still name the earlier source.
// A record can be used only when the observed bytes match its registered distribution version.
export function hashForEvidence(path: string, observed: string | undefined): string | undefined {
  const record = versions.get(path);
  if (!record || observed === undefined) return observed;
  return observed === record.distributed.sha256 ? record.original.sha256 : undefined;
}
export function distributionSize(path: string, original: number): number {
  const record = versions.get(path);
  if (!record) return original;
  return original === record.original.bytes ? record.distributed.bytes : -1;
}
export function verifiedOriginal(path: string, observed: string): string {
  const identity = hashForEvidence(path, observed);
  if (identity === undefined) throw Error('Source digest differs from the distribution register for ' + path);
  return identity;
}
export function distributionHash(path: string, original: string): string {
  const record = versions.get(path);
  if (!record) return original;
  if (original !== record.original.sha256) throw Error('Unknown original for ' + path);
  return record.distributed.sha256;
}
