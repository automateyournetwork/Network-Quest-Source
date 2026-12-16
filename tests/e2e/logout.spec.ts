// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { clickButton, closeFrame, pressButton, revealControl } from './support/adventure-controls';
import { outcomeControls } from './support/outcome-journey';
import { test, expect, dialog, contract, installCookie } from './support/t056-journey';

test.describe('T056 independent native logout contract', () => {
  test('SAVE13 Cancel changes no request or adventure; confirmed revocation clears editors and restores only durable data later', async ({ journey: j }, _info) => {
    contract('SAVE13'); await j.start(); await j.notes('Durable before logout'); await j.firstSave(); const saved = await j.local.inspectSlot();
    await j.notes('Unsaved sensitive notebook'); await clickButton(j.page, 'Settings'); await clickButton(j.page, 'Log out');
    await expect(dialog(j.page, 'Settings')).toContainText('Unsaved progress and notes'); const count = j.mutations.length;
    await pressButton(j.page, 'Cancel', 'Enter'); expect(j.mutations.length).toBe(count); await clickButton(j.page, 'Close settings'); await j.expectNotes('Unsaved sensitive notebook');
    await clickButton(j.page, 'Settings'); await clickButton(j.page, 'Log out'); await pressButton(j.page, 'Confirm logout', 'Enter');
    await expect(dialog(j.page, 'Settings')).toContainText('Logout confirmed'); await clickButton(j.page, 'Close settings'); await expect(j.page.getByRole('heading', { name: 'Network Quest', exact: true })).toBeVisible();
    expect(await j.local.inspectSlot()).toEqual(saved); expect(j.writes().length).toBe(1); expect(j.mutations.filter(m => m.path.endsWith('/logout')).length).toBe(1);
    await expect(j.page.getByRole('textbox', { name: 'Personal notes', includeHidden: true })).toHaveValue('');
    expect(await j.page.evaluate(() => document.body.textContent?.includes('Unsaved sensitive notebook'))).toBe(false);
    await j.page.screenshot({ path: _info.outputPath('T056-logout-cleared.png'), fullPage: true });
    await installCookie(j.context, (await j.local.syntheticSession('github')).cookie); await j.page.reload(); await clickButton(j.page, 'Continue'); await j.expectNotes('Durable before logout');
    expect(await j.local.inspectSlot()).toEqual(saved); expect(j.writes().length).toBe(1);
  });

  for (const commitFirst of [false, true]) test(`SAVE13 delayed save ${commitFirst ? 'commits before' : 'arrives after'} logout; late result cannot resurrect adventure`, async ({ journey: j }, _info) => {
    contract('SAVE13', 'SAVE09'); await j.start(); await j.notes('Original slot'); await j.firstSave(); await j.notes('Pending save capture');
    let release!: () => void; const held = new Promise<void>(resolve => { release = resolve; }); let reached!: () => void; const intercepted = new Promise<void>(resolve => { reached = resolve; });
    let lateStatus: number | undefined;
    await j.page.route('**/api/v1/save', async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      const response = commitFirst ? await j.local.forwardNative(route.request()) : null; reached(); await held;
      const result = response ?? await j.local.forwardNative(route.request()); lateStatus = result.status;
      await route.fulfill(result).catch(() => {});
    });
    try {
      await clickButton(j.page, 'Save'); await intercepted;
      await clickButton(j.page, 'Settings'); await clickButton(j.page, 'Log out'); await clickButton(j.page, 'Confirm logout');
      await expect(dialog(j.page, 'Settings')).toContainText('Logout confirmed'); release();
      await expect.poll(() => lateStatus).toBe(commitFirst ? 200 : 401);
      await clickButton(j.page, 'Close settings'); await expect(j.page.getByRole('heading', { name: 'Network Quest', exact: true })).toBeVisible();
      const current = await j.local.inspectSlot(); expect(current?.revision).toBe(commitFirst ? 2 : 1);
      expect(current?.snapshot.notebook.personalNotes).toBe(commitFirst ? 'Pending save capture' : 'Original slot');
      expect(j.writes().length).toBe(2); expect(j.mutations.filter(m => m.path.endsWith('/logout')).length).toBe(1);
      await expect(j.page.getByRole('textbox', { name: 'Personal notes', includeHidden: true })).toHaveValue('');
    } finally { release(); }
  });
});

test('T051 SAVE01/13 · a guest crosses into Customs, cancels both providers, then adopts and logs out of the same city run', async ({ journey: j }) => {
  test.setTimeout(180_000);
  contract('SAVE01', 'SAVE13');
  const { page, context, local } = j;
  page.setDefaultTimeout(10_000);
  const controls = outcomeControls(local, context, page, j.writes);
  await local.enableCampaignWrites();
  await context.clearCookies();
  await controls.prepare('copper', false);
  await controls.choosePlan('copper', 'permanent');
  await controls.execute();
  await controls.validate('permanent');
  await dialog(page, 'The Steady Light').getByRole('button', { name: 'Continue', exact: true }).click();
  const note = 'I compared the copper readings before crossing into Customs.';
  await j.notes(note);
  await clickButton(page, 'Walk');
  const gate = await revealControl(page, 'Walk to Threshold Customs');
  await expect(gate).toHaveAttribute('aria-disabled', 'false');
  await gate.click();

  const customs = page.getByRole('heading', { name: 'Threshold Customs', exact: true });
  const bench = page.getByLabel('Bench connection');
  await bench.selectOption('fiber');
  await clickButton(page, 'Use selected connection');
  await clickButton(page, 'Use the bench instrument');
  const reading = page.getByRole('status', { name: 'Investigation result' });
  const measured = await reading.innerText();
  expect(measured).toContain('-12');

  for (const provider of ['Google', 'GitHub'] as const) {
    await clickButton(page, 'Save');
    const popup = await j.openProvider(provider);
    await clickButton(page, 'Cancel sign-in');
    await expect.poll(() => popup.isClosed()).toBe(true);
    await closeFrame(page);
    await expect(customs).toBeVisible();
    await expect(bench).toHaveValue('fiber');
    await expect(reading).toHaveText(measured);
    expect(j.writes()).toHaveLength(0);
    expect(await local.inspectSlot()).toBeNull();
    expect(await local.inspectSlot('google')).toBeNull();
  }

  await clickButton(page, 'Save');
  const popup = await j.openProvider('GitHub');
  await installCookie(context, (await local.syntheticSession('github')).cookie);
  const reviewedSlot = page.waitForResponse(response =>
    response.url().endsWith('/api/v1/save') && response.request().method() === 'GET', { timeout: 10_000 });
  await j.signalProvider(popup);
  await page.bringToFront();
  const empty = await reviewedSlot;
  expect(empty.status()).toBe(404);
  expect(await empty.headerValue('x-campaign-writes')).toBe('2');
  await expect(dialog(page, 'Save this adventure?')).toBeVisible();
  await clickButton(page, 'Cancel');
  await closeFrame(page);
  await expect(bench).toHaveValue('fiber');
  expect(await local.inspectSlot()).toBeNull();
  expect(j.writes()).toHaveLength(0);

  await j.firstSave();
  const saved = await local.inspectSlot();
  expect(saved).toMatchObject({ revision: 1, snapshot: {
    saveSchemaVersion: 2, episodeId: 'spec002', notebook: { personalNotes: note },
    episodes: { spec001: { roomId: 'spec001:R12', continueOutcome: 'E01' },
      spec002: { activeRun: { roomId: 'spec002:C01', journal: {
        evidence: expect.arrayContaining([expect.objectContaining({ roomId: 'spec002:C01', fields: expect.objectContaining({ bench: 'fiber' }) })]),
      } } } },
  } });
  await closeFrame(page);
  await clickButton(page, 'Walk to Frame Foundry');
  await clickButton(page, 'Look at the press plates');
  const unsaved = await reading.innerText();
  expect(unsaved).toContain('padding');
  await clickButton(page, 'Settings');
  await clickButton(page, 'Log out');
  const requests = j.mutations.length;
  await pressButton(page, 'Cancel');
  expect(j.mutations).toHaveLength(requests);
  await clickButton(page, 'Close settings');
  await closeFrame(page);
  await expect(page.getByRole('heading', { name: 'Frame Foundry', exact: true })).toBeVisible();
  await expect(reading).toHaveText(unsaved);
  expect(await local.inspectSlot()).toEqual(saved);

  await clickButton(page, 'Settings');
  await clickButton(page, 'Log out');
  await pressButton(page, 'Confirm logout');
  await expect(dialog(page, 'Settings')).toContainText('Logout confirmed');
  await clickButton(page, 'Close settings');
  await expect(page.getByRole('heading', { name: 'Network Quest', exact: true })).toBeVisible();
  await expect(page.locator('.nq-city-visit > *')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Personal notes', includeHidden: true })).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toHaveAttribute('aria-disabled', 'true');
  expect(j.writes()).toHaveLength(1);
  expect(j.mutations.filter(request => request.path.endsWith('/logout'))).toHaveLength(1);
  expect(await local.inspectSlot()).toEqual(saved);

  await j.restartBrowser('github');
  await clickButton(j.page, 'Continue');
  await expect(j.page.getByRole('heading', { name: 'Threshold Customs', exact: true })).toBeVisible();
  await expect(j.page.getByLabel('Bench connection')).toHaveValue('fiber');
  expect(await local.inspectSlot()).toEqual(saved);
  expect(j.writes()).toHaveLength(1);
});
