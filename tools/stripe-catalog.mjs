// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Spec005: prints the exact Stripe Product and Price payloads for the web catalog and the server
// configuration they feed. It NEVER contacts Stripe: there is no API client, key or network call here.
// The owner creates the objects later (dashboard or `stripe` CLI in the chosen mode) from this output.
//   node tools/stripe-catalog.mjs --dry-run [--tax-code txcd_NNNNNNNN] [--image https://...] [--mode test|live] [--webhook-url https://...] [--runbook]
// --runbook prints commented examples only. The local sandbox receives events through a manual CLI listener.
import { parseArgs } from 'node:util';

let options;
try {
  const parsed = parseArgs({ tokens: true, options: {
    'dry-run': { type: 'boolean' }, runbook: { type: 'boolean' }, mode: { type: 'string' },
    'tax-code': { type: 'string' }, image: { type: 'string' }, 'webhook-url': { type: 'string' },
  } });
  if (parsed.tokens.length !== Object.keys(parsed.values).length) throw new Error();
  options = parsed.values;
} catch {
  console.error('Invalid or duplicate options. Supply each option once and omit credentials.');
  process.exit(2);
}
if (!options['dry-run']) {
  console.error('Pass --dry-run to print payloads. This tool never calls Stripe.');
  process.exit(2);
}
const mode = options.mode ?? 'test';
if (!['test', 'live'].includes(mode)) { console.error('--mode must be test or live'); process.exit(2); }
const taxCode = options['tax-code'] ?? 'txcd_REPLACE_WITH_OPERATOR_APPROVED_CODE';
if (options['tax-code'] !== undefined && !/^txcd_[0-9]{8}$/.test(taxCode)) { console.error('--tax-code must look like txcd_12345678'); process.exit(2); }
const productionEndpoint = 'https://automateyournetwork.com/arcade/play/network-quest/api/v1/commerce/stripe/webhook';
const webhookUrl = options['webhook-url'] ?? (mode === 'live' ? productionEndpoint :
  'https://127.0.0.1:8443/arcade/play/network-quest/api/v1/commerce/stripe/webhook');
const image = options.image ?? 'https://REPLACE.invalid/network-quest-episode.webp';
function publicUrl(value) {
  if (!URL.canParse(value) || /[\s'"?#\\]/.test(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password;
}
if (!publicUrl(image)) { console.error('--image must be a public HTTPS URL without credentials or query parameters.'); process.exit(2); }
function correctDestination(value) {
  if (mode === 'live') return value === productionEndpoint;
  const match = /^https:\/\/127\.0\.0\.1:([1-9][0-9]{3,4})\/arcade\/play\/network-quest\/api\/v1\/commerce\/stripe\/webhook$/.exec(value);
  return match && Number(match[1]) >= 1024 && Number(match[1]) <= 65535;
}
if (!correctDestination(webhookUrl)) {
  console.error('Select the HTTPS loopback listener in test mode or the exact production webhook in live mode.');
  process.exit(2);
}

// Integer USD cents, before tax. Same figures as server/src/StripeOrders.php Catalog (a vitest and PHPUnit pin both).
const EP01 = 499, EP02 = 699, EP03 = 999;
const BUNDLE = Math.floor(((EP01 + EP02) * 90 + 50) / 100); // 90% of the sum, rounded half up
const UPGRADE = BUNDLE - EP01;
if (BUNDLE !== 1078 || UPGRADE !== 579 || EP01 + EP02 !== 1198) throw new Error('Catalog arithmetic drifted.');

const catalog = [
  { sku: 'NQ-EP01', name: 'Network Quest Level 1 · The Underworld', cents: EP01, lookup: 'nq_ep01_usd', config: 'stripeEpisodeOnePriceId',
    description: 'One-time web purchase. Unlocks Level 1 on the buying account.' },
  { sku: 'NQ-EP02', name: 'Network Quest Level 2 · Iron City', cents: EP02, lookup: 'nq_ep02_usd', config: 'stripeEpisodeTwoPriceId',
    description: 'One-time web purchase. Unlocks Level 2 on the buying account.' },
  { sku: 'NQ-EP02-UPGRADE', name: 'Network Quest Level 2 · Iron City (Level 1 owner price)', cents: UPGRADE, lookup: 'nq_ep02_upgrade_usd', config: 'stripeEpisodeTwoUpgradePriceId',
    description: 'One-time web purchase for Level 1 owners. Unlocks Level 2 only. The server refuses it to anyone else.' },
  { sku: 'NQ-EP01-UPGRADE', name: 'Network Quest Level 1 · The Underworld (Level 2 owner price)', cents: BUNDLE - EP02, lookup: 'nq_ep01_upgrade_usd', config: 'stripeEpisodeOneUpgradePriceId',
    description: 'One-time web purchase for Level 2 owners. Unlocks Level 1 only.' },
  { sku: 'NQ-BUNDLE-EP01-EP02', name: 'Network Quest · Both levels', cents: BUNDLE, lookup: 'nq_bundle_ep01_ep02_usd', config: 'stripeBundlePriceId',
    description: 'One-time web purchase, 10% off Levels 1 and 2 together. Unlocks both on the buying account.' },
  { sku: 'NQ-EP03', name: 'Network Quest Level 3 · The Endless Wilderness', cents: EP03, lookup: 'nq_ep03_usd', config: 'stripeEpisodeThreePriceId',
    description: 'One-time web purchase. Unlocks Level 3 on the buying account. Levels 1 and 2 are sold separately.' },
];

const objects = catalog.map(row => ({
  sku: row.sku,
  product: { name: row.name, description: row.description, images: [image], tax_code: taxCode, active: true,
    metadata: { app: 'network-quest', sku: row.sku } },
  price: { product: '<product id returned for ' + row.sku + '>', currency: 'usd', unit_amount: row.cents, tax_behavior: 'exclusive',
    lookup_key: row.lookup, active: true, metadata: { sku: row.sku, storefront: 'web' } },
}));
const config = Object.fromEntries(catalog.map(row => [row.config, 'price_<id for ' + row.sku + '>']));
const prefix = mode === 'live' ? 'stripeLive' : 'stripeSandbox';
const events = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
  'checkout.session.expired', 'charge.refunded', 'charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed'];
// Ordered runbook. Each step is one owner action. Commands use `-d key=value` so they do not depend on CLI flag spelling.
// `--live` selects the live account. Without it the CLI uses the test (sandbox) account it is logged in to.
const live = mode === 'live' ? ' --live' : '';
const q = text => "'" + text.replaceAll("'", "'\\''") + "'";
const runbook = [
  { step: 1, who: 'owner', title: (mode === 'live' ? 'Confirm T511 disposition and separate owner authority before any live operation. ' : '') +
    'Verify the intended ' + mode + ' account and CLI context privately. Never record credentials.', commands: [] },
  { step: 2, who: 'owner', title: 'Check Stripe Tax settings and registrations (read only). Registrations and head office are set in the Dashboard under Tax.',
    commands: ['stripe tax settings retrieve' + live, 'stripe tax registrations list' + live] },
  { step: 3, who: 'owner', title: 'Find existing Prices and Products. Reuse matches and stop on conflicts. Skip both creation steps for each matching offer.' +
    (live ? ' Check existing live webhook destinations.' : ''),
    commands: [...catalog.map(row => 'stripe prices list' + live + ' -d ' + q('lookup_keys[0]=' + row.lookup) + ' -d ' + q('expand[0]=data.product')),
      ...(live ? ['stripe webhook_endpoints list' + live] : [])] },
  ...catalog.flatMap((row, i) => [
    { step: 4 + i * 2, who: 'owner', title: 'Create the ' + row.sku + ' Product (skip when step 3 found it and it matches)',
      commands: ['stripe products create' + live + ' -d ' + q('name=' + row.name) + ' -d ' + q('description=' + row.description) + ' -d ' + q('images[0]=' + image)
        + ' -d ' + q('tax_code=' + taxCode) + ' -d ' + q('metadata[app]=network-quest') + ' -d ' + q('metadata[sku]=' + row.sku)], note: 'Copy the returned id (prod_...) into the next step.' },
    { step: 5 + i * 2, who: 'owner', title: 'Create the ' + row.sku + ' Price (USD ' + (row.cents / 100).toFixed(2) + ', one time, tax exclusive)',
      commands: ['stripe prices create' + live + ' -d ' + q('product=<prod_id for ' + row.sku + '>') + ' -d currency=usd -d ' + q('unit_amount=' + row.cents) + ' -d tax_behavior=exclusive -d '
        + q('lookup_key=' + row.lookup) + ' -d ' + q('metadata[sku]=' + row.sku) + ' -d ' + q('metadata[storefront]=web')], note: 'Copy the returned id (price_...) into ' + row.config + '.' },
  ]),
  live ? { step: 16, who: 'owner', title: 'Only if missing and separately authorized, register the live webhook. Preserve existing deliveries and signing secret.',
    commands: ['stripe webhook_endpoints create' + live + ' -d ' + q('url=' + webhookUrl) + events.map((e, i) => ' -d ' + q('enabled_events[' + i + ']=' + e)).join('')
      + ' -d ' + q('description=Network Quest web purchases (' + mode + ')')], note: 'Store the response secret privately as stripeLiveWebhookSecret.' }
    : { step: 16, who: 'owner', title: 'After sandbox authorization, start the local CLI listener in a private foreground terminal. Verify TLS trust first.',
      commands: ['stripe listen --events-from @self --events ' + events.join(',') + ' --forward-to ' + q(webhookUrl)],
      note: 'Store this listener’s signing secret privately as stripeSandboxWebhookSecret. See docs/implementation/spec006/local-stage.md.' },
  { step: 17, who: 'owner', title: 'Verify each Price the way the server does (expand product and currency_options). Compare with the objects above.',
    commands: catalog.map(row => 'stripe prices retrieve' + live + ' <price_id for ' + row.sku + '> -d ' + q('expand[0]=product') + ' -d ' + q('expand[1]=currency_options')) },
  { step: 18, who: 'owner', title: 'Prepare private configuration with six Price IDs, restricted API key, tax code, business logo file ID and webhook secret for this mode. Verify generation 1. Never reset an existing store.', commands: [] },
  { step: 19, who: 'owner', title: live ? 'Check that the enabled endpoint lists exactly the eight events.'
    : 'Check the local listener forwards exactly eight events and start the local launcher with --stripe-test.',
    commands: live ? ['stripe webhook_endpoints list' + live] : [] },
  { step: 20, who: 'owner', title: mode === 'live'
    ? 'Reconcile readback with the approved catalog and offline preflight. Publication and a real purchase require separate authority.'
    : 'Rehearse sandbox Checkout, reversals and T511 evidence for every offer against the local commercial archive.', commands: [] },
];
const output = {
  notice: 'DRY RUN. No Stripe operation was performed. Reuse matching objects. Keep all IDs and secrets private.',
  mode, objects, runbook,
  serverConfiguration: {
    ...config,
    stripeMode: mode, episodeOneLaunchGeneration: 1,
    [prefix + 'ApiKey']: 'rk_' + mode + '_... (restricted key, private configuration only)',
    [prefix + 'WebhookSecret']: live ? 'whsec_... (from the live webhook endpoint)' : 'whsec_... (from the local CLI listener)',
    stripeEpisodeOneTaxCode: taxCode + ' (one code applies to every SKU)',
    [prefix + 'LogoFileId']: 'file_... (required for commercial checkout, business_logo)',
  },
  webhook: { path: '/commerce/stripe/webhook', url: webhookUrl, events },
  verification: 'The server re-reads each Price and Product and refuses a checkout unless lookup_key, amount, tax_behavior=exclusive, tax_code and metadata match this output exactly.',
};
if (options.runbook) {
  console.log('# Network Quest Stripe runbook (' + mode + '). DRY RUN. Review each step privately. Never execute this output as a script.');
  console.log('# Substitute all placeholders and skip every existing match.');
  for (const item of runbook) {
    console.log('\n# Step ' + item.step + ' (' + item.who + ') · ' + item.title);
    if (item.note) console.log('# ' + item.note);
    for (const command of item.commands) console.log('# ' + command);
  }
} else console.log(JSON.stringify(output, null, 2));
