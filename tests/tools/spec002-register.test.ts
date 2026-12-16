// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { auditSpec002Repository, ledgerPath, registerPath, spec002Minimums, validateSpec002Register } from '../../tools/spec002-register.ts';
import type { Spec002Observations } from '../../tools/spec002-register.ts';

// The pure audit consumes observations, so the cases below mutate in-memory copies of the real
// register and ledger and keep the observed bytes of the repository.
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const codes = (r: { issues: { code: string }[] }) => [...new Set(r.issues.map(i => i.code))].sort();
let register: any, ledger: any, observed: Spec002Observations;
const run = (r: unknown = register, l: unknown = ledger, o: Spec002Observations = observed, mode: 'inventory' | 'release' = 'release') => validateSpec002Register(r, l, o, { mode });
const withHash = (path: string, sha256: string): Spec002Observations => ({ ...observed, hashes: new Map([...observed.hashes, [path, sha256]]) });
// The committed ledger records the owner's December 13 visual decision. These cases start from the
// state before that decision to prove the validator still refuses an unrecorded or misplaced approval.
const pendingVisual = () => {
  const l = clone(ledger);
  for (const r of [...l.assets, ...l.renditions]) if (r.review.modality === 'visual') { r.status = 'integrated'; r.review = { modality: 'visual', state: 'pending' }; }
  return l;
};
const firstOf = (kind: string) => ledger.assets.find((a: any) => a.kind === kind);

beforeAll(async () => {
  register = JSON.parse(read(registerPath));
  ledger = JSON.parse(read(ledgerPath));
  // Reuse the repository adapter's observation rules through a real audit of the same files.
  const { spec002NeededPaths } = await import('../../tools/spec002-register.ts');
  const needed = spec002NeededPaths(register, ledger);
  const hashes = new Map<string, string>(), texts = new Map<string, string>();
  for (const path of needed.hash) hashes.set(path, createHash('sha256').update(readFileSync(new URL(`../../${path}`, import.meta.url))).digest('hex'));
  for (const path of needed.text) { texts.set(path, read(path)); hashes.set(path, createHash('sha256').update(read(path)).digest('hex')); }
  observed = { registerSha256: createHash('sha256').update(read(registerPath)).digest('hex'), hashes, texts };
}, 120_000);

describe('Spec002 register and status ledger', () => {
  it('validates the committed register in release mode with real file bytes', async () => {
    const result = await auditSpec002Repository(new URL('../../', import.meta.url).pathname, 'release');
    expect(result.issues).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.counts).toEqual(spec002Minimums);
  });

  it('accepts every row only through a recorded owner decision and stays pending without it', () => {
    const result = run();
    expect(result.accepted).toEqual(spec002Minimums);
    expect(result.humanReview).toEqual({ visualPending: 0, visualApproved: 272, listeningPending: 0, listeningApproved: 120, complete: true });
    const visual = ledger.assets.filter((a: any) => a.review.modality === 'visual');
    expect(visual.every((a: any) => a.status === 'accepted' && a.review.state === 'approved' && a.review.decisions.includes('VISUAL-2026-12-13-all-art'))).toBe(true);
    const before = run(register, pendingVisual());
    expect(before.humanReview).toEqual({ visualPending: 272, visualApproved: 0, listeningPending: 0, listeningApproved: 120, complete: false });
    expect(before.accepted).toEqual({ ...Object.fromEntries(Object.keys(spec002Minimums).map(k => [k, 0])), music: 8, ambience: 12, effect: 40, voice: 60 });
  });

  it('accounts for the 12/25/150 identities and every counted row once', () => {
    expect(register.assets).toHaveLength(392);
    expect(ledger.assets.map((a: any) => a.assetId).sort()).toEqual(register.assets.map((a: any) => a.assetId).sort());
    const of = (kind: string) => register.assets.filter((a: any) => a.kind === kind).length;
    expect([of('room-model'), of('character-model'), of('prop-model')]).toEqual([12, 25, 150]);
    expect(run().counts).toEqual(spec002Minimums);
  });

  it('keeps the frozen allocation byte-identical to the hash the batch records pin', () => {
    expect(observed.registerSha256).toBe('ca512797debf42f4df2224ed52687f25de0da790ff4e88038ca7aad4879f5bc0');
    expect(ledger.register.sha256).toBe(observed.registerSha256);
  });

  it('rejects a register of the wrong episode, as the Spec001 schema also does', () => {
    const bad = clone(register); bad.episodeId = 'spec001';
    expect(codes(run(bad))).toEqual(['SCHEMA_INVALID']);
  });

  it('rejects a register whose minimum was lowered', () => {
    const bad = clone(register); bad.minimums.voice = 59;
    expect(codes(run(bad))).toEqual(['SCHEMA_INVALID']);
  });

  it('rejects an unknown row field and an unknown status value', () => {
    const extra = clone(register); extra.assets[0].accepted = true;
    expect(codes(run(extra))).toEqual(['SCHEMA_INVALID']);
    const status = clone(ledger); status.assets[0].status = 'approved';
    expect(codes(run(register, status))).toEqual(['LEDGER_SCHEMA_INVALID']);
  });

  it('fails when the ledger was written for a different register', () => {
    expect(codes(run(register, ledger, { ...observed, registerSha256: '0'.repeat(64) }))).toContain('REGISTER_HASH_MISMATCH');
  });

  it('fails when a ledger row is missing, extra or duplicated', () => {
    const missing = clone(ledger); missing.assets.pop();
    expect(codes(run(register, missing))).toEqual(expect.arrayContaining(['LEDGER_ROW_MISSING', 'QUOTA_MINIMUM']));
    const extra = clone(ledger); extra.assets.push({ ...clone(ledger.assets[0]), assetId: 'spec002:ASSET-NOT-REGISTERED' });
    expect(codes(run(register, extra))).toContain('LEDGER_ROW_EXTRA');
    const dup = clone(ledger); dup.assets.push(clone(ledger.assets[0]));
    expect(codes(run(register, dup))).toContain('LEDGER_ROW_DUPLICATE');
  });

  it('detects changed source, export and master bytes', () => {
    const r = firstOf('voice'), source = register.assets.find((a: any) => a.assetId === r.assetId);
    expect(codes(run(register, ledger, withHash(source.export, 'a'.repeat(64))))).toContain('EXPORT_HASH_MISMATCH');
    expect(codes(run(register, ledger, withHash(source.source, 'a'.repeat(64))))).toContain('SOURCE_HASH_MISMATCH');
    expect(codes(run(register, ledger, withHash(source.master, 'a'.repeat(64))))).toContain('MASTER_HASH_MISMATCH');
  });

  it('detects a missing export and duplicate export bytes', () => {
    const [a, b] = register.assets.filter((x: any) => x.kind === 'prop-model');
    const gone: Spec002Observations = { ...observed, hashes: new Map([...observed.hashes].filter(([p]) => p !== a.export)) };
    expect(codes(run(register, ledger, gone))).toContain('FILE_MISSING');
    expect(codes(run(register, ledger, withHash(a.export, observed.hashes.get(b.export)!)))).toContain('DUPLICATE_EXPORT_DIGEST');
  });

  it('refuses a visual row that claims owner acceptance without a recorded visual decision', () => {
    const bad = pendingVisual();
    bad.decisions = bad.decisions.filter((d: any) => d.modality !== 'visual');
    for (const r of bad.assets) if (r.review.modality === 'visual') { r.status = 'accepted'; r.review = { modality: 'visual', state: 'approved', decisions: bad.decisions.map((d: any) => d.id) }; }
    const result = run(register, bad);
    expect(codes(result)).toEqual(['VISUAL_ACCEPTED_WITHOUT_OWNER_DECISION']);
    expect(result.humanReview.visualApproved).toBe(272);
  });

  it('refuses a visual decision whose quotation is not in its evidence', () => {
    const bad = clone(ledger);
    bad.decisions.push({ id: 'VISUAL-2026-12-13-rooms', modality: 'visual', date: '2026-12-13', quote: 'I approve every room', quotePath: 'docs/evidence/spec002/media-review.md', kinds: ['room-model'] });
    const r = bad.assets.find((a: any) => a.kind === 'room-model'); r.status = 'accepted'; r.review = { modality: 'visual', state: 'approved', decisions: ['VISUAL-2026-12-13-rooms'] };
    expect(codes(run(register, bad))).toEqual(expect.arrayContaining(['DECISION_QUOTE_NOT_FOUND', 'VISUAL_ACCEPTED_WITHOUT_OWNER_DECISION']));
  });

  it('refuses a listening decision for a visual row and a visual row marked as listening', () => {
    const bad = clone(ledger), r = bad.assets.find((a: any) => a.kind === 'prop-model');
    r.status = 'accepted'; r.review = { modality: 'visual', state: 'approved', decisions: ['LISTEN-2026-12-13-all-audio'] };
    expect(codes(run(register, bad))).toContain('VISUAL_ACCEPTED_WITHOUT_OWNER_DECISION');
    const wrong = clone(ledger); wrong.assets.find((a: any) => a.kind === 'prop-model').review.modality = 'listening';
    expect(codes(run(register, wrong))).toContain('REVIEW_MODALITY_MISMATCH');
  });

  it('refuses an audio approval without a covering decision, with a stale reel or with a coverage gap', () => {
    const none = clone(ledger);
    const v = none.assets.find((a: any) => a.kind === 'voice'); v.review.decisions = [];
    expect(codes(run(register, none))).toContain('ACCEPTED_WITHOUT_OWNER_DECISION');
    const reel = clone(ledger).decisions.find((d: any) => d.reel);
    expect(codes(run(register, ledger, withHash(reel.reel.path, 'b'.repeat(64))))).toContain('DECISION_REEL_HASH');
    const wrongReel = clone(ledger);
    wrongReel.assets.find((a: any) => a.kind === 'effect').review.decisions = ['LISTEN-2026-12-12-score-reel'];
    expect(codes(run(register, wrongReel))).toContain('ACCEPTED_WITHOUT_OWNER_DECISION');
    const gap = new Map(observed.texts); gap.set('assets-src/spec002/audio/voices/company/cues.json', '{}');
    expect(codes(run(register, ledger, { ...observed, texts: gap }))).toContain('DECISION_DOES_NOT_COVER_ASSET');
  });

  it('refuses an approval on a row that is only planned and a pending row that cites a decision', () => {
    const planned = clone(ledger), a = planned.assets.find((x: any) => x.kind === 'voice'); a.status = 'planned';
    expect(codes(run(register, planned, observed, 'inventory'))).toContain('APPROVAL_WITHOUT_DELIVERY');
    const pending = pendingVisual(), p = pending.assets.find((x: any) => x.kind === 'room-model'); p.review.decisions = ['LISTEN-2026-12-13-all-audio'];
    expect(codes(run(register, pending))).toContain('PENDING_ROW_CITES_DECISION');
  });

  it('counts a planned row for nothing and fails release below each minimum', () => {
    for (const kind of Object.keys(spec002Minimums)) {
      const bad = clone(ledger), r = bad.assets.find((a: any) => a.kind === kind);
      r.status = 'planned'; r.review = { modality: r.review.modality, state: 'pending' };
      const result = run(register, bad);
      expect(result.counts[kind as keyof typeof result.counts]).toBe(spec002Minimums[kind as keyof typeof spec002Minimums] - 1);
      expect(result.issues).toContainEqual({ code: 'QUOTA_MINIMUM', path: kind });
      expect(run(register, bad, observed, 'inventory').issues.find(i => i.code === 'QUOTA_MINIMUM')).toBeUndefined();
    }
  });

  it('requires each required identity, room image set and room ambience', () => {
    const prop = clone(ledger), p = prop.assets.find((a: any) => a.assetId === register.assets.find((x: any) => x.semanticIdentity === 'spec002:PR150').assetId);
    p.status = 'planned'; p.review = { modality: 'visual', state: 'pending' };
    expect(run(register, prop).issues).toContainEqual({ code: 'REQUIRED_IDENTITY_MISSING', assetId: 'spec002:PR150' });
    const layer = clone(ledger), l = layer.assets.find((a: any) => a.kind === 'scene-layer' && register.assets.find((x: any) => x.assetId === a.assetId).roomId === 'spec002:C05');
    l.status = 'planned'; l.review = { modality: 'visual', state: 'pending' };
    expect(run(register, layer).issues).toContainEqual({ code: 'ROOM_IMAGE_SET_INCOMPLETE', assetId: 'spec002:C05' });
  });

  it('requires a reopened source and a shipped use from the T125 audit', () => {
    const blend = register.assets.find((a: any) => a.source.endsWith('.blend'));
    const texts = new Map(observed.texts), t = JSON.parse(texts.get(ledger.technicalEvidence.blender)!);
    t[blend.source].ok = false; texts.set(ledger.technicalEvidence.blender, JSON.stringify(t));
    expect(codes(run(register, ledger, { ...observed, texts }))).toContain('SOURCE_NOT_REOPENED');
    const unbound = new Map(observed.texts), a = JSON.parse(unbound.get(ledger.technicalEvidence.audit)!);
    a.bindings.detail[blend.assetId].bound = false; unbound.set(ledger.technicalEvidence.audit, JSON.stringify(a));
    expect(codes(run(register, ledger, { ...observed, texts: unbound }))).toContain('NOT_BOUND_TO_SHIPPED_USE');
  });

  it('is not complete while any owner review is pending', () => {
    expect(run().humanReview.complete).toBe(true);
    expect(run(register, pendingVisual()).humanReview.complete).toBe(false);
    const all = pendingVisual();
    for (const r of all.assets) if (r.review.modality === 'visual') { r.status = 'accepted'; r.review = { modality: 'visual', state: 'approved', decisions: ['X'] }; }
    expect(run(register, all).humanReview.complete).toBe(true);
    expect(codes(run(register, all))).toEqual(['VISUAL_ACCEPTED_WITHOUT_OWNER_DECISION']);
  });

  it('keeps the Spec001 validation and its default manifest unchanged', () => {
    const out = execFileSync(process.execPath, ['tools/validate-assets.ts', '--mode', 'release'], { cwd: new URL('../../', import.meta.url).pathname, encoding: 'utf8' });
    const result = JSON.parse(out);
    expect(result.valid).toBe(true);
    expect(result.counts).toMatchObject({ characterModels: 25, props: 150, roomsWithImageSet: 12, sceneLayers: 36, portraits: 25, illustrations: 24, music: 8, ambience: 12, effects: 40, voices: 60 });
    expect(result.episode).toBeUndefined();
  }, 120_000);

  it('answers the Spec002 command with its own scope and exit status', () => {
    const out = execFileSync(process.execPath, ['tools/validate-assets.ts', '--mode', 'release', '--manifest', registerPath], { cwd: new URL('../../', import.meta.url).pathname, encoding: 'utf8' });
    const result = JSON.parse(out);
    expect(result).toMatchObject({ episode: 'spec002', valid: true, humanReview: { visualApproved: 272, visualPending: 0, complete: true } });
  }, 120_000);
});
