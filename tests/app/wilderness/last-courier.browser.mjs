// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T157 · Earn the missing O05 and sign at W24 on the same disposable campaign.
// The separate Hall driver exercises the 3D scene and the keyboard-only trial.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, firefox } from '@playwright/test';
import { build, preview } from 'vite';
import { paths } from '../../../docs/evidence/spec007/review/hearing-paths.mjs';
import shutdown from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json' with { type: 'json' };

const sources = {};
for (const { label, image } of paths()) {
  if (!label.startsWith('returned/') || !label.endsWith('/E3/core')) continue;
  const accord = label.split('/')[1];
  const ledger = image.episodes.spec007, run = ledger.activeRun, segment = run.activeSegment;
  run.safeState = 'stable-exploration';
  segment.choices['spec007:EW-B2'] = null;
  delete segment.proofs['spec007:O05'];
  segment.journal.evidence = segment.journal.evidence.filter(row =>
    !['spec007:O05', 'spec007:O24', 'spec007:lead-great-crossing'].includes(row.subjectId));
  ledger.collection.itemIds = ledger.collection.itemIds.filter(id => !id.endsWith('quartermasters-invitation'));
  image.outcomeHistory.pop();
  if (accord === 'DUAL') {
    // A second fixture keeps this exact filed IC-E2 under a later IC-E3.
    const { runId, choices, journal, achievementIds } = image.episodes.spec002.activeRun;
    image.episodes.spec002 = { activeRun: shutdown.episodes.spec002.activeRun,
      archivedRuns: [{ runId, choices, journal, achievementIds }] };
    image.outcomeHistory.push(shutdown.outcomeHistory.at(-1));
  }
  sources[accord] = image;
}
const root = await mkdtemp(join(tmpdir(), 'nq-courier-'));
const config = { configFile: 'tests/e2e/support/wilderness/vite.config.ts', logLevel: 'error',
  cacheDir: join(root, 'cache'), build: { outDir: join(root, 'game') }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{ name: 'last-courier', enforce: 'pre', transform(_, id) {
    if (id.endsWith('/tests/e2e/support/wilderness/guest.ts')) return `
      import { mountGuestFieldwork } from './mount.ts';
      import { mountHall, room } from '/src/app/wilderness/W05.ts';
      import { mountHarbor, harborTools } from '/src/app/wilderness/W24.ts';
      import { campaign, read } from '/tests/app/wilderness/hall-campaign.ts';
      const host = campaign(read((${JSON.stringify(sources)})[location.search.slice(1)]));
      const hall = { ...room, mount(ctx) { host.move('atlas', 'W05'); mountHall(ctx, host, {}); } };
      const harbor = { id: 'W24', title: 'The Last Router and the Great Crossing', toolText: harborTools,
        mount(ctx) { host.move('atlas', 'W24'); mountHarbor(ctx, host); } };
      mountGuestFieldwork(document.querySelector('main'), [hall, harbor], hall, {
        onVisit({room}) {
          // Returning to a cached room still requires an admitted arrival.
          if (host.current().episodes.spec007.activeRun.roomId !== 'spec007:' + room) host.move('atlas', room);
        }
      });
      window.inspect = () => ({ image: read(host.current()), installs: host.state.installs });
    `;
  } }] };

async function visit(browser, url, accord, index) {
  const ending = ['The Long Road Home', 'The Living Wilderness', 'The Master of Two Worlds', 'The Responsible Closure'][index - 1];
  const dual = accord === 'DUAL', leak = index === 4 && !dual;
  const viewport = index % 2 ? { width: 1280, height: 720 } : { width: 1440, height: 900 };
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', issue => errors.push(issue.message));
  page.setDefaultTimeout(6000);
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url.origin + '/') && route.request().method() === 'GET') return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  const dialog = page.getByRole('dialog').filter({ visible: true }), letter = dialog.locator('.nq-dispatch');
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const click = name => button(name).click();
  const inspect = () => page.evaluate(() => window.inspect());
  const key = name => page.keyboard.press(name);
  const select = (name, value) => dialog.locator('select[name="' + name + '"]').selectOption(value);
  async function predict(fields) {
    for (const [name, value] of Object.entries(fields)) await dialog.locator('input[name="' + name + '"][value="' + value + '"]').check();
    await dialog.locator('button[type=submit]').click();
  }
  async function checkSource(run, proof) {
    await expect(letter).toContainText('The Last Courier · ' + accord + ' Accord');
    await expect(letter).toContainText('IC-E2 · Original letter filed at C12');
    await expect(letter).toContainText('Birch carried the dispatch. The missing city span stayed on the next shift’s list.');
    await expect(letter).toContainText(dual ? 'Iron City now · IC-E3 seals the Postern' : 'Iron City now · The IC-E2 handover is filed');
    for (const id of [run.runId, run.activeSegment.segmentId, run.origin.sourceRunId, run.origin.verdictId, run.origin.leadId,
      run.activeSegment.choices['spec007:EW-B1'].operationId, 'O05 · ' + proof]) await expect(letter).toContainText(id);
  }
  try {
    await page.goto(url.href + '?' + accord);
    await click(/^Use( U)?$/);
    await click('Use Longshot’s desk');
    const initial = await inspect(), before = initial.image.episodes.spec007.activeRun;
    assert.equal(initial.installs, 0);
    assert.equal(before.activeSegment.proofs['spec007:O05'], undefined);
    await checkSource(before, 'Fieldwork outstanding');
    await predict({ winner: 's24', sourceReason: 'lower-distance-same-prefix' });
    await predict({ members: 'both', memberReason: 'equal-cost-same-ospf-class', stability: 'same-pair-same-path' });
    await predict({ connected: '203.0.113.4/30', adjacency: 'a6' });
    await predict({ route: 'left', reason: 'longest-installed-prefix', adjacency: 'a10' });
    await expect(dialog).toContainText('No frame has left R5');
    assert.deepEqual(await inspect(), initial);
    await click('Release the Last Courier');
    await expect(dialog).toContainText('198.51.100.0/25 via 203.0.113.10');
    await expect(dialog).toContainText('No reply or distant delivery was observed');
    assert.deepEqual(await inspect(), initial);
    for (const [route, reason] of [['s24','outside-more-specific'], ['s0','only-default-matches'],
      ['left','longest-installed-prefix'], ['right','longest-installed-prefix'], ['right','longest-installed-prefix']]) {
      await click('Next packet');
      await predict({ route, reason });
    }
    const filed = await inspect(), segment = filed.image.episodes.spec007.activeRun.activeSegment;
    const rows = segment.journal.evidence.filter(row => row.subjectId === 'spec007:O05'), proof = segment.proofs['spec007:O05'];
    assert.equal(filed.installs, 1);
    assert.equal(rows.length, 8);
    assert.equal(rows[0].stepId, 'courier.prepared');
    assert.equal(rows[0].fields.dst, rows[1].fields.mac);
    assert.equal(rows.at(-1).id, proof);
    assert.deepEqual(rows.at(-1).basisIds, rows.slice(0, -1).map(e => e.id));
    await checkSource(before, proof);
    const paths = dialog.locator('.nq-hall-path');
    await expect(paths).toHaveCount(2);
    await expect(paths.nth(0)).toContainText('Courier · 192.0.2.31 → 198.51.100.7 · 198.51.100.0/25 via 203.0.113.10');
    await expect(paths.nth(1)).toContainText('Final test · 192.0.2.32 → 198.51.100.7 · 198.51.100.0/25 via 203.0.113.26');
    await key('Escape');
    await click('Game');
    await click(/^W24 ·/);
    await expect(page.locator('.nq-guest-stage')).toContainText('23/23 proofs');
    await click(/^Use( U)?$/);
    await click('Use Last Router');
    if (index !== 4) await select('summary', 'restored');
    if (index === 1) await select('route', 's32');
    else if (!leak) await select('policy', 'reject');
    if (index === 3) await select('families', 'both');
    await select('prediction', leak ? 'P' : 'L');
    await click('Send the letter');
    if (index === 4) {
      for (const field of ['risk','finding','retest']) await select(field, leak ? 'leak' : 'gap');
      await click('Prepare report for Atlas');
    }
    await click('Review ' + ending);
    await expect(letter).toHaveCount(0);
    await expect(button('Back to preparation')).toBeFocused();
    assert.equal((await inspect()).installs, 1);
    await key('Tab');
    await expect(button('Sign ' + ending)).toBeFocused();
    await key('Enter');
    await checkSource(before, proof);
    const signed = await inspect(), after = signed.image.episodes.spec007.activeRun;
    const verdict = after.activeSegment.choices['spec007:EW-B2'];
    assert.equal(signed.installs, 2);
    assert.equal(verdict.option, 'spec007:EW-E' + index);
    assert.equal(verdict.proofIds[4], proof);
    assert.deepEqual(after.origin, before.origin);
    assert.deepEqual(after.activeSegment.choices['spec007:EW-B1'], before.activeSegment.choices['spec007:EW-B1']);
    for (const level of ['spec001', 'spec002']) assert.deepEqual(signed.image.episodes[level], initial.image.episodes[level]);
    await expect(letter.getByRole('heading')).toContainText(ending);
    await expect(letter).toContainText(verdict.operationId);
    const text = await letter.innerText();
    assert.equal(text.includes('The courier follows your finger back to M'), index !== 4);
    assert.equal(text.includes('The courier slips a copy of your report'), index === 4);
    assert.equal(text.includes('IPv4 · Out M → G → L → H · Reply H → L → R → G → M'), index !== 4);
    assert.equal(text.includes('IPv6 · Out'), index === 3);
    assert.equal(text.includes('verified NAT64 in both directions'), index === 3);
    if (index === 1) assert.match(text, /floating backup .* leak remains unfiltered/);
    else if (index === 4) assert.ok(text.includes(leak ? 'Delivery remains unverified' : 'The return remains unverified'));
    else assert.ok(text.includes(dual ? 'EIGRP switched to a feasible successor' : 'OSPF recalculated the shortest paths'));
    await letter.evaluate(e => e.scrollIntoView({ block: 'start' }));
    if (process.argv[2]) await page.screenshot({ animations: 'disabled',
      path: join(process.argv[2], [browser.browserType().name(), accord, 'E' + index].join('-') + '.png') });
    await click('Continue');
    await expect(dialog).toContainText('Quartermaster’s Invitation');
    await expect(dialog).toContainText('future boundary');
    await key('Escape');
    await click('Game');
    await click(/^W05 ·/);
    await click(/^Use( U)?$/);
    await click('Use Longshot’s desk');
    await checkSource(before, proof);
    await expect(letter).toContainText(ending);
    await expect(letter).toContainText(verdict.operationId);
    await expect(paths.nth(0)).toContainText('203.0.113.10 on Gi0/1 · a10');
    await expect(dialog).toContainText('At R5 we recorded only local sends');
    await expect(button('Release the Last Courier')).toHaveCount(0);
    assert.equal((await inspect()).installs, 2);
    console.log(browser.browserType().name(), browser.version(), accord, ending, 'passed');
  } finally {
    await context.close();
    assert.deepEqual(errors, []);
  }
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
        for (const accord of ['Link-State', 'DUAL']) for (const index of [1, 2, 3, 4]) await visit(browser, url, accord, index);
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
} finally { await rm(root, { recursive: true, force: true }); }
