// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Play W01 and W24. The shared driver supplies the other proofs and Accord,
// then presents the retired ending in a new, unsigned, in-memory visit.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { runPosternHearings, signHearing } from './postern-hearing.mjs';

await runPosternHearings(['minimum'], async (page, engine, _route, accord, index) => {
  const inspect = () => page.evaluate(() => window.inspect());
  const dialog = page.getByRole('dialog').filter({ visible: true });
  const letter = dialog.locator('.nq-dispatch');
  const press = name => page.getByRole('button', { name, exact: typeof name === 'string' }).press('Enter');
  const choose = (key, value) => dialog.locator('input[name="' + key + '"][value="' + value + '"]').check();
  async function fold(container, title) {
    await container.getByText(title, { exact: true }).press('Enter');
  }
  async function audit() {
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth));
    const report = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(report.violations.map(issue => [issue.id, issue.nodes[0].target]), []);
  }
  async function shot(label, anchor = letter) {
    if (!process.argv[2]) return;
    await anchor.evaluate(e => e.scrollIntoView({ block: 'start' }));
    await page.screenshot({ animations: 'disabled', path: join(process.argv[2],
      [engine, accord, 'E' + index, label].join('-') + '.png') });
  }
  const delivered = index !== 4;
  function result(text) {
    assert.equal(text.includes('Atlas fills the blank page with the outward journey and the answer'), delivered);
    assert.equal(text.includes('Atlas writes “Journey unverified”'), !delivered);
    assert.equal(text.includes('IPv4 · Out M → G → L → H · Reply H → L → R → G → M'), delivered);
    assert.equal(text.includes('IPv6 · Out M → G → L → H · Reply H → L → R → G → M'), index === 3);
    assert.equal(text.includes('NAT64 in both directions'), index === 3);
    if (index === 1) assert.match(text, /tracked route .* floating backup .* leak remains unfiltered/);
    else if (delivered) assert.ok(text.includes(accord === 'DUAL'
      ? 'EIGRP switched to a feasible successor' : 'OSPF recalculated the shortest paths'));
    else assert.ok(text.includes(accord === 'Link-State'
      ? 'G chose the leaked /25. Delivery remains unverified. Filter the leak and test both ways.'
      : 'H received the letter. The return remains unverified. Restore the missing summary at L and test both ways.'));
    assert.ok(text.includes('Unstamped example from Atlas. No city receipt.'));
    assert.ok(text.includes('It earns no Underworld or Iron City achievement.'));
    assert.doesNotMatch(text, /C12 receipt|Source city run|Hall verdict|Shutdown verdict|The Postmistress/);
  }

  await expect(page.locator('.nq-guest-stage')).toContainText('The Blank Atlas');
  const initial = await inspect(), before = initial.image.episodes.spec007.activeRun;
  const { origin, activeSegment } = before, charter = activeSegment.choices['spec007:EW-B1'];
  assert.equal(initial.installs, 0);
  assert.deepEqual(origin, { kind: 'direct' });
  assert.equal(activeSegment.proofs['spec007:O01'], undefined);
  assert.equal(charter.option, accord);
  const register = async () => {
    await press('Look at NQ letter');
    await press(/^Use( U)?$/);
    await press('Use NQ letter');
    await expect(dialog.getByRole('status', { name: 'First hop draft' })).toHaveText('Sender · blank → Local gateway · blank');
    await expect(letter).toContainText('O01 · Fieldwork outstanding');
    await expect(dialog.locator('input[name=oldReceipt]')).toHaveCount(0);
  };
  await register();
  await expect(letter.getByRole('heading')).toHaveText('The Blank Atlas · ' + accord + ' Accord');
  await choose('sender', '192.0.2.1');
  await choose('gateway', '192.0.2.31');
  await press('Swap sender and gateway');
  await press('Hand the letter to Gary');
  await press(/^Talk( T)?$/);
  await press('Talk to ARP Seal');
  await expect(page.locator('.nq-shell-status')).toContainText('No request leaves.');
  await press(/^Use( U)?$/);
  await press('Use ARP Seal');
  await choose('nextHop', '203.0.113.2');
  await press('Ask the Seal to resolve it');
  await press('Inspect attempt');
  await expect(letter).toContainText('198.51.100.7 is beyond Gi0/1. No ARP request went out for it.');
  await expect(letter).toContainText('203.0.113.2 uses 02:00:00:00:30:02 on Gi0/1');
  await expect(letter).toContainText('O01 · Fieldwork outstanding');
  await page.keyboard.press('Escape');
  await press('Use NQ letter');
  await expect(dialog).toContainText('On the test link');
  await choose('arrivingDestinationMac', '02:00:00:00:10:01');
  await press('Next choice');
  await choose('departingDestinationMac', '02:00:00:00:30:02');
  await choose('departingSourceMac', '02:00:00:00:30:01');
  await press('Next choice');
  await choose('sourceIp', '192.0.2.31');
  await choose('destinationIp', '198.51.100.7');
  await press('Next choice');
  await choose('ttl', '63');
  assert.deepEqual(await inspect(), initial);
  await press('Seal and send');
  await expect(dialog).toContainText('isolated Wilderness link');
  await expect(dialog).toContainText('Remote delivery is unverified by this one-hop test.');
  const filed = await inspect(), segment = filed.image.episodes.spec007.activeRun.activeSegment;
  const evidence = segment.journal.evidence.filter(e => e.subjectId === 'spec007:O01'), proof = segment.proofs['spec007:O01'];
  assert.equal(filed.installs, 1);
  assert.deepEqual(evidence[0].fields, { sender: '192.0.2.31', gateway: '192.0.2.1', letter: 'supplied' });
  assert.deepEqual(evidence.map(e => e.stepId), ['register', 'seal.refused', 'postern-1#16', 'postern-1#18']);
  assert.equal(evidence.at(-1).id, proof);
  assert.deepEqual(evidence.at(-1).basisIds, evidence.slice(0, -1).map(e => e.id));
  await expect(letter).toContainText('O01 · ' + proof);
  if (index === 1) await shot('filed');

  const ending = await signHearing(page, accord, index);
  const signed = await inspect(), after = signed.image.episodes.spec007.activeRun;
  const verdict = after.activeSegment.choices['spec007:EW-B2'];
  assert.equal(signed.installs, 2);
  assert.equal(verdict.option, 'spec007:EW-E' + index);
  assert.equal(verdict.proofIds[0], proof);
  assert.deepEqual(after.origin, origin);
  assert.deepEqual(after.activeSegment.choices['spec007:EW-B1'], charter);
  assert.deepEqual(signed.image.outcomeHistory, [...initial.image.outcomeHistory, { episodeId: 'spec007',
    runId: before.runId, segmentId: activeSegment.segmentId, operationId: verdict.operationId }]);
  for (const realm of ['spec001', 'spec002']) assert.deepEqual(signed.image.episodes[realm], initial.image.episodes[realm]);
  const refs = [before.runId, activeSegment.segmentId, charter.operationId, proof, verdict.operationId];
  await expect(letter.getByRole('heading')).toHaveText('The Blank Atlas · ' + accord + ' Accord · ' + ending);
  await fold(letter, 'Dispatch record');
  const text = await letter.innerText();
  for (const ref of refs) assert.ok(text.includes(ref));
  result(text);
  await fold(letter, 'Dispatch record');
  if (index === 1 || index === 4) await audit();
  await shot('return');
  await press('Continue');
  for (const words of ['Quartermaster’s Invitation', 'future boundary', 'The Blank Atlas · Atlas’s unstamped letter · Field test only',
    'No C12 receipt for this letter.', 'No current city ruling.', delivered ? 'IPv4 · verified' : 'IPv4 · not verified',
    index === 3 ? 'IPv6 · verified' : 'IPv6 · not verified']) await expect(dialog).toContainText(words);
  if (!delivered) await expect(dialog).toContainText('The onward question stays open.');
  await page.keyboard.press('Escape');
  await press('Game');
  await press(/^W01 ·/);
  await press('Compare envelopes');
  await expect(letter).toContainText(ending);
  await expect(dialog).toContainText('Remote delivery is unverified by this one-hop test.');
  await expect(letter).toContainText('203.0.113.2 uses 02:00:00:00:30:02 on Gi0/1');
  for (const ref of refs) await expect(letter).toContainText(ref);
  if (index === 3) await shot('revisit');
  assert.equal((await inspect()).installs, 2);

  await page.evaluate(() => window.openArchive());
  const fresh = await inspect(), replay = fresh.image.episodes.spec007.activeRun;
  assert.notEqual(replay.runId, before.runId);
  assert.deepEqual(replay.origin, origin);
  assert.deepEqual(replay.activeSegment.proofs, {});
  await register();
  await expect(letter.getByRole('heading')).toHaveText('The Blank Atlas');
  await expect(letter).toContainText('Historical exercise. Repeating the dispatch grants no crossing.');
  const current = letter.locator('details').first();
  await expect(current).toContainText('Expedition · ' + replay.runId);
  await expect(current).toContainText('O01 · Fieldwork outstanding');
  for (const ref of refs) await expect(current).not.toContainText(ref);
  await fold(letter, 'Archived endings · 1');
  const label = 'Run 1 · Segment 1 · The Blank Atlas · ' + accord + ' Accord · ' + ending;
  const archived = letter.locator('details > details').filter({ has: page.getByText(label, { exact: true }) });
  await fold(archived, label);
  await fold(archived, 'Earlier dispatch record');
  const old = await archived.innerText();
  result(old);
  for (const ref of refs) assert.ok(old.includes(ref));
  assert.ok(!old.includes(replay.runId));
  if (index === 4) {
    await audit();
    await shot('history', archived);
  }
  assert.deepEqual(await inspect(), fresh);
});
