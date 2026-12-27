// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Private Playwright support: the REAL game page, the real route classes and a disposable three-realm
// database. Google and GitHub are replaced by an in-process synthetic handler and a local permission
// page. No real provider, credential or network service is used. Browsers are muted.
import { chromium, firefox, expect, type BrowserContext, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { AuthProvider } from '../../../../../src/state/types.ts';
import { localTls } from '../../local-tls.ts';
import { buildOwnerSaveFrontend, gameBase } from './frontend.ts';

const localFile = (name: string) => fileURLToPath(new URL(name, import.meta.url));
export interface Store {
  revision?: number; adventureId?: string; schemaVersion?: number; payloadHash?: string; partBytes?: number | null;
  roomId?: string; episodeId?: string; wildernessEpoch?: number;
  segments: { ordinal: number; run_id: string; segment_id: string; accord: number; verdict: number; returned: number }[];
  saves: { rows: number; digest: string }; write_receipts: { rows: number; digest: string };
  wilderness_segments: { rows: number; digest: string }; wilderness_operations: { rows: number; digest: string };
  city_runs: { rows: number; digest: string }; campaign_save_parts: { rows: number; digest: string };
}
const providerNames = { github: 'GitHub', google: 'Google' };

/** The only "provider" page: a local permission prompt that navigates the real callback with the issued state. */
function syntheticPrompt(url: URL, origin: string) {
  const provider = url.origin + url.pathname === 'https://github.com/login/oauth/authorize' ? 'github'
    : url.origin + url.pathname === 'https://accounts.google.com/o/oauth2/v2/auth' ? 'google' : null;
  if (!provider) throw new Error('Unexpected external request.');
  const callback = origin + gameBase + 'api/v1/auth/' + provider + '/callback';
  if (url.searchParams.get('redirect_uri') !== callback) throw new Error('Unexpected return address.');
  const state = encodeURIComponent(url.searchParams.get('state')!);
  const issuer = provider === 'google' ? 'https://accounts.google.com' : 'https://github.com/login/oauth';
  const href = callback + '?state=' + state + '&amp;iss=' + encodeURIComponent(issuer) + '&amp;';
  const code = encodeURIComponent(provider === 'google' ? url.searchParams.get('nonce')! : 'synthetic-code');
  return '<!doctype html><html lang="en"><title>Local permission prompt</title><h1>Simulated ' + providerNames[provider] + '</h1>'
    + '<a href="' + href + 'error=access_denied">Decline</a> <a href="' + href + 'code=' + code + '">Approve</a></html>';
}

export async function startOwnerSave(engine: 'chromium' | 'firefox', options: { guest?: object; viewport?: { width: number; height: number } } = {}) {
  const frontend = await buildOwnerSaveFrontend(options.guest ? 'review' : 'save');
  const child = spawn(process.env['NQ_PHP_BIN'] ?? 'php', [localFile('fixture.php')], {
    env: { PATH: process.env['PATH'] ?? '', LANG: 'C', LC_ALL: 'C' }, stdio: ['pipe', 'pipe', 'ignore'],
  });
  const exit = once(child, 'exit');
  const input = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  async function command<T>(data?: object): Promise<T> {
    if (data) child.stdin.write(JSON.stringify(data) + '\n');
    const line = await input.next();
    if (line.done) throw new Error('Private owner-save fixture unavailable.');
    return JSON.parse(line.value) as T;
  }
  const contexts: BrowserContext[] = [];
  const errors: string[] = [];
  const traffic: string[] = [];
  const failures: string[] = [];
  let local: Awaited<ReturnType<typeof localTls>> | undefined;
  async function close() {
    try { await Promise.all(contexts.map(context => context.close())); }
    finally {
      try { await local?.stop(); }
      finally { child.stdin.end(); expect((await exit)[0]).toBe(0); }
    }
    expect(errors).toEqual([]);
  }
  try {
    const probeRouter = await command<string>();
    const tls = local = await localTls({ frontend, probeRouter });
    await command({ kind: 'origin', origin: tls.origin });
    const leaf = new X509Certificate(await readFile(join(tls.directory, 'leaf.pem')));
    const pin = createHash('sha256').update(leaf.publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
    const client = async () => {
      const launch = { headless: true, ignoreHTTPSErrors: false, viewport: options.viewport ?? { width: 1280, height: 800 },
        reducedMotion: 'reduce', serviceWorkers: 'block' } as const;
      const context = engine === 'chromium'
        ? await chromium.launchPersistentContext(await mkdtemp(join(tls.directory, 'chromium-')), {
          ...launch, args: ['--mute-audio', '--ignore-certificate-errors-spki-list=' + pin] })
        : await firefox.launchPersistentContext(await tls.newProfile(), {
          ...launch, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
      contexts.push(context);
      context.on('page', page => page.on('pageerror', e => errors.push(e.name + ': ' + e.message)));
      context.on('response', res => {
        const url = new URL(res.url());
        if (res.status() >= 400 && url.origin === tls.origin && url.pathname.startsWith(gameBase + 'api/v1/')) {
          failures.push(res.status() + ' ' + res.request().method() + ' ' + url.pathname.slice(gameBase.length + 6));
        }
      });
      await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin === tls.origin) {
          if (url.pathname.startsWith(gameBase + 'api/v1/')) traffic.push(request.method() + ' ' + url.pathname.slice(gameBase.length + 6));
          return route.continue();
        }
        try {
          if (request.method() !== 'GET' || !request.isNavigationRequest()) throw new Error('Unexpected provider method.');
          await route.fulfill({ contentType: 'text/html', body: syntheticPrompt(url, tls.origin) });
        } catch { errors.push('Blocked unexpected request'); await route.abort(); }
      });
      const page = await context.newPage();
      if (options.guest) {
        // Reuse the existing isolated review entry. Supply one verified
        // in-memory start only. Reload must go back to the ordinary title.
        let first = true;
        await page.route('**/earned.json', async route => {
          const body = first ? JSON.stringify(options.guest) : '';
          first = false;
          await route.fulfill({ status: body ? 200 : 204, headers: { 'Test-Level-Three': 'yes' },
            contentType: 'application/json', body });
        });
      }
      await page.goto(tls.url);
      return page;
    };
    return { client, traffic, failures, errors, close, url: tls.url, origin: tls.origin,
      inspect: (provider: AuthProvider) => command<Store>({ kind: 'inspect', provider }),
      saved: (provider: AuthProvider) => command<string | null>({ kind: 'saved', provider }),
      sessions: (provider: AuthProvider) => command<number>({ kind: 'sessions', provider }),
      expire: (provider: AuthProvider) => command<number>({ kind: 'expire', provider }),
      outage: (on: boolean) => command<boolean>({ kind: 'outage', on }),
      autosave: (provider: AuthProvider, autosave: boolean) => command<number>({ kind: 'preferences', provider, autosave }),
      seed: async (provider: AuthProvider, image: object) => expect(await command<number>({ kind: 'seed', provider, image })).toBe(201) };
  } catch (error) { await close(); throw error; }
}
export const openOwnerSave = startOwnerSave;

export async function authorize(page: Page, provider: AuthProvider, choice: 'Approve' | 'Decline', control = 'Sign in with ' + providerNames[provider]) {
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name: control, exact: true }).press('Enter');
  const popup = await opened;
  await expect(popup.getByRole('heading', { name: 'Simulated ' + providerNames[provider] })).toBeVisible();
  await popup.getByRole('link', { name: choice }).press('Enter');
  await expect(popup.getByRole('heading', { name: choice === 'Approve' ? 'Sign-in completed' : 'Sign-in canceled' })).toBeVisible();
  await popup.close();
}
