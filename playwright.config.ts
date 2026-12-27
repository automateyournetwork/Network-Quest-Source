// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { defineConfig, devices } from '@playwright/test';
import { readdirSync, mkdirSync, mkdtempSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const origin = 'http://127.0.0.1:4173';
const staticSpecs = ['underworld-polish.spec.ts', 'episode-preview.spec.ts', 'foundation.spec.ts', 'layered-room.spec.ts', 'player-guides.spec.ts', 'in-game-guides.spec.ts'];
// This guest journey owns an ephemeral built preview and its Firefox process.
const ownedStaticSpecs = ['companions.spec.ts'];
// Account journeys start their own trusted loopback HTTPS bridge and disposable browser profile.
const wildernessSpecs = ['wilderness-diagnostic.spec.ts', 'wilderness-login.spec.ts', 'wilderness-transfer.spec.ts', 'wilderness-resume.spec.ts'];
wildernessSpecs.push('wilderness-performance.spec.ts', 'wilderness-recovery.spec.ts', 'wilderness-warnings.spec.ts', 'wilderness-roam.spec.ts', 'wilderness-guides.spec.ts');
wildernessSpecs.push('wilderness-native.spec.ts', 'wilderness-endings.spec.ts', 'wilderness-optional.spec.ts', 'wilderness-library.spec.ts', 'wilderness-interruption.spec.ts');
const ironCitySpecs = ['iron-city-diagnostic.spec.ts', 'iron-city-canopy-recovery.spec.ts', 'iron-city-field-kits.spec.ts', 'iron-city-endings.spec.ts', 'iron-city-excursions.spec.ts', 'iron-city-recovery.spec.ts', 'cross-realm-recovery.spec.ts', 'iron-city-responsive.spec.ts', 'iron-city-pointers.spec.ts', 'iron-city-accessibility.spec.ts', 'level-two-commerce.spec.ts'];
const httpsSpecs = ['foundation-tls.spec.ts', 'ui-shell.spec.ts', 'presentation.spec.ts', 'guest-introduction.spec.ts', 'verbs-inventory.spec.ts', 'dialogue.spec.ts', 'notebook.spec.ts', 'navigation.spec.ts', 'packet-controls.spec.ts', 'title.spec.ts', 'packet-introduction.spec.ts', 'physical-boundaries.spec.ts', 'introduction-graybox.spec.ts', 'finished-room.spec.ts', 'save-dialogs.spec.ts', 'account-settings.spec.ts', 'single-save.spec.ts', 'logout.spec.ts', 'account-deletion.spec.ts', 'first-repair-route.spec.ts', 'independent-repair-routes.spec.ts'];
httpsSpecs.push('repair-routes.spec.ts', 'outcomes.spec.ts', 'packet-journey.spec.ts', 'optional-activities.spec.ts');
httpsSpecs.push('migrations.spec.ts', 'accessibility.spec.ts', 'recovery.spec.ts');
httpsSpecs.push('responsive-layout.spec.ts');
httpsSpecs.push('finished-episode.spec.ts', 'episode-purchase.spec.ts');
const assigned = new Set([...staticSpecs, ...ownedStaticSpecs, ...httpsSpecs, 'visibility.spec.ts', ...ironCitySpecs, ...wildernessSpecs]);
const browserTests = fileURLToPath(new URL('./tests/e2e', import.meta.url));
// T022/T030 and later journeys must choose an appropriate project explicitly.
// An unassigned new spec is a failure, never a silently omitted green run.
const unassigned = readdirSync(browserTests, { recursive: true, encoding: 'utf8' })
  .filter((file) => !file.split(/[\\/]/).some((part) => ['node_modules', 'vendor', '.local', '.runtime', 'dist', 'build'].includes(part)))
  .filter((file) => /\.(?:spec|test)\.[cm]?[jt]sx?$/.test(file) && !assigned.has(file.replaceAll('\\', '/')));
if (unassigned.length) throw new Error(`Unassigned browser specs: ${unassigned.join(', ')}. Register them in the appropriate Playwright project; API/session journeys require trusted HTTPS.`);

const resultRoot = resolve('.local/test-results');
mkdirSync(resultRoot, { recursive: true });
const outputDir = mkdtempSync(join(resultRoot, 'playwright-'));

// The focused --project=... invocation owns a separate build and loopback preview.
// Keep the shared dist server for combined runs, wildcards and other selections.
const projectFlags = process.argv.filter(arg => arg.startsWith('--project='));
const wildernessOnly = projectFlags.length > 0 && !process.argv.includes('--project')
  && projectFlags.every(arg => arg === '--project=chromium-wilderness' || arg === '--project=firefox-wilderness');

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  testIgnore: ['**/node_modules/**', '**/vendor/**', '**/.local/**', '**/.runtime/**', '**/dist/**', '**/build/**'],
  outputDir,
  forbidOnly: true,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  use: {
    baseURL: `${origin}/arcade/play/network-quest/`,
    ignoreHTTPSErrors: false,
    launchOptions: { args: ['--mute-audio'], firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // Static projects exercise the built shell; the HTTPS project uses its own
  // disposable CA and PHP server. HTTP is never API/session evidence.
  projects: [
    { name: 'chromium-static', testMatch: staticSpecs.map((file) => `**/${file}`), use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox-static', testMatch: staticSpecs.map((file) => `**/${file}`), use: { ...devices['Desktop Firefox'] } },
    { name: 'chromium-iron-city', testMatch: ironCitySpecs.map(file => `**/${file}`), use: {
      ...devices['Desktop Chrome'], headless: true, reducedMotion: 'reduce', launchOptions: { args: ['--mute-audio'] },
    } },
    { name: 'firefox-iron-city', testMatch: ironCitySpecs.map(file => `**/${file}`), use: {
      ...devices['Desktop Firefox'], headless: true, reducedMotion: 'reduce', launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
    } },
    { name: 'firefox-owned-static', testMatch: ownedStaticSpecs.map((file) => `**/${file}`), use: { ...devices['Desktop Firefox'] } },
    { name: 'firefox-local-https', testMatch: httpsSpecs.map((file) => `**/${file}`), grepInvert: /native Chromium tab|full-page axe/, use: { ...devices['Desktop Firefox'] } },
    { name: 'chromium-native-visibility', testMatch: ['**/recovery.spec.ts', '**/visibility.spec.ts'], grep: /native Chromium tab/, use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-accessibility', testMatch: '**/accessibility.spec.ts', grep: /full-page axe/, use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-wilderness', testMatch: wildernessSpecs.map(file => `**/${file}`), use: {
      ...devices['Desktop Chrome'], headless: true, reducedMotion: 'reduce', serviceWorkers: 'block',
      launchOptions: { args: ['--mute-audio'] },
    } },
    { name: 'firefox-wilderness', testMatch: wildernessSpecs.map(file => `**/${file}`), use: {
      ...devices['Desktop Firefox'], headless: true, reducedMotion: 'reduce', serviceWorkers: 'block',
      launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } },
    } },
  ],
  webServer: wildernessOnly ? [] : {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173',
    url: `${origin}/arcade/play/network-quest/`,
    reuseExistingServer: false,
    timeout: 20_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 2_000 },
    // Fix both paths so an inherited public-build override cannot misdirect QA.
    env: {
      VITE_GAME_BASE: '/arcade/play/network-quest/',
      VITE_API_BASE: '/arcade/play/network-quest/api/v1',
    },
  },
});
