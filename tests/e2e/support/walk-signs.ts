// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, type Locator } from '@playwright/test';

/** Check actual sign and label bounds. The page can reflow without a
 * scrollbar even when two names cover each other in an absolute layout. */
export async function expectReadableSigns(chart: Locator, rooms: number) {
  await expect(chart.getByRole('button')).toHaveCount(rooms);
  const problems = await chart.evaluate(async root => {
    await document.fonts.ready;
    const stops = [...root.querySelectorAll<HTMLElement>('.walk-stop')];
    const issues: string[] = [];
    for (const [index, stop] of stops.entries()) {
      const code = stop.querySelector('b')!.innerText;
      const box = stop.getBoundingClientRect();
      if (Math.min(box.width, box.height) < 44) issues.push(code + ' target');
      for (const item of stop.querySelectorAll<HTMLElement>('b, span')) {
        if (!item.offsetWidth) continue;
        const range = document.createRange();
        range.selectNodeContents(item);
        for (const ink of [item.getBoundingClientRect(), range.getBoundingClientRect()]) {
          if (ink.left < box.left - 1 || ink.right > box.right + 1 ||
              ink.top < box.top - 1 || ink.bottom > box.bottom + 1) issues.push(code + ' ' + item.innerText);
        }
      }
      for (const other of stops.slice(0, index)) {
        const p = other.getBoundingClientRect();
        if (Math.min(box.right, p.right) > Math.max(box.left, p.left) &&
            Math.min(box.bottom, p.bottom) > Math.max(box.top, p.top)) issues.push(code + ' overlaps ' + other.innerText);
      }
    }
    return issues;
  });
  expect(problems).toEqual([]);
}
