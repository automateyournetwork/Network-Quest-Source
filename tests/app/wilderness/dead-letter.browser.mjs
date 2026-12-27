// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { runPosternHearings, signHearing } from './postern-hearing.mjs';

await runPosternHearings(['archive', 'compact'], async (page, engine, route, accord, index) => {
  const copy = route === 'archive', delivered = index !== 4;
  const inspect = () => page.evaluate(() => window.inspect());
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const click = name => button(name).click();
  const dialog = page.getByRole('dialog').filter({ visible: true }), dispatch = dialog.locator('.nq-dispatch');
  async function predict(fields, submit) {
    for (const [name, value] of Object.entries(fields)) {
      await dialog.locator('input[name="' + name + '"][value="' + value + '"]').check();
    }
    await click(submit);
  }
  const shot = async label => {
    if (process.argv[2]) await page.screenshot({ animations: 'disabled',
      path: join(process.argv[2], [engine, route, accord, 'E' + index, label].join('-') + '.png') });
  };

  await expect(page.locator('.nq-guest-stage')).toContainText('The Dead Letter');
  const initial = await inspect(), before = initial.image.episodes.spec007.activeRun;
  const { origin, activeSegment } = before;
  const charter = activeSegment.choices['spec007:EW-B1'];
  assert.equal(initial.installs, 0);
  assert.equal(activeSegment.proofs['spec007:O01'], undefined);
  assert.equal(origin.letter, copy ? 'copy' : 'example');
  assert.equal(charter.option, accord);
  async function checkSource(proof) {
    await expect(dispatch).toContainText('The Dead Letter · ' + accord + ' Accord');
    await expect(dispatch).toContainText(copy ? 'Archived copy. The old receipt covers only the local gateway.'
      : 'Supplied example. Old receipt left blank.');
    await expect(dispatch).toContainText('The field test sent no packet through the isolated city');
    await expect(dispatch).toContainText('Iron City now · IC-E3 seals the Postern in both directions');
    const record = dispatch.locator('details').first();
    await record.locator('summary').click();
    const text = await record.innerText();
    for (const label of ['Expedition · ' + before.runId, 'Segment · ' + activeSegment.segmentId,
      'Source city run · ' + origin.sourceRunId, 'Hall verdict · ' + origin.verdictId,
      'Shutdown run · ' + origin.shutdownRunId, 'Shutdown verdict · ' + origin.shutdownVerdictId,
      'O01 · ' + proof, accord + ' Accord · ' + charter.operationId]) assert.ok(text.includes(label), label);
    assert.equal(text.includes('C12 receipt'), copy);
    if (copy) assert.ok(text.includes('C12 receipt · ' + origin.leadId));
    else assert.equal(origin.leadId, null);
    await record.locator('summary').click();
  }
  if (index === 1) await shot('opening');
  await click('Look at NQ letter');
  await click(/^Use( U)?$/);
  await click('Use NQ letter');
  await checkSource('Fieldwork outstanding');
  if (index === 1) await shot('drawers');
  await predict({ oldReceipt: copy ? 'prior service only' : 'none', transmission: 'fresh isolated test' }, 'Separate the records');
  await expect(dialog).toContainText(copy ? 'The old stamp stays in the archive' : 'The receipt stays blank');
  await predict({ sender: '192.0.2.31', gateway: '192.0.2.1' }, 'Hand the letter to Gary');
  await click(/^Talk( T)?$/);
  await click('Talk to ARP Seal');
  await expect(page.locator('.nq-shell-status')).toContainText('No request leaves');
  await click(/^Use( U)?$/);
  await click('Use ARP Seal');
  await predict({ nextHop: '203.0.113.2' }, 'Ask the Seal to resolve it');
  await click('Use NQ letter');
  await expect(dialog).toContainText('On the test link');
  await predict({ arrivingDestinationMac: '02:00:00:00:10:01' }, 'Next choice');
  await predict({ departingDestinationMac: '02:00:00:00:30:02', departingSourceMac: '02:00:00:00:30:01' }, 'Next choice');
  await predict({ sourceIp: '192.0.2.31', destinationIp: '198.51.100.7' }, 'Next choice');
  assert.deepEqual(await inspect(), initial);
  await predict({ ttl: '63' }, 'Seal and send');
  await expect(dialog).toContainText('isolated Wilderness link');
  await expect(dialog).toContainText('Remote delivery is unverified');
  const filed = await inspect(), segment = filed.image.episodes.spec007.activeRun.activeSegment;
  const rows = segment.journal.evidence.filter(row => row.subjectId === 'spec007:O01'), proof = segment.proofs['spec007:O01'];
  assert.equal(filed.installs, 1);
  assert.equal(rows[0].fields.letter, origin.letter);
  assert.deepEqual(rows.map(row => row.stepId), ['register', 'seal.refused', 'postern-1#16', 'postern-1#18']);
  assert.equal(rows.at(-1).id, proof);
  assert.deepEqual(rows.at(-1).basisIds, rows.slice(0, -1).map(row => row.id));
  await checkSource(proof);
  if (index === 1) await shot('filed');

  const ending = await signHearing(page, accord, index);
  await checkSource(proof);
  const result = await inspect(), after = result.image.episodes.spec007.activeRun;
  const verdict = after.activeSegment.choices['spec007:EW-B2'];
  assert.equal(result.installs, 2);
  assert.equal(verdict.option, 'spec007:EW-E' + index);
  assert.equal(verdict.proofIds[0], proof);
  assert.deepEqual(after.origin, origin);
  assert.deepEqual(after.activeSegment.choices['spec007:EW-B1'], charter);
  for (const realm of ['spec001', 'spec002']) assert.deepEqual(result.image.episodes[realm], initial.image.episodes[realm]);
  await expect(dispatch).toContainText(verdict.operationId);
  const text = await dispatch.innerText();
  assert.equal(text.includes('The Postmistress files your round trip'), delivered);
  assert.equal(text.includes('The Postmistress files a copy of your field report'), !delivered);
  assert.equal(text.includes('IPv4 · Out M → G → L → H · Reply H → L → R → G → M'), delivered);
  assert.equal(text.includes('IPv6 · Out'), index === 3);
  assert.equal(text.includes('verified NAT64 in both directions'), index === 3);
  if (index === 1) assert.match(text, /floating backup .* leak remains unfiltered/);
  else if (!delivered) assert.ok(text.includes(accord === 'Link-State' ? 'Delivery remains unverified' : 'The return remains unverified'));
  else assert.ok(text.includes(accord === 'DUAL' ? 'EIGRP switched to a feasible successor' : 'OSPF recalculated the shortest paths'));
  await dispatch.evaluate(e => e.scrollIntoView({ block: 'start' }));
  await shot('return');
  await click('Continue');
  await expect(dialog).toContainText('Quartermaster’s Invitation');
  await expect(dialog).toContainText('future boundary');
  await expect(dialog).toContainText('Field test only');
  await expect(dialog).toContainText(copy ? 'C12 receipt · “' : 'No C12 receipt for this letter.');
  await expect(dialog).toContainText('IC-E3 keeps the Postern sealed in both directions');
  await expect(dialog).toContainText(delivered ? 'IPv4 · verified' : 'IPv4 · not verified');
  await page.keyboard.press('Escape');
  await click('Game');
  await click(/^W01 ·/);
  await click('Compare envelopes');
  await checkSource(proof);
  await expect(dispatch).toContainText(ending);
  await expect(dispatch).toContainText(verdict.operationId);
  await expect(dialog.getByRole('table', { name: 'Across this router' })).toContainText('8f74');
  if (index === 4) await shot('revisit');
  assert.equal((await inspect()).installs, 2);

  await page.evaluate(() => window.openArchive());
  const fresh = await inspect(), replay = fresh.image.episodes.spec007.activeRun;
  assert.equal(fresh.installs, 0);
  assert.notEqual(replay.runId, before.runId);
  assert.deepEqual(replay.origin, origin);
  assert.deepEqual(replay.activeSegment.proofs, {});
  await click('Look at NQ letter');
  await click(/^Use( U)?$/);
  await click('Use NQ letter');
  await expect(dispatch.getByRole('heading')).toHaveText('The Dead Letter');
  const current = dispatch.locator('details').first();
  await current.locator('summary').click();
  await expect(current).toContainText('Expedition · ' + replay.runId);
  await expect(current).toContainText('O01 · Fieldwork outstanding');
  await expect(current).not.toContainText(verdict.operationId);
  await current.locator('summary').click();
  await dispatch.getByText('Archived endings · 1', { exact: true }).click();
  const label = 'Run 1 · Segment 1 · The Dead Letter · ' + accord + ' Accord · ' + ending;
  const prior = dispatch.locator('details > details').filter({ has: page.getByText(label, { exact: true }) });
  const summary = prior.getByText(label, { exact: true });
  await summary.click();
  await prior.getByText('Earlier dispatch record', { exact: true }).click();
  const saved = await prior.innerText();
  for (const id of [before.runId, activeSegment.segmentId, origin.sourceRunId, origin.verdictId,
    origin.shutdownRunId, origin.shutdownVerdictId, proof, charter.operationId, verdict.operationId]) assert.ok(saved.includes(id), id);
  assert.equal(saved.includes('C12 receipt'), copy);
  assert.ok(saved.includes(copy ? 'C12 receipt · ' + origin.leadId : 'Old receipt left blank.'));
  assert.equal(saved.includes('Reply H → L → R → G → M'), delivered);
  assert.equal(saved.includes('unverified'), !delivered);
  await expect(button('Separate the records')).toBeEnabled();
  assert.deepEqual(await inspect(), fresh);
  if (index === 4) {
    await summary.evaluate(e => e.scrollIntoView({ block: 'start' }));
    await shot('history');
  }
});
