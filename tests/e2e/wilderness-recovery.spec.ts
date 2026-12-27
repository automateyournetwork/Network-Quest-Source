// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { tabTo } from './support/adventure-controls';
import { serveReferenceRooms, type ReferenceRoom as Room } from './support/wilderness/reference-rooms';

type Host = Awaited<ReturnType<typeof serveReferenceRooms>>;

const test = base.extend<{}, { rooms: Host }>({
  rooms: [async ({}, use) => {
    const host = await serveReferenceRooms();
    try { await use(host); } finally { await host.close(); }
  }, { scope: 'worker' }],
  page: async ({ page, rooms }, use) => {
    const errors: string[] = [];
    const origin = new URL(rooms.url('W05')).origin;
    await page.context().route('**/*', route => {
      const req = route.request();
      if (new URL(req.url()).origin === origin && req.method() === 'GET') return route.continue();
      errors.push(req.method() + ' ' + req.url());
      return route.abort();
    });
    page.on('pageerror', error => errors.push(error.message));
    await use(page);
    expect(errors).toEqual([]);
  },
});

// Expected sequences are from the independent T008, T012 and T023 decks. The guest
// never receives the deck, an injected trial, or an answer through a test API.
function loadDeck(deck: string) {
  type Event = { type: string; atMs: number; frame?: string; frameHex?: string };
  type Case = { id: string; expected: { events: Event[] } };
  const data: { cases: Case[]; evidence: { frames: Record<string, { frameHex: string }> } } =
    JSON.parse(readFileSync('tests/fixtures/spec007/' + deck + '/cases.json', 'utf8'));
  return {
    events: (id: string) => data.cases.find(row => row.id === id)!.expected.events,
    frame: (id: string) => data.evidence.frames[id]!.frameHex,
  };
}
// The packet console uses the detailed warm-cache vocabulary (T008), including
// separate FCS, TTL/checksum and frame build steps. No W01 Seal intervention at R5.
const packet = loadDeck('T012').events('NW05.protocols');
const transit = loadDeck('T008').events('NW01.warm');
const routing = transit.slice(transit.findIndex(e => e.type === 'physical.received'), transit.findIndex(e => e.type === 'ethernet.sent') + 1)
  .filter(event => event.type !== 'seal.refused')
  .map(event => ({ ...event, atMs: packet.find(row => row.type === 'link.received')!.atMs }));
const dock = loadDeck('T023');
const lanterns = dock.events('NW21.seal.sameGroup');

function controls(page: Page, room: Room) {
  const hall = room === 'W05';
  const dialog = page.locator('dialog[open]');
  const station = page.locator(hall ? 'button[data-station=rib]' : 'button[data-place=dock]');
  const stage = page.locator(hall ? '.nq-hall-render' : '.w21-room');
  const layers = stage.locator('img[data-layer]');
  const mode = hall ? 'data-mode' : 'data-art';
  const key = (k: string) => page.keyboard.press(k);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  async function capture(name: string) {
    const directory = process.env['NQ_RECOVERY_VIEWS'];
    if (directory && test.info().project.name === 'chromium-wilderness') {
      await page.screenshot({ path: directory + '/' + room + '-' + name + '.png' });
    }
  }
  async function press(control: Locator | string) {
    const target = typeof control === 'string' ? button(control) : control;
    await tabTo(page, target);
    await key('Enter');
  }
  async function escape(opener = station) {
    await key('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  }
  async function ready(painted = true) {
    await expect(stage).toHaveAttribute(mode, 'ready');
    await expect(stage.locator('canvas')).toBeVisible();
    await expect(layers).toHaveCount(hall ? 5 : 4);
    if (painted) await layers.evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())));
  }
  async function fallback() {
    await expect(stage).toHaveAttribute(mode, 'fallback');
    await expect(page.locator('canvas, .w21-contact, img[data-layer]')).toHaveCount(0);
    await expect(page.locator('.nq-map-room-state, .w21-loading')).toContainText('3D unavailable');
  }
  async function retry() {
    await press(hall ? 'Retry the 3D Hall' : 'Retry 3D');
    await expect(station).toBeFocused(); // last stop reached with Walk
  }
  async function loss() {
    await stage.locator('canvas').evaluate(element => {
      const ext = (element as HTMLCanvasElement).getContext('webgl2')?.getExtension('WEBGL_lose_context');
      if (!ext) throw Error('Cannot exercise WebGL context loss on this browser');
      ext.loseContext();
    });
    await fallback();
  }
  async function text() {
    await press('Sound and reading');
    await press('Text scene');
    await expect(button('Text scene')).toBeFocused();
    await escape(button('Sound and reading'));
    await expect(page.getByRole('table', { name: 'Station guide' }).locator('tbody button')).toHaveCount(hall ? 5 : 7);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(station).toHaveAccessibleDescription(/Here/);
  }

  async function openTrial() {
    await tabTo(page, station); // Sound and reading returns focus outside the game shortcut area.
    await key('u');
    await press(station);
    if (hall) await press(dialog.locator('[data-station-id=protocols]'));
  }
  async function pick(name: string, value: string) {
    if (hall) {
      const group = dialog.locator('input[name="' + name + '"]');
      const option = dialog.locator('input[name="' + name + '"][value="' + value + '"]');
      await tabTo(page, group.first());
      for (let i = 1, count = await group.count(); i < count && !await option.evaluate(el => document.activeElement === el); i++) {
        await key('ArrowRight');
      }
      await expect(option).toBeFocused();
      await key('Space');
      await expect(option).toBeChecked();
    } else {
      const select = dialog.locator('select[name="' + name + '"]');
      await tabTo(page, select);
      await page.keyboard.type((await select.locator('option[value="' + value + '"]').textContent())!);
      await expect(select).toHaveValue(value);
    }
  }
  const draft = dialog.locator(hall ? 'input[name=route]:checked' : 'select[name=other]');
  const choice = hall ? 'd24' : 'fan';
  async function start() {
    await key('w');
    await press(station);
    await openTrial();
    if (hall) await press('Change offers and inspect');
    else {
      await expect(dialog.locator('dt').filter({ hasText: /^IPv4$/ })).toBeVisible();
      await expect(dialog.locator('dt').filter({ hasText: /^IPv6$/ })).toBeVisible();
    }
    await pick(hall ? 'route' : 'other', choice);
    await expect(draft).toBeFocused();
  }
  async function submit() {
    await expect(draft).toHaveValue(choice);
    if (hall) {
      await pick('reason', 'lower-distance-same-prefix');
      await pick('adjacency', 'a26');
      await press('Predict and send');
      await expect(dialog.locator('.nq-motion-detail')).toBeAttached();
      await expect(dialog.locator('[data-outcome=accepted]')).toContainText('Local sends only. No reply observed.');
      await press('Inspect sent packets');
      await press('Replay');
    } else {
      for (const [name, value] of Object.entries({
        seal: 'IPv4-ARP-broadcast', nadia: 'IPv6-NS', group: 'ff02::1:ffcd:1234', mac: '33:33:ff:cd:12:34',
        reply: 'unicast-NA', address: 'autonomous-prefix-after-DAD', dhcpv6: 'other', defaultSource: 'RA',
      })) await pick(name, value);
      await press('Test prediction');
    }
  }

  async function stepThrough(interrupt: () => Promise<void>) {
    const events = hall ? routing : lanterns;
    expect(events).toHaveLength(hall ? 16 : 21);
    const next = button(hall ? 'Next' : 'Next observation');
    const status = dialog.locator(hall ? '.nq-log-reading' : '.w21-sheet > [role=status]');
    for (const [index, event] of events.entries()) {
      if (index) await key('Space');
      else await tabTo(page, next);
      await expect(status).toContainText((index + 1) + ' of ' + events.length + ' ·');
      const entry = dialog.locator(hall ? '[data-event]:has(.nq-log-reading)' : '.w21-sheet > .w21-actions + div > [data-event]');
      await expect(entry).toHaveAttribute('data-event', event.type);
      await expect(hall ? status : entry.locator('h3').first()).toContainText(event.atMs + ' ms');
      if (!hall && event.type === 'frame.observed') {
        const frame = entry.locator('details[open][data-frame]');
        await expect(frame).toHaveAttribute('data-frame', event.frame!);
        await expect(frame.locator(':scope > details > code').last()).toHaveText(dock.frame(event.frame!));
      }
      if (event.type === 'fib.selected' || event.frame === 'ns.lookup') {
        if (!hall) await expect(entry.locator('.nq-motion-detail')).toBeAttached();
        await expect(next).toBeFocused();
        const before = await dialog.textContent();
        await interrupt();
        await expect(next).toBeFocused();
        expect(await dialog.textContent()).toBe(before);
        if (!hall) await expect(page.locator('[data-joined]')).toHaveCount(0);
      }
    }
    if (hall) {
      await press(dialog.locator('.nq-log-inspection summary').filter({ hasText: /^Ethernet frame$/ }));
      const frame = dialog.getByRole('table', { name: 'Outgoing Ethernet frame · Gi0/3' });
      await expect(frame).toBeVisible();
      const fields = await frame.locator('tbody td:last-child').allTextContents();
      expect(fields.join('').replace(/[:\s]/g, '')).toBe(packet.find(event => event.type === 'frame.sent')!.frameHex);
      await expect(dialog.locator('.nq-log-inspection')).toContainText('203.0.113.26');
    } else {
      await expect(status).toContainText('O21 · Compare Neighbours unlocked');
      await expect(dialog.locator('[data-event="friends.joined"]:visible [data-field=objective]')).toHaveText('O21');
      await expect(dialog).not.toContainText('spec007:');
      await expect(dialog).toContainText('Delivery beyond the link is still unverified.');
      await expect(page.locator('[data-joined=true]')).toHaveCount(1);
    }
    const final = await dialog.textContent();
    await press('Replay');
    await expect(status).toContainText('1 of ' + events.length + ' ·');
    await press(hall ? 'Skip to last' : 'Skip to verdict');
    expect(await dialog.textContent()).toBe(final);
    await escape();
    return async () => {
      if (hall) {
        await openTrial();
        await expect(dialog.locator('.nq-hall-outcomes li p').filter({ hasText: 'R5 sent' })).toHaveCount(1);
        await press('Inspect sent packets');
      } else {
        await press('Notebook');
        await expect(dialog.locator('.w21-actions button')).toHaveCount(1);
        await press('Teach the Seal · Trial 1 · Step ' + events.length);
      }
      expect(await dialog.textContent()).toBe(final);
      await escape(hall ? station : button('Notebook'));
    };
  }
  return { ready, fallback, loss, retry, key, dialog, button, press, escape, station, layers, text, start, choice, capture,
    draft, submit, openTrial, stepThrough };
}

for (const room of ['W05', 'W21'] as const) {
  test.describe(room + ' · integrated guest recovery', () => {
    test.describe.configure({ timeout: 60_000 });
    const hall = room === 'W05';
    const intro = hall ? 'order' : 'joined-place';
    const portrait = hall ? 'professor-ribbit' : 'arp-seal';

    test('a lost WebGL context preserves the draft, live trace and recorded evidence', async ({ page, rooms }) => {
      const ui = controls(page, room);
      await page.goto(rooms.url(room));
      await ui.ready();
      await ui.start();
      await ui.loss();
      await expect(ui.draft).toBeFocused();
      await expect(ui.draft).toHaveValue(ui.choice);
      await ui.escape();

      // A second failure on Retry must still leave an actionable station.
      const model = '**/assets/spec007/rooms/' + room + '/room.glb';
      await page.route(model, route => route.fulfill({ status: 404 }), { times: 1 });
      const failed = page.waitForResponse(response => response.url().endsWith('/room.glb') && response.status() === 404);
      await ui.retry();
      await failed;
      await ui.fallback();
      await ui.capture('fallback');
      await ui.openTrial();
      await expect(ui.draft).toHaveValue(ui.choice);
      await ui.escape();
      await ui.retry();
      await ui.ready();
      await ui.openTrial();
      await ui.submit();
      const reopen = await ui.stepThrough(ui.loss);
      await ui.text();
      await reopen();
      await ui.press('Picture scene');
      await ui.ready();
      await reopen();
    });

    test('delayed missing layers and portraits preserve text, voice retry and keyboard stepping', async ({ page, rooms }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const ui = controls(page, room);
      const paths = new Set<string>();
      const layers = '**/assets/spec007/images/layers/' + room + '-*.webp';
      let release!: () => void;
      const hold = new Promise<void>(resolve => { release = resolve; });
      await page.route(layers, async route => {
        paths.add(route.request().url().split('/').pop()!);
        await hold;
        await route.fulfill({ status: 404 });
      });
      try {
        await page.goto(rooms.url(room), { waitUntil: 'domcontentloaded' });
        await ui.ready(false);
        await ui.start();
        await ui.submit();
        const reopen = await ui.stepThrough(async () => {
          expect([...paths].sort()).toEqual(['distance', 'middle', 'near'].map(level => room + '-' + level + '.webp'));
          release();
          await expect(ui.layers).toHaveCount(0);
          await expect(page.locator('.nq-guest-stage canvas')).toBeVisible();
        });
        await page.unroute(layers);
        await ui.capture('no-layers');

        await page.route('**/images/portraits/*.webp', route => route.fulfill({ status: 404 }));
        const failed = page.waitForResponse(r => r.url().endsWith('/' + portrait + '.webp') && r.status() === 404);
        await ui.key('t');
        await ui.press(ui.station);
        await failed;
        await expect(ui.dialog.locator('img')).toHaveCount(0);
        await expect(ui.dialog.locator('h2')).toBeFocused();
        const caption = ui.dialog.locator(hall ? '#nq-hall-caption' : '#w21-talk-caption');
        await expect(caption).toContainText(hall ? 'Three maps claim' : 'Two replies in the book');
        const words = await caption.innerText();
        await ui.press('Play voice');
        await expect(ui.dialog.getByRole('status')).toContainText('Voice unavailable');
        await expect(ui.button('Play voice')).toBeFocused();
        await page.evaluate(() => window.referenceRoom.prepareAudio());
        await ui.press('Play voice');
        await expect(page.locator('[data-clip="spec007:VOICE-' + room + '-' + intro + '"]')).toHaveAttribute('data-state', 'playing');
        await expect(caption).toHaveText(words);
        await ui.press('Stop voice');
        await ui.press(ui.dialog.locator(hall ? '.nq-hall-questions button' : '.w21-topics button').first());
        await expect(ui.dialog.locator('h3')).toBeFocused();
        await expect(caption).toContainText(hall ? 'a route has been installed' : 'request stays on this link');
        await expect(ui.dialog.locator('img')).toHaveCount(0);
        if (!hall) await ui.press('Next line');
        const second = hall ? 'lady-ada' : 'nadia-the-narwhal';
        const absent = page.waitForResponse(r => r.url().endsWith('/' + second + '.webp') && r.status() === 404);
        await ui.press('Next line');
        await absent;
        await expect(ui.dialog.locator('img')).toHaveCount(0);
        await expect(ui.dialog.locator('h3')).toBeFocused();
        await expect(caption).toContainText(hall ? 'exactly the same prefix' : 'reach neighbour N directly');
        await ui.capture('no-portrait');
        await ui.escape();
        await page.unroute('**/images/portraits/*.webp');
        await ui.text();
        await reopen();
        await ui.press('Picture scene');
        await ui.ready();
        await ui.key('t');
        await ui.press(ui.station);
        await expect(caption).toHaveText(words);
        await ui.dialog.locator('img').evaluate(img => (img as HTMLImageElement).decode());
        await ui.escape();
        await reopen();
      } finally { release(); }
    });
  });
}
