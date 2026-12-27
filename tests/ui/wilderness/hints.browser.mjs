// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Muted, local component checks. T053–54 own the registered diagnostic journeys.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { chromium, firefox } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

async function check(browser, url) {
  const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  await context.route('**/*', route => {
    const request = route.request();
    if (request.method() === 'GET' && new URL(request.url()).origin === url.origin) return route.continue();
    errors.push(request.method() + ' outside the diagnostic');
    return route.abort();
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(response.status()); });
  page.setDefaultTimeout(5000);
  const engine = browser.browserType().name();
  const field = page.getByRole('dialog', { name: 'Field hints', exact: true });
  const reader = page.locator('.nq-guest-reader[open]');
  const button = (name, within = page) => within.getByRole('button', { name, exact: typeof name === 'string' });
  const click = name => button(name).click();
  const use = () => click(/^Use$/);
  const key = name => page.keyboard.press(name);
  const press = async name => button(name, field).press('Enter');
  const active = target => target.evaluate(el => el === document.activeElement);
  const hint = () => field.locator('.nq-hint-text').innerText();
  const summary = field.locator('summary');
  async function count(n) {
    assert.equal(await summary.innerText(), 'Help history · ' + n);
  }
  async function fit(target) {
    assert.ok(await target.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1),
      await target.innerText());
  }
  async function shot(name) {
    if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], engine + '-' + name + '.png') });
  }
  async function scan() {
    const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  async function open() {
    await button('Ask for a hint', reader).press('Enter');
    assert.ok(await active(field.getByRole('heading', { name: 'Field hints' })));
    assert.equal(await field.locator('.nq-hint-text').count(), 0);
    await fit(field);
  }
  async function back() {
    await key('Escape');
    assert.ok(await active(button('Ask for a hint', reader)));
  }
  async function reveal(answer) {
    await press('Show method');
    await press('Show worked step');
    await press('Show answer');
    await press('Reveal answer');
    assert.match(await hint(), answer);
    await fit(field);
  }
  async function visit(id) {
    await click('Game');
    await click(new RegExp('^' + id + ' ·'));
  }
  async function scale(percent) {
    await click('Sound and reading');
    const input = page.getByRole('dialog').getByRole('combobox', { name: 'Text size' });
    await input.selectOption(String(percent));
    await key('Escape');
  }
  await page.goto(url.href);
  await page.setViewportSize({ width: 1280, height: 720 });
  await click('Game');
  await click('Ask for a hint');
  await count(0);
  assert.ok(await button('Show worked step', field).isDisabled());
  await key('Shift+Tab');
  assert.ok(await active(summary));
  await key('Tab');
  assert.ok(await active(button('Back', field)));
  await key('Escape');
  assert.ok(await active(button('Game')));

  await click(/^Notebook\b/);
  await click('My notes');
  const text = 'Keep my <unfinished> note.';
  const editor = reader.getByRole('textbox');
  await editor.fill(text);
  await key('ArrowLeft');
  await open();
  await count(0);
  await key('Tab');
  await key('Tab');
  assert.ok(await active(button('Show method', field)));
  await key('Enter');
  await count(1);
  assert.match(await hint(), /Who wrote/);
  assert.ok(await button('Show answer', field).isDisabled());
  await back();
  assert.equal(await editor.inputValue(), text);
  assert.equal(await editor.evaluate(el => el.selectionStart), text.length - 1);
  await open();
  await count(1);
  await press('Show method');
  await count(1);
  await key('Tab');
  assert.ok(await active(button('Show worked step', field)));
  await key('Enter');
  await count(2);
  await key('Tab');
  assert.ok(await active(button('Show answer', field)));
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await count(2);
  assert.ok(await active(button('Cancel', field)));
  assert.doesNotMatch(await field.innerText(), /192\.0\.2\.31/);
  await key('Enter');
  assert.ok(await active(button('Show answer', field)));
  await press('Show answer');
  // Escape cancels the innermost review before closing the hint reader.
  assert.ok(await active(button('Cancel', field)));
  await key('Escape');
  assert.ok(await active(button('Show answer', field)));
  await count(2);
  assert.equal(await field.locator('.nq-hint-text').count(), 0);
  assert.doesNotMatch(await field.innerText(), /192\.0\.2\.31/);
  await back();
  await open();
  await count(2);
  await press('Show answer');
  await press('Reveal answer');
  await count(3);
  assert.match(await hint(), /192\.0\.2\.31.*192\.0\.2\.1/);
  await scan();
  await shot('notebook');
  await press('Back');
  assert.ok(await active(button('Ask for a hint', reader)));
  assert.equal(await editor.inputValue(), text);
  await click('Great Atlas');
  assert.match(await reader.innerText(), /No network marks yet/);
  assert.doesNotMatch(await reader.innerText(), /O01 verified/);
  await key('Escape');

  await click('Look at NQ letter');
  await use();
  await click('Use NQ letter');
  await reader.getByRole('radio', { name: '192.0.2.31', exact: true }).first().check();
  await open();
  await count(3);
  await back();
  assert.ok(await reader.locator('[name=sender]:checked').count());
  await reader.locator('[name=gateway][value="192.0.2.1"]').check();
  await click('Hand the letter to Gary');
  await click('Talk');
  await click('Talk to ARP Seal');
  await use();
  await click('Use ARP Seal');
  await reader.getByRole('radio', { name: '198.51.100.7', exact: true }).check();
  await open();
  assert.ok(await button('Show worked step', field).isDisabled());
  await reveal(/203\.0\.113\.2 on Gi0\/1/);
  await count(6);
  await back();
  assert.ok(await reader.getByRole('radio', { name: '198.51.100.7', exact: true }).isChecked());
  await click('Ask the Seal to resolve it');
  assert.match(await reader.innerText(), /No ARP request left/);
  await open();
  await press('Show method');
  await count(6);
  await back();
  await click('Try again');
  await click(/^Notebook\b/);
  assert.match(await reader.innerText(), /Stale readings/);
  await open();
  await count(6);
  assert.ok(await button('Show worked step', field).isDisabled());
  assert.match(await field.innerText(), /W01 · Attempt 2/);
  await summary.press('Enter');
  assert.equal(await field.locator('li').count(), 6);
  assert.match(await field.locator('li').first().innerText(), /W01 · Attempt 1.*Seal.*Answer/);
  await back();
  await key('Escape');

  await visit('W02');
  await page.setViewportSize({ width: 320, height: 640 });
  await scale(200);
  await use();
  await click('Use folding fence');
  const fence = reader.getByRole('textbox', { name: 'Network or dotted mask' });
  await fence.fill('10.20.0.128 255.255.255.192');
  await open();
  await reveal(/Herons 10\.20\.0\.128\/26/);
  assert.ok(await field.locator('.nq-hint-text').evaluate(el => {
    const top = el.getBoundingClientRect().top;
    return top > el.closest('dialog').getBoundingClientRect().top && top < innerHeight - 44;
  }));
  await shot('long-answer');
  await back();
  assert.equal(await fence.inputValue(), '10.20.0.128 255.255.255.192');
  await click(/^Bridge /);
  await fence.fill('10.20.0.240/28');
  await click('Raise fences');
  await click('Use fallow quilt');
  await open();
  await reveal(/leave Unused prefixes empty/);
  await back();
  await click('Lay the quilt');
  await click('Use cottage weathercock');
  await reader.getByRole('combobox', { name: 'Family' }).selectOption('Wrens');
  await reader.getByRole('textbox', { name: 'Cottage address' }).fill('226');
  await open();
  await reveal(/Wrens.*10\.20\.0\.225.*10\.20\.0\.239/);
  await back();
  assert.equal(await reader.getByRole('textbox', { name: 'Cottage address' }).inputValue(), '226');
  await reader.getByRole('textbox', { name: 'Directed broadcast' }).fill('239');
  await click('Ring the weathercock');
  await click('Use footbridge');
  await open();
  await reveal(/10\.20\.0\.240 and 10\.20\.0\.241/);
  await back();
  await reader.getByRole('radio', { name: /240 and/ }).check();
  await reader.getByRole('radio', { name: 'None' }).check();
  await click('Test the bridge');
  assert.match(await reader.innerText(), /O02 complete/);
  await key('Escape');
  await click(/^Notebook\b/);
  const proof = await reader.innerText();
  assert.match(proof, /O02 verified/);
  await open();
  await count(18);
  await back();
  assert.equal(await reader.innerText(), proof);
  await key('Escape');

  await page.setViewportSize({ width: 1440, height: 900 });
  await scale(100);
  await visit('W05');
  await use();
  await click('Use Longshot’s desk');
  const choose = async (...labels) => {
    for (const name of labels) await reader.getByRole('radio', { name }).check();
    await reader.locator('[type=submit]').click();
  };
  await open();
  await reveal(/Static via 203\.0\.113\.6/);
  await back();
  await choose(/^Static via/, /^Lowest AD/);
  await choose(/^Both/, /^Equal costs/, /^Keep the same/);
  await choose(/^203\.0\.113\.4\/30/, /^a6 /);
  await choose(/^OSPF \/25 via 203\.0\.113\.10/, /^The lowest AD/);
  await click('Retest at cost 21');
  await reader.getByRole('radio', { name: /^a26 / }).check();
  await open();
  await reveal(/203\.0\.113\.26.*a26/);
  await count(24);
  await back();
  assert.ok(await reader.getByRole('radio', { name: /^a26 / }).isChecked());
  await key('Escape');

  await visit('W01');
  for (const [width, height] of [[1280, 720], [1440, 900], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    for (const size of [100, 200]) {
      await scale(size);
      await button(/^Notebook\b/).tap();
      await fit(reader);
      await button('Ask for a hint', reader).tap();
      await fit(field);
      await reveal(/192\.0\.2\.31/);
      await count(27);
      await fit(field);
      if (width === 320 && size === 200) await scan();
      await shot(width + '-' + size);
      await summary.tap();
      await fit(field);
      await back();
      await fit(reader);
      await key('Escape');
    }
  }
  await page.reload();
  await click('Game');
  await click('Ask for a hint');
  await count(0);
  assert.deepEqual(errors, []);
  await context.close();
  console.log(engine, browser.version(), 'passed · 3 rooms, 27 disclosures, 8 layouts, reload');
}

const scratch = await mkdtemp(join(tmpdir(), 'nq-field-hints-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(scratch, 'cache'), build: { outDir: join(scratch, 'bundle') }, preview: { host: '127.0.0.1', port: 0 } };
let server;
try {
  await build(config);
  server = await preview(config);
  const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html', 'http://127.0.0.1:' + server.httpServer.address().port);
  for (const engine of [chromium, firefox]) {
    const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
      : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
    try { await check(browser, url); }
    finally { await browser.close(); }
  }
} finally {
  await server?.close();
  await rm(scratch, { force: true, recursive: true });
}
