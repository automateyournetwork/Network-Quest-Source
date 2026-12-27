// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// GUIDE-01/05/06 · Real nested reader tabs, isolated PHP and synthetic sign-in.
// node tests/app/wilderness/guides.browser.mjs chromium  (or firefox)
import { readFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { expect } from '@playwright/test';
import { tabTo } from '../../e2e/support/adventure-controls.ts';
import { paintedContrast } from '../../e2e/support/painted-contrast.ts';
import { authorize, startOwnerSave } from '../../e2e/support/wilderness/owner-save/harness.ts';

const engine = process.argv[2] ?? 'chromium';
const folder = '.local/t205/' + engine;
await mkdir(folder, { recursive: true });
const fixture = await startOwnerSave(engine);
try {
  const page = await fixture.client();
  page.setDefaultTimeout(10000);
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const dialog = name => page.getByRole('dialog', { name, exact: true });
  const guides = page.getByRole('navigation', { name: 'Guide links', exact: true });
  const link = name => guides.getByRole('link', { name, exact: true });
  const shot = file => page.screenshot({ path: folder + '/' + file + '.png', animations: 'disabled' });
  const writes = () => fixture.traffic.filter(row => !row.startsWith('GET '));
  const record = async () => ({ writes: writes(), hash: await page.evaluate(() => [location.href, history.length]) });
  const printouts = ['route-ticket.pdf', 'worksheets.pdf'];
  async function open(label, path, room) {
    const target = typeof label === 'string' ? link(label) : label;
    await expect(target).toHaveAttribute('target', '_blank');
    await expect(target).toHaveAttribute('rel', /\bnoopener\b/);
    await tabTo(page, target);
    const before = await record();
    const [tab] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('Enter')]);
    try {
      await expect(tab).toHaveURL(fixture.url + path);
      expect(await tab.evaluate(() => window.opener === null)).toBe(true);
      if (room) {
        await expect(tab.getByLabel('Room index')).toHaveValue(room);
        await expect(tab.locator('.atlas-room-name')).toBeVisible();
        if (path.startsWith('manual/wilderness/')) {
          for (const file of printouts) {
            const companion = tab.locator('.companion a[href$="/' + file + '"]');
            await expect(companion).toHaveAttribute('target', '_blank');
            expect(await companion.evaluate(a => a.href)).toBe(fixture.url + 'guides/wilderness/' + file);
          }
        }
      } else if (path.endsWith('.txt')) {
        await expect(tab.locator('body')).toContainText('[EW01] W01');
      } else {
        await expect(tab.locator('#heading-' + path.split('#')[1])).toBeVisible();
      }
      await tab.screenshot({ path: folder + '/' + path.replaceAll(/[\W]/g, '-') + '.png', animations: 'disabled' });
    } finally {
      await tab.close();
      await page.bringToFront();
    }
    await expect(target).toBeFocused();
    expect(await record()).toEqual(before);
    console.log('Reader and return', path, 'no write');
  }
  async function contrast(name, selector, root = guides) {
    await page.mouse.move(0, 0);
    let minimum = Infinity, count = 0;
    for (const target of await root.locator(selector).all()) {
      await target.evaluate(el => el.setAttribute('data-t205', ''));
      const sample = await paintedContrast(target, '[data-t205]');
      await target.evaluate(el => el.removeAttribute('data-t205'));
      minimum = Math.min(minimum, sample.contrast);
      count++;
    }
    expect(count).toBeGreaterThan(0);
    console.log('Contrast',name,count,'readings, minimum',minimum.toFixed(2));
  }

  const roomLink = 'Open this room in the field guide';
  const visibleInk = ':scope > section :is(h2,h3,a,p,strong,span), :scope > p';
  await expect(button('New Adventure')).toBeVisible();
  await expect(page.getByText('Guest — progress is only in this session.')).toBeVisible();
  await shot('cover');
  const utilities = await Promise.all(['Continue', 'Settings', 'Controls', 'Credits'].map(name => button(name).boundingBox()));
  expect(new Set(utilities.map(box => box.y)).size).toBe(1);
  for (const [id, path] of [['spec001:R01', 'manual/'], ['spec002:C01', 'manual/iron-city/'], ['spec007:W01','manual/wilderness/']]) {
    const code = id.slice(-3);
    await open('Atlas · ' + code, path + '#atlas/' + code, id);
    const card = guides.locator('section').filter({ hasText: 'Atlas · ' + code });
    await expect(card.getByRole('link')).toHaveCount(7);
    await open(card.getByRole('link', { name: 'Walk, Look, Talk & Use' }), path + '#controls');
    await open(card.getByRole('link', { name: 'Access & saving' }), path + (code === 'R01' ? '#access' : '#saving'));
  }
  await shot('title');
  await contrast('title',visibleInk);
  for (const file of printouts) {
    const path = 'guides/wilderness/' + file;
    const anchor = guides.locator('a[href$="/' + file + '"]');
    await expect(anchor).toHaveAttribute('target', '_blank');
    await expect(anchor).toHaveAttribute('rel', /\bnoopener\b/);
    const pdf = await anchor.evaluate(async a => {
      const r = await fetch(a.href);
      const digest = await crypto.subtle.digest('SHA-256', await r.arrayBuffer());
      return [r.url, r.status, r.headers.get('content-type'), Array.from(new Uint8Array(digest))];
    });
    expect(pdf).toEqual([fixture.url + path, 200, 'application/pdf',
      [...createHash('sha256').update(await readFile('public/' + path)).digest()]]);
    console.log('Same PDF at nested path', file);
  }
  for (const [width, columns] of [[1680, 3], [320, 1], [1280, 2]]) {
    await page.setViewportSize({width, height: width < 400 ? 700 : 800});
    await guides.locator('section').last().scrollIntoViewIfNeeded();
    const shape = await guides.evaluate(el => ({
      columns: new Set([...el.children].filter(c => c.tagName === 'SECTION').map(c => c.offsetLeft)).size,
      overflow: el.scrollWidth - el.clientWidth,
    }));
    expect(shape.columns).toBe(columns);
    expect(shape.overflow).toBeLessThanOrEqual(1);
    if (width > 850) {
      const art = await page.locator('.nq-cover img').boundingBox();
      expect(art.y).toBe(0);
      expect(art.height).toBe(800);
    }
    await shot('title-' + width);
    console.log('Title', width, columns, 'columns, no overflow');
  }
  for (const [level, code, start, begin] of [
    [1, 'R01', 'New Adventure'], [2, 'C01', /^Start Level 2/, 'Begin at Threshold Customs'],
    [3, 'W01', /^Start Level 3/, 'Begin at the Outer Postern'],
  ]) {
    if (level > 1) await page.reload();
    await button(start).click();
    if (begin) await button(begin).click();
    for (const name of ['Game', 'Guides']) {
      const opener = button(name);
      // Wait for the arrival frame to be ready before giving it the key.
      await opener.click({ trial: true });
      await opener.press('Enter');
      await expect(link(roomLink)).toHaveAttribute('href',new RegExp('#atlas/' + code + '$'));
      await link(roomLink).scrollIntoViewIfNeeded();
      await shot(code + '-' + name);
      await contrast(code + ' ' + name, visibleInk);
      if (level === 3) await open(roomLink, 'manual/wilderness/#atlas/W01', 'spec007:W01');
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
    }
  }

  async function notebook(code, width) {
    await page.setViewportSize({width, height: width < 400 ? 700 : 800});
    const opener = button(/^Notebook\b/);
    await opener.press('Enter');
    const book = dialog('Notebook');
    const editor = book.getByLabel('My field notes');
    const value = 'Check the reply path for ' + code + ' · ' + width;
    await editor.fill(value);
    const journal = book.locator('.nq-journal');
    const before = await journal.innerText();
    const shelf = book.getByRole('button',{name:'Guides',exact:true});
    await tabTo(page,shelf);
    await page.keyboard.press('Enter');
    const reader = dialog('Player guides');
    await expect(reader).toBeVisible();
    expect(await reader.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await shot(code + '-notebook-' + width);
    await contrast('Notebook frame ' + code, ':scope > .nq-window-bar :is(h2,button)', reader);
    await contrast('Notebook ' + code + ' ' + width, visibleInk);
    await open(roomLink, 'manual/wilderness/#atlas/' + code, 'spec007:' + code);
    if (code === 'W01') await open('Wilderness FAQ (spoilers)', 'guides/wilderness/faq.txt');
    await page.keyboard.press('Escape');
    await expect(shelf).toBeFocused();
    await expect(editor).toHaveValue(value);
    expect(await journal.innerText()).toEqual(before);
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    await opener.press('Enter');
    await expect(editor).toHaveValue(value);
    await page.keyboard.press('Escape');
    await expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', code);
    console.log('Notebook',code,width,'note, focus and journal preserved');
  }
  await notebook('W01',320);
  await page.setViewportSize({width:1280,height:800});
  // Restore an existing expedition. The title stays at W01 until Continue.
  await fixture.seed('google',JSON.parse(await readFile('specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json','utf8')));
  await button('Game').click();
  await button('Expedition register').click();
  await authorize(page, 'google', 'Approve');
  await page.getByText('Google traveler · Google · One account slot').waitFor();
  await page.reload();
  await expect(button('Continue')).toHaveAttribute('aria-disabled','false');
  await expect(link('Atlas · W01')).toHaveAttribute('href', /#atlas\/W01$/);
  const slot = await fixture.inspect('google');
  await button('Continue').click();
  await button('Restore this save').click();
  await expect(page.locator('[data-nq-save="status"]').first()).toContainText('Saved to your account');
  await notebook('W24',1280);
  expect(await fixture.inspect('google')).toEqual(slot);
  await button('Game').click();
  await button('Walk or use the Atlas').click();
  await page.getByLabel('Discovered rooms').selectOption('spec007:W21');
  await button('Fast travel to W21').click();
  await expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room','W21');
  await notebook('W21',390);
  expect(await fixture.inspect('google')).toEqual(slot);
  console.log('Saved slot and receipt tables unchanged.');
} finally { await fixture.close(); }
