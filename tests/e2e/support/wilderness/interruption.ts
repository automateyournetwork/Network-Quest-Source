// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { authorize, startOwnerSave } from './owner-save/harness';
import type { WildernessSnapshot } from '../../../../src/state/wilderness/campaign-types';

type Host = Awaited<ReturnType<typeof startOwnerSave>>;
type Example = 'hearing' | 'minimum' | 'returned';

export function example(name: Example): WildernessSnapshot {
  return JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
}

/** Same legal upper-range, multibyte entries as the campaign-admission case.
 * A second request body is necessary. A partial draft cannot become a save. */
export function longJournal() {
  const image = example('minimum');
  const journal = image.episodes.spec007.activeRun!.activeSegment.journal;
  Object.assign(journal, {
    personalNotes: 'Field book · ' + '🦌'.repeat(4000),
    hypotheses: Array.from({ length: 144 }, (_, i) => ({
      id: '00000229-0000-4000-8000-' + String(i).padStart(12, '0'),
      roomId: 'spec007:W01', attempt: 1, configurationRevision: 0, assessment: null,
      text: '🦌'.repeat(512),
    })),
  });
  expect(Buffer.byteLength(JSON.stringify(image))).toBeGreaterThan(262144);
  return image;
}

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
export const dialog = (page: Page) => page.locator('dialog[open]').last();
export const here = async (page: Page, room: string) => {
  await expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', room, { timeout: 15_000 });
};
export async function press(page: Page, name: string | RegExp) {
  const control = button(page, name);
  await expect(control).toBeEnabled({ timeout: 15_000 });
  await control.press('Enter');
}
export async function menu(page: Page, label: string) {
  await press(page, 'Game');
  await press(page, label);
}
export async function begin(page: Page) {
  await press(page, /^Start Level 3/);
  await press(page, 'Begin at the Outer Postern');
  await here(page, 'W01');
}
export async function resume(page: Page, room: string) {
  await press(page, /^Resume Level 3/);
  await press(page, new RegExp('^Resume at ' + room));
  await here(page, room);
}
export const atlas = (page: Page) => menu(page, 'Walk or use the Atlas');
export async function depart(page: Page, room: string) {
  await page.getByRole('combobox', { name: 'Discovered rooms' }).selectOption('spec007:' + room);
  await press(page, 'Fast travel to ' + room);
}
export async function note(page: Page, message: string, write = false) {
  await press(page, 'Notebook');
  const field = page.getByRole('textbox', { name: 'My field notes' });
  if (write) await field.fill(message);
  await expect(field).toHaveValue(message);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Notebook')).toBeFocused();
}

export async function register(page: Page) {
  await menu(page, 'Expedition register');
  await expect(dialog(page)).toHaveAccessibleName('Your expedition');
}
export async function signIn(page: Page) {
  await expect(button(page, 'Sign in with GitHub')).toBeVisible();
  await authorize(page, 'github', 'Approve');
  await expect(dialog(page)).toContainText('GitHub traveler · GitHub · One account slot', { timeout: 15_000 });
}
export async function first(page: Page) {
  await press(page, 'Save this adventure');
  await expect(button(page, 'Back to preparation')).toBeFocused();
  await press(page, 'Start first import');
}
export async function update(page: Page) {
  await press(page, 'Update account save');
  await expect(button(page, 'Back to preparation')).toBeFocused();
  await press(page, 'Update account save');
}
export async function acknowledged(page: Page, revision: number) {
  await expect(dialog(page)).toContainText('Request acknowledged', { timeout: 18_000 });
  await expect(dialog(page)).toContainText('Revision ' + revision);
  await press(page, 'Keep playing');
  await expect(page.locator('[data-nq-save="status"]').first()).toHaveText('Saved to your account · revision ' + revision);
}
export async function restore(page: Page, room: string, revision: number) {
  await page.reload();
  await press(page, 'Continue');
  await expect(dialog(page)).toContainText('Revision ' + revision, { timeout: 15_000 });
  await press(page, 'Restore this save');
  await here(page, room);
}

/** Let the real local server process the request. Discard only its first
 * successful answer after receipt, before GameApi sees any of its bytes.
 * The frontend captures fetch on startup, so arm this before playing. */
export async function loseReply(page: Page, route: 'save' | 'wilderness/choice', success: number) {
  const url = new URL('api/v1/' + route, page.url()).href;
  await page.addInitScript(({ url, success }) => {
    if (window.top !== window) return;
    const send = window.fetch.bind(window);
    let dropped = false;
    window.fetch = async (...args) => {
      const response = await send(...args);
      if (!dropped && args[0] === url && args[1]?.method !== 'GET' && response.status === success) {
        dropped = true;
        await response.arrayBuffer();
        throw new TypeError('Simulated lost reply');
      }
      return response;
    };
  }, { url, success });
  await page.reload();
}

// Preserve the revision and body length. Compare the remaining operation
// details by digest so a failed comparison never logs a slot or token.
export function writes(page: Page, route: 'save' | 'wilderness/choice' = 'save') {
  const log: { identity: string; precondition: string; bytes: number; tagged: boolean }[] = [];
  const url = new URL('api/v1/' + route, page.url()).href;
  page.on('request', req => {
    if (req.url() !== url || req.method() !== (route === 'save' ? 'PUT' : 'POST')) return;
    const headers = req.headers(), data = req.postDataBuffer();
    const key = headers['idempotency-key'] ?? '';
    const write = [key, headers['x-save-mode'], headers['x-confirm-adventure-replacement']];
    const identity = createHash('sha256').update(JSON.stringify(write)).update(data ?? '').digest('hex');
    log.push({ identity, precondition: headers['if-match'] ?? headers['if-none-match'] ?? '',
      bytes: data?.byteLength ?? 0, tagged: key.length === 36 });
  });
  return log;
}

interface Options {
  guest?: WildernessSnapshot;
  problems?: string[];
}

export async function isolated(engine: string, run: (host: Host, page: Page) => Promise<void>,
  { guest, problems = [] }: Options = {}) {
  if (engine !== 'chromium' && engine !== 'firefox') throw Error('Unexpected test browser');
  const host = await startOwnerSave(engine, guest ? { guest } : {});
  try {
    const other = await host.inspect('google');
    const page = await host.client();
    const version = page.context().browser()?.version() ?? await page.evaluate(() => navigator.userAgent);
    test.info().annotations.push({ type: 'engine', description: version });
    page.setDefaultTimeout(12_000);
    await run(host, page);
    expect(await host.inspect('google')).toEqual(other);
    // A fresh synthetic account has no slot until the player imports one.
    expect(host.failures.filter(item => item !== '404 GET /save')).toEqual(problems);
  } finally { await host.close(); }
}
