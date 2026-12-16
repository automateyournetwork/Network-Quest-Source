// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bindingPath, computeBindings } from '../../tools/oracle-binding.ts';
import type { Binding } from '../../tools/oracle-binding.ts';

const recorded = JSON.parse(readFileSync(new URL('../../' + bindingPath, import.meta.url), 'utf8')) as { runtime: Record<string, string>; bindings: Binding[] };
const current = computeBindings();
const regenerate = 'If the change is reviewed and intended, regenerate with: node tools/oracle-binding.ts --write';

describe('oracle checker code binding (F35)', () => {
  it('names the same runtime as the frozen candidate register', () => {
    expect(recorded.runtime).toEqual(current.runtime);
  });
  it('binds all ten checkers', () => {
    expect(recorded.bindings.map(b => b.checker)).toEqual(current.bindings.map(b => b.checker));
    expect(recorded.bindings).toHaveLength(10);
  });
  it.each(current.bindings.map(b => [b.checker, b] as const))('%s still runs against the recorded domain code and data', (checker, now) => {
    const before = recorded.bindings.find(b => b.checker === checker)!;
    const changed = now.files.filter(f => before.files.find(g => g.path === f.path)?.sha256 !== f.sha256).map(f => f.path);
    const removed = before.files.filter(g => !now.files.some(f => f.path === g.path)).map(g => g.path);
    expect({ changed, removed }, `Code exercised by ${checker} differs from docs/evidence/spec002/oracle-binding.json. ${regenerate}`).toEqual({ changed: [], removed: [] });
    expect(now.closureSha256).toBe(before.closureSha256);
  });
});
