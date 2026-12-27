// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Build the real game page (owner-save/main.ts) in memory and serve it, plus the public media,
// under the production-shaped base path. Nothing is written to disk.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type Connect } from 'vite';

export const gameBase = '/arcade/play/network-quest/';
export const apiBase = gameBase + 'api/v1';
const here = (name: string) => fileURLToPath(new URL(name, import.meta.url));
// A comparison build may name another checkout of the game (a read-only baseline copy). It needs the same
// owner-save/main.ts beside its own src. Unset, this is the working tree.
const root = process.env['NQ_OWNER_SAVE_ROOT'] ?? here('../../../../../');
const publicDirectory = join(root, 'public');
const types: Record<string, string> = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.css': 'text/css', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4', '.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.wav': 'audio/wav', '.pdf': 'application/pdf' };

export async function buildOwnerSaveFrontend(
  mode: 'save' | 'review' = 'save', identify?: (sha256: string) => void,
): Promise<Connect.NextHandleFunction> {
  // Build actual HTML entries so each reader gets only its own styles and scripts.
  // The simulated sign-in and unrestricted Wilderness remain local to this fixture.
  const guide = existsSync(join(root, 'manual/wilderness/index.html'));
  const input = ['index.html', 'manual/index.html', 'manual/iron-city/index.html'];
  if (guide) input.push('manual/wilderness/index.html');
  const built = await build({
    root, configFile: false, envDir: false, publicDir: false, base: gameBase, logLevel: 'error',
    plugins: [{ name: 'local-owner-trial', transformIndexHtml: { order: 'pre', handler(html, ctx) {
      if (ctx.filename !== join(root, 'index.html')) return html;
      if (!html.includes('src="/src/main.ts"')) throw Error('Unknown title entry.');
      const entry = mode === 'review' ? 'roam-entry' : 'owner-save/main';
      return html.replace('src="/src/main.ts"', `src="/tests/e2e/support/wilderness/${entry}.ts"`);
    } } }],
    define: { 'import.meta.env.VITE_API_BASE': JSON.stringify(apiBase), 'import.meta.env.VITE_EPISODE_ONE_EDITION': '""',
      'import.meta.env.VITE_WILDERNESS_GUIDE': guide ? '"local"' : 'undefined' },
    build: { write: false, target: 'es2022', chunkSizeWarningLimit: 100000, rolldownOptions: { input: input.map(name => join(root, name)) } },
  });
  const result = Array.isArray(built) ? built[0]! : built;
  if (!('output' in result)) throw new Error('Expected one static browser bundle.');
  const { output } = result;
  if (identify) {
    // Bind observations to the actual in-memory HTML, code and styles.
    // The media desk and the downloadable game have independent identities.
    const rows = output.map(file => [
      file.fileName,
      createHash('sha256').update(file.type === 'chunk' ? file.code : file.source).digest('hex'),
    ] as const).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    identify(createHash('sha256').update(JSON.stringify(rows)).digest('hex'));
  }
  return (req, res, next) => {
    const path = req.url?.split('?')[0] ?? '';
    const target = path.endsWith('/') ? path + 'index.html' : path;
    const asset = output.find(row => target === gameBase + row.fileName);
    if (asset) {
      const type = types[extname(asset.fileName)] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type }).end(asset.type === 'chunk' ? asset.code : asset.source);
      return;
    }
    if (path.startsWith(gameBase) && !path.startsWith(apiBase)) {
      let relative: string;
      try { relative = decodeURIComponent(path.slice(gameBase.length)); } catch { return next(); }
      const file = normalize(join(publicDirectory, relative));
      if (relative && file.startsWith(publicDirectory + sep) && existsSync(file) && statSync(file).isFile()) {
        res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
        createReadStream(file).pipe(res);
        return;
      }
    }
    next();
  };
}
