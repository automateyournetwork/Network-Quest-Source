// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import world from '../../content/spec001/world.json' with { type: 'json' };
import city from '../../content/spec002/world.json' with { type: 'json' };
import { expectReadableSigns } from './support/walk-signs';

test.use({
  // The muted archive runner also pins its disposable TLS certificate for popup downloads.
  ...(process.env['NQ_ARCHIVE_GUIDES'] === '1' ? {} : {
    launchOptions: { args: ['--mute-audio'], firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
  }),
});

async function withoutWebGL(page: Page) {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(getContext, this, [type, ...args]);
    } as typeof getContext;
  });
}

test('a short zoomed window keeps both books readable below the wrapped actions', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 203 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['manual/', 'manual/iron-city/']) {
    await page.goto(path);
    await expect(page.locator('#title-heading')).toBeVisible();
    const actions = page.locator('.cover-actions a:visible, .cover-actions button:visible, .pager button:enabled, .companion a:visible');
    expect(await actions.count()).toBeGreaterThan(2);
    for (const action of await actions.all()) {
      await action.focus();
      expect(await action.evaluate(el => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        const b = el.getBoundingClientRect();
        return el === document.activeElement && el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      })).toBe(true);
    }
    await page.locator('#contents-button').press('Enter');
    await page.locator('#contents-list a[href="#atlas"]').press('Enter');
    const heading = page.locator('#heading-atlas');
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
  }
});

test('the game opens its independent manual and downloadable ASCII edition beside the adventure', async ({ page, context, baseURL }) => {
  await page.goto('./');
  const manual = page.getByRole('link', { name: 'Field guide & maps' });
  const faq = page.getByRole('link', { name: 'ASCII walkthrough (spoilers)' });
  await expect(manual).toHaveAttribute('target', '_blank');
  await expect(faq).toHaveAttribute('target', '_blank');
  const [book] = await Promise.all([context.waitForEvent('page'), manual.click()]);
  await expect(book.getByRole('heading', { name: 'The Underworld' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New Adventure', exact: true })).toBeVisible();
  const download = book.getByRole('link', { name: 'Download .txt' });
  const editionURL = new URL((await download.getAttribute('href'))!, book.url()).href;
  expect(editionURL).toBe((new URL((await faq.getAttribute('href'))!, baseURL)).href);
  const raw = await context.request.get(editionURL);
  expect(raw.headers()['content-type']).toContain('text/plain');
  const text = await raw.text();
  expect(text).toMatch(/^[\x20-\x7e\n]+$/);
  expect(Math.max(...text.split('\n').map(line => line.length))).toBeLessThanOrEqual(77);
  for (const room of world.rooms) expect(text).toContain(room.shortId);
  for (const person of world.characters) expect(text.toLowerCase()).toContain(person.name.toLowerCase());
  for (const tag of ['W01', 'W03', 'W05', 'W07', 'W09', 'W11', 'W12', 'RIP', 'SQ1', 'SQ2', 'SQ3', 'SQ4', 'MG1', 'MG2', 'MG3', 'WHO', 'PTY', 'NQ!']) {
    expect(text).toContain('\n[' + tag + ']');
  }
});

test('every room has a selectable plate, directions and passages without WebGL', async ({ page }) => {
  await withoutWebGL(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('manual/#atlas');
  const roomIndex = page.getByLabel('Room index');
  const landmarks = page.getByLabel('Locate on the room plate');
  const overview = page.getByRole('group', { name: 'Select a room on the route map' });
  for (const room of world.rooms) {
    const stop = overview.getByRole('button', { name: new RegExp('^' + room.shortId.slice(1) + ' ') });
    await expect(stop).toHaveAttribute('title', 'View ' + room.name);
    const thumbnail = stop.locator('img');
    await expect(thumbnail).toHaveAttribute('src', new RegExp('/guides/rooms/' + room.shortId + '-thumb\\.webp$'));
    expect(await thumbnail.evaluate(async (img: HTMLImageElement) => { await img.decode(); return img.naturalWidth; })).toBe(208);
    await stop.click();
    await expect(page).toHaveURL(new RegExp('#atlas/' + room.shortId + '$'));
    await expect(page.getByRole('heading', { name: room.name, exact: true })).toBeFocused();
    await expect(roomIndex).toHaveValue(room.id);
    await expect(landmarks.locator('option').first()).toBeAttached();
    const plate = page.locator('.atlas-stage img');
    await expect(plate).toHaveAttribute('src', new RegExp('/guides/rooms/' + room.shortId + '\\.webp$'));
    expect(await plate.evaluate(async img => {
      const image = img as HTMLImageElement;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    })).toEqual([1280, 720]);
    const fullSize = new URL((await plate.getAttribute('src'))!, page.url()).href;
    await expect(page.getByRole('link', { name: 'Full-size illustration' })).toHaveAttribute('href', fullSize);
  }
  const markers = page.getByRole('checkbox', { name: 'Show markers' });
  await markers.uncheck();
  await expect(page.locator('.atlas-pin:visible')).toHaveCount(0);
  await markers.check();
  await expect(page.locator('.atlas-pin').first()).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL(/#fieldcraft$/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Atlas of the Underworld' })).toBeVisible();
  await expect(roomIndex).toHaveValue('spec001:R12');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('room bookmarks survive an adjoining passage, browser history and reading modes', async ({ page }) => {
  await page.goto('manual/#atlas/R04');
  const roomIndex = page.getByLabel('Room index');
  await expect(roomIndex).toHaveValue('spec001:R04');
  await expect(page.locator('.atlas-room-name')).toBeFocused();
  await page.getByText('Passages from this room', { exact: false }).click();
  await page.locator('.atlas-exits button').first().click();
  await expect(page).toHaveURL(/#atlas\/R03$/);
  await page.getByRole('button', { name: 'Continuous view' }).click();
  await page.goBack();
  await expect(roomIndex).toHaveValue('spec001:R04');
  await expect(page.locator('.atlas-room-name')).toBeFocused();
  await page.goForward();
  await expect(roomIndex).toHaveValue('spec001:R03');
  await page.reload();
  await expect(roomIndex).toHaveValue('spec001:R03');
  await page.goto('manual/#atlas/R99');
  await expect(page).toHaveURL(/#atlas$/);
  await expect(roomIndex).toHaveValue('spec001:R01');
});

test('readers can navigate by keyboard and read the full edition with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('manual/');
  await page.getByRole('link', { name: 'Begin reading' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'A letter from the lift' })).toBeFocused();
  await expect(page.locator('.turn-canvas')).toHaveCount(0);
  const contents = page.getByRole('button', { name: 'Contents', exact: true });
  await contents.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Contents' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(contents).toBeFocused();
  await page.getByRole('button', { name: 'Continuous view' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Edition & credits' })).toBeAttached();
  await expect(page.locator('.notes-register details')).toHaveCount(world.characters.length);
  await page.getByRole('heading', { name: 'Words on the workbench' }).evaluate(heading => heading.scrollIntoView());
  await expect(page).toHaveURL(/#glossary$/);
  await page.getByRole('button', { name: 'Continuous view' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Words on the workbench' })).toBeFocused();
});

test('the inspection bench opens each workshop model on demand and turns it with the keyboard', async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const models: string[] = [];
  page.on('request', request => { if (request.url().endsWith('.glb')) models.push(request.url()); });
  await page.goto('manual/#bench');
  const canRender = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  });
  expect(models).toHaveLength(0);
  for (const code of ['PR021', 'PR043', 'PR061']) {
    const specimen = page.locator('[data-specimen="' + code + '"]');
    const still = specimen.locator('img');
    expect(await still.evaluate(async (img: HTMLImageElement) => { await img.decode(); return img.naturalWidth; })).toBe(960);
    await specimen.getByRole('button', { name: 'Inspect in 3D' }).press('Enter');
    if (canRender) {
      const canvas = specimen.locator('canvas');
      await expect(canvas).toBeVisible();
      await expect(page.locator('canvas')).toHaveCount(1);
      // Read the instrument itself immediately after the button draws. Screen
      // captures can also include a sticky toolbar when keyboard focus scrolls.
      await canvas.evaluate(node => {
        const model = node as HTMLCanvasElement;
        const sample = document.createElement('canvas');
        sample.width = 64;
        sample.height = 40;
        const ctx = sample.getContext('2d')!;
        model.closest('article')!.addEventListener('click', () => {
          ctx.clearRect(0, 0, sample.width, sample.height);
          ctx.drawImage(model, 0, 0, sample.width, sample.height);
          model.dataset['sample'] = sample.toDataURL();
        });
      });
      await specimen.getByRole('button', { name: 'Reset view' }).press('Enter');
      const before = await canvas.getAttribute('data-sample');
      expect(before).toBeTruthy();
      await specimen.getByRole('button', { name: 'Turn right' }).press('Enter');
      expect(await canvas.getAttribute('data-sample') === before).toBe(false);
      await specimen.getByRole('button', { name: 'Reset view' }).press('Enter');
      expect(await canvas.getAttribute('data-sample') === before).toBe(true);
    } else {
      await expect(specimen.getByRole('status')).toContainText('3D view is unavailable');
      await expect(still).toBeVisible();
    }
    await specimen.locator('summary').press('Enter');
    await expect(specimen.locator('details')).toHaveAttribute('open', '');
  }
  expect(new Set(models).size).toBe(3);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('.bench-stage canvas')).toHaveCount(0);
});

test('the three Underworld plates retain their lessons without WebGL, enlarged and in print', async ({ page }) => {
  await withoutWebGL(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('manual/#bench');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  for (const [id, clue] of [['PR021', 'continuity'], ['PR043', 'fresh inspection'], ['PR061', 'signal and noise']] as const) {
    const item = page.locator('[data-specimen="' + id + '"]');
    await item.getByRole('button', { name: 'Inspect in 3D' }).press('Enter');
    await expect(item.getByRole('status')).toContainText('3D view is unavailable');
    const plate = item.getByRole('img');
    await expect(plate).toBeVisible();
    await expect(plate).toHaveAccessibleName(/.+/);
    await plate.evaluate((img: HTMLImageElement) => img.decode());
    await item.locator('summary').press('Enter');
    await expect(item.locator('details p')).toContainText(clue);
    if (id !== 'PR043') await item.locator('summary').press('Enter');
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.emulateMedia({ media: 'print' });
  for (const item of await page.locator('[data-specimen]').all()) {
    await expect(item.locator('.bench-print-answer')).toBeVisible();
    await expect(item.locator('.bench-print-answer')).toHaveText((await item.locator('details p').textContent())!);
    await expect(item.getByRole('img')).toBeVisible();
    await expect(item.locator('button:visible')).toHaveCount(0);
  }
  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('[data-specimen=PR043] details p')).toBeVisible();
  await expect(page.locator('[data-specimen] canvas')).toHaveCount(0);
});

test('a pending continuous scroll cannot replace the entry being restored by Back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Both listeners have window as their target. Install ours before the
  // reader loads so capture ordering alone cannot move it behind the reader.
  await page.addInitScript(() => {
    window.addEventListener('popstate', () => window.dispatchEvent(new Event('before-reader-popstate')), true);
  });
  for (const [path, from, to] of [['manual/', 'R04', 'R03'], ['manual/iron-city/', 'C04', 'C06']] as const) {
    await page.goto(path + '?shelf=brass#atlas/' + from);
    const room = page.getByLabel('Room index');
    await room.selectOption((from === 'R04' ? 'spec001:' : 'spec002:') + to);
    await page.locator('#view-button').focus();
    const length = await page.evaluate(() => history.length);
    // Run a pending scroll frame at the troublesome boundary, after the
    // URL has changed and before hashchange. No delays or test-only route.
    const held = await page.evaluate(async () => {
      // Switch modes and issue the scroll in one task. A native scroll from
      // focusing the room must not book the only frame before we can hold it.
      document.querySelector<HTMLButtonElement>('#view-button')!.click();
      const initialOffset = scrollY;
      const first = document.querySelector('#heading-first-steps')!;
      let changedAtBack = false;
      const frames: FrameRequestCallback[] = [];
      const request = window.requestAnimationFrame;
      try {
        window.requestAnimationFrame = callback => frames.push(callback);
        first.scrollIntoView({ behavior: 'instant' });
        window.dispatchEvent(new Event('scroll'));
      } finally {
        window.requestAnimationFrame = request;
      }
      await new Promise<void>(resolve => {
        window.addEventListener('before-reader-popstate', () => {
          changedAtBack = scrollY !== initialOffset;
          for (const frame of frames) frame(performance.now());
          requestAnimationFrame(() => resolve());
        }, { once: true });
        history.back();
      });
      return { count: frames.length, changedAtBack };
    });
    expect(held.count).toBeGreaterThan(0);
    expect(held.changedAtBack).toBe(true);
    await expect(page).toHaveURL(new RegExp('\\?shelf=brass#atlas/' + from + '$'));
    await expect(room).toHaveValue(new RegExp(':' + from + '$'));
    await expect(page.locator('.atlas-room-name')).toBeFocused();
    await page.goForward();
    await expect(room).toHaveValue(new RegExp(':' + to + '$'));
    await page.locator('#heading-glossary').evaluate(heading => heading.scrollIntoView());
    await expect(page).toHaveURL(/\?shelf=brass#glossary$/);
    expect(await page.evaluate(() => history.length)).toBe(length);
    await page.goBack();
    await expect(room).toHaveValue(new RegExp(':' + from + '$'));
  }
});

test('the Switchmaster’s book resolves chapter, station and cross-volume keyboard links', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' || request.url().includes('/api/')) requests.push(request.url());
  });
  await page.goto('manual/#volumes');
  await page.locator('.field-index a[href="iron-city/#first-steps"]').press('Enter');
  await expect(page.locator('#heading-first-steps')).toHaveText('A letter from the Switchmaster');
  await page.locator('#book a[href="#atlas/C01"]').press('Enter');
  await expect(page.locator('.atlas-room-name')).toHaveText('Threshold Customs');
  await page.locator('.atlas-exits a[href="../#atlas/R12"]').press('Enter');
  await expect(page.getByLabel('Room index')).toHaveValue('spec001:R12');
  await page.goBack();
  await expect(page.getByLabel('Room index')).toHaveValue('spec002:C01');
  await page.reload();
  await page.locator('.atlas-exits a[href="#atlas/C02"]').press('Enter');
  await expect(page.locator('.atlas-room-name')).toBeFocused();
  await expect(page.locator('.atlas-room-name')).toHaveText('Frame Foundry');
  await page.goBack();
  await expect(page.locator('.atlas-room-name')).toHaveText('Threshold Customs');
  await page.goForward();
  await expect(page.locator('.atlas-room-name')).toHaveText('Frame Foundry');
  for (const bad of ['atlas/R04', 'atlas/C13', 'atlas/', 'atlas/%', 'unknown']) {
    await page.goto('manual/iron-city/?edition=2#' + bad);
    await expect(page).toHaveURL(/manual\/iron-city\/\?edition=2#volumes$/);
    await expect(page.locator('.field-index a[href="#tree"]')).toBeVisible();
  }
  expect(requests).toEqual([]);
});

test('each contents link has a visible keyboard target at doubled 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['manual/', 'manual/iron-city/']) {
    await page.goto(path + '#first-steps');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    const contents = page.locator('#contents-button');
    await contents.press('Enter');
    const links = page.locator('#contents-list a');
    const count = await links.count();
    for (const step of [1, -1]) {
      for (let n = 0; n < count; n++) {
        if (step === 1 || n !== 0) await page.keyboard.press(step === 1 ? 'Tab' : 'Shift+Tab');
        const link = links.nth(step === 1 ? n : count - 1 - n);
        const visible = await link.evaluate(el => {
          const r = el.getBoundingClientRect();
          const dialog = el.closest('dialog')!;
          const bounds = dialog.getBoundingClientRect();
          return document.activeElement === el && r.top >= bounds.top && r.bottom <= bounds.bottom
            && r.height >= 44 && dialog.scrollWidth <= dialog.clientWidth
            && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        });
        expect(visible, path + ' · direction ' + step + ' · link ' + n).toBe(true);
      }
    }
    await page.keyboard.press('Escape');
    await expect(contents).toBeFocused();
    await page.locator('#view-button').press('Enter');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});

test('retaking a missing plate from the keyboard keeps a doubled continuous bookmark', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let blocked = true;
  await page.route('**/*', route => blocked && route.request().resourceType() === 'image'
    ? route.abort() : route.continue());
  for (const [path, code] of [['manual/', 'R04'], ['manual/iron-city/', 'C04']] as const) {
    blocked = true;
    await page.goto(path + '?quiet=1#atlas/' + code);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.locator('#view-button').press('Enter');
    const retry = page.getByRole('button', { name: 'Retry missing illustrations' });
    await expect(retry).toBeVisible();
    await retry.focus();
    const visible = await retry.evaluate(async el => {
      for (let i = 0; i < 8; ++i) await new Promise(requestAnimationFrame);
      const r = el.getBoundingClientRect();
      return document.activeElement === el
        && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    expect(visible).toBe(true);
    expect(new URL(page.url()).hash).toBe('#atlas/' + code);
    blocked = false;
    await page.keyboard.press('Enter');
    await expect(retry).toBeHidden();
    const heading = page.locator('.atlas-room-name');
    await expect(heading).toBeFocused();
    expect(await heading.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.top >= document.querySelector('.toolbar')!.getBoundingClientRect().bottom && r.bottom <= innerHeight;
    })).toBe(true);
    expect(page.url().endsWith('?quiet=1#atlas/' + code)).toBe(true);
  }
});

async function combinedEdition(page: Page) {
  await page.locator('.atlas-room-name').waitFor();
  return await page.locator('.masthead a.volume-link[href="../wilderness/"]').count() === 1;
}

test('wide atlas signs fit at doubled type even when the chart height is limited', async ({ page }) => {
  await page.goto('manual/iron-city/#atlas/C09');
  const combined = await combinedEdition(page);
  const chart = page.getByRole('group', { name: 'Select a room on the route map' });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  for (const height of [1080, 720, 440]) {
    await page.setViewportSize({ width: 1920, height });
    await expectReadableSigns(chart, 12);
    await expect(chart.getByRole('button', { name: /^C06 / })).toHaveAccessibleDescription(/Tagbridge/);
    await expect(chart.getByRole('button', { name: /^C12 / })).toHaveAccessibleDescription(
      combined ? /W01 needs a signed service ruling and a filed handover.*IC-E3 seals it in both directions/ : /Future realm/);
  }
});

test('the Iron City atlas pairs twelve places with the street list and the measured room plates', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('manual/iron-city/?shelf=two#atlas');
  const combined = await combinedEdition(page);
  const map = page.getByRole('group', { name: 'Select a room on the route map' });
  const selection = page.getByLabel('Room index');
  const lens = page.getByLabel('Locate on the room plate');
  await expect(map.locator('button')).toHaveCount(12);
  await expect(map.locator('line.threshold')).toHaveCount(1);
  await expect(map.locator('line.stamp')).toHaveCount(3);
  const list = page.locator('.atlas-streets li');
  await expect(list).toHaveCount(14);
  for (const edge of city.walkEdges) {
    const item = list.filter({ hasText: edge.name });
    await expect(item).toContainText(edge.from.slice(-3));
    await expect(item).toContainText(edge.to.slice(-3));
    if (edge.requires) await expect(item).toContainText(edge.requires.slice(-3));
  }
  const jobs = page.locator('.city-assignments');
  for (const job of Object.values(city.charters)) await expect(jobs).toContainText(job.job);
  await expect(jobs).toContainText('blocked port');
  for (const room of city.rooms) {
    const code = room.id.slice(-3);
    const button = map.getByRole('button', { name: new RegExp('^' + code + ' ') });
    await button.press('Enter');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(selection).toHaveValue(room.id);
    await expect(page.getByRole('heading', { name: room.name, exact: true })).toBeFocused();
    expect(page.url().endsWith('?shelf=two#atlas/' + code)).toBe(true);
    for (const [picture, width] of [[button.locator('img'), 320], [page.locator('.atlas-plate'), 1280]] as const) {
      expect(await picture.evaluate(async el => {
        const image = el as HTMLImageElement;
        await image.decode();
        return image.naturalWidth;
      })).toBe(width);
      const folder = combined && code === 'C12' ? 'guides/combined/iron-city/' : 'guides/iron-city/';
      await expect(picture).toHaveAttribute('src', new RegExp('/' + folder + code + '-' + (width === 320 ? 'thumbnail' : 'plate') + '\\.webp$'));
    }
    const last = await lens.locator('option').last().innerText();
    await lens.selectOption({ label: last });
    await expect(page.locator('.atlas-readout')).toContainText(last);
    await expect(page.locator('.plate-register dl')).toContainText(last);
    await page.getByRole('button', { name: 'Walk map', exact: true }).press('Enter');
    await expect(button).toBeFocused();
  }
  const marker = page.getByRole('checkbox', { name: 'Show marker' });
  await marker.press('Space');
  await page.locator('.atlas-exits a[href="#atlas/C11"]').press('Enter');
  await expect(selection).toHaveValue('spec002:C11');
  await expect(page.locator('.plate-lens')).toBeHidden();
  await page.goBack();
  await expect(selection).toHaveValue('spec002:C12');
  await expect(marker).not.toBeChecked();
  for (const place of ['.city-walk-key', '.atlas-room', '.atlas-streets']) {
    if (combined) {
      await expect(page.locator(place)).toContainText(/W01 needs a signed service ruling and a filed handover.*IC-E3 seals it in both directions/);
      await expect(page.locator(place)).not.toContainText(city.boundary.notice);
    } else await expect(page.locator(place)).toContainText(city.boundary.notice);
  }
  await expect(lens.locator('option', {hasText:combined ? 'Level 3 routes' : 'Future realm'})).toHaveCount(1);
  const onward = page.locator('.atlas-exits a[href="../../manual/wilderness/#atlas/W01"]');
  await expect(onward).toHaveCount(combined ? 1 : 0);
  if (combined) {
    await expect(page.locator('.atlas-room')).toContainText(/Send to the gateway.*File the handover.*Check Wilderness routes/);
    await onward.press('Enter');
    await expect(page.getByLabel('Room index')).toHaveValue('spec007:W01');
    await page.goBack();
    await expect(selection).toHaveValue('spec002:C12');
  }
  await page.getByRole('button', { name: 'Street list' }).press('Enter');
  await expect(page.locator('.atlas-streets h3')).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('Retry clears the doubled room heading on direct arrival, a street and both history turns', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => { document.documentElement.style.fontSize = '200%'; }, { once: true });
  });
  let missing = true;
  await page.route('**/*', route => missing && route.request().resourceType() === 'image'
    ? route.abort() : route.continue());
  const retry = page.locator('#retry-art');
  const reading = async (code: string) => {
    await expect(page.getByLabel('Room index')).toHaveValue('spec002:' + code);
    await expect(retry).toBeVisible({ visible: missing });
    await expect(page.locator('.plate-fallback')).toBeVisible({ visible: missing });
    const heading = page.locator('.atlas-room-name');
    await expect(heading).toBeFocused();
    await expect.poll(() => heading.evaluate(el => {
      const { top, bottom } = el.getBoundingClientRect();
      return top >= document.querySelector('.toolbar')!.getBoundingClientRect().bottom && bottom <= innerHeight;
    })).toBe(true);
    expect(page.url().endsWith('?shelf=two#atlas/' + code)).toBe(true);
  };
  await page.goto('manual/iron-city/?shelf=two#atlas/C04');
  await reading('C04');
  await page.locator('.atlas-exits a[href="#atlas/C06"]').press('Enter');
  await reading('C06');
  await page.goBack();
  await reading('C04');
  await page.goForward();
  await reading('C06');
  missing = false;
  await retry.press('Enter');
  await reading('C06');
  await page.locator('.atlas-plate').evaluate(img => (img as HTMLImageElement).decode());
});

test('the Iron City foldout opens beside the selected atlas plate and leaves its bookmark intact', async ({ page, context, baseURL }) => {
  const bookmark = new URL('manual/iron-city/?shelf=two#atlas/C09', baseURL).href;
  const writes: string[] = [];
  context.on('request', request => { if (request.method() !== 'GET') writes.push(request.url()); });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(bookmark);
  const path = await combinedEdition(page) ? 'guides/combined/iron-city-field-sheet.pdf' : 'guides/iron-city-field-sheet.pdf';
  const url = new URL(path, baseURL).href;
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const sheet = page.getByRole('link', { name: 'Switchmaster’s foldout field sheet (PDF)', exact: true });
  await expect(sheet).toHaveAttribute('href', new URL(url).pathname);
  await expect(sheet).toHaveAttribute('target', '_blank');
  await expect(sheet).toHaveAttribute('rel', 'noopener');
  await expect(page.locator('.atlas-foldout')).toContainText('US Letter in landscape, double-sided. Flip on the short edge');
  const lens = page.getByLabel('Locate on the room plate');
  const landmark = await lens.locator('option').last().innerText();
  await lens.selectOption({ label: landmark });
  await page.getByRole('link', { name: 'Spoiler FAQ', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(sheet).toBeFocused();
  expect(await sheet.evaluate(el => el.getBoundingClientRect().height >= 44 && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // Some engines open a PDF viewer, others start a download. Check the response in both.
  const [opened] = await Promise.all([
    context.waitForEvent('response', { predicate: response => response.url() === url }),
    page.keyboard.press('Enter'),
  ]);
  expect(opened.ok()).toBe(true);
  expect(opened.headers()['content-type']).toContain('application/pdf');
  const file = await context.request.get(url);
  expect((await file.body()).equals(await readFile('public/' + path))).toBe(true);
  for (const child of context.pages()) if (child !== page) await child.close();
  await expect(page).toHaveURL(bookmark);
  await expect(sheet).toBeFocused();
  await expect(lens).toHaveValue(landmark);
  expect(writes).toEqual([]);
});

test('the city map retains the selected end and separates service from a forwarding tree', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('manual/iron-city/?shelf=two#atlas/C09');
  await page.getByRole('link', { name: 'Network map', exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Cables, districts and trees' })).toBeFocused();
  const map = page.getByRole('region', { name: 'Network map' });
  const status = map.getByRole('status');
  const exercise = map.getByLabel('Exercise', { exact: true });
  const step = map.getByLabel('Observation', { exact: true });
  const layer = map.getByLabel('Overlay', { exact: true });
  const port = map.getByLabel('Inspect end', { exact: true });
  const cedar = map.locator('button[data-end=C2]');
  const reading = map.locator('tr[data-end=C2]');
  await expect(map.getByRole('list', { name: 'Cable list' }).getByRole('listitem')).toHaveCount(3);
  await expect(map.locator('.net-notes')).toContainText('a frame from B3 goes out B4 alone');
  await expect(cedar).toHaveAccessibleName(/Carrier up.*alternate.*discarding/);
  await layer.selectOption('tree');
  await map.getByText('Port table', { exact: true }).press('Enter');
  await expect(map.getByRole('rowheader')).toHaveCount(6);
  const marker = cedar.locator('span');
  await expect(marker).toHaveAttribute('data-mark', 'Ⅱ');
  await step.selectOption('1');
  await expect(status).toContainText('Election unsettled');
  await expect(reading).toContainText('Earlier · revision 1');
  await expect(map.locator('tr[data-end=C1]')).toContainText('Carrier down');
  await step.selectOption('2');
  await expect(marker).toHaveAttribute('data-mark', '▶');
  await expect(reading).toContainText('Root cost 8');
  await expect(reading).toContainText('At C2 · 4 + 4 = 8');
  await expect(status).toContainText('No confirmed reply');
  await step.selectOption('3');
  await expect(map.locator('.net-notes')).toContainText('Probe · Cedar → Birch → Alder');
  await expect(status).toContainText('No confirmed reply');
  await step.selectOption('4');
  await expect(status).toContainText('✓ Reply confirmed at C3');
  await step.selectOption('2');
  await expect(status).toContainText('No confirmed reply');
  await exercise.selectOption('root');
  await step.selectOption('2');
  await expect(reading).toContainText('Root Birch');
  await expect(reading).toContainText('At C2 · 0 + 4 = 4');
  await expect(map.locator('tr[data-end=C1]')).toContainText('Earlier · revision 1');
  await expect(map.locator('tr[data-end=C1]')).toContainText('Current · revision 2');
  await exercise.selectOption('crossed');
  await step.selectOption('1');
  await expect(map.getByRole('rowheader')).toHaveCount(4);
  await expect(reading).toContainText('Local ID 128.2');
  await expect(reading).toContainText('Sending port ID 128.1');
  await exercise.selectOption('vlan');
  await layer.selectOption('membership');
  await expect(marker).toHaveAttribute('data-mark', '10');
  await expect(reading).toContainText('VLAN 10 untagged');
  await step.selectOption('1');
  await expect(marker).toHaveAttribute('data-mark', '20');
  await expect(reading).toContainText('VLAN 20 tagged');
  await expect(reading).toContainText('designated · forwarding');
  await map.locator('button[data-end=B1]').press('Space');
  await expect(port).toHaveValue('B1');
  await expect(map.locator('.net-plate')).toContainText('Birch · B1');
  await expect(map.locator('tr.chosen')).toHaveAttribute('data-end', 'B1');
  await expect(page).toHaveURL(/\?shelf=two#network$/);
  await page.goBack();
  await expect(page.getByLabel('Room index')).toHaveValue('spec002:C09');
  await page.goForward();
  await expect(port).toHaveValue('B1');
  await expect(step).toHaveValue('1');
  await expect(layer).toHaveValue('membership');
  await expect(map.getByRole('rowheader')).toHaveCount(6);
});

test('compact network signals, the loom and the port list survive a missing engraving', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let missing = true;
  await page.route('**/*', route => missing && route.request().resourceType() === 'image'
    ? route.abort() : route.continue());
  await page.goto('manual/iron-city/#network');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const map = page.getByRole('region', { name: 'Network map' });
  const retry = page.locator('#retry-art');
  const step = map.getByLabel('Observation', { exact: true });
  const layer = map.getByLabel('Overlay', { exact: true });
  await expect(retry).toBeVisible();
  await layer.selectOption('tree');
  await step.selectOption('1');
  await expect(map.locator('.net-pin:visible')).toHaveCount(6);
  const lights = map.locator('button span[data-mark]:visible');
  await expect(lights).toHaveCount(6);
  await expect(map.locator('button[data-end=A2] span')).toHaveAttribute('data-mark', '—');
  await map.getByText('Port table', { exact: true }).press('Space');
  await expect(map.getByRole('rowheader')).toHaveCount(6);
  missing = false;
  await retry.press('Enter');
  await expect(retry).toBeHidden();
  await expect(map.locator('.net-window img')).toBeVisible();
  await expect(step).toHaveValue('1');
  await map.getByLabel('Exercise', { exact: true }).selectOption('tagbridge');
  await expect(layer).toHaveValue('membership');
  await expect(layer.locator('option')).toHaveCount(2);
  await step.selectOption('receiver');
  await expect(map.getByRole('rowheader')).toHaveCount(8);
  await expect(lights.nth(0)).toHaveAttribute('data-mark', '20');
  await expect(lights.nth(1)).toHaveAttribute('data-mark', '×');
  await map.locator('button[data-end=east-span]').press('Enter');
  await expect(map.locator('.net-plate')).toContainText('Excluded');
  await expect(map.locator('.net-notes')).toContainText('East rejected the tag before learning');
  await step.selectOption('native');
  await expect(map.getByRole('status')).toContainText('Untagged span copy');
  await step.selectOption('inspect');
  await expect(map.locator('tr[data-end=west-span]')).toContainText('Native 99 untagged');
  await expect(map.locator('tr[data-end=east-span]')).toContainText('Native 10 untagged');
  await expect(map.locator('.net-notes')).toContainText('without sending');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

const cityTools = [
  ['PR026', 'C03', 'address-die', 'all six octets'],
  ['PR067', 'C06', 'tag-press', '81 00 00 14'],
  ['PR105', 'C09', 'bpdu-leaf', 'fresh reply'],
] as const;

test('the city inspection bench turns each placed instrument by keyboard and drag, then retires it', async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 700 });
  const requests: string[] = [], writes: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('.glb')) requests.push(request.url());
    if (request.method() !== 'GET' || request.url().includes('/api/')) writes.push(request.url());
  });
  await page.goto('manual/iron-city/#fieldcraft');
  await page.locator('#book a[href="#bench"]').press('Enter');
  await expect(page.locator('#heading-bench')).toBeFocused();
  const canRender = await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  });
  expect(requests).toEqual([]);
  for (const [id, room, plate, reply] of cityTools) {
    const article = page.locator('[data-specimen="' + id + '"]');
    const stage = article.locator('.bench-stage');
    const still = stage.locator('img');
    await expect(still).toHaveAttribute('src', new RegExp('/guides/iron-city/bench/' + plate + '\\.webp$'));
    expect(await still.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    })).toEqual([960, 600]);
    await page.keyboard.press('Tab');
    const toggle = article.getByRole('button', { name: 'Inspect in 3D' });
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(article.getByRole('status')).toContainText(canRender ? 'Drag' : 'unavailable');
    expect(requests.at(-1)).toContain('/assets/spec002/props/' + room + '/' + id + '.glb');
    if (canRender) {
      await expect(page.locator('[data-specimen] canvas')).toHaveCount(1);
      // Sample the model in the same event as its draw, before the GPU
      // discards the buffer. A screenshot could also sample toolbar reflow.
      const canvas = stage.locator('canvas');
      await canvas.evaluate(el => {
        const model = el as HTMLCanvasElement;
        const sample = document.createElement('canvas');
        sample.width = 64; sample.height = 40;
        const ctx = sample.getContext('2d')!;
        const read = () => {
          ctx.clearRect(0, 0, 64, 40);
          ctx.drawImage(model, 0, 0, 64, 40);
          model.dataset['pixels'] = sample.toDataURL();
        };
        model.closest('article')!.addEventListener('click', read);
        model.addEventListener('pointermove', event => { if (event.buttons === 1) read(); });
      });
      const samples = [];
      for (const label of ['Turn left', 'Turn right', 'Tilt up', 'Tilt down', 'Turn over', 'Reset view']) {
        await page.keyboard.press('Tab');
        const control = article.getByRole('button', { name: label });
        await expect(control).toBeFocused();
        await page.keyboard.press('Enter');
        samples.push(await canvas.getAttribute('data-pixels'));
        // Test real Tab traversal, without scrolling the plate into view for a screenshot.
        await expect.poll(() => control.evaluate(el => {
          const button = el.getBoundingClientRect();
          const plate = el.closest('article')!.querySelector('.bench-stage')!.getBoundingClientRect();
          const top = document.querySelector('.toolbar')!.getBoundingClientRect().bottom;
          return plate.top >= top - 1 && plate.bottom <= button.top && button.bottom <= innerHeight
            && Math.min(button.width, button.height) >= 44;
        })).toBe(true);
      }
      const initial = samples.at(-1);
      expect(initial).toBeTruthy();
      expect(samples.map(view => view === initial)).toEqual([false, true, false, true, false, true]);
      const box = (await stage.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * .8, box.y + box.height * .6, { steps: 4 });
      await page.mouse.up();
      expect((await canvas.getAttribute('data-pixels')) === initial).toBe(false);
      await article.getByRole('button', { name: 'Reset view' }).press('Enter');
      expect((await canvas.getAttribute('data-pixels')) === initial).toBe(true);
      await page.keyboard.press('Escape');
      await expect(toggle).toBeFocused();
      await expect(page.locator('[data-specimen] canvas')).toHaveCount(0);
    }
    await expect(still).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(article.locator('a[href="#atlas/' + room + '"]')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(article.locator('summary')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(article.locator('details p')).toBeVisible();
    await expect(article.locator('details p')).toContainText(reply);
    await page.keyboard.press('Tab');
    await expect(article.locator('.bench-copy a')).toBeFocused();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.goBack();
  await expect(page.locator('#heading-fieldcraft')).toBeFocused();
  await page.goForward();
  await expect(page.locator('#heading-bench')).toBeFocused();
  await expect(page.locator('[data-specimen] details[open]')).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('the city inspection bench keeps the same three lessons without WebGL, in continuous view and in print', async ({ page }) => {
  await withoutWebGL(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('manual/iron-city/?shelf=two#bench');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  for (const [id, , , reply] of cityTools) {
    const item = page.locator('[data-specimen="' + id + '"]');
    await item.getByRole('button', { name: 'Inspect in 3D' }).press('Enter');
    await expect(item.getByRole('status')).toContainText('3D view is unavailable');
    await expect(item.locator('img')).toBeVisible();
    await expect(item.getByRole('img')).toHaveAccessibleName(/.+/);
    await item.locator('img').evaluate((img: HTMLImageElement) => img.decode());
    await item.locator('summary').press('Enter');
    await expect(item.locator('details p')).toContainText(reply);
    if (id !== 'PR067') await item.locator('summary').press('Enter');
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#view-button').press('Enter');
  const live = page.locator('[data-specimen] details[open]');
  await expect(live).toHaveCount(1);
  await expect(page.locator('[data-specimen] .bench-print:visible')).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  for (const [id] of cityTools) {
    const item = page.locator('[data-specimen="' + id + '"]');
    await expect(item.locator('.bench-print')).toBeVisible();
    await expect(item.locator('.bench-print')).toContainText((await item.locator('details p').textContent())!);
    await expect(item.locator('img')).toBeVisible();
    await expect(item.locator('button:visible')).toHaveCount(0);
  }
  await page.emulateMedia({ media: 'screen' });
  await expect(live).toHaveCount(1);
  await expect(page.locator('[data-specimen=PR067] details p')).toBeVisible();
  await expect(page.locator('[data-specimen] canvas')).toHaveCount(0);
});

test('a missing press and missing still can be retried independently without losing the lifted flap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  let missing = true;
  await page.route('**/bench/tag-press.webp', route => missing ? route.abort() : route.continue());
  await page.route('**/PR067.glb', route => route.fulfill({ status: 404 }));
  await page.goto('manual/iron-city/#bench');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const press = page.locator('[data-specimen=PR067]');
  await expect(press.getByText('Plate missing')).toBeVisible();
  const stage = press.locator('.bench-stage');
  expect(await stage.evaluate(el => el.clientHeight >= el.scrollHeight)).toBe(true);
  await press.locator('summary').press('Enter');
  await press.getByRole('button', { name: 'Inspect in 3D' }).press('Enter');
  await expect(press.getByRole('status')).toContainText('3D view is unavailable');
  await expect(press.locator('details p')).toBeVisible();
  missing = false;
  await page.locator('#retry-art').press('Enter');
  await expect(press.getByText('Plate missing')).toBeHidden();
  await expect(stage.locator('img')).toBeVisible();
  await expect(press.locator('details p')).toContainText('VLAN 20');
  await expect(page.locator('#heading-bench')).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.unroute('**/PR067.glb');
  const restored = page.waitForResponse('**/PR067.glb');
  await press.getByRole('button', { name: 'Inspect in 3D' }).press('Enter');
  expect((await restored).ok()).toBe(true);
  await expect(press.getByRole('status')).toHaveText(/Drag|unavailable/);
  await page.keyboard.press('Escape');
  await expect(stage.locator('img')).toBeVisible();
  await expect(press.locator('details p')).toBeVisible();
});

test.describe('city inspection bench on a touch screen', () => {
  test.use({ hasTouch: true, reducedMotion: 'reduce' });

  test('a tap brings the instrument into view immediately, even when the reader has opened the answer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('manual/iron-city/#bench');
    const press = page.locator('[data-specimen=PR067]');
    await press.locator('summary').tap();
    await press.getByRole('button', { name: 'Inspect in 3D' }).tap();
    await expect(press.getByRole('status')).toHaveText(/Drag|unavailable/);
    if (await press.locator('canvas').count()) {
      await press.getByRole('button', { name: 'Turn over' }).tap();
      expect(await press.evaluate(item => {
        const top = document.querySelector('.toolbar')!.getBoundingClientRect().bottom;
        return item.querySelector('canvas')!.getBoundingClientRect().top >= top - 1
          && item.querySelector('.bench-motion')!.getBoundingClientRect().bottom <= innerHeight;
      })).toBe(true);
      await press.getByRole('button', { name: 'Return to still plate' }).tap();
    }
    await expect(press.locator('details p')).toBeVisible();

    // Do not take the reader back if they scroll elsewhere before the model loads.
    await page.setViewportSize({ width: 320, height: 700 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    const leaf = page.locator('[data-specimen=PR105]');
    let release!: () => void;
    const delay = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/PR105.glb', async route => { await delay; await route.continue(); });
    await leaf.locator('summary').tap();
    const request = page.waitForRequest('**/PR105.glb');
    await leaf.getByRole('button', { name: 'Inspect in 3D' }).tap();
    try {
      await request;
      await expect(leaf.locator('.bench-motion')).toHaveAttribute('inert', '');
      expect(await leaf.evaluate(item => {
        const top = document.querySelector('.toolbar')!.getBoundingClientRect().bottom;
        return item.querySelector('.bench-stage')!.getBoundingClientRect().top >= top - 1
          && item.querySelector('.bench-motion')!.getBoundingClientRect().bottom <= innerHeight;
      })).toBe(true);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    } finally { release(); }
    await expect(leaf.getByRole('status')).toHaveText(/Drag|unavailable/);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});

test('printing either book preserves the bookmark and returns keyboard focus without taking it from a reader', async ({ page }) => {
  // Simulate the dialog interval without launching a system print window.
  // Keeping print CSS applied through a paint reproduces focus falling to
  // the document when the toolbar disappears during a long preview.
  await page.addInitScript(() => {
    window.print = () => { window.dispatchEvent(new Event('beforeprint')); };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const print = page.getByRole('button', { name: 'Print volume' });
  const view = page.locator('#view-button');
  for (const path of ['manual/#saving', 'manual/iron-city/#verdict']) {
    await page.goto(path);
    for (const [continuous, moved] of [[false, false], [true, false], [true, true]] as const) {
      if (continuous && !moved) await view.press('Enter');
      await expect(view).toHaveAttribute('aria-pressed', String(continuous));
      const location = page.url();
      await print.press('Enter');
      await page.emulateMedia({ media: 'print' });
      await expect(print).toBeHidden();
      await expect(page.locator('#heading-colophon')).toBeVisible();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.emulateMedia({ media: 'screen' });
      if (moved) await view.focus();
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      await expect(moved ? view : print).toBeFocused();
      await expect(view).toHaveAttribute('aria-pressed', String(continuous));
      await expect(page).toHaveURL(location);
      await expect(page.locator('#heading-colophon')).toHaveCount(continuous ? 1 : 0);
    }
  }
});

test('the two manuals distinguish a dispatch, a verdict and a new run by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const writes: string[] = [];
  page.on('request', req => { if (req.method() !== 'GET' || req.url().includes('/api/')) writes.push(req.url()); });
  const book = page.locator('#book');
  const read = async (chapter: string, ...facts: RegExp[]) => {
    await expect(book.locator('#heading-' + chapter)).toBeFocused();
    const text = (await book.innerText()).replace(/\s+/g, ' ');
    for (const fact of facts) expect(text, chapter).toMatch(fact);
    await expect(page.locator('.turn-canvas')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  const follow = (anchor: string) => book.locator('a[href="' + anchor + '"]').press('Enter');
  const row = async (label: string, terms: RegExp) => {
    const entry = book.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) });
    await expect(entry).toBeVisible();
    expect((await entry.innerText()).replace(/\s+/g, ' '), label).toMatch(terms);
  };
  await page.goto('manual/#saving');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await read('saving', /Honest Shutdown.*Continue.*repair again/, /one account slot.*all three levels.*autosave off/i,
    /Back to preparation.*Escape.*manual save.*guest.*this tab/i, /Restore Save cannot reopen.*Replay Iron City from C01/);
  await follow('#volumes');
  await read('volumes', /original Threshold endings/, /\[IC01\].*\[REPLAY\]/);
  await follow('iron-city/#dispatch');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const cancel = /Back to preparation.*Escape.*return to the opener/;
  const binding = /account.*manual save.*guest.*this tab.*Replay Iron City.*C01/i;
  await read('dispatch', /C09.*O05.*Review Span Works.*Review Courier Escort/, cancel, binding, /\[DISPATCH\].*\[SPAN\].*\[COURIER\]/);
  await row('Confirm Span Works', /C07.*seal the order.*Install the replacement span.*The Quiet Crown.*One Good Branch close/);
  await row('Confirm Courier Escort', /C04.*signed receipt.*Retest the surviving path.*One Good Branch.*The Quiet Crown close/);
  await follow('#verdict');
  await read('verdict', /C11.*Signed work order or Signed quay receipt/, cancel, binding,
    /Retry from Preparation.*charter.*stale/, /Continue to the city debrief.*C12.*local receipt/, /\[VERDICT\]/);
  await row('Sign The Quiet Crown', /Span Works only.*restored service.*verified failover.*give up The Closed Postern/);
  await row('Sign One Good Branch', /Courier Escort only.*spare span stays out.*no further repair.*give up The Closed Postern/);
  await row('Sign The Closed Postern', /without local service.*The Quiet Crown under Span Works.*One Good Branch under Courier Escort/);
  await follow('#replay');
  await read('replay', /Back to preparation or Escape cancels/, /Underworld completion.*inventory.*obligations/,
    /Earlier Iron City runs.*signed outcomes/, /guest replay.*account.*older save.*manual save.*\[REPLAY\]/i);
  await row('Retire this run and replay from C01', /O01–O08.*reset.*repeat the lessons.*without a charter.*current proof/i);
  await follow('#saving');
  await read('saving', /A save keeps your place across all three levels/, /Autosave is off by default.*same slot/, /Restore Save.*current city run and its signatures/);
  await page.goBack();
  await expect(book.locator('#heading-replay')).toBeFocused();
  expect(writes).toEqual([]);
});

for (const [width, height] of [[320, 640], [390, 844], [1440, 900]] as const) {
  test('all three field guides share one masthead and its section links open the named pages at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const labels = ['Volume I · Underworld', 'Volume II · Iron City', 'Volume III · Wilderness',
      'Access & saving', 'Canopy and Layers 3–7', 'ASCII walkthrough (spoilers)', 'Open game'];
    for (const path of ['manual/', 'manual/iron-city/', 'manual/wilderness/']) {
      await page.goto(path);
      const nav = page.getByRole('navigation', { name: 'Player resources' });
      await expect(nav.getByRole('link')).toHaveText(labels);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(nav.getByRole('link', { name: 'Open game' })).toHaveAttribute('id', 'open-game');
      await nav.getByRole('link', { name: 'Access & saving' }).click();
      await expect(page.locator(path === 'manual/' ? '#heading-access' : '#heading-saving')).toBeVisible();
      await nav.getByRole('link', { name: 'Canopy and Layers 3–7' }).click();
      await expect(page).toHaveURL(/\/manual\/#dispatches$/);
      await expect(page.locator('#heading-dispatches')).toBeVisible();
    }
  });
}
