// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Touch emulation and teardown in isolation. T066/inspection.mjs exercises
// the built game via the title screen and a private two-episode save.
import { createServer } from 'vite';
import { chromium, firefox, expect } from '@playwright/test';

const server = await createServer({
  configFile:'vite.config.ts', envDir:false, appType:'custom', logLevel:'error',
  server:{ host:'127.0.0.1', port:0, hmr:false },
});
server.middlewares.use('/port-table', (_, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(`<!doctype html><html lang="en"><title>Port log</title>
    <main class="nq-game"><div class="nq-city-visit"><section></section></div></main>
    <script type="module">
      import './src/app/application.css';
      import { mountCanopy } from './src/ui/canopy.ts';
      const city = document.querySelector('.nq-city-visit');
      city.style.fontSize = location.hash === '#large' ? '32px' : '16px';
      window.disposeTable = mountCanopy(city.firstElementChild);
    </script></html>`);
});

try {
  await server.listen();
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + server.config.base + 'port-table';
  for (const [engine, mute] of [[chromium, {args:['--mute-audio']}],
    [firefox, {firefoxUserPrefs:{'media.volume_scale':'0.0','media.autoplay.default':5}}]]) {
    const browser = await engine.launch({headless:true, ...mute});
    try {
      for (const [width, height, scale] of [[390,844,1],[320,640,2]]) {
        const page = await browser.newPage({ viewport:{width,height}, hasTouch:true, reducedMotion:'reduce' });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(url + (scale === 2 ? '#large' : ''));
        const book = page.getByRole('dialog', {name:'Port table'});
        const button = (name, scope = book) => scope.getByRole('button', {name, exact:true});
        const open = button('Port table', page);
        await open.tap();
        await expect(book).toBeVisible();
        await expect(book).toHaveCSS('font-size', 16 * scale + 'px');
        await button('Cedar C2').tap();
        await button('Pin C2').tap();
        await button('Back to ports').tap();
        await expect(button('Cedar C2')).toBeFocused();
        await button('Step').tap();
        await button('Alder A2').tap();
        await expect(book.locator('.ledger-status strong')).toHaveText('1 / 4 · Loss · A2 · ◆ Prediction C2');
        await book.getByText('Read IDs by octet').tap();
        await expect(book.locator('.ledger-right details')).toContainText('0 2, 0 0, 0 0, 0 0, 0 0, 3 0');
        await button('Back to room').tap();
        await expect(open).toBeFocused();
        await expect(page.locator('[data-leaf=A2]')).toHaveAttribute('aria-current','true');
        await open.tap();
        await button('Go to steps').tap();
        for (let i = 1; i < 4; i++) await button('Step').tap();
        await expect(book.locator('.ledger-service')).toContainText('Reply confirmed at C3');
        await button('Previous step').tap();
        await expect(book.locator('.ledger-service')).toContainText('No confirmed reply');
        await button('Replay').tap();
        await expect(book.locator('.ledger-status strong')).toHaveText('0 / 4 · Intact · A2');
        await button('Close port table').tap();
        await open.tap();
        await page.evaluate(() => window.disposeTable());
        await expect(page.locator('dialog')).toHaveCount(0);
        expect(errors).toEqual([]);
        await page.close();
      }
      console.log(engine.name(), browser.version(), 'port-table touch emulation passed at 390 and 320 px');
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
