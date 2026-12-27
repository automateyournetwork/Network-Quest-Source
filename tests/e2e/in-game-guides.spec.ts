// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickButton, closeFrame, openFrame, tabTo } from './support/adventure-controls';
import { paintedContrast } from './support/painted-contrast';
import { openGuideService } from './support/guide-service';
import campaign from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json' with { type: 'json' };

const commercialGuide = process.env['NQ_COMMERCIAL_GUIDES'] === '1';

test.use({
  reducedMotion: 'reduce',
  // The muted archive runner also pins its disposable TLS certificate for popup downloads.
  ...(process.env['NQ_ARCHIVE_GUIDES'] === '1' ? {} : {
    launchOptions: { args: ['--mute-audio'], firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
  }),
});

// Native focus scrolling can stop at the first visible line. A keyboard
// player needs the entire label and an unobstructed activation point.
async function checkGuideStops(page: Page, shelf: Locator) {
  for (const link of await shelf.getByRole('link').all()) {
    await tabTo(page, link);
    const bounds = await link.evaluate(async el => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const box = el.getBoundingClientRect();
      const pane = el.closest('dialog, .nq-frame-window')!.getBoundingClientRect();
      return {
        height: box.height, width: box.width,
        clearance: Math.min(box.top - pane.top, pane.bottom - box.bottom, box.left - pane.left, pane.right - box.right),
        hit: el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
      };
    });
    expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
    expect(bounds.clearance, await link.innerText()).toBeGreaterThanOrEqual(0);
    expect(bounds.hit).toBe(true);
  }
}

async function openResource(page: Page, link: Locator): Promise<Page> {
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /\bnoopener\b/);
  await tabTo(page, link);
  const [resource] = await Promise.all([
    page.context().waitForEvent('page'),
    page.keyboard.press('Enter'),
  ]);
  return resource;
}

// GUIDE-04. Check the complete response, including the leading margins,
// the original NQ! jump, both sides of each fork and the last line.
async function checkWalkthrough(tab: Page, path: string) {
  const source = await readFile('public/' + path);
  const response = await tab.context().request.get(tab.url());
  expect(response.headers()['content-type']).toContain('text/plain');
  expect((await response.body()).equals(source)).toBe(true);
  const text = source.toString('utf8');
  expect(text).not.toMatch(/[^ -~\n]| $/m);
  expect(Math.max(...text.split('\n').map(line => line.length))).toBeLessThanOrEqual(77);
  if (path === 'guides/wilderness/faq.txt') {
    expect(text).toMatch(/END OF VOLUME III \| NETWORK QUEST\n$/);
    expect(text).toContain('Campaign data 3.0.0');
    expect(text.match(/^\[EW\d\d\] W\d\d /gm)).toHaveLength(24);
    expect(text.match(/^\[WS0[1-6]\] /gm)).toHaveLength(6);
    return;
  }
  expect(text).toMatch(/END OF FILE\n$/);
  const city = path.endsWith('iron-city-faq.txt');
  const rooms = city ? 'IC01 IC02 IC03 IC04 IC05 IC06 IC07 IC08 IC09 IC10 IC11 IC12' : 'W01 W03 W05 W07 W09 W11 W12';
  const other = city
    ? 'ACCESS DISPATCH SPAN COURIER PORT JACK VERDICT SPAN1 SPAN3 COURIER2 COURIER3 X1 X2 X3 NEIGHBOR PROTECT GUARDS IPV6 PHONE STAMP LOOM CHOIR MOTH SEAL RETRY CONTINUE SAVE RESTORE REPLAY'
    : 'ACC LIB RIP SQ1 SQ2 SQ3 SQ4 MG1 MG2 MG3 NQ! WHO PTY SAV FAQ';
  const all = ('KEY MAP ' + rooms + ' ' + other + ' END').split(' ').sort();
  const codes = (part: string) => [...part.matchAll(/\[([A-Z0-9!]+)\]/g)].map(m => m[1]!).sort();
  const first = city ? '[KEY]' : '[ACC]';
  const index = text.slice(0, text.indexOf('\n' + first));
  expect(index).toContain('FULL SPOILERS');
  expect(index).toContain(city ? 'Spec002 | Campaign data 2.0.0' : 'Edition 1.2 | 15 DEC 2026');
  expect(codes(index.slice(index.indexOf('   ' + first)))).toEqual(all);
  expect([...new Set(codes(text))]).toEqual(all);
  const targets = [...text.matchAll(/^\[([A-Z0-9!]+)\] (.+)\n=+$/gm)];
  expect(targets.map(m => m[1]!).sort()).toEqual(all);
  for (let n = 1; n <= 12; ++n) {
    const number = String(n).padStart(2, '0');
    const paired = n <= 10 && n % 2 === 0;
    const heading = city ? 'IC' + number : 'W' + String(paired ? n - 1 : n).padStart(2, '0');
    expect(targets.find(m => m[1] === heading)?.[2]).toContain((city ? 'C' : 'R') + number);
  }
}

test('all three guide shelves keep dark ink against parchment, including the FAQ lookup and focus', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./');
  const shelf = page.getByRole('navigation', { name: 'Guide links' });
  for (const [volume, path] of [['underworld', 'manual/'], ['iron-city', 'manual/iron-city/'], ['wilderness', 'manual/wilderness/']]) {
    const book = shelf.locator('[data-volume="' + volume + '"]');
    await expect(book.getByRole('link')).toHaveCount(7);
    await expect(book.getByRole('link', { name: 'Walk, Look, Talk & Use' })).toHaveAttribute('href', new RegExp(path + '#controls$'));
  }
  for (const [width, height] of [[1280, 720], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.mouse.move(1, 1);
    // Axe cannot choose a background on the two page gradients. Check each
    // element against the pixels behind its text after scrolling it into view.
    for (const target of await shelf.locator('section :is(h2,a,p,strong)').all()) {
      await target.evaluate(el => el.setAttribute('data-measure-shelf', ''));
      await paintedContrast(target, '[data-measure-shelf]');
      await target.evaluate(el => el.removeAttribute('data-measure-shelf'));
    }
    const first = shelf.getByRole('link').first();
    await page.keyboard.press('Tab');
    await first.focus();
    await expect(first).toBeFocused();
    await paintedContrast(first, '.nq-guide-links a:focus-visible');
    await page.keyboard.press('Shift+Tab');
    await expect(first).not.toBeFocused();
  }
});

test('the title opens all three books at their covers, first rooms and spoiler indexes', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('./');
  const shelf = page.getByRole('navigation', { name: 'Guide links' });
  const original = await page.evaluate(() => [location.href, history.length]);
  await expect(shelf).toContainText('[W01] R01');
  await expect(shelf).toContainText('[IC01] C01');
  await expect(shelf).toContainText('[EW01] W01');
  for (const [label, path, heading] of [
    ['Field guide & maps', 'manual/', 'The Underworld'],
    ['Atlas · R01', 'manual/#atlas/R01', 'The Arrival Lift'],
    ['ASCII walkthrough (spoilers)', 'guides/network-quest-faq.txt', '[W01] R01 / R02'],
    ['Iron City field guide', 'manual/iron-city/', 'The Switchmaster’s Field Guide'],
    ['Atlas · C01', 'manual/iron-city/#atlas/C01', 'Threshold Customs'],
    ['Iron City FAQ (spoilers)', 'guides/iron-city-faq.txt', '[IC01] C01 THRESHOLD CUSTOMS'],
    ['Pathfinder’s field guide', 'manual/wilderness/', 'The Pathfinder’s Field Guide'],
    ['Atlas · W01', 'manual/wilderness/#atlas/W01', 'The Outer Postern'],
    ['Wilderness FAQ (spoilers)', 'guides/wilderness/faq.txt', '[EW01] W01 THE OUTER POSTERN'],
  ] as const) {
    const link = shelf.getByRole('link', { name: label, exact: true });
    const tab = await openResource(page, link);
    await expect(tab).toHaveURL(new URL(path, baseURL).href);
    if (path.endsWith('.txt')) {
      await expect(tab.locator('body')).toContainText(heading);
      await checkWalkthrough(tab, path);
    } else {
      await expect(tab.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      if (!path.includes('#')) {
        const file = path === 'manual/' ? 'network-quest-faq.txt' : path === 'manual/iron-city/' ? 'iron-city-faq.txt' : 'wilderness/faq.txt';
        const download = tab.getByRole('link', { name: 'Download .txt', exact: true });
        const [received] = await Promise.all([tab.waitForEvent('download'), download.press('Enter')]);
        expect(received.suggestedFilename()).toBe(file.split('/').at(-1));
        const location = await received.path();
        if (!location) throw Error('Incomplete download of ' + file);
        expect((await readFile(location)).equals(await readFile('public/guides/' + file))).toBe(true);
      }
    }
    await tab.close();
    await page.bringToFront();
    await expect(link).toBeFocused();
  }
  expect(await page.evaluate(() => [location.href, history.length])).toEqual(original);
});

// An authenticated synthetic slot stops at the Exchange before the first
// crew order. The PHP fixture owns the slot, the real title runs Continue.
function exchangeEntry() {
  const record = structuredClone(campaign);
  const city = record.episodes.spec002;
  const run = city.activeRun;
  Object.assign(run, {
    roomId: 'spec002:C03', safePositionId: 'spec002:C03.entry', safeState: 'safe-preparation',
    configurationRevision: 1, completedObjectiveIds: run.completedObjectiveIds.slice(0, 1),
    choices: { 'IC-B1': null, 'IC-B2': null }, issuedInventory: [], dialogueEffectIds: [], completedQuestIds: [], flags: {},
  });
  run.journal.evidence = run.journal.evidence.filter(e => e.roomId === run.roomId);
  run.journal.mapRoomIds = run.journal.mapRoomIds.slice(0, 3);
  city.archivedRuns = [];
  record.outcomeHistory = record.outcomeHistory.filter(e => e.episodeId === 'spec001' && e.runId !== run.runId);
  return JSON.stringify(record);
}

test('the Exchange guide preserves both a pinned note and a live draft through two reader tabs', async ({ page, context, baseURL }) => {
  test.setTimeout(60_000);
  const fixture = openGuideService(commercialGuide);
  const { client, transport } = fixture;
  const game = 'https://game.invalid' + new URL(baseURL!).pathname;
  const raw = exchangeEntry();
  const writes: string[] = [];
  try {
    const session = await client.getSession();
    if (!session.ok || session.data.state !== 'authenticated') throw Error('Missing fixture session');
    const prefs = await client.patchPreferences({ textScale: 2, reducedMotion: 'on', musicVolume: 0,
      effectsVolume: 0, voiceVolume: 0, autosaveEnabled: false }, session.data.preferences.etag);
    expect(prefs.ok).toBe(true);
    const prepared = client.prepareSaveWrite({ requestId: crypto.randomUUID(), mode: 'manual',
      precondition: { header: 'If-None-Match', value: '*' }, confirmAdventureReplacement: false, bodyBytes: Buffer.from(raw) });
    if (!prepared.ok || !(await client.putSave(prepared.request)).ok) throw Error('Invalid Exchange fixture');
    // Intercept the initial request of each popup too. Serve the real Vite
    // preview bytes and route only game API calls to the isolated service.
    await context.route('**/*', async route => {
      const req = route.request(), url = req.url();
      if (!url.startsWith(game)) return route.abort();
      const path = url.slice(game.length);
      if (!path.startsWith('api/v1/')) {
        return route.fulfill({ response: await context.request.get(baseURL + path) });
      }
      if (req.method() !== 'GET') writes.push(req.method() + ' ' + path);
      const headers = Object.fromEntries(Object.entries(req.headers()).filter(([k]) => /^(accept|content-type|if-|x-|idempotency-key)/.test(k)));
      const response = await transport(url, { method: req.method(), headers, body: req.postData() ?? '' });
      return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()) });
    });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(game);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(button('Continue')).toHaveAttribute('aria-disabled', 'false');
    const shelf = page.getByRole('navigation', { name: 'Guide links' });
    await expect(shelf).toContainText('[IC01] C01');
    await expect(shelf).not.toContainText('C03');
    await checkGuideStops(page, shelf);
    // F22 / GUIDE-06: a Volume II save leaves both other volumes available.
    await expect(shelf).toContainText('[W01] R01');
    await expect(shelf).toContainText('[EW01] W01');
    for (const [label, path, heading] of [
      ['Atlas · R01', 'manual/#atlas/R01', 'The Arrival Lift'],
      ['ASCII walkthrough (spoilers)', 'guides/network-quest-faq.txt', '[W01] R01 / R02'],
      ['Atlas · W01', 'manual/wilderness/#atlas/W01', 'The Outer Postern'],
      ['Wilderness FAQ (spoilers)', 'guides/wilderness/faq.txt', '[EW01] W01 THE OUTER POSTERN'],
    ] as const) {
      const foreign = shelf.getByRole('link', { name: label, exact: true });
      const tab = await openResource(page, foreign);
      await expect(tab).toHaveURL(game + path);
      if (path.endsWith('.txt')) await expect(tab.locator('body')).toContainText(heading);
      else await expect(tab.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await tab.close();
      await page.bringToFront();
      await expect(foreign).toBeFocused();
    }
    const original = await page.evaluate(() => [location.href, history.length]);
    const activate = async (control: Locator) => { await tabTo(page, control); await page.keyboard.press('Enter'); };
    await activate(button('Continue'));
    const name = 'Brass Address Exchange';
    await expect(page.getByRole('heading', { name, exact: true })).toBeFocused();
    await page.keyboard.press('n');
    const book = page.getByRole('dialog', { name: 'Field notebook', exact: true });
    const editor = book.getByLabel('My hypothesis');
    const pinned = 'Does the bell record the source at the arriving port?';
    const draft = 'Check the reply at B.\nCompare the register before and after.';
    await editor.fill(pinned);
    await activate(book.getByRole('button', { name: 'Pin hypothesis' }));
    await editor.fill(draft);
    const notes = book.getByRole('list', { name: 'Pinned hypotheses' });
    await expect(notes).toContainText(pinned);
    const before = await book.locator('.canopy-pages').innerText();
    const opener = book.getByRole('button', { name: 'Guides', exact: true });
    await activate(opener);
    const guides = page.getByRole('dialog', { name: 'Player guides', exact: true });
    const link = (label: string) => guides.getByRole('link', { name: label, exact: true });
    const atlas = link('Open this room in the field guide');
    const address = game + 'manual/iron-city/#atlas/C03';
    await expect(guides).toContainText('In the FAQ, find “[IC03] C03” for this room.');
    await expect(link('Field guide & maps')).toHaveAttribute('href', /manual\/iron-city\/$/);
    await expect(guides.locator('[data-volume="wilderness"]')).toHaveCount(1);
    await expect(link('Switchmaster’s foldout field sheet (PDF)')).toHaveAttribute('href',
      /guides\/combined\/iron-city-field-sheet\.pdf$/);
    await checkGuideStops(page, guides);
    await page.setViewportSize({ width: 390, height: 844 });
    const room = await openResource(page, atlas);
    await expect(room).toHaveURL(address);
    await expect(room.getByRole('heading', { name, exact: true })).toBeVisible();
    const index = room.getByLabel('Room index');
    await index.selectOption('spec002:C04');
    await expect(room).toHaveURL(/#atlas\/C04$/);
    await room.goBack();
    await expect(index).toHaveValue('spec002:C03');
    await room.goForward();
    await expect(index).toHaveValue('spec002:C04');
    await room.close();
    await page.bringToFront();
    await expect(atlas).toBeFocused();
    const faqLink = link('ASCII walkthrough (spoilers)');
    const faq = await openResource(page, faqLink);
    await expect(faq).toHaveURL(game + 'guides/iron-city-faq.txt');
    await expect(faq.locator('body')).toContainText('[IC03] C03 BRASS ADDRESS EXCHANGE');
    await faq.close();
    await page.bringToFront();
    await expect(faqLink).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    await expect(editor).toHaveValue(draft);
    expect(await book.locator('.canopy-pages').innerText()).toBe(before);
    await activate(book.getByRole('button', { name: 'Walk map' }));
    await expect(book.getByRole('heading', { name: 'Walk map · 3 of 12 visited' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(button('Notebook')).toBeFocused();
    await page.setViewportSize({ width: 320, height: 700 });
    await activate(button('Guides'));
    await expect(atlas).toHaveAttribute('href', /manual\/iron-city\/#atlas\/C03$/);
    await checkGuideStops(page, guides);
    await page.keyboard.press('Escape');
    await expect(button('Guides')).toBeFocused();
    await activate(button('Game'));
    const menu = page.getByRole('dialog', { name: 'Game menu' });
    await checkGuideStops(page, menu.getByRole('navigation', { name: 'Guide links' }));
    await expect(menu).toContainText('[IC03] C03');
    await expect(menu.getByRole('link', { name: 'Open this room in the field guide' })).toHaveAttribute('href', /#atlas\/C03$/);
    await page.keyboard.press('Escape');
    await expect(button('Game')).toBeFocused();
    await activate(button('Notebook'));
    await expect(editor).toHaveValue(draft);
    await expect(notes).toContainText(pinned);
    expect(await page.evaluate(() => [location.href, history.length])).toEqual(original);
    expect(writes).toEqual([]);
    const saved = await client.getSave();
    expect(saved.ok && saved.snapshotJson === raw).toBe(true);
  } finally {
    client.dispose();
    await fixture.close();
  }
});

test(`a guest opens the ${commercialGuide ? 'Copper Warrens' : 'Echo Cavern'} guide, foldout and ASCII FAQ and returns to their unsaved notebook`, async ({ page, context, baseURL }) => {
  test.setTimeout(90_000);
  const roomName = commercialGuide ? 'The Copper Warrens' : 'The Echo Cavern';
  const room = commercialGuide ? 'R03' : 'R04';
  const note = 'Echo Cavern field note: measure continuity before trusting the repeater.';
  const roomURL = new URL(`manual/#atlas/${room}`, baseURL).href;
  const pdfURL = new URL('guides/titans-field-sheet.pdf', baseURL).href;
  const faqURL = new URL('guides/network-quest-faq.txt', baseURL).href;
  const storedFAQ = await readFile('public/guides/network-quest-faq.txt');
  const saveWrites: string[] = [];
  context.on('request', request => {
    if (new URL(request.url()).pathname.endsWith('/save') && request.method() !== 'GET') saveWrites.push(request.method());
  });

  await page.goto('./');
  const gameURL = page.url();
  for (const control of ['New Adventure', 'Look', 'Look at power indication', 'Look at link indication',
    'Talk', 'Talk to Photon the Firefly', 'Skip dialogue', 'Use', 'Inspect physical path',
    'Walk', "Walk to The Titan's Workshop", 'Talk', 'Talk to the Titan', 'Skip dialogue',
    'Look', 'Identify known-good endpoints', 'Identify physical path under test', 'Notebook']) {
    await clickButton(page, control);
  }
  await page.getByRole('textbox', { name: 'Hypothesis', exact: true }).fill('Compare the open conductor with a measured intact path.');
  for (const control of ['Pin hypothesis', 'Close notebook', 'Continue as guest', 'Walk', 'Walk to The Copper Warrens',
    ...(commercialGuide ? [] : ['Walk', 'Walk to The Echo Cavern']), 'Notebook']) await clickButton(page, control);
  const personalNotes = page.getByRole('textbox', { name: 'Personal notes', exact: true });
  await personalNotes.fill(note);
  await clickButton(page, 'Close notebook');
  await expect(page.getByRole('heading', { name: roomName, exact: true })).toBeVisible();

  const guidesButton = page.getByRole('button', { name: 'Guides', exact: true });
  await tabTo(page, guidesButton);
  await page.keyboard.press('Enter');
  const guides = page.getByRole('dialog', { name: 'Player guides', exact: true });
  const currentRoom = guides.getByRole('link', { name: 'Open this room in the field guide', exact: true });
  await expect(guides.getByRole('link', { name: 'Field guide & maps', exact: true })).toBeVisible();
  await expect(guides.getByRole('link', { name: 'ASCII walkthrough (spoilers)', exact: true })).toBeVisible();
  await expect(guides).toContainText('In the FAQ, find “[W03] R03” for this room.');
  const book = await openResource(page, currentRoom);
  await expect(book).toHaveURL(roomURL);
  await expect(book.getByRole('heading', { name: roomName, exact: true })).toBeVisible();
  await expect(book.getByLabel('Room index')).toHaveValue(`spec001:${room}`);
  await expect(book.locator('.atlas-stage img')).toHaveAttribute('src', new RegExp(`/guides/rooms/${room}[.]webp$`));

  const sheet = book.getByRole('link', { name: 'Titan’s foldout field sheet (PDF)', exact: true });
  await expect(sheet).toHaveAttribute('target', '_blank');
  expect(await sheet.evaluate((a: HTMLAnchorElement) => a.href)).toBe(pdfURL);
  // PDF viewers and download handlers vary by browser. Witness the native
  // activation's HTTP result before validating the complete delivered file.
  const [sheetResponse] = await Promise.all([
    context.waitForEvent('response', { predicate: response => response.url() === pdfURL }),
    sheet.press('Enter'),
  ]);
  expect(sheetResponse.ok()).toBe(true);
  expect(sheetResponse.headers()['content-type']).toContain('application/pdf');
  const fullPDF = await context.request.get(pdfURL);
  expect(fullPDF.status()).toBe(200);
  const pdfBytes = await fullPDF.body();
  expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(pdfBytes.equals(await readFile('public/guides/titans-field-sheet.pdf'))).toBe(true);
  for (const child of context.pages()) if (child !== page && child !== book) await child.close();
  await book.close();
  await page.bringToFront();
  await expect(page).toHaveURL(gameURL);
  await expect(currentRoom).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(guidesButton).toBeFocused();

  await openFrame(page, 'Game');
  const menu = page.getByRole('dialog', { name: 'Game menu', exact: true });
  const roomLink = menu.getByRole('link', { name: 'Open this room in the field guide', exact: true });
  expect(await roomLink.evaluate((a: HTMLAnchorElement) => a.href)).toBe(roomURL);
  await expect(roomLink).toHaveAttribute('target', '_blank');
  const coverLink = menu.getByRole('link', { name: 'Field guide & maps', exact: true });
  const cover = await openResource(page, coverLink);
  await expect(cover).toHaveURL(new URL('manual/', baseURL).href);
  await expect(cover.getByRole('heading', { name: 'The Underworld', exact: true })).toBeVisible();
  const [download] = await Promise.all([
    cover.waitForEvent('download'),
    cover.getByRole('link', { name: 'Download .txt', exact: true }).press('Enter'),
  ]);
  expect(download.suggestedFilename()).toBe('network-quest-faq.txt');
  const savedPath = await download.path();
  if (!savedPath) throw new Error('The ASCII download did not finish.');
  expect((await readFile(savedPath)).equals(storedFAQ)).toBe(true);
  await cover.close();
  await page.bringToFront();
  await expect(coverLink).toBeFocused();
  const faqLink = menu.getByRole('link', { name: 'ASCII walkthrough (spoilers)', exact: true });
  const faq = await openResource(page, faqLink);
  await expect(faq).toHaveURL(faqURL);
  await expect(faq.locator('body')).toContainText('[W03] R03 / R04');
  await expect(faq.locator('body')).toContainText('END OF FILE');
  await faq.close();
  await page.bringToFront();
  await expect(faqLink).toBeFocused();
  await closeFrame(page);
  await expect(page).toHaveURL(gameURL);
  await expect(page.getByRole('heading', { name: roomName, exact: true })).toBeVisible();
  await clickButton(page, 'Notebook');
  await expect(personalNotes).toHaveValue(note);
  await openFrame(page, 'Game');
  await expect(menu.getByRole('link', { name: 'Open this room in the field guide' })).toHaveAttribute('href', new RegExp(`#atlas/${room}$`));
  await closeFrame(page);
  await expect(personalNotes).toBeVisible();
  await expect(personalNotes).toHaveValue(note);
  expect(saveWrites).toEqual([]);
});
