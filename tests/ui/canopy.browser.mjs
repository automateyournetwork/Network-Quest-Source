// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Standalone like link-inspector.browser.mjs. The ephemeral Vite page serves
// only a signed guest fixture. No accounts, provider callbacks or save writes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium, firefox, expect } from '@playwright/test';

const stable = JSON.parse(await readFile('tests/fixtures/spec002/tree-stable.json', 'utf8')).settledTree;
const maximum = JSON.parse(await readFile('specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json', 'utf8'));
const server = await createServer({
  configFile: 'vite.config.ts', envDir: false, appType: 'custom', logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
server.middlewares.use('/t059', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><html lang="en"><title>Canopy rehearsal</title>
    <main><div class="nq-game"><div class="nq-adventure-host"><div class="nq-city-visit"></div></div></div></main>
    <script type="module">
    import './src/app/application.css';
    import { createGuestCityVisit, mountIronCityOpening } from './src/app/iron-city-exchange.ts';
    import { arriveInCampaign } from './src/state/navigation.ts';
    let campaign = ${JSON.stringify(maximum).replaceAll('<', '\\u003c')};
    for (const room of ['C11', 'C09']) {
      campaign = arriveInCampaign(campaign, { kind: campaign.episodes.spec002.activeRun.safeState }, {
        ok: true, kind: 'arrival', message: '', destination: {
          roomId: 'spec002:' + room, safePositionId: 'spec002:' + room + '.entry', activity: 'stable-exploration',
        },
      });
    }
    const city = mountIronCityOpening(document.querySelector('.nq-city-visit'), createGuestCityVisit(campaign));
    const before = JSON.stringify(city.capture());
    window.verifyAndClose = () => {
      const unchanged = before === JSON.stringify(city.capture());
      city.dispose();
      return unchanged;
    };
    </script></html>`);
});

try {
  await server.listen();
  const port = server.httpServer.address().port;
  const base = 'http://127.0.0.1:' + port + server.config.base;
  for (const name of ['canopy-tree', 'canopy-outages', 'topologies', 'sources']) {
    const response = await fetch(base + 'content/spec002/' + name + '.json?import');
    assert.equal(response.status, name === 'sources' ? 404 : 200, name);
    await response.arrayBuffer();
  }
  for (const [engine, mute] of [[chromium, { args: ['--mute-audio'] }], [firefox, { firefoxUserPrefs: { 'media.volume_scale': '0.0' } }]]) {
    const browser = await engine.launch({ headless: true, ...mute });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
      const failures = [];
      page.on('pageerror', error => failures.push(error.message));
      await page.goto(base + 't059');
      const field = name => page.getByRole('combobox', { name, exact: true });
      const button = name => page.getByRole('button', { name, exact: true });
      const press = name => button(name).press('Enter');
      const key = input => page.keyboard.press(input);
      const note = page.getByRole('dialog', { name: 'Field notebook' });
      const portButton = id => page.locator('[data-leaf=' + id + ']');
      const open = async id => {
        await portButton(id).press('Enter');
        await expect(note).toBeVisible();
      };
      const close = async id => {
        await key('Escape');
        await expect(note).toBeHidden();
        await expect(portButton(id)).toBeFocused();
      };
      const phase = page.locator('.canopy-phase');
      const navigate = async count => {
        for (let i = 0; i < count; i++) await press('Step');
      };
      await expect(page.getByText(/^Signed charter · /)).toBeVisible();
      await expect(button('Replay Iron City')).toBeVisible();
      // A quick player can focus Step before the browser sends the delayed
      // dialog close event. Nothing may steal that newer focus.
      assert.equal(await page.evaluate(async () => {
        const leaf = document.querySelector('[data-leaf="C2"]');
        const step = document.querySelector('.canopy-step');
        const book = document.querySelector('.canopy-folio');
        leaf.focus();
        leaf.click();
        const closed = new Promise(resolve => book.addEventListener('close', resolve, { once: true }));
        book.close();
        step.focus();
        await closed;
        return document.activeElement === step;
      }), true, 'Keep newer focus after the notebook closes');
      await page.getByRole('heading', { name: 'Spanning Tree Canopy' }).focus();
      for (const [i, id] of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].entries()) {
        await key(String(i + 1));
        const port = stable.ends[id];
        const report = stable.reports.find(r => r.from === id || r.to === id);
        for (const value of [id, 'VLAN 10', port.role, port.state, port.portId, report.senderBid,
          report.senderPortId, report.rootBid, report.to === id ? 'Received BPDU' : 'Advertised BPDU']) {
          await expect(note).toContainText(value);
        }
        await close(id);
      }
      await key('w'); await key('6');
      await expect(page.locator('.canopy-line')).toContainText('catwalk');
      await key('t'); await key('6');
      await expect(page.locator('.canopy-line')).toContainText('C1 at cost 4');
      await key('u'); await key('6');
      await expect(page.locator('.canopy-pin')).toContainText('C2');
      await key('l');
      await navigate(1);
      await open('C2'); await expect(note).toContainText('predates the change'); await close('C2');
      await field('Scene').selectOption('text');
      await expect(portButton('C2')).toContainText('alternate · discarding');
      await navigate(1);
      await expect(portButton('C2')).toContainText('root · forwarding');
      await open('C1');
      await expect(note).toContainText('Carrier down');
      await expect(note.locator('section').first().getByText('8', { exact: true })).toBeVisible();
      await close('C1');
      await navigate(1);
      await expect(page.locator('.canopy-reply')).toContainText('No confirmed reply');
      await navigate(1);
      await expect(page.locator('.canopy-reply')).toContainText('Reply confirmed at C3');
      await press('Previous step');
      await expect(page.locator('.canopy-reply')).toContainText('No confirmed reply');
      await press('Replay');
      await expect(phase).toContainText('Intact');
      await expect(page.locator('.canopy-pin')).toBeEmpty();
      await field('Rehearsal').selectOption('root');
      await navigate(2); await open('B1');
      const pages = note.locator('section');
      await expect(pages.first()).toContainText(stable.bridges.B.bid);
      await expect(pages.first().getByText('Birch', { exact: true })).toBeVisible();
      await expect(pages.last()).toContainText(stable.bridges.A.bid);
      await close('B1');
      await field('Rehearsal').selectOption('crossed'); await navigate(1);
      await expect(page.locator('[data-leaf]:visible')).toHaveCount(4);
      await expect(page.locator('.canopy-line')).toContainText('lower sending port');
      await field('Rehearsal').selectOption('vlan');
      await navigate(1);
      await expect(page.locator('.canopy-scope')).toContainText('VLAN 20');
      await expect(portButton('B1')).toContainText('alternate · discarding');
      await field('Scene').selectOption('low');
      await field('Scene').focus();
      await key('1'); // Native selection owns input while the selector has focus.
      await expect(note).toBeHidden();
      await portButton('B1').focus(); await key('n');
      await expect(note).toContainText('VLAN 20');
      await press('Close notebook');
      await expect(button('Field notebook')).toBeFocused();
      // A pin records a choice. It must never promise a letter in a
      // comparison, hide an observed route or ask for a disabled Step.
      const line = page.locator('.canopy-line');
      const pin = async expected => {
        const observed = await line.innerText();
        await key('u');
        await expect(line).toContainText(observed);
        await key('6');
        await expect(line).toHaveText(observed);
        await expect(line).toContainText(expected);
        await expect(page.locator('.canopy-pin')).toContainText('C2');
      };
      for (const [id, prompt, instruction, result] of [
        ['crossed', 'span', 'reports', 'lower sending port'],
        ['vlan', 'VLAN', 'VLAN 20', 'VLAN 20 elects Cedar'],
      ]) {
        await field('Rehearsal').selectOption(id);
        await press('Use');
        await expect(line).toContainText(prompt);
        await key('6');
        await expect(line).toContainText(instruction);
        await expect(line).not.toContainText('letter');
        await navigate(1);
        await expect(button('Step')).toHaveAttribute('aria-disabled','true');
        await pin(result);
        await expect(page.locator('.canopy-reply')).toContainText('No confirmed reply');
      }
      for (const id of ['span','root']) {
        await field('Rehearsal').selectOption(id);
        await press('Use'); await key('6');
        await expect(line).toContainText('Step the rehearsal');
        await navigate(3);
        await pin('Await the return trip');
        await navigate(1);
        await pin('Matched at C3');
        await expect(button('Step')).toHaveAttribute('aria-disabled','true');
      }
      // The caption grows after Use takes focus. Check a keyboard shortcut
      // and direct button activation with the switch near the bottom edge.
      const use = button('Use');
      const bounds = async (place = false) => use.evaluate((control, move) => {
        const room = control.closest('.nq-city-visit');
        const frame = room.getBoundingClientRect();
        if (move) room.scrollTop += control.getBoundingClientRect().bottom - frame.bottom + 10;
        const box = control.getBoundingClientRect(), style = getComputedStyle(control);
        const ring = Math.max(0, parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset));
        const margin = Math.min(box.top - frame.top, frame.bottom - box.bottom,
          box.left - frame.left, frame.right - box.right);
        return { whole: margin >= ring - .1, scroll: room.scrollTop,
          focused: control.matches(':focus-visible'), x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }, place);
      await key('u');
      const desktop = await bounds();
      assert(desktop.focused && desktop.whole, 'Complete selected focus ring on the desktop rail');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.nq-game').evaluate(game => {
        game.style.fontSize = '32px';
        game.querySelector('.nq-adventure-host').style.maxHeight = '578px';
        // Isolate game scrolling from the browser's native scroll anchoring.
        game.querySelector('.nq-city-visit').style.overflowAnchor = 'none';
      });
      await field('Scene').selectOption('illustrated');
      await field('Rehearsal').selectOption('vlan');
      for (const activation of ['u', 'Enter', 'Space', 'pointer']) {
        await press('Replay');
        await navigate(1);
        if (activation !== 'u') await use.focus();
        const start = await bounds(true);
        assert(start.whole, 'Switch starts in view');
        if (activation === 'pointer') {
          await page.mouse.click(start.x, start.y);
          await expect(line).toContainText('Choose a leaf to pin');
          assert.equal((await bounds()).scroll, start.scroll, 'Keep pointer activation in place');
        } else {
          await key(activation);
          await expect(line).toContainText('Choose a leaf to pin');
          const now = await bounds();
          assert(now.focused && now.whole, 'Reveal Use after ' + activation);
          await key('Enter');
          assert.equal((await bounds()).scroll, now.scroll, 'No movement on a settled frame');
          await key('6');
          await expect(portButton('C2')).toBeFocused();
        }
      }
      assert.equal(await page.evaluate(() => window.verifyAndClose()), true);
      await expect(page.locator('.canopy-room')).toHaveCount(0);
      assert.deepEqual(failures, []);
      console.log(engine.name(), browser.version(), 'passed C09 inspection and signed guest isolation');
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
