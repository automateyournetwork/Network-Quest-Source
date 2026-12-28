// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import process from 'node:process';
import { realpathSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Connect, type Plugin } from 'vite';

const root = path.resolve(fileURLToPath(new URL('.', import.meta.url)));

// Vite's default deny list is retained explicitly: adding a list replaces it.
const privateFiles = [
  '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
  '**/{server,.local,.runtime,.cache,secrets,private-data,player-data,sessions,backups,logs}/**',
  '**/*.{php,sqlite,sqlite3,db,sql,log}', '**/*-wal', '**/*-shm', '**/*-journal',
  '**/auth.json', '**/config.local.*',
];

const episodeRuntimeDocuments = new Set([
  'content/spec007/catalog.json', 'content/spec007/map.json', 'content/spec007/dispatches.json',
  'content/spec007/discoveries.json', 'content/spec007/field-hints.json', 'content/spec007/hints.json',
  'content/spec007/items.json', 'content/spec007/practices.json', 'content/spec007/quests.json',
  'content/spec007/dialogue/W05.json', 'content/spec007/dialogue/W21.json',
  'content/spec002/catalog.json', 'content/spec002/hints.json', 'content/spec002/quay-neighbors.json',
  'content/spec002/exhibits/ipv6-neighbor.json',
  'content/spec002/topologies.json', 'content/spec002/canopy-tree.json', 'content/spec002/canopy-outages.json',
  'content/spec002/dialogue/canopy.json', 'content/spec002/world.json', 'content/spec002/characters.json',
  'content/spec002/exhibits/voice-port.json',
  'content/spec002/rooms/C01.json', 'content/spec002/rooms/C02.json', 'content/spec002/rooms/C03.json',
  'content/spec002/rooms/C04.json', 'content/spec002/rooms/C05.json', 'content/spec002/rooms/C06.json', 'content/spec002/rooms/C07.json',
  'content/spec002/rooms/C08.json', 'content/spec002/rooms/C09.json', 'content/spec002/rooms/C10.json', 'content/spec002/quests/two-byte-letter.json',
  'content/spec002/items/hearing-docket.json',
  'content/spec002/quests/well-heard-stranger.json',
  'content/spec002/rooms/C11.json', 'content/spec002/rooms/C12.json',
  'content/spec002/quests/optical-gangway.json',
  'content/spec002/exhibits/guard-reports.json',
  'content/spec002/quests/neighbor-delivery.json',
  'content/spec002/quests/protection-desk.json', 'content/spec002/endings.json',
  'content/spec002/minigames/practices.json',
]);

function beneath(file: string, directory: string): boolean {
  return file === directory || file.startsWith(`${directory}${path.sep}`);
}

function privatePath(local: string): boolean {
  return local.split('/').some((segment) => segment.startsWith('.') && segment !== '.vite')
    || local.split('/').some((segment) => /^(server|secrets|private-data|player-data|sessions|backups|logs)$/i.test(segment))
    || /(?:\.(?:php|sqlite3?|db|sql|log|crt|pem|key|p12|pfx|cer|der)(?:\.bak)?|-(?:wal|shm|journal))$/i.test(local)
    || /(?:^|\/)(?:auth\.json|config\.local\.[^/]*)$/i.test(local);
}

// Also protects public/ (Vite's fs.deny deliberately does not apply there),
// symlink targets, encoded paths and preview. No general /@fs serving is needed.
function frontendBoundary(preview = false): Connect.NextHandleFunction {
  const roots = (preview ? ['dist'] : ['src', 'public', 'node_modules'])
    .map((name) => path.join(root, name));
  return (req, res, next) => {
    let pathname: string;
    try {
      pathname = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
    } catch {
      res.writeHead(400).end();
      return;
    }
    const local = pathname.startsWith(gameBase) ? pathname.slice(gameBase.length) : '';
    const forbidden = !pathname.startsWith(gameBase) || /[%?#\\\x00-\x1f]/.test(pathname)
      || privatePath(local)
      || local.startsWith('@fs/') || local.startsWith('api/');
    if (forbidden) {
      res.writeHead(404, { 'Cache-Control': 'no-store' }).end();
      return;
    }
    const candidates = preview
      ? [path.join(root, 'dist', local)]
      : [path.join(root, local), path.join(root, 'public', local)];
    for (const candidate of candidates) {
      if (!existsSync(candidate)) continue;
      const resolved = realpathSync(candidate);
      // Authored game data is public source. Development JSON modules need the
      // same canonical-path/private-name protection as source modules; preview
      // still serves the independent built dist tree only.
      const underworldDocument = local.startsWith('content/spec001/')
        && path.extname(candidate) === '.json' && path.extname(resolved) === '.json'
        && beneath(resolved, path.join(root, 'content/spec001'));
      const episodeDocument = episodeRuntimeDocuments.has(local) && resolved === path.join(root, local);
      const authoredContent = !preview && (underworldDocument || episodeDocument);
      const allowed = roots.some((directory) => beneath(resolved, directory))
        || authoredContent
        || (!preview && ['index.html', 'manual', 'manual/index.html', 'manual/iron-city', 'manual/iron-city/index.html', 'manual/wilderness', 'manual/wilderness/index.html'].some(name => resolved === path.join(root, name)))
        || resolved === (preview ? path.join(root, 'dist') : root);
      if (!allowed || privatePath(path.relative(root, resolved))) {
        res.writeHead(404, { 'Cache-Control': 'no-store' }).end();
        return;
      }
    }
    next();
  };
}

function privateBoundary(): Plugin {
  return {
    name: 'network-quest-private-boundary',
    configureServer(server) { server.middlewares.use(frontendBoundary()); },
    configurePreviewServer(server) { server.middlewares.use(frontendBoundary(true)); },
  };
}

// Vite 8.3.8 treats both a key with an undefined value and a failed link
// still in the head as a successful preload. Release both on error so the
// player's next Retry waits for the CSS. Successful and pending loads stay shared.
function retryRoomStyles(): Plugin {
  return {
    name: 'network-quest-retry-room-styles',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (id !== '\0vite/preload-helper.js') return;
      const rejected = /seen\[href\] = void 0;(?=\s*throw err;)/;
      const settled = 'link.removeEventListener("error", handleSettle);';
      if (code.split(rejected).length !== 2 || code.split(settled).length !== 2) {
        this.error('Recheck stylesheet retries in the package smoke test after the Vite upgrade.');
      }
      return {
        code: code.replace(rejected, 'delete seen[href];')
          .replace(settled, settled + ' if (e.type === "error") link.remove();'),
        map: null,
      };
    },
  };
}

// Only public route paths and the official web edition flag are read. Do not load private .env files or expose a
// general environment prefix to the client.
const edition = process.env['VITE_EPISODE_ONE_EDITION'];
if (edition !== undefined && edition !== 'web') throw new Error('Unsupported Episode 1 build edition.');
const gameBase = process.env['VITE_GAME_BASE'] ?? '/arcade/play/network-quest/';
const apiBase = process.env['VITE_API_BASE'] ?? `${gameBase}api/v1`;

if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(gameBase)) {
  throw new Error('VITE_GAME_BASE must be a same-origin path ending in /, with plain path segments.');
}
if (!/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(apiBase)) {
  throw new Error('VITE_API_BASE must be a same-origin path without a trailing /, with plain path segments.');
}

export default defineConfig({
  plugins: [privateBoundary(), retryRoomStyles()],
  base: gameBase,
  envDir: false,
  envPrefix: [],
  define: {
    'import.meta.env.VITE_API_BASE': JSON.stringify(apiBase),
    'import.meta.env.VITE_EPISODE_ONE_EDITION': edition === 'web' ? JSON.stringify(edition) : 'undefined',
  },
  build: {
    outDir: 'dist',
    manifest: true,
    rolldownOptions: {
      input: {
        index: path.join(root, 'index.html'),
        manual: path.join(root, 'manual/index.html'),
        ironCityGuide: path.join(root, 'manual/iron-city/index.html'),
        wildernessGuide: path.join(root, 'manual/wilderness/index.html'),
      },
      // Shared modules such as three.module must keep the package's plain chunk names.
      output: { chunkFileNames: chunk => 'assets/' + chunk.name.replaceAll('.', '-') + '-[hash].js' },
    },
    target: 'es2022',
    sourcemap: false,
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    strictPort: true,
    fs: { strict: true, allow: [root], deny: privateFiles },
  },
  preview: {
    host: '127.0.0.1',
    strictPort: true,
  },
});
