// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Levels 1 and 2 must send the same requests, with the same bodies, as before Level 3 learned to save.
// Run once against this working tree and once against a baseline checkout (NQ_OWNER_SAVE_ROOT), then diff the two
// JSON files. A player who never opens Level 3 is the subject. Muted. Usage:
//   node earlier-levels-unchanged.browser.mjs OUTPUT_FOLDER LABEL [chromium|firefox]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { authorize, startOwnerSave } from '../../e2e/support/wilderness/owner-save/harness.ts';

const [out, label, engine = 'chromium'] = process.argv.slice(2);
if (!out || !label) throw new Error('Pass an output folder under .local and a label.');
await mkdir(out, { recursive: true });
const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const stamp = /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g;
const origin = /https:\/\/127\.0\.0\.1:\d+/g;
const volatile = text => text.replace(uuid, '<uuid>').replace(stamp, '<time>').replace(origin, '<origin>').replace(/csrf[A-Za-z]*":"[^"]+"/g, 'csrf":"<token>"');
// Only these headers describe the contract. Cookies, tokens and the browser's own headers are not part of it.
const kept = ['content-type', 'if-match', 'if-none-match', 'x-save-mode', 'x-confirm-adventure-replacement', 'x-save-launch-generation',
  'x-save-part', 'x-save-bytes', 'x-city-read'];

const t = await startOwnerSave(engine);
const log = [];
const results = {};
try {
  const page = await t.client();
  page.on('request', request => {
    const url = new URL(request.url());
    if (!url.pathname.includes('/api/v1/')) return;
    const headers = request.headers();
    log.push({ method: request.method(), path: url.pathname.split('/api/v1')[1], query: url.search,
      headers: Object.fromEntries(kept.filter(name => headers[name] !== undefined).map(name => [name, volatile(headers[name])])),
      body: request.postData() === null ? null : volatile(request.postData()) });
  });
  const press = (name, options = {}) => page.getByRole('button', { name, exact: true, ...options }).first().click();
  const wait = name => page.getByRole('button', { name, exact: true }).first().waitFor();
  async function approve(provider) {
    const opened = page.waitForEvent('popup');
    await page.getByRole('button', { name: provider === 'google' ? 'Google' : 'GitHub', exact: true }).first().click();
    const popup = await opened;
    await popup.getByRole('link', { name: 'Approve' }).click();
    await popup.getByRole('heading', { name: 'Sign-in completed' }).waitFor();
    await popup.close();
  }

  // Level 1: a new adventure, signed in at the first save, saved, reloaded and restored.
  await press('New Adventure');
  await wait('Game');
  await page.waitForTimeout(1500);
  await press('Game');
  await press('Save');
  await approve('github');
  await page.waitForTimeout(2500);
  const panel = await page.getByRole('button').evaluateAll(els => els.filter(e => e.offsetParent !== null).map(e => e.textContent.trim()));
  results.level1Panel = panel.filter(name => /save|load|replace|cancel|keep/i.test(name));
  const adopt = page.getByRole('button', { name: /^(Save this adventure|Save adventure|Save to account|Save)$/i }).last();
  await adopt.click();
  await page.waitForTimeout(2500);
  results.level1Saved = (await t.inspect('github')).revision ?? null;
  results.level1Schema = (await t.inspect('github')).schemaVersion ?? null;
  await page.reload();
  await page.getByRole('button', { name: 'New Adventure', exact: true }).waitFor();
  await page.locator('button:not([aria-disabled="true"])').filter({ hasText: /^(Continue|Restore Save)$/ }).first().waitFor({ state: 'visible', timeout: 20000 });
  await press('Continue');
  await page.waitForTimeout(2500);
  results.level1Restore = await page.getByRole('button').evaluateAll(els => els.filter(e => e.offsetParent !== null).map(e => e.textContent.trim()).filter(x => /load|replace|restore|cancel|continue/i.test(x)));
  const load = page.getByRole('button', { name: /^(Load|Load saved adventure|Load this save)/i }).first();
  if (await load.count()) { await load.click(); await page.waitForTimeout(1500); }
  results.level1Final = (await t.inspect('github')).revision ?? null;

  // Level 2: a direct start at Threshold Customs. The account holds the Level 1 adventure, so saving offers load or replace.
  await press('Game');
  await press('Start Level 2 · Iron City');
  await page.getByRole('button', { name: 'Begin at Threshold Customs', exact: true }).click();
  await page.getByText(/Threshold Customs/).first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Game', exact: true }).first().click();
  await press('Save');
  await page.waitForTimeout(2500);
  results.level2Choice = await page.getByRole('button').evaluateAll(els => els.filter(e => e.offsetParent !== null).map(e => e.textContent.trim()).filter(x => /load|replace|cancel|keep|save/i.test(x)));
  await page.getByRole('button', { name: /^Replace/ }).first().click();
  await page.waitForTimeout(700);
  results.level2Confirm = await page.getByRole('button').evaluateAll(els => els.filter(e => e.offsetParent !== null).map(e => e.textContent.trim()).filter(x => /replace|cancel|keep|confirm/i.test(x)));
  await page.getByRole('button', { name: /^(Confirm replacement|Replace saved adventure|Replace)/i }).last().click();
  await page.waitForTimeout(3000);
  const stored = await t.inspect('github');
  results.level2Saved = [stored.revision ?? null, stored.schemaVersion ?? null, stored.episodeId ?? null];
  await page.reload();
  await page.getByRole('button', { name: 'New Adventure', exact: true }).waitFor();
  await page.locator('button:not([aria-disabled="true"])').filter({ hasText: /^(Continue|Restore Save)$/ }).first().waitFor({ state: 'visible', timeout: 20000 });
  await press('Continue');
  await page.waitForTimeout(2500);
  results.level2Restored = /Threshold Customs/.test(await page.locator('body').innerText());
  results.finalSlot = [(await t.inspect('github')).revision ?? null, (await t.inspect('github')).schemaVersion ?? null];
} finally {
  await writeFile(join(out, 'levels12-' + label + '.json'), JSON.stringify({ results, requests: log }, null, 2));
  await t.close();
}
console.log(label + ': ' + log.length + ' requests recorded');
