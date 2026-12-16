// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// LOCAL ISOLATED. Runs the repository's PHPUnit service suites against the PRIVATE SERVICE SOURCE OF AN EXTRACTED RELEASE ARCHIVE.
// Usage: node tools/drill/archive/service-tests.mjs EXTRACTED_ARCHIVE NEW_WORK_DIRECTORY [phpunit arguments]
// The work directory must be new and must NOT be under /tmp (the suites refuse a temp directory inside their own tree's parent).
// Only code under test comes from the archive (server/src, migrations, content, recovery, bin, public, the two save contracts and the
// production vendor tree). Tests, fixtures and the dev vendor tree (PHPUnit) come from the checkout. Three suites that exercise
// repository tools or the repository's git history rather than the packaged service are left out: MeasurementHarnessTest, ReleaseDrillsTest and RecoveryTest.
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const [pkg, work, ...extra] = process.argv.slice(2);
if (!pkg || !work || existsSync(work) || work.startsWith('/tmp') || work.startsWith('/private/tmp')) { console.error('Usage: service-tests.mjs EXTRACTED_ARCHIVE NEW_WORK_DIRECTORY (outside /tmp) [phpunit args]'); process.exit(2); }
const repo = process.cwd();
const archive = path.resolve(pkg, 'private');
const server = path.join(path.resolve(work), 'server');
mkdirSync(server, { recursive: true });
for (const dir of ['src', 'migrations', 'content', 'recovery', 'public', 'bin']) cpSync(path.join(archive, 'server', dir), path.join(server, dir), { recursive: true });
for (const file of ['composer.json', 'composer.lock']) cpSync(path.join(archive, 'server', file), path.join(server, file));
cpSync(path.join(repo, 'server/phpunit.xml'), path.join(server, 'phpunit.xml'));
cpSync(path.join(repo, 'server/tests'), path.join(server, 'tests'), { recursive: true });
for (const name of ['MeasurementHarnessTest.php', 'ReleaseDrillsTest.php', 'RecoveryTest.php']) rmSync(path.join(server, 'tests', name));
symlinkSync(path.join(repo, 'server/vendor'), path.join(server, 'vendor'));
for (const name of ['tests', 'content', 'tools', 'SPEC.md', 'src', 'node_modules', 'package.json', 'tsconfig.json', 'vite.config.ts', 'vitest.config.ts', 'assets-src']) symlinkSync(path.join(repo, name), path.join(path.resolve(work), name));
// Specifications are test data, but the two save contract schemas the service loads must come from the archive:
// the checkout copies are removed first so an archive that lacks them fails here.
cpSync(path.join(repo, 'specs'), path.join(path.resolve(work), 'specs'), { recursive: true });
for (const file of ['001-physical-layer-underworld/contracts/save.schema.json', '002-data-link-iron-city/contracts/save-v2.schema.json']) rmSync(path.join(path.resolve(work), 'specs', file));
cpSync(path.join(archive, 'specs'), path.join(path.resolve(work), 'specs'), { recursive: true });
const env = { ...process.env, NQ_TEST_NODE_BIN: process.env.NQ_TEST_NODE_BIN ?? path.join(repo, '.runtime/node-v26.13.1-darwin-arm64/bin/node') };
const result = spawnSync(process.env.NQ_PHP_BIN ?? 'php', [path.join(server, 'vendor/bin/phpunit'), ...extra], { cwd: server, env, stdio: 'inherit' });
process.exit(result.status ?? 1);
