// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test as base, type Locator, type Page, type Route } from '@playwright/test';
import { resolve, sep } from 'node:path';
import { staticBuild } from './support/candidate-root';
import { tabTo } from './support/adventure-controls';
import { expectReadableSigns } from './support/walk-signs';
import { openTransferFixture } from '../fixtures/spec002/transfer-fixture';
import campaign from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };
import stable from '../fixtures/spec002/tree-stable.json' with { type: 'json' };
import events from '../fixtures/spec002/tree-events.json' with { type: 'json' };

const game = 'https://game.invalid/arcade/play/network-quest/';
const build = staticBuild;
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const pathOf = (hops: string[][]) => hops.map(pair => pair.join(' → ')).join(' · ');

// The T059 entry before O05. The real title must load this safe position
// through Continue. Rehearsal cannot modify it or sign the only crew away.
function entry() {
  const record = structuredClone(campaign);
  const city = record.episodes.spec002;
  const run = city.activeRun;
  Object.assign(run, {
    roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry', safeState: 'safe-preparation',
    configurationRevision: 1, completedObjectiveIds: run.completedObjectiveIds.slice(0, 4),
    choices: { 'IC-B1': null, 'IC-B2': null }, issuedInventory: [], dialogueEffectIds: [], completedQuestIds: [], flags: {},
  });
  run.journal.evidence = run.journal.evidence.filter(e => e.roomId === 'spec002:C03');
  run.journal.mapRoomIds = run.journal.mapRoomIds.slice(0, 9);
  run.journal.personalNotes = 'The direct crossing is open. Check all six ends before sending.';
  city.archivedRuns = [];
  record.outcomeHistory = record.outcomeHistory.filter(e => e.episodeId === 'spec001' && e.runId !== run.runId);
  return JSON.stringify(record);
}

// Route the built client and its disposable PHP fixture entirely in process.
// No provider, hosted account, HTTP session or test hook in the game.
const test = base.extend<{ enter: (width: number, height: number, textScale?: 1 | 2) => Promise<void> }>({
  enter: async ({ page }, use) => {
    const fixture = openTransferFixture(false, true);
    const client = fixture.client(false);
    const transport = fixture.transport(false);
    const errors: string[] = [], writes: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const raw = entry();
    try {
      const session = await client.getSession();
      if (!session.ok || session.data.state !== 'authenticated') throw Error('Missing local session');
      const { etag } = session.data.preferences;
      const prepared = client.prepareSaveWrite({ requestId: crypto.randomUUID(), mode: 'manual',
        precondition: { header: 'If-None-Match', value: '*' }, confirmAdventureReplacement: false, bodyBytes: Buffer.from(raw) });
      if (!prepared.ok || !(await client.putSave(prepared.request)).ok) throw Error('Invalid Canopy fixture');
      await page.route('**/*', async route => {
        const req = route.request(), url = req.url();
        if (!url.startsWith(game)) return route.abort();
        const path = new URL(url).pathname.slice(new URL(game).pathname.length);
        if (path.startsWith('api/v1/')) {
          if (req.method() !== 'GET') writes.push(req.method() + ' ' + path);
          const headers = Object.fromEntries(Object.entries(req.headers()).filter(([k]) => /^(accept|content-type|if-|x-|idempotency-key)/.test(k)));
          const response = await transport(url, { method: req.method(), headers, body: req.postData() ?? '' });
          return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
            body: Buffer.from(await response.arrayBuffer()) });
        }
        const file = resolve(build, path || 'index.html');
        return file.startsWith(build + sep) ? route.fulfill({ path: file }) : route.abort();
      });
      await use(async (width, height, textScale = 1) => {
        const muted = await client.patchPreferences({ textScale, reducedMotion: 'on', musicVolume: 0,
          effectsVolume: 0, voiceVolume: 0, autosaveEnabled: false }, etag);
        expect(muted.ok).toBe(true);
        await page.setViewportSize({ width, height });
        await page.goto(game);
        const resume = button(page, 'Continue');
        await expect(resume).toHaveAttribute('aria-disabled', 'false');
        await tabTo(page, resume);
        await page.keyboard.press('Enter');
        await expect(page.getByRole('heading', { name: 'Spanning Tree Canopy', exact: true })).toBeFocused();
      });
      expect(errors).toEqual([]);
      expect(writes).toEqual([]);
      const saved = await client.getSave();
      expect(saved.ok && saved.snapshotJson === raw).toBe(true);
    } finally {
      client.dispose();
      await fixture.close();
    }
  },
});

test.use({ serviceWorkers: 'block' });

const readings = (page: Page) => page.locator('.canopy-phase, .canopy-line, .canopy-target, .canopy-pin, '
  + '.canopy-carrier, .canopy-state, .canopy-reply').allTextContents();

async function retry(page: Page, leaf: string) {
  await tabTo(page, button(page, 'Retry artwork'));
  await page.keyboard.press('Enter');
  await expect(page.locator('button[data-leaf="' + leaf + '"]')).toBeFocused();
}

async function holdOnce(page: Page, url: string) {
  let held!: (route: Route) => void;
  const waiting = new Promise<Route>(resolve => { held = resolve; });
  await page.route(url, route => held(route), { times: 1 });
  return { waiting };
}

async function loseContext(page: Page) {
  const model = page.locator('canvas.canopy-model');
  await expect(model).toHaveAttribute('data-rig', 'still');
  await model.evaluate(canvas => {
    const extension = (canvas as HTMLCanvasElement).getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (!extension) throw Error('Real WebGL loss is required');
    extension.loseContext();
  });
  await expect(model).toHaveCount(0);
  await expect(page.locator('.canopy-retry')).toBeVisible();
  await expect(page.locator('.canopy-art-status')).toHaveText('3D unavailable');
}

test('wide notebook signs stay legible when the map changes columns at doubled type', async ({ page, enter }) => {
  await enter(1920, 1080, 2);
  await page.keyboard.press('n');
  const book = page.getByRole('dialog', { name: 'Field notebook' });
  await book.getByRole('button', { name: 'Walk map' }).press('Enter');
  const chart = book.getByRole('group', { name: 'Select a visited room' });
  for (const width of [1920, 1440, 1680, 2560]) {
    await page.setViewportSize({ width, height: 1080 });
    await expectReadableSigns(chart, 9);
    await expect(chart.getByRole('button', { name: /^C09 / })).toHaveAttribute('aria-current', 'location');
  }
  await book.locator('.city-map-page summary').press('Enter');
  await book.getByRole('button', { name: /C06 · Tagbridge/ }).press('Space');
  await expect(book.locator('.city-map-page [aria-live]')).toContainText('Tagbridge');
  await page.keyboard.press('Escape');
  await expect(book.getByRole('button', { name: 'Walk map' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Notebook')).toBeFocused();
});

test('a live, discarding C2, a probe and a confirmed reply survive losses in the room and the table', async ({ page, enter }) => {
  await enter(1280, 720);
  const key = (value: string) => page.keyboard.press(value);
  const table = page.getByRole('dialog', { name: 'Port table' });
  const leaf = page.locator('button[data-leaf=C2]');
  const model = page.locator('canvas.canopy-model');
  await expect(model).toHaveAttribute('data-art', 'ready');
  await key('u');
  await key('6');
  await expect(leaf).toBeFocused();
  await expect(page.locator('.canopy-carrier')).toHaveText('● Carrier up');
  await expect(page.locator('.canopy-state')).toHaveText('Ⅱ alternate · discarding');
  await key('p');
  await expect(button(table, 'Close port table')).toBeFocused();
  for (const [id, port] of Object.entries(stable.settledTree.ends)) {
    const row = table.getByRole('row').filter({ has: page.locator('[data-port="' + id + '"]') });
    await expect(row).toContainText(port.role);
    await expect(row).toContainText(port.state);
  }
  await key('ArrowRight');
  await key('ArrowRight');
  await key('ArrowRight');
  await key('Escape');
  await expect(button(page, 'Port table')).toBeFocused();
  const probe = pathOf(events.linkLoss.probe.hops);
  await expect(page.locator('.canopy-line')).toContainText(probe);
  await expect(page.locator('.canopy-reply')).toHaveText('◇ No confirmed reply');
  const before = await readings(page);
  await loseContext(page);
  await expect(button(page, 'Port table')).toBeFocused();
  expect(await readings(page)).toEqual(before);
  await retry(page, 'C2');
  await expect(model).toHaveAttribute('data-art', 'ready');
  expect(await readings(page)).toEqual(before);
  await key('p');
  await key('6');
  const selected = button(table, 'Cedar C2');
  await expect(selected).toBeFocused();
  const report = table.locator('.ledger-fields');
  const fields = await report.innerText();
  await loseContext(page);
  await expect(selected).toBeFocused();
  expect(await report.innerText()).toBe(fields);
  await expect(table.locator('.ledger-service')).toContainText(probe);
  await key('ArrowRight');
  const returned = pathOf(events.linkLoss.reply.hops);
  await expect(table.locator('.ledger-service')).toContainText(returned);
  await expect(table).toContainText('Reply confirmed at C3');
  await expect(table).toContainText('Prediction C2');
  await key('Escape');
  await expect(button(page, 'Port table')).toBeFocused();
  await expect(page.locator('.canopy-line')).toContainText(returned);
  const receipt = await readings(page);
  await retry(page, 'C2');
  await expect(model).toHaveAttribute('data-route', 'ABC');
  expect(await readings(page)).toEqual(receipt);
  await key('n');
  const notebook = page.getByRole('dialog', { name: 'Field notebook' });
  await expect(notebook).toContainText(returned);
  await key('Escape');
  await expect(button(page, 'Notebook')).toBeFocused();
});

test('a late missing leaf rig preserves the paused report, independent pin and root-loss return', async ({ page, enter }) => {
  const { waiting } = await holdOnce(page, '**/spanning-tree/rig.glb');
  await enter(1440, 900);
  const request = await waiting;
  const key = (value: string) => page.keyboard.press(value);
  const table = page.getByRole('dialog', { name: 'Port table' });
  const model = page.locator('canvas.canopy-model');
  await page.getByRole('combobox', { name: 'Rehearsal' }).selectOption('root');
  await tabTo(page, button(page, 'Port table'));
  await key('Enter');
  await key('u');
  await key('4');
  await key('6');
  await key('ArrowRight');
  const fields = table.locator('.ledger-fields dd');
  await expect(fields).toHaveCount(13);
  await expect(table).toContainText('Earlier Received BPDU');
  await expect(button(table, 'Cedar C2')).toBeFocused();
  const report = await fields.allTextContents();
  await request.fulfill({ status: 404, body: '' });
  await expect(page.locator('.canopy-retry')).toBeVisible();
  await expect(button(table, 'Cedar C2')).toBeFocused();
  expect(await fields.allTextContents()).toEqual(report);
  await expect(table).toContainText('Prediction B2');
  await expect(table).toContainText('Alder goes dark');
  await key('ArrowRight');
  await key('ArrowRight');
  await expect(table.locator('.ledger-service')).toContainText(pathOf(events.rootLoss.probe.hops));
  await expect(table).toContainText('No confirmed reply');
  await key('ArrowRight');
  await key('p');
  await expect(button(page, 'Port table')).toBeFocused();
  await expect(page.locator('.canopy-target')).toHaveText('Use · Cedar C2');
  await expect(page.locator('.canopy-line')).toContainText(pathOf(events.rootLoss.reply.hops));
  await expect(page.locator('.canopy-reply')).toHaveText('✓ Reply confirmed at C3');
  const before = await readings(page);
  await retry(page, 'C2');
  await expect(model).toHaveAttribute('data-route', 'BC');
  expect(await readings(page)).toEqual(before);
  const mode = page.getByRole('combobox', { name: 'Scene' });
  await mode.selectOption('low');
  await expect(model).toHaveAttribute('data-detail', 'low');
  await tabTo(page, button(page, 'Previous step'));
  await loseContext(page);
  await expect(button(page, 'Previous step')).toBeFocused();
  await expect(mode).toHaveValue('low');
  expect(await readings(page)).toEqual(before);
  await key('Enter');
  await expect(page.locator('.canopy-reply')).toHaveText('◇ No confirmed reply');
  await mode.selectOption('text');
  await expect(page.locator('button[data-leaf=C2] .canopy-reading')).toContainText('root · forwarding');
  await tabTo(page, button(page, 'Step'));
  await key('Enter');
  expect(await readings(page)).toEqual(before);
  await retry(page, 'C2');
  await expect(model).toHaveAttribute('data-route', 'BC');
  await expect(model).toHaveAttribute('data-art', 'ready');
  expect(await readings(page)).toEqual(before);
});

for (const [width, height, scale] of [[390, 844, 1], [320, 700, 2]] as const) {
  test('undecodable leaf engraving and absent portraits at ' + width + ' px and ' + 100 * scale + '% text', async ({ page, enter }) => {
    await page.route('**/canopy-cutaway-*.svg', route => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: 'not an image' }), { times: 1 });
    await page.route('**/images/canopy/tree.webp', route => route.abort(), { times: 1 });
    await page.route('**/canopy-tree-*.svg', route => route.abort(), { times: 1 });
    await enter(width, height, scale);
    const key = (value: string) => page.keyboard.press(value);
    const table = page.getByRole('dialog', { name: 'Port table' });
    const engraving = page.locator('.canopy-engraving');
    await expect(engraving).toBeHidden();
    const repair = button(page, 'Retry artwork');
    await expect(repair).toHaveAccessibleDescription('Print unavailable');
    // Enlarged, wrapped status text once covered the retry label at 320 px.
    const switchFace = await repair.evaluate(control => {
      const status = document.getElementById(control.getAttribute('aria-describedby')!)!;
      const caption = document.createRange();
      caption.selectNodeContents(control);
      const box = control.getBoundingClientRect();
      return { clear: status.getBoundingClientRect().bottom <= caption.getBoundingClientRect().top,
        target: box.width >= 44 && box.height >= 44 };
    });
    expect(switchFace).toEqual({ clear: true, target: true });
    await expect(page.locator('.nq-city-visit')).toHaveCSS('font-size', scale * 16 + 'px');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await key('t');
    await key('6');
    const bowl = page.getByRole('dialog', { name: 'Speaking bowl' });
    await expect(bowl.locator('.canopy-portrait')).toHaveAttribute('hidden', '');
    await expect(button(bowl, 'Next dialogue line')).toBeFocused();
    const speech = await bowl.locator('.canopy-speech').innerText();
    expect(speech).toContain('listening');
    await key('ArrowRight');
    await expect(bowl).toContainText('BPDUs');
    await key('ArrowLeft');
    const portrait = bowl.locator('.canopy-portrait');
    await expect(portrait).toBeVisible();
    await portrait.evaluate(img => (img as HTMLImageElement).decode());
    await expect(bowl.locator('.canopy-speech')).toHaveText(speech);
    await key('Escape');
    await expect(page.locator('button[data-leaf=C2]')).toBeFocused();
    await key('u');
    await key('6');
    await key('p');
    await key('ArrowRight');
    await key('5');
    await expect(table.locator('.ledger-record h3')).toBeFocused();
    await expect(table).toContainText('Cedar · C1');
    await expect(table).toContainText('Earlier Received BPDU');
    await expect(table).toContainText('Prediction C2');
    expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await key('Escape');
    await expect(page.locator('.canopy-carrier')).toHaveText('× Carrier down');
    const before = await readings(page);
    await retry(page, 'C1');
    await expect(engraving).toBeVisible();
    await engraving.evaluate(img => (img as HTMLImageElement).decode());
    expect(await readings(page)).toEqual(before);
    await key('p');
    await expect(button(table, 'Close port table')).toBeFocused();
    await expect(table).toContainText('Cedar · C1');
    await expect(table).toContainText('Prediction C2');
    await key('ArrowRight');
    await key('6');
    await expect(table).toContainText('Cedar · C2');
    await expect(table.locator('.ledger-fields')).toContainText('At C2 · 4 + 4 = 8');
  });
}

test('losing the engraving and the skyline leaves the model live through a late recovery in the table', async ({ page, enter }) => {
  await page.route('**/canopy-cutaway-*.svg', route => route.abort(), { times: 1 });
  await page.route('**/images/canopy/tramways.webp', route => route.fulfill({ status: 404, body: '' }), { times: 1 });
  await enter(1440, 900);
  const key = (value: string) => page.keyboard.press(value);
  const model = page.locator('canvas.canopy-model');
  const table = page.getByRole('dialog', { name: 'Port table' });
  await expect(model).toHaveAttribute('data-art', 'fallback');
  await expect(page.locator('.canopy-engraving')).toHaveAttribute('hidden', '');
  const canvas = await model.evaluateHandle(node => node);
  await key('u');
  await key('4');
  const before = await readings(page);
  const { waiting } = await holdOnce(page, '**/images/canopy/tramways.webp?*');
  await retry(page, 'B2');
  expect(await readings(page)).toEqual(before);
  await key('p');
  await key('ArrowRight');
  await key('6');
  const selected = button(table, 'Cedar C2');
  await expect(selected).toBeFocused();
  const fields = table.locator('.ledger-fields dd');
  await expect(fields).toHaveCount(13);
  const report = await fields.allTextContents();
  await (await waiting).fallback();
  await expect(model).toHaveAttribute('data-art', 'ready');
  expect(await canvas.evaluate(el => el.isConnected)).toBe(true);
  await canvas.dispose();
  await expect(selected).toBeFocused();
  await expect(table).toContainText('Loss · C2 · ◆ Prediction B2');
  expect(await fields.allTextContents()).toEqual(report);
  await key('p');
  await expect(button(page, 'Port table')).toBeFocused();
  await expect(page.locator('.canopy-line')).toContainText('A2–C1 loses carrier');
  await expect(button(page, 'Retry artwork')).toBeHidden();
});

// The compendium shares the verb rail. A second line on any one command
// can shrink the whole stage, even if the selected port is still readable.
test('the seven shortcuts share one rail and leave the Canopy over three quarters of the frame', async ({ page, enter }) => {
  await enter(1280, 720);
  const game = page.locator('.canopy-room');
  const canvas = game.locator('canvas.canopy-model');
  const commands = game.locator('.nq-game-toolbar button');
  await expect(canvas).toHaveAttribute('data-art', 'ready');
  await expect(commands).toHaveCount(10);
  await page.keyboard.press('u');
  await page.keyboard.press('6');
  for (const [width, height] of [[1280, 720], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await expect.poll(() => canvas.evaluate(el => el.getBoundingClientRect().height / innerHeight))
      .toBeGreaterThan(0.75);
    const labels = await commands.evaluateAll(actions => actions.map(action => {
      const box = action.getBoundingClientRect();
      const label = action.querySelector('span') ?? action;
      const key = action.querySelector('kbd:not([hidden])');
      const badge = key?.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(label.lastChild!);
      const name = text.getBoundingClientRect();
      return {
        key: key ? getComputedStyle(key, '::after').content.replaceAll('"', '') : null, top: Math.round(box.top),
        usable: box.width >= 44 && box.height >= 44 && box.bottom <= innerHeight + 1,
        inline: name.height > 0 && (!badge || (badge.height > 0 && badge.top < name.bottom && badge.bottom > name.top)),
        inside: name.left >= box.left - 1 && (badge ?? name).right <= box.right + 1 && action.scrollWidth <= action.clientWidth + 1,
      };
    }));
    expect(labels.map(value => value.key)).toEqual(['W','L','T','U','I','N','C',null,null,null]);
    expect(new Set(labels.map(value => value.top)).size).toBe(1);
    for (const label of labels) expect(label).toMatchObject({usable:true, inline:true, inside:true});
    await expect(game.locator('.canopy-target')).toContainText('Cedar C2');
  }
  await page.keyboard.press('c');
  await expect(game.getByRole('dialog', { name: 'Compendium', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(game,'Compendium')).toBeFocused();
  await expect(game.locator('.canopy-target')).toContainText('Cedar C2');
});
