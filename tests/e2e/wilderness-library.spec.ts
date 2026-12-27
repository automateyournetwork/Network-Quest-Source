// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T224 · GUIDE-01–08. Read each room against the playable graph, not
// against the book's own index. Use ordinary controls in the guest journeys.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { deserialize } from 'node:v8';
import { createServer, type Server } from 'node:http';
import { buildGuestGrant, game as guestGame } from './support/wilderness/game';
import { outcomeControls } from './support/outcome-journey';
import { cityControls, jobs } from './support/iron-city-endings';
import { closeFrame, type Activate } from './support/adventure-controls';

test.describe.configure({ mode: 'default', timeout: 180_000 });
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', trace: 'off', video: 'off' });

const root = resolve(process.env['NQ_T224_ROOT'] ?? '.');
const from = (name: string) => readFileSync(resolve(root, name));
const sha = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');
const base = new URL(guestGame).pathname;
let game: string, papers: string, downloads: Server;
const volumes = [
  { name: 'Underworld', key: 'underworld', prefix: 'R', path: 'manual/', text: 'guides/network-quest-faq.txt',
    sheets: ['guides/titans-field-sheet.pdf'], source: 'content/spec001/world.json', edges: 14 },
  { name: 'Iron City', key: 'iron-city', prefix: 'C', path: 'manual/iron-city/', text: 'guides/iron-city-faq.txt',
    sheets: ['guides/combined/iron-city-field-sheet.pdf'], source: 'content/spec002/world.json', edges: 14 },
  { name: 'Endless Wilderness', key: 'wilderness', prefix: 'W', path: 'manual/wilderness/', text: 'guides/wilderness/faq.txt',
    sheets: ['guides/wilderness/route-ticket.pdf', 'guides/wilderness/worksheets.pdf'], source: 'content/spec007/map.json', edges: 29 },
] as const;
type Volume = typeof volumes[number];
type Road = { from: string; to: string };
type World = {
  rooms: { id: string; name: string }[];
  walkEdges?: Road[];
  edges?: Road[];
  gates?: { to: string; requires: string[] }[];
  door?: Road;
};
const worlds = volumes.map(v => JSON.parse(from(v.source).toString()) as World);
const rooms = worlds.flatMap(world => world.rooms);
const stops = new Map(rooms.map(room => [room.id.slice(-3), room.name]));
const directions = worlds.flatMap(w => [...(w.walkEdges ?? w.edges ?? []), ...(w.door ? [w.door] : [])]);
const volume = (code: string) => volumes.find(v => v.prefix === code[0])!;
const lookup = (code: string) => {
  // I uses paired chapters through R10. II and III have separate room codes.
  const n = Number(code.slice(1));
  if (code.startsWith('R')) {
    const start = String(n <= 10 && !(n % 2) ? n - 1 : n).padStart(2, '0');
    return '[W' + start + '] R' + start;
  }
  return '[' + (code.startsWith('C') ? 'IC' : 'EW') + code.slice(1) + '] ' + code;
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const press = (page: Page, name: string) => button(page, name).press('Enter');
const escape = (page: Page) => page.keyboard.press('Escape');
const url = (code: string) => game + volume(code).path + '#atlas/' + code;
const card = (shelf: Locator, book: Volume) => shelf.locator('section[data-volume="' + book.key + '"]');

let bundle: Awaited<ReturnType<typeof buildGuestGrant>>;
let faults: string[], service: string[];
test.beforeAll(async () => {
  const shared = process.env['NQ_ONE_LETTER_BUILD'];
  bundle = shared ? deserialize(readFileSync(shared)) : await buildGuestGrant();
  const files = [...bundle].map(([key, content]) => [key, sha(content)] as const)
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  console.log('EW-T224 guest files', files.length, sha(JSON.stringify(files)));
  // Native downloads can bypass a browser's route intercept. Serve only the
  // seven registered paper/text URLs on a loopback port with real HTTP.
  const documents = new Map(volumes.flatMap(book => [book.text, ...book.sheets]).map(file => [base + file, file]));
  downloads = createServer((request, response) => {
    const file = documents.get(request.url ?? '');
    if (!file || request.method !== 'GET' || request.headers.host !== new URL(papers).host) {
      faults.push('unexpected file request');
      response.writeHead(404).end();
      return;
    }
    const bytes = from('public/' + file);
    response.writeHead(200, { 'Content-Type': file.endsWith('.pdf') ? 'application/pdf' : 'text/plain; charset=utf-8',
      'Content-Length': bytes.length, 'Cache-Control': 'no-store' }).end(bytes);
  });
  await new Promise<void>((ready, fail) => downloads.once('error', fail).listen(0, '127.0.0.1', ready));
  const local = downloads.address();
  if (!local || typeof local === 'string') throw Error('No isolated download port');
  papers = 'http://127.0.0.1:' + local.port + base;
});

test.afterAll(async () => {
  if (!downloads?.listening) return;
  downloads.closeAllConnections();
  await new Promise<void>(done => downloads.close(() => done()));
});

test.beforeEach(async ({ context, page, browser, browserName }, info) => {
  // The account client starts only on HTTPS. Use the fully intercepted
  // guest origin for play, and real loopback HTTP for native downloads.
  game = info.tags.includes('@journey') ? guestGame : papers;
  info.annotations.push({ type: 'engine', description: browserName + ' ' + browser.version() });
  page.setDefaultTimeout(10_000);
  faults = [];
  service = [];
  context.on('weberror', event => faults.push(event.error().message));
  // Cover new tabs and PDF viewers as well as the game. Nothing escapes to
  // the network, and any write attempt fails even if the UI tolerates it.
  await context.route('**/*', async route => {
    const request = route.request(), address = new URL(request.url());
    const block = () => { faults.push(request.method() + ' ' + address.pathname); return route.abort(); };
    if (!address.href.startsWith(game) || request.method() !== 'GET') return block();
    const path = address.pathname.slice(base.length);
    const name = !path || path.endsWith('/') ? path + 'index.html' : path;
    if (name === 'earned.json' || name.startsWith('api/')) {
      service.push(name);
      if (name === 'earned.json') {
        const example = address.searchParams.get('example');
        const headers = { 'Test-Preview': 'no', 'Test-Level-Three': 'yes' };
        if (!example) return route.fulfill({ status: 204, headers });
        if (example !== 'hearing') return block();
        return route.fulfill({ headers, contentType: 'application/json',
          body: from('specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json') });
      }
      if (name === 'api/v1/session') return route.fulfill({ json: { state: 'guest', csrfToken: 's'.repeat(43) },
        headers: { 'Cache-Control': 'no-store' } });
      return block();
    }
    if (game === papers && (name.endsWith('.txt') || name.endsWith('.pdf'))) return route.continue();
    const body = bundle.get(name);
    if (body !== undefined) {
      const contentType = name.endsWith('.html') ? 'text/html;charset=utf-8' : name.endsWith('.css') ? 'text/css'
        : name.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript';
      return route.fulfill({ body: typeof body === 'string' ? body : Buffer.from(body), contentType });
    }
    const dir = resolve(root, 'public'), file = resolve(dir, name);
    if (!/^(assets|guides|credits)\//.test(name) || relative(dir, file).startsWith('..') || !existsSync(file)) return block();
    return route.fulfill({ path: file });
  });
});
test.afterEach(() => { expect(faults, 'writes, out-of-base requests, missing assets or runtime errors').toEqual([]); });

async function plate(page: Page, code: string) {
  await expect(page).toHaveURL(url(code));
  await expect(page.locator('.atlas-room-name')).toHaveText(stops.get(code)!);
  const art = page.locator(code.startsWith('W') ? '.trail-plate img' : 'img.atlas-plate');
  await expect(art).toHaveAttribute('src', new RegExp('/' + code + (code.startsWith('R') ? '' : '-plate') + '[.]webp$'));
  await art.scrollIntoViewIfNeeded();
  await art.evaluate(async (image: HTMLImageElement) => image.decode());
  await expect(art).toHaveAttribute('alt', /\S/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

function printedMap(faq: string, book: Volume, world: World) {
  const map = faq.split(/^\[(?:MAP|ROADS)\]/m)[1]!.split(/^\[/m)[0]!;
  if (book.prefix === 'W') {
    const rows = [...map.matchAll(/\b(W\d\d) +(W\d\d(?:, W\d\d)*)/g)];
    expect(rows).toHaveLength(world.rooms.length);
    const table = new Map(rows.map(([, key, list]) => [key, list!.split(', ').sort()]));
    for (const { id } of world.rooms) {
      const links = world.edges!.flatMap(({ from, to }) =>
        id === from ? [to.slice(-3)] : id === to ? [from.slice(-3)] : []);
      expect(table.get(id.slice(-3)), id + ' printed roads').toEqual(links.sort());
    }
    expect(world.gates).toHaveLength(4);
    for (const { to, requires } of world.gates!) {
      const proofs = requires.map(id => id.slice(-3));
      expect(map.replace(/\s+/g, ' ')).toContain(proofs.join(' and ') +
        (proofs.length === 1 ? ' for ' : ' together open ') + to.slice(-3));
    }
    return;
  }
  const edge = (a: string, b: string) => [a, b].sort().join('–');
  const rows = map.split('\n').filter(line => book.prefix === 'R' ? /^\s*(?:\+-- R|R\d\d )/.test(line) : /-- C\d\d/.test(line));
  const printed = rows.flatMap(line => {
    const stops = line.match(/[RC]\d\d/g)!;
    if (line.includes('+--')) stops.unshift('R02'); // branches on the Workshop's vertical line
    return stops.slice(1).map((to, i) => edge(stops[i]!, to));
  });
  const expected = [...world.walkEdges!, ...(world.door ? [world.door] : [])];
  expect(printed.sort()).toEqual(expected.map(r => edge(r.from.slice(-3), r.to.slice(-3))).sort());
}

for (const [index, book] of volumes.entries()) {
  test(book.name + ' · every Atlas bookmark, room plate, passage and FAQ jump', async ({ page }) => {
    const world = worlds[index]!;
    expect(world.rooms).toHaveLength(index === 2 ? 24 : 12);
    expect(world.walkEdges ?? world.edges).toHaveLength(book.edges);
    const response = await page.goto(game + book.text);
    expect(response?.status()).toBe(200);
    const faq = await response!.text();
    expect(sha(faq)).toBe(sha(from('public/' + book.text)));
    expect(faq).toMatch(/^[\x20-\x7e\n]+\n$/);
    const lines = faq.split('\n');
    expect(Math.max(...lines.map(line => line.length))).toBeLessThanOrEqual(77);
    const markers = lines.filter(line => /^\[[^\]]+\]/.test(line));
    expect(new Set(markers.map(line => line.split(']')[0]!.toLowerCase())).size).toBe(markers.length);
    printedMap(faq, book, world);
    for (const room of world.rooms) {
      const code = room.id.slice(-3);
      await test.step(code + ' · ' + room.name, async () => {
        const heading = lines.filter(line => line.startsWith(lookup(code)));
        expect(heading).toHaveLength(1);
        expect(heading[0]).toContain(code);
        if (book.prefix !== 'R') expect(normalize(heading[0]!)).toEqual(normalize(lookup(code) + ' ' + room.name));
        await page.goto(url(code));
        await plate(page, code);
        const connected = directions.flatMap(edge => edge.from === room.id ? [edge.to.slice(-3)]
          : edge.to === room.id ? [edge.from.slice(-3)] : []);
        if (book.prefix === 'R') {
          const links = page.locator('.atlas-exits button.atlas-link');
          expect((await links.allTextContents()).sort()).toEqual(
            connected.filter(id => id.startsWith('R')).map(id => stops.get(id)!).sort());
          if (code === 'R12') await expect(page.locator('a.atlas-link[href$="#atlas/C01"]')).toHaveCount(1);
        } else {
          const nav = page.locator(book.prefix === 'W' ? 'nav[aria-label^="Roads from "]' : 'nav.atlas-exits');
          const links = await nav.getByRole('link').evaluateAll(els => els.map(el => (el as HTMLAnchorElement).href));
          expect(links.sort()).toEqual(connected.map(url).sort());
          await expect(page.locator('body')).toContainText('Find ' + lookup(code));
          if (code === 'W24') await expect(nav).toContainText('Future boundary');
        }
      });
    }
    expect(service, 'reading the standalone atlas never needs an account').toEqual([]);
  });
}

const names = ['Walk', 'Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party', 'Scene', 'Evidence'];
const roomLink = 'Open this room in the field guide';
const keysLink = 'Walk, Look, Talk & Use';
const link = (scope: Locator, name: string) => scope.getByRole('link', { name, exact: true });
const normalize = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');

function readingList(book: Volume, code = book.prefix + '01') {
  return [book.path, book.path + '#atlas/' + code, book.path + '#controls', book.path + (book.prefix === 'R' ? '#access' : '#saving'),
    ...book.sheets, book.text].map(path => base + path);
}

async function checkShelf(shelf: Locator, here?: string) {
  for (const book of volumes) {
    const active = here?.startsWith(book.prefix) ?? false;
    const code = active ? here! : book.prefix + '01';
    const section = card(shelf, book);
    await expect(section.locator('strong')).toHaveText(lookup(code));
    const links = await section.locator('a').evaluateAll(items => items.map(item => [item.getAttribute('href'), item.getAttribute('target'), item.getAttribute('rel')]));
    expect(links.map(row => row[0])).toEqual(expect.arrayContaining(readingList(book, code)));
    expect(links.every(row => row[1] === '_blank' && row[2]?.includes('noopener'))).toBe(true);
    if (active) await expect(link(section, roomLink)).toBeVisible();
  }
}

async function pop(page: Page, trigger: Locator, path: string, inspect: (tab: Page) => Promise<void>) {
  const start = await page.evaluate(() => [location.href, history.length]);
  const reads = [...service];
  const [tab] = await Promise.all([page.waitForEvent('popup'), trigger.press('Enter')]);
  try {
    await expect(tab).toHaveURL(game + path);
    expect(await tab.evaluate(() => window.opener === null)).toBe(true);
    await inspect(tab);
  } finally {
    await tab.close();
    await page.bringToFront();
  }
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => [location.href, history.length])).toEqual(start);
  expect(service, 'No requests for the player or session during a pop-out').toEqual(reads);
}

for (const book of volumes) {
  test(book.name + ' · title, shared keys, text downloads and printable field sheets', async ({ page, context }) => {
    await page.goto(game);
    const shelf = page.getByRole('navigation', { name: 'Guide links' });
    await expect(button(page, 'New Adventure')).toBeVisible();
    await checkShelf(shelf);
    const section = card(shelf, book);
    const initial = [...service];
    expect(initial).toEqual(['earned.json']);
    await pop(page, link(section, keysLink), book.path + '#controls', async reader => {
      await reader.setViewportSize({ width: 390, height: 844 });
      await reader.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await expect(reader.getByText(/^(Walk|Look|Talk|Use) · [WLTU]$/).filter({ visible: true }))
        .toHaveText(['Walk · W', 'Look · L', 'Talk · T', 'Use · U']);
      const chapter = normalize(await reader.locator('.chapter-sheet:visible').first().innerText());
      for (const word of [...names, 'Guides', 'Read', 'Return to title', 'Resume Level ' + (volumes.indexOf(book) + 1)]) {
        expect(chapter, book.name + ' control ' + word).toMatch(new RegExp('\\b' + word + '\\b', 'i'));
      }
      expect(await reader.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      // The Wilderness edition puts account recovery in Access & saving.
      if (book.prefix === 'W') await reader.goto(game + book.path + '#saving');
      const journey = normalize(await reader.locator('.chapter-sheet:visible').first().innerText());
      expect(journey).toContain('update account save');
      const walkthrough = normalize(from('public/' + book.text).toString());
      for (const word of [...names, 'Guides', 'Read', 'Return to title', 'Resume Level 1', 'Resume Level 2', 'Resume Level 3',
        'Update account save', 'R12', 'C01', 'C12', 'Outer Postern']) {
        expect(walkthrough, book.name + ' FAQ ' + word).toMatch(new RegExp('\\b' + word + '\\b', 'i'));
      }
    });
    await pop(page, section.locator('a[href="' + base + book.path + '"]'), book.path, async reader => {
      const save = reader.getByRole('link', { name: 'Download .txt', exact: true });
      const [download] = await Promise.all([reader.waitForEvent('download'), save.press('Enter')]);
      expect(download.suggestedFilename()).toBe(book.text.split('/').at(-1));
      const path = await download.path();
      expect(path).toBeTruthy();
      expect(sha(readFileSync(path!))).toEqual(sha(from('public/' + book.text)));
    });
    for (const sheet of book.sheets) {
      const anchor = section.locator('a[href="' + base + sheet + '"]');
      const [result] = await Promise.all([
        context.waitForEvent('response', response => response.url() === game + sheet && response.request().isNavigationRequest()),
        anchor.press('Enter'),
      ]);
      expect(result.ok()).toBe(true);
      expect(result.headers()['content-type']).toContain('application/pdf');
      // The browser can hand a PDF to a viewer. Request the same resource
      // in this isolated context to check all bytes, independent of viewer.
      const digest = await page.evaluate(async src => {
        const data = await (await fetch(src)).arrayBuffer();
        const hash = await crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
      }, game + sheet);
      expect(digest).toEqual(sha(from('public/' + sheet)));
      for (const child of context.pages()) if (child !== page) await child.close();
      await page.bringToFront();
      await expect(anchor).toBeFocused();
    }
    expect(service).toEqual(initial);
    await expect(page).toHaveURL(game);
  });
}

test('the two doors turn both ways in the books, keeping history and deep links', async ({ page }) => {
  for (const [source, target] of [['R12', 'C01'], ['C12', 'W01']] as const) {
    await page.goto(url(source));
    await plate(page, source);
    const door = (code: string) => page.locator('a[href$="#atlas/' + code + '"]:visible').first();
    await door(target).press('Enter');
    await plate(page, target);
    await page.goBack();
    await plate(page, source);
    await page.goForward();
    await plate(page, target);
    await page.reload();
    await plate(page, target);
    await door(source).press('Enter');
    await plate(page, source);
  }
  expect(service).toEqual([]);
});

const activate: Activate = async control => control.press(await control.getAttribute('type') === 'checkbox' ? 'Space' : 'Enter');
const roomCode = (name: string) => {
  const id = rooms.find(r => r.name === name)?.id.slice(-3);
  if (!id) throw Error('Room absent from the playable map: ' + name);
  return id;
};
const currentShelf = (page: Page) => page.locator('nav.nq-guide-links:visible');
const onMap = (page: Page, code: string) => expect(page.locator('.nq-guest-stage')).toHaveAttribute('data-room', code);

// A heading can fit its panel while the room badge forces a word onto
// several lines. Measure each printed word, independent of the line breaks.
for (const [code, entry] of Object.entries({
  R01: ['New Adventure'],
  C01: ['Start Level 2 · Iron City', 'Begin at Threshold Customs'],
  W01: ['Start Level 3 · The Endless Wilderness', 'Begin at the Outer Postern'],
})) {
  test(code + ' · keep guide headings legible at double text', { tag: '@journey' }, async ({ page }) => {
    await page.goto(game);
    for (const step of entry) await press(page, step);
    await expect(button(page, 'Walk')).toBeVisible();
    await press(page, 'Sound and reading');
    const size = page.getByRole('slider', { name: 'Text size', exact: true });
    await size.press('End');
    await expect(size).toHaveValue('2');
    await escape(page);
    await press(page, 'Guides');
    const shelf = currentShelf(page);
    const heading = card(shelf, volume(code)).locator('h3');
    await expect(heading).toContainText(volume(code).name);
    await expect(heading.locator('span')).toHaveText(code);
    await shelf.locator('summary').press('Enter');
    const headings = shelf.getByRole('heading');
    await expect(headings).toHaveCount(3);
    for (const [width, height] of [[320, 640], [390, 844], [1280, 720]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(w => innerWidth === w, width);
      const split = await headings.evaluateAll(titles => titles.flatMap(title => {
        const text = title.firstChild as Text;
        if (title.scrollWidth > title.clientWidth + 1) return ['overflow in ' + text.data];
        if (parseFloat(getComputedStyle(title).fontSize) < parseFloat(getComputedStyle(title.parentElement!).fontSize)) {
          return ['smaller than body text in ' + text.data];
        }
        const range = document.createRange();
        return [...text.data.matchAll(/[A-Za-z]+/g)].filter(word => {
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          return range.getClientRects().length > 1;
        }).map(word => word[0]);
      }));
      expect.soft(split, code + ' at ' + width).toEqual([]);
    }
    await escape(page);
    await expect(button(page, 'Guides')).toBeFocused();
    expect(service).toEqual(['earned.json', 'api/v1/session']);
  });
}

async function readHere(page: Page, code: string, menu: 'Game' | 'Guides', open: boolean) {
  const book = volume(code), opener = button(page, menu);
  await closeFrame(page, activate);
  const reads = [...service];
  const toolbar = page.locator('.nq-game-toolbar:visible');
  // Context actions such as Diagnostics and Maintenance record follow this rail.
  for (const [i, name] of names.entries()) await expect(toolbar.getByRole('button').nth(i)).toHaveAccessibleName(name);
  await opener.press('Enter');
  const shelf = currentShelf(page);
  await checkShelf(shelf, code);
  if (open) {
    const here = card(shelf, book);
    await pop(page, link(here, roomLink), book.path + '#atlas/' + code, reader => plate(reader, code));
    await shelf.locator('summary').press('Enter');
    for (const other of volumes.filter(v => v !== book)) {
      await expect(link(card(shelf, other), keysLink)).toBeVisible();
    }
    await shelf.locator('summary').press('Enter');
  }
  await escape(page);
  await expect(opener).toBeFocused();
  expect(service).toEqual(reads);
}

async function note(page: Page, code: 'R04' | 'C03' | 'W21') {
  const book = volume(code), draft = 'Compare my earlier reading with the return trip.\n' + code;
  const opener = button(page, 'Notebook');
  await opener.press('Enter');
  const bookPanel = page.getByRole('dialog', { name: /^(Field )?notebook$/i });
  const editor = bookPanel.getByRole('textbox', {
    name: code === 'W21' ? 'My field notes' : code === 'R04' ? 'Personal notes' : 'My hypothesis', exact: true,
  });
  await editor.fill(draft);
  await expect(editor).toHaveValue(draft);
  const guide = bookPanel.getByRole('button', { name: 'Guides', exact: true });
  const before = await bookPanel.innerText();
  await guide.press('Enter');
  const shelf = currentShelf(page);
  await checkShelf(shelf, code);
  const here = card(shelf, book);
  await pop(page, link(here, roomLink), book.path + '#atlas/' + code, reader => plate(reader, code));
  await pop(page, here.locator('a[href$=".txt"]'), book.text, async reader => {
    await expect(reader.locator('body')).toContainText(lookup(code));
    expect(sha(await reader.locator('body').textContent() ?? '')).toEqual(sha(from('public/' + book.text)));
  });
  await escape(page);
  await expect(guide).toBeFocused();
  await expect(editor).toHaveValue(draft);
  expect(await bookPanel.innerText()).toEqual(before);
  await escape(page);
  await expect(opener).toBeFocused();
}

function physical(page: Page) {
  return outcomeControls({ url: game, cookies: [], inspectSlot: async () => {
    throw Error('The guest library cannot read an account slot.');
  } }, page.context(), page, () => faults);
}

for (const branch of ['fiber', 'radio'] as const) {
  test('Underworld · follow the ' + branch + ' walkthrough and open its two room guides', { tag: '@journey' }, async ({ page }) => {
    const seen: string[] = [];
    const pair = branch === 'fiber' ? ['R05', 'R06'] : ['R07', 'R08'];
    const journey = physical(page);
    await journey.prepare(branch, false, {
      activate, write: (input, value) => input.fill(value),
      arrived: async name => {
        const code = roomCode(name);
        if (!pair.includes(code) || seen.includes(code)) return;
        await readHere(page, code, 'Guides', true);
        seen.push(code);
      },
    });
    expect(seen).toEqual(pair);
    expect(service).toEqual(['earned.json', 'api/v1/session']);
  });
}

test('one playable letter · exercise all three shelves on both sides of each crossing', { tag: '@journey' }, async ({ page }) => {
  test.setTimeout(600_000);
  const checked = new Set<string>();
  const visit = async (name: string) => {
    const code = roomCode(name);
    if (checked.has(code)) return;
    await test.step('From ' + code + ' ' + name, async () => {
      await readHere(page, code, 'Guides', true);
      if (['R01', 'R12', 'C01', 'C12', 'W01'].includes(code)) await readHere(page, code, 'Game', true);
      if (code === 'R04' || code === 'C03') await note(page, code);
      // Guides returns focus to the header. The City FAQ puts it back
      // on Use before U + a station number, inside the room's shortcuts.
      if (code.startsWith('C')) await press(page, 'Use');
      checked.add(code);
    });
  };
  const journey = physical(page);
  const city = cityControls({ page, click: journey.click }, visit);
  const charter = 'courier-escort', job = jobs[charter];
  const file = async (choice: string, verb: 'Confirm' | 'Sign') => {
    await press(page, 'Review ' + choice);
    await expect(button(page, 'Back to preparation')).toBeFocused();
    await press(page, verb + ' ' + choice);
  };
  await journey.prepare('copper', false, { activate, write: (input, value) => input.fill(value), arrived: visit });
  await journey.choosePlan('copper', 'permanent');
  await journey.execute();
  await journey.validate('permanent');
  await page.getByRole('dialog', { name: 'The Steady Light' }).getByRole('button', { name: 'Continue' }).press('Enter');
  await journey.room('The Iron Threshold');
  await city.cross();
  await expect(city.city).toContainText('Underworld handover · copper · E01');
  await press(page, 'Walk');
  await press(page, 'Walk to Bench instrument');
  await press(page, 'Talk');
  await press(page, 'Talk to Photon about Bench instrument');
  await expect(city.panel.locator('.speaking-tube')).toHaveAttribute('data-line', 'C01/arrival-slip');
  await city.close();
  await city.lessons(charter);
  await file(job.crew, 'Confirm');
  await city.commission(charter);
  await city.incident(charter, 'C3');
  await file(job.service, 'Sign');
  await press(page, 'Continue to the city debrief');
  await city.walk('Wilderness Postern');
  await city.use('5');
  await press(page, 'Send to the gateway');
  await expect(city.panel).toContainText('Gateway received locally; onward route unknown.');
  await press(page, 'File the handover');
  await city.close();
  await press(page, 'Check Wilderness routes');
  await press(page, 'Cross to the Outer Postern');
  await onMap(page, 'W01');
  await expect(page.locator('.nq-guest-stage')).toContainText('The Last Courier');
  await visit('The Outer Postern');
  await press(page, 'Walk');
  await press(page, 'Walk to ARP Seal');
  await press(page, 'Talk');
  await press(page, 'Talk to ARP Seal');
  await expect(page.locator('.nq-shell-status:visible')).toContainText('Gary checks the letter first.');
  await press(page, 'Game');
  await press(page, 'Walk or use the Atlas');
  await press(page, 'Return to C12 · Wilderness Postern');
  await city.view('Wilderness Postern');
  await expect(city.city.locator('.postern-address em')).toHaveText('Local receipt filed');
  await readHere(page, 'C12', 'Game', true);
  await city.walk('Hall of Echoes', 'Chain Ferry', 'Spanning Tree Canopy', 'Rooftop Aviary', 'Tagbridge',
    'District Dyers', 'Brass Address Exchange', 'Frame Foundry', 'Threshold Customs');
  await press(page, 'Walk back to the Iron Threshold');
  const textReturn = button(page, 'Return to the Iron Threshold in text mode');
  await expect.poll(async () => await city.city.isHidden() || await textReturn.isVisible(), { timeout: 15_000 }).toBe(true);
  if (await textReturn.isVisible()) await textReturn.press('Enter');
  await expect(page.getByRole('heading', { name: 'The Iron Threshold', exact: true })).toBeVisible();
  await readHere(page, 'R12', 'Guides', true);
  const expected = [...stops.keys()].filter(code => /^(R0[1-49]|R1[0-2]|C\d\d|W01)$/.test(code));
  expect([...checked].sort()).toEqual(expected.sort());
  expect(service).toEqual(['earned.json', 'api/v1/session']);
});

test('Wilderness · current-room links for all 24 discovered stops, including a draft and the final boundary', { tag: '@journey' }, async ({ page }) => {
  // This validated example already contains all 24 map entries. The test
  // never edits a save or marks a location discovered for the reader.
  await page.goto(game + '?example=hearing');
  await press(page, 'Resume Level 3 · The Endless Wilderness');
  await page.getByRole('button', { name: /^Resume at W24/ }).press('Enter');
  await onMap(page, 'W24');
  const expected = worlds[2]!.rooms.map(room => room.id.slice(-3));
  for (const code of expected) {
    await test.step(code, async () => {
      await press(page, 'Game');
      await press(page, 'Walk or use the Atlas');
      const places = page.getByRole('combobox', { name: 'Discovered rooms', exact: true });
      await places.selectOption('spec007:' + code);
      await press(page, 'Fast travel to ' + code);
      await onMap(page, code);
      await readHere(page, code, 'Guides', true);
      if (code === 'W09' || code === 'W24') await readHere(page, code, 'Game', true);
      if (code === 'W21') await note(page, code);
    });
  }
  expect(service).toEqual(['earned.json', 'api/v1/session']);
});
