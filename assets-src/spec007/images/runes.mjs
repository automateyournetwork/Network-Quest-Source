// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The Dominion rune legend, run from the repository root.
//   node assets-src/spec007/images/runes.mjs draw     rewrites runes.svg from the strokes in runes.json
//   node assets-src/spec007/images/runes.mjs export   renders the saved runes.svg to the game WebP and pins both
//   node assets-src/spec007/images/runes.mjs          checks the pinned files
// Export reads the SVG as saved, so careful hand edits survive. Draw overwrites them.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const register = 'assets-src/spec007/images/runes.json';
const book = JSON.parse(readFileSync(register, 'utf8'));
const { sheet } = book;
const { columns, tile: [width, height], step, digitX, runeX, digitStep, runeStep, digitStroke, runeStroke } = sheet;
const size = [columns * width, book.runes.length / columns * height];
const pin = path => {
  const data = readFileSync(path);
  return { path, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
};

// Points 0 to 8 run left to right, top to bottom.
const trace = (strokes, x, across) => strokes.map(stroke => 'M' + [...stroke].map(n =>
  (x + (n % 3 - 1) * across) + ' ' + (height / 2 + (Math.floor(n / 3) - 1) * step)).join('L')).join('');

function draw() {
  const tiles = book.runes.map(({ digit, path, plain }, i) => {
    const x = i % columns * width, y = Math.floor(i / columns) * height;
    return ` <g id="rune-${digit}" transform="translate(${x} ${y})">
  <title>${digit}</title>
  <use href="#tile"/>
  <path class="digit" d="${trace([...plain].map(k => book.segments[k]), digitX, digitStep)}"/>
  <path class="rune" d="${trace([path], runeX, runeStep)}"/>
 </g>`;
  });
  writeFileSync(book.files.source.path, `<!-- Copyright 2026 John Capobianco. SPDX-License-Identifier: CC-BY-4.0.
     Dominion rune legend. The strokes come from the W21 tower. See runes.json. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size.join(' ')}" width="${size[0]}" height="${size[1]}">
 <style>
  .digit, .rune { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .digit { stroke: #ffe396; stroke-width: ${digitStroke}; }
  .rune { stroke: #8ff3ea; stroke-width: ${runeStroke}; }
 </style>
 <defs>
  <g id="tile">
   <path d="M0 0H${width}V${height}H0Z" fill="#0b1030"/>
   <path d="M20 6H${width - 6}V${height - 20}L${width - 20} ${height - 6}H6V20Z" fill="#161d4a" stroke="#4b57a6" stroke-width="3"/>
   <path d="M28 ${height - 13}H${width - 28}" stroke="#c98f3c" stroke-width="5"/>
  </g>
 </defs>
${tiles.join('\n')}
</svg>
`);
}

async function render() {
  const { chromium } = await import('@playwright/test');
  const folder = mkdtempSync(join(tmpdir(), 'nq-runes-'));
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  try {
    const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
    await page.setContent('<style>body{margin:0}svg{display:block}</style>' + readFileSync(book.files.source.path, 'utf8'));
    await page.screenshot({ path: join(folder, 'legend.png') });
    execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', '-metadata', 'none', join(folder, 'legend.png'), '-o', book.files.export.path]);
  } finally {
    await browser.close();
    rmSync(folder, { recursive: true });
  }
  for (const key of ['source', 'export']) book.files[key] = pin(book.files[key].path);
  writeFileSync(register, JSON.stringify(book, null, 2) + '\n');
}

const [command] = process.argv.slice(2);
assert.ok([undefined, 'draw', 'export'].includes(command), 'Use draw, export or no argument');
if (command === 'draw') draw();
else if (command === 'export') await render();
else for (const file of Object.values(book.files)) assert.deepEqual(pin(file.path), file);
console.log(command ?? 'verified', size.join(' x '));
