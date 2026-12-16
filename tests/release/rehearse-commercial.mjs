// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, copyFile, mkdir, mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateManifest } from '../../tools/package-release.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [extraction, revision, suite, ...filters] = process.argv.slice(2);
if (!extraction || !/^[0-9a-f]{40}$/.test(revision ?? '') ||
    !['recovery', 'free', 'funded', 'recovery-browser', 'commerce'].includes(suite)) {
  throw Error('Use rehearse-commercial.mjs <extracted-package> <full-source-commit> <recovery|free|funded|recovery-browser|commerce> [Playwright filters]');
}
const pkg = await realpath(extraction);
const gameBase = 'arcade/play/network-quest';
const manifest = JSON.parse(await readFile(path.join(pkg, 'public', gameBase, 'release.json'), 'utf8'));
validateManifest(manifest);
assert.equal(manifest.codeRevision, revision);
assert.equal(manifest.gamePath, '/' + gameBase + '/');
assert.equal(manifest.web?.edition, 'commercial-web');
assert.equal(manifest.web.launchGeneration, 1);
execFileSync('python3', [path.join(root, 'tools/release-archive.py'), 'verify', pkg], { stdio: 'inherit' });

const scratch = path.join(root, '.local/commercial-rehearsal');
await mkdir(scratch, { recursive: true, mode: 0o700 });
assert.equal(await realpath(scratch), scratch);
await chmod(scratch, 0o700);
const temp = await mkdtemp(path.join(scratch, 'run-'));
const php = process.env.NQ_PHP_BIN ?? 'php';
const env = { HOME: process.env.HOME, PATH: process.env.PATH, TMPDIR: temp, NQ_PHP_BIN: php,
  NQ_OPENSSL_BIN: process.env.NQ_OPENSSL_BIN, NQ_CERTUTIL_BIN: process.env.NQ_CERTUTIL_BIN,
  NQ_TEST_NODE_BIN: process.execPath };
try {
  if (suite === 'recovery') {
    // Run the existing populated drills without installing tests into the shipped tree.
    const server = path.join(temp, 'server');
    await mkdir(path.join(server, 'tests'), { recursive: true });
    await mkdir(path.join(temp, 'tests'));
    await copyFile(path.join(root, 'server/tests/RecoveryTest.php'), path.join(server, 'tests/RecoveryTest.php'));
    await symlink(path.join(root, 'server/tests/Support'), path.join(server, 'tests/Support'));
    await symlink(path.join(root, 'tests/fixtures'), path.join(temp, 'tests/fixtures'));
    await symlink(path.join(root, 'specs'), path.join(temp, 'specs'));
    for (const directory of ['src', 'bin']) {
      await symlink(path.join(pkg, 'private/server', directory), path.join(server, directory));
    }
    const cases = ['testCommercialLaunchResetAndRecoveryOnDisposableStores', 'testLaunchRefusesUnknownCampaignsAndMismatchedRestorePoints',
      'testOlderBackupReplaysBothMarkerStatesBeforeRestoredAccountAccess', 'testTwentyFourHourConfirmationExpiresWhileTheMarkerStillProtectsARecoverableCopy',
      'testFailedBackupDoesNotDisplaceKnownGoodCopyAndDisasterNeedsNoLivePrimary'];
    if (existsSync(path.join(pkg, 'private/server/migrations/009_web_order_tax.sql'))) cases.push('testTaxInclusiveRefundSurvivesDrainedRollback');
    execFileSync(php, ['-d', 'sys_temp_dir=' + temp, path.join(root, 'server/vendor/bin/phpunit'),
      '--no-configuration', '--do-not-cache-result', '--filter', cases.join('|'),
      path.join(server, 'tests/RecoveryTest.php')], { cwd: temp, env, stdio: 'inherit' });
  } else {
    const results = await mkdtemp(path.join(scratch, suite + '-results-'));
    execFileSync(process.execPath, [path.join(root, 'node_modules/playwright/cli.js'), 'test', '-c',
      path.join(root, 'tests/release/commercial-save.config.ts'), '--project', suite, ...filters],
    { cwd: root, stdio: 'inherit', env: { ...env, NQ_TEST_RELEASE_PACKAGE: pkg, NQ_REHEARSAL_RESULTS: results,
      NQ_TEST_RELEASE_FUNDED: suite === 'funded' ? '1' : '0',
      NODE_OPTIONS: '--require=' + JSON.stringify(path.join(root, 'tests/release/mute-test-browsers.cjs')) } });
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
