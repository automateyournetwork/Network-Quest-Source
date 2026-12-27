// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Retain the isolated output guard for historical guide rehearsals.
// All three reader entries now come from the ordinary game build.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import release from './vite.config.ts';

const root = path.resolve(fileURLToPath(new URL('.', import.meta.url)));

export default defineConfig(mergeConfig(release, {
  plugins: [{
    name: 'network-quest-draft-guides',
    configResolved(config: { command: string; build: { outDir: string } }) {
      const target = path.relative(path.join(root, '.local'), path.resolve(root, config.build.outDir));
      if (config.command === 'build' && (!target || target.startsWith('..'))) {
        throw new Error('Guide rehearsals must build inside .local. Use --outDir.');
      }
    },
  }],
}));
