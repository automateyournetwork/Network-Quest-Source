// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const run = (...args: string[]) => spawnSync(process.execPath, ['tools/stripe-catalog.mjs', ...args], { encoding: 'utf8' });

describe('stripe catalog dry run (Spec005)', () => {
  it('refuses to do anything without --dry-run', () => {
    const result = run();
    expect(result.status).toBe(2);
    expect(result.stdout).toBe('');
  });
  it('prints exact exclusive USD one-time payloads for the six SKUs', () => {
    const result = run('--dry-run', '--tax-code', 'txcd_12345678');
    expect(result.status).toBe(0);
    const out = JSON.parse(result.stdout);
    const rows = Object.fromEntries(out.objects.map((o: any) => [o.sku, o]));
    expect(Object.keys(rows)).toEqual(['NQ-EP01', 'NQ-EP02', 'NQ-EP02-UPGRADE', 'NQ-EP01-UPGRADE', 'NQ-BUNDLE-EP01-EP02', 'NQ-EP03']);
    expect(Object.values(rows).map((o: any) => o.price.unit_amount)).toEqual([499, 699, 579, 379, 1078, 999]);
    expect(499 + 699).toBe(1198);
    expect(1078).toBe(Math.round(1198 * 0.9));
    for (const o of Object.values(rows) as any[]) {
      expect(o.price).toMatchObject({ currency: 'usd', tax_behavior: 'exclusive', metadata: { sku: o.sku, storefront: 'web' } });
      expect(o.product).toMatchObject({ tax_code: 'txcd_12345678', metadata: { app: 'network-quest', sku: o.sku } });
    }
    expect(Object.keys(out.serverConfiguration)).toEqual(expect.arrayContaining(['stripeEpisodeOnePriceId', 'stripeEpisodeTwoPriceId',
      'stripeEpisodeTwoUpgradePriceId', 'stripeEpisodeOneUpgradePriceId', 'stripeBundlePriceId', 'stripeEpisodeThreePriceId', 'stripeSandboxApiKey', 'stripeSandboxWebhookSecret']));
  });
  it('contains no network client, no key material and matches the server catalog constants', () => {
    const source = readFileSync('tools/stripe-catalog.mjs', 'utf8');
    expect(source).not.toMatch(/fetch\(|node:https|node:http|from 'stripe'|require\('stripe'\)|sk_(live|test)_[A-Za-z0-9]{8}/);
    const php = readFileSync('server/src/StripeOrders.php', 'utf8');
    for (const [sku, cents] of [['NQ-EP01', 499], ['NQ-EP02', 699], ['NQ-EP02-UPGRADE', 579], ['NQ-EP01-UPGRADE', 379], ['NQ-BUNDLE-EP01-EP02', 1078], ['NQ-EP03', 999]] as const) {
      expect(php).toContain(`'${sku}'`);
      expect(php).toMatch(new RegExp(`'amount'=>${cents}`));
    }
  });
  it('prints an ordered owner runbook of stripe CLI commands that matches the payloads and runs nothing', () => {
    const result = run('--dry-run', '--tax-code', 'txcd_10000000', '--mode', 'live');
    expect(result.status).toBe(0);
    const out = JSON.parse(result.stdout);
    expect(out.runbook.map((r: any) => r.step)).toEqual(Array.from({ length: out.runbook.length }, (_, i) => i + 1));
    const text = out.runbook.flatMap((r: any) => r.commands).join('\n');
    for (const o of out.objects) {
      expect(text).toContain(`unit_amount=${o.price.unit_amount}`);
      expect(text).toContain(`lookup_key=${o.price.lookup_key}`);
      expect(text).toContain(`metadata[sku]=${o.sku}`);
    }
    expect(text).toContain('tax_code=txcd_10000000');
    expect(text).toContain('tax_behavior=exclusive');
    for (const event of out.webhook.events) expect(text).toContain(`=${event}'`);
    expect(out.webhook.events).toHaveLength(8);
    for (const line of text.split('\n')) expect(line).toMatch(/^stripe /);
    expect(text.split('\n').filter((l: string) => /^stripe (products|prices|webhook_endpoints) create/.test(l)).every((l: string) => l.includes(' --live'))).toBe(true);
    expect(text).not.toMatch(/(sk|rk)_(live|test)_|whsec_[A-Za-z0-9]{8}/);
    const script = run('--dry-run', '--runbook', '--mode', 'test');
    expect(script.status).toBe(0);
    expect(script.stdout).toMatch(/DRY RUN/);
    expect(script.stdout).not.toContain(' --live');
  });
  it('rejects a webhook URL that is not an https game webhook', () => {
    expect(run('--dry-run', '--webhook-url', 'http://example.test/commerce/stripe/webhook').status).toBe(2);
    expect(run('--dry-run', '--webhook-url', 'https://example.test/other').status).toBe(2);
  });
  it.each(['test', 'live'])('requires a commercial logo, restricted key and private credentials in %s mode', (mode) => {
    const out = JSON.parse(run('--dry-run', '--mode', mode).stdout);
    const prefix = mode === 'live' ? 'stripeLive' : 'stripeSandbox';
    expect(out.serverConfiguration.episodeOneLaunchGeneration).toBe(1);
    expect(out.serverConfiguration[prefix + 'ApiKey']).toContain('rk_' + mode + '_...');
    expect(out.serverConfiguration[prefix + 'LogoFileId']).toContain('required for commercial checkout');
    const guide = run('--dry-run', '--mode', mode, '--runbook');
    expect(guide.status).toBe(0);
    expect(guide.stdout.split('\n').every(line => line === '' || line.startsWith('# '))).toBe(true);
    expect(guide.stdout).not.toMatch(/stripe config|stripe balance/);
    if (mode === 'live') {
      expect(out.runbook[2].commands).toContain('stripe webhook_endpoints list --live');
      expect(guide.stdout).not.toMatch(/stripe listen|127\.0\.0\.1/);
    } else {
      expect(out.webhook.url).toBe('https://127.0.0.1:8443/arcade/play/network-quest/api/v1/commerce/stripe/webhook');
      expect(guide.stdout).toContain('stripe listen --events-from @self --events ' + out.webhook.events.join(',') + " --forward-to '" + out.webhook.url + "'");
      expect(guide.stdout).not.toMatch(/webhook_endpoints|--live|--skip-verify/);
    }
    expect(guide.stdout).toContain('T511');
  });
  it('separates production from staging and rejects malformed or ambiguous inputs without echoing their values', () => {
    const live = 'https://automateyournetwork.com/arcade/play/network-quest/api/v1/commerce/stripe/webhook';
    const test = live.replace('automateyournetwork.com', '127.0.0.1:9432');
    expect(run('--dry-run', '--webhook-url', test).status).toBe(0);
    expect(run('--dry-run', '--mode', 'live', '--webhook-url', live).status).toBe(0);
    for (const args of [
      ['--webhook-url', live], ['--webhook-url', live.replace('.com/', '.com.:443/')],
      ['--webhook-url', live.replace('play/', 'play/stage/')],
      ['--webhook-url', test.replace('9432', '443')], ['--webhook-url', test.replace('9432', '65536')],
      ['--webhook-url', test.replace('127.0.0.1', '0.0.0.0')], ['--webhook-url', test.replace('play/', 'play/stage/')],
      ['--mode', 'live', '--webhook-url', test], ['--mode', 'test', '--mode', 'live'],
      ['--image', 'https://private@example.test/image'], ['--image', 'https://example.test/image?private'],
      ['--webhook-url', test.replace('https://', 'https://private@')], ['--mode'], ['--private'],
    ]) {
      const result = run('--dry-run', ...args);
      expect(result.status).toBe(2);
      expect(result.stdout).toBe('');
      expect(result.stderr).not.toContain('private');
    }
  });
});
