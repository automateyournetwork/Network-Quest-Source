// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Page, TestInfo } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import full from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };
import { button, expect, test } from './support/city-entry';

// T150 (automated half). Every city room, the title and the notebook, guide and
// compendium controls are measured at 320 and 390 CSS px and at 1280x720 and
// 1440x900. Keep measurements under the run output so a new test
// cannot overwrite a signed-off historical capture. Native Mac Safari and real devices are an owner
// gate and are not claimed here.

const sizes = [
  { name: '320', width: 320, height: 640 },
  { name: '390', width: 390, height: 844 },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1440x900', width: 1440, height: 900 },
] as const;
const desktop = new Set(['1280x720', '1440x900']);
const shotRooms = new Set([3, 9]);

// The authored safe entry for each room, as in iron-city-recovery.spec.ts.
const signedHall = (run: never) => {
  const signed = structuredClone(full.episodes.spec002.activeRun) as never as Record<string, unknown> & { journal: unknown; choices: Record<string, unknown> };
  Object.assign(run as object, { choices: { ...signed.choices, 'IC-B2': null }, completedQuestIds: signed['completedQuestIds'],
    issuedInventory: signed['issuedInventory'], dialogueEffectIds: signed['dialogueEffectIds'] });
  (run as { journal: unknown }).journal = signed.journal;
};
const rooms: [number, number, ((run: never) => void)?][] = [
  [1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [6, 3], [7, 4], [8, 4], [9, 4], [10, 5], [11, 6, signedHall], [12, 8],
];

interface Box { name: string; left: number; right: number; top: number; bottom: number; width: number; height: number }

/** Everything the layout checks need, measured in the page itself. */
function measure(page: Page) {
  return page.evaluate(() => {
    const box = (e: Element, name?: string): Box => {
      const b = e.getBoundingClientRect();
      return { name: name ?? ((e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)),
        left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height };
    };
    const shown = (e: Element) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert],[hidden]');
    const controls = Array.from(document.querySelectorAll('.nq-game button, .nq-game select, .nq-game input[type=range], .nq-game summary'))
      .filter(shown).map(e => ({ ...box(e), shortcut: e.getAttribute('aria-keyshortcuts'), disabled: (e as HTMLButtonElement).disabled === true }));
    const scene = document.querySelector('.nq-city-visit [data-model]') ?? document.querySelector('.nq-city-visit canvas') ?? document.querySelector('.nq-city-visit');
    const visit = document.querySelector('.nq-city-visit');
    return {
      viewport: { width: innerWidth, height: innerHeight },
      scroll: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
        bodyWidth: document.body.scrollWidth, gameWidth: document.querySelector('.nq-game')?.scrollWidth ?? 0 },
      scene: scene ? box(scene, 'scene') : null,
      visit: visit ? box(visit, 'visit') : null,
      model: scene?.getAttribute('data-model') ?? null,
      controls,
    };
  });
}
type Measured = Awaited<ReturnType<typeof measure>>;

async function resize(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize({ width: size.width, height: size.height });
  await expect.poll(() => page.evaluate(() => innerWidth + 'x' + innerHeight)).toBe(size.width + 'x' + size.height);
  // Let the CSS reflow and any resize observers settle.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}

function checkReflow(m: Measured, size: string, label: string) {
  // No horizontal scrolling at any width. Page, body and the game frame must all fit.
  expect(m.scroll.width, label + ' document width').toBeLessThanOrEqual(m.viewport.width);
  expect(m.scroll.bodyWidth, label + ' body width').toBeLessThanOrEqual(m.viewport.width);
  expect(m.scroll.gameWidth, label + ' game frame width').toBeLessThanOrEqual(m.viewport.width);
  for (const c of m.controls) {
    expect(c.left, label + ' ' + c.name + ' left edge').toBeGreaterThanOrEqual(-0.5);
    expect(c.right, label + ' ' + c.name + ' right edge').toBeLessThanOrEqual(m.viewport.width + 0.5);
    // Minimum 44 px touch target on every size, as the visual criteria require.
    expect(c.width, label + ' ' + c.name + ' width').toBeGreaterThanOrEqual(43.5);
    expect(c.height, label + ' ' + c.name + ' height').toBeGreaterThanOrEqual(43.5);
  }
  if (desktop.has(size)) expect(m.scroll.height, label + ' fits one screen').toBeLessThanOrEqual(m.viewport.height + 1);
}

/** Tab-order and focus reachability. A control below the fold must scroll into
 * the frame when it takes focus, exactly as it does for a keyboard user. */
async function reachable(page: Page, label: string) {
  const names = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.nq-game button, .nq-game select'))
    .filter(e => e.getClientRects().length > 0 && !e.closest('[inert],[hidden]') && !(e as HTMLButtonElement).disabled)
    .map((e, i) => { e.dataset['nqReach'] = String(i); return i; }));
  const unreachable: string[] = [];
  for (const i of names) {
    const found = await page.evaluate(index => {
      const e = document.querySelector<HTMLElement>('[data-nq-reach="' + index + '"]')!;
      e.focus({ preventScroll: false });
      e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const b = e.getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { name: (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
        focused: document.activeElement === e, inside: b.left >= -0.5 && b.right <= innerWidth + 0.5 && b.top >= -0.5 && b.bottom <= innerHeight + 0.5,
        receives: !!hit && (e === hit || e.contains(hit)) };
    }, i);
    if (!found.focused || !found.inside || !found.receives) unreachable.push(JSON.stringify(found));
  }
  expect(unreachable, label + ' controls that cannot be focused, scrolled into view and hit').toEqual([]);
  return names.length;
}

/** Shortcuts are typing-safe and are ignored inside a form control, so a
 * keyboard user presses them with a verb button focused, not from a select. */
const fromPage = (page: Page) => button(page, 'Look').focus();

async function shot(page: Page, info: TestInfo, name: string) {
  const dir = resolve(info.project.outputDir, 'T150', info.project.name.replace('-iron-city', ''));
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, name + '.jpg'), type: 'jpeg', quality: 70 });
}

for (const [room, completed, mutate] of rooms) {
  const id = 'C' + String(room).padStart(2, '0');
  test(id + ' reflows at 320, 390, 1280x720 and 1440x900 with reachable controls, shortcuts and scene occupancy', async ({ city }, info) => {
    test.setTimeout(60_000);
    const { page } = city;
    await city.open({ room, completed, mutate: mutate as never, verbatim: room === 12, viewport: { width: 1280, height: 720 } });
    const results: Record<string, unknown> = {};
    for (const size of sizes) {
      await resize(page, size);
      const m = await measure(page);
      const label = id + ' ' + size.name;
      checkReflow(m, size.name, label);
      const count = await reachable(page, label);
      // The four verbs and the two instruments keep their familiar keys.
      const keys = Object.fromEntries(m.controls.filter(c => c.shortcut).map(c => [c.name, c.shortcut]));
      for (const [verb, key] of [['Walk', 'W'], ['Look', 'L'], ['Talk', 'T'], ['Use', 'U']] as const) expect(keys[verb], label + ' ' + verb + ' shortcut').toBe(key);
      expect(keys['Field notebook'] ?? keys['Notebook'], label + ' notebook shortcut').toBe('N');
      expect(keys['Compendium'], label + ' compendium shortcut').toBe('C');
      // The shortcut works at this size: N opens the Notebook, Escape returns.
      await fromPage(page);
      await page.keyboard.press('n');
      const notebook = page.getByRole('dialog', { name: 'Field notebook', exact: true });
      await expect(notebook, label + ' N opens the notebook').toBeVisible();
      const panel = await notebook.evaluate(el => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, scrollWidth: (el as HTMLElement).scrollWidth, clientWidth: (el as HTMLElement).clientWidth }; });
      expect(panel.left, label + ' notebook left').toBeGreaterThanOrEqual(-0.5);
      expect(panel.right, label + ' notebook right').toBeLessThanOrEqual(size.width + 0.5);
      expect(panel.scrollWidth, label + ' notebook has no sideways scroll').toBeLessThanOrEqual(panel.clientWidth + 1);
      await expect(notebook.getByRole('button', { name: /^Close/ }).first(), label + ' notebook Close reachable').toBeVisible();
      await page.keyboard.press('Escape');
      await expect(notebook).toHaveCount(0);
      const occupancy = m.scene ? m.scene.height / m.viewport.height : 0;
      if (desktop.has(size.name)) {
        // IC visual criteria: the ordinary scene is over 75% of the viewport height.
        expect(m.model, label + ' illustrated scenery present').not.toBeNull();
        expect(occupancy, label + ' scene occupancy').toBeGreaterThan(0.75);
      } else if (room !== 9) {
        expect(m.scene!.height, label + ' enlarged phone artwork').toBeGreaterThanOrEqual(size.width * .55);
      }
      results[size.name] = { viewport: m.viewport, scroll: m.scroll, sceneHeight: m.scene && Math.round(m.scene.height),
        sceneOccupancy: Math.round(occupancy * 1000) / 10, model: m.model, controls: m.controls.length, focusReachable: count,
        smallestControl: Math.round(Math.min(...m.controls.map(c => Math.min(c.width, c.height)))) };
      if (shotRooms.has(room) || desktop.has(size.name)) await shot(page, info, id + '-' + size.name);
    }
    mkdirSync(resolve(info.project.outputDir, 'T150', info.project.name.replace('-iron-city', '')), { recursive: true });
    writeFileSync(resolve(info.project.outputDir, 'T150', info.project.name.replace('-iron-city', ''), id + '.json'), JSON.stringify({ room: id, results }, null, 2) + '\n');
    expect(city.writes).toEqual([]);
  });
}

test('title, notebook, guides and compendium controls stay usable at every width', async ({ city }, info) => {
  test.setTimeout(60_000);
  const { page } = city;
  await city.open({ room: 3, completed: 1, viewport: { width: 1280, height: 720 } });
  const results: Record<string, unknown> = {};
  for (const size of sizes) {
    await resize(page, size);
    const label = 'in-city ' + size.name;
    // Guides open from the header, fit the frame and hand focus back.
    const guides = button(page, 'Guides');
    await guides.press('Enter');
    const guide = page.getByRole('dialog', { name: 'Player guides', exact: true });
    await expect(guide, label + ' guides').toBeVisible();
    const g = await guide.evaluate(el => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, scrollWidth: (el as HTMLElement).scrollWidth, clientWidth: (el as HTMLElement).clientWidth }; });
    expect(g.left, label + ' guides left').toBeGreaterThanOrEqual(-0.5);
    expect(g.right, label + ' guides right').toBeLessThanOrEqual(size.width + 0.5);
    expect(g.scrollWidth, label + ' guides sideways scroll').toBeLessThanOrEqual(g.clientWidth + 1);
    await page.keyboard.press('Escape');
    await expect(guide).toHaveCount(0);
    await expect(guides, label + ' guides focus restored').toBeFocused();
    // The Compendium opens by its key and closes by Escape.
    await fromPage(page);
    await page.keyboard.press('c');
    const book = page.locator('dialog[open]');
    await expect(book, label + ' compendium').toHaveCount(1);
    const b = await book.evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, scrollWidth: (el as HTMLElement).scrollWidth, clientWidth: (el as HTMLElement).clientWidth }; });
    expect(b.left, label + ' compendium left').toBeGreaterThanOrEqual(-0.5);
    expect(b.right, label + ' compendium right').toBeLessThanOrEqual(size.width + 0.5);
    expect(b.scrollWidth, label + ' compendium sideways scroll').toBeLessThanOrEqual(b.clientWidth + 1);
    await page.keyboard.press('Escape');
    await expect(book).toHaveCount(0);
    results[size.name] = { guides: 'fits, Escape restores focus', compendium: 'fits, C opens, Escape closes', notebook: 'covered per room' };
  }
  // The title screen. A reload returns to it with the one account save waiting.
  await page.reload();
  const resume = button(page, 'Continue');
  await expect(resume).toBeVisible();
  for (const size of sizes) {
    await resize(page, size);
    const label = 'title ' + size.name;
    const m = await measure(page);
    checkReflow(m, size.name, label);
    for (const name of ['New Adventure', 'Continue', 'Settings', 'Credits']) await expect(button(page, name), label + ' ' + name).toBeVisible();
    await reachable(page, label);
    results['title-' + size.name] = { controls: m.controls.length, scroll: m.scroll, smallestControl: Math.round(Math.min(...m.controls.map(c => Math.min(c.width, c.height)))) };
    if (size.name === '320' || size.name === '390') await shot(page, info, 'title-' + size.name);
  }
  mkdirSync(resolve(info.project.outputDir, 'T150', info.project.name.replace('-iron-city', '')), { recursive: true });
  writeFileSync(resolve(info.project.outputDir, 'T150', info.project.name.replace('-iron-city', ''), 'title-notebook-guides.json'), JSON.stringify(results, null, 2) + '\n');
});
