// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T157 · Discard the supplied O01 and ending. Only two rooms are played.
// The other 22 proofs, prior visits, X1, X2, X6 and Accord come from T059.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { paths } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';

function hearingSources(routes) {
  const sources = {};
  for (const { label, image } of paths()) {
    const [route, accord] = label.split('/');
    if (!routes.includes(route) || !label.endsWith('/E3/core')) continue;
    const ledger = image.episodes.spec007, run = ledger.activeRun, segment = run.activeSegment;
    run.safeState = 'stable-exploration';
    segment.choices['spec007:EW-B2'] = null;
    delete segment.proofs['spec007:O01'];
    // The sample's TTL hypothesis cites the removed failed attempt.
    // Start this synthetic test without that attempt's notes or assistance.
    Object.assign(segment.journal, { hypotheses: [], assistance: [], personalNotes: '' });
    segment.journal.evidence = segment.journal.evidence.filter(row =>
      !['spec007:O01', 'spec007:O24', 'spec007:lead-great-crossing'].includes(row.subjectId));
    ledger.collection.itemIds = ledger.collection.itemIds.filter(id => !id.endsWith('quartermasters-invitation'));
    image.outcomeHistory.pop();
    sources[route + '/' + accord] = image;
  }
  assert.equal(Object.keys(sources).length, routes.length * 2);
  return sources;
}

function entry(sources) {
  return `
    import { mountGuestFieldwork } from './mount.ts';
    import { mountPostern, room } from '/src/app/wilderness/W01.ts';
    import { mountHarbor, harborTools } from '/src/app/wilderness/W24.ts';
    import { previewWildernessReplay } from '/src/state/wilderness/run.ts';
    import { campaign, read } from '/tests/app/wilderness/hall-campaign.ts';
    const host = campaign(read((${JSON.stringify(sources)})[location.search.slice(1)]));
    const root = document.querySelector('main');
    let leaveCounter, leaveHarbor;
    const counter = { ...room, mount(ctx) { host.move('atlas', 'W01'); leaveCounter = mountPostern(ctx, host); } };
    const harbor = { id: 'W24', title: 'The Last Router and the Great Crossing', toolText: harborTools,
      mount(ctx) { host.move('atlas', 'W24'); leaveHarbor = mountHarbor(ctx, host); } };
    const unmount = mountGuestFieldwork(root, [counter, harbor], counter, {
      onVisit({room}) {
        if (host.current().episodes.spec007.activeRun.roomId !== 'spec007:' + room) host.move('atlas', room);
      }
    });
    window.inspect = () => ({ image: read(host.current()), installs: host.state.installs });
    // Read a retired dispatch in a separate, unsigned W01 visit. This
    // supplies a local history fixture, without exercising a replay UI.
    window.openArchive = () => {
      const signed = host.current(), activity = signed.episodes.spec007.activeRun.safeState;
      const preview = previewWildernessReplay(signed, activity, 'replay');
      if (!preview.ok) throw Error(preview.reason);
      const replay = preview.decide(signed, activity, { kind: 'confirm', operationId: crypto.randomUUID(),
        runId: crypto.randomUUID(), segmentId: crypto.randomUUID() });
      if (!replay.ok) throw Error(replay.reason);
      unmount();
      leaveCounter();
      leaveHarbor();
      root.replaceChildren();
      const fresh = campaign(read(replay.snapshot));
      const desk = { ...room, mount(ctx) { mountPostern(ctx, fresh); } };
      mountGuestFieldwork(root, [desk], desk);
      window.inspect = () => ({ image: read(fresh.current()), installs: fresh.state.installs });
    };
  `;
}

export async function runPosternHearings(routes, exercise) {
  const sources = hearingSources(routes);
  const root = await mkdtemp(join(tmpdir(), 'nq-postern-hearing-'));
  const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
    cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
    plugins: [{ name: 'postern-hearing', enforce: 'pre', transform(_, id) {
      if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return entry(sources);
    } }] };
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
          for (const source of Object.keys(sources)) for (const index of [1, 2, 3, 4]) {
            const [route, accord] = source.split('/');
            const viewport = index % 2 ? { width: 1280, height: 720 } : { width: 1440, height: 900 };
            const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
            const page = await context.newPage(), errors = [];
            page.on('pageerror', issue => errors.push(issue.message));
            page.setDefaultTimeout(6000);
            await context.route('**/*', request => {
              if (request.request().url().startsWith(url.origin + '/') && request.request().method() === 'GET') return request.continue();
              errors.push('Unexpected request');
              return request.abort();
            });
            try {
              await page.goto(url.href + '?' + source);
              await exercise(page, engine.name(), route, accord, index);
              console.log(engine.name(), browser.version(), route, accord, 'EW-E' + index, 'passed');
            } finally {
              await context.close();
              assert.deepEqual(errors, []);
            }
          }
        } finally { await browser.close(); }
      }
    } finally { await server.close(); }
  } finally { await rm(root, { recursive: true, force: true }); }
}

export async function signHearing(page, accord, index) {
  const ending = ['The Long Road Home', 'The Living Wilderness', 'The Master of Two Worlds', 'The Responsible Closure'][index - 1];
  const leak = index === 4 && accord === 'Link-State';
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const dialog = page.getByRole('dialog').filter({ visible: true });
  const select = (name, value) => dialog.locator('select[name="' + name + '"]').selectOption(value);
  await page.keyboard.press('Escape');
  await button('Game').click();
  await button(/^W24 ·/).click();
  await expect(page.locator('.nq-guest-stage')).toContainText('23/23 proofs');
  await button(/^Use( U)?$/).click();
  await button('Use Last Router').click();
  if (index !== 4) await select('summary', 'restored');
  if (index === 1) await select('route', 's32');
  else if (!leak) await select('policy', 'reject');
  if (index === 3) await select('families', 'both');
  await select('prediction', leak ? 'P' : 'L');
  await button('Send the letter').click();
  if (index === 4) {
    for (const field of ['risk','finding','retest']) await select(field, leak ? 'leak' : 'gap');
    await button('Prepare report for Atlas').click();
  }
  await button('Review ' + ending).click();
  await expect(dialog.locator('.nq-dispatch')).toHaveCount(0);
  await expect(button('Back to preparation')).toBeFocused();
  assert.equal(await page.evaluate(() => window.inspect().installs), 1);
  await page.keyboard.press('Tab');
  await expect(button('Sign ' + ending)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.locator('.nq-dispatch').getByRole('heading')).toContainText(ending);
  return ending;
}
