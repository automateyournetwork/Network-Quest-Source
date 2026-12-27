// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openGame } from './support/wilderness/game';
import { openFrame, pressButton, tabTo } from './support/adventure-controls';
import { moveWilderness } from '../../src/state/wilderness/run';
import { earlierView } from '../../src/state/migrations/wilderness-origins';
import { legacy, readCampaign } from './support/wilderness/resume-path';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types';
import { authorize, openWildernessAccount } from './support/wilderness/account';

const title = 'Start Level 3 · The Endless Wilderness';
const begin = 'Begin at the Outer Postern';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const press = (page: Page, name: string | RegExp) => button(page,name).press('Enter');
const stage = (page: Page) => page.locator('.nq-guest-stage');
const here = (page: Page, id: string) => expect(stage(page)).toHaveAttribute('data-room', id);
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.describe.configure({ mode: 'default', timeout: 65_000 });

const resume = 'Resume Level 3 · The Endless Wilderness';
const roads = 'Walk or use the Atlas';
const city = 'Play Level 2 · Iron City';
const lift = 'Play Level 1 · The Underworld';
const escape = (page: Page) => page.keyboard.press('Escape');
const dialog = (page: Page) => page.locator('dialog[open]').last();
const fixture = (name: string): WildernessSnapshot =>
  JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json','utf8'));
async function menu(page: Page, item: string) {
  await openFrame(page, 'Game', control => control.press('Enter'));
  await press(page, item);
}
async function walk(page: Page, to: string) {
  await menu(page, roads);
  await press(page, new RegExp('^Walk to ' + to));
  await here(page, to);
}
async function atlas(page: Page, to: string) {
  await menu(page, roads);
  await dialog(page).locator('select').selectOption('spec007:' + to);
  await press(page, 'Fast travel to ' + to);
  await here(page, to);
}
async function start(page: Page) {
  await press(page, title);
  await press(page, begin);
  await here(page,'W01');
}
async function returnTo(page: Page, to: string) {
  await press(page, new RegExp('^Resume at ' + to));
  await here(page,to);
}
async function resumeFrom(page: Page, to: string) {
  await menu(page, resume);
  await returnTo(page,to);
}
async function picture(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(name + '.png') });
}

// Run before Playwright creates its shared browser. This case owns one
// isolated persistent context, the local CA and the disposable PHP service.
test.describe('Account boundary', () => {
  test('ordinary HTTPS title preserves a real occupied slot while exploring as a guest', async ({ browserName }) => {
    if (browserName !== 'chromium' && browserName !== 'firefox') throw Error('Unexpected browser');
    const local = await openWildernessAccount(browserName,null);
    try {
      await local.seed('github', fixture('compact'));
      const before = await local.inspect('github');
      const other = await local.inspect('google');
      expect(before.revision).toBe(1);
      expect(before.saves.rows).toBe(1);
      const page = await local.client();
      page.setDefaultTimeout(10_000);
      await expect(button(page,title)).toBeEnabled({timeout:25_000});
      await press(page,'Continue');
      await authorize(page,'github','Approve','GitHub');
      await expect(button(page,'Continue')).toHaveAttribute('aria-disabled','false');
      await press(page,'Continue');
      await expect(page.getByRole('dialog', { name:'Restore your saved expedition' })).toContainText('Your slot is unchanged');
      await expect(button(page,'Load Existing Save')).toHaveCount(0);
      await escape(page);
      await press(page,title);
      await expect(dialog(page)).toContainText('separate guest adventure');
      await press(page,begin);
      await here(page,'W01');
      await walk(page,'W02');
      await menu(page,lift);
      await expect(page.getByRole('heading',{ name:'The Arrival Lift' })).toBeVisible();
      await menu(page,'Save');
      const register = page.getByRole('dialog', { name: 'Your expedition' });
      await expect(register).toContainText('Your slot is unchanged');
      await expect(register.getByRole('button', { name: /Update account save|Replace account save/ })).toHaveCount(0);
      await escape(page);
      await expect(register).toHaveCount(0);
      await press(page,resume);
      await returnTo(page,'W02');
      await menu(page,'Return to title');
      await press(page,'Continue');
      await expect(page.getByRole('dialog', { name:'Restore your saved expedition' })).toContainText('Your slot is unchanged');
      await expect(button(page,'Load Existing Save')).toHaveCount(0);
      await escape(page);
      await press(page,resume);
      await returnTo(page,'W02');
      expect(local.traffic.filter(row => !row.startsWith('GET '))).toEqual(['POST /auth/github/start']);
      expect(await local.inspect('github')).toEqual(before);
      expect(await local.inspect('google')).toEqual(other);
    } finally { await local.close(); }
  });
});

test.describe('Ordinary build and the in-memory edition', () => {
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(7_000);
    await page.emulateMedia({ reducedMotion:'reduce' });
  });

  for (const level of [1, 2]) test('Level ' + level + ' keeps the room through the title, help and a cancelled restart', async ({ page }) => {
    const { errors, traffic } = await openGame(page);
    const city = level === 2;
    const back = city ? 'Resume Level 2 · Iron City' : 'Resume Level 1 · The Underworld';
    await press(page, city ? 'Start Level 2 · Iron City' : 'New Adventure');
    if (city) await press(page, 'Begin at Threshold Customs');
    await pressButton(page, 'Talk');
    const selected = button(page, 'Talk');
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await openFrame(page, 'Game', control => control.press('Enter'));
    const pictures = page.locator('[aria-label="Game menu"] button[data-chapter]:visible');
    await expect(page.getByRole('dialog', { name: 'Game menu' })
      .locator('.nq-reading-space + .nq-guide-links')).toHaveCount(1);
    await expect(pictures).toHaveCount(3);
    await expect(pictures.first()).toHaveAccessibleName(city ? lift : 'New Adventure');
    await press(page, 'Return to title');
    await expect(button(page, back)).toBeFocused();
    await expect(page.locator('.nq-game-toolbar:visible')).toHaveCount(0);
    await press(page, 'Controls');
    await escape(page);
    await expect(button(page, 'Controls')).toBeFocused();
    await press(page, 'New Adventure');
    await expect(page.getByRole('dialog')).toBeVisible();
    await escape(page);
    await expect(button(page, back)).toBeVisible();
    await press(page, back);
    await expect(button(page, 'Game')).toBeFocused();
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await page.setViewportSize({ width: 320, height: 640 });
    await menu(page, 'Return to title');
    await press(page, title);
    await expect(button(page, /Begin at the Outer Postern/)).toBeEnabled();
    await escape(page);
    await press(page, back);
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  for (const level of [1, 2]) test('Level ' + level + ' keeps the stage and full captions reachable at double text', async ({ page }) => {
    const { errors, traffic } = await openGame(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await press(page, level === 1 ? 'New Adventure' : 'Start Level 2 · Iron City');
    if (level === 2) await press(page, 'Begin at Threshold Customs');
    const caption = page.locator('.nq-game-stage:visible > .nq-media-caption');
    await expect(caption).toContainText(level === 1 ? 'The lift stops' : 'Welcome to Customs');
    if (level === 2) {
      // When just the name shows above the caption, Tab must reveal the
      // instrument's reading as well. It starts on the next line.
      await page.setViewportSize({ width: 320, height: 568 });
      const bench = page.locator('.city-scroll .post-object[aria-keyshortcuts="3"]');
      await expect(bench).toContainText('Untested');
      await tabTo(page, bench);
      await expect(bench).toBeInViewport({ ratio: 0.98 });
      await page.setViewportSize({ width: 320, height: 640 });
    }
    await press(page, 'Sound and reading');
    const sound = page.getByRole('dialog', { name: 'Sound and reading' });
    await expect(sound.locator('details > .nq-reading-space + .nq-media-cue:visible').first()).toBeVisible();
    if (level === 2) {
      await expect(sound.locator('.city-mix > .nq-reading-space + label')).toHaveCount(2);
      await expect(sound.locator('.city-sounds > .nq-reading-space + p')).toBeVisible();
    }
    await page.getByRole('slider', { name: 'Text size', exact: true }).fill('2');
    await escape(page);
    if (level === 2) {
      await page.setViewportSize({ width: 320, height: 568 });
      const bench = page.locator('.city-scroll .post-object[aria-keyshortcuts="3"]');
      await tabTo(page, bench);
      await expect(bench).toBeFocused();
      // Check the first landing, while the transient caption still takes space.
      const clearance = await bench.locator('.post-plaque').evaluate(plaque => {
        const pane = plaque.closest('.city-scroll')!.getBoundingClientRect();
        const box = plaque.getBoundingClientRect();
        const style = getComputedStyle(plaque);
        const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        return Math.min(box.top - pane.top, pane.bottom - box.bottom) - ring;
      });
      expect(clearance).toBeGreaterThanOrEqual(0);
      await expect(bench.locator('.post-mark')).toBeInViewport({ ratio: 1 });
    }
    const read = button(page, 'Read full caption');
    const full = page.getByRole('dialog', { name: 'Full caption', exact: true });
    for (const [width, height] of [[320, 640], [390, 844], [640, 360]] as const) {
      await page.setViewportSize({ width, height });
      const scene = page.locator(level === 1 ? '.nq-game-stage:visible' : '.city-scroll');
      await expect.poll(() => scene.evaluate(node => node.clientHeight)).toBeGreaterThanOrEqual(height < 400 ? 80 : 170);
      await expect(read).toBeInViewport();
      const line = await caption.innerText();
      await read.press('Enter');
      await expect(full).toContainText(line);
      if (level === 2) await expect(full).toContainText('Bench instrument');
      await escape(page);
      await expect(read).toBeFocused();
    }
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test.describe('Touch', () => {
    test.use({ hasTouch:true, viewport:{width:320,height:640} });
    test('the narrow title, road and safe return work by touch', async ({ page }) => {
      const { errors, traffic } = await openGame(page);
      const tap = (name:string | RegExp) => button(page,name).tap();
      await tap(title);
      await tap(begin);
      await here(page,'W01');
      await openFrame(page,'Game', control => control.tap());
      await tap(roads);
      await tap(/^Walk to W02/);
      await here(page,'W02');
      await openFrame(page,'Game', control => control.tap());
      await tap('Return to title');
      await tap(resume);
      await tap(/^Resume at W02/);
      await here(page,'W02');
      expect(traffic).toEqual(['api/v1/session']);
      expect(errors).toEqual([]);
    });
  });

  test('ordinary title, keyboard cancel, memory guest and the earlier starts', async ({ page }) => {
    const { traffic, errors, assets } = await openGame(page);
    await expect(button(page, title)).toBeEnabled();
    expect(assets.some(file => /W01|W05|W21|W24/.test(file))).toBe(false);
    await press(page, title);
    await expect(page.getByRole('dialog', { name: title })).toContainText('The Blank Atlas');
    await press(page, 'Cancel');
    await expect(button(page,title)).toBeFocused();
    await press(page, title);
    await press(page, begin);
    await here(page,'W01');
    await expect(stage(page)).toContainText('The Blank Atlas');
    // The whole-window reading skips buttons. Each speaker needs a pause
    // before their line, even on reopening or without an audible voice.
    const sound = page.getByRole('dialog', { name: 'Sound and reading' });
    for (let visit = 0; visit < 2; visit++) {
      await press(page, 'Sound and reading');
      await expect(sound.locator('.nq-room-voices li strong + .nq-reading-space + p')).toHaveCount(2);
      await expect(sound.locator('.nq-reading-space + .nq-room-voices')).toHaveCount(1);
      await expect(sound.locator('.nq-expedition-settings + .nq-reading-space + .nq-room-views')).toHaveCount(1);
      await expect(sound.locator('.nq-reading-space + .nq-reading-space')).toHaveCount(0);
      await escape(page);
    }
    await press(page, 'Scene');
    const scene = page.getByRole('dialog', { name: 'Scene objects and exits' });
    await expect(scene.locator('.nq-shell-status + .nq-reading-space + .nq-shell-scene')).toHaveCount(1);
    await escape(page);
    await press(page, 'Evidence');
    const evidence = page.getByRole('dialog', { name: 'Evidence and captions' });
    await expect(evidence.locator('.nq-reading-space + .nq-shell-evidence + .nq-reading-space + .nq-shell-captions')).toHaveCount(1);
    await escape(page);
    expect(assets.some(file => /W05|W21|W24/.test(file))).toBe(false);
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('guest Retry, evidence, Atlas, scenic gates, parked title and reload', async ({ page }) => {
    await page.setViewportSize({ width:390, height:844 });
    const { errors, traffic } = await openGame(page);
    await expect(button(page,title)).toBeEnabled();
    await picture(page, 'title');
    await tabTo(page,button(page,title));
    await page.keyboard.press('Enter');
    await picture(page, 'start');
    await press(page, begin);
    await here(page,'W01');
    await picture(page,'postern');
    const choose = (key:string, value:string) => dialog(page).locator('input[name="' + key + '"][value="' + value + '"]').check();
    async function send(ttl:'63'|'64') {
      await press(page,'Look');
      await press(page,'Look at NQ letter');
      await press(page,'Use');
      await press(page,'Use NQ letter');
      await choose('sender','192.0.2.31');
      await choose('gateway','192.0.2.1');
      await press(page,'Hand the letter to Gary');
      await press(page,'Talk');
      await press(page,'Talk to ARP Seal');
      await press(page,'Use');
      await press(page,'Use ARP Seal');
      await choose('nextHop','203.0.113.2');
      await press(page,'Ask the Seal to resolve it');
      await press(page,'Use NQ letter');
      await choose('arrivingDestinationMac','02:00:00:00:10:01');
      await press(page,'Next choice');
      await choose('departingDestinationMac','02:00:00:00:30:02');
      await choose('departingSourceMac','02:00:00:00:30:01');
      await press(page,'Next choice');
      await choose('sourceIp','192.0.2.31');
      await choose('destinationIp','198.51.100.7');
      await press(page,'Next choice');
      await choose('ttl',ttl);
      await press(page,'Seal and send');
    }
    await send('64');
    await press(page,'Try again');
    await expect(stage(page)).toContainText('Attempt 2');
    await expect(page.locator('.nq-shell-status')).toContainText('Earlier observations are stale');
    await send('63');
    await expect(dialog(page)).toContainText('O01 complete');
    await escape(page);
    await walk(page,'W02');
    await walk(page,'W03');
    await menu(page,roads);
    await expect(button(page,/^Walk to W04/)).toHaveCount(0);
    await press(page,/^Visit W04/);
    await expect(dialog(page)).toContainText('Scenic visit only');
    await press(page,/^Visit W05/);
    await expect(dialog(page)).toContainText('Living Maps');
    await expect(dialog(page).locator('img')).toBeVisible();
    await press(page,'Leave tour · Return to W03');
    await here(page,'W03');
    await atlas(page,'W01');
    await expect(stage(page)).toContainText('Attempt 2');
    await menu(page,'Return to title');
    await press(page,resume);
    await returnTo(page,'W01');
    await expect(stage(page)).toContainText('Attempt 2');
    await page.reload();
    await expect(button(page,title)).toBeEnabled();
    await expect(button(page,resume)).toHaveCount(0);
    expect(traffic).toEqual(['api/v1/session','api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('direct W02, real Threshold Customs and Arrival Lift, one parked adventure', async ({ page }) => {
    const { errors, traffic } = await openGame(page);
    await picture(page,'desktop-title');
    await start(page);
    await walk(page,'W02');
    await menu(page,city);
    await expect(page.locator('.nq-city-visit h1')).toHaveText('Threshold Customs');
    await picture(page,'customs');
    await resumeFrom(page,'W02');
    await menu(page,lift);
    await expect(page.getByRole('heading',{ name:'The Arrival Lift' })).toBeVisible();
    await pressButton(page,'Look');
    await pressButton(page,'Look at power indication');
    await pressButton(page,'Look at link indication');
    await pressButton(page,'Talk');
    await pressButton(page,'Talk to Photon the Firefly');
    await pressButton(page,'Skip dialogue');
    await pressButton(page,'Use');
    await pressButton(page,'Inspect physical path');
    await expect(page.locator('.nq-shell-status')).toHaveText('Valid inspection recorded.');
    await pressButton(page,'Notebook');
    await page.getByRole('textbox',{ name:'Personal notes' }).fill('Earlier inspection');
    await pressButton(page,'Close notebook');
    await menu(page,'Save');
    await expect(page.getByRole('dialog', { name:'Sign in to save' })).toContainText('unsaved guest progress');
    await press(page, 'Continue as guest');
    await press(page,resume);
    await returnTo(page,'W02');
    await menu(page,'Resume earlier adventure');
    await expect(page.getByRole('heading',{ name:'The Arrival Lift' })).toBeVisible();
    await pressButton(page,'Notebook');
    await expect(page.getByRole('textbox',{ name:'Personal notes' })).toHaveValue('Earlier inspection');
    await pressButton(page,'Close notebook');
    await resumeFrom(page,'W02');
    await atlas(page,'W01');
    await menu(page,roads);
    await expect(dialog(page)).toContainText('The Postern is closed');
    await expect(button(page,/^Return to C12/)).toHaveCount(0);
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('earned C12 from an earlier adventure to the real W01 dispatch and back', async ({ page }) => {
    const { errors } = await openGame(page, { adventure:legacy() });
    await press(page,title);
    await press(page,'Resume earlier adventure');
    await expect(page.locator('.nq-city-visit h1')).toHaveText('Wilderness Postern');
    await expect(page.locator('.city-boundary')).toContainText('Level 3 routes');
    await expect(page.locator('.postern-address em')).toHaveText('Local receipt filed');
    await expect(page.locator('[data-wilderness-postern] .postern-gate')).toHaveAttribute('data-order','service');
    await expect(page.locator('body')).not.toContainText('belongs to a future episode');
    await press(page, 'Evidence');
    const receipt = dialog(page).locator('.city-receipt').first();
    await expect(receipt.getByRole('heading')).toHaveText('C12 · Local gateway receipt · Current');
    await expect(receipt).toContainText('Gateway received locally');
    await expect(receipt.getByText('Gateway MAC', { exact: true })).toBeVisible();
    await expect(receipt.getByText('192.0.2.1', { exact: true })).toBeVisible();
    const frame = receipt.locator('.city-frame-bytes');
    await expect(frame).toBeHidden();
    await receipt.locator('summary').press('Enter');
    await expect(frame).toBeVisible();
    await expect(frame).toContainText('4e 51');
    await expect(receipt).toContainText('Dispatch reference');
    await expect(receipt).not.toContainText(/dispatchId|runId|verdictId|hallReceipt/);
    await escape(page);
    await expect(button(page, 'Evidence')).toBeFocused();
    await press(page,'Talk to Wilderness Postmistress');
    await expect(dialog(page).locator('option[value="C12/two-destinations"]')).toHaveCount(1);
    await expect(dialog(page).locator('option[value="C12/the-road-ahead"]')).toHaveCount(0);
    await escape(page);
    await press(page,'Check Wilderness routes');
    await expect(dialog(page)).toContainText(/The Spare Road.*Root Bailiff.*NQ letter.*W06.*Cross to the Outer Postern.*Start fresh instead.*The Blank Atlas/);
    await expect(dialog(page)).not.toContainText('Your earlier levels stay fresh');
    await press(page,'Cross to the Outer Postern');
    await expect(stage(page)).toContainText('The Spare Road');
    await menu(page,roads);
    await press(page,'Return to C12 · Wilderness Postern');
    await expect(page.locator('.nq-city-visit h1')).toHaveText('Wilderness Postern');
    await resumeFrom(page,'W01');
    expect(errors).toEqual([]);
  });

  // The maximum contract case already earned both earlier rulings, the
  // backbone and all 23 proofs. Keep its historical outcomes, visits, allies
  // and invitation. Stop before the final attempt of its current segment.
  function hearing() {
    const full = fixture('maximum');
    const { spec007 } = full.episodes;
    const run = spec007.activeRun!, seg = run.activeSegment;
    const evidence = seg.journal.evidence.filter(row => !['spec007:O24','spec007:lead-great-crossing'].includes(row.subjectId));
    const activeSegment = { ...seg, choices:{ ...seg.choices, 'spec007:EW-B2':null }, journal:{ ...seg.journal,evidence } };
    const activeRun = { ...run, safeState:'stable-exploration',activeSegment };
    return readCampaign({ ...full, episodes:{ ...legacy().episodes, spec007:{ ...spec007,activeRun } },
      outcomeHistory:full.outcomeHistory.slice(0,-1) });
  }
  const signed = 'The Master of Two Worlds';
  async function sign(page: Page) {
    await press(page,'Use');
    await press(page,'Use Last Router');
    await expect(dialog(page).locator('.nq-harbor-fields > .nq-reading-space + label')).toHaveCount(8);
    await expect(dialog(page).locator('.nq-harbor-reader > .nq-reading-space + p')).toContainText('With both families');
    const select = (name:string,value:string) => dialog(page).locator('select[name="' + name + '"]').selectOption(value);
    await select('prediction','P');
    await press(page,'Send the letter');
    await expect(dialog(page)).toContainText('Attempt 1');
    await press(page,'Change the plan');
    for (const [name,value] of Object.entries({policy:'reject',summary:'restored',families:'both',prediction:'L'})) await select(name,value);
    await press(page,'Send the letter');
    await expect(dialog(page)).toContainText('Attempt 2');
    const routeHeader = dialog(page).getByRole('columnheader', { name: 'Outgoing buoy', exact: true });
    await expect(routeHeader).toHaveText('Outgoing buoy');
    expect(await routeHeader.evaluate(node => getComputedStyle(node, '::after').content)).toContain('\u200b');
    await press(page,'Review ' + signed);
    await expect(button(page,'Back to preparation')).toBeFocused();
    await press(page,'Back to preparation');
    await press(page,'Review ' + signed);
    await press(page,'Sign ' + signed);
    await expect(dialog(page)).toContainText(signed);
    await press(page,'Continue');
    await expect(dialog(page)).toContainText('Quartermaster’s Invitation');
    await escape(page);
  }

  async function streets(page: Page, ...rooms: string[]) {
    for (const place of rooms) {
      if (await button(page,'Exits').isVisible()) await press(page,'Exits');
      await press(page, 'Walk to ' + place);
      await expect(page.locator('.nq-city-visit h1')).toHaveText(place);
    }
  }

  test('real verdict, Atlas to W01, C12 through Customs to R12 and back to the signed hearing', async ({ page }) => {
    const { errors, traffic } = await openGame(page,{ adventure:hearing(), grant:true });
    await press(page,resume);
    await returnTo(page,'W24');
    await sign(page);
    await picture(page,'signed');
    await atlas(page,'W01');
    await expect(stage(page)).toContainText('The Spare Road');
    await menu(page,roads);
    await expect(dialog(page)).toContainText('W24 · The Last Router');
    await press(page,'Return to C12 · Wilderness Postern');
    await expect(page.locator('.nq-city-visit h1')).toHaveText('Wilderness Postern');
    await expect(page.locator('.postern-address em')).toHaveText('Local receipt filed');
    await expect(page.locator('.city-boundary')).toContainText('Level 3 routes');
    await expect(page.locator('body')).not.toContainText('belongs to a future episode');
    await picture(page,'postern-city');
    const path = ['Hall of Echoes','Chain Ferry','Spanning Tree Canopy','Rooftop Aviary','Tagbridge',
      'District Dyers','Brass Address Exchange','Frame Foundry','Threshold Customs'];
    await streets(page,...path);
    await press(page,'Walk back to the Iron Threshold');
    const text = button(page,'Return to the Iron Threshold in text mode');
    const oldCity = page.locator('.nq-city-visit');
    await expect.poll(async () => await oldCity.isHidden() || await text.isVisible(),{ timeout:15_000 }).toBe(true);
    if (await text.isVisible()) await text.press('Enter');
    await expect(oldCity).toBeHidden();
    await expect(page.getByRole('heading',{name:'The Iron Threshold'})).toBeVisible();
    await picture(page,'threshold');
    await pressButton(page,'Walk');
    await pressButton(page,'Walk to Threshold Customs');
    await expect(page.locator('.nq-city-visit h1')).toHaveText('Threshold Customs');
    await streets(page,...path.slice(0,-1).reverse(),'Wilderness Postern');
    await menu(page,resume);
    await expect(button(page,'Cross to the Outer Postern')).toHaveCount(0);
    await returnTo(page,'W01');
    await atlas(page,'W24');
    await press(page,'Use');
    await press(page,'Use Hearing docket');
    await expect(dialog(page)).toContainText('Hearing closed');
    await expect(dialog(page)).toContainText(signed);
    await expect(button(page,/^Sign /)).toHaveCount(0);
    await escape(page);
    await menu(page,'Expedition register');
    for (const part of ['R12 · Last outcome E02', 'C12 · Span Works · IC-E1','W24 · Origin IC-E1', 'EW-E3 · ' + signed]) {
      await expect(dialog(page)).toContainText(part);
    }
    await press(page,'Replay the Wilderness');
    await expect(button(page,'Back to preparation')).toBeFocused();
    await escape(page);
    await here(page,'W24');
    await press(page,'Return to the Observatory');
    await expect(button(page,'Back to preparation')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page,'Return to the Observatory')).toBeFocused();
    await page.keyboard.press('Enter');
    await here(page,'W09');
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  for (const [action,to] of [['Return to the Observatory','W09'],['Replay the Wilderness','W01']] as const) {
    test(action + ' loads its room for a resumed visit with no verdict', async ({ page }) => {
      const { errors } = await openGame(page,{ adventure:hearing(), grant:true });
      await press(page,resume);
      await returnTo(page,'W24');
      await menu(page,'Expedition register');
      await press(page,action);
      await expect(button(page,'Back to preparation')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(button(page,action)).toBeFocused();
      await page.keyboard.press('Enter');
      await here(page,to);
      expect(errors).toEqual([]);
    });
  }

  for (const [name,origin] of [['archive','Archived copy'],['compact','Supplied example']] as const) {
    test('IC-E3 stays sealed with ' + name + ' Dead Letter', async ({ page }) => {
      const { errors, traffic } = await openGame(page, { adventure:earlierView(fixture(name)) });
      await press(page,title);
      await expect(dialog(page)).toContainText('IC-E3 seals');
      await expect(dialog(page)).toContainText(origin);
      await expect(button(page,'Cross to the Outer Postern')).toHaveCount(0);
      await press(page,'Investigate the Dead Letter');
      await expect(stage(page)).toContainText('The Dead Letter');
      await menu(page,roads);
      await expect(dialog(page)).toContainText('IC-E3 seals');
      await expect(button(page,/^Return to C12/)).toHaveCount(0);
      await escape(page);
      await menu(page,'Return to title');
      await press(page,resume);
      await expect(dialog(page)).toContainText(name === 'archive' ? 'archived copy' : 'supplied example');
      await expect(button(page,'Investigate the Dead Letter')).toHaveCount(0);
      expect(traffic).toEqual(['api/v1/session']);
      expect(errors).toEqual([]);
    });
  }

  test('IC-E3 alone never invents an earlier service ruling', async ({ page }) => {
    const source = earlierView(fixture('archive'))!;
    const adventure = { ...source, episodes:{ ...source.episodes, spec002:{ ...source.episodes.spec002, archivedRuns:[] } },
      outcomeHistory:source.outcomeHistory.slice(1) };
    const { errors, traffic } = await openGame(page,{ adventure });
    await press(page,title);
    await expect(dialog(page)).toContainText('IC-E3 seals');
    await expect(button(page,'Investigate the Dead Letter')).toHaveCount(0);
    await expect(button(page,'Cross to the Outer Postern')).toHaveCount(0);
    await expect(button(page,/Begin at the Outer Postern/)).toHaveCount(1);
    await press(page,'Resume earlier adventure');
    await expect(page.locator('.city-boundary')).toContainText('Crossing sealed');
    await expect(page.locator('[data-wilderness-postern] .postern-gate')).toHaveAttribute('data-order','shutdown');
    await expect(page.locator('body')).not.toContainText('belongs to a future episode');
    await press(page,'Talk to Wilderness Postmistress');
    await expect(dialog(page).locator('option[value="C12/the-closed-postern"]')).toHaveCount(1);
    await expect(dialog(page).locator('option[value="C12/two-destinations"]')).toHaveCount(0);
    await expect(dialog(page).locator('option[value="C12/the-road-ahead"]')).toHaveCount(0);
    await escape(page);
    await press(page,'Check Wilderness routes');
    await expect(button(page,'Investigate the Dead Letter')).toHaveCount(0);
    await expect(button(page,'Cross to the Outer Postern')).toHaveCount(0);
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('a previous Spare Road remains resumable through a later shutdown', async ({ page }) => {
    const sealed = fixture('archive');
    const run = fixture('postern').episodes.spec007.activeRun;
    const adventure = { ...sealed, episodeId:'spec002', episodes:{ ...sealed.episodes,
      spec007:{ ...sealed.episodes.spec007, activeRun:run } } };
    const { errors, traffic } = await openGame(page,{ adventure });
    await press(page,resume);
    await expect(dialog(page)).toContainText('The Spare Road');
    await expect(dialog(page)).toContainText('IC-E3 seals');
    await expect(button(page,'Investigate the Dead Letter')).toHaveCount(0);
    await expect(button(page,'Cross to the Outer Postern')).toHaveCount(0);
    await returnTo(page,'W01');
    await expect(stage(page)).toContainText('The Spare Road');
    await menu(page,roads);
    await expect(button(page,/^Return to C12/)).toHaveCount(0);
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('a discovered later room cannot be played on the strength of history alone', async ({ page }) => {
    const { errors, traffic, assets } = await openGame(page,{ adventure:fixture('hearing') });
    await press(page,resume);
    await press(page,/^Resume at W24/);
    await expect(dialog(page)).toContainText('Play is unavailable');
    await expect(stage(page)).toHaveCount(0);
    expect(assets.some(name => /W24-.*\.js$/.test(name))).toBe(false);
    await escape(page);
    await expect(button(page,resume)).toBeFocused();
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('IC-E2 carries its own courier receipt, the unfiled desk cannot dispatch', async ({ page }) => {
    const desk = JSON.parse(readFileSync('tests/fixtures/spec007/T052/records.json','utf8'));
    const first = await openGame(page,{adventure:desk.unfiled});
    await press(page,title);
    await expect(dialog(page)).toContainText(/File the IC-E[12] receipt/);
    await expect(button(page,'Cross to the Outer Postern')).toHaveCount(0);
    await expect(button(page,'Investigate the Dead Letter')).toHaveCount(0);
    await press(page,'Resume earlier adventure');
    await expect(page.locator('.postern-address em')).toHaveText('Received at Alder');
    await press(page,'Check Wilderness routes');
    await expect(button(page,'Cross to the Outer Postern')).toHaveCount(0);
    await escape(page);
    await expect(button(page,'Check Wilderness routes')).toBeFocused();
    expect(first.errors).toEqual([]);
    const courier = await openGame(page,{adventure:desk.courier});
    await press(page,title);
    await expect(dialog(page)).toContainText(/The Last Courier.*The Seal.*NQ letter.*W05.*Cross to the Outer Postern.*Start fresh instead/);
    await press(page,'Cross to the Outer Postern');
    await expect(stage(page)).toContainText('The Last Courier');
    await menu(page,roads);
    await press(page,'Return to C12 · Wilderness Postern');
    await expect(page.locator('.postern-address em')).toHaveText('Local receipt filed');
    expect(courier.traffic).toEqual(['api/v1/session']);
    expect(courier.errors).toEqual([]);
  });

  test('earlier rights limit the C12 desk to one scenic stop', async ({ page }) => {
    const { errors, traffic } = await openGame(page,{ adventure:fixture('postern'),preview:true });
    await press(page,resume);
    await returnTo(page,'W01');
    await menu(page,roads);
    await expect(button(page,/^Return to C12/)).toHaveCount(0);
    await press(page,/^Visit C12/);
    await expect(dialog(page)).toContainText('Scenic visit only');
    await expect.poll(() => dialog(page).locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(button(page,/^Visit /)).toHaveCount(0);
    await picture(page,'desk');
    await press(page,'Leave tour · Return to W01');
    await here(page,'W01');
    await menu(page,'Resume earlier adventure');
    const game = page.getByRole('dialog', { name: 'Game menu', exact: true });
    const notice = game.getByRole('status').filter({ hasText: 'Play is unavailable' });
    await expect(notice).toBeVisible();
    await expect(notice).toHaveText('Play is unavailable at that destination. Check your access or continue where you are.');
    await expect(game.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
    await escape(page);
    await expect(game).toBeHidden();
    await here(page,'W01');

    // Choosing the lift after starting in Iron City parks a real repair.
    // Neither a signed receipt nor a tour may erase that new journey.
    await openFrame(page, 'Game', control => control.press('Enter'));
    await expect(game.locator('.nq-game-chapter')).toContainText('Walk from R12 to C01');
    await press(page,lift);
    const arrival = page.getByRole('heading',{ name:'The Arrival Lift' });
    await expect(arrival).toBeVisible();
    await menu(page,resume);
    await expect(dialog(page)).toContainText('Walk from R12 to C01');
    await returnTo(page,'W01');
    await openFrame(page, 'Game', control => control.press('Enter'));
    await expect(game.locator('.nq-game-chapter')).toContainText('Resume earlier adventure');
    await press(page,roads);
    await expect(dialog(page)).toContainText('Resume earlier adventure');
    await expect(dialog(page)).toContainText('Walk from R12 to C01');
    await expect(dialog(page)).not.toContainText('Check the road back to C12 at W01');
    await expect(dialog(page)).not.toContainText('Check the Iron City door at the Postern');
    await expect(button(page,/^(Return to|Visit) C12/)).toHaveCount(0);
    await escape(page);
    await menu(page,'Resume earlier adventure');
    await expect(arrival).toBeVisible();
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  async function accessible(page: Page, engine: string) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const tree = await page.locator('.nq-game').ariaSnapshot();
    expect(tree).toContain('button "Talk"');
    expect(tree).toContain('button "Look"');
    expect(tree).toContain('button "Game"');
    expect(tree).toContain('button "Sound and reading"');
    // Axe's injected rule runner crashes this Firefox build, including on
    // W01 without WebGL. Check the real accessible tree in both engines.
    if (engine !== 'chromium') return;
    await page.waitForLoadState('networkidle');
    const issues = (await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations;
    expect(issues.map(v => [v.id, v.nodes[0]?.target, v.nodes[0]?.failureSummary])).toEqual([]);
  }

  test('all 24 discovered stations have live targets and one shared frame', async ({ page }) => {
    test.setTimeout(180_000);
    const { errors, traffic } = await openGame(page,{ adventure:fixture('hearing'), grant:true });
    await press(page,resume);
    await returnTo(page,'W24');
    for (let number = 1; number <= 24; number++) {
      const room = 'W' + String(number).padStart(2, '0');
      await test.step(room, async () => {
        await atlas(page,room);
        await expect(page.locator('.nq-game')).toHaveCount(1);
        // The expedition wrapper must keep the same full desktop frame as R01 and C01.
        const bounds = await page.locator('.nq-game').evaluate(game => {
          const { top, bottom } = game.getBoundingClientRect();
          return [top, bottom - innerHeight, document.documentElement.scrollHeight - innerHeight];
        });
        expect(bounds).toEqual([0, 0, 0]);
        await expect(stage(page)).toHaveCount(1);
        await press(page,'Look');
        await expect(stage(page).getByRole('button',{ name:/^Look at / }).first()).toBeVisible();
        await press(page,'Use');
        await expect(stage(page).getByRole('button',{ name:/^Use / }).first()).toBeVisible();
        expect(errors).toEqual([]);
      });
    }
    await press(page,'Use Last Router');
    await expect(button(page,'Send the letter')).toBeVisible();
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('blocked Hall and Lantern models leave the same station usable through retry', async ({ page }) => {
    const broken = new Set(['W05','W21']);
    const { errors, traffic } = await openGame(page,{ adventure:fixture('hearing'), grant:true,
      async before(name,route) {
        const room = name.match(/spec007\/rooms\/(W05|W21)\/room\.glb$/)?.[1];
        if (!room || !broken.has(room)) return false;
        await route.abort('failed');
        return true;
      } });
    await press(page,resume);
    await returnTo(page,'W24');
    for (const [room, retry, target] of [['W05','Retry the 3D Hall','Professor Ribbit · RIB'],
      ['W21','Retry 3D','Friendship dock']] as const) {
      await atlas(page,room);
      await expect(button(page,retry)).toBeVisible({timeout:15_000});
      await press(page,'Talk');
      await press(page,'Talk to ' + target);
      await expect(dialog(page)).toBeVisible();
      await escape(page);
      broken.delete(room);
      await press(page,retry);
      await here(page,room);
      await expect(stage(page).locator('canvas').first()).toBeVisible({timeout:15_000});
      await expect(button(page,retry)).toHaveCount(0);
    }
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('real Hall and Lantern scenes, captions, responsive settings, text and scene disposal', async ({ page }) => {
    test.setTimeout(115_000);
    const { errors } = await openGame(page,{ adventure:fixture('hearing'),grant:true });
    await press(page,resume);
    await returnTo(page,'W24');
    async function settings() {
      await openFrame(page,'Sound and reading', control => control.press('Enter'));
    }
    const text = button(page,'Text scene');
    const scale = page.getByRole('slider',{name:'Text size'});
    for (const [room,target] of [['W05','Professor Ribbit · RIB'],['W21','Friendship dock']] as const) {
      await atlas(page,room);
      const model = stage(page).locator(room === 'W05' ? '.nq-hall-render' : '.w21-room');
      await expect(model).toHaveAttribute(room === 'W05' ? 'data-mode' : 'data-art','ready',{timeout:15_000});
      await expect(stage(page).locator('canvas').first()).toBeVisible();
      await expect(stage(page).locator('img.nq-painted-layer').first()).toBeVisible();
      const retired = await stage(page).locator('canvas').first().elementHandle();
      for (const [width,height] of [[1280,720],[1440,900],[390,844],[320,640]] as const) {
        await page.setViewportSize({width,height});
        await expect(stage(page)).toBeVisible();
        await picture(page,room+'-'+width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
      await press(page,'Talk');
      await press(page,'Talk to '+target);
      await expect(dialog(page)).toBeVisible();
      const portrait = dialog(page).locator('img').first();
      await expect(portrait).toBeVisible();
      await portrait.evaluate(img => (img as HTMLImageElement).decode());
      await picture(page,room+'-talk');
      await escape(page);
      await settings();
      await page.getByRole('combobox',{name:'Reduced motion'}).selectOption('on');
      await scale.press('End');
      await expect(scale).toHaveAttribute('aria-valuetext','200%');
      await text.press('Enter');
      await expect(text).toHaveAttribute('aria-pressed','true');
      await escape(page);
      await expect(page.getByRole('table',{name:'Station guide'})).toBeVisible();
      await picture(page,room+'-text-200');
      await press(page,'Talk');
      await press(page,'Talk to '+target);
      await expect(dialog(page)).toBeVisible();
      await escape(page);
      await settings();
      await scale.press('Home');
      await expect(page.getByRole('combobox',{name:'Reduced motion'})).toHaveValue('on');
      await text.press('Enter');
      await escape(page);
      await expect(stage(page).locator('canvas').first()).toBeVisible();
      await page.setViewportSize({width:1280,height:720});
      await atlas(page,'W24');
      expect(await retired!.evaluate(node => node.isConnected)).toBe(false);
      await expect(page.locator('.nq-game')).toHaveCount(1);
    }
    expect(errors).toEqual([]);
  });

  for (const room of ['W05','W21']) test(room + ' picture and 200 percent text accessibility', async ({ page,browserName }) => {
    const arrival = moveWilderness(readCampaign(fixture('hearing')), 'stable-exploration', 'atlas', 'spec007:' + room);
    if (!arrival.ok) throw Error('Missing prior Atlas discovery');
    const { errors } = await openGame(page,{ adventure:arrival.snapshot, grant:true });
    await page.waitForLoadState('networkidle');
    await press(page,resume);
    await returnTo(page,room);
    await expect(stage(page).locator('canvas').first()).toBeVisible({timeout:15_000});
    await accessible(page,browserName);
    await page.setViewportSize({width:390,height:844});
    await accessible(page,browserName);
    await page.setViewportSize({width:320,height:640});
    await openFrame(page,'Sound and reading', control => control.press('Enter'));
    const sound = page.getByRole('dialog',{ name:'Sound and reading' });
    await sound.getByRole('slider',{name:'Text size'}).press('End');
    await sound.getByRole('button',{name:'Text scene'}).press('Enter');
    await escape(page);
    await expect(page.getByRole('table',{ name:'Station guide' })).toBeVisible();
    await accessible(page,browserName);
    expect(errors).toEqual([]);
  });

  test('cancel delayed title and walk, then release late chunks without a second arrival', async ({ page }) => {
    let release!: () => void;
    let paused = false;
    const { errors, traffic } = await openGame(page, { async before(name) {
      if (/^assets\/W0[12]-.*\.js$/.test(name)) {
        paused = true;
        await new Promise<void>(resolve => { release = resolve; });
      }
      return false;
    } });
    await press(page,title);
    await press(page,begin);
    await expect.poll(() => paused).toBe(true);
    await escape(page);
    await expect(button(page,title)).toBeFocused();
    paused = false;
    release();
    await page.waitForLoadState('networkidle');
    await expect(stage(page)).toHaveCount(0);
    await start(page);
    await menu(page,roads);
    await press(page,/^Walk to W02/);
    await expect.poll(() => paused).toBe(true);
    await expect(dialog(page)).toContainText('Loading W02');
    await escape(page);
    await here(page,'W01');
    const complete = page.waitForResponse(/\/assets\/W02-.*\.js$/);
    release();
    await complete;
    await menu(page,roads);
    await expect(dialog(page).locator('select option')).toHaveCount(1);
    await escape(page);
    await walk(page,'W02');
    await expect(stage(page)).toHaveCount(1);
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });

  test('missing room module leaves the prior adventure playable and makes retry explicit', async ({ page }) => {
    let dropped = false, blocked = true;
    const { errors, traffic } = await openGame(page, { async before(name,route) {
      if (!blocked || !/^assets\/W02-.*\.js$/.test(name)) return false;
      dropped = true;
      await route.abort('failed');
      return true;
    } });
    await start(page);
    await menu(page,roads);
    await press(page,/^Walk to W02/);
    await expect(dialog(page)).toContainText('The room did not load');
    expect(dropped).toBe(true);
    await here(page,'W01');
    blocked = false;
    await press(page,'Retry');
    await here(page,'W02');
    await atlas(page,'W01');
    expect(traffic).toEqual(['api/v1/session']);
    expect(errors).toEqual([]);
  });
});
