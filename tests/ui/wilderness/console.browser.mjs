// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Standalone component checks. The registered guest journey belongs to T053.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { chromium, firefox, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { citadelRide, posternRide, tribunalRide } from '../../presentation/wilderness/ride-fixture.ts';

const traces = { gate: posternRide(), hall: tribunalRide('letter'), ice: citadelRide('chain'), lost: posternRide('ttl-one') };
const cacheDir = await mkdtemp(join(tmpdir(), 'nq-console-cache-'));
const server = await createServer({
  configFile: 'vite.config.ts', cacheDir, envDir: false, appType: 'custom', logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
server.middlewares.use('/inspection', (_, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(`<!doctype html><html lang="en"><title>Packet reader</title>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <main></main></html>`);
});

async function mount({ traces, scale, rideEnabled }) {
  for (const name of ['styles', 'ui/app-shell', 'app/application', 'ui/styles/layout',
    'ui/styles/frame', 'ui/styles/commands', 'ui/styles/windows', 'ui/styles/targets']) {
    await import('./src/' + name + '.css');
  }
  const { createAdventureFrame } = await import('./src/ui/adventure-frame.ts');
  const { gameStage, gameToolbar, commandControl, commandEmblem } = await import('./src/ui/game-frame.ts');
  const { createPacketConsole } = await import('./src/ui/wilderness/console.ts');
  const doc = document, div = () => doc.createElement('div');
  const adventure = div(), saves = div();
  adventure.className = 'nq-adventure-host';
  saves.className = 'nq-save';
  saves.innerHTML = '<p>Guest</p><p></p>';
  const frame = createAdventureFrame(doc.querySelector('main'), { menu: div(), saves, settings: div(), sound: div(), adventure });
  const shell = div(), stage = gameStage(doc), controls = div();
  shell.className = 'nq-shell nq-framed-shell';
  controls.className = 'nq-shell-controls';
  for (const name of ['Walk', 'Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party']) {
    const { wrapper, button, label, key } = commandControl(doc.createElement('button'));
    label.textContent = name;
    key.textContent = name[0];
    commandEmblem(button, name.toLowerCase());
    if (controls.childElementCount < 4) button.setAttribute('aria-pressed', String(name === 'Use'));
    controls.append(wrapper);
  }
  shell.append(stage, gameToolbar(controls, frame.open));
  adventure.append(shell);
  frame.element.dataset.playing = 'true';
  frame.element.querySelector('.nq-game-chrome').insertBefore(saves.firstChild, frame.element.querySelector('.nq-game-chrome button'));
  frame.element.querySelector('.nq-game-chrome p').className = 'nq-save-indicator';
  frame.element.querySelector('.nq-game-location').textContent = 'Outer Postern';
  const reader = div(), open = doc.createElement('button');
  reader.id = 'reader';
  reader.style.cssText = 'position:absolute;inset:0;overflow:auto;padding:8px;scroll-padding-block:8px';
  reader.style.fontSize = scale + 'em';
  open.textContent = 'Open packet log';
  reader.append(open);
  stage.append(reader);

  const rideModule = rideEnabled ? await import('./src/presentation/wilderness/packet-ride.ts') : null;
  let ride;
  const sent = [], events = [];
  const prediction = {
    prompt: 'Gary has the letter. Which address should the Seal ask for on Gi0/1?',
    fields: [
      { id: 'address', label: 'Ask the Seal for', choices: [
        { value: 'remote', label: '198.51.100.7' }, { value: 'next', label: '203.0.113.2' },
      ] },
      { id: 'ttl', label: 'Predicted TTL after this hop' },
    ],
    sendLabel: 'Send letter',
    onSend(answers) {
      sent.push([answers.address, answers.ttl, Object.isFrozen(answers)]);
      const gate = answers.address === 'remote';
      show('gate', gate);
      panel.setPrediction(null);
      panel.setFeedback(gate ? {
        caption: 'The Seal unfolds her chair. That host is beyond this link. Check Gary’s chosen route.',
        retry: { label: 'Try again', action() {
          panel.setPrediction(prediction);
          panel.setRecording(null);
          ride?.dispose();
        } },
      } : { caption: 'The Seal checks the local link. Read what Gary observed.' });
    },
  };
  const panel = createPacketConsole(doc, { title: 'Packet log', prediction, opener: open, onClose() {
    panel.element.hidden = true;
    open.hidden = false;
    ride?.dispose();
  } });
  panel.element.hidden = true;
  reader.append(panel.element);
  open.addEventListener('click', () => {
    open.hidden = true;
    panel.element.hidden = false;
    panel.focus();
  });
  function show(name, bounded = false) {
    const trace = traces[name], maxIndex = bounded ? trace.steps.findIndex(s => s.slotAfter) : trace.steps.length - 1;
    ride?.dispose();
    ride = rideModule?.createPacketRide(doc, trace, { maxIndex, onSelect: step => panel.select(step.index) });
    if (ride) reader.append(ride.element);
    panel.setRecording(trace, {
      initialIndex: ride?.index ?? 0, maxIndex,
      onSelect: step => { events.push(step.index); ride?.select(step.index); },
      onPause: () => ride?.pause(),
      onReplay: () => { events.push('replay'); ride?.replay(); },
    });
  }
  window.fixture = { show, sent, panel, events, get ride() { return ride; }, traces };
}

async function exercise(browser, width, height, scale, touch, rideEnabled, url) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch,
    serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    const page = await context.newPage(), faults = [];
    page.on('pageerror', error => faults.push(error.message));
    await context.route('**/*', route => {
      if (route.request().url().startsWith(url) && route.request().method() === 'GET') return route.continue();
      faults.push('Unexpected request');
      return route.abort();
    });
    page.setDefaultTimeout(4000);
    await page.goto(url + 'inspection');
    await page.evaluate(mount, { traces, scale, rideEnabled });
    const panel = page.getByRole('region', { name: 'Packet log' });
    const button = (name, parent = panel) => parent.getByRole('button', { name, exact: true });
    const summary = name => panel.locator('summary').filter({ hasText: name });
    const focused = locator => locator.evaluate(el => el === document.activeElement);
    const tab = async locator => {
      for (let n = 0; n < 40; n++) {
        if (await focused(locator)) return;
        await page.keyboard.press('Tab');
      }
      throw Error('Tab did not reach ' + locator);
    };
    const activate = async (locator, key = 'Enter') => {
      if (touch) await locator.tap();
      else { await tab(locator); await page.keyboard.press(key); }
    };
    const shot = async tag => {
      if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], browser.browserType().name() + '-' + width + '-' + scale + '-' + tag + '.png') });
    };
    const fit = async () => {
      const overflow = await panel.evaluate(el => [el, ...el.querySelectorAll('button, label, summary, input, table, th, td, select')]
        .filter(node => node.checkVisibility() && node.scrollWidth > node.clientWidth + 2)
        .map(node => [node.tagName, node.textContent.slice(0, 26), node.clientWidth, node.scrollWidth]));
      assert.deepEqual(overflow, []);
      expect(await panel.evaluate(el => [...el.querySelectorAll('button, label, summary, input[type=text], select')]
        .filter(node => node.checkVisibility()).every(node => node.getBoundingClientRect().height >= 44))).toBe(true);
    };
    async function send(correct) {
      const answer = panel.getByRole('radio', { name: correct ? '203.0.113.2' : '198.51.100.7' });
      if (touch) await answer.tap();
      else {
        await tab(panel.getByRole('radio').first());
        await page.keyboard.press(correct ? 'ArrowRight' : 'Space');
      }
      await expect(answer).toBeChecked();
      const input = panel.getByRole('textbox', { name: 'Predicted TTL after this hop' });
      if (touch) await input.tap(); else await tab(input);
      await page.keyboard.type('63');
      await fit();
      await shot(correct ? 'correct' : 'prediction');
      await activate(button('Send letter'));
    }

    const opener = button('Open packet log', page);
    await activate(opener);
    await expect(panel.getByRole('heading')).toBeFocused();
    if (!touch) {
      await page.keyboard.press('Tab');
      await expect(button('Back to room')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(panel.getByRole('radio').first()).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(button('Back to room')).toBeFocused();
    }
    await activate(button('Send letter'));
    assert.deepEqual(await page.evaluate(() => [fixture.sent.length, fixture.panel.step]), [0, null]);
    await send(false);
    await expect(panel).toContainText('The Seal unfolds her chair.');
    await activate(button('Skip to last'));
    await expect(button('Next')).toHaveAttribute('aria-disabled', 'true');
    await expect(panel).toContainText('13 of 13 · Gary');
    await expect(panel.getByRole('combobox')).toHaveValue('Step 13');
    assert.equal(await panel.getByRole('combobox').locator('option').count(), 13);
    assert.equal(await page.evaluate(() => fixture.panel.select(13)), false);
    if (rideEnabled) assert.equal(await page.evaluate(() => fixture.ride.select(13)), false);
    await expect(panel).not.toContainText(/ARP request|32 1b 53 eb|02:00:00:00:30:02/);
    await fit();
    await shot('failure');
    await activate(summary('Routes and forwarding'));
    await expect(panel.getByRole('table', { name: 'Forwarding choice' })).toContainText('203.0.113.2');
    await fit();
    await activate(button('Try again'));
    await send(true);
    await expect(panel).not.toContainText('unfolds her chair');
    await activate(button('Next'));
    await activate(summary('Ethernet frame'));
    await expect(panel.getByRole('table', { name: 'Incoming Ethernet frame · Gi0/0' })).toContainText('b2 b9 48 2d');
    for (let n = 0; n < 13; n++) await activate(button('Next'));
    await expect(panel.getByRole('table', { name: 'ARP request · Gi0/1' })).toContainText('203.0.113.2');
    await activate(button('Next'));
    await expect(panel.getByRole('table', { name: 'ARP reply · Gi0/1' })).toContainText('02:00:00:00:30:02');
    await activate(button('Next'));
    await activate(summary('ARP cache'));
    await expect(panel.getByRole('table', { name: 'ARP cache' })).toContainText('Expires 60000');
    await activate(button('Skip to last'));
    await activate(summary('Compare envelopes'));
    await expect(panel.getByRole('table', { name: 'Across this router' })).toContainText('32 1b 53 eb');
    await fit();
    const compared = panel.getByRole('table', { name: 'Across this router' });
    await expect(compared.getByRole('columnheader')).toHaveCount(3);
    await expect(compared.getByRole('rowheader')).toHaveCount(7);
    await expect(compared.getByRole('cell')).toHaveCount(14);
    assert.match(await compared.ariaSnapshot(), /columnheader "In · Gi0\/0"/);
    const mac = compared.getByRole('rowheader', { name: 'Destination MAC' });
    const copy = await compared.getByRole('cell').first().evaluate(cell => {
      const selection = getSelection();
      selection.selectAllChildren(cell);
      const text = selection.toString();
      selection.removeAllRanges();
      return text;
    });
    assert.equal(copy, '02:00:00:00:10:01');
    await mac.evaluate(node => node.scrollIntoView({ block: 'start' }));
    await shot('comparison');
    const destination = compared.getByRole('rowheader', { name: 'Destination IP' });
    await destination.evaluate(node => node.scrollIntoView({ block: 'start' }));
    await shot('addresses');
    await activate(summary('IP header and bytes'));
    await expect(panel.getByRole('table', { name: 'IPv4 header in wire order' }).getByRole('rowheader')).toHaveCount(14);
    await expect(panel.getByRole('table', { name: 'IPv4 bytes' })).toContainText('4e 51');
    if (rideEnabled) {
      const ride = page.getByRole('region', { name: 'Packet ride' });
      await activate(button('Back one step', ride));
      await expect(panel).toContainText('18 of 19');
      await activate(button('Next'));
      await expect(ride).toContainText('19 of 19');
    }
    await activate(button('Replay'));
    await expect(panel).toContainText('1 of 19');
    if (rideEnabled) await expect(page.getByRole('region', { name: 'Packet ride' })).toContainText('1 of 19');
    await expect(panel).not.toContainText('32 1b 53 eb');
    assert.deepEqual(await page.evaluate(() => fixture.sent), [['remote', '63', true], ['next', '63', true]]);
    assert.equal(await page.evaluate(() => fixture.events.at(-1)), 'replay');

    for (const [record, detail, caption] of [
      ['hall', 'Routes and forwarding', 'Installed routes (RIB)'],
      ['ice', 'Read address groups', 'Address groups'],
      ['lost', 'Event details', 'Recorded event'],
    ]) {
      await page.evaluate(record => fixture.show(record), record);
      await activate(button('Skip to last'));
      await activate(summary(detail));
      const table = panel.getByRole('table', { name: caption, exact: true });
      await expect(table).toBeVisible();
      if (record === 'hall') {
        await expect(table.getByRole('rowheader')).toHaveCount(8);
        await expect(table).toContainText('198.51.100.0/25');
        await expect(panel.getByRole('table', { name: 'Excluded routes' }).getByRole('rowheader')).toHaveCount(2);
        await expect(panel.getByRole('table', { name: 'Forwarding table (FIB)' }).getByRole('rowheader')).toHaveCount(8);
      }
      if (record === 'ice') {
        await expect(table).toContainText('2001:0db8:0022:000a:0000:0000:0000:0001');
        const readable = table.getByRole('rowheader', { name: '2001:db8:22:a::1', exact: true });
        await readable.evaluate(node => node.scrollIntoView({ block: 'start' }));
        expect(await table.locator('.nq-log-spoken').evaluateAll(nodes => nodes.length > 0 &&
          nodes.every(node => node.getClientRects().length === 1))).toBe(true);
      }
      if (record === 'lost') await expect(panel).toContainText('Error reply');
      await fit();
      await shot(record);
      await activate(summary(detail));
    }
    assert.equal(await page.evaluate(() => {
      const { panel, traces } = fixture;
      const previous = panel.step;
      try { panel.setRecording(traces.ice, { initialIndex: 9, maxIndex: 3 }); }
      catch (error) { return error instanceof RangeError && previous === panel.step; }
      return false;
    }), true);
    if (!touch) {
      const audit = await new AxeBuilder({ page }).include('.nq-packet-console').analyze();
      assert.deepEqual(audit.violations.map(row => [row.id, row.nodes.map(node => node.target)]), []);
    }
    if (touch) await activate(button('Back to room'));
    else await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    assert.equal(await page.evaluate(() => {
      const { panel } = fixture;
      panel.dispose();
      return panel.select(0);
    }), false);
    assert.deepEqual(faults, []);
    console.log(browser.browserType().name(), browser.version(), width, height, scale, touch ? 'touch' : 'keyboard', rideEnabled ? 'with ride' : 'text only', 'passed');
  } finally { await context.close(); }
}

try {
  await server.listen();
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + server.config.base;
  for (const [engine, mute] of [[chromium, { args: ['--mute-audio'] }],
    [firefox, { firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 5 } }]]) {
    const browser = await engine.launch({ headless: true, ...mute });
    try {
      for (const [width, height, scale, touch, ride] of [
        [1280, 720, 1, false, false], [1440, 900, 1, false, true],
        [390, 844, 1, true, true], [320, 640, 2, true, false],
        [320, 640, 1, true, false], [390, 844, 2, true, true],
      ]) await exercise(browser, width, height, scale, touch, ride, url);
    } finally { await browser.close(); }
  }
} finally {
  await server.close();
  await rm(cacheDir, { recursive: true, force: true });
}
