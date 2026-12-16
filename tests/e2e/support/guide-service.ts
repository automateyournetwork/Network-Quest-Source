// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { GameApi } from '../../../src/services/game-api';

export interface Reply { status: number; headers: Record<string, string>; body: string }

/** One authenticated player in an isolated service matching the guide archive edition. */
export function openGuideService(commercialLaunch: boolean) {
  const php = spawn(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
    'tests/e2e/support/guide-service.php', ...(commercialLaunch ? ['--commercial-guide'] : [])],
    { env: { LANG: 'C', LC_ALL: 'C' }, stdio: ['pipe', 'pipe', 'pipe'] });
  const stopped = once(php, 'close');
  const lines = createInterface({ input: php.stdout })[Symbol.asyncIterator]();
  let diagnostic = '';
  php.stderr.on('data', chunk => { diagnostic += chunk.toString(); });
  async function call<T>(command: unknown): Promise<T> {
    php.stdin.write(JSON.stringify(command) + '\n');
    const next = await lines.next();
    if (next.done) throw new Error('Guide fixture closed before its response. ' + diagnostic);
    return JSON.parse(next.value);
  }
  const transport: typeof fetch = async (url, init) => {
    const path = String(url).split('/api/v1')[1]!;
    const headers = Object.fromEntries(new Headers(init?.headers));
    const reply = await call<Reply>({ method: init?.method ?? 'GET', path, headers, body: String(init?.body ?? '') });
    return new Response(reply.status === 204 ? null : reply.body, { status: reply.status, headers: reply.headers });
  };
  const client = new GameApi({ commercialLaunch, origin: 'https://game.invalid', apiBase: '/arcade/play/network-quest/api/v1', fetch: transport });
  async function close() {
    php.stdin.end();
    const [code] = await stopped;
    if (code !== 0) throw new Error('Guide fixture exited with code ' + code + '. ' + diagnostic);
  }
  return { client, transport, close };
}
