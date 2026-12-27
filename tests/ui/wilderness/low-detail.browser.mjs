// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Run with Node from the repository root. Real controls, offline guest, no writes.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { chromium, firefox, expect } from '@playwright/test';
import { openGame } from '../../e2e/support/wilderness/game.ts';
import { tabTo } from '../../e2e/support/adventure-controls.ts';

const engine = process.argv[2];
assert(['chromium', 'firefox'].includes(engine));
mkdirSync('.local/oc-r', { recursive: true });
const out = mkdtempSync('.local/oc-r/' + engine + '-');
console.log(out);
const browser = await (engine === 'chromium'
  ? chromium.launch({ headless: true, args: ['--mute-audio', '--enable-gpu', '--use-angle=metal'] })
  : firefox.launch({ headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0' } }));
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true,
  reducedMotion: 'reduce', serviceWorkers: 'block' });
page.setDefaultTimeout(12_000);
const adventure = JSON.parse(readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json'));
const stage = page.locator('.nq-guest-stage');
const table = stage.getByRole('table', { name: 'Station guide' });
const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
const back = () => page.keyboard.press('Escape');
const shot = name => page.screenshot({ path: out + '/' + name + '.png' });
const scene = 'Scene', reading = 'Sound and reading', low = 'Low detail', text = 'Text scene';
const models = [], rows = [];
let fail = false;
const open = name => button(name).press('Enter');
async function activate(name, touch = false) {
  if (touch) return button(name).tap();
  await tabTo(page, button(name));
  await page.keyboard.press('Enter');
}
async function enter() {
  await open('Resume Level 3 · The Endless Wilderness');
  await open(/^Resume at W24/);
  await expect(stage).toHaveAttribute('data-room', 'W24');
}
async function travel(room) {
  await open(scene);
  await open('Walk or use the Atlas');
  await page.getByRole('combobox', { name: 'Discovered rooms' }).selectOption('spec007:' + room);
  await open('Fast travel to ' + room);
  await expect(stage).toHaveAttribute('data-room', room);
  await page.locator('.nq-region-card').waitFor({ state: 'detached' });
}
async function mode(room, expected) {
  if (expected === 'text') return expect(table).toBeVisible();
  const [selector, key] = room === 'W05' ? ['.nq-hall-render', 'mode'] :
    room === 'W21' ? ['.w21-room', 'art'] : ['[data-scenery]', 'scenery'];
  await expect(stage.locator(selector)).toHaveAttribute('data-' + key, expected, { timeout: 18_000 });
  await expect(stage.locator('canvas')).toHaveCount(expected === 'ready' ? 1 : 0);
  await expect(stage.getByText(/3D unavailable/)).toHaveCount(expected === 'fallback' ? 1 : 0);
  await expect(stage.getByRole('button', { name: /^Retry (the )?3D/ })).toHaveCount(expected === 'fallback' ? 1 : 0);
}
async function change(panel, choice, selected, touch = false) {
  await activate(panel, touch);
  const group = page.getByRole('group', { name: 'Wilderness view' });
  await expect(group).toHaveCount(1);
  if (panel === scene) {
    const road = button('Walk or use the Atlas');
    assert(await road.evaluate(node => !!(node.compareDocumentPosition(
      document.querySelector('[data-room-views]')) & Node.DOCUMENT_POSITION_FOLLOWING)));
  }
  await activate(choice, touch);
  if (!touch) await expect(button(choice)).toBeFocused();
  if (touch || (panel === scene && choice === low && !rows.length)) {
    await shot((touch ? 'narrow-' : 'entry-') + panel.split(' ')[0].toLowerCase());
  }
  // Read both the open and closed copy. Two live frames must never accumulate.
  for (const name of [low, text]) {
    const buttons = page.locator('.nq-room-views [aria-label="' + name + '"]');
    await expect(buttons).toHaveCount(2);
    assert.deepEqual(await buttons.evaluateAll(list => list.map(b => b.getAttribute('aria-pressed'))),
      [String(name === selected), String(name === selected)]);
  }
  await back();
  await expect(button(panel)).toBeFocused();
}
async function resize(width, height) {
  await page.setViewportSize({ width, height });
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}
async function scale(value) {
  await open(reading);
  await page.getByRole('slider', { name: 'Text size' }).fill(String(value));
  await back();
}
async function islands() {
  const pictures = await stage.locator('.w21-stage').evaluate(async node => {
    const style = getComputedStyle(node).backgroundImage;
    return Promise.all([...style.matchAll(/url\("([^"]+)"\)/g)].map(async ([, src]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return [img.currentSrc, img.naturalWidth, img.naturalHeight];
    }));
  });
  assert.deepEqual(pictures, ['middle', 'distance'].map(level =>
    [new URL('assets/spec007/images/layers/W21-' + level + '.webp', page.url()).href, 1440, 600]));
}
async function walk(room) {
  await mode(room, 'low');
  if (room === 'W21') await islands();
  await open('Walk');
  const target = stage.locator('.nq-guest-target:visible').first();
  const station = await target.getAttribute('aria-label');
  assert.match(station, /^Walk to /);
  await activate(station);
  await expect(button(station)).toHaveAttribute('aria-current', 'location');
  const line = await page.locator('.nq-shell-status:visible').innerText();
  await change(scene, text, text);
  await mode(room, 'text');
  await expect(table.locator('tr').filter({ has: button(station) })).toContainText('Here ·');
  await activate('Picture scene');
  await expect(button(station)).toBeFocused();
  await mode(room, 'low');
  assert.equal(await page.locator('.nq-shell-status:visible').innerText(), line);
  if (room === 'W21' || room === 'W05') {
    const [speaker, topic] = room === 'W05'
      ? ['Professor Ribbit · RIB', 'The case of the missing lunch']
      : ['Friendship dock', 'The Retirement of the ARP Seal'];
    await open('Talk');
    await activate('Talk to ' + speaker);
    await expect(page.getByRole('dialog', { name: topic })).toBeVisible();
    await back();
    await expect(button('Talk to ' + speaker)).toBeFocused();
  }
  if (room === 'W21') {
    await open('Use');
    const name = 'Use Listening shoal';
    const mld = page.locator('dialog[open] select[name=mld]');
    await activate(name);
    await mld.selectOption('no');
    await back();
    await change(reading, text, text);
    await change(scene, low, low);
    await activate(name);
    await expect(mld).toHaveValue('no');
    await back();
    await open('Walk');
  }
  for (const [width, height, size] of [[1280, 720, 1], [390, 844, 1], [320, 640, 2], [640, 360, 2], [1280, 720, 2]]) {
    if (width === 320) await scale(2);
    await resize(width, height);
    for (const verb of ['Look', 'Talk', 'Use', 'Walk']) {
      await open(verb);
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const result = await stage.evaluate(el => {
        window.scrollTo(0, 0);
        el.scrollTop = 0;
        const targets = [...el.querySelectorAll('.nq-guest-target')].filter(b => b.getClientRects().length);
        const overflow = Math.max(document.documentElement.scrollWidth - innerWidth, el.scrollWidth - el.clientWidth);
        const blocked = [], extensions = [];
        for (const b of targets) {
          b.scrollIntoView({ behavior: 'instant', block: 'center' });
          const r = b.getBoundingClientRect();
          // A painted witness can extend the hit area outside the button.
          // Measure the actual label separately from that intentional hit.
          const label = document.createRange();
          label.selectNodeContents(b);
          const outside = [...label.getClientRects()].some(t => t.width && t.height &&
            (t.left < r.left - 1 || t.right > r.right + 1 || t.top < r.top - 1 || t.bottom > r.bottom + 1));
          if (b.scrollWidth > b.clientWidth + 1) extensions.push(b.getAttribute('aria-label'));
          if (r.width < 44 || r.height < 44 || outside || !b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)))
            blocked.push(b.getAttribute('aria-label'));
        }
        el.scrollTop = 0;
        window.scrollTo(0, 0);
        return { targets: targets.length, overflow, blocked, extensions };
      });
      rows.push({ room, width, height, size, verb, station, ...result });
      if (verb === 'Walk' && ['W01', 'W05', 'W21', 'W24'].includes(room)) await shot(room + '-' + width + '-' + size);
    }
    if (room === 'W05' && (width === 320 || width === 640)) {
      await activate(station, true);
      await expect(button(station)).toHaveAttribute('aria-current', 'location');
    }
    if (room === 'W05' && width === 320) {
      await change(scene, text, text, true);
      await mode(room, 'text');
      await change(reading, text, low, true);
      await mode(room, 'low');
    }
  }
  await scale(1);
  console.log(room, station, rows.at(-1).targets, 'targets');
}
async function failure(room) {
  const retry = room === 'W05' ? 'Retry the 3D Hall' : 'Retry 3D';
  fail = true;
  await change(reading, low, null);
  await mode(room, 'fallback');
  await change(scene, low, low);
  await mode(room, 'low');
  await change(scene, low, null);
  await mode(room, 'fallback');
  fail = false;
  await activate(retry);
  await mode(room, 'ready');
  await change(reading, low, low);
  await mode(room, 'low');
}
try {
  const audit = await openGame(page, { adventure, grant: true, before: async (name, route) => {
    if (name.endsWith('.glb')) models.push(name);
    if (!fail || !name.endsWith('/room.glb')) return false;
    await route.abort();
    return true;
  } });
  await enter();
  await mode('W24', 'ready');
  await change(scene, low, low);
  assert(models.length > 0);
  models.length = 0;
  await walk('W24');
  for (let n = 1; n < 24; n++) {
    const room = 'W' + String(n).padStart(2, '0');
    await travel(room);
    await walk(room);
  }
  assert.deepEqual(models, [], 'Low detail must avoid all room and traveller model requests');
  for (const room of ['W21', 'W05', 'W24']) {
    await travel(room);
    await failure(room);
  }
  await page.reload();
  await enter();
  await mode('W24', 'ready');
  assert.deepEqual(audit.errors, []);
  assert.deepEqual(audit.traffic, ['api/v1/session', 'api/v1/session']);
  assert.equal(rows.length, 480);
  assert.deepEqual(rows.filter(row => row.overflow > 1 || row.blocked.length || !row.targets), []);
  for (const row of rows) for (const name of row.extensions) {
    assert.equal(row.room, 'W05');
    assert.match(name, /Professor Ribbit|Fibber|Adjacent Annie/);
  }
  console.log(engine, browser.version(), rows.length, 'layout and verb combinations,', rows.reduce((s, r) => s + r.targets, 0), 'target centres, 3 recovery paths');
} finally {
  writeFileSync(out + '/layouts.json', JSON.stringify(rows, null, 2) + '\n');
  await shot('last');
  await browser.close();
}
