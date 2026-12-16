// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { GameApi } from '../../../src/services/game-api';

export interface Reply { status: number; headers: Record<string, string>; body: string }

/** Separate browser-adapter requests through PHP's authenticated SAPI/Router using disposable SQLite files. */
export function openTransferFixture(controlRateClock = false, campaignWrites = false) {
  const php = spawn(process.env['NQ_PHP_BIN'] ?? 'php', ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=',
    // Node supplies a socket for the CLI pipe. Keep it open through a full Retry-After interval.
    '-d', 'default_socket_timeout=180', 'tests/fixtures/spec002/campaign-transfer.php', ...(controlRateClock ? ['--rate-clock'] : []), ...(campaignWrites ? ['--campaign-writes'] : [])], { env: { LANG: 'C', LC_ALL: 'C' }, stdio: ['pipe', 'pipe', 'pipe'] });
  const stopped = once(php, 'close');
  const lines = createInterface({ input: php.stdout })[Symbol.asyncIterator]();
  let diagnostic = '';
  php.stderr.on('data', chunk => { diagnostic += chunk.toString(); });
  async function call<T>(command: unknown): Promise<T> {
    php.stdin.write(JSON.stringify(command) + '\n');
    const next = await lines.next();
    if (next.done) throw new Error('Capacity fixture closed before its response. ' + diagnostic);
    return JSON.parse(next.value);
  }
  const requests: { method: string; index: number; status: number; bytes: number }[] = [];
  const controls: { loseReply?: string; stopBefore: number; damageReply: boolean; afterFirstRead?: () => Promise<void> } = {
    stopBefore: -1, damageReply: false,
  };
  function transport(other: boolean): typeof fetch {
    return async (url, init) => {
        const path = String(url).split('/api/v1')[1]!;
        const method = init!.method!;
        const headers = Object.fromEntries(new Headers(init!.headers));
        const body = String(init!.body ?? '');
        if (path === '/save/part' && method === 'PUT' && Number(headers['x-save-part']) === controls.stopBefore) {
          throw new Error('Synthetic interrupted upload.');
        }
        const reply = await call<Reply>({ kind: 'request', other, method, path, headers, body });
        if (controls.loseReply === path && reply.status >= 200 && reply.status < 300) {
          delete controls.loseReply;
          throw new Error('Synthetic response loss after commit.');
        }
        if (path === '/save/part') {
          requests.push({ method, index: Number(headers['x-save-part']), status: reply.status, bytes: Buffer.byteLength(method === 'GET' ? reply.body : body) });
          if (controls.afterFirstRead && method === 'GET' && headers['x-save-part'] === '0') {
            const publish = controls.afterFirstRead;
            delete controls.afterFirstRead;
            await publish();
          }
          if (controls.damageReply && method === 'GET' && reply.status === 200) {
            const part: { data: string } = JSON.parse(reply.body);
            part.data = (part.data.startsWith('A') ? 'B' : 'A') + part.data.slice(1);
            reply.body = JSON.stringify(part);
          }
        }
        return new Response(reply.status === 204 ? null : reply.body, { status: reply.status, headers: reply.headers });
    };
  }
  function client(other: boolean) {
    return new GameApi({ origin: 'https://game.invalid', apiBase: '/arcade/play/network-quest/api/v1', fetch: transport(other) });
  }

  async function close() {
    php.stdin.end();
    const [code] = await stopped;
    if (code !== 0) throw new Error('Transfer fixture exited with code ' + code + '. ' + diagnostic);
  }
  return { client, transport, call, requests, controls, close };
}
