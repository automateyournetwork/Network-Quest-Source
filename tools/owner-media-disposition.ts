// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { manifestRenditions } from './asset-types.ts';
import type { AssetManifest } from './asset-types.ts';

export const ownerMediaDecisionPath = 'docs/evidence/spec001/media-audit/owner-media-decision-2026-11-29.json';
// The owner's decision is a fixed historical input, scoped to this one presented edition.
const decisionSha256 = '4fc16913882a7340aef0e9d8e18a0a3c3df6b85baa77aa567a472d03065fc427';
export const ownerMediaContextPaths = [
  'docs/evidence/spec001/media-audit/room-review-packet.json',
  'docs/evidence/spec001/refinements/verb-targets-production.json',
  ...Array.from({ length: 12 }, (_, i) => {
    const room = 'R' + String(i + 1).padStart(2, '0');
    return [`content/spec001/rooms/${room}.json`, `content/spec001/presentation/${room}.json`, `content/spec001/presentation/${room}.audio.json`];
  }).flat(),
];

export function activeMediaDigest(manifest: AssetManifest): string {
  const rows = manifestRenditions(manifest).filter(a => a.usedBy.length).map(a => [
    a.assetId, a.semanticIdentity, a.kind,
    a.sources.map(s => [s.role, s.file.path, s.file.sha256, s.file.bytes]),
    a.exports.map(e => [e.file.path, e.file.sha256, e.file.bytes]),
    a.usedBy.map(u => [u.contentId, u.use, u.evidencePath, u.spriteSubject ?? null]),
    a.audio ?? null,
  ]);
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

/** Identify only the current primary sounds covered by the collective decision.
 * Individual listening still has its ordinary actor, device and hash requirements. */
export function ownerMediaApprovals(manifest: AssetManifest, decisionBytes: Uint8Array | undefined,
  hashAt: (path: string) => string | undefined): ReadonlySet<string> {
  if (!decisionBytes || createHash('sha256').update(decisionBytes).digest('hex') !== decisionSha256) return new Set();
  // Exact byte identity admits this known JSON format before parsing it.
  const { details } = JSON.parse(new TextDecoder().decode(decisionBytes)) as { details: {
    activeMediaSha256: string; contextHashes: Record<string, string>;
    primarySounds: { assetId: string; basis: string }[];
  } };
  if (details.activeMediaSha256 !== activeMediaDigest(manifest)
    || !ownerMediaContextPaths.every(path => details.contextHashes[path] === hashAt(path))) return new Set();
  return new Set(details.primarySounds.filter(row => row.basis === 'owner-disposition').map(row => row.assetId));
}
