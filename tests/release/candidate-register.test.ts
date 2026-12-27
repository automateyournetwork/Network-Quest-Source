// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Identity = { path: string; gitBlob: string; sha256: string; bytes: number; lastCommit: string };
type Oracle = Identity & { id: string; rules: string[]; task: string; acceptance: string[]; checker: Identity & { runner: string; command: string; result: { passed: number; failed: number } } };
type Register = { registerVersion: number; frozen: { creditedCommit: string; runtime: Record<string, string> }; oracles: Oracle[]; support: Identity[] };

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root));
const register = JSON.parse(read('docs/evidence/spec002/candidate.json').toString('utf8')) as Register;
const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const blob = (data: Buffer) => createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex');
const walk = (dir: string): string[] => readdirSync(new URL(dir, root)).flatMap(name => {
  const path = dir + name;
  return statSync(new URL(path, root)).isDirectory() ? walk(path + '/') : [path];
});
const identities = [...register.oracles, ...register.oracles.map(o => o.checker), ...register.support];

describe('frozen candidate register', () => {
  it('registers every expected-answer set for DL01-DL10 and X1-X3 with its checker', () => {
    expect(register.registerVersion).toBe(1);
    const rules = register.oracles.flatMap(o => o.rules);
    for (const rule of ['DL01', 'DL02', 'DL03', 'DL04', 'DL05', 'DL06', 'DL07', 'DL08', 'DL09', 'DL10', 'X1', 'X2', 'X3']) expect(rules, rule).toContain(rule);
    for (const oracle of register.oracles) {
      expect(oracle.checker.result.failed, oracle.id).toBe(0);
      expect(oracle.checker.result.passed, oracle.id).toBeGreaterThan(0);
      expect(oracle.checker.path).toMatch(/^tests\/(content|services)\/.+\.test\.ts$/);
    }
  });
  it('lists every file beneath tests/fixtures/spec002', () => {
    const registered = [...register.oracles, ...register.support].map(entry => entry.path).sort();
    expect(walk('tests/fixtures/spec002/').sort()).toEqual(registered);
  });
  it.each(identities.map(entry => [entry.path, entry] as const))('%s matches its recorded bytes, git blob and SHA-256', (_path, entry) => {
    const data = read(entry.path);
    expect(data.length, 'bytes').toBe(entry.bytes);
    expect(blob(data), 'git blob').toBe(entry.gitBlob);
    expect(sha256(data), 'sha256').toBe(entry.sha256);
  });
  it('binds the complete Volume II credit index to a descendant of the independent oracle snapshot', () => {
    // Volume II now credits the independent published history in its
    // colophon. The independent root preserves the same files.
    const credits = JSON.parse(read('assets-src/spec007/credits.json').toString('utf8'));
    const sources = JSON.parse(read('src/manual/edition-sources.json').toString('utf8'));
    expect(read('src/manual/reference.ts').toString('utf8')).toContain("node('code', sources.ironCity)");
    expect(sources.ironCity).toBe('fedd7a9cd569e0d1146b6cbb7a7b1a62275f8ad8');
    expect(credits.sources.ironCity).toBe(sources.ironCity);
    const pin = credits.sources.ironCity;
    const {revision} = JSON.parse(read('assets-src/iron-city-source-index.json').toString('utf8')) as {revision: string};
    expect(revision).toBe('54ac99c3bbdd04642dccc01cc2d462df77c6e9da');
    execFileSync('git', ['merge-base', '--is-ancestor', pin, revision], { cwd: root });
    expect(register.frozen.creditedCommit).toBe('e10905e8195d5baad248ca6dc7d91764e329c81a');
    for (const [from, to] of [['e49701530f15171b20125071c2ae69ca1d212401', revision], [revision, 'HEAD']] as const) {
      expect(() => execFileSync('git', ['merge-base', '--is-ancestor', from, to], { cwd: root })).not.toThrow();
    }
    const atCredit = execFileSync('git', ['ls-tree', '-r', revision, '--', ...identities.map(row => row.path)],
      { cwd: root, encoding: 'utf8' });
    for (const entry of identities) expect(atCredit.split('\n')).toContain(`100644 blob ${entry.gitBlob}\t${entry.path}`);
  });
  it('shows each oracle was committed in the independent distribution root exactly as it is on disk', () => {
    for (const oracle of register.oracles) {
      const committed = execFileSync('git', ['rev-parse', 'e49701530f15171b20125071c2ae69ca1d212401:' + oracle.path], { cwd: root, encoding: 'utf8' }).trim();
      expect(committed, oracle.id).toBe(oracle.gitBlob);
    }
  });
});
