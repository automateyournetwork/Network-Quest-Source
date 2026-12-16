// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';

// Every journey starts its own private PHP and HTTPS listener on ephemeral ports.
export default defineConfig({
  testDir: '../e2e', ...(process.env['NQ_REHEARSAL_RESULTS'] ? { outputDir: process.env['NQ_REHEARSAL_RESULTS'] } : {}),
  fullyParallel: true, workers: 2, timeout: 60_000, forbidOnly: true, retries: 0,
  reporter: 'list', use: { ignoreHTTPSErrors: false, reducedMotion: 'reduce' },
  projects: [
    { name: 'free', testMatch: ['single-save', 'save-dialogs', 'account-settings', 'account-deletion', 'logout'].map(name => '**/' + name + '.spec.ts') },
    { name: 'recovery-browser', testMatch: '**/recovery.spec.ts', grep: /network loss retains the acknowledged slot/ },
    { name: 'funded', testMatch: ['migrations', 'outcomes', 'finished-episode', 'first-repair-route', 'independent-repair-routes', 'repair-routes'].map(name => '**/' + name + '.spec.ts'),
      grepInvert: /guest fatal Retry|guest replacement route|(?:copper|radio) reaches E0[13] with its finished rooms/ },
    { name: 'commerce', testMatch: '**/episode-purchase.spec.ts',
      grep: /commercial release entry|keyboard purchase checks|generation one reconciles all five|commercial guest sees/ },
  ],
});
