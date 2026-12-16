// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import registerSchema from '../specs/002-data-link-iron-city/contracts/asset-register.schema.json' with { type: 'json' };
import statusSchema from '../specs/002-data-link-iron-city/contracts/asset-status.schema.json' with { type: 'json' };

/**
 * Offline consistency audit of the Iron City media register (Spec002).
 *
 * Two files are read together. The frozen allocation register
 * (assets-src/spec002/asset-manifest.json) reserves 392 counted identities and
 * is pinned by SHA-256 in many batch records, so it never records progress. The
 * status ledger (assets-src/spec002/asset-status.json) records, per identity,
 * whether the source and export exist with the stated hashes, whether the T125
 * audit found them bound to a shipped use, and whether an owner decision covers
 * them. This audit consumes observations (hashes and text). It performs no
 * listening, no Blender reopening and no visual inspection, and it never grants
 * an owner visual decision: a visual row can reach "accepted" only through a
 * recorded visual decision whose quotation appears in its cited evidence.
 */
export const registerPath = 'assets-src/spec002/asset-manifest.json';
export const ledgerPath = 'assets-src/spec002/asset-status.json';
export type Spec002Kind = 'room-model' | 'character-model' | 'prop-model' | 'scene-layer' | 'portrait' | 'illustration' | 'music' | 'ambience' | 'effect' | 'voice';
export const countedKinds: readonly Spec002Kind[] = ['room-model', 'character-model', 'prop-model', 'scene-layer', 'portrait', 'illustration', 'music', 'ambience', 'effect', 'voice'];
export const spec002Minimums: Readonly<Record<Spec002Kind, number>> = Object.freeze({
  'room-model': 12, 'character-model': 25, 'prop-model': 150, 'scene-layer': 36, portrait: 25, illustration: 24, music: 8, ambience: 12, effect: 40, voice: 60,
});
export type Spec002Counts = Record<Spec002Kind, number>;
export type Spec002Issue = { code: string; assetId?: string; path?: string };
export type Spec002Result = {
  valid: boolean; issues: Spec002Issue[];
  /** Rows that are integrated or accepted, by kind. A count never implies owner review. */
  counts: Spec002Counts;
  accepted: Spec002Counts;
  humanReview: { visualPending: number; visualApproved: number; listeningPending: number; listeningApproved: number; complete: boolean };
};
export type Spec002Observations = {
  registerSha256: string;
  /** SHA-256 of every readable file the audit named. A missing path is absent. */
  hashes: ReadonlyMap<string, string>;
  /** UTF-8 text of evidence documents. A missing path is absent. */
  texts: ReadonlyMap<string, string>;
};
type Row = {
  assetId: string; kind: string; status: string; source: string; export: string; master?: string; sourceInputs?: string[];
  reviewOwner: string; semanticIdentity?: string; roomId?: string; roster?: number; sourceSha256?: string; exportSha256?: string; derivedFrom?: string[];
};
type LedgerRow = {
  assetId: string; kind: string; status: 'planned' | 'integrated' | 'accepted' | 'rejected'; sourceSha256: string; exportSha256: string; masterSha256?: string;
  review: { modality: 'listening' | 'visual'; state: 'pending' | 'approved'; decisions?: string[] };
};
type Decision = { id: string; modality: 'listening' | 'visual'; date: string; quote: string; quotePath: string; kinds: string[]; reel?: { path: string; sha256: string; coverage: string } };
type Register = { minimums: Record<string, number>; assets: Row[]; additionalRenditions: Row[] };
type Ledger = {
  register: { path: string; sha256: string }; technicalEvidence: Record<string, string>;
  decisions: Decision[]; assets: LedgerRow[]; renditions: LedgerRow[];
};

const ajv = new Ajv2020({ strict: true, strictTypes: false, strictRequired: false, allowUnionTypes: true });
addFormats(ajv);
const checkRegister = ajv.compile(registerSchema);
const checkLedger = ajv.compile(statusSchema);
import { hashForEvidence } from './distribution-sources.ts';
const delivered = (status: string) => status === 'integrated' || status === 'accepted';
const emptyCounts = (): Spec002Counts => Object.fromEntries(countedKinds.map(k => [k, 0])) as Spec002Counts;
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const parse = (text: string | undefined): unknown => { try { return text === undefined ? undefined : JSON.parse(text); } catch { return undefined; } };
const emptyResult = (): Spec002Result => ({
  valid: false, issues: [], counts: emptyCounts(), accepted: emptyCounts(),
  humanReview: { visualPending: 0, visualApproved: 0, listeningPending: 0, listeningApproved: 0, complete: false },
});

/** Paths the audit needs observed before it can judge a pair of files. */
export function spec002NeededPaths(register: unknown, ledger: unknown): { hash: string[]; text: string[] } {
  const hash = new Set<string>(), text = new Set<string>();
  if (object(register)) for (const list of [register['assets'], register['additionalRenditions']]) if (Array.isArray(list)) for (const row of list) {
    if (!object(row)) continue;
    for (const key of ['source', 'export', 'master']) if (typeof row[key] === 'string') hash.add(row[key] as string);
    if (Array.isArray(row['sourceInputs'])) for (const p of row['sourceInputs']) if (typeof p === 'string') hash.add(p);
  }
  if (object(ledger)) {
    const evidence = ledger['technicalEvidence'];
    if (object(evidence)) for (const p of Object.values(evidence)) if (typeof p === 'string') text.add(p);
    if (Array.isArray(ledger['decisions'])) for (const d of ledger['decisions']) {
      if (!object(d)) continue;
      if (typeof d['quotePath'] === 'string') text.add(d['quotePath']);
      const reel = d['reel'];
      if (object(reel)) { if (typeof reel['path'] === 'string') hash.add(reel['path']); if (typeof reel['coverage'] === 'string') text.add(reel['coverage']); }
    }
  }
  return { hash: [...hash].sort(), text: [...text].sort() };
}

export function validateSpec002Register(registerInput: unknown, ledgerInput: unknown, observed: Spec002Observations, options: { mode: 'inventory' | 'release' }): Spec002Result {
  const result = emptyResult();
  const seen = new Set<string>();
  const add = (code: string, assetId?: string, path?: string) => {
    const key = JSON.stringify([code, assetId, path]);
    if (seen.has(key) || result.issues.length >= 2_000) return;
    seen.add(key); result.issues.push({ code, ...(assetId ? { assetId } : {}), ...(path ? { path } : {}) });
  };
  if (!options || !['inventory', 'release'].includes(options.mode)) { add('MODE_INVALID'); return result; }
  if (!checkRegister(registerInput)) { add('SCHEMA_INVALID', undefined, registerPath); return result; }
  if (!checkLedger(ledgerInput)) { add('LEDGER_SCHEMA_INVALID', undefined, ledgerPath); return result; }
  const register = registerInput as unknown as Register, ledger = ledgerInput as unknown as Ledger;
  if (ledger.register.path !== registerPath || ledger.register.sha256 !== observed.registerSha256) add('REGISTER_HASH_MISMATCH', undefined, registerPath);

  // Identity: ids, exports and semantic identities are used once.
  const unique = (rows: Row[], key: (r: Row) => string | undefined, code: string) => {
    const first = new Map<string, Row>();
    for (const r of rows) { const k = key(r); if (k === undefined) continue; const p = first.get(k); if (p) { add(code, p.assetId); add(code, r.assetId); } else first.set(k, r); }
  };
  const every = [...register.assets, ...register.additionalRenditions];
  unique(every, r => r.assetId, 'DUPLICATE_ASSET_ID');
  unique(every, r => r.export, 'DUPLICATE_EXPORT_PATH');
  unique(register.assets, r => r.semanticIdentity, 'DUPLICATE_SEMANTIC_IDENTITY');
  unique(register.assets, r => r.source, 'DUPLICATE_SOURCE_PATH');
  const ownedExports = new Map<string, string>();
  for (const r of register.assets) {
    const h = observed.hashes.get(r.export);
    if (!h) continue;
    const old = ownedExports.get(h);
    if (old && old !== r.assetId) { add('DUPLICATE_EXPORT_DIGEST', old); add('DUPLICATE_EXPORT_DIGEST', r.assetId); } else ownedExports.set(h, r.assetId);
  }

  // The ledger covers exactly the register's rows.
  const group = (rows: LedgerRow[]) => {
    const map = new Map<string, LedgerRow>();
    for (const r of rows) { if (map.has(r.assetId)) add('LEDGER_ROW_DUPLICATE', r.assetId); map.set(r.assetId, r); }
    return map;
  };
  const ledgerRows = group(ledger.assets), ledgerRenditions = group(ledger.renditions);
  for (const [rows, mine, label] of [[register.assets, ledgerRows, 'assets'], [register.additionalRenditions, ledgerRenditions, 'renditions']] as const) {
    const ids = new Set(rows.map(r => r.assetId));
    for (const id of ids) if (!mine.has(id)) add('LEDGER_ROW_MISSING', id, label);
    for (const id of mine.keys()) if (!ids.has(id)) add('LEDGER_ROW_EXTRA', id, label);
  }

  // Technical evidence: the T125 audit records, parsed from the cited files.
  const tech = (name: string) => parse(observed.texts.get(ledger.technicalEvidence[name] ?? ''));
  const audit = tech('audit'), glb = tech('glb'), blender = tech('blender'), images = tech('images'), audio = tech('audio');
  for (const name of ['audit', 'glb', 'blender', 'images', 'audio']) if (!object(tech(name))) add('TECHNICAL_EVIDENCE_MISSING', undefined, ledger.technicalEvidence[name]);
  const detail = (object(audit) && object(audit['bindings']) && object(audit['bindings']['detail']) ? audit['bindings']['detail'] : {}) as Record<string, unknown>;
  const assetsOf = (doc: unknown) => (object(doc) && object(doc['assets']) ? doc['assets'] : {}) as Record<string, unknown>;
  for (const [name, doc] of [['glb', glb], ['images', images], ['audio', audio]] as const)
    if (object(doc) && Array.isArray(doc['problems']) && doc['problems'].length) add('TECHNICAL_PROBLEMS_RECORDED', undefined, ledger.technicalEvidence[name]);
  // The one T125 finding (a stale style-input digest) was fixed by T138; any other recorded finding blocks.
  if (object(audit) && Array.isArray(audit['findings']) && audit['findings'].some(f => !(object(f) && f['kind'] === 'HASH_MISMATCH' && f['asset'] === 'src/ui/canopy.css')))
    add('TECHNICAL_PROBLEMS_RECORDED', undefined, ledger.technicalEvidence['audit']);

  // Owner decisions: the quotation must occur in the cited evidence and a reel must be the recorded bytes.
  const decisions = new Map<string, Decision>();
  const validDecision = new Set<string>();
  for (const d of ledger.decisions) {
    if (decisions.has(d.id)) add('DECISION_DUPLICATE', undefined, d.id);
    decisions.set(d.id, d);
    let ok = true;
    if (!(observed.texts.get(d.quotePath) ?? '').includes(d.quote)) { add('DECISION_QUOTE_NOT_FOUND', undefined, d.id); ok = false; }
    if (d.reel) {
      if (observed.hashes.get(d.reel.path) !== d.reel.sha256) { add('DECISION_REEL_HASH', undefined, d.id); ok = false; }
      if (!observed.texts.has(d.reel.coverage)) { add('DECISION_COVERAGE_MISSING', undefined, d.id); ok = false; }
    }
    if (ok) validDecision.add(d.id);
  }

  const counted = new Map(register.assets.map(r => [r.assetId, r]));
  const renditions = new Map(register.additionalRenditions.map(r => [r.assetId, r]));
  for (const [rows, owned, isCounted] of [[ledger.assets, counted, true], [ledger.renditions, renditions, false]] as const) {
    for (const l of rows) {
      const r = owned.get(l.assetId);
      if (!r) continue;
      if (l.kind !== r.kind) add('LEDGER_KIND_MISMATCH', l.assetId);
      const modality = r.reviewOwner;
      if (l.review.modality !== modality) add('REVIEW_MODALITY_MISMATCH', l.assetId);
      const visual = modality === 'visual';
      if (l.status === 'planned' || l.status === 'rejected') {
        if (l.review.state === 'approved') add('APPROVAL_WITHOUT_DELIVERY', l.assetId);
        if (isCounted) { const h = result.humanReview; if (visual) h.visualPending++; else h.listeningPending++; }
        continue;
      }
      // Match the distributed file to its original production record.
      const claims: [string, string | undefined, string][] = [[r.source, l.sourceSha256, 'SOURCE_HASH_MISMATCH'], [r.export, l.exportSha256, 'EXPORT_HASH_MISMATCH']];
      if (r.master) claims.push([r.master, l.masterSha256, 'MASTER_HASH_MISMATCH']);
      for (const [path, claimed, code] of claims) {
        const actual = observed.hashes.get(path);
        if (actual === undefined) add('FILE_MISSING', l.assetId, path);
        else if (!claimed || hashForEvidence(path, actual) !== claimed) add(code, l.assetId, path);
      }
      for (const path of r.sourceInputs ?? []) if (!observed.hashes.has(path)) add('FILE_MISSING', l.assetId, path);
      // A hash frozen in the allocation row must still equal the ledger's claim.
      if (r.sourceSha256 && r.sourceSha256 !== l.sourceSha256) add('SOURCE_HASH_MISMATCH', l.assetId, r.source);
      if (r.exportSha256 && r.exportSha256 !== l.exportSha256) add('EXPORT_HASH_MISMATCH', l.assetId, r.export);
      if (isCounted) {
        const bound = detail[l.assetId];
        if (!object(bound) || bound['bound'] !== true) add('NOT_BOUND_TO_SHIPPED_USE', l.assetId);
        const doc = ['room-model', 'character-model', 'prop-model'].includes(r.kind) ? glb : ['scene-layer', 'portrait', 'illustration'].includes(r.kind) ? images : audio;
        const entry = assetsOf(doc)[l.assetId];
        if (!object(entry)) add('TECHNICAL_ENTRY_MISSING', l.assetId);
        else if (Array.isArray(entry['propAnchorsMissing']) && entry['propAnchorsMissing'].length) add('PROP_ANCHOR_MISSING', l.assetId);
      }
      if (r.source.endsWith('.blend')) {
        const opened = object(blender) ? blender[r.source] : undefined;
        if (!object(opened) || opened['ok'] !== true || (Array.isArray(opened['missingExternalFiles']) && opened['missingExternalFiles'].length)) add('SOURCE_NOT_REOPENED', l.assetId, r.source);
      }
      // Review state.
      const ids = l.review.decisions ?? [];
      if (l.status === 'accepted' || l.review.state === 'approved') {
        if (l.status !== 'accepted' || l.review.state !== 'approved') add('STATUS_REVIEW_DISAGREE', l.assetId);
        const covering = ids.map(id => decisions.get(id)).filter((d): d is Decision => !!d && validDecision.has(d.id) && d.modality === modality && d.kinds.includes(r.kind));
        if (!covering.length) add(visual ? 'VISUAL_ACCEPTED_WITHOUT_OWNER_DECISION' : 'ACCEPTED_WITHOUT_OWNER_DECISION', l.assetId);
        // A reel decision covers a row only if the recorded reel's coverage names it.
        for (const d of covering) if (d.reel && !(observed.texts.get(d.reel.coverage) ?? '').includes(l.assetId)) add('DECISION_DOES_NOT_COVER_ASSET', l.assetId, d.id);
      } else if (ids.length) add('PENDING_ROW_CITES_DECISION', l.assetId);
      if (isCounted) {
        if (delivered(l.status)) result.counts[r.kind as Spec002Kind]++;
        if (l.status === 'accepted') result.accepted[r.kind as Spec002Kind]++;
        const h = result.humanReview;
        if (visual) { if (l.review.state === 'approved') h.visualApproved++; else h.visualPending++; }
        else if (l.review.state === 'approved') h.listeningApproved++; else h.listeningPending++;
      }
    }
  }
  const h = result.humanReview;
  h.complete = h.visualPending === 0 && h.listeningPending === 0 && h.visualApproved + h.listeningApproved === register.assets.length;

  if (options.mode === 'release') {
    for (const kind of countedKinds) {
      if (register.minimums[kind] !== spec002Minimums[kind]) add('MINIMUM_REWRITTEN', undefined, kind);
      if (result.counts[kind] < spec002Minimums[kind]) add('QUOTA_MINIMUM', undefined, kind);
    }
    const rows = register.assets.filter(r => delivered(ledgerRows.get(r.assetId)?.status ?? 'planned'));
    const room = (n: number) => `spec002:C${String(n).padStart(2, '0')}`;
    for (let n = 1; n <= 12; n++) {
      if (!rows.some(r => r.kind === 'room-model' && r.semanticIdentity === room(n))) add('REQUIRED_IDENTITY_MISSING', room(n));
      if (rows.filter(r => r.kind === 'scene-layer' && r.roomId === room(n)).length < 3) add('ROOM_IMAGE_SET_INCOMPLETE', room(n));
      if (!rows.some(r => r.kind === 'ambience' && r.roomId === room(n))) add('AMBIENCE_COVERAGE', room(n));
    }
    for (let n = 1; n <= 150; n++) {
      const id = `spec002:PR${String(n).padStart(3, '0')}`;
      if (!rows.some(r => r.kind === 'prop-model' && r.semanticIdentity === id)) add('REQUIRED_IDENTITY_MISSING', id);
    }
    for (let n = 1; n <= 25; n++) if (!rows.some(r => r.kind === 'character-model' && r.roster === n)) add('REQUIRED_IDENTITY_MISSING', `roster ${n}`);
  }
  result.valid = result.issues.length === 0;
  return result;
}

// ---------------------------------------------------------------- repository adapter
const evidencePath = /^(?:assets-src|public\/assets|public\/guides|docs\/evidence\/spec002|specs\/002-data-link-iron-city)\//;
async function observe(root: string, path: string, wantText: boolean): Promise<{ sha256: string; text?: string } | undefined> {
  if (!evidencePath.test(path) || path.split('/').some(s => !s || s.startsWith('.') || s === '..')) return undefined;
  let at = root;
  for (const segment of path.split('/')) {
    at = resolve(at, segment);
    try { if ((await lstat(at)).isSymbolicLink()) return undefined; } catch { return undefined; }
  }
  const rel = relative(root, at);
  if (rel.startsWith('..') || isAbsolute(rel)) return undefined;
  const file = await open(at, constants.O_RDONLY | constants.O_NOFOLLOW).catch(() => undefined);
  if (!file) return undefined;
  try {
    const status = await file.stat();
    if (!status.isFile()) return undefined;
    if (wantText && status.size > 16 * 1024 * 1024) return undefined;
    const hash = createHash('sha256'), chunks: Buffer[] = [], buffer = Buffer.allocUnsafe(256 * 1024);
    for (let offset = 0; offset < status.size;) {
      const { bytesRead } = await file.read(buffer, 0, Math.min(buffer.length, status.size - offset), offset);
      if (!bytesRead) return undefined;
      hash.update(buffer.subarray(0, bytesRead));
      if (wantText) chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
      offset += bytesRead;
    }
    return { sha256: hash.digest('hex'), ...(wantText ? { text: new TextDecoder('utf-8').decode(Buffer.concat(chunks)) } : {}) };
  } finally { await file.close(); }
}

export async function auditSpec002Repository(rootInput: string, mode: 'inventory' | 'release', manifestPath = registerPath): Promise<Spec002Result> {
  const fail = (code: string, path?: string): Spec002Result => ({ ...emptyResult(), issues: [{ code, ...(path ? { path } : {}) }] });
  try {
    const root = await realpath(rootInput);
    const reg = await observe(root, manifestPath, true), led = await observe(root, ledgerPath, true);
    if (!reg?.text) return fail('FILE_MISSING', manifestPath);
    if (!led?.text) return fail('FILE_MISSING', ledgerPath);
    const register = parse(reg.text), ledger = parse(led.text);
    if (register === undefined) return fail('JSON_INVALID', manifestPath);
    if (ledger === undefined) return fail('JSON_INVALID', ledgerPath);
    const needed = spec002NeededPaths(register, ledger);
    const hashes = new Map<string, string>(), texts = new Map<string, string>();
    for (const path of needed.hash) { const found = await observe(root, path, false); if (found) hashes.set(path, found.sha256); }
    for (const path of needed.text) { const found = await observe(root, path, true); if (found?.text !== undefined) { texts.set(path, found.text); hashes.set(path, found.sha256); } }
    return validateSpec002Register(register, ledger, { registerSha256: reg.sha256, hashes, texts }, { mode });
  } catch { return fail('AUDIT_FAILED'); }
}
