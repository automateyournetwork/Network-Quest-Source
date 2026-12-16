// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import authored from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import released from '../../src/state/migrations/spec001-1.0.0.json';
import { createIntroductionRuntime, restoreIntroduction } from '../../src/app/adventure';
import { createCampaignSaveReader, physicalProjection } from '../../src/state/migrations/campaign';
import { createReducerState } from '../../src/state/reducer';
import { proposeCitySignature } from '../../src/state/city-signature';
import { createSaveDialogsController } from '../../src/ui/save-dialogs';
import { restoreCityDecisions } from '../../src/services/city-restore';
import { SaveCoordinator } from '../../src/services/save-coordinator';
import { SaveValidator, type SaveContentPolicy } from '../../src/services/save-validator';
import type { CampaignState, RuntimeState } from '../../src/state/types';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';

const example = authored as unknown as CampaignState;
function canopy(runId: string, option: 'span-works' | 'courier-escort') {
  const source = example.episodes.spec002.activeRun;
  const activeRun = { ...source, runId, flags: {}, issuedInventory: [], recruits: [], achievementIds: [], dialogueEffectIds: [],
    safeState: 'safe-preparation' as const, roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry', configurationRevision: 2,
    completedQuestIds: [], completedObjectiveIds: source.completedObjectiveIds.slice(0,5), choices: { 'IC-B1': null, 'IC-B2': null },
    journal: { ...source.journal, personalNotes: '', hypotheses: [], evidence: source.journal.evidence.filter(e => e.roomId === 'spec002:C09')
      .map(e => ({ ...e, id: crypto.randomUUID() })) } };
  const ready = { ...example, episodes: { ...example.episodes, spec002: { activeRun, archivedRuns: [] } },
    outcomeHistory: example.outcomeHistory.filter(e => e.episodeId === 'spec001') };
  return proposeCitySignature(ready, option, null, crypto.randomUUID())!.candidate;
}

it('restores an older Underworld slot through charter, verdict, replay and the successor charter without saving', async () => {
  const fixture = openTransferFixture(false, true), api = fixture.client(false), reader = createCampaignSaveReader();
  try {
    const session = await api.getSession();
    if (!session.ok || session.data.state !== 'authenticated') throw new Error('Expected fixture session');
    const auth = { ...session.data, status: 'authenticated', clientGeneration: session.generation } as unknown as RuntimeState['auth'];
    let state = createReducerState({ ...createIntroductionRuntime(), auth });
    const store = { getState: () => state, compareAndSet(expected: typeof state, next: typeof state) {
      if (state !== expected) return false;
      state = next; return true;
    } };
    const coordinator = new SaveCoordinator({ api, reader, store, validator: new SaveValidator([released as SaveContentPolicy]) });
    let loaded: CampaignState | null = null;
    const dialogs = createSaveDialogsController({ api, coordinator, account: null, store,
      changed: () => {}, invalidateGameplay: () => {}, restore(review) {
        const ready = review.read;
        if (!review.cityReconciled || ready?.status !== 'ready' || !('underworld' in ready)) return false;
        expect(Buffer.from(ready.originalBytes).toString()).toBe(original);
        expect(review.summary?.revision).toBe(1);
        const next = createReducerState(restoreIntroduction(state.runtime, ready));
        dialogs.invalidateView();
        state = next;
        loaded = ready.snapshot;
        return dialogs.bindCurrentSession({ knownSlot: review.summary });
      } });
    expect(dialogs.bindCurrentSession()).toBe(true);
    const first = canopy(example.adventureId, 'span-works');
    const source = physicalProjection(first), original = JSON.stringify(source);
    const seed = api.prepareSaveWrite({ bodyBytes: Buffer.from(original), requestId: crypto.randomUUID(), mode: 'manual',
      confirmAdventureReplacement: false, precondition: { header: 'If-None-Match', value: '*' } });
    if (!seed.ok) throw new Error('Expected prepared slot');
    fixture.controls.loseReply = '/save';
    expect(await api.putSave(seed.request)).toMatchObject({ ok: false, kind: 'network' });
    const saveReceipt = await api.putSave(seed.request);
    expect(saveReceipt).toMatchObject({ ok: true, data: { committedRevision: 1, replayed: true } });

    async function sign(point: 'IC-B1' | 'IC-B2' | 'replay', campaign: CampaignState) {
      const key = point === 'replay' ? crypto.randomUUID() : campaign.episodes.spec002.activeRun.choices[point]!.operationId;
      fixture.controls.loseReply = '/city/choice';
      expect(await api.cityChoice(point, key, campaign)).toMatchObject({ ok: false, kind: 'network' });
      const confirmed = await api.cityChoice(point, key, campaign);
      if (!confirmed.ok) throw new Error('Expected a retained ' + point + ' receipt');
      return confirmed.data;
    }
    async function restore() {
      loaded = null;
      const confirm = !!state.runtime.game;
      await dialogs.continue();
      if (confirm) await dialogs.act('confirm-load');
      if (!loaded || !state.runtime.cityCampaign) throw new Error('Expected the confirmed current city to load: ' + JSON.stringify(dialogs.project()));
      expect(state.runtime.persistence.accountBacked).toBe(true);
      expect(state.runtime.game?.world.inventory).toEqual(source.world.inventory);
      expect(state.runtime.game?.notebook).toEqual(source.notebook);
      expect(state.runtime.cityCampaign).toEqual(loaded);
      await dialogs.act('resume-migration');
      return state.runtime.cityCampaign;
    }
    const recorded = await sign('IC-B1', first);
    const firstReview = await api.getSave();
    if (!firstReview.ok || !firstReview.cityEpoch) throw new Error('Expected a pinned decision epoch');
    const separateOwner = fixture.client(true);
    try {
      expect((await separateOwner.getSession()).ok).toBe(true);
      expect(await separateOwner.getCityDecision(firstReview.data.summary, firstReview.cityEpoch, 1, 'IC-B1')).toMatchObject({ ok: false, status: 404 });
    } finally { separateOwner.dispose(); }
    let current = await restore();
    expect(current.episodes.spec002.activeRun).toMatchObject({ roomId: 'spec002:C09', choices: first.episodes.spec002.activeRun.choices,
      issuedInventory: [], achievementIds: [], journal: { evidence: first.episodes.spec002.activeRun.journal.evidence } });
    const run = current.episodes.spec002.activeRun;
    expect(run.journal.mapRoomIds).not.toContain('spec002:C12');
    const hall = { ...run, roomId: 'spec002:C11', safePositionId: 'spec002:C11.entry', configurationRevision: 1,
      completedObjectiveIds: [...run.completedObjectiveIds, 'spec002:O06'], completedQuestIds: ['spec002:QUEST-span-work-order'],
      issuedInventory: example.episodes.spec002.activeRun.issuedInventory, flags: { 'spec002:FLAG-span-restored': true },
      journal: { ...run.journal, mapRoomIds: [...run.journal.mapRoomIds, 'spec002:C11'], evidence: [...run.journal.evidence, ...example.episodes.spec002.activeRun.journal.evidence
        .filter(e => e.roomId === 'spec002:C11').map(e => ({ ...e, id: crypto.randomUUID(), fields: { ...e.fields, repair: 'spare-jack' } }))] } };
    const verdict = proposeCitySignature({ ...current, episodes: { ...current.episodes, spec002: { ...current.episodes.spec002, activeRun: hall } } },
      'IC-E1', 'spare-jack', crypto.randomUUID())!.candidate;
    await sign('IC-B2', verdict);
    expect(await api.getCityDecision(firstReview.data.summary,firstReview.cityEpoch,1,'IC-B2')).toMatchObject({ ok: false, status: 409 });
    current = await restore();
    expect(current.episodes.spec002.activeRun).toMatchObject({ roomId: 'spec002:C11', safeState: 'safe-continue', choices: verdict.episodes.spec002.activeRun.choices });
    expect(current.outcomeHistory.filter(e => e.episodeId === 'spec002')).toHaveLength(1);
    const replay = await sign('replay', current);
    current = await restore();
    expect(current.episodes.spec002.archivedRuns[0]?.choices).toEqual(verdict.episodes.spec002.activeRun.choices);
    expect(current.episodes.spec002.activeRun).toMatchObject({ runId: replay.nextRunId, roomId: 'spec002:C01', completedObjectiveIds: [], journal: { evidence: [] } });
    expect(await api.cityChoice('IC-B1',recorded.operationId,first)).toMatchObject({ ok: true, data: { current: false } });
    const successor = canopy(replay.nextRunId!, 'courier-escort');
    await sign('IC-B1', successor);
    current = await restore();
    expect(current.episodes.spec002.activeRun.choices).toEqual(successor.episodes.spec002.activeRun.choices);
    expect(current.episodes.spec002.activeRun.journal.evidence).toEqual(successor.episodes.spec002.activeRun.journal.evidence);
    expect(current.episodes.spec002.archivedRuns).toHaveLength(1);
    expect(current.outcomeHistory.filter(e => e.episodeId === 'spec002')).toHaveLength(1);
    expect(await fixture.call({ kind: 'record-counts' })).toEqual({ city_runs: 2, city_operations: 4, write_receipts: 1, saves: 1 });
    const last = await api.getSave();
    expect(last.ok && last.snapshotJson).toBe(original);
    // Only a new explicit Save advances the revision. Replaying the original lost write acknowledges revision 1.
    const manual = api.prepareSaveWrite({ bodyBytes: Buffer.from(JSON.stringify(current)), requestId: crypto.randomUUID(), mode: 'manual',
      confirmAdventureReplacement: false, precondition: { header: 'If-Match', value: '"save-1"' } });
    if (!manual.ok) throw new Error('Expected an eligible explicit campaign save');
    expect(await api.putSave(manual.request)).toMatchObject({ ok: true, data: { committedRevision: 2 } });
    const sameSave = api.prepareSaveWrite({ ...seed.request, bodyBytes: Buffer.from(seed.request.bodyBytes) });
    if (!sameSave.ok) throw new Error('Expected to recheck the first logical operation');
    expect(await api.putSave(sameSave.request)).toMatchObject({ ok: true, data: { replayed: true, committedRevision: 1, currentSummary: { revision: 2 } } });
    coordinator.dispose();
  } finally { api.dispose(); await fixture.close(); }
});

for (const hasReading of [true,false]) it('opens a T047 receipt against a snapshot ' + (hasReading ? 'with' : 'without') + ' its original reading', async () => {
  const f = openTransferFixture(false,true), api = f.client(false), reader = createCampaignSaveReader();
  try {
    const session = await api.getSession();
    if (!session.ok || session.data.state !== 'authenticated') throw new Error('Expected account');
    const signed = canopy(example.adventureId,'courier-escort'), run = signed.episodes.spec002.activeRun;
    const before = { ...run, choices: { 'IC-B1': null, 'IC-B2': null }, journal: { ...run.journal, evidence: hasReading ? run.journal.evidence : [] } };
    const physical = signed.episodes.spec001;
    const spec001 = hasReading ? { ...physical, assistance: Array.from({ length: 2000 }, (_, i) => ({
      ...physical.assistance[0]!, attemptId: ('00000049-0000-4000-8000-' + String(i).padStart(12,'0')) as typeof physical.attemptId,
    })) } : physical;
    const original = JSON.stringify({ ...signed, episodes: { spec001, spec002: { ...signed.episodes.spec002, activeRun: before } } });
    if (hasReading) expect(Buffer.byteLength(original)).toBeGreaterThan(262144);
    const save = api.prepareSaveWrite({ bodyBytes: Buffer.from(original), mode: 'manual', requestId: crypto.randomUUID(),
      confirmAdventureReplacement: false, precondition: { header: 'If-None-Match', value: '*' } });
    if (!save.ok) throw new Error('Expected prepared snapshot');
    expect(await api.putSave(save.request)).toMatchObject({ ok: true });
    const key = run.choices['IC-B1']!.operationId;
    expect((await api.cityChoice('IC-B1',key,signed)).ok).toBe(true);
    expect(await f.call({ kind: 'legacy-city-receipts' })).toEqual({ converted: 1 });
    const auth = { ...session.data, status: 'authenticated', clientGeneration: session.generation } as unknown as RuntimeState['auth'];
    let state = createReducerState({ ...createIntroductionRuntime(), auth });
    const store = { getState: () => state, compareAndSet(prev: typeof state, next: typeof state) {
      if (prev !== state) return false;
      state = next; return true;
    } };
    const coordinator = new SaveCoordinator({ api, reader, store, validator: new SaveValidator([released as SaveContentPolicy]) });
    expect(coordinator.bindSession({ apiGeneration: session.generation, clientGeneration: session.generation })).toBe(true);
    const result = await coordinator.readSlot();
    if (!result.ok || result.review.read?.status !== 'ready' || !('underworld' in result.review.read)) throw new Error('Expected a reviewable slot');
    expect(Buffer.from(result.review.read.originalBytes).toString()).toBe(original);
    expect(!!result.review.cityReconciled).toBe(hasReading);
    expect(!!result.review.cityReconciliationRequired).toBe(!hasReading);
    const reviewedRun = result.review.read.snapshot.episodes.spec002.activeRun;
    if (hasReading) {
      expect(reviewedRun.choices['IC-B1']).toEqual(run.choices['IC-B1']);
      expect(reviewedRun.journal.evidence).toEqual(run.journal.evidence);
    } else {
      let installed = false;
      expect(coordinator.restoreReviewedSlot(result.review, () => { installed = true; return true; })).toBe(false);
      expect(installed).toBe(false);
      expect(reviewedRun.journal.evidence).toEqual([]);
    }
    expect(await f.call({ kind: 'record-counts' })).toEqual({ city_operations: 1, city_runs: 1, saves: 1, write_receipts: 1 });
    coordinator.dispose();
  } finally { api.dispose(); await f.close(); }
});

for (const ending of ['IC-E2','IC-E3'] as const) it('restores the recorded ' + ending + ' Hall debrief and its exact evidence', async () => {
  const f = openTransferFixture(false,true), api = f.client(false);
  try {
    expect((await api.getSession()).ok).toBe(true);
    const charter = canopy(example.adventureId,'courier-escort'), run = charter.episodes.spec002.activeRun;
    const source = JSON.stringify(charter);
    const save = api.prepareSaveWrite({ bodyBytes: Buffer.from(source), mode: 'manual', requestId: crypto.randomUUID(),
      confirmAdventureReplacement: false, precondition: { header: 'If-None-Match', value: '*' } });
    if (!save.ok) throw new Error('Expected prepared campaign');
    expect((await api.putSave(save.request)).ok).toBe(true);
    const base = example.episodes.spec002.activeRun.journal.evidence.find(e => e.stepId === 'gateway-return')!;
    const isolated = ending === 'IC-E3', hallReading = { ...base, id: crypto.randomUUID(),
      ...(isolated ? { stepId: 'isolate-segment', result: 'deliberate-isolation', fields: { isolated: true } }
        : { fields: { ...base.fields, failover: false, repair: 'port-reassignment' } }) };
    const hall = { ...run, roomId: 'spec002:C11', safePositionId: 'spec002:C11.entry', configurationRevision: 1,
      flags: { 'spec002:FLAG-span-restored': false }, completedObjectiveIds: [...run.completedObjectiveIds, 'spec002:O06'],
      completedQuestIds: ['spec002:QUEST-courier-receipt'], issuedInventory: example.episodes.spec002.activeRun.issuedInventory,
      journal: { ...run.journal, evidence: [...run.journal.evidence,hallReading] } };
    const proposed = proposeCitySignature({ ...charter, episodes: { ...charter.episodes, spec002: { ...charter.episodes.spec002, activeRun: hall } } },
      ending, isolated ? null : 'port-reassignment',crypto.randomUUID())!.candidate;
    const signature = proposed.episodes.spec002.activeRun.choices['IC-B2']!;
    expect((await api.cityChoice('IC-B2',signature.operationId,proposed)).ok).toBe(true);
    const slot = await api.getSave(), reader = createCampaignSaveReader();
    if (!slot.ok || !slot.cityEpoch || !slot.snapshotJson) throw new Error('Expected earlier snapshot');
    const original = reader.read(Buffer.from(slot.snapshotJson));
    if (original.status !== 'ready') throw new Error('Expected ready campaign');
    const read = await restoreCityDecisions(original,slot.data.summary,slot.cityEpoch,api,new SaveValidator([released as SaveContentPolicy]));
    if (!read.ok || !read.read) throw new Error('Expected reconciled Hall');
    const active = read.read.snapshot.episodes.spec002.activeRun;
    expect(active).toMatchObject({ safeState: 'safe-continue', roomId: 'spec002:C11',
      choices: { 'IC-B1': run.choices['IC-B1'], 'IC-B2': signature }, issuedInventory: [], achievementIds: [] });
    expect(active.journal.evidence).toEqual([...run.journal.evidence,hallReading]);
    expect(read.read.snapshot.outcomeHistory.filter(e => e.episodeId === 'spec002')).toHaveLength(1);
    expect(await f.call({ kind: 'record-counts' })).toEqual({ city_operations: 1, city_runs: 1, saves: 1, write_receipts: 1 });
  } finally { api.dispose(); await f.close(); }
});
