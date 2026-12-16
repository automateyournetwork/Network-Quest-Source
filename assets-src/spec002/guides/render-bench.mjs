// Copyright 2026 John Capobianco / Network Quest. SPDX-License-Identifier: Apache-2.0
// node assets-src/spec002/guides/render-bench.mjs FRESH_OUTPUT_DIRECTORY
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { build } from 'vite';
import { faceElevation, instruments, modelPath, platePath } from '../../../src/manual/iron-city/bench-poses.ts';

assert.equal(process.argv.length, 3, 'Specify a fresh output directory.');
const out = resolve(process.argv[2]);
mkdirSync(out);
process.chdir(resolve(import.meta.dirname, '../../..'));
const guides = 'assets-src/spec002/guides/';
const studio = 'src/manual/iron-city/';
const inventory = 'assets-src/spec002/asset-manifest.json';
const atlas = guides + 'room-plates.json';
const viewer = studio + 'bench-viewer.ts';
const records = ['C01-C03', 'C04-C06', 'C07-C09'].map(batch => 'assets-src/spec002/props/' + batch + '.json');
const read = path => JSON.parse(readFileSync(path));
const fingerprint = (path, data = readFileSync(path)) =>
  ({ path, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
function stage(path, data) {
  const file = join(out, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data, { flag: 'wx' });
  return fingerprint(path, data);
}

const slots = read(inventory).additionalRenditions.filter(entry => entry.batch === 'T135');
const rooms = read(atlas).rooms;
const props = records.flatMap(path => read(path).assets);
assert.equal(slots.length, instruments.length);
const inputs = [inventory, ...records, atlas, studio + 'bench-poses.ts', viewer, guides + 'render-bench.mjs',
  'package-lock.json'].map(path => fingerprint(path));
const compiled = await build({
  configFile: false, envDir: false, envPrefix: [], publicDir: false, logLevel: 'error',
  build: { target: 'es2022', write: false, lib: { entry: viewer, formats: ['es'] } },
});
const script = [compiled].flat().flatMap(bundle => bundle.output).find(chunk => chunk.isEntry);
const width = 960, height = 600;
const origin = 'https://bench.invalid/';
const encoder = execFileSync('cwebp', ['-version'], { encoding: 'utf8' }).trim();
const options = ['-quiet', '-lossless', '-z', '6'];
const specimens = [];
const browser = await chromium.launch({ headless: true,
  args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const pose of instruments) {
    const { id, room, anchor } = pose;
    const assetId = 'spec002:ASSET-' + id;
    const roomId = 'spec002:' + room;
    const slot = slots.find(entry => entry.derivedFrom[0] === assetId);
    const prop = props.find(entry => entry.assetId === assetId);
    const placement = rooms.find(entry => entry.roomId === roomId);
    const fitted = placement.props.find(entry => entry.assetId === assetId);
    const source = fingerprint(prop.source), model = fingerprint(prop.export);
    assert.deepEqual([slot.source, slot.export, slot.roomId, prop.roomId, prop.anchor, prop.camera, model.path],
      [source.path, 'public/' + platePath(pose), roomId, roomId, anchor, placement.camera.name, 'public/' + modelPath(pose)]);
    assert.deepEqual([source.sha256, model.sha256], [prop.sourceSha256, prop.exportSha256]);
    assert.deepEqual([fitted.source, fitted.model, fitted.anchor, fitted.enabled], [source, model, anchor, true]);
    assert(fitted.pixels > 0);

    // Same player renderer, local model and default reset angle. No server,
    // live session, audio output, animation, third-party art or network.
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1,
      serviceWorkers: 'block', reducedMotion: 'reduce' });
    const modelURL = origin + modelPath(pose);
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url === origin) return route.fulfill({ contentType: 'text/html',
        body: '<!doctype html><style>body{margin:0;height:100vh}canvas{display:block;width:100%;height:100%}</style><body>' });
      if (url === origin + 'stage.js') return route.fulfill({ contentType: 'text/javascript', body: script.code });
      if (url === modelURL) return route.fulfill({ path: model.path });
      return route.abort();
    });
    await page.goto(origin);
    const png = await page.evaluate(async ({ pose, modelURL }) => {
      const { openInstrument } = await import('./stage.js');
      const stop = new AbortController();
      try {
        const view = await openInstrument(document.body, pose, modelURL, stop.signal, () => stop.abort());
        view.reset();
        const result = document.querySelector('canvas').toDataURL('image/png');
        return result.split(',')[1];
      } finally { stop.abort(); }
    }, { pose, modelURL });
    await page.close();
    const webp = execFileSync('cwebp', [...options, '-o', '-', '--', '-'], { input: Buffer.from(png, 'base64') });
    const plate = stage(slot.export, webp);
    specimens.push({ id, roomId, assetId, source, model,
      placement: { camera: prop.camera, anchor, offsetGltf: prop.offsetGltf, xy: fitted.xy, visiblePixels: fitted.pixels },
      pose, plate: { assetId: slot.assetId, ...plate, width, height } });
    console.log(id, plate.sha256, plate.bytes);
  }
  assert.equal(new Set(specimens.map(row => row.plate.sha256)).size, slots.length);
  const result = {
    credit: 'John Capobianco / Network Quest, 2026. Codex-assisted original Blender art and guide derivatives.',
    license: 'CC-BY-4.0', rights: 'LICENSE-ASSETS', scripts: 'Apache-2.0', externalArt: [],
    method: 'Transparent lossless WebP. The live viewer draws the placed glTF with its baked vertex light and self-shadow. The book supplies the mounting board and cast shadow.',
    camera: { projection: 'orthographic', faceElevation, units: 'degrees', frame: 'yaw and tilt from the engraving normal' },
    chromium: browser.version(), renderer: 'SwiftShader', encoder, options, inputs, specimens,
  };
  stage(guides + 'bench-plates.json', Buffer.from(JSON.stringify(result, null, 2) + '\n'));
} finally { await browser.close(); }
