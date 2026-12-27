// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview, type InlineConfig, type PreviewServer } from 'vite';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types';
import type { WarningWindow } from './support/wilderness/warnings-page';

const path = '/arcade/play/network-quest/';
const entry = path + 'tests/e2e/support/wilderness/index.html';
const test = base.extend<{}, { buildPage: { url: string; image: WildernessSnapshot } }>({
  buildPage: [async ({}, use) => {
    const root = await mkdtemp(join(tmpdir(), 'nq-warning-'));
    const config: InlineConfig = {
      configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'silent',
      cacheDir: join(root, 'cache'), build: { outDir: join(root, 'guest') },
      plugins: [{ name:'warnings', enforce:'pre' as const, transform(_: string, id: string) {
        if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import './warnings-page.ts'";
      } }],
      preview: { host: '127.0.0.1', port: 0, strictPort: true },
    };
    let server: PreviewServer | undefined;
    try {
      await build(config);
      server = await preview(config);
      const address = server.httpServer.address();
      if (!address || typeof address === 'string') throw Error('Missing local preview');
      const image = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '--eval', `
        import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs'
        const p = [...paths()].find(p => p.label === 'minimum/DUAL/E3/core')
        console.log(JSON.stringify(p.image))
      `], { encoding:'utf8', maxBuffer: 4*1024*1024 }));
      await use({ url:'http://127.0.0.1:' + address.port + entry, image });
    } finally {
      try { await server?.close(); }
      finally { await rm(root, { recursive:true, force:true }); }
    }
  }, { scope:'worker' }],
  page: async ({ page, buildPage }, use) => {
    const faults: string[] = [], origin = new URL(buildPage.url).origin;
    await page.context().route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() === 'GET' && url.origin === origin &&
        (url.pathname === entry || url.pathname.startsWith(path + 'assets/'))) return route.continue();
      faults.push(request.method() + ' ' + url.pathname);
      return route.abort();
    });
    page.on('pageerror', e => faults.push(e.message));
    await page.addInitScript(image => { (window as unknown as WarningWindow).arrival = image; }, buildPage.image);
    await page.exposeFunction('submitSignature', (image: unknown, request: unknown) => {
      const receipt = JSON.parse(execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',
        ['tests/state/wilderness/accord.php'], { encoding:'utf8', input: JSON.stringify([image, request, 'normal']) }));
      if (receipt.status !== 200) faults.push('PHP rejected choice ' + JSON.stringify(receipt.body));
      return receipt;
    });
    await use(page);
    expect(faults).toEqual([]);
  },
});
test.use({ hasTouch: true });
test.setTimeout(45_000);

const button = (page: Page, name: string) => page.getByRole('button', { name, exact:true });
const press = (page: Page, name: string) => button(page, name).press('Enter');
const probe = (page: Page) => page.evaluate(() => (window as unknown as WarningWindow).probe());
type Result = Awaited<ReturnType<typeof probe>>;
const run = (p: Result) => p.image.episodes.spec007.activeRun!;
const segment = (p: Result) => run(p).activeSegment;
const journal = (p: Result) => segment(p).journal;
const revoke = (page: Page) => page.evaluate(() => (window as unknown as WarningWindow).revoke());
const changeAccount = (page: Page) => page.evaluate(() => (window as unknown as WarningWindow).changeAccount());
const release = (page: Page) => page.evaluate(() => (window as unknown as WarningWindow).releaseReply());
async function visit(page: Page, url: string, room: string, opts = '') {
  await page.goto(url + '?room=' + room + opts);
  await expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', room);
}
async function hold(page: Page, target: Locator, key: 'Space' | 'Enter') {
  await target.focus();
  await page.keyboard.down(key);
  await page.keyboard.down(key);
  await page.keyboard.up(key);
}
async function doubleTap(page: Page, target: Locator, focus?: Locator) {
  await target.scrollIntoViewIfNeeded();
  const r = (await target.boundingBox())!;
  await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  if (focus) await expect(focus).toBeFocused();
  await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
}

/** Check the complete campaign and the dispatch boundary at each transition.
 * A detached retained node is deliberately clicked during the next warning. */
async function protect(page: Page, review: string, sign: string, leave = 'Back to preparation') {
  const opener = button(page, review), back = button(page, leave), yes = button(page, sign);
  const start = await probe(page);
  await opener.press('Enter');
  await expect(back).toBeFocused();
  const retired = await yes.elementHandle();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await opener.press('Space');
  await expect(back).toBeFocused();
  await back.press('Enter');
  await expect(opener).toBeFocused();
  expect(await probe(page)).toEqual(start);
  await opener.focus();
  await page.keyboard.down('Enter');
  await expect(back).toBeFocused();
  await yes.focus();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await back.focus();
  await page.keyboard.down('Space');
  await yes.focus();
  await page.keyboard.up('Space');
  for (const key of ['Enter', 'Space'] as const) await hold(page, yes, key);
  await retired!.evaluate(el => (el as HTMLElement).click());
  for (const detail of [0, 1, 2]) await yes.dispatchEvent('click', { detail });
  await yes.hover();
  await page.mouse.down();
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await back.hover();
  await page.mouse.down();
  await yes.hover();
  await page.mouse.up();
  await expect(yes).toBeEnabled();
  expect(await probe(page)).toEqual(start);
  await back.press('Enter');
  await expect(opener).toBeFocused();
  await doubleTap(page, opener, back);
  expect(await probe(page)).toEqual(start);
  if (await back.isVisible()) await back.press('Enter');
  await opener.press('Enter');
  await expect(back).toBeFocused();
  return { start, yes };
}

const endings = ['The Long Road Home', 'The Living Wilderness', 'The Master of Two Worlds', 'The Responsible Closure'];
const plans = [
  { policy:'observe', route:'s32', summary:'restored', families:'both', prediction:'L' },
  { policy:'reject', summary:'restored', style:'udp', configuration:'filtered', prediction:'L' },
  { policy:'reject', summary:'restored', families:'both', prediction:'L' },
  { policy:'observe', summary:'withdrawn', prediction:'P' },
];
const choices = ['Link-State', 'DUAL', ...endings].map((title, i) => ({
  room: i < 2 ? 'W09' : 'W24', option: i < 2 ? title : 'spec007:EW-E' + (i-1), i,
  review: 'Review ' + title + (i < 2 ? ' Accord' : ''),
  sign: i < 2 ? 'Sign the ' + title + ' Accord' : 'Sign ' + title,
}));
async function prepare(page: Page, index: number, dialogue = false) {
  const target = index < 2 ? 'Dijkstra' : 'Last Router';
  if (dialogue) {
    const unchanged = await probe(page);
    await press(page, 'Talk');
    await press(page, 'Talk to ' + target);
    await press(page, 'Skip to last');
    await press(page, 'Replay');
    await press(page, 'Skip to last');
    await page.keyboard.press('Escape');
    expect(await probe(page)).toEqual(unchanged);
  }
  await press(page, 'Use');
  await press(page, 'Use ' + target);
  if (index < 2) return;
  async function select(plan: Record<string, string>) {
    for (const [field, value] of Object.entries(plan)) {
      await page.locator('dialog[open] select[name="' + field + '"]').selectOption(value);
    }
  }
  await select(plans[index-2]!);
  await press(page, 'Send the letter');
  if (index === 5) {
    await select({ risk:'leak', finding:'leak', retest:'leak' });
    await press(page, 'Prepare report for Atlas');
  }
}
for (const { room, i, review, sign, option } of choices) {
  test('Guest ' + option + ' protects preparation and signs once', async ({ page, buildPage }) => {
    if (i === 3) await page.setViewportSize({ width:390, height:844 });
    await visit(page, buildPage.url, room);
    await prepare(page, i, true);
    const { start, yes } = await protect(page, review, sign);
    const stale = await yes.elementHandle();
    if (i === 5) await yes.dblclick();
    else await yes.press(i % 2 ? 'Space' : 'Enter');
    await stale!.evaluate(el => (el as HTMLElement).click());
    const result = await probe(page);
    expect(result.installs).toBe(start.installs + 1);
    expect(result.requests).toEqual([]);
    expect(segment(result).choices[i < 2 ? 'spec007:EW-B1' : 'spec007:EW-B2']?.option).toBe(option);
    if (i >= 2) {
      expect(result.image.outcomeHistory).toHaveLength(1);
      expect(journal(result).evidence.filter(row => row.subjectId === 'spec007:lead-great-crossing')).toHaveLength(1);
      const items = result.image.episodes.spec007.collection.itemIds;
      expect(items).toHaveLength(new Set(items).size);
    }
  });
  test('Account ' + option + ' checks stale review and recovers one PHP receipt', async ({ page, buildPage }) => {
    await visit(page, buildPage.url, room, '&account');
    await prepare(page, i);
    const unchanged = await probe(page);
    await press(page, review);
    if (i % 2) await changeAccount(page);
    else await revoke(page);
    await press(page, sign);
    expect(await probe(page)).toEqual(unchanged);
    await visit(page, buildPage.url, room, '&account&lost');
    await prepare(page, i);
    const before = await probe(page);
    await press(page, review);
    await expect(button(page, 'Back to preparation')).toBeFocused();
    await button(page, sign).dblclick();
    const retry = button(page, 'Retry the same signature');
    await expect(retry).toBeVisible();
    await hold(page, retry, 'Enter');
    await hold(page, retry, 'Space');
    const waiting = await probe(page);
    expect(waiting.requests).toHaveLength(1);
    expect(waiting.image).toEqual(before.image);
    await retry.press('Enter');
    await expect.poll(async () => (await probe(page)).installs).toBe(before.installs + 1);
    const result = await probe(page);
    expect(result.requests).toEqual([waiting.requests[0], waiting.requests[0]]);
    expect(segment(result).choices[i < 2 ? 'spec007:EW-B1' : 'spec007:EW-B2']?.option).toBe(option);
  });
}

const operations = [
  ['return','Return to the Observatory','Return to the Observatory'],
  ['replay','Replay the Wilderness','Replay the Wilderness'],
  ['load','Load Existing Save','Discard current progress and load'],
  ['replace','Replace With This Adventure','Confirm replacement'],
  ['save','Update account save','Update account save'],
  ['import','Save this adventure','Start first import'],
] as const;
async function register(page: Page) {
  await press(page, 'Game');
  await press(page, 'Expedition register');
}
for (const [action, review, confirm] of operations) {
  test('Account ' + action + ' dispatches one authorized operation', async ({ page, buildPage }) => {
    const path = '&slot=' + action + '&account';
    await visit(page, buildPage.url, 'W24', path);
    await register(page);
    const initial = await probe(page);
    await press(page, review);
    await changeAccount(page);
    await press(page, confirm);
    expect(await probe(page)).toEqual(initial);
    await visit(page, buildPage.url, 'W24', path + '&lost');
    await register(page);
    const { start, yes } = await protect(page, review, confirm);
    await yes.press('Space');
    const retry = button(page, action === 'import' ? 'Resume first import' : 'Retry same operation');
    await expect(retry).toBeFocused();
    await hold(page, retry, 'Space');
    await hold(page, retry, 'Enter');
    await page.keyboard.press('Escape');
    await expect(retry).toBeFocused();
    const waiting = await probe(page);
    expect(waiting.image).toEqual(start.image);
    expect(waiting.requests).toHaveLength(1);
    expect(JSON.parse(waiting.requests[0]!).action).toBe(action);
    await retry.dblclick();
    const done = await probe(page);
    expect(done.requests).toEqual([waiting.requests[0],waiting.requests[0]]);
    expect(done.applied).toBe(1);
    expect(done.installs).toBe(start.installs + 1);
  });
}

for (const [action, review, sign] of operations.slice(0,2)) {
  test('Guest ' + action + ' archives notes and all three hint levels once', async ({ page, buildPage }) => {
    await page.setViewportSize({ width:320, height:640 });
    await visit(page, buildPage.url, 'W24', '&slot=' + action);
    await press(page, 'Sound and reading');
    await page.getByLabel('Text size').selectOption('200');
    await page.keyboard.press('Escape');
    await press(page, 'Notebook');
    const text = 'Which side supplies the return route?';
    await page.getByLabel('My field notes').fill(text);
    await page.getByLabel('New hypothesis').fill('The return route is missing.');
    await press(page, 'Record hypothesis');
    const baseline = await probe(page), count = journal(baseline).assistance.length;
    // Both restart fixtures have already signed the hearing. Its Notebook
    // still lets the player revisit the hints without changing the verdict.
    const reviewHints = button(page, 'Review hearing hints');
    await doubleTap(page, reviewHints);
    expect(await probe(page)).toEqual(baseline);
    await hold(page, button(page, 'Show method'), 'Enter');
    expect(await probe(page)).toEqual(baseline);
    for (const [n, name] of ['Show method', 'Show worked step'].entries()) {
      await doubleTap(page, button(page, name));
      await expect(page.locator('.nq-hint-text')).toBeVisible();
      const before = await probe(page);
      expect(journal(before).assistance).toHaveLength(count + n + 1);
      await press(page, name);
      expect(await probe(page)).toEqual(before);
    }
    const { start, yes } = await protect(page, 'Show answer', 'Reveal answer', 'Cancel');
    expect(journal(start).assistance).toHaveLength(count + 2);
    await yes.press('Space');
    const disclosed = await probe(page);
    expect(journal(disclosed).assistance.slice(count).map(row => row.level)).toEqual(['method','worked','answer']);
    expect(segment(disclosed).proofs).toEqual(segment(baseline).proofs);
    await press(page, 'Show answer');
    await press(page, 'Reveal answer');
    expect(await probe(page)).toEqual(disclosed);
    await page.keyboard.press('Escape');
    await expect(reviewHints).toBeFocused();
    await expect(page.getByLabel('My field notes')).toHaveValue(text);
    await page.keyboard.press('Escape');
    await register(page);
    const restart = await protect(page, review, sign);
    await restart.yes.dblclick();
    const fresh = await probe(page);
    expect(fresh.applied).toBe(1);
    expect(fresh.requests).toEqual([]);
    expect(journal(fresh).assistance).toHaveLength(0);
    expect(journal(fresh).personalNotes).toBe('');
    const prior = action === 'return' ? run(fresh).archivedSegments.at(-1)
      : fresh.image.episodes.spec007.archivedRuns.at(-1)?.activeSegment;
    expect(prior?.journal).toEqual(journal(disclosed));
  });
}

for (const i of [0, 3, -1]) {
  const label = i < 0 ? 'Slot replace' : choices[i]!.option;
  test(label + ' rejects a late receipt after account change', async ({ page, buildPage }) => {
    const choice = choices[i];
    await visit(page, buildPage.url, choice?.room ?? 'W24', '&delay&account' + (choice ? '' : '&slot=replace'));
    if (choice) await prepare(page, i);
    else await register(page);
    await press(page, choice?.review ?? 'Replace With This Adventure');
    const before = await probe(page);
    await button(page, choice?.sign ?? 'Confirm replacement').dblclick();
    const pending = await probe(page);
    expect(pending.requests).toHaveLength(1);
    expect(pending.image).toEqual(before.image);
    await changeAccount(page);
    await release(page);
    await expect.poll(async () => (await probe(page)).replies).toBe(1);
    const done = await probe(page);
    expect(done.installs).toBe(before.installs);
    expect(done.applied).toBe(0);
    expect(done.requests).toEqual(pending.requests);
    expect(done.image).toEqual(before.image);
  });
}


test('First touch confirms only after a distinct review tap', async ({ page, buildPage }) => {
  await page.setViewportSize({ width:390, height:844 });
  await visit(page, buildPage.url, 'W24');
  await prepare(page, 3);
  const before = await probe(page);
  await button(page, choices[3]!.review).tap();
  await expect(button(page,'Back to preparation')).toBeFocused();
  expect(await probe(page)).toEqual(before);
  await button(page, choices[3]!.sign).tap();
  await expect.poll(async () => (await probe(page)).installs).toBe(before.installs + 1);
});

// Browser-native access keys reach the direct click path also used by
// assistive activation. A DOM-dispatched click is not equivalent.
test('A trusted direct activation remains available', async ({ page, buildPage, browserName }) => {
  await visit(page, buildPage.url, 'W09');
  await prepare(page, 0);
  await press(page, choices[0]!.review);
  const trigger = button(page, choices[0]!.sign);
  await trigger.evaluate(el => {
    if (!(el instanceof HTMLButtonElement)) throw Error('Missing native control');
    el.accessKey = 'j';
    el.addEventListener('click', e => {
      document.body.dataset['activation'] = String(e.isTrusted) + '-' + e.detail;
    }, { capture:true });
  });
  if (browserName === 'chromium') {
    // Chromium needs the character as well as the modifiers. Playwright
    // normally omits text on chords that include Control or Alt.
    const session = await page.context().newCDPSession(page);
    const key = { modifiers:process.platform === 'darwin' ? 3 : 1, key:'j', code:'KeyJ', windowsVirtualKeyCode:74 };
    await session.send('Input.dispatchKeyEvent', { ...key, type:'keyDown', text:'j', unmodifiedText:'j' });
    await session.send('Input.dispatchKeyEvent', { ...key, type:'keyUp' });
    await session.detach();
  } else await page.keyboard.press(process.platform === 'darwin' ? 'Control+Alt+j' : 'Alt+Shift+j');
  await expect(page.locator('body')).toHaveAttribute('data-activation', 'true-0');
  expect(segment(await probe(page)).choices['spec007:EW-B1']?.option).toBe('Link-State');
});
