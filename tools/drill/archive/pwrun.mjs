// F33: run the repository's guide Playwright suites against the EXTRACTED archive served by the isolated fixture.
import { commercialArchive, startFixture, spki, REPO } from './lib.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const [pkg, root, outDir, mode = 'tls', grep = ''] = process.argv.slice(2);
const commercial = commercialArchive(pkg);
const f = await startFixture(pkg, root, commercial);
fs.mkdirSync(outDir, { recursive: true });
const cfg = outDir + '/playwright.archive.config.mjs';
fs.writeFileSync(cfg, `
import { createRequire } from 'node:module';
const require = createRequire(${JSON.stringify(REPO + '/')});
const { devices } = require('@playwright/test');
const specs = ['**/player-guides.spec.ts', '**/in-game-guides.spec.ts'];
export default {
  testDir: ${JSON.stringify(REPO + '/tests/e2e')}, outputDir: ${JSON.stringify(outDir + '/results')},
  forbidOnly: true, fullyParallel: true, workers: 1, retries: 0, timeout: 20000, expect: { timeout: 5000 }, reporter: [['list'], ['json', { outputFile: ${JSON.stringify(outDir + '/report.json')} }]],
  use: { baseURL: ${JSON.stringify((mode === 'http' ? 'http://127.0.0.1:' + f.phpPort : f.origin) + f.base)}, ignoreHTTPSErrors: true, trace: 'off', screenshot: 'off' },
  projects: [
    { name: 'chromium-archive', testMatch: specs, use: { ...devices['Desktop Chrome'], ignoreHTTPSErrors: false, launchOptions: { args: ['--mute-audio', '--ignore-certificate-errors-spki-list=${spki(f.ca)}'] } } },
    { name: 'firefox-archive', testMatch: specs, use: { ...devices['Desktop Firefox'], launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } } } },
  ],
};`);
// A browser-specific pin covers Chromium popup downloads. The separate
// Node HTTP client must also trust this fixture's one-use TLS certificate.
// The suites set their own mute preferences. Do not let the general-purpose
// preload overwrite Playwright's complete launch arguments in this child.
const env = { ...process.env, NODE_EXTRA_CA_CERTS: f.ca, NQ_ARCHIVE_GUIDES: '1', NQ_COMMERCIAL_GUIDES: commercial ? '1' : '0' };
if (env.NODE_OPTIONS === '--require=' + REPO + '/tests/release/mute-test-browsers.cjs') delete env.NODE_OPTIONS;
const child = spawn(process.execPath, [REPO + '/node_modules/@playwright/test/cli.js', 'test', '-c', cfg, ...(grep ? ['--grep', grep] : [])], { cwd: REPO, stdio: 'inherit', env });
const code = await new Promise(r => child.on('exit', r));
await f.stop();
console.log('playwright exit', code);
process.exit(code ?? 1);
