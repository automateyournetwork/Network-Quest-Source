// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Binds each Spec002 oracle checker to the repository code and data it exercises (F35).
//
// docs/evidence/spec002/candidate.json identifies the expected-answer files and the checker files.
// That leaves the domain code the checkers run against bound only by the source commit. This tool
// walks each checker's relative imports (static, dynamic and re-exports) to a fixed point and
// records the SHA-256 of every file reached outside tests/fixtures/spec002, which candidate.json
// already pins. A check that passes on one tree therefore names the exact code it passed on.
//
//   node tools/oracle-binding.ts            verify against docs/evidence/spec002/oracle-binding.json
//   node tools/oracle-binding.ts --write    regenerate it after reviewed changes to that code
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const bindingPath = 'docs/evidence/spec002/oracle-binding.json';
const registerPath = 'docs/evidence/spec002/candidate.json';
const registered = 'tests/fixtures/spec002/';
const specifier = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+)\1/g;
const candidates = (base: string) => [base, `${base}.ts`, `${base}.mjs`, `${base}.json`, join(base, 'index.ts')];

export type Binding = { checker: string; files: { path: string; sha256: string; bytes: number }[]; closureSha256: string };

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');

function closure(entry: string): string[] {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length) {
    const path = queue.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    if (!/\.(?:ts|mjs)$/.test(path)) continue;
    const text = readFileSync(join(root, path), 'utf8');
    for (const match of text.matchAll(specifier)) {
      const base = relative(root, resolve(root, dirname(path), match[2]!));
      if (base.startsWith('..')) throw new Error(`Import leaves the repository: ${path} -> ${match[2]}`);
      const found = candidates(base).find(file => existsSync(join(root, file)) && statSync(join(root, file)).isFile());
      if (!found) throw new Error(`Unresolved import in ${path}: ${match[2]}`);
      queue.push(found);
    }
  }
  return [...seen];
}

export function computeBindings(): { runtime: Record<string, string>; bindings: Binding[] } {
  const register = JSON.parse(readFileSync(join(root, registerPath), 'utf8')) as {
    frozen: { runtime: Record<string, string> }; oracles: { checker: { path: string } }[];
  };
  const checkers = [...new Set(register.oracles.map(o => o.checker.path))].sort();
  const bindings = checkers.map(checker => {
    const files = closure(checker).filter(path => path !== checker && !path.startsWith(registered)).sort().map(path => {
      const data = readFileSync(join(root, path));
      return { path, sha256: sha256(data), bytes: data.length };
    });
    return { checker, files, closureSha256: sha256(Buffer.from(files.map(f => `${f.sha256}  ${f.path}\n`).join(''))) };
  });
  return { runtime: register.frozen.runtime, bindings };
}

const serialize = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const computed = serialize({
    note: 'Repository code and data each Spec002 checker imports, outside tests/fixtures/spec002 (pinned by candidate.json). Regenerate with node tools/oracle-binding.ts --write after reviewed changes.',
    ...computeBindings(),
  });
  if (process.argv.includes('--write')) writeFileSync(join(root, bindingPath), computed);
  else if (readFileSync(join(root, bindingPath), 'utf8') !== computed) {
    console.error(`Oracle code binding differs from ${bindingPath}. Review the change, then run: node tools/oracle-binding.ts --write`);
    process.exitCode = 1;
  }
  if (!process.exitCode) console.log(`Bound ${computeBindings().bindings.length} checkers.`);
}
