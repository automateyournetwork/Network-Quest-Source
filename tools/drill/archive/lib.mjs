import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
export const REPO = process.env.NQ_REPO ?? process.cwd();
export const H = import.meta.dirname;
export const pw = await import(REPO + '/node_modules/playwright/index.mjs');
export const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');
export async function startFixture(pkg, root, commerce = false, profile = false) {
  if (process.versions.node !== '26.13.1') throw new Error('Use Node 26.13.1 for archive drills');
  const child = spawn(process.env.NQ_PHP_BIN, ['-d', 'display_errors=stderr', H + '/fixture.php', pkg, root, REPO, ...(commerce ? ['commerce'] : []), ...(profile ? ['profile'] : [])], {
    stdio: ['pipe', 'pipe', 'pipe'], env: { PATH: process.env.PATH, LANG: 'C', NQ_TEST_NODE_BIN: process.execPath }
  });
  let err = ''; child.stderr.on('data', d => err += d);
  const rl = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const first = await rl.next();
  if (first.done) throw new Error('fixture failed: ' + err);
  const info = JSON.parse(first.value);
  const ask = async o => { child.stdin.write(JSON.stringify(o) + '\n'); return JSON.parse((await rl.next()).value); };
  const stop = async () => { try { child.stdin.end('{"kind":"stop"}\n'); } catch {} await new Promise(r => { child.on('exit', r); setTimeout(() => { child.kill('SIGKILL'); r(); }, 8000); }); };
  return { ...info, ask, stop };
}
export const ca = f => readFileSync(f);
import { X509Certificate } from 'node:crypto';
export const spki = caFile => createHash('sha256').update(new X509Certificate(readFileSync(caFile)).publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
export const launch = (name, f) => name === 'chromium'
  ? pw.chromium.launch({ headless: true, args: ['--ignore-certificate-errors-spki-list=' + spki(f.ca), '--mute-audio'] })
  : pw.firefox.launch({ headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0' } });

// Default-path archive drills must exercise the edition that was actually built.
export function commercialArchive(pkg) {
  const { web } = JSON.parse(readFileSync(pkg + '/public/arcade/play/network-quest/release.json', 'utf8'));
  if (web?.edition === 'commercial-web' && web.launchGeneration === 1) return true;
  if (web?.edition === 'standard' && web.launchGeneration === 0) return false;
  throw new Error('Unexpected archive edition or generation');
}
