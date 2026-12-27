// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { test as base, expect } from '@playwright/test';
import { build } from 'vite';
import { resolve, relative } from 'node:path';
import { access } from 'node:fs/promises';

export const home = 'http://127.0.0.1/arcade/play/network-quest/';
export const volume = home + 'manual/wilderness/';
export const fixture = home + 'tests/e2e/support/wilderness/index.html';
export const spoiler = home + 'guides/wilderness/faq.txt';

// Keep warning inputs in an in-memory test entry only. The reader itself is
// built from the same HTML, navigation and chapter imports as the local book.
async function books() {
  const built = await build({
    configFile: 'vite.config.ts',
    logLevel: 'error',
    build: {
      write: false, copyPublicDir: false, outDir: '.local/guide-reader-' + process.pid,
      rolldownOptions: { input: { warning: resolve('tests/e2e/support/wilderness/index.html') } },
    },
    plugins: [{ name: 'guide-warnings', enforce: 'pre', transform(_, id) {
      if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import './warnings-page.ts'";
    } }],
  });
  const result = Array.isArray(built) ? built[0] : built;
  if (!result || !('output' in result)) throw Error('Missing book build');
  return new Map(result.output.map(file => [file.fileName, file.type === 'chunk' ? file.code : file.source]));
}

export const test = base.extend<{}, { library: Awaited<ReturnType<typeof books>> }>({
  library: [async ({}, use) => { await use(await books()); }, { scope: 'worker' }],
  page: async ({ page, library }, use) => {
    page.setDefaultTimeout(7_000);
    const faults: string[] = [];
    page.context().on('weberror', error => faults.push(error.error().message));
    await page.context().route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      const refuse = () => {
        faults.push(request.method() + ' ' + url.pathname);
        return route.abort();
      };
      if (request.method() !== 'GET' || !url.href.startsWith(home)) return refuse();
      const asset = decodeURIComponent(url.pathname.slice(new URL(home).pathname.length));
      const name = !asset || asset.endsWith('/') ? asset + 'index.html' : asset;
      const body = library.get(name);
      if (body !== undefined) {
        const contentType = name.endsWith('.html') ? 'text/html;charset=utf-8' :
          name.endsWith('.css') ? 'text/css' : name.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript';
        return route.fulfill({ contentType, body: typeof body === 'string' ? body : Buffer.from(body) });
      }
      if (name === 'api/v1/session') {
        return route.fulfill({ json: { state:'guest', csrfToken:'s'.repeat(43) }, headers: { 'Cache-Control':'no-store' } });
      }
      const file = resolve('public', name);
      const credit = name === 'credits/media.html' || name === 'credits/notices.txt';
      if (relative('public', file).startsWith('..') || (!credit && !/^(guides|assets)\//.test(name))) return refuse();
      try { await access(file); }
      catch { return refuse(); }
      return route.fulfill({ path: file });
    });
    await use(page);
    expect(faults, 'reader errors, writes and unexpected traffic').toEqual([]);
  },
});
