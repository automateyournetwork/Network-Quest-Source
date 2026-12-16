// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { proposeCitySignature } from '../../src/state/city-signature';
import { replayIronCity } from '../../src/state/navigation';
import type { CampaignState, RuntimeState } from '../../src/state/types';
import { checkGameplayCapacity, openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import type { GameApi } from '../../src/services/game-api';

const authored = maximum as unknown as CampaignState;
function preparation() {
  const run = authored.episodes.spec002.activeRun;
  const activeRun = { ...run, runId: authored.adventureId, roomId: 'spec002:C09', safePositionId: 'spec002:C09.entry',
    configurationRevision: 2, safeState: 'safe-preparation' as const, flags: {}, completedQuestIds: [], issuedInventory: [],
    completedObjectiveIds: run.completedObjectiveIds.slice(0,5), dialogueEffectIds: [], choices: { 'IC-B1': null, 'IC-B2': null } };
  return { ...authored, episodes: { ...authored.episodes, spec002: { activeRun, archivedRuns: [] } },
    outcomeHistory: authored.outcomeHistory.filter(e => e.episodeId === 'spec001') } satisfies CampaignState;
}

async function write(api: GameApi, campaign: CampaignState, revision = 0) {
  const prepared = api.prepareSaveWrite({ bodyBytes: Buffer.from(JSON.stringify(campaign)), mode: 'manual',
    confirmAdventureReplacement: false, requestId: crypto.randomUUID(), precondition: revision
      ? { header: 'If-Match', value: '"save-' + revision + '"' } : { header: 'If-None-Match', value: '*' } });
  if (!prepared.ok) throw new Error('Expected a prepared save');
  return api.putSave(prepared.request);
}

for (const charter of ['span-works','courier-escort'] as const) {
  for (const ending of [charter === 'span-works' ? 'IC-E1' : 'IC-E2','IC-E3'] as const) {
    it(`records ${charter} and ${ending} with fresh proof and retires the run once`, async () => {
      const f = openTransferFixture(false,true), api = f.client(false), other = f.client(true);
      try {
        const session = await api.getSession();
        if (!session.ok || session.data.state !== 'authenticated') throw new Error('Expected fixture session');
        const auth = { ...session.data, status: 'authenticated', clientGeneration: session.generation } as unknown as RuntimeState['auth'];
        expect((await other.getSession()).ok).toBe(true);
        if (charter === 'courier-escort') {
          expect((await api.patchPreferences({ autosaveEnabled: true },session.data.preferences.etag)).ok).toBe(true);
        }
        const initial = preparation();
        expect(await write(api, initial)).toMatchObject({ ok: true, data: { committedRevision: 1 } });
        const proposed = proposeCitySignature(initial,charter,null,crypto.randomUUID())!;
        const run = proposed.candidate.episodes.spec002.activeRun, key = run.choices['IC-B1']!.operationId;
        const stale = { ...run, journal: { ...run.journal, evidence: run.journal.evidence.map(e => ({ ...e, stale: true, staleReason: 'Earlier setup' })) } };
        for (const invalid of [stale, { ...run, configurationRevision: 3 }, { ...run, attempt: 2 },
          { ...run, roomId: 'spec002:C03', safePositionId: 'spec002:C03.entry' }]) {
          expect(await api.cityChoice('IC-B1',key,{ ...proposed.candidate, episodes: { ...initial.episodes, spec002: {
            ...initial.episodes.spec002, activeRun: invalid } } })).toMatchObject({ ok: false, status: 422 });
        }
        expect(await other.cityChoice('IC-B1',key,proposed.candidate)).toMatchObject({ ok: false, status: 409 });
        expect(await write(api,proposed.candidate,1)).toMatchObject({ ok: false, status: 409 });
        const visit = createGuestCityVisit(initial, { auth: () => auth, accountBacked: () => true, choice: api.cityChoice.bind(api) });
        const cancelled = visit.reviewSignature(charter,null)!;
        cancelled.cancel();
        expect(await cancelled.confirmAccount()).toBe('declined');
        const signing = visit.reviewSignature(charter,null)!;
        expect(await signing.confirmAccount()).toBe('declined');
        expect(signing.beginWarning()).toBe(true);
        f.controls.loseReply = '/city/choice';
        expect(await signing.confirmAccount()).toBe('pending');
        expect(visit.ledger.activeRun.choices['IC-B1']).toBeNull();
        expect(await signing.confirmAccount()).toBe('confirmed');
        expect(await api.cityChoice('IC-B1',key,proposed.candidate)).toMatchObject({ ok: false, status: 409 });
        const old = await api.getSave();
        expect(old.ok && old.snapshotJson === JSON.stringify(initial) && old.cityReconciliationRequired).toBe(true);

        const span = charter === 'span-works', isolated = ending === 'IC-E3';
        const hall = { ...visit.capture(), episodes: { ...initial.episodes, spec002: { ...visit.ledger, activeRun: { ...visit.ledger.activeRun,
          roomId: 'spec002:C11', safePositionId: 'spec002:C11.entry', configurationRevision: 1,
          completedObjectiveIds: [...run.completedObjectiveIds, 'spec002:O06'],
          completedQuestIds: [span ? 'spec002:QUEST-span-work-order' : 'spec002:QUEST-courier-receipt'],
          issuedInventory: authored.episodes.spec002.activeRun.issuedInventory,
          flags: { 'spec002:FLAG-span-restored': span && !isolated },
          journal: { ...run.journal, evidence: run.journal.evidence.map(e => e.stepId !== 'gateway-return' ? e : isolated
            ? { ...e, id: crypto.randomUUID(), stepId: 'isolate-segment', result: 'deliberate-isolation', fields: { isolated: true } }
            : { ...e, id: crypto.randomUUID(), fields: { ...e.fields, failover: span, repair: span ? 'spare-jack' : 'port-reassignment' } }) },
        } } } };
        const hearing = createGuestCityVisit(hall, { auth: () => auth, accountBacked: () => true, choice: api.cityChoice.bind(api) });
        const repair = isolated ? null : span ? 'spare-jack' : 'port-reassignment';
        if (!isolated) {
          const incorrectRepair = span ? 'port-reassignment' : 'spare-jack';
          expect(hearing.reviewSignature(ending,incorrectRepair)).toBeNull();
          const verdictKey = crypto.randomUUID();
          const candidate = proposeCitySignature(hall,ending,repair,verdictKey)!.candidate;
          const ready = candidate.episodes.spec002.activeRun;
          const otherDispatch = { ...ready.choices['IC-B1']!, operationId: crypto.randomUUID() };
          expect(await api.cityChoice('IC-B2', verdictKey, { ...candidate, episodes: { ...candidate.episodes,
            spec002: { ...candidate.episodes.spec002, activeRun: { ...ready, choices: { ...ready.choices, 'IC-B1': otherDispatch } } },
          } })).toMatchObject({ ok: false, status: 409 });
          const changed: typeof ready = { ...ready, choices: { ...ready.choices,
            'IC-B2': { ...ready.choices['IC-B2']!, repair: incorrectRepair } } };
          expect(await api.cityChoice('IC-B2',verdictKey,{ ...candidate, episodes: { ...candidate.episodes,
            spec002: { ...candidate.episodes.spec002, activeRun: changed } } })).toMatchObject({ ok: false, status: 422 });
        }
        const verdict = hearing.reviewSignature(ending,repair)!;
        expect(await verdict.confirmAccount()).toBe('declined');
        expect(verdict.beginWarning()).toBe(true);
        expect(await verdict.confirmAccount()).toBe('confirmed');
        expect(hearing.reviewReplay()).toBeNull();
        expect(hearing.continueVerdict()).toBe(true);
        const replay = hearing.reviewReplay()!;
        expect(await replay.confirmAccount()).toBe('declined');
        expect(replay.beginWarning()).toBe(true);
        f.controls.loseReply = '/city/choice';
        expect(await replay.confirmAccount()).toBe('pending');
        expect(hearing.roomId).toBe('spec002:C11');
        expect(await replay.confirmAccount()).toBe('confirmed');
        expect(hearing.roomId).toBe('spec002:C01');
        expect(hearing.ledger.activeRun.completedObjectiveIds).toEqual([]);
        expect(hearing.archivedRuns).toHaveLength(1);
        expect(hearing.archivedRuns[0]?.choices['IC-B2']?.option).toBe(ending);
        expect(hearing.capture().episodes.spec001).toEqual(initial.episodes.spec001);
        expect(await api.cityChoice('IC-B1',key,proposed.candidate)).toMatchObject({ ok: false, status: 409 });
        expect(await write(api,initial,1)).toMatchObject({ ok: false, status: 409 });
        const unchanged = await api.getSave();
        expect(unchanged.ok && unchanged.data.summary.revision === 1 && unchanged.snapshotJson === JSON.stringify(initial)).toBe(true);
        expect(await write(api,hearing.capture(),1)).toMatchObject({ ok: true, data: { committedRevision: 2 } });
        expect(await other.getSave()).toMatchObject({ ok: false, status: 404 });
      } finally { api.dispose(); other.dispose(); await f.close(); }
    }, 20000);
  }
}

it('adopts and restores an inline signed guest campaign through the gameplay coordinator', async () => {
  await checkGameplayCapacity(authored);
}, 20000);

it('retires uncited readings across replay and subsequent account saves', async () => {
  const fixture = openTransferFixture(false, true), api = fixture.client(false);
  try {
    expect((await api.getSession()).ok).toBe(true);
    const first = preparation(), canopy = first.episodes.spec002.activeRun;
    const earlier = { ...canopy.journal.evidence.find(e => e.roomId === 'spec002:C09')!, id: '00000047-0000-4000-8000-0000000000ab' };
    const latest = { ...earlier, id: crypto.randomUUID() };
    const prepared = { ...first, episodes: { ...first.episodes, spec002: { ...first.episodes.spec002, activeRun: {
      ...canopy, journal: { ...canopy.journal, evidence: [...canopy.journal.evidence.filter(e => e.roomId !== 'spec002:C09'), earlier, latest] },
    } } } };
    expect(await write(api, prepared)).toMatchObject({ ok: true, status: 201 });
    const key = crypto.randomUUID(), chosen = proposeCitySignature(prepared, 'span-works', null, key)!.candidate;
    expect(chosen.episodes.spec002.activeRun.choices['IC-B1']?.evidenceIds).toEqual([latest.id]);
    expect(await api.cityChoice('IC-B1', key, chosen)).toMatchObject({ ok: true });
    const replay = await api.cityChoice('replay', crypto.randomUUID(), chosen);
    if (!replay.ok || !replay.data.nextRunId) throw new Error('Expected confirmed replay');
    const next = replayIronCity(chosen, { kind: canopy.safeState }, {
      adventureId: chosen.adventureId, retiredRunId: canopy.runId, nextRunId: replay.data.nextRunId,
    })!;
    expect(next.episodes.spec002.activeRun.roomId).toBe('spec002:C01');

    const successor = next.episodes.spec002.activeRun.runId;
    function confirmReading(id: string) {
      const activeRun = { ...canopy, runId: successor, journal: { ...canopy.journal,
        hypotheses: [], evidence: [{ ...earlier, id }] } };
      const current = { ...first, episodes: { ...first.episodes, spec002: { activeRun, archivedRuns: [] } } };
      const operationId = crypto.randomUUID();
      const proposal = proposeCitySignature(current, 'courier-escort', null, operationId)!;
      return api.cityChoice('IC-B1', operationId, proposal.candidate);
    }
    expect(await confirmReading(earlier.id)).toMatchObject({ ok: false, status: 422 });
    const archivedRuns = next.episodes.spec002.archivedRuns.map(run => ({ ...run, journal: { ...run.journal,
      evidence: run.journal.evidence.filter(e => e.id !== earlier.id) } }));
    const current = { ...next, episodes: { ...next.episodes, spec002: { ...next.episodes.spec002, archivedRuns } } };
    expect(await write(api, current, 1)).toMatchObject({ ok: true, data: { committedRevision: 2 } });
    expect(await confirmReading(earlier.id.toUpperCase())).toMatchObject({ ok: false, status: 422 });
    const unchanged = await api.getSave();
    expect(unchanged.ok && unchanged.snapshotJson === JSON.stringify(current) && !unchanged.cityReconciliationRequired).toBe(true);
    expect(await confirmReading(crypto.randomUUID())).toMatchObject({ ok: true, status: 200 });
    expect(await fixture.call({ kind: 'record-counts' })).toEqual({ city_runs: 2, city_operations: 3, write_receipts: 2, saves: 1 });
  } finally { api.dispose(); await fixture.close(); }
}, 20000);

it('rolls back imported records, confirmed dispatch and retirement when the receipt cannot commit', async () => {
  const f = openTransferFixture(false,true), api = f.client(false);
  try {
    expect((await api.getSession()).ok).toBe(true);
    const interrupt = (receipt: 'save' | 'city' | null) => f.call({ kind: 'interrupt-receipt', receipt });
    const counts = () => f.call({ kind: 'record-counts' });
    await interrupt('save');
    expect(await write(api, authored)).toMatchObject({ ok: false, status: 503 });
    expect(await counts()).toEqual({ city_runs: 0, city_operations: 0, write_receipts: 0, saves: 0 });
    expect(await api.getSave()).toMatchObject({ ok: false, status: 404 });

    await interrupt(null);
    const before = preparation();
    expect(await write(api, before)).toMatchObject({ ok: true, status: 201 });
    const proposed = proposeCitySignature(before, 'span-works', null, crypto.randomUUID())!;
    const proof = proposed.candidate;
    const key = proof.episodes.spec002.activeRun.choices['IC-B1']!.operationId;
    await interrupt('city');
    expect(await api.cityChoice('IC-B1',key,proof)).toMatchObject({ ok: false, status: 503 });
    const unchanged = await api.getSave();
    expect(unchanged.ok && !unchanged.cityReconciliationRequired && unchanged.snapshotJson === JSON.stringify(before)).toBe(true);
    await interrupt(null);
    expect(await api.cityChoice('IC-B1',key,proof)).toMatchObject({ ok: true, data: { current: true } });

    const replayKey = crypto.randomUUID();
    await interrupt('city');
    expect(await api.cityChoice('replay',replayKey,proof)).toMatchObject({ ok: false, status: 503 });
    expect(await counts()).toEqual({ city_runs: 1, city_operations: 1, write_receipts: 1, saves: 1 });
    await interrupt(null);
    const replay = await api.cityChoice('replay',replayKey,proof);
    expect(replay).toMatchObject({ ok: true, data: { current: true } });
    expect((await api.cityChoice('replay',replayKey,proof))).toEqual(replay);
    expect(await counts()).toEqual({ city_runs: 2, city_operations: 2, write_receipts: 1, saves: 1 });
    if (!replay.ok || !replay.data.nextRunId) throw new Error('Expected the successor run');
    const successor = replay.data.nextRunId;
    const first = before.episodes.spec002.activeRun;
    const newKey = crypto.randomUUID();
    function atNextCanopy(fresh: boolean) {
      const activeRun = { ...first, runId: successor, journal: { ...first.journal,
        hypotheses: [], assistance: [],
        evidence: first.journal.evidence.filter(e => e.roomId === 'spec002:C09').map(e => fresh ? { ...e, id: crypto.randomUUID() } : e) } };
      const next = { ...before, episodes: { ...before.episodes, spec002: { ...before.episodes.spec002, activeRun } } };
      return proposeCitySignature(next,'courier-escort',null,newKey)!.candidate;
    }
    expect(await api.cityChoice('IC-B1',newKey,atNextCanopy(false))).toMatchObject({ ok: false, status: 422 });
    expect(await api.cityChoice('IC-B1',newKey,atNextCanopy(true))).toMatchObject({ ok: true, data: { current: true } });
    const slot = await api.getSave();
    expect(slot.ok && slot.data.summary.revision === 1 && slot.snapshotJson === JSON.stringify(before)).toBe(true);
  } finally { api.dispose(); await f.close(); }
}, 20000);
