// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { decodeUniqueSave, type SaveValidationCode } from '../../services/save-validator.ts';
import { policy } from '../../services/wilderness-rules.ts';
import validate from '../../services/wilderness-schema.generated.js';
import { freezeMigration } from '../save-migrations.ts';
import type { WildernessSnapshot } from '../wilderness/campaign-types.ts';
import { createWildernessCampaignReader, type WildernessCampaignReadResult } from './campaign.ts';
import { wildernessIssue } from './wilderness-ledger.ts';
import { earlierView } from './wilderness-origins.ts';

type Migrated = Extract<WildernessCampaignReadResult, { status: 'ready' }>;
type Blocked = Exclude<WildernessCampaignReadResult, Migrated>;
type Native = Omit<Migrated, 'snapshot' | 'migrated'> & { readonly snapshot: WildernessSnapshot; readonly migrated: false };
export type WildernessImageResult = WildernessCampaignReadResult | Native;
export type WildernessNativeResult = Exclude<Blocked, { status: 'migration-failed' }> | Native;

/** Own the exact original data. Avoid the intermediate growing arrays of
 * Array.from on large assembled saves. Frozen Uint8Arrays aren't portable. */
function preserve(input: Uint8Array) {
  const values = new Array<number>(input.length);
  for (let i = 0; i < input.length; i++) values[i] = input[i]!;
  return { originalBytes: Object.freeze(values), canAutosave: false, canReplace: false } as const;
}

/** Read a complete assembled image in memory. No transfer, entitlement,
 * account reconciliation, choice authorization, activation or write path. */
export function createWildernessImageReader() {
  const historical = createWildernessCampaignReader();

  // Draft 2020-12 const and uniqueItems can invoke a deep-comparison helper
  // that assumes valueOf and toString are callable. JSON members can shadow
  // either name. Fail closed at both schema boundaries without changing v2.
  function readEarlier(input: Uint8Array, signal?: AbortSignal): WildernessCampaignReadResult {
    try { return historical.read(input, signal); }
    catch (error) {
      if (!(error instanceof TypeError)) throw error;
      return Object.freeze({ ...preserve(input), status: 'invalid', code: 'schema', path: '' } as const);
    }
  }

  function inspect(input: Uint8Array, signal: AbortSignal | undefined, nativeOnly: true): WildernessNativeResult;
  function inspect(input: Uint8Array, signal: AbortSignal | undefined, nativeOnly: false): WildernessImageResult;
  function inspect(input: Uint8Array, signal: AbortSignal | undefined, nativeOnly: boolean): WildernessImageResult {
    if (signal?.aborted) return Object.freeze({ ...preserve(input), status: 'interrupted' } as const);
    const decoded = decodeUniqueSave(input);
    const header = decoded.ok ? decoded.candidate as Record<string, unknown> | null : null;
    const version = header?.['saveSchemaVersion'];
    if (!nativeOnly && (version === 1 || version === 2)) return readEarlier(input, signal);
    if (!nativeOnly && !decoded.ok) {
      // A duplicate v1 name can pass the historical decoder. Preserve T058's
      // specific migration block. Never use a non-unique image for migration.
      const prior = readEarlier(input, signal);
      if (prior.status === 'migration-failed' || prior.status === 'invalid' || prior.status === 'interrupted') return prior;
    }
    const kept = preserve(input);
    const invalid = (code: SaveValidationCode, path = '') =>
      Object.freeze({ ...kept, status: 'invalid', code, path } as const);
    const unsupported = (reason: 'schema-version' | 'content-version') =>
      Object.freeze({ ...kept, status: 'unsupported', reason, updateNeeded: true } as const);
    if (!decoded.ok) return invalid(decoded.code);
    if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) return invalid('schema');
    if (version !== policy.saveSchemaVersion) return unsupported('schema-version');
    const content = header?.['contentVersion'];
    if (typeof content !== 'string' || content.length > 32 || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(content)) return invalid('schema');
    if (content !== policy.contentVersion) return unsupported('content-version');
    const snapshot = decoded.candidate;
    try {
      if (!validate(snapshot)) return invalid('schema', validate.errors?.[0]?.instancePath);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      return invalid('schema');
    }
    const projection = earlierView(snapshot);
    if (!projection) return invalid('reference', '/player/activeAllyIds');
    const prior = readEarlier(new TextEncoder().encode(JSON.stringify(projection)), signal);
    if (prior.status === 'migration-failed') return invalid('reference', prior.path);
    if (prior.status !== 'ready') return Object.freeze({ ...prior, ...kept });
    const problem = wildernessIssue(snapshot, prior.earlier.snapshot);
    if (problem) return invalid(problem.code, problem.path);
    if (signal?.aborted) return Object.freeze({ ...kept, status: 'interrupted' } as const);
    return Object.freeze({ ...prior, ...kept, migrated: false, snapshot: freezeMigration(snapshot) } as const);
  }

  return {
    readNative: (input: Uint8Array, signal?: AbortSignal) => inspect(input, signal, true),
    read: (input: Uint8Array, signal?: AbortSignal) => inspect(input, signal, false),
  };
}
