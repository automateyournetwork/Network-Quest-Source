// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Private Playwright support. Uses a fresh T053 account pair, a T068 database
// and the T056 local CA. Never load the operator's browser or server configuration.
import { chromium, firefox, expect, type BrowserContext, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { build, type Connect } from 'vite';
import type { AuthProvider } from '../../../../src/state/types';
import { localTls } from '../local-tls';

const root = '/arcade/play/network-quest/';
const localFile = (name: string) => fileURLToPath(new URL(name, import.meta.url));
type Store = { revision?: number; saves: { rows: number; digest: string }; write_receipts: { rows: number; digest: string } };

async function buildFrontend(entry: string): Promise<Connect.NextHandleFunction> {
  const built = await build({
    configFile: false, envDir: false, publicDir: false, base: root, logLevel: 'error',
    build: { write: false, target: 'es2022', rolldownOptions: { input: entry } },
  });
  const result = Array.isArray(built) ? built[0]! : built;
  if (!('output' in result)) throw new Error('Expected one static browser bundle.');
  const { output } = result;
  const script = output.find(row => row.type === 'chunk' && row.isEntry)!;
  const css = output.filter(row => row.fileName.endsWith('.css')).map(row => '<link rel="stylesheet" href="' + root + row.fileName + '">').join('');
  const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Expedition register · Network Quest</title>' + css + '<main></main><script type="module" src="' + root + script.fileName + '"></script></html>';
  return (req, res, next) => {
    const path = req.url?.split('?')[0];
    if (path === root) { res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8' }).end(html); return; }
    const asset = output.find(row => path === root + row.fileName);
    if (!asset) return next();
    const mime = asset.fileName.endsWith('.css') ? 'text/css' : asset.fileName.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript';
    res.writeHead(200, { 'Content-Type':mime }).end(asset.type === 'chunk' ? asset.code : asset.source);
  };
}

const providerNames = { github:'GitHub', google:'Google' };
/** The sole synthetic web page represents the third-party permission prompt.
 * Both outcomes navigate the real local callback with the issued one-use state. */
function syntheticPrompt(url: URL, origin: string) {
  const provider = url.origin + url.pathname === 'https://github.com/login/oauth/authorize' ? 'github'
    : url.origin + url.pathname === 'https://accounts.google.com/o/oauth2/v2/auth' ? 'google' : null;
  if (!provider) throw new Error('Unexpected external request.');
  const callback = origin + root + 'api/v1/auth/' + provider + '/callback';
  if (url.searchParams.get('redirect_uri') !== callback) throw new Error('Unexpected return address.');
  const state = encodeURIComponent(url.searchParams.get('state')!);
  const issuer = provider === 'google' ? 'https://accounts.google.com' : 'https://github.com/login/oauth';
  const href = callback + '?state=' + state + '&amp;iss=' + encodeURIComponent(issuer) + '&amp;';
  const code = encodeURIComponent(provider === 'google' ? url.searchParams.get('nonce')! : 'synthetic-code');
  return '<!doctype html><html lang="en"><title>Local permission prompt</title><h1>Simulated ' + providerNames[provider] + '</h1>' +
    '<a href="' + href + 'error=access_denied">Decline</a> <a href="' + href + 'code=' + code + '">Approve</a></html>';
}

export async function openWildernessAccount(engine: 'chromium' | 'firefox', entry: string | null = localFile('account-page.ts'),
  journey: 'login' | 'resume' | 'transfer' = 'login') {
  const frontend = entry ? await buildFrontend(entry) : null;
  const child = spawn(process.env['NQ_PHP_BIN'] ?? 'php', [localFile('account-fixture.php'), journey], {
    env: { PATH:process.env['PATH'] ?? '', LANG:'C', LC_ALL:'C' }, stdio:['pipe','pipe','ignore'],
  });
  const exit = once(child, 'exit');
  const input = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  async function command<T>(data?: object): Promise<T> {
    if (data) child.stdin.write(JSON.stringify(data) + '\n');
    const line = await input.next();
    if (line.done) throw new Error('Private account fixture unavailable.');
    return JSON.parse(line.value) as T;
  }
  const contexts: BrowserContext[] = [];
  const errors: string[] = [];
  const traffic: string[] = [];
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
    const tls = local = await localTls({ ...(frontend && { frontend }), probeRouter });
    await command({ kind:'origin', origin:tls.origin });
    const leaf = new X509Certificate(await readFile(join(tls.directory, 'leaf.pem')));
    const pin = createHash('sha256').update(leaf.publicKey.export({ type:'spki', format:'der' })).digest('base64');
    const client = async () => {
      const options = { headless:true, ignoreHTTPSErrors:false, viewport:{ width:1440, height:900 },
        reducedMotion:'reduce', serviceWorkers:'block' } as const;
      const context = engine === 'chromium'
        ? await chromium.launchPersistentContext(await mkdtemp(join(tls.directory,'chromium-')), {
          ...options, args:['--mute-audio','--ignore-certificate-errors-spki-list=' + pin],
        })
        : await firefox.launchPersistentContext(await tls.newProfile(), {
          ...options, firefoxUserPrefs:{ 'media.volume_scale':'0.0', 'media.autoplay.default':5 },
        });
      contexts.push(context);
      context.on('page', page => page.on('pageerror', e => errors.push(e.name)));
      if (journey === 'login') context.on('response', res => {
        if (res.status() >= 400) errors.push(String(res.status()) + new URL(res.url()).pathname);
      });
      await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin === tls.origin) {
          if (url.pathname.startsWith(root + 'api/v1/')) traffic.push(request.method() + ' ' + url.pathname.slice(root.length + 6));
          return route.continue();
        }
        try {
          if (request.method() !== 'GET' || !request.isNavigationRequest()) throw new Error('Unexpected provider method.');
          await route.fulfill({ contentType:'text/html', body:syntheticPrompt(url, tls.origin) });
        } catch { errors.push('Blocked unexpected request'); await route.abort(); }
      });
      const page = await context.newPage();
      await page.goto(tls.url);
      return page;
    };
    return { client, traffic, close,
      seed: async (provider: AuthProvider, image: object) => {
        expect(await command<number>({ kind:'seed', provider, image })).toBe(201);
      },
      sessions: (provider: AuthProvider) => command<number>({ kind:'sessions', provider }),
      inspect: (provider: AuthProvider) => command<Store>({ kind:'inspect', provider }),
    };
  } catch (error) { await close(); throw error; }
}

export async function authorize(page: Page, provider: AuthProvider, choice: 'Approve' | 'Decline', control = 'Sign in with ' + providerNames[provider]) {
  const opened = page.waitForEvent('popup');
  await page.getByRole('button', { name:control, exact:true }).press('Enter');
  const popup = await opened;
  await expect(popup.getByRole('heading', { name:'Simulated ' + providerNames[provider] })).toBeVisible();
  await popup.getByRole('link', { name:choice }).press('Enter');
  await expect(popup.getByRole('heading', { name:choice === 'Approve' ? 'Sign-in completed' : 'Sign-in canceled' })).toBeVisible();
  await popup.close();
}
