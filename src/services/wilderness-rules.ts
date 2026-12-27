// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import generated from './wilderness-policy.generated.json' with { type: 'json' };
import type { SaveValidationCode } from './save-validator.ts';
import type { WildernessSteps } from './wilderness-policy.ts';
import { freezeMigration } from '../state/save-migrations.ts';

/** Own a trusted copy. Never mix scenario vocabularies from a supplied image. */
export const policy = freezeMigration(structuredClone(generated));
export const steps = policy.steps as WildernessSteps;
export const own = <T extends object>(map: T, key: string): T[keyof T] | undefined =>
  Object.hasOwn(map, key) ? map[key as keyof T] : undefined;
export const uuid = (id: string) => id.toLowerCase();
export const sameId = (a: string | undefined, b: string | undefined) =>
  a !== undefined && b !== undefined && uuid(a) === uuid(b);
export const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => sameId(id, b[i]));
export function reserve(ids: Set<string>, id: string) {
  const key = uuid(id);
  if (ids.has(key)) return false;
  ids.add(key);
  return true;
}
export interface ImageIssue { readonly code: SaveValidationCode; readonly path: string }
export const issue = (path: string, code: SaveValidationCode = 'relationship'): ImageIssue => ({ code, path });
