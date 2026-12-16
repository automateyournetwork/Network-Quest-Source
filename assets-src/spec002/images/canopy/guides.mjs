// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Run with the repository's pinned Playwright Chromium. No external resources.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 720 }, reducedMotion: 'reduce' });
  await page.route('**/*', route => route.abort());
  for (const character of ['tree', 'switchmaster']) {
    const svg = readFileSync('src/ui/canopy-' + character + '.svg', 'utf8');
    await page.setContent('<!doctype html><style>body{margin:0}svg{display:block;width:720px;height:720px}</style>'+svg);
    await page.locator('svg').screenshot({ path: fileURLToPath(new URL('inputs/' + character + '.png', import.meta.url)) });
  }
} finally { await browser.close(); }
