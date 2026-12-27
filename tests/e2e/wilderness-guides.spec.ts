// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fixture, home, spoiler, test, volume } from './support/wilderness/guide-build';
import type { WarningWindow } from './support/wilderness/warnings-page';
import sources from '../../src/manual/edition-sources.json' with { type: 'json' };

test.setTimeout(75_000);
const text = (path: string) => readFileSync(path, 'utf8');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const press = (page: Page, name: string) => button(page, name).press('Enter');
const flatten = (s: string) => s.replace(/[–—]/g, '-').replace(/[’‘]/g, "'").replaceAll('·', '|').replace(/\s+/g, ' ').trim();
const captions = ['Link-State Accord', 'DUAL Accord'];
const verdicts = ['The Long Road Home', 'The Living Wilderness', 'The Master of Two Worlds', 'The Responsible Closure'];
const replays = ['Return to the Observatory', 'Replay the Wilderness'];
const marks: Record<string, string> = {
  'Link-State': 'LINK', DUAL: 'DUAL', E1: 'EW-E1', E1open: 'EW-E1', E2: 'EW-E2', E3: 'EW-E3', E4: 'EW-E4',
  'Return to the Observatory': 'RETURN', 'Replay the Wilderness': 'REPLAY',
};
function section(guide: string, mark: string) {
  const start = guide.indexOf('[' + mark + '] ');
  expect(start, 'Find ' + mark).toBeGreaterThan(0);
  return flatten(guide.slice(start).split(/\n\[[A-Z]/)[0]!);
}
async function faq(page: Page) {
  const response = await page.goto(spoiler);
  expect(response?.status()).toBe(200);
  const words = await response!.text();
  expect(words).toBe(text('public/guides/wilderness/faq.txt'));
  return words;
}
async function fits(page: Page, where: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), where).toBeLessThanOrEqual(1);
}
async function keyboardSize(page: Page) {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '200%'; });
  });
}
async function audit(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(results.violations.map(v => [v.id, v.nodes.slice(0, 4).map(n => [n.target, n.failureSummary])])).toEqual([]);
}

test('the spoiler print has 77-column ASCII, every jump and the nine full warnings from the two played routes', async ({ page }) => {
  const guide = await faq(page);
  expect(guide).toMatch(/^[\x20-\x7e\n]+\n$/);
  const lines = guide.split('\n');
  expect(Math.max(...lines.map(s => s.length))).toBeLessThanOrEqual(77);
  const codes = [...guide.matchAll(/^\[([A-Za-z0-9.-]+)\]/gm)].map(m => m[1]!.toLowerCase());
  expect(codes.length).toBe(299 + 1781);
  expect(new Set(codes).size).toBe(codes.length);
  for (let n = 1; n <= 24; n++) expect(codes).toContain('ew' + String(n).padStart(2, '0'));
  for (let n = 1; n <= 6; n++) expect(codes).toContain('ws0' + n);
  // Two genuine playthroughs supply complete examples, including the
  // courier's particular signatures, dispatch and earned replay lists.
  const { warnings } = JSON.parse(text('docs/evidence/spec007/T196/field.json'));
  expect(Object.keys(warnings).sort()).toEqual(Object.keys(marks).sort());
  for (const [key, mark] of Object.entries(marks)) {
    const warning = warnings[key];
    expect(section(guide, mark)).toContain(flatten(warning.copy.join(' ') + ' ' + warning.cancel + ' / ' + warning.confirm));
  }
});

for (const account of [false, true]) {
  test((account ? 'account' : 'guest') + ' warnings agree with print, wait on Back and cancel without a write', async ({ page }) => {
    const guide = await faq(page);
    const sample = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '--eval', `
      import { paths } from './docs/evidence/spec007/review/hearing-paths.mjs'
      const arrival = [...paths()].find(p => p.label === 'minimum/DUAL/E3/core')
      console.log(JSON.stringify(arrival.image))
    `], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
    await page.addInitScript(image => { (window as unknown as WarningWindow).arrival = image; }, sample);
    const visit = async (room: string) => {
      await page.goto(fixture + '?room=' + room + (account ? '&account' : ''));
      await expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', room.slice(0, 3));
    };
    const state = () => page.evaluate(() => (window as unknown as WarningWindow).probe());
    async function check(key: string, trigger: string, confirm: string, slot = false) {
      const before = await state();
      await press(page, trigger);
      const cancel = button(page, 'Back to preparation');
      await expect(cancel).toBeFocused();
      await expect(button(page, confirm)).toBeVisible();
      const panel = slot ? page.locator('[id^=nq-register-warning-]') : page.locator('dialog[open]').last();
      const rows = await panel.locator('h2,h3,p').allTextContents();
      expect(rows[0]).toBe(confirm + '?');
      const scope = section(guide, marks[key]!);
      expect(scope).toContain(trigger);
      expect(scope).toContain('Back to preparation / ' + confirm);
      // The signed copy changes only its final sentence(s). The register
      // prints the current dispatch and the actual proof lists, which differ
      // from the courier example in this direct-start adventure.
      const last = rows.pop()!;
      if (slot) {
        const dynamic = rows.splice(-4);
        expect(dynamic[0]).toMatch(/^(Current letter|Eligible dispatch|Historical exercise)/);
        for (const [i, title] of ['Current choices', 'Earned credit kept', 'Earned credit retired'].entries()) {
          expect(dynamic[i + 1]).toMatch(new RegExp('^' + title + ' · .+'));
          expect(scope).toContain(title + ' | ');
        }
      } else if (key.startsWith('E')) {
        const prefix = 'Replay retires the whole run. ';
        const split = last.indexOf(prefix);
        expect(split).toBeGreaterThan(0);
        rows.push(last.slice(0, split + prefix.length));
        expect(account ? section(guide, 'SAVE') : scope).toContain(flatten(last.slice(split + prefix.length)));
      }
      if (!key.startsWith('E')) expect(account ? section(guide, 'SAVE') : scope).toContain(flatten(last));
      expect(scope, key).toContain(flatten(rows.join(' ')));
      await page.keyboard.press('Escape');
      await expect(button(page, trigger)).toBeFocused();
      expect(await state()).toEqual(before);
    }
    await visit('W09');
    await press(page, 'Use');
    await press(page, 'Use Dijkstra');
    for (const [i, title] of captions.entries()) {
      await check(i ? 'DUAL' : 'Link-State', 'Review ' + title, 'Sign the ' + title);
    }
    await visit('W24');
    await press(page, 'Use');
    await press(page, 'Use Last Router');
    const scenarios = [
      ['E1', 'reject', 's24', 'restored', 'ipv4', 'L'],
      ['E1open', 'observe', 's32', 'restored', 'ipv4', 'L'],
      ['E2', 'reject', 'dynamic', 'restored', 'ipv4', 'L'],
      ['E3', 'reject', 'dynamic', 'restored', 'both', 'L'],
      ['E4', 'observe', 'dynamic', 'withdrawn', 'ipv4', 'P'],
    ] as const;
    const choose = (name: string, value: string) => page.locator('dialog[open] select[name="' + name + '"]').selectOption(value);
    for (const [id, policy, route, summary, families, prediction] of scenarios) {
      if (id !== 'E1') await press(page, 'Change the plan');
      for (const [field, value] of Object.entries({ policy, route, summary, families, prediction, observers:'full', style:'echo', configuration:'clear' })) {
        await choose(field, value);
      }
      await press(page, 'Send the letter');
      if (id === 'E4') {
        for (const field of ['risk', 'finding', 'retest']) await choose(field,'leak');
        await press(page,'Prepare report for Atlas');
      }
      const title = verdicts[Number(id[1]) - 1]!;
      await check(id, 'Review ' + title, 'Sign ' + title);
    }
    await visit('W24&slot=replay');
    await press(page, 'Game');
    await press(page, 'Expedition register');
    for (const name of replays) await check(name, name, name, true);
  });
}

test('Contents, page keys, Back, Forward and the W21 bookmark keep their targets', async ({ page }) => {
  await page.goto(volume);
  await page.getByRole('link', { name: 'Begin reading' }).press('Enter');
  await expect(page.locator('#heading-first-steps')).toBeFocused();
  await press(page, 'Next');
  await expect(page.locator('.chapter-sheet h2').first()).toBeFocused();
  await press(page, 'Previous');
  await expect(page.locator('#heading-first-steps')).toBeFocused();
  await press(page, 'Contents');
  const links = page.locator('#contents-list a');
  expect(await links.count()).toBeGreaterThanOrEqual(47);
  const book = page.locator('#contents');
  await expect(book.getByRole('button', { name: 'Close' })).toBeFocused();
  for (const entry of await links.all()) {
    await page.keyboard.press('Tab');
    await expect(entry).toBeFocused();
    expect(await entry.evaluate(a => {
      const window = a.closest('dialog')!.getBoundingClientRect(), link = a.getBoundingClientRect();
      return link.top >= window.top && link.bottom <= window.bottom && getComputedStyle(a).outlineStyle !== 'none';
    })).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(button(page, 'Contents')).toBeFocused();
  await press(page, 'Contents');
  await book.locator('a[href="#atlas"]').press('Enter');
  await page.getByLabel('Room index').selectOption('spec007:W21');
  await expect(page).toHaveURL(volume + '#atlas/W21');
  await expect(page.locator('.atlas-room-name')).toHaveText('The Neighbourhood of Glowing Lanterns');
  await page.getByRole('navigation', { name: /^Roads from/ }).getByRole('link', { name: /^W20/ }).press('Enter');
  await expect(page).toHaveURL(volume + '#atlas/W20');
  await page.goBack();
  await expect(page.locator('.atlas-room-name')).toBeFocused();
  await expect(page).toHaveURL(volume + '#atlas/W21');
  await page.goForward();
  await expect(page).toHaveURL(volume + '#atlas/W20');
  await page.goBack();
  await page.reload();
  await expect(page.locator('.atlas-room-name')).toHaveText('The Neighbourhood of Glowing Lanterns');
  await press(page, 'Continuous view');
  await expect(button(page, 'Continuous view')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.atlas-room-name')).toBeFocused();
  await press(page, 'Continuous view');
  await expect(page).toHaveURL(volume + '#atlas/W21');
  await audit(page);
});

test('320 pixels at doubled text retain both decisions, both replay costs and eight Atlas tables', async ({ page }) => {
  await keyboardSize(page);
  for (const [chapter, checks] of [
    ['controls', ['Walk', 'Talk', 'Look', 'Use', 'Scene', 'Evidence', 'Atlas']],
    ['accord', [...captions, 'W10', 'W11', 'W15', 'W22', 'Back to preparation', 'Escape', ...replays]],
    ['verdict', [...verdicts, 'O09–O24', 'X4–X7', 'Escape', ...replays]],
    ['replay', [...replays, 'Restart at W09', 'O09–O24', 'X4–X7', 'Restart at W01', 'O01–O24', 'every ticket',
      'every item', 'every companion', 'Back to preparation', 'Escape']],
    ['saving', ['Update account save', 'Restore Save']],
    ['atlas/W21', ['The Neighbourhood of Glowing Lanterns']],
  ] as const) {
    await page.goto(volume + '#' + chapter);
    const article = page.getByRole('article').first();
    for (const words of checks) await expect(article).toContainText(words, { useInnerText: true });
    await fits(page, chapter);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px');
  }
  const overlays = page.locator('.trail-overlays');
  await overlays.locator('summary').press('Enter');
  const menu = overlays.getByLabel('Network view');
  await expect(menu.locator('option')).toHaveCount(8);
  for (const [index, title] of (await menu.locator('option').allTextContents()).entries()) {
    await menu.selectOption({ index });
    const table = overlays.getByRole('table', { name: title });
    await expect(table).toBeVisible();
    expect(await table.getByRole('rowheader').count()).toBeGreaterThan(0);
    await fits(page, title);
  }
  await audit(page);
});

const fields = { ipv4: 14, ipv6: 14, mpls: 8 };
test('the three stills, every field and all nine questions work at 320 pixels without WebGL', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(volume + '#bench/ipv4');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
      return /webgl/.test(kind) ? null : Reflect.apply(original, this, [kind, ...args]);
    } as typeof original;
  });
  for (const [id, count] of Object.entries(fields)) {
    const section = page.locator('[data-bench="' + id + '"]');
    await section.getByRole('button', { name: /^Open the/ }).press('Enter');
    const status = section.getByRole('status');
    await expect(status).toContainText('can’t draw');
    await expect(status).toBeVisible();
    await expect(section.getByRole('button', { name: /^Try the/ })).toBeFocused();
    const still = section.getByRole('img');
    await expect(still).toBeVisible();
    await expect(still).toHaveAttribute('alt', /numbers 1 to/i);
    await expect.poll(() => still.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(section.locator('table tbody tr:not(.bench-group)')).toHaveCount(count);
    await expect(section.locator('details')).toHaveCount(3);
    for (const question of await section.locator('details').all()) {
      await question.locator('summary').press('Enter');
      await expect(question.locator('p')).toBeVisible();
    }
    await fits(page, id);
  }
  await audit(page);
});

test('print includes all chapters and bench answers, then returns to the same room', async ({ page, browserName }, info) => {
  await page.addInitScript(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
  await page.goto(volume + '#atlas/W21');
  await expect(page.locator('.atlas-room-name')).toHaveText('The Neighbourhood of Glowing Lanterns');
  const chapters = await page.locator('#contents-list a').count();
  await press(page, 'Print volume');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#book > article')).toHaveCount(chapters);
  await expect(page.locator('#book button:visible, #book select:visible')).toHaveCount(0);
  await expect(page.locator('.bench-print:visible')).toHaveCount(9);
  const paper = page.locator('.trail-paper-overlays');
  await expect(paper.locator('table:visible')).toHaveCount(8);
  await expect(paper.locator('svg:visible')).toHaveCount(8);
  expect(await paper.locator('caption').allTextContents()).toEqual(await page.locator('.trail-overlays option').allTextContents());
  await expect(page.locator('.field-bench figure img:visible')).toHaveCount(3);
  await expect(page.locator('.atlas-room-name')).toContainText('Glowing Lanterns');
  await fits(page, 'print');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('#book > article')).toHaveCount(1);
  await expect(page).toHaveURL(volume + '#atlas/W21');
  await expect(button(page, 'Print volume')).toBeFocused();
  await expect(page.locator('.atlas-room-name')).toContainText('Glowing Lanterns');
  if (browserName === 'chromium') {
    // A PDF export fires its own beforeprint/afterprint pair. Keep that
    // separate from the emulated print-dialog round trip above.
    await page.emulateMedia({ media: null });
    await press(page, 'Continuous view');
    await page.evaluate(async () => {
      await Promise.all([...document.images].map(img => { img.loading = 'eager'; return img.decode(); }));
      await document.fonts.ready;
    });
    const pdf = await page.pdf({
      format: 'Letter', printBackground: true, path: info.outputPath('volume-iii.pdf'),
      margin: { top: '0.5in', bottom: '0.5in', left: '0.5in', right: '0.5in' },
    });
    expect(pdf.subarray(0,5).toString()).toBe('%PDF-');
  }
});

test('the title keeps all three Atlas bookmarks and teaches the same four verb keys in every book', async ({ page }) => {
  await page.goto(home);
  const shelf = page.getByRole('navigation', { name: 'Guide links' });
  for (const [book, path, first] of [
    ['underworld', 'manual/', 'R01'], ['iron-city', 'manual/iron-city/', 'C01'], ['wilderness', 'manual/wilderness/', 'W01'],
  ]) {
    const card = shelf.locator('section[data-volume="' + book + '"]');
    const link = card.getByRole('link', { name: 'Atlas · ' + first });
    const getReader = page.waitForEvent('popup');
    await link.press('Enter');
    const reader = await getReader;
    await expect(reader).toHaveURL(home + path + '#atlas/' + first);
    await expect(reader.locator('.atlas-room-name')).toBeVisible();
    expect(await reader.evaluate(() => window.opener)).toBeNull();
    await reader.close();
    await expect(link).toBeFocused();
    const controls = card.getByRole('link', { name: 'Walk, Look, Talk & Use' });
    const popup = page.waitForEvent('popup');
    await controls.press('Enter');
    const chapter = await popup;
    await expect(chapter).toHaveURL(home + path + '#controls');
    await chapter.setViewportSize({ width: 320, height: 640 });
    await chapter.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    const keys = chapter.getByText(/^(Walk|Look|Talk|Use) · [A-Z]$/).filter({ visible: true });
    await expect(keys).toHaveText(['Walk · W', 'Look · L', 'Talk · T', 'Use · U']);
    await fits(chapter, book + ' controls');
    await chapter.close();
    await expect(controls).toBeFocused();
  }
});

test('the title and all three colophons open the credited editions, retaining focus and the current tab', async ({ page }) => {
  await keyboardSize(page);
  const register = home + 'credits/media.html#field-guides';
  for (const start of ['', 'manual/#colophon', 'manual/iron-city/#colophon', 'manual/wilderness/#colophon']) {
    await page.goto(home + start);
    if (!start) await press(page, 'Credits');
    const source = page.getByRole('link', { name: 'Published source for the two-realm edition', exact:true });
    await expect(source).toHaveAttribute('href', sources.project + '/tree/' + sources.earlierRelease);
    await expect(page.getByRole('link', { name: 'Game source for all three worlds', exact:true })).toHaveAttribute('href', sources.project);
    await expect(page.getByRole('link', { name: 'Editable Wilderness artwork and sound', exact:true }))
      .toHaveAttribute('href', sources.project + '/tree/' + sources.wilderness + '/assets-src/spec007');
    if (start) {
      for (const revision of [sources.wilderness, sources.underworld, sources.ironCity]) {
        await expect(page.locator('body')).toContainText(revision);
      }
    }
    const link = page.getByRole('link', { name: 'Sources for all three field guides', exact:true });
    await link.focus();
    await fits(page, start || 'title credits');
    const opened = page.waitForEvent('popup');
    await link.press('Enter');
    const credits = await opened;
    await expect(credits).toHaveURL(register);
    await credits.setViewportSize({ width: 320, height: 640 });
    await credits.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    expect(await credits.evaluate(() => window.opener)).toBeNull();
    await expect(credits.locator('#field-guides')).toBeVisible();
    await expect(credits.locator('#wilderness')).toBeVisible();
    await expect(credits.locator('a[href$="#colophon"]')).toHaveCount(3);
    await expect(credits.locator('a[href$=".pdf"]')).toHaveCount(5);
    await expect(credits.locator('a[href$="faq.txt"]')).toHaveCount(3);
    if (!start) {
      const covers = credits.locator('.book-credit img');
      await expect(covers).toHaveCount(3);
      for (const image of await covers.all()) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(async element => (element as HTMLImageElement).decode());
      }
      await credits.locator('.book-credit summary').first().press('Enter');
      await expect(credits.getByRole('link', { name: 'Titan’s Field Sheet', exact: true })).toBeVisible();
      await fits(credits, 'expanded source file list');
      await credits.locator('.book-credit summary').first().press('Enter');
      await credits.evaluate(() => { document.documentElement.style.fontSize = '100%'; });
      await credits.setViewportSize({ width: 1280, height: 720 });
      await credits.locator('.book-credit').first().evaluate(el => el.scrollIntoView());
      await credits.screenshot({ path: test.info().outputPath('field-guides.png') });
    }
    await fits(credits, 'credit register');
    await credits.close();
    await expect(link).toBeFocused();
    await expect(page).toHaveURL(home + start);
  }
});

test('keyboard and pointer can turn and reset every inspection model with reduced motion', async ({ page }) => {
  await page.goto(volume + '#bench');
  for (const [id, count] of Object.entries(fields)) {
    const section = page.locator('[data-bench="' + id + '"]');
    const status = section.getByRole('status');
    const action = (name: string) => section.getByRole('button', { name, exact: true });
    await section.getByRole('button', { name: /^Open the/ }).press('Enter');
    await expect(status).toContainText('Ready.');
    const pick = section.getByLabel('Lift a field');
    await expect(section.locator('canvas')).toBeVisible();
    await expect(pick.locator('option')).toHaveCount(count + 1);
    await action('Previous field').press('Enter');
    await expect(status).toContainText(count + ' · ');
    await action('Next field').press('Space');
    await expect(status).toContainText('1 · ');
    // Lifting a field also turns its ring toward the reader. Start the
    // rotation check from the front, not from a face spanning several steps.
    await action('Start again').press('Enter');
    await action(id === 'ipv4' ? 'Next row' : 'Turn right').press('Enter');
    const turned = await status.innerText();
    await action(id === 'ipv4' ? 'Previous row' : 'Turn left').click();
    await expect(status).not.toHaveText(turned);
    await action('Start again').press('Enter');
    await expect(status).toHaveText('Every field is back and the model faces you.');
    await expect(pick).toHaveValue('');
    await action('Next field').click();
    await action('Start again').click();
    await expect(pick).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(section.getByRole('button', { name: /^Open the/ })).toBeFocused();
    await expect(section.locator('canvas')).toHaveCount(0);
  }
});
