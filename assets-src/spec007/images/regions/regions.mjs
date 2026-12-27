// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The seven region title cards, run from the repository root.
//   node assets-src/spec007/images/regions/regions.mjs export   renders each saved SVG to its game WebP and pins both
//   node assets-src/spec007/images/regions/regions.mjs          checks the pinned files
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const register = 'assets-src/spec007/images/regions/regions.json';
const book = JSON.parse(readFileSync(register, 'utf8'));
const [width, height] = book.size;
const pin = path => {
  const data = readFileSync(path);
  return { path, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
};

async function render() {
  const { chromium } = await import('@playwright/test');
  const folder = mkdtempSync(join(tmpdir(), 'nq-regions-'));
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  mkdirSync('public/assets/spec007/images/regions', { recursive: true });
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    for (const card of book.cards) {
      const still = join(folder, card.region + '.png');
      await page.setContent('<style>body{margin:0}svg{display:block}</style>' + readFileSync(card.source.path, 'utf8'));
      await page.screenshot({ path: still });
      execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', '-metadata', 'none', still, '-o', card.export.path]);
      card.source = pin(card.source.path);
      card.export = pin(card.export.path);
    }
  } finally {
    await browser.close();
    rmSync(folder, { recursive: true });
  }
  writeFileSync(register, JSON.stringify(book, null, 2) + '\n');
}

const [command] = process.argv.slice(2);
assert.ok([undefined, 'export'].includes(command), 'Use export or no argument');
if (command) await render();
else for (const card of book.cards) for (const file of [card.source, card.export]) assert.deepEqual(pin(file.path), file);
console.log(command ?? 'verified', book.cards.length, 'cards', width + ' x ' + height);
