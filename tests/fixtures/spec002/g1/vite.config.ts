// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/arcade/play/network-quest/',
  publicDir: false,
  envDir: false,
  build: {
    outDir: '.local/iron-city-g1',
    rolldownOptions: { input: fileURLToPath(new URL('./index.html', import.meta.url)) },
    target: 'es2022',
  },
  preview: { host: '127.0.0.1' },
});
