// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import full from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };
import { button, expect, test as city } from './support/city-entry';
import { closeFrame, openFrame } from './support/adventure-controls';
import { dialog, test as journey, type OutcomeJourney } from './support/outcome-journey';
import { cityControls, hall, jobs, other, road, serveCity } from './support/iron-city-endings';
import { replay, retirement, shutdown } from './support/guide-warnings';

// T151 (automated half). The two binding forks of the Iron City, IC-B1 (the
// charter) and IC-B2 (the verdict), are inspected, cancelled and explicitly
// confirmed with the keyboard on a real playthrough, under 200% text, 200% and
// 400% browser zoom, quiet, reduced motion on and off, low detail, the text
// scene and with the graphics absent. The announced consequence is captured
// from the live regions the page itself exposes. A person with VoiceOver, the
// other half of T151, is an owner gate documented in manual-access.md and is
// not claimed here. Native Safari is likewise not exercised.

const outDir = (info: TestInfo) => resolve(info.project.outputDir, 'T151', info.project.name.replace('-iron-city', ''));
function record(info: TestInfo, name: string, value: unknown) {
  mkdirSync(outDir(info), { recursive: true });
  writeFileSync(resolve(outDir(info), name + '.json'), JSON.stringify(value, null, 2) + '\n');
}
const fold = (s: string) => s.replace(/\s+/g, ' ').trim();
const stable = (s: string) => fold(s).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<id>')
  .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z?/g, '<time>');

// ---------------------------------------------------------------------------
// Live-region capture. Everything a screen reader would be told through a
// status, alert or aria-live region while the fork is open.
// ---------------------------------------------------------------------------
async function watchLive(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __nqLive?: string[]; __nqWatch?: boolean };
    w.__nqLive = [];
    if (w.__nqWatch) return;
    w.__nqWatch = true;
    const live = (el: Element | null) => el?.closest('[role=status],[role=alert],[aria-live]') as HTMLElement | null;
    const say = (el: HTMLElement | null) => {
      const text = el?.innerText.replace(/\s+/g, ' ').trim();
      if (text && w.__nqLive!.at(-1) !== text) w.__nqLive!.push(text.slice(0, 1500));
    };
    new MutationObserver(list => {
      for (const m of list) {
        const target = m.target instanceof Element ? m.target : m.target.parentElement;
        say(live(target));
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof Element)) continue;
          if (live(node)) say(live(node));
          node.querySelectorAll('[role=status],[role=alert],[aria-live]').forEach(inner => say(inner as HTMLElement));
        }
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
}
const heard = (page: Page) => page.evaluate(() => [...((window as unknown as { __nqLive?: string[] }).__nqLive ?? [])]);

const inFrame = (control: Locator) => control.evaluate(el => {
  const b = el.getBoundingClientRect();
  return b.left >= -0.5 && b.right <= innerWidth + 0.5 && b.top >= -0.5 && b.bottom <= innerHeight + 0.5;
});

// ---------------------------------------------------------------------------
// Reading conditions. Each is applied at the fork, exercised, then reverted.
// ---------------------------------------------------------------------------
interface Condition { name: string; outside?: boolean; apply(page: Page): Promise<void>; revert(page: Page): Promise<void> }
const view = (page: Page, width: number, height: number) => page.setViewportSize({ width, height });
async function setting(page: Page, change: (page: Page) => Promise<void>) {
  await openFrame(page, 'Sound and reading');
  await change(page);
  await closeFrame(page);
}
const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true });
const scene = (page: Page, mode: 'illustrated' | 'low' | 'text') => page.locator('.nq-city-visit').getByRole('combobox', { name: 'Scene' }).selectOption(mode);
const conditions: Condition[] = [
  { name: 'text 200%', outside: true, async apply(page) {
    await setting(page, async p => { await slider(p, 'Text size').press('End'); await expect(p.locator('.nq-game')).toHaveCSS('font-size', '32px'); });
  }, async revert(page) {
    await setting(page, async p => { await slider(p, 'Text size').press('Home'); await expect(p.locator('.nq-game')).toHaveCSS('font-size', '16px'); });
  } },
  // 200% and 400% browser zoom of a 1280x1024 window are 640x512 and 320x256 CSS pixels.
  { name: 'zoom 200% (640x512)', apply: p => view(p, 640, 512), revert: p => view(p, 1280, 900) },
  { name: 'zoom 400% (320x256)', apply: p => view(p, 320, 256), revert: p => view(p, 1280, 900) },
  { name: 'reduced motion off', apply: p => p.emulateMedia({ reducedMotion: 'no-preference' }), revert: p => p.emulateMedia({ reducedMotion: 'reduce' }) },
  { name: 'reduced motion on', apply: p => p.emulateMedia({ reducedMotion: 'reduce' }), revert: p => p.emulateMedia({ reducedMotion: 'reduce' }) },
  { name: 'quiet with captions', outside: true, async apply(page) {
    await setting(page, async p => {
      for (const name of ['Music volume', 'Effects volume', 'Voice volume']) await slider(p, name).press('Home');
      const captions = p.getByRole('checkbox', { name: 'Show sound captions', exact: true });
      if (!(await captions.isChecked())) await captions.check();
    });
  }, async revert() { /* volumes stay at zero. The context is muted, so nothing is lost */ } },
  { name: 'low detail', outside: true, apply: async p => { await scene(p, 'low'); }, revert: async p => { await scene(p, 'illustrated'); } },
  { name: 'text scene', outside: true, apply: async p => { await scene(p, 'text'); }, revert: async p => { await scene(p, 'illustrated'); } },
];

interface Fork { label: string; accept: string; terms: string[]; live: string }

/** Inspect, cancel (both ways), sweep the reading conditions, then optionally confirm. */
async function traverse(page: Page, info: TestInfo, mutations: string[], fork: Fork, options: { confirm: boolean; axe: boolean; reopen?: () => Promise<void> }) {
  const { label, accept, terms } = fork;
  const opener = button(page, label), back = button(page, 'Back to preparation'), ok = button(page, accept);
  const warning = dialog(page, label);
  const region = warning.getByRole('region');
  const log: Record<string, unknown> = { fork: label };
  const key = (value: string) => page.keyboard.press(value);
  const before = [...mutations];
  async function open(tag: string) {
    await watchLive(page);
    await opener.focus();
    await key('Enter');
    await expect(warning, tag + ' dialog').toBeVisible();
    await expect(back, tag + ' starts on Back to preparation').toBeFocused();
    return fold(await region.innerText());
  }
  // 1. Keyboard-only inspection. The consequence is read before anything can be confirmed.
  const read = await open('baseline');
  for (const line of ['C01', ...terms]) expect(read, 'terms name ' + line).toContain(line);
  if (options.reopen) {
    expect(read).toContain('Back to preparation, then Close, or press Escape twice');
    expect(read).toContain('Adjust Sound and reading or Scene, then reopen the Messenger station (6)');
  }
  await expect(warning).toHaveAccessibleDescription(await region.innerText());
  await expect(region).toHaveAccessibleName(/terms/i);
  const announced = await heard(page);
  // Finding: the live region carries only the binding notice. The order's own
  // consequence is delivered as the dialog's accessible description instead.
  expect(announced.join(' | '), 'the live region announces its text').toContain(fork.live);
  log['consequenceText'] = read;
  log['liveRegionAnnouncements'] = announced;
  log['accessibleName'] = label;
  if (options.axe) {
    const audit = await new AxeBuilder({ page }).analyze();
    log['axe'] = { engine: audit.testEngine.version, violations: audit.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target) })), passed: audit.passes.length };
    expect(audit.violations.map(v => v.id), 'axe violations with the ' + label + ' warning open').toEqual([]);
  }
  await key('Tab');
  await expect(ok, 'Tab reaches the named confirmation').toBeFocused();
  await key('Shift+Tab');
  await expect(back).toBeFocused();
  // 2. Cancel with Escape and with Back. Nothing changes and focus returns to the opener.
  await key('Escape');
  await expect(warning).toBeHidden();
  await expect(opener, 'Escape restores focus to the opener').toBeFocused();
  await open('second');
  await key('Enter');
  await expect(warning).toBeHidden();
  await expect(opener, 'Back restores focus to the opener').toBeFocused();
  expect(mutations, 'cancelling records nothing').toEqual(before);
  log['cancel'] = 'Escape and Back to preparation both return focus to ' + label;
  // 3. The same warning under every reading condition.
  const swept: Record<string, unknown> = {};
  // A station's own panel is modal and makes the settings and scene controls
  // inert. Close it, change the setting, and reopen the same station.
  const change = async (condition: Condition, step: 'apply' | 'revert') => {
    const hosted = condition.outside && options.reopen;
    if (hosted) { await key('Escape'); await expect(page.locator('.nq-city-visit dialog[open]')).toHaveCount(0); }
    await condition[step](page);
    if (hosted) { await options.reopen!(); await expect(opener).toBeVisible(); }
  };
  for (const condition of conditions) {
    await change(condition, 'apply');
    const text = await open(condition.name);
    expect(text, condition.name + ' keeps the same consequence').toBe(read);
    expect((await heard(page)).join(' | '), condition.name + ' announces its live text').toContain(fork.live);
    await key('Tab');
    await expect(ok, condition.name + ' reaches the confirmation by Tab').toBeFocused();
    expect(await inFrame(back), condition.name + ' Back is on screen').toBe(true);
    expect(await inFrame(ok), condition.name + ' confirmation is on screen').toBe(true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, condition.name + ' needs no sideways scroll').toBeLessThanOrEqual(0);
    await key('Escape');
    await expect(warning).toBeHidden();
    await expect(opener, condition.name + ' focus restored').toBeFocused();
    await change(condition, 'revert');
    swept[condition.name] = 'same text, Back and confirmation reachable by keyboard, Escape returns to the opener';
  }
  log['conditions'] = swept;
  expect(mutations, 'the sweep records nothing').toEqual(before);
  // 4. Explicit confirmation by the keyboard alone.
  if (options.confirm) {
    await open('confirm');
    await key('Tab');
    await expect(ok).toBeFocused();
    await key('Enter');
    await expect(warning).toBeHidden();
    log['afterConfirm'] = await heard(page);
  }
  info.annotations.push({ type: 'fork', description: label });
  return log;
}

// A route's words and controls, for comparing one reading condition with another.
async function signature(page: Page, tag: string, table: boolean) {
  const names = (await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.nq-game button, .nq-game select, .nq-game summary, .nq-game input'))
    .filter(e => e.getClientRects().length > 0 && !e.closest('[inert],[hidden],dialog:not([open])'))
    .map(e => (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || '').replace(/\s+/g, ' ').trim())))
    .filter(name => name && !/^(Model unavailable|Retry (?:artwork|demonstration))|unavailable · Retry$/.test(name));
  const people = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.nq-city-visit [role=img][aria-label], .nq-city-visit img[alt]'))
    .map(e => (e.getAttribute('aria-label') || e.getAttribute('alt') || '').trim()).filter(Boolean));
  await page.getByRole('button', { name: 'Field notebook', exact: true }).focus();
  await page.keyboard.press('n');
  const book = page.getByRole('dialog', { name: 'Field notebook', exact: true });
  await expect(book, tag + ' notebook').toBeVisible();
  const notebook = stable(await book.innerText());
  await page.keyboard.press('Escape');
  await expect(book).toHaveCount(0);
  let ports = '';
  if (table) {
    await page.getByRole('button', { name: 'Port table', exact: true }).focus();
    await page.keyboard.press('p');
    const panel = page.locator('.nq-city-visit dialog[open]');
    await expect(panel.getByRole('table'), tag + ' on-demand table').toBeVisible();
    // A stacked layout may repeat the column names in every row. The data is what must match.
    ports = stable(await panel.getByRole('table').innerText()).replace(/\b(?:Port|Peer|Carrier|Role|State|Span)\b ?/g, '');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
  }
  return { controls: [...new Set(names)].sort(), people: [...new Set(people)].sort(), notebook, ports };
}
type Signature = Awaited<ReturnType<typeof signature>>;

// ---------------------------------------------------------------------------
// The playthrough. One real guest route to IC-E1 with every fork exercised.
// ---------------------------------------------------------------------------
const signatures: Record<string, Record<string, Signature>> = {};

async function crossIntoCity(j: OutcomeJourney) {
  const c = cityControls(j);
  const { mutations } = await serveCity(j);
  await j.prepare('copper', false, true);
  await j.choosePlan('copper', 'permanent');
  await j.execute();
  await j.validate('permanent');
  const end = dialog(j.page, 'The Steady Light');
  await end.getByRole('button', { name: 'Continue', exact: true }).press('Enter');
  await expect(end).toBeHidden();
  await c.cross();
  return { c, mutations };
}

journey.describe('the two binding forks on a real route', () => {
journey.describe.configure({ mode: 'serial' });
for (const variant of ['illustrated', 'graphics-absent'] as const) {
  journey('both forks by keyboard: inspect, cancel, confirm with ' + (variant === 'illustrated' ? 'every reading condition' : 'the graphics absent and 200% text'), async ({ outcome: j }, info) => {
    journey.setTimeout(240_000);
    const { page } = j;
    const { c, mutations } = await crossIntoCity(j);
    const { button: named, enter, key, city: visit } = c;
    signatures[variant] = {};
    const results: Record<string, unknown> = { variant };
    const live = variant === 'illustrated';
    if (live) await visit.getByRole('combobox', { name: 'Scene' }).selectOption('text');
    else {
      // Missing graphics. WebGL is refused from here on and every model, image
      // and engraving fails. Every room the playthrough enters must fall back.
      await page.evaluate(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
          return /webgl/i.test(type) ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
        } as typeof original;
      });
      await page.route(/\.(?:glb|webp|png|svg)(?:\?.*)?$/, route => route.abort('failed'));
      await setting(page, async p => { await slider(p, 'Text size').press('End'); await expect(p.locator('.nq-game')).toHaveCSS('font-size', '32px'); });
    }
    await c.lessons('span-works');
    await expect(visit.locator('.canopy-caption')).toContainText('Review both orders before signing');
    if (live) await scene(page, 'illustrated');
    if (!live) await expect(visit.locator('canvas:visible')).toHaveCount(0);
    signatures[variant]!['C09'] = await signature(page, variant + ' C09', true);
    const job = jobs['span-works'];
    results['IC-B1'] = await traverse(page, info, mutations, { label: 'Review ' + job.crew, accept: 'Confirm ' + job.crew,
      terms: [other('span-works').service, 'will close', 'binding in this tab'], live: 'binding in this tab' }, { confirm: true, axe: live });
    await expect(visit.getByText('Signed charter · ' + job.crew, { exact: true })).toBeVisible();
    await expect(named(replay)).toBeVisible();
    await c.commission('span-works');
    signatures[variant]!['C11'] = await signature(page, variant + ' C11', false);
    await c.incident('span-works', 'C3');
    const end = 'The Quiet Crown';
    results['IC-B2'] = await traverse(page, info, mutations, { label: 'Review ' + end, accept: 'Sign ' + end,
      terms: [job.crew, shutdown, 'verified failover', 'binding in this tab'], live: 'binding in this tab' },
    { confirm: true, axe: live, reopen: async () => {
      // The signing button lives inside the Hall station's panel, which a setting change closes.
      // The order's handle is renamed once the span is fitted.
      await page.locator('.nq-city-visit button').filter({ hasText: /Check the restored span|Install the replacement span/ }).first().press('Enter');
      if (!(await named('Review ' + end).isVisible())) await key('3');
    } });
    // The signing is announced and focus moves to the next honest step.
    await expect(named('Continue to the city debrief')).toBeFocused();
    await expect(visit).toContainText('Signed verdict · IC-E1 · ' + end);
    const mark = visit.locator('.city-sound-mark');
    await expect(mark).toContainText(/ledger shuts.*clasp/i);
    results['IC-B2 consequence on screen'] = { signed: 'Signed verdict · IC-E1 · ' + end, soundCaption: fold(await mark.innerText()), focus: 'Continue to the city debrief' };
    await key('Enter');
    await c.view(hall);
    await c.walk(road);
    await c.use('5');
    await enter('Send to the gateway');
    await enter('File the handover');
    await c.close();
    signatures[variant]!['C12'] = await signature(page, variant + ' C12', false);
    // The replay warning states its cost. Inspect and cancel only, it is destructive.
    if (live) await scene(page, 'illustrated');
    const cost = await traverse(page, info, mutations, { label: replay, accept: retirement,
      terms: ['8 city objectives', 'O01–O08', 'Underworld', end, 'current proof'], live: 'All eight objectives (O01–O08) reset' }, { confirm: false, axe: false });
    results['Replay'] = cost;
    record(info, 'forks-' + variant, results);
    expect(mutations, 'a guest decision writes nothing to the account').toEqual([]);
  });
}

journey('the same verbs, instruments, portraits, notebook and table whether graphics are drawn or absent', async () => {
  const a = signatures['illustrated'], b = signatures['graphics-absent'];
  expect(a && b, 'both playthroughs ran').toBeTruthy();
  for (const room of ['C09', 'C11', 'C12']) {
    const x = a![room]!, y = b![room]!;
    expect(y.controls, room + ' verbs and instruments').toEqual(x.controls);
    expect(y.people, room + ' portraits and pictures keep their names').toEqual(x.people);
    expect(y.notebook, room + ' notebook contents').toBe(x.notebook);
    expect(y.ports, room + ' on-demand table').toBe(x.ports);
  }
  expect(a!['C09']!.ports.length, 'the Canopy table has content').toBeGreaterThan(40);
});
});

// ---------------------------------------------------------------------------
// Every room at 200% text with the graphics absent offers what the normal
// room offers, and keeps the notebook, shortcuts and Escape.
// ---------------------------------------------------------------------------
const rooms: [number, number, ((run: never) => void)?][] = [
  [1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [6, 3], [7, 4], [8, 4], [9, 4], [10, 5],
  [11, 6, run => {
    const signed = structuredClone(full.episodes.spec002.activeRun) as never as Record<string, unknown> & { journal: unknown; choices: Record<string, unknown> };
    Object.assign(run as object, { choices: { ...signed.choices, 'IC-B2': null }, completedQuestIds: signed['completedQuestIds'],
      issuedInventory: signed['issuedInventory'], dialogueEffectIds: signed['dialogueEffectIds'] });
    (run as { journal: unknown }).journal = signed.journal;
  }],
  [12, 8],
];
const parity: Record<number, Signature> = {};
city.describe('rooms at 200% text and with graphics absent', () => {
  city.describe.configure({ mode: 'serial' });
  for (const [room, completed, mutate] of rooms) {
    const id = 'C' + String(room).padStart(2, '0');
    city(id + ' normal reading, signature recorded', async ({ city: g }) => {
      await g.open({ room, completed, mutate: mutate as never, verbatim: room === 12 });
      parity[room] = await signature(g.page, id + ' normal', room === 9);
    });
  }
  for (const [room, completed, mutate] of rooms) {
    const id = 'C' + String(room).padStart(2, '0');
    city(id + ' at 200% text with graphics absent offers the same verbs, instruments, portraits, notebook and table', async ({ city: g }, info) => {
      await g.open({ room, completed, mutate: mutate as never, verbatim: room === 12, textScale: 2, noWebGL: true, fail: /\.(?:glb|webp|png|svg)$/ });
      const { page } = g;
      await expect(page.locator('.nq-game')).toHaveCSS('font-size', '32px');
      await expect(page.locator('.nq-city-visit canvas:visible')).toHaveCount(0);
      const found = await signature(page, id + ' degraded', room === 9);
      const base = parity[room]!;
      expect(found.controls, id + ' verbs and instruments').toEqual(base.controls);
      expect(found.people, id + ' portraits and pictures').toEqual(base.people);
      expect(found.notebook, id + ' notebook').toBe(base.notebook);
      expect(found.ports, id + ' table').toBe(base.ports);
      // 200% text must not push a control off the frame or force sideways scrolling.
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      for (const name of ['Walk', 'Look', 'Talk', 'Use', 'Field notebook', 'Compendium']) {
        const control = button(page, name);
        await control.focus();
        expect(await inFrame(control), id + ' ' + name + ' stays on screen').toBe(true);
      }
      expect(g.writes).toEqual([]);
      record(info, 'parity-' + id, { room: id, controls: found.controls.length, people: found.people.length, tableChars: found.ports.length });
    });
  }
});

city('axe finds no violation in the city rooms at 200% text', async ({ city: g }, info) => {
  await g.open({ room: 3, completed: 1, textScale: 2 });
  const audit = await new AxeBuilder({ page: g.page }).analyze();
  record(info, 'axe-C03-text200', { engine: audit.testEngine.version, violations: audit.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target) })), passed: audit.passes.length });
  expect(audit.violations.map(v => v.id)).toEqual([]);
});
