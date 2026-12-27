// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Review helper only. Measure the actual mounted adventure frame without changing progress.
import assert from 'node:assert/strict';

const sizes = [[1280, 720], [1440, 900], [390, 844], [320, 640]];
const names = ['Walk', 'Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party', 'Scene', 'Evidence'];

export async function measureFrame(page) {
  const result = {};
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    const reading = await page.locator('.nq-game-toolbar:visible').evaluate(rail => {
      const rect = el => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return [left, top, width, height].map(Math.round);
      };
      const visible = s => [...document.querySelectorAll(s)].find(el => el.getClientRects().length);
      const controls = [...rail.querySelectorAll('button')].filter(b => b.getClientRects().length);
      return {
        chrome: rect(visible('.nq-game-chrome')),
        stage: rect(visible('.nq-game-stage')),
        toolbar: rect(rail),
        order: controls.map(b => (b.querySelector('span') ?? b).textContent.trim()),
        buttons: controls.map(rect),
        art: controls.filter(b => b.querySelector('.nq-command-art')).length,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    assert.deepEqual(reading.order, names);
    assert.equal(reading.art, 10);
    assert.equal(reading.overflow, 0);
    result[width] = reading;
  }
  return result;
}
