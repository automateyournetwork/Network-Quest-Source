// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AssetManifest } from '../../tools/asset-types.ts';
import { ownerMediaApprovals, ownerMediaContextPaths, ownerMediaDecisionPath } from '../../tools/owner-media-disposition.ts';

const manifest = JSON.parse(readFileSync('assets-src/manifest.json', 'utf8')) as AssetManifest;
const decision = readFileSync(ownerMediaDecisionPath);
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const context = new Map(ownerMediaContextPaths.map(path => [path, hash(path)]));
const hashAt = (path: string) => context.get(path);
const titleId = 'spec001:ASSET-MUSIC-title';

describe('November 29 owner media decision', () => {
  it('covers only the 109 primary sounds with collective approval and preserves all previous listening records', () => {
    const ids = ownerMediaApprovals(manifest, decision, hashAt);
    const primary = manifest.assets.filter(asset => asset.audio);
    const prior = JSON.parse(decision.toString()).details.primarySounds as {
      assetId: string; priorListeningRecord: string; priorListeningRecordSha256: string;
    }[];
    expect(primary).toHaveLength(120);
    expect(prior.map(row => row.assetId)).toEqual(primary.map(row => row.assetId));
    for (const row of prior) expect(hash(row.priorListeningRecord)).toEqual(row.priorListeningRecordSha256);
    expect(ids.size).toBe(109);
    for (const a of primary) {
      const check = ids.has(a.assetId) ? 'owner' : 'listening';
      expect(a.verification.filter(v => v.check === check && v.status === 'passed')).toHaveLength(1);
    }
    const excerpt = manifest.additionalRenditions!.find(a => a.assetId === titleId)!;
    expect(excerpt.status).toBe('exported');
    expect(excerpt.countsTowardQuota).toBe(false);
    expect(excerpt.verification.some(v => v.check === 'owner')).toBe(false);
    expect(excerpt.verification.some(v => v.check === 'listening' && v.status === 'passed')).toBe(true);
  });

  it('rejects missing or modified testimony, changed room context and a different presented client', () => {
    const altered = Buffer.from(decision.toString().replace('John Capobianco', 'Other reviewer'));
    expect(ownerMediaApprovals(manifest, undefined, hashAt).size).toBe(0);
    expect(ownerMediaApprovals(manifest, altered, hashAt).size).toBe(0);
    for (const path of ownerMediaContextPaths) {
      expect(ownerMediaApprovals(manifest, decision, name => name === path ? undefined : hashAt(name)).size).toBe(0);
      expect(ownerMediaApprovals(manifest, decision, name => name === path ? '0'.repeat(64) : hashAt(name)).size).toBe(0);
    }
  });

  it.each(['asset ID', 'native source', 'export', 'registered use', 'loop end', 'visual', 'archival rendition'])(
    'stops applying acceptance after a change to the %s', change => {
      const input = structuredClone(manifest);
      const title = input.assets.find(a => a.assetId === titleId)!;
      switch (change) {
        case 'asset ID': title.assetId += '-new'; break;
        case 'native source': title.sources.find(s => s.role === 'native')!.file.sha256 = '0'.repeat(64); break;
        case 'export': title.exports[0]!.file.path += '.new'; break;
        case 'registered use': title.usedBy[0]!.contentId = 'spec001:R01'; break;
        case 'loop end': title.audio!.loopEndSample = 1; break;
        case 'visual': input.assets.find(a => a.kind === 'scene-layer')!.exports[0]!.file.sha256 = '0'.repeat(64); break;
        case 'archival rendition': title.exports = input.additionalRenditions!.find(a => a.assetId === titleId)!.exports; break;
      }
      expect(ownerMediaApprovals(input, decision, hashAt).size).toBe(0);
    });
});
