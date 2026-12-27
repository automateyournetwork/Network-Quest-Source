// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The ordinary Vite entry is built in memory. Only the explicitly injected
// edition can bring a pre-earned adventure and a Level 3 grant.
import type { Page, Route } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { build } from 'vite';

const home = '/arcade/play/network-quest/';
const origin = 'https://game.invalid';
export const game = origin + home;

async function bundle(edition: boolean) {
  const outputs = await build({
    logLevel: 'error', build: { write: false, copyPublicDir: false },
    ...(edition && { plugins: [{
      name: 'in-memory-edition',
      transformIndexHtml: { order: 'pre' as const, handler: (html: string) =>
        html.replace('/src/main.ts', '/tests/e2e/support/wilderness/roam-entry.ts') },
    }] }),
  });
  const result = Array.isArray(outputs) ? outputs[0]! : outputs;
  if (!('output' in result)) throw Error('Expected a browser build');
  const files = new Map(result.output.map(row => [row.fileName, row.type === 'chunk' ? row.code : row.source]));
  return files;
}
const bundles = new Map<boolean, ReturnType<typeof bundle>>();

interface GameOptions {
  adventure?: unknown;
  grant?: boolean;
  preview?: boolean;
  before?: (name: string, route: Route) => Promise<boolean>;
}

export async function openGame(page: Page, options: GameOptions = {}) {
  const audit = await stageGame(page, options);
  await page.goto(game);
  return audit;
}

/** The three uninterrupted journeys share a single build and own their initial navigation. */
export function buildGuestGrant() {
  return bundle(true);
}

type GuestFiles = Awaited<ReturnType<typeof buildGuestGrant>>;
export function stageGuestGrant(page: Page, files: GuestFiles) {
  return stageGame(page, { grant: true }, files);
}

async function stageGame(page: Page, options: GameOptions, guestFiles?: GuestFiles) {
  const edition = !!guestFiles || options.adventure !== undefined;
  if (!guestFiles && !bundles.has(edition)) bundles.set(edition, bundle(edition));
  const files = guestFiles ?? (await bundles.get(edition))!;
  const errors: string[] = [], traffic: string[] = [], assets: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const fail = () => { errors.push(route.request().method() + ' ' + url.pathname); return route.abort(); };
    if (url.origin !== origin || !url.pathname.startsWith(home) || route.request().method() !== 'GET') return fail();
    const name = url.pathname.slice(home.length) || 'index.html';
    if (name.startsWith('api/')) traffic.push(name);
    if (await options.before?.(name, route)) return;
    if (edition && name === 'earned.json') return route.fulfill({ ...(guestFiles ? { status: 204 } : { json: options.adventure }),
      headers: { 'Test-Preview': options.preview ? 'yes' : 'no', 'Test-Level-Three': options.grant ? 'yes' : 'no' } });
    if (name === 'api/v1/session') {
      return route.fulfill({ json: { state: 'guest', csrfToken: 's'.repeat(43) }, headers: { 'Cache-Control':'no-store' } });
    }
    if (name.startsWith('api/')) return fail();
    assets.push(name);
    const resource = files.get(name);
    if (resource !== undefined) {
      const contentType = name.endsWith('.html') ? 'text/html; charset=UTF-8' : name.endsWith('.css') ? 'text/css' :
        name.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript';
      return route.fulfill({ contentType, body: typeof resource === 'string' ? resource : Buffer.from(resource) });
    }
    const file = resolve('public', name);
    if (relative('public',file).startsWith('..') || !/^(assets|guides)\//.test(name)) return fail();
    try { await readFile(file); return route.fulfill({ path: file }); }
    catch { return fail(); }
  });
  return { errors, traffic, assets };
}
