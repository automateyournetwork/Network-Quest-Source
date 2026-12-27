// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { checkToolbar } from '../../../docs/evidence/spec007/review/toolbar-targets.mjs';

const root = await mkdtemp(join(tmpdir(), 'nq-postern-campaign-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'campaign-guest', enforce: 'pre', transform(code, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return "import '/tests/app/wilderness/postern-browser-entry.ts';";
  } }] };

async function play(browser, url, [route, title, letter, width, height, scale]) {
  const engine = browser.browserType().name();
  const archive = route === 'compact' || route === 'archive';
  const direct = route === 'direct';
  const keyboard = width >= 600 && (direct && width === 1280 || archive);
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: true,
    serviceWorkers: 'block' });
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', e => { console.error(e); errors.push(e.message); });
  page.setDefaultTimeout(5000);
  await ctx.route('**/*', r => {
    if (r.request().url().startsWith(url.origin + '/') && r.request().method() === 'GET') return r.continue();
    errors.push('Unexpected request');
    return r.abort();
  });
  const stage = page.locator('.nq-guest-stage');
  const caption = page.locator('.nq-shell-status');
  const dialog = page.getByRole('dialog').filter({ visible: true });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const key = value => page.keyboard.press(value);
  const tabTo = async target => {
    for (let n = 0; n < 52; n++) {
      if (await target.evaluate(b => document.activeElement === b)) return;
      await key('Tab');
    }
    throw Error('Tab missed ' + target);
  };
  const press = async name => {
    const b = button(name);
    if (width < 600) return b.tap();
    if (!keyboard) return b.click();
    await tabTo(b);
    await key('Enter');
  };
  const verb = name => press(new RegExp('^' + name + '(?:$| ' + name[0] + '$)'));
  async function choose(name, value) {
    const target = dialog.locator('input[name="' + name + '"][value="' + value + '"]');
    if (width < 600) await target.tap();
    else if (!keyboard) await target.click();
    else {
      const choices = dialog.locator('input[name="' + name + '"]');
      await tabTo(choices.first());
      for (let j = 0; j < await choices.count() && !await target.evaluate(r => r === document.activeElement); j++) {
        await key('ArrowRight');
      }
      await key('Space');
    }
    await expect(target).toBeChecked();
  }
  const shot = async label => {
    const prefix = engine + '-' + route + '-' + (archive && keyboard || direct && width !== 1280 ? width + '-' : '');
    if (process.argv[2]) await page.screenshot({ animations: 'disabled', path: join(process.argv[2], prefix + label + '.png') });
  };
  async function checkWidth(container) {
    const overflow = await container.evaluate(e => Math.max(e.scrollWidth - e.clientWidth, document.documentElement.scrollWidth - innerWidth));
    assert.ok(overflow <= 1, 'Horizontal overflow ' + overflow + ' at ' + route);
  }
  async function scan() {
    const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes[0].target]), []);
  }
  async function targets() {
    await checkWidth(stage);
    const checks = await stage.locator('button.nq-guest-target:visible').evaluateAll(async list => {
      const results = [];
      for (const button of list) {
        button.scrollIntoView({ block: 'center' });
        await new Promise(requestAnimationFrame);
        const { x, y, width, height } = button.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);
        if (!button.contains(top) || width < 44 || height < 44) results.push([button.innerText, x, y, width, height]);
      }
      return { count: list.length, results };
    });
    assert.deepEqual(checks, { count: 4, results: [] });
  }
  const report = () => page.evaluate(() => window.fieldReport());
  const dispatch = dialog.locator('.nq-dispatch');
  const draft = dialog.getByRole('status', { name: 'First hop draft' });
  async function openLetter() {
    await verb('Look');
    await press('Look at NQ letter');
    if (direct) await expect(caption).toContainText('An unstamped example from 192.0.2.31/24');
    await verb('Use');
    await press('Use NQ letter');
  }
  async function checkPage(proof) {
    await expect(dispatch.getByRole('heading')).toHaveText('The Blank Atlas');
    await expect(dispatch).toContainText('Unstamped example from Atlas. No city receipt.');
    await expect(dispatch).toContainText('It earns no Underworld or Iron City achievement.');
    await expect(dispatch).toContainText('Iron City now · The Postern is closed.');
    await expect(dispatch).toContainText('O01 · ' + proof);
    await expect(dispatch).not.toContainText(/C12 receipt|Hall verdict|Source city run|Shutdown/);
    await checkWidth(dialog);
  }
  async function checkDraft() {
    const initial = await report();
    await openLetter();
    await checkPage('Fieldwork outstanding');
    await expect(dispatch).toContainText('Pencil in the sender and the local gateway');
    await expect(draft).toHaveText('Sender · blank → Local gateway · blank');
    await expect(button('Swap sender and gateway')).toBeDisabled();
    await choose('sender', '192.0.2.1');
    await expect(draft).toContainText('Sender · 192.0.2.1');
    await expect(draft).toContainText('Local gateway · blank');
    await choose('gateway', '192.0.2.31');
    await press('Swap sender and gateway');
    await expect(draft).toHaveText('Sender · 192.0.2.31 → Local gateway · 192.0.2.1');
    await expect(dialog.locator('input[name=sender]:checked')).toHaveValue('192.0.2.31');
    await expect(dialog.locator('input[name=gateway]:checked')).toHaveValue('192.0.2.1');
    await checkWidth(dialog);
    await shot('draft');
    await scan();
    await key('Escape');
    await expect(button('Use NQ letter')).toBeFocused();
    await press('Use NQ letter');
    await expect(dialog.locator('input:checked')).toHaveCount(0);
    assert.deepEqual(await report(), initial);
    const badSender = width === 1440 || width === 390;
    await choose('sender', badSender ? '192.0.2.1' : '192.0.2.31');
    await choose('gateway', badSender ? '192.0.2.1' : '203.0.113.2');
    await press('Hand the letter to Gary');
    await expect(dialog).toContainText(badSender ? 'The sender was 192.0.2.31' : 'The sender needs the gateway on 192.0.2.0/24');
    await expect(dialog.getByRole('table')).toHaveCount(0);
    await checkPage('Fieldwork outstanding');
    await shot('correction');
    await press('Try again');
    assert.deepEqual(await report(), initial);
  }
  async function inspectArchive(proof) {
    await expect(dispatch).toContainText(route === 'compact'
      ? 'Supplied example. Old receipt left blank.' : 'Archived copy. The old receipt covers only the local gateway.');
    await expect(dispatch).toContainText('Iron City now · IC-E3 seals the Postern in both directions');
    await expect(dispatch).toContainText('The field test sent no packet through the isolated city');
    const summary = dispatch.getByText('Dispatch record', { exact: true });
    if (keyboard) {
      await tabTo(summary);
      await key('Enter');
    } else await summary.tap();
    const record = await dispatch.innerText();
    for (const label of ['Source city run', 'Hall verdict', 'Shutdown run', 'Shutdown verdict']) assert.ok(record.includes(label));
    assert.equal(record.includes('C12 receipt'), route === 'archive');
    assert.ok(record.includes('O01 · ' + proof));
    await checkWidth(dialog);
  }
  async function cross(ttl) {
    await openLetter();
    if (archive) {
      await expect(dialog).toContainText('The Postmistress');
      await expect(dialog.locator('input[name=sender]')).toHaveCount(0);
      await inspectArchive('Fieldwork outstanding');
      await shot('archive');
      await scan();
      await choose('oldReceipt', 'prior service only');
      await choose('transmission', route === 'compact' ? 'fresh isolated test' : 'live through city');
      await press('Separate the records');
      await expect(dialog).toContainText(route === 'compact' ? 'Leave the old receipt blank' : 'Try the separate Wilderness test link');
      await expect(dialog.locator('.nq-postern-log > :first-child')).toContainText('Try again');
      await shot('correction');
      assert.deepEqual((await report()).rows, []);
      await press('Try again');
      await verb('Look');
      await press('Look at NQ letter');
      await verb('Use');
      await press('Use NQ letter');
      await choose('oldReceipt', route === 'compact' ? 'none' : 'prior service only');
      await choose('transmission', 'fresh isolated test');
      await press('Separate the records');
      await expect(dialog).toContainText('Wilderness test link');
      await expect(dialog.locator('input[name=oldReceipt]')).toHaveCount(0);
      assert.deepEqual((await report()).rows, []);
      await key('Escape');
      await expect(button('Use NQ letter')).toBeFocused();
      await press('Use NQ letter');
      await expect(dialog).toContainText('Wilderness test link');
      await shot('handover');
    } else {
      await expect(dialog.locator('input[name=oldReceipt]')).toHaveCount(0);
    }
    if (direct) {
      await checkPage('Fieldwork outstanding');
      await expect(draft).toHaveText('Sender · blank → Local gateway · blank');
    } else {
      await expect(draft).toHaveCount(0);
      await expect(button('Swap sender and gateway')).toHaveCount(0);
    }
    await choose('sender', '192.0.2.31');
    await choose('gateway', '192.0.2.1');
    await press('Hand the letter to Gary');
    await expect(caption).toContainText('Only 30 bytes inside');
    if (direct) {
      await press('Inspect attempt');
      await expect(dispatch).toContainText('Sender · 192.0.2.31');
      await expect(dispatch).not.toContainText(/No ARP request|02:00:00:00:30:02/);
      await key('Escape');
    }
    if (archive) await expect(caption).toContainText(route === 'compact' ? 'Old receipt left blank' : 'Old stamp set aside');
    await verb('Talk');
    await press('Talk to ARP Seal');
    await expect(caption).toContainText(/198.51.100.7.*beach chair.*No request leaves/);
    await expect(stage.locator('.nq-postern')).toHaveAttribute('data-chair', 'true');
    if (direct) {
      if (ttl === '64') await shot('refusal');
      await press('Inspect attempt');
      await expect(dispatch).toContainText('198.51.100.7 is beyond Gi0/1. No ARP request');
      await expect(dispatch).not.toContainText('02:00:00:00:30:02');
      await key('Escape');
    }
    await verb('Use');
    await press('Use ARP Seal');
    await choose('nextHop', '203.0.113.2');
    await press('Ask the Seal to resolve it');
    await expect(caption).toContainText('203.0.113.2 uses 02:00:00:00:30:02');
    assert.deepEqual((await report()).proofs, {});
    await verb('Look');
    await press('Look at ARP Seal');
    await expect(dialog).toContainText('show ip arp · Gary · VRF default · IPv4 · 59999 ms');
    await expect(dialog).toContainText('203.0.113.2 · 02:00:00:00:30:02');
    await key('Escape');
    await verb('Use');
    await press('Use NQ letter');
    if (direct) {
      await expect(dialog).toContainText('On the test link');
      await expect(dialog).not.toContainText('city face');
    }
    await choose('arrivingDestinationMac', '02:00:00:00:10:01');
    await press('Next choice');
    await choose('departingDestinationMac', '02:00:00:00:30:02');
    await choose('departingSourceMac', '02:00:00:00:30:01');
    await press('Next choice');
    await choose('sourceIp', '192.0.2.31');
    await choose('destinationIp', '198.51.100.7');
    await press('Next choice');
    await choose('ttl', ttl);
    await press('Seal and send');
    await checkWidth(dialog);
    const across = dialog.getByRole('table', { name: 'Across this router' });
    for (const [field, from, to] of [
      ['Destination MAC', '02:00:00:00:10:01', '02:00:00:00:30:02'], ['Source MAC', '02:00:00:00:10:31', '02:00:00:00:30:01'],
      ['FCS', 'b2 b9 48 2d', '32 1b 53 eb'], ['IP checksum', '8e74', '8f74'], ['TTL', '64', '63'],
      ['Destination IP', '198.51.100.7', '198.51.100.7'], ['Source IP', '192.0.2.31', '192.0.2.31'],
    ]) {
      const row = across.getByRole('row').filter({ has: page.getByRole('rowheader', { name: field, exact: true }) });
      await expect(row.getByRole('cell')).toHaveText([from, to]);
    }
    if (ttl === '64') {
      await expect(dialog).toContainText('Check your prediction');
      assert.deepEqual((await report()).proofs, {});
      await press('Try again');
    } else {
      await expect(dialog).toContainText('Remote delivery is unverified');
      const state = await report();
      assert.equal(state.cityUnchanged, true);
      assert.equal(state.rows.at(-4).fields.letter, letter);
      assert.deepEqual(state.rows.at(-1).basisIds, state.rows.slice(-4, -1).map(row => row.id));
      assert.deepEqual(state.proofs, { 'spec007:O01': state.rows.at(-1).id });
      if (archive) {
        assert.equal(state.rows.length, 4);
        assert.ok(state.rows.every(row => row.attempt === 2));
        await inspectArchive(state.proofs['spec007:O01']);
        await expect(dispatch).toContainText('Gary checked the fresh field transmission');
        await shot('filed');
      }
      if (direct) {
        assert.equal(state.rows[0].staleReason, 'retry');
        assert.equal(state.priorUnchanged, true);
        assert.deepEqual(state.origin, { kind: 'direct' });
        await checkPage(state.proofs['spec007:O01']);
        await expect(dispatch).toContainText('198.51.100.7 is beyond Gi0/1. No ARP request');
        await expect(dispatch).toContainText('203.0.113.2 uses 02:00:00:00:30:02 on Gi0/1');
        await expect(dispatch).toContainText('You found the sender and the local gateway');
        await shot('compare');
        await press('Replay');
        await press('Skip to last');
        assert.deepEqual(await report(), state);
      }
      await key('Escape');
      await expect(button('Use NQ letter')).toBeFocused();
    }
  }
  try {
    await page.goto(url.href + '?' + route);
    await expect(stage).toContainText(title);
    if (direct) await expect(caption).toContainText('Atlas lends you an unstamped NQ letter');
    if (keyboard) {
      assert.equal((await checkToolbar(page, engine)).length, 4);
      await scan();
    }
    if (scale === 200) {
      await press('Sound and reading');
      await dialog.getByRole('combobox', { name: 'Text size' }).selectOption('200');
      await key('Escape');
    }
    await shot('opening');
    await targets();
    if (direct || route === 'compact') {
      await verb('Use');
      await press('Use Proxy ARP lab · optional');
      await checkWidth(dialog);
      if (route === 'direct') await scan();
      await press('Inspect with Proxy ARP off');
      await expect(dialog).toContainText('1,000 ms');
      await press('Start with /16 and Proxy ARP on');
      for (const mode of ['incorrect', 'proxy', 'repair']) {
        const repair = mode === 'repair';
        await choose('arpFor', repair ? '10.20.0.1' : '10.20.1.7');
        await choose('replyMac', mode === 'incorrect' ? '02:00:00:00:21:07' : '02:00:00:00:20:01');
        await choose('reason', repair ? 'gateway-resolved-directly' : 'proxy-masks-wrong-prefix');
        await press(repair ? 'Test the corrected mask' : 'Send the test request');
        await expect(dialog).toContainText(mode === 'incorrect' ? 'Check your prediction' : 'Prediction confirmed');
        await checkWidth(dialog);
        if (mode === 'incorrect') await press('Retry this test');
        if (mode === 'proxy') await press('Correct the mask to /24');
      }
      await expect(dialog).toContainText('ignores the old entry');
      await shot('repair');
      await key('Escape');
      await expect(button('Use Proxy ARP lab · optional')).toBeFocused();
      assert.deepEqual((await report()).rows, []);
      await press('Sound and reading');
      await press('Text scene');
      await key('Escape');
      await targets();
      await verb('Walk');
      await press('Walk to Gary the Gateway');
      await expect(stage).toContainText('Here ·');
      await shot('text');
      if (direct) {
        await expect(caption).toContainText('isolated test link');
        await scan();
        await checkDraft();
        if (width !== 320) await press('Picture scene');
        await cross('64');
      }
    }
    await cross('63');
    await expect(stage).toContainText('O01 · One hop verified');
    assert.deepEqual(errors, []);
    console.log(engine, browser.version(), route, width, height, scale, 'passed');
  } finally { await ctx.close(); }
}
try {
  await build(config);
  const server = await preview(config);
  try {
    const url = new URL('/arcade/play/network-quest/tests/e2e/support/wilderness/index.html',
      'http://127.0.0.1:' + server.httpServer.address().port);
    for (const engine of [chromium, firefox]) {
      const browser = await engine.launch(engine === chromium ? { headless: true, args: ['--mute-audio'] }
        : { headless: true, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } });
      try {
        for (const sample of [
          ['direct', 'The Blank Atlas', 'supplied', 1280, 720, 100],
          ['direct', 'The Blank Atlas', 'supplied', 1440, 900, 100],
          ['direct', 'The Blank Atlas', 'supplied', 390, 844, 100],
          ['direct', 'The Blank Atlas', 'supplied', 320, 640, 200],
          ['span', 'The Spare Road', 'original', 1440, 900, 100],
          ['courier', 'The Last Courier', 'original', 1280, 720, 200],
          ['archive', 'The Dead Letter', 'copy', 1280, 720, 100],
          ['compact', 'The Dead Letter', 'example', 1440, 900, 100],
          ['archive', 'The Dead Letter', 'copy', 390, 844, 100],
          ['compact', 'The Dead Letter', 'example', 320, 640, 200],
        ]) await play(browser, url, sample);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
