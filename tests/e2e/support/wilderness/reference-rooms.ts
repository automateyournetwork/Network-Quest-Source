// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

export type ReferenceRoom = 'W05' | 'W21';
const base = '/arcade/play/network-quest/';
const mime = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.mp3': 'audio/mpeg',
}));

async function bundle() {
  const entry = fileURLToPath(new URL('./index.html', import.meta.url));
  const result = await build({
    base, configFile: false, envDir: false, publicDir: false, logLevel: 'error',
    plugins: [{
      name: 'reference-rooms',
      transformIndexHtml: { order: 'pre', handler: html => html.replace('./guest.ts', './reference-entry.ts') },
    }],
    build: { write: false, target: 'es2022', rolldownOptions: { input: entry } },
  });
  const files = new Map<string, Buffer>();
  assert.ok('output' in result);
  for (const file of result.output) {
    files.set(base + (file.fileName.endsWith('.html') ? 'index.html' : file.fileName),
      Buffer.from(file.type === 'chunk' ? file.code : file.source));
  }
  // An explicit read-only allowlist. No filesystem paths come from the client.
  for (const path of [
    'models/CH01.glb', 'models/CH03.glb', 'spec002/characters/arp-seal/rig.glb',
    'spec002/images/portraits/arp-seal.webp', 'spec007/rooms/W05/room.glb', 'spec007/rooms/W21/room.glb',
  ]) files.set(base + 'assets/' + path, readFileSync('public/assets/' + path));
  for (const folder of ['layers', 'portraits']) {
    const path = 'assets/spec007/images/' + folder + '/';
    for (const name of readdirSync('public/' + path).filter(name => name.endsWith('.webp'))) {
      files.set(base + path + name, readFileSync('public/' + path + name));
    }
  }
  for (const code of ['W05', 'W21']) {
    const folder = 'assets-src/spec007/audio/web/' + code + '/';
    for (const name of readdirSync(folder).filter(name => name.endsWith('.mp3'))) {
      files.set(base + 'assets/spec007/audio/' + code + '/' + name, readFileSync(folder + name));
    }
  }
  return files;
}

/** Single in-memory origin per test worker. The optional link shares 20 Mb/s
 * across all connections. Each request incurs 50 ms before the first byte. */
export async function serveReferenceRooms({ profile = false } = {}) {
  const files = await bundle();
  const resources = new Map([...files].map(([path, file]) => {
    const type = mime.get(extname(path));
    assert.ok(type, path);
    const compressed = gzipSync(file, { level: 9 });
    const gzip = compressed.length < file.length;
    const body = gzip ? compressed : file;
    const sha256 = createHash('sha256').update(file).digest('hex');
    return [path, { type, gzip, body, sha256, raw: file.length }];
  }));
  const inventory = [...resources].map(([path, { raw, sha256, gzip, body }]) =>
    ({ path, raw, sha256, gzip, encoded: body.length }));
  const requests: string[] = [];
  let next = 0, active = 0;
  const server = createServer(async (req, res) => {
    const path = req.url?.split('?')[0] ?? '';
    const resource = resources.get(path);
    if (req.method !== 'GET' || !resource) {
      res.writeHead(path === '/favicon.ico' ? 204 : 404).end();
      return;
    }
    requests.push(path);
    const { body, gzip, type } = resource;
    if (profile) await delay(50);
    res.writeHead(200, {
      'Content-Type': type, 'Content-Length': body.length, ...(gzip && { 'Content-Encoding': 'gzip' }),
      'Cache-Control': path.endsWith('.html') ? 'no-store' : 'private, max-age=3600',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:",
    });
    if (!profile) { res.end(body); return; }
    res.flushHeaders();
    if (!active++) next = performance.now();
    // Each response reserves at most 10 ms of the shared wire at a time.
    // Use absolute deadlines so timer rounding cannot accumulate by chunk.
    for (let start = 0; start < body.length && !res.destroyed; start += 25_000) {
      const slice = body.subarray(start, start + 25_000);
      next += slice.length / 2500;
      await delay(Math.max(1, Math.ceil(next - performance.now())));
      if (!res.destroyed) res.write(slice);
    }
    active--;
    res.end();
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return {
    url: (code: ReferenceRoom) => 'http://127.0.0.1:' + address.port + base + 'index.html?' + code,
    inventory, requests,
    close: () => new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
      server.closeAllConnections();
    }),
  };
}
