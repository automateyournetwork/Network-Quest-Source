// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import source from '../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json' with { type:'json' };
import { authorize, openWildernessAccount } from './support/wilderness/account';

test.use({ trace:'off', screenshot:'off', video:'off' });
const entry = fileURLToPath(new URL('./support/wilderness/resume-page.ts', import.meta.url));
const streets = ['C12','C11','C09','C07','C06','C04','C03','C02','C01','R12'];
const roads = ['W02','W03','W04','W05','W06','W05','W07','W08','W09'];
const prefix = source.episodes.spec007.archivedRuns[0]!;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact:true });
const act = (page: Page, name: string) => button(page, name).press('Enter');
async function differentSessions(a: Page, b: Page) {
  const session = async (p: Page) => (await p.context().cookies(p.url()))
    .find(cookie => cookie.name === '__Secure-nq_session' && cookie.httpOnly && cookie.secure)?.value;
  const [left, right] = await Promise.all([session(a), session(b)]);
  return Boolean(left && right && left !== right);
}

async function at(page: Page, code: string, revision: number) {
  const episode = code[0] === 'C' ? 'spec002' : code[0] === 'R' ? 'spec001' : 'spec007';
  const id = episode + ':' + code;
  await expect(page.getByRole('heading', { name:id, exact:true })).toBeVisible();
  await expect(page.getByText(id + '.entry · stable-exploration · revision ' + revision, { exact:true })).toBeVisible();
  await expect(page.getByText(source.notebook.personalNotes, { exact:true })).toBeVisible();
  await expect(page.getByText('Active party · spec001:CH19, spec001:CH04', { exact:true })).toBeVisible();
}

async function walk(page: Page, route: string[], revision: number) {
  for (const room of route) {
    await act(page, 'Walk to ' + room);
    await at(page, room, revision);
  }
}

async function tryMigration(page: Page, action: string) {
  const sent = page.waitForResponse(res => res.url().endsWith('/save') && res.request().method() === 'PUT');
  await act(page, action);
  return sent;
}

for (const [provider,option] of [['google','Link-State'], ['github','DUAL']] as const) {
  test('T076 · migrate, cross all three realms and recover ' + option + ' · ' + provider, async ({ browserName }) => {
    test.setTimeout(75_000);
    if (browserName !== 'chromium' && browserName !== 'firefox') throw Error('Unexpected project.');
    const local = await openWildernessAccount(browserName, entry, 'resume');
    const inspect = () => local.inspect(provider);
    const other = provider === 'github' ? 'google' : 'github';
    try {
      const untouched = await local.inspect(other);
      // T053ApiFixture.account creates one authenticated private seed session
      // for the PHP fixture. Neither browser receives that session.
      const baseline = await local.sessions(provider);
      expect(baseline).toBe(1);
      const first = await local.client();
      await authorize(first, provider, 'Approve');
      await act(first, 'Save two-realm sample');
      await expect(button(first, 'Continue')).toBeVisible();
      expect(await local.sessions(provider)).toBe(baseline + 1);
      const original = await inspect();
      if (!('city_runs' in original && 'city_operations' in original)) throw Error('Missing city row digests.');
      expect(original).toMatchObject({ revision:1, saves:{ rows:1 }, write_receipts:{ rows:1 },
        city_runs:{ rows:2 }, wilderness_segments:{ rows:0 }, wilderness_operations:{ rows:0 } });
      const previous = first.waitForResponse(res => res.url().endsWith('/save') && res.request().method() === 'GET');
      await act(first, 'Continue');
      const old = (await (await previous).json()).snapshot;
      expect(old).toMatchObject({ saveSchemaVersion:2, contentVersion:'2.0.0', episodeId:'spec002',
        adventureId:source.adventureId, player:source.player, notebook:source.notebook });
      expect(old.episodes.spec007).toBeUndefined();
      expect(old.outcomeHistory).toEqual(source.outcomeHistory.filter(event => event.episodeId !== 'spec007'));
      await at(first, 'C12', 1);
      // C12 to the outer Postern, back through Customs and the earned R12
      // Threshold, then all the way back out into the same expedition.
      await walk(first, ['W01', ...streets, ...streets.slice(0,-1).reverse(), 'W01', ...roads], 1);
      await expect(first.getByText('Journal ' + prefix.activeSegment.segmentId + ' · 28 readings')).toBeVisible();
      await expect(first.getByText('Accord unsigned')).toBeVisible();
      expect(await inspect()).toEqual(original);
      // Change one component of a real request each time. Both responses
      // come from the same PHP handler. Never alter the in-memory campaign.
      for (const [action,status,code] of [
        ['Test wrong generation',409,'launch-generation-changed'], ['Test altered notes',422,'invalid-save'],
      ] as const) {
        const denied = await tryMigration(first, action);
        expect(denied.status()).toBe(status);
        expect((await denied.json()).code).toBe(code);
        await expect(first.getByRole('status')).toHaveText('Save was not confirmed.');
        await at(first, 'W09', 1);
        expect(await inspect()).toEqual(original);
      }
      const migrated = await tryMigration(first, 'Save migrated expedition');
      const key = await migrated.request().headerValue('idempotency-key');
      expect(key).toMatch(/^[0-9A-F-]{36}$/);
      expect(await migrated.json()).toMatchObject({ requestId:key, committedRevision:2, replayed:false });
      await expect(first.getByRole('status')).toHaveText('Saved before signing.');
      const manual = await inspect();
      expect(manual).toMatchObject({ revision:2, saves:{ rows:1 }, write_receipts:{ rows:2 },
        city_runs:original.city_runs, city_operations:original.city_operations, campaign_save_parts:{ rows:0 },
        wilderness_segments:{ rows:1 }, wilderness_operations:{ rows:0 }, wilderness_observations:{ rows:28 } });
      const review = 'Review ' + option + ' Accord';
      await act(first, review);
      await expect(button(first, 'Back to preparation')).toBeFocused();
      await first.keyboard.press('Escape');
      expect(await inspect()).toEqual(manual);
      await act(first, review);
      const signed = first.waitForResponse(res => res.url().endsWith('/resume/choice'));
      await act(first, 'Sign the ' + option + ' Accord');
      const response = await signed;
      expect(response.status()).toBe(200);
      const receipt = await response.json();
      expect(receipt).toMatchObject({ revision:2, adventureId:source.adventureId, runId:prefix.runId,
        segmentId:prefix.activeSegment.segmentId, action:'spec007:EW-B1', signature:{ option,
          warningVersion:1, proofId:prefix.activeSegment.proofs['spec007:O09'], operationId:receipt.operationId } });
      const label = 'Signed ' + option + ' Accord · ' + receipt.operationId;
      await expect(first.getByText(label)).toBeVisible();
      const committed = await inspect();
      expect(committed).toMatchObject({ ...manual, wilderness_segments:{ rows:1 }, wilderness_operations:{ rows:1 } });
      const second = await local.client();
      expect(second.context() !== first.context()).toBe(true);
      await authorize(second, provider, 'Approve');
      await expect(button(second, 'Continue')).toBeVisible();
      expect(await local.sessions(provider)).toBe(baseline + 2);
      expect(await differentSessions(first, second)).toBe(true);
      for (const tab of [second, first]) {
        if (tab === first) await first.reload();
        const saved = tab.waitForResponse(res => res.url().endsWith('/save') && res.request().method() === 'GET');
        const evidence = tab.waitForResponse(res => res.url().endsWith('/resume/decisions'));
        await act(tab, 'Continue');
        const wire = (await (await saved).json()).snapshot;
        expect(wire).toMatchObject({ adventureId:old.adventureId, saveSchemaVersion:3, contentVersion:'3.0.0' });
        expect(wire.episodes.spec001).toEqual(old.episodes.spec001);
        expect(wire.episodes.spec002).toEqual(old.episodes.spec002);
        expect(wire.player).toEqual(old.player);
        expect(wire.notebook).toEqual(old.notebook);
        expect(wire.outcomeHistory).toEqual(old.outcomeHistory);
        expect(wire.episodes.spec007.activeRun.origin).toEqual(prefix.origin);
        const segment = wire.episodes.spec007.activeRun.activeSegment;
        expect(segment.choices).toEqual({ 'spec007:EW-B1':null, 'spec007:EW-B2':null });
        expect(segment.journal.evidence).toEqual(prefix.activeSegment.journal.evidence.slice(0,28));
        const recovered = await (await evidence).json();
        expect(recovered).toMatchObject({ revision:2, savedEpoch:0, epoch:1, missingObservationIds:[],
          active:{ runId:prefix.runId, segmentId:prefix.activeSegment.segmentId, choices:{ 'spec007:EW-B1':receipt.signature } } });
        expect(recovered.changes).toEqual([receipt]);
        await at(tab, 'W09', 2);
        await expect(tab.getByText(label)).toBeVisible();
        await expect(button(tab, review)).toHaveCount(0);
      }
      await walk(second, ['W08','W09'], 2);
      await expect(second.getByText(label)).toBeVisible();
      expect(await inspect()).toEqual(committed);
      expect(await local.inspect(other)).toEqual(untouched);
      expect(local.traffic.filter(path => path.startsWith('PUT '))).toEqual(Array(4).fill('PUT /save'));
      expect(local.traffic.filter(path => path === 'POST /resume/choice')).toHaveLength(1);
    } finally { await local.close(); }
  });
}
