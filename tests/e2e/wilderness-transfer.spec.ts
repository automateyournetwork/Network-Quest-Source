// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page, type Response } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import old from '../../specs/007-network-endless-wilderness/contracts/examples/campaign-returned.json' with { type:'json' };
import guest from '../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json' with { type:'json' };
import { openWildernessAccount, authorize } from './support/wilderness/account';

test.use({ trace:'off', screenshot:'off', video:'off' });
const entry = fileURLToPath(new URL('./support/wilderness/transfer-page.ts', import.meta.url));
const stored = structuredClone(old);
stored.episodes.spec007.activeRun.activeSegment.journal.personalNotes = 'Account field notes from the Observatory';
const press = (page: Page, name:string) => page.getByRole('button',{name, exact:true}).press('Enter');
const current = (page: Page) => page.getByRole('heading', {level:1});
const items = (page: Page) => page.getByRole('list', {name:'Inventory'}).getByRole('listitem');
const writes = (rows:string[]) => rows.filter(row => row === 'PUT /save');
const save = (response:Response) => response.url().endsWith('/save') && response.request().method() === 'PUT';
const fetched = (response:Response) => response.url().endsWith('/save') && response.request().method() === 'GET';
const decisions = (response:Response) => response.url().endsWith('/wilderness/decisions');
const byName = (page:Page,name:string) => page.getByText(name, {exact:true});
const load = 'Load Existing Save', replace = 'Replace With This Adventure';
const confirmLoad = 'Discard current progress and load', confirmReplace = 'Confirm replacement';
const back = 'Back to preparation';

async function compare(page:Page, provider:'github'|'google') {
  await expect(byName(page, 'Guest in this tab.')).toBeVisible();
  await expect(current(page)).toHaveText('Current expedition · W24');
  await expect(items(page)).toHaveCount(33);
  const read = page.waitForResponse(fetched);
  const overlay = page.waitForResponse(decisions);
  await authorize(page, provider, 'Approve');
  await expect(byName(page, 'Signed in. Review your account save.')).toBeVisible();
  expect((await (await read).json()).snapshot).toEqual(stored);
  expect(await (await overlay).json()).toMatchObject({ revision:1, epoch:3, savedEpoch:3, changes:[],
    adventureId:stored.adventureId, active:{ roomId:'spec007:W09', choices:{ 'spec007:EW-B1':null,'spec007:EW-B2':null } } });
  await expect(current(page)).toHaveText('Current expedition · W24');
  await expect(items(page)).toHaveCount(33);
  await expect(page.getByText('Choose which adventure to keep.', {exact:false})).toBeVisible();
  await expect(page.getByText('Link-State Accord · EW-E3', {exact:false})).toBeVisible();
  await expect(page.getByText('Revision 1 ·', {exact:false})).toBeVisible();
}

for (const provider of ['google','github'] as const) {
  test('T077 · review before guest adoption · ' + provider, async ({ browserName }) => {
    test.setTimeout(90_000);
    if (browserName !== 'chromium' && browserName !== 'firefox') throw new Error('Unexpected project.');
    const local = await openWildernessAccount(browserName, entry, 'transfer');
    try {
      const other = provider === 'google' ? 'github' : 'google';
      await local.seed(provider,stored);
      await local.seed(other,stored);
      const original = await local.inspect(provider);
      const unrelated = await local.inspect(other);
      expect(original).toMatchObject({ revision:1, saves:{rows:1}, write_receipts:{rows:1},
        wilderness_segments:{rows:2}, wilderness_observations:{rows:51} });
      const first = await local.client();
      await compare(first,provider);
      for (const action of [replace,load]) {
        await press(first,action);
        await expect(first.getByRole('button', {name:back})).toBeFocused();
        await press(first,back);
        await expect(first.getByRole('button',{name:action})).toBeFocused();
        await expect(current(first)).toHaveText('Current expedition · W24');
        expect(await local.inspect(provider)).toEqual(original);
      }
      await press(first,load);
      await press(first,confirmLoad);
      await expect(byName(first,'Account adventure loaded.')).toBeVisible();
      await expect(current(first)).toHaveText('Current expedition · W09');
      await expect(byName(first,'Account field notes from the Observatory')).toBeVisible();
      await expect(items(first)).toHaveCount(32);
      expect(writes(local.traffic)).toHaveLength(0);
      expect(await local.inspect(provider)).toEqual(original);

      // Independent signed-in clients reviewed the same owner and revision.
      const stale = await local.client();
      await compare(stale,provider);
      await press(stale,replace);
      const winner = await local.client();
      // Lose one successful PUT response only after the real browser receives
      // the entire body over trusted local TLS. Keep every other fetch native.
      await winner.addInitScript(() => {
        const request = window.fetch.bind(window);
        let lost = false;
        window.fetch = async (input, init) => {
          const result = await request(input, init);
          if (!lost && result.ok && init?.method === 'PUT' && new URL(result.url).pathname.endsWith('/api/v1/save')) {
            lost = true;
            await result.arrayBuffer();
            throw new TypeError('Test transport lost the completed PUT response');
          }
          return result;
        };
      });
      await winner.reload();
      await compare(winner,provider);
      await press(winner,replace);
      await expect(winner.getByText('Overwrite the one reviewed account save.', {exact:false})).toBeVisible();
      expect(writes(local.traffic)).toHaveLength(0);
      expect(await local.inspect(provider)).toEqual(original);

      // Neither a stale client nor an unconfirmed or invalid request may
      // substitute for the reviewed transfer, even with an authenticated tab.
      for (const [fault, status, code] of [
        ['x-csrf-token',403,'forbidden'],
        ['x-save-launch-generation',409,'launch-generation-changed'],
        ['x-confirm-adventure-replacement',409,'replacement-confirmation-required'],
        ['unsafe',422,'invalid-save'],
        ['missing-proof',422,'invalid-save'],
      ] as const) {
        await winner.route(new URL('api/v1/save', winner.url()).href, async route => {
          if (fault.startsWith('x-')) {
            const headers = route.request().headers();
            delete headers[fault];
            return route.continue({ headers });
          }
          const invalid = structuredClone(guest);
          const run = invalid.episodes.spec007.activeRun;
          if (fault === 'unsafe') run.safeState = 'unsafe';
          else run.activeSegment.choices['spec007:EW-B2'].proofIds[0] = '00000000-0000-4000-8000-0123456789ab';
          return route.continue({ postData:JSON.stringify(invalid) });
        }, { times:1 });
        const rejected = winner.waitForResponse(save);
        await press(winner,confirmReplace);
        const refused = await rejected;
        expect(refused.status()).toBe(status);
        expect((await refused.json()).code).toBe(code);
        await expect(winner.getByText('Request declined.',{exact:false})).toBeVisible();
        await expect(current(winner)).toHaveText('Current expedition · W24');
        expect(await local.inspect(provider)).toEqual(original);
        await press(winner,replace);
      }

      const firstReply = winner.waitForResponse(save);
      await press(winner,confirmReplace);
      const committed = await firstReply;
      expect(committed.status()).toBe(200);
      const oldKey = committed.request().headers()['idempotency-key'];
      const oldBody = committed.request().postData();
      const originalAck = await committed.json();
      await expect(winner.getByRole('button',{name:'Retry same operation'})).toBeFocused();
      expect(oldKey).toBeTruthy();
      expect(JSON.parse(oldBody!)).toEqual(guest);
      expect(originalAck).toMatchObject({requestId:oldKey,committedRevision:2,replayed:false});
      const changed = await local.inspect(provider);
      expect(changed).toMatchObject({ revision:2, saves:{rows:1}, write_receipts:{rows:2},
        wilderness_segments:{rows:5}, wilderness_observations:{rows:178}, wilderness_operations:{rows:0} });
      expect(await local.inspect(other)).toEqual(unrelated);
      const receipt = winner.waitForResponse(save);
      const latest = winner.waitForResponse(fetched);
      const restored = winner.waitForResponse(decisions);
      await press(winner,'Retry same operation');
      await expect(byName(winner,'Request acknowledged. Check the current account revision below.')).toBeVisible();
      const response = await receipt;
      expect(response.status()).toBe(200);
      const headers = response.request().headers();
      expect([headers['x-confirm-adventure-replacement'], headers['x-save-mode'], headers['if-match'],
        headers['x-save-launch-generation'], headers['idempotency-key']]).toEqual(['true','manual','"save-1"','1',oldKey]);
      expect(response.request().postData()).toBe(oldBody);
      expect(await response.json()).toEqual({ ...originalAck, replayed:true });
      expect((await (await latest).json()).snapshot).toEqual(guest);
      const run = guest.episodes.spec007.activeRun;
      expect(await (await restored).json()).toMatchObject({revision:2, adventureId:guest.adventureId, epoch:8, savedEpoch:8,
        changes:[], missingObservationIds:[], active:{runId:run.runId,segmentId:run.activeSegment.segmentId,
          roomId:run.roomId, choices:run.activeSegment.choices, proofReferences:run.activeSegment.proofs} });
      await expect(winner.getByText('Revision 2 ·', {exact:false})).toBeVisible();
      await expect(byName(winner,'Account field notes from the Observatory')).toHaveCount(0);
      await expect(items(winner)).toHaveCount(33);
      expect(await local.inspect(provider)).toEqual(changed);

      const conflict = stale.waitForResponse(save);
      await press(stale,confirmReplace);
      await expect(stale.getByText('The account record changed.', {exact:false})).toBeVisible();
      expect((await conflict).status()).toBe(412);
      await expect(current(stale)).toHaveText('Current expedition · W24');
      const staleLoad = first.waitForResponse(fetched);
      await press(first,load);
      await press(first,confirmLoad);
      await expect(first.getByText('The account record changed.', {exact:false})).toBeVisible();
      expect((await (await staleLoad).json()).snapshot).toEqual(guest);
      await expect(current(first)).toHaveText('Current expedition · W09');
      await expect(byName(first,'Account field notes from the Observatory')).toBeVisible();
      await press(first,'Keep playing');
      await press(first,'Review account save');
      await expect(first.getByText('Revision 2 ·', {exact:false})).toBeVisible();
      await expect(first.getByRole('button',{name:replace})).toHaveCount(0);
      await press(first,load);
      await press(first,confirmLoad);
      await expect(byName(first,'Account adventure loaded.')).toBeVisible();
      await expect(current(first)).toHaveText('Current expedition · W24');
      await expect(items(first)).toHaveCount(33);
      expect(await local.inspect(provider)).toEqual(changed);
      expect(await local.inspect(other)).toEqual(unrelated);
    } finally { await local.close(); }
  });
}
