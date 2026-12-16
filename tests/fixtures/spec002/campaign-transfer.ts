// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { prepareCampaignParts } from '../../../src/services/campaign-parts';
import { SaveValidator } from '../../../src/services/save-validator';
import type { CityChoiceAuthority } from '../../../src/services/campaign-choice-policy';
import { createIntroductionRuntime, restoreIntroduction } from '../../../src/app/adventure';
import { createCampaignSaveReader } from '../../../src/state/migrations/campaign';
import { createReducerState } from '../../../src/state/reducer';
import { SaveCoordinator } from '../../../src/services/save-coordinator';
import type { CampaignState, RuntimeState } from '../../../src/state/types';
import limits from './campaign-limits.json';
import { openTransferFixture, type Reply } from './transfer-fixture';

export { openTransferFixture };

export async function checkCampaignTransfer(raw: string, authority: CityChoiceAuthority, legacy?: Uint8Array) {
  const { client, call, requests, controls, close } = openTransferFixture();
  const api = client(false);
  try {
    expect((await api.getSession()).ok).toBe(true);
    const previous = legacy ?? readFileSync('specs/001-physical-layer-underworld/contracts/examples/save-v1.json');
    const write = api.prepareSaveWrite({ bodyBytes: previous, requestId: '00000041-0000-4000-8000-000000000002',
      mode: 'manual', precondition: { header: 'If-None-Match', value: '*' }, confirmAdventureReplacement: false });
    if (!write.ok) throw new Error('Could not prepare the legacy fixture.');
    expect(await api.putSave(write.request)).toMatchObject({ ok: true, status: 201 });
    async function visible(revision: number, exact: string) {
      const result = await api.getSave();
      expect(result.ok && result.data.summary.revision === revision && result.snapshotJson === exact).toBe(true);
      return result;
    }
    const before = new TextDecoder().decode(previous);
    await visible(1, before);
    const bytes = Buffer.from(raw);
    const { manifest } = await prepareCampaignParts(bytes);
    const commit = (kind: 'publish' | 'rollback' | 'changed-after-validation', expected = 1) => call({ kind, expected, manifest, authority });

    // Lose the second request, then retry the same first part. The partial image cannot publish.
    controls.stopBefore = 1;
    expect(await api.uploadCampaignParts(bytes, 1, api.capture())).toMatchObject({ ok: false, kind: 'network' });
    expect(await commit('publish')).toEqual({ rejected: 'invalid-request' });
    await visible(1, before);
    controls.stopBefore = -1;
    const start = requests.length;
    const upload = await api.uploadCampaignParts(bytes, 1, api.capture());
    expect(upload).toMatchObject({ ok: true, status: 204, data: manifest });
    const frameBytes = Array.from({ length: Math.ceil(bytes.length / limits.partPayloadBytes) }, (_, index) =>
      11 + 4 * Math.ceil(Math.min(limits.partPayloadBytes, bytes.length - index * limits.partPayloadBytes) / 3));
    expect(requests.slice(start).map(r => r.bytes)).toEqual(frameBytes);
    expect(await call({ kind: 'publish', expected: 1, manifest, authority: null })).toEqual({ rejected: 'invalid-request' });
    expect(new SaveValidator([]).validateAssembledCampaign(bytes, null)).toMatchObject({ ok: false, code: 'relationship' });
    await visible(1, before);
    expect(await commit('changed-after-validation')).toEqual({ rejected: 'invalid-request' });
    await visible(1, before);
    const during = { revision: 1, payload_hash: createHash('sha256').update(previous).digest('hex') };
    expect(await commit('rollback')).toEqual({ rolledBack: true, during });
    await visible(1, before);
    expect(await commit('publish')).toEqual({ revision: 2, during });
    const readStart = requests.length;
    const restored = await visible(2, raw);
    expect(requests.slice(readStart).map(r => r.bytes)).toEqual(frameBytes);
    if (!restored.ok) throw new Error('Expected complete revision.');
    const replacement = api.prepareSaveWrite({ ...write.request, bodyBytes: previous, requestId: '00000041-0000-4000-8000-000000000003',
      precondition: { header: 'If-Match', value: '"save-2"' }, confirmAdventureReplacement: true });
    if (!replacement.ok) throw new Error('Expected the legacy client to prepare its usual single-body request.');
    expect(await api.putSave(replacement.request)).toMatchObject({ ok: false, status: 422, problem: { code: 'stored-version-unsupported' } });
    await visible(2, raw);
    const parsed = new SaveValidator([]).validateAssembledCampaign(Buffer.from(restored.snapshotJson!), authority);
    expect(parsed.ok && parsed.json === raw).toBe(true);

    // Use a different byte image for the next draft. Read the committed multipart slot after interruption.
    controls.stopBefore = 1;
    expect(await api.uploadCampaignParts(Buffer.from(raw + ' '), 2, api.capture())).toMatchObject({ ok: false, kind: 'network' });
    await visible(2, raw);
    controls.stopBefore = -1;
    expect(await api.uploadCampaignParts(bytes, 1, api.capture())).toMatchObject({ ok: false, status: 412 });
    controls.damageReply = true;
    expect(await api.getSave()).toMatchObject({ ok: false, kind: 'invalid-response' });
    controls.damageReply = false;
    await visible(2, raw);

    const other = client(true);
    expect((await other.getSession()).ok).toBe(true);
    expect(await other.getSave()).toMatchObject({ ok: false, status: 404 });
    const crossRead = await call<Reply>({ kind: 'request', other: true, method: 'GET', path: '/save/part',
      headers: { 'If-Match': '"save-2"', 'X-Save-Part': '0' }, body: '' });
    expect(crossRead.status).toBe(412);
    expect(await other.uploadCampaignParts(bytes, null, other.capture())).toMatchObject({ ok: true, status: 204 });
    expect(await other.getSave()).toMatchObject({ ok: false, status: 404 });
    other.dispose();

    const count = Math.ceil(bytes.length / limits.partPayloadBytes);
    expect(requests.filter(r => r.method === 'PUT' && r.status === 204)).toHaveLength(2 * count + 2);
    // Replace the current revision immediately after the first GET part has returned.
    const next = await api.uploadCampaignParts(Buffer.from(raw + ' '), 2, api.capture());
    if (!next.ok) throw new Error('Expected the next draft to stage.');
    controls.afterFirstRead = async () => {
      expect(await call({ kind: 'publish', expected: 2, manifest: next.data, authority })).toEqual({
        revision: 3, during: { revision: 2, payload_hash: manifest.sha256 },
      });
    };
    expect(await api.getSave()).toMatchObject({ ok: false, status: 412 });
    await visible(3, raw + ' ');

    expect(Math.max(...requests.map(r => r.bytes))).toBe(limits.maxPartBodyBytes);
    expect(requests.every(r => r.bytes <= limits.rawBodyBytes)).toBe(true);
  } finally {
    api.dispose();
    await close();
  }
}

export async function checkRateLimitedTransfer(raw: string, authority: CityChoiceAuthority) {
  const wallClock = process.env['NQ_TEST_RATE_CLOCK'] === 'wall';
  const { client, call, requests, close } = openTransferFixture(!wallClock);
  const api = client(false);
  try {
    expect((await api.getSession()).ok).toBe(true);
    const bytes = Buffer.from(raw);
    const validated = new SaveValidator([]).validateAssembledCampaign(bytes, authority);
    expect(validated.ok && validated.json === raw).toBe(true);
    if (wallClock) {
      const untilNextWindow = 60000 - Date.now() % 60000;
      if (untilNextWindow < 15000) await delay(untilNextWindow + 100);
    }
    const first = await api.uploadCampaignParts(bytes, null, api.capture());
    expect(first).toMatchObject({ ok: false, status: 429 });
    const indices = Array.from({ length: 67 }, (_, i) => i);
    expect(requests.filter(r => r.status === 204).map(r => r.index)).toEqual(indices.slice(0, 60));
    expect(requests.at(-1)).toMatchObject({ index: 60, status: 429 });
    expect(await api.getSave()).toMatchObject({ ok: false, status: 404 });
    if (first.ok || !first.retryAfterSeconds) throw new Error('Expected a rate-limit interval.');

    // An early explicit retry gets the same refusal and retains the same index.
    expect(await api.uploadCampaignParts(bytes, null, api.capture())).toMatchObject({ ok: false, status: 429 });
    expect(requests.at(-1)).toMatchObject({ index: 60, status: 429 });
    const secondWindow = requests.length;
    if (wallClock) {
      await delay(first.retryAfterSeconds * 1000);
    } else {
      expect(first.retryAfterSeconds).toBe(60);
      await call({ kind: 'advance-clock', seconds: first.retryAfterSeconds });
    }
    const resumed = await api.uploadCampaignParts(Buffer.from(bytes), null, api.capture());
    expect(requests[secondWindow]?.index, 'first part sent in the second window').toBe(60);
    if (!resumed.ok) throw new Error('Expected the suffix to finish in the second window.');
    expect(requests.slice(secondWindow).map(r => [r.index, r.status])).toEqual(indices.slice(60).map(i => [i, 204]));
    expect(await api.getSave()).toMatchObject({ ok: false, status: 404 });
    expect(await call({ kind: 'publish', expected: 0, manifest: resumed.data, authority })).toEqual({ revision: 1, during: false });
    const restored = await api.getSave();
    expect(restored.ok && restored.data.summary.revision === 1 && restored.snapshotJson === raw).toBe(true);
    expect(requests.filter(r => r.method === 'GET' && r.status === 200).map(r => r.index)).toEqual(indices);
    expect(requests.every(r => r.bytes <= limits.rawBodyBytes)).toBe(true);
  } finally {
    api.dispose();
    await close();
  }
}

export async function checkGameplayCapacity(campaign: CampaignState, legacy?: Uint8Array, crossRateWindow = false) {
  const reader = createCampaignSaveReader();
  const f = openTransferFixture(crossRateWindow,true), api = f.client(false);
  try {
    const loaded = reader.read(Buffer.from(JSON.stringify(campaign)));
    if (loaded.status !== 'ready') throw new Error('Gameplay reader returned ' + loaded.status);
    const session = await api.getSession();
    if (!session.ok || session.data.state !== 'authenticated') throw new Error('Expected authenticated session');
    let source = loaded;
    if (legacy) {
      const seed = api.prepareSaveWrite({ mode: 'manual', bodyBytes: legacy, requestId: crypto.randomUUID(),
        confirmAdventureReplacement: false, precondition: { header: 'If-None-Match', value: '*' } });
      if (!seed.ok) throw new Error('Expected a writable v1 boundary');
      expect((await api.putSave(seed.request)).ok).toBe(true);
      const read = reader.read(legacy);
      if (read.status !== 'ready') throw new Error('Expected migrated v1 boundary');
      source = read;
    }
    const game = restoreIntroduction(createIntroductionRuntime(), source);
    let state = createReducerState({ ...game, auth: { ...session.data, status: 'authenticated',
      clientGeneration: session.generation } as unknown as RuntimeState['auth'] });
    const store = { getState: () => state, compareAndSet(expected: typeof state, next: typeof state) {
      if (state !== expected) return false;
      state = next; return true;
    } };
    const coordinator = new SaveCoordinator({ api, store, reader, validator: new SaveValidator(physicalPolicies) });
    expect(coordinator.bindSession({ clientGeneration: session.generation, apiGeneration: session.generation })).toBe(true);
    const review = await coordinator.readSlot();
    if (!review.ok) throw new Error('Could not review slot');
    expect(coordinator.authorizeReplacement(review.review)).toBe(true);
    expect(await coordinator.save('automatic')).toMatchObject({ ok: false });
    f.controls.loseReply = '/save';
    const first = await coordinator.save('manual');
    if (crossRateWindow) {
      expect(first).toMatchObject({ ok: false, error: { status: 429, retryAfterSeconds: 60 } });
      expect(f.requests.at(-1)).toMatchObject({ method: 'PUT', index: 60, status: 429 });
      expect(await api.getSave()).toMatchObject({ ok: false, status: 404 });
      const stop = f.requests.length;
      await f.call({ kind: 'advance-clock', seconds: 60 });
      expect(await coordinator.retryPending()).toMatchObject({ ok: false, error: { kind: 'network' } });
      expect(f.requests.slice(stop).map(r => r.index)).toEqual([60,61,62,63,64,65,66]);
    } else {
      expect(first).toMatchObject({ ok: false, error: { kind: 'network' } });
    }
    const capturedBytes = state.runtime.persistence.pendingRequest?.bodyBytes;
    if (!capturedBytes) throw new Error('Expected the frozen bytes of the pending write');
    const count = f.requests.length;
    expect(await coordinator.retryPending()).toMatchObject({ ok: true, current: true, acknowledgement: { replayed: true, committedRevision: legacy ? 2 : 1 } });
    expect(f.requests).toHaveLength(count);
    const restored = await coordinator.readSlot();
    if (!restored.ok || restored.review.read?.status !== 'ready') throw new Error('Expected the committed gameplay image');
    const expected = JSON.stringify(campaign);
    expect(Buffer.byteLength(expected)).toBe(restored.review.read.originalBytes.length);
    expect(Buffer.from(restored.review.read.originalBytes).equals(Buffer.from(capturedBytes))).toBe(true);
    if (!legacy) expect(Buffer.from(restored.review.read.originalBytes).toString('utf8') === expected).toBe(true);
    expect(restored.review.read.snapshot).toEqual(campaign);
    expect(state.runtime.persistence.accountBacked).toBe(true);
    if (!legacy && !crossRateWindow && Buffer.byteLength(expected) > limits.rawBodyBytes) {
      const city = campaign.episodes.spec002;
      const compactJournal = <T extends typeof city.activeRun.journal>(journal: T) => ({ ...journal, hypotheses: [], personalNotes: '' });
      const smaller = { ...campaign, notebook: { ...campaign.notebook, hypotheses: [], personalNotes: '' }, episodes: {
        ...campaign.episodes, spec002: { archivedRuns: city.archivedRuns.map(run => ({ ...run, journal: compactJournal(run.journal) })),
          activeRun: { ...city.activeRun, journal: compactJournal(city.activeRun.journal) } } } };
      const inline = JSON.stringify(smaller), countBefore = f.requests.length;
      expect(Buffer.byteLength(inline)).toBeLessThan(limits.rawBodyBytes);
      const replacement = api.prepareSaveWrite({ bodyBytes: Buffer.from(inline), mode: 'manual', requestId: crypto.randomUUID(),
        precondition: { header: 'If-Match', value: '"save-1"' }, confirmAdventureReplacement: false });
      if (!replacement.ok) throw new Error('Expected prepared inline replacement');
      expect(await api.putSave(replacement.request)).toMatchObject({ ok: true, data: { committedRevision: 2 } });
      const read = await api.getSave();
      expect(read.ok && read.snapshotJson === inline).toBe(true);
      expect(f.requests).toHaveLength(countBefore);
    }
    coordinator.dispose();
  } finally { api.dispose(); await f.close(); }
}

import physical from '../../../src/state/migrations/spec001-1.0.0.json';
import type { SaveContentPolicy } from '../../../src/services/save-validator';
const physicalPolicies = [physical as SaveContentPolicy];
