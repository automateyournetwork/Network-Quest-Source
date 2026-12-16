// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// From the repository root with the project runtime and Playwright Chromium installed:
// node assets-src/spec001a/render-bench.mjs
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = path.join(root, 'public/guides/bench');
const cacheDir = await mkdtemp(path.join(root, 'node_modules/nq-bench-render-'));
const inputs = [
  { room: 'R03', id: 'PR021', folder: 'R03-R04' },
  { room: 'R05', id: 'PR043', folder: 'R05-R06' },
  { room: 'R07', id: 'PR061', folder: 'R07-R08' }
];
async function fingerprint(file) {
  return { path: file, sha256: createHash('sha256').update(await readFile(path.join(root, file))).digest('hex') };
}

const server = await createServer({ root, cacheDir, logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } });
let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}${server.config.base}`;
  browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 660 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  // Establish the local origin without starting a game or reading a player session.
  await page.goto(base + 'manual/');
  await mkdir(out, { recursive: true });
  const specimens = [];
  for (const { id, room, folder } of inputs) {
    const roomRecord = JSON.parse(await readFile(path.join(root, 'content/spec001/rooms', room + '.json'), 'utf8'));
    const source = roomRecord.mediaBindings.find(binding => binding.assetId === 'spec001:ASSET-' + id && binding.use === 'prop-placement').exportPath;
    const bytes = await page.evaluate(async ({ base, source }) => {
      const host = document.createElement('div');
      host.style.cssText = 'width:960px;height:600px;padding:0;border:0';
      document.body.replaceChildren(host);
      const stop = new AbortController();
      try {
        const { mountBenchViewer } = await import(base + 'src/manual/bench-viewer.ts');
        const view = await mountBenchViewer(host, base + source.slice('public/'.length), stop.signal, () => { throw new Error('Lost rendering context'); });
        view.reset();
        const canvas = host.querySelector('canvas');
        const pixels = document.createElement('canvas');
        pixels.width = canvas.width; pixels.height = canvas.height;
        const ctx = pixels.getContext('2d');
        ctx.drawImage(canvas, 0, 0);
        const rgba = ctx.getImageData(0, 0, pixels.width, pixels.height).data;
        let painted = 0;
        for (let i = 3; i < rgba.length; i += 4) if (rgba[i] >= 128) painted++;
        if (painted < 6000) throw new Error('Specimen did not fill its frame');
        return pixels.toDataURL('image/webp', .94).split(',')[1];
      } finally { stop.abort(); }
    }, { base, source });
    const output = 'public/guides/bench/' + id + '.webp';
    await writeFile(path.join(root, output), Buffer.from(bytes, 'base64'));
    specimens.push({ id, room, source: await fingerprint(`assets-src/props/${folder}/${id}.blend`), model: await fingerprint(source), plate: await fingerprint(output) });
  }
  const manifest = {
    credit: 'Network Quest / John Capobianco',
    license: 'CC BY 4.0 to the extent the project controls the source rights',
    method: 'Transparent 960 × 600 stills rendered from the shipped Blender exports with the inspection bench’s default camera and lighting. The WebGL canvas was copied directly to a WebP image.',
    chromium: browser.version(),
    generator: await fingerprint('assets-src/spec001a/render-bench.mjs'),
    viewer: await fingerprint('src/manual/bench-viewer.ts'), specimens
  };
  await writeFile(path.join(root, 'assets-src/spec001a/bench-plates.json'), JSON.stringify(manifest, null, 2) + '\n');
} finally {
  await browser?.close();
  await server.close();
  await rm(cacheDir, { recursive: true, force: true });
}
