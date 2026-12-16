// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('built introduction loads its nested assets and exposes the guest title', async ({ page, baseURL }) => {
  const errors: string[] = [];
  const resources: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => errors.push(request.url()));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    if (['script', 'stylesheet'].includes(response.request().resourceType())) resources.push(response.url());
  });
  const response = await page.goto('./');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Network Quest');
  await expect(page.getByRole('heading', { level: 1, name: 'Network Quest', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New Adventure', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toHaveAttribute('aria-disabled', 'true');
  expect(resources.some((url) => /\/assets\/.*\.js$/.test(url))).toBe(true);
  expect(resources.some((url) => /\/assets\/.*\.css$/.test(url))).toBe(true);
  expect(resources.every((url) => url.startsWith(`${baseURL}assets/`))).toBe(true);
  expect(errors).toEqual([]);
});

test('the game and its separate reading tab have distinct self-contained marks', async ({ page }) => {
  const marks = [];
  for (const url of ['./', './manual/']) {
    await page.goto(url);
    const icon = page.locator('link[rel=icon]');
    await expect(icon).toHaveAttribute('href', /^data:image\/svg\+xml,/);
    const mark = await icon.evaluate(async link => {
      const image = new Image();
      image.src = (link as HTMLLinkElement).href;
      await image.decode();
      return { url: image.src, size: [image.naturalWidth, image.naturalHeight] };
    });
    expect(mark.size).toEqual([32, 32]);
    marks.push(mark.url);
  }
  expect(marks[0]).not.toEqual(marks[1]);
});

test('static preview denies private paths and has no working API or session', async ({ page }) => {
  await page.goto('./');
  const results = await page.evaluate(async () => {
    const routes = ['.env', '.git/config', '.local/canary', '.runtime/canary',
      'server/config.example.php', '@fs/etc/passwd', 'api/v1/session'];
    return Promise.all(routes.map(async (route) => {
      const response = await fetch(route);
      return { route, status: response.status, cache: response.headers.get('cache-control') };
    }));
  });
  for (const result of results) {
    expect(result.status, result.route).toBe(404);
    expect(result.cache, result.route).toBe('no-store');
  }
  expect(await page.context().cookies()).toEqual([]);
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length })))
    .toEqual({ local: 0, session: 0 });
});

test('current title has semantic landmarks and remains readable at a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New Adventure', exact: true })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(result.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // This checks the title. Actual guest journeys have their own suite; manual
  // assistive review, Safari and real provider/save recovery remain separate.
});
