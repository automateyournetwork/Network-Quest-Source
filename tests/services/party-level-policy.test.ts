// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Production JS/PHP differential tests. Synthetic snapshots test validation only.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { SaveContentPolicy as ProposedPolicy } from '../../src/services/save-validator';

const target = 'production';
const module = await import('../../src/services/save-validator');
type Result = { id: string; ok: boolean; code: string | null; provisional: boolean; exactBytesPreserved: boolean };
const fixture = JSON.parse(readFileSync(new URL('../../docs/evidence/spec001/party/level-policy-cases.json', import.meta.url), 'utf8')) as {
  policies: ProposedPolicy[]; cases: { id: string; body: string; expectedCode: string | null; policies?: ProposedPolicy[] }[];
};
// Explicit trusted projection of the immutable pre-T100 policy fixture. Its
// lesson owners were exclusively objectives; candidate bytes stay untouched.
const lessonPolicy = (policy: ProposedPolicy): ProposedPolicy => ({ ...policy, lessonSources: [...policy.members.objective] });
const input = { ...fixture, policies: fixture.policies.map(lessonPolicy),
  cases: fixture.cases.map(row => row.policies ? { ...row, policies: row.policies.map(lessonPolicy) } : row) };
const originalInput = JSON.stringify(input);
const php = spawnSync('/opt/homebrew/opt/php@8.4/bin/php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
  fileURLToPath(new URL('./party-level-policy.php', import.meta.url)), target], {
  encoding: 'utf8', input: JSON.stringify(input), maxBuffer: 8 * 1024 * 1024,
  env: { PATH: process.env['PATH'] ?? '', LANG: 'C', LC_ALL: 'C' },
});
if (php.status !== 0) throw new Error(`Isolated PHP failed (${php.status}): ${php.stderr}`);
if (php.stderr) throw new Error(`Isolated PHP emitted a diagnostic: ${php.stderr}`);
const phpOutput = JSON.parse(php.stdout) as { phpVersion: string; results: Result[] };
const jsResults: Result[] = input.cases.map(row => {
  const result = new module.SaveValidator(row.policies ?? input.policies).validateNewWrite(new TextEncoder().encode(row.body));
  return { id: row.id, ok: result.ok, code: result.ok ? null : result.code, provisional: result.provisional,
    exactBytesPreserved: !result.ok || result.json === row.body };
});
// Historical T094 matrices are sealed evidence, not test output destinations.

describe(`T094 ${target} level policy, unchanged save-v1 bytes`, () => {
  it('uses pinned real runtimes and does not mutate test policy or candidate bytes', () => {
    // The pin is deliberate: this differential test compares two real runtimes. The messages say how to fix a mismatch.
    expect(process.version, `Wrong Node ${process.version}: this test needs the pinned v26.13.1 (package.json engines). `
      + 'Run it with PATH=$PWD/.runtime/node-v26.13.1-darwin-arm64/bin:$PATH, or install that exact version.').toBe('v26.13.1');
    expect(phpOutput.phpVersion, `Wrong PHP ${phpOutput.phpVersion}: this test needs the pinned 8.4.28 at /opt/homebrew/opt/php@8.4/bin/php.`).toBe('8.4.28');
    expect(JSON.stringify(input)).toBe(originalInput);
    expect(input.cases).toHaveLength(139);
  });
  it.each(input.cases)('$id agrees between JS and PHP and preserves accepted exact bytes', row => {
    const js = jsResults.find(r => r.id === row.id)!, phpResult = phpOutput.results.find(r => r.id === row.id)!;
    expect(js).toEqual(phpResult); expect(js.provisional).toBe(true); expect(js.exactBytesPreserved).toBe(true);
  });
  it.each(input.cases)('$id obeys the independently authored level relationship', row => {
    for (const result of [jsResults.find(r => r.id === row.id)!, phpOutput.results.find(r => r.id === row.id)!]) {
      expect(result.code).toBe(row.expectedCode); expect(result.ok).toBe(row.expectedCode === null);
    }
  });
});
