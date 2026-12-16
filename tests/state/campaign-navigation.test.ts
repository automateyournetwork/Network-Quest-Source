// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createIntroductionRuntime, restoreIntroduction } from '../../src/app/adventure';
import { episodeNavigationEntries, loadIntroductionContent } from '../../src/app/content';
import { introductionBindings } from '../../src/app/introduction';
import { createReducer, createReducerState } from '../../src/state/reducer';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { returnFromCustoms } from '../../src/app/iron-threshold';
import { gate } from './iron-threshold-fixture';
import { fixture } from './outcome-fixture';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import { arriveInCampaign, canReplayIronCity, createNavigation, replayIronCity } from '../../src/state/navigation';
import type { ActivityState, CampaignState, SafeState } from '../../src/state/types';
import type { ActionId, RoomId, SafePositionId } from '../../src/domain/types';
import { campaignChoiceIssue } from '../../src/services/campaign-choice-policy';
import minimum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { balcony } from '../fixtures/migrations/spec001-cases';

const nextId = '00000042-0000-4000-8000-000000000003';
const prior = structuredClone(maximum);
prior.player.activeAllyIds[0] = prior.episodes.spec002.activeRun.recruits[0]!.characterId;
const original = prior as unknown as CampaignState;
const ledger = original.episodes.spec002;
const recognized = { adventureId: original.adventureId, activeRun: ledger.activeRun, archivedRuns: ledger.archivedRuns };
const decision = { adventureId: original.adventureId, retiredRunId: ledger.activeRun.runId, nextRunId: nextId };

function current(c: CampaignState): ActivityState {
  return { kind: c.episodeId === 'spec002' ? c.episodes.spec002.activeRun.safeState : c.episodes.spec001.safeState };
}
function walk(c: CampaignState, roomId: string) {
  const next = arriveInCampaign(c, current(c), { ok: true, kind: 'arrival', message: '', destination: {
    roomId: roomId as RoomId, safePositionId: (roomId + '.entry') as SafePositionId, activity: 'stable-exploration',
  } });
  if (!next) throw new Error('Expected admitted walk to ' + roomId);
  return next;
}

describe('T042 campaign movement and confirmed city replay', () => {
  it('keeps the installed city run through ordinary Underworld walks after Restore', () => {
    const read = createCampaignSaveReader().read(Buffer.from(JSON.stringify(balcony.expected)));
    if (read.status !== 'ready') throw new Error('Expected the released balcony fixture');
    const { registry, world } = loadIntroductionContent();
    const navigation = createNavigation({ registry, world, entries: episodeNavigationEntries(registry, world) });
    const reduce = createReducer({ registry, bindings: introductionBindings(registry).effects, canReachRoom: navigation.canReachRoom });
    let state = createReducerState(restoreIntroduction(createIntroductionRuntime(), read));
    for (const target of ['spec001:R11', 'spec001:R12']) {
      const game = state.runtime.game!;
      const walk = navigation.resolve(game.world, target as RoomId, state.runtime.activity!.kind as SafeState);
      if (!walk.ok) throw new Error(walk.message);
      const result = reduce(state, { adventureId: game.adventureId, actionId: target as ActionId, expectedVersion: game.world,
        input: { kind: 'apply', destination: walk.destination, evaluation: {
          status: 'correct', reasonCode: 'authored-navigation', observations: [], acceptedEffects: [],
        } } });
      expect(result.status).toBe('applied');
      state = result.state;
      expect(state.runtime.game!.world.roomId).toBe(target);
      expect(state.runtime.game!.ironCity).toBe(read.snapshot.episodes.spec002);
    }
    expect(state.runtime.game!.world.continueOutcome).toBeNull();
    expect(state.runtime.game!.outcomeHistory).toEqual(balcony.expected.outcomeHistory);
  });

  it('uses the migrated adventure and reserves its first run before visiting Customs', () => {
    const read = createCampaignSaveReader().read(Buffer.from(JSON.stringify(balcony.expected)));
    if (read.status !== 'ready') throw new Error('Expected the accepted E02 balcony');
    const arrived = walk(read.snapshot, 'spec002:C01');
    const visits = walk(walk(arrived, 'spec002:C02'), 'spec002:C01');
    expect(visits.episodeId).toBe('spec002');
    expect(visits.episodes.spec002.activeRun).toEqual({ ...read.snapshot.episodes.spec002.activeRun,
      journal: { ...read.snapshot.episodes.spec002.activeRun.journal, mapRoomIds: ['spec002:C01', 'spec002:C02'] } });
    expect(visits.episodes.spec001).toBe(read.snapshot.episodes.spec001);
    const returned = walk(visits, 'spec001:R12');
    expect(returned.episodeId).toBe('spec001');
    expect(returned.episodes.spec001).toEqual({ ...read.snapshot.episodes.spec001, safeState: 'stable-exploration', continueOutcome: null });
    expect(returned.episodes.spec002).toBe(visits.episodes.spec002);
    expect(walk(returned, 'spec002:C01').episodes.spec002).toEqual(visits.episodes.spec002);
    expect(returned.outcomeHistory).toBe(read.snapshot.outcomeHistory);
    expect(canReplayIronCity(visits, current(visits))).toBe(false);
    expect(() => walk(walk(visits, 'spec002:C02'), 'spec002:C03')).toThrow();
  });

  it('keeps the same signed run and history on a walk out of the city and back', () => {
    expect(campaignChoiceIssue(original, recognized)).toBeNull();
    let c = original;
    for (const room of ['C11', 'C09', 'C07', 'C06', 'C04', 'C03', 'C02', 'C01']) c = walk(c, 'spec002:' + room);
    const returned = walk(c, 'spec001:R12');
    expect(canReplayIronCity(returned, current(returned))).toBe(false);
    expect(replayIronCity(returned, current(returned), decision)).toBeNull();
    c = walk(returned, 'spec002:C01');
    expect(c.episodes.spec002.activeRun).toEqual({ ...ledger.activeRun,
      roomId: 'spec002:C01', safePositionId: 'spec002:C01.entry', safeState: 'stable-exploration' });
    expect(c.player).toBe(original.player);
    expect(c.outcomeHistory).toBe(original.outcomeHistory);
    expect(c.episodes.spec002.archivedRuns).toBe(ledger.archivedRuns);
    expect(campaignChoiceIssue(c, recognized)).toBeNull();
  });

  it('keeps both signed verdict references in order through the installed balcony and its Walk control', () => {
    const read = createCampaignSaveReader().read(Buffer.from(JSON.stringify(balcony.expected)));
    if (read.status !== 'ready') throw new Error('Expected the released balcony fixture');
    const { registry, world } = loadIntroductionContent();
    const navigation = createNavigation({ registry, world, entries: episodeNavigationEntries(registry, world) });
    const journey = fixture();
    journey.replace(createReducerState(restoreIntroduction(createIntroductionRuntime(), read)));
    let campaign = original;
    for (const room of ['C11', 'C09', 'C07', 'C06', 'C04', 'C03', 'C02', 'C01']) campaign = walk(campaign, 'spec002:' + room);
    expect(campaign.outcomeHistory.map(row => row.episodeId)).toEqual(['spec001', 'spec001', 'spec002', 'spec002']);
    for (let crossing = 0; crossing < 2; crossing++) {
      const atCustoms = createGuestCityVisit(campaign).capture();
      const before = journey.state();
      const returned = returnFromCustoms({ ...before, runtime: { ...before.runtime, activity: { kind: 'city-exploration' } } }, atCustoms, navigation);
      if (!returned) throw new Error('Expected the loaded R12 balcony');
      if (crossing === 0) {
        const game = returned.runtime.game!, ledger = game.ironCity!;
        journey.replace({ ...returned, runtime: { ...returned.runtime, game: { ...game,
          ironCity: { ...ledger, activeRun: { ...ledger.activeRun, recruits: [] } } } } });
        expect(journey.move('R11').status).toBe('rejected');
      }
      journey.replace(returned);
      expect(journey.move('R11').status).toBe('handled');
      expect(journey.move('R12').status).toBe('handled');
      const again = gate(journey.state()).city;
      if (!again) throw new Error('Expected re-entry through the balcony gate');
      expect(again.outcomeHistory).toEqual(original.outcomeHistory);
      expect(again.episodes.spec002).toEqual(atCustoms.episodes.spec002);
      expect(again.player).toEqual(original.player);
      expect(campaignChoiceIssue(again, recognized)).toBeNull();
      campaign = again;
    }
  });

  it('archives the signed journal once, clears run-owned progress and lands at a discovered C01', () => {
    const before = structuredClone(original);
    const next = replayIronCity(original, current(original), decision)!;
    const archived = next.episodes.spec002.archivedRuns;
    const retired = ledger.activeRun;
    expect(archived).toEqual([...ledger.archivedRuns, { runId: retired.runId, journal: retired.journal,
      choices: retired.choices, achievementIds: retired.achievementIds }]);
    expect(next.episodes.spec002.activeRun).toEqual({ ...minimum.episodes.spec002.activeRun, runId: nextId,
      journal: { ...minimum.episodes.spec002.activeRun.journal, mapRoomIds: ['spec002:C01'] } });
    expect(next.player).toEqual({ ...original.player, activeAllyIds: [original.player.activeAllyIds[1]] });
    expect(next.episodes.spec001).toBe(original.episodes.spec001);
    expect(next.notebook).toBe(original.notebook);
    expect(next.outcomeHistory).toBe(original.outcomeHistory);
    expect(next.adventureId).toBe(original.adventureId);
    expect(original).toEqual(before);
    expect(replayIronCity(next, current(next), decision)).toBeNull();
    expect(campaignChoiceIssue(next, { ...recognized, archivedRuns: [...recognized.archivedRuns, recognized.activeRun],
      activeRun: { runId: nextId, choices: { 'IC-B1': null, 'IC-B2': null } } })).toBeNull();
    expect(() => walk(walk(next, 'spec002:C02'), 'spec002:C03')).toThrow();
  });

  it('retires One Good Branch from its safe debrief and keeps the unavailable-span caveat with that run', () => {
    const courier = ledger.archivedRuns[0]!;
    const activeRun = { ...ledger.activeRun, ...courier, completedQuestIds: ['spec002:QUEST-courier-receipt'],
      dialogueEffectIds: [], recruits: [], flags: {}, issuedInventory: [] };
    const c: CampaignState = { ...original, episodes: { ...original.episodes, spec002: { activeRun, archivedRuns: [] } },
      player: { ...original.player, activeAllyIds: [] }, outcomeHistory: original.outcomeHistory.slice(0, -1) };
    expect(campaignChoiceIssue(c, { adventureId: c.adventureId, activeRun: courier, archivedRuns: [] })).toBeNull();
    const visit = createGuestCityVisit(c);
    const replay = visit.reviewReplay()!;
    expect(replay.beginWarning() && replay.confirm()).toBe(true);
    expect(visit.roomId).toBe('spec002:C01');
    expect(visit.capture().episodes.spec002.archivedRuns[0]).toEqual(courier);
    expect(visit.capture().episodes.spec002.activeRun.choices).toEqual({ 'IC-B1': null, 'IC-B2': null });
    expect(visit.capture().outcomeHistory).toEqual(c.outcomeHistory);
  });

  it('allows a replay between signatures and retains the charter without inventing an ending', () => {
    const run = ledger.activeRun;
    const unsignedVerdict = { ...run, safeState: 'safe-preparation' as const, choices: { ...run.choices, 'IC-B2': null },
      flags: {}, completedObjectiveIds: run.completedObjectiveIds.filter(id => !['spec002:O07', 'spec002:O08'].includes(id)) };
    const c: CampaignState = { ...original, episodes: { ...original.episodes, spec002: { ...ledger, activeRun: unsignedVerdict } },
      outcomeHistory: original.outcomeHistory.slice(0, -1) };
    expect(campaignChoiceIssue(c, { ...recognized, activeRun: unsignedVerdict })).toBeNull();
    const next = replayIronCity(c, current(c), decision)!;
    expect(next.episodes.spec002.archivedRuns.at(-1)?.choices).toEqual(unsignedVerdict.choices);
    expect(next.outcomeHistory).toEqual(c.outcomeHistory);
  });

  it('uses the guest room controls, retains a played prediction and makes the new guest earn O01 again', () => {
    let c = original;
    for (const room of ['C11', 'C09', 'C07', 'C06', 'C04', 'C03']) c = walk(c, 'spec002:' + room);
    const visit = createGuestCityVisit(c);
    const { exchange, notebook, assistance } = visit.instruments;
    expect(notebook.pin('Compare the next two door receipts.')).toBe(true);
    assistance.reveal('method', exchange.context.attempt);
    expect(exchange.send('A', ['spec002:p2']).kind).toBe('link-trace');
    expect(notebook.assess(0, notebook.receipts().at(-1)!.key, 'contradicts')).toBe(false);
    expect(notebook.assess(notebook.hypotheses.length - 1, notebook.receipts().at(-1)!.key, 'contradicts')).toBe(true);
    const reviewed = visit.capture();
    expect(campaignChoiceIssue(reviewed, recognized)).toBeNull();
    const canceled = visit.reviewReplay()!;
    expect(canceled.beginWarning()).toBe(true);
    canceled.cancel();
    expect(canceled.confirm()).toBe(false);
    expect(visit.capture()).toEqual(reviewed);
    const obsolete = visit.reviewReplay()!;
    expect(obsolete.beginWarning()).toBe(true);
    expect(visit.walk('spec002:C02')).toBe(true);
    expect(obsolete.confirm()).toBe(false);
    expect(visit.walk('spec002:C03')).toBe(true);
    expect(visit.walk('spec002:C02')).toBe(true);
    expect(visit.walk('spec002:C01')).toBe(true);
    for (const roomId of ['spec001:R12', 'spec002:C01'] as const) {
      expect(visit.arrive(current(visit.capture()), { ok: true, kind: 'arrival', message: '', destination: {
        roomId: roomId as RoomId, safePositionId: (roomId + '.entry') as SafePositionId, activity: 'stable-exploration',
      } })).toBe(true);
      expect(visit.roomId).toBe(roomId);
      if (roomId === 'spec001:R12') {
        expect(visit.reviewReplay()).toBeNull();
        expect(visit.walk('spec002:C01')).toBe(false);
      }
    }
    expect(visit.instruments.exchange).toBe(exchange);
    const confirmed = visit.reviewReplay()!;
    expect(confirmed.beginWarning()).toBe(true);
    expect(confirmed.confirm()).toBe(true);
    expect(confirmed.confirm()).toBe(false);
    expect(visit.reviewReplay()).toBeNull();
    const fresh = visit.capture();
    const retired = fresh.episodes.spec002.archivedRuns.at(-1)!;
    expect(retired.journal).toEqual(reviewed.episodes.spec002.activeRun.journal);
    expect(retired.journal.hypotheses.at(-1)?.assessment?.evidenceId).toBe(retired.journal.evidence.at(-1)?.id);
    expect(campaignChoiceIssue(fresh, { ...recognized, archivedRuns: [...recognized.archivedRuns, recognized.activeRun],
      activeRun: { runId: fresh.episodes.spec002.activeRun.runId, choices: { 'IC-B1': null, 'IC-B2': null } } })).toBeNull();
    expect(visit.roomId).toBe('spec002:C01');
    expect(visit.instruments.notebook.receipts()).toEqual([]);
    expect(visit.instruments.assistance.history).toEqual([]);
    const { ticket } = visit.instruments;
    expect(ticket.awarded).toBe(false);
    expect(ticket.bench).toBe('open');
    visit.stamped();
    expect(visit.walk('spec002:C02')).toBe(true);
    expect(visit.walk('spec002:C03')).toBe(false);
    expect(visit.walk('spec002:C01')).toBe(true);
    ticket.configure('repaired');
    ticket.measure();
    ticket.lookCarrier();
    expect(visit.walk('spec002:C02')).toBe(true);
    ticket.loadStrip();
    ticket.send('intact');
    ticket.send('damaged');
    expect(ticket.compare()).toContain('O01 earned');
    visit.stamped();
    expect(visit.walk('spec002:C03')).toBe(true);
    expect(visit.capture().episodes.spec002.activeRun.completedObjectiveIds).toEqual(['spec002:O01']);
    expect(visit.instruments.exchange.current.trace).toBeUndefined();
  });

  it('retains only played Customs observations and both measured Foundry FCS values through return, recapture and replay', () => {
    let c = original;
    for (const room of ['C11', 'C09', 'C07', 'C06', 'C04', 'C03', 'C02', 'C01']) c = walk(c, 'spec002:' + room);
    const visit = createGuestCityVisit(c);
    const ticket = visit.instruments.ticket;
    const openReading = ticket.measure();
    ticket.configure('repaired');
    const repairedReading = ticket.measure();
    const carrier = ticket.lookCarrier();
    expect(visit.walk('spec002:C02')).toBe(true);
    ticket.loadStrip();
    ticket.send('intact');
    ticket.send('damaged');
    expect(ticket.compare()).toContain('X1 complete');
    expect(visit.walk('spec002:C01')).toBe(true);
    ticket.configure('fiber');
    const prior = visit.capture();
    expect(visit.capture()).toEqual(prior);
    expect(campaignChoiceIssue(prior, recognized)).toBeNull();
    const readings = prior.episodes.spec002.activeRun.journal.evidence.filter(e => e.caseId === 'spec002:X1');
    expect(readings.map(e => e.stepId)).toEqual(['measure-customs', 'fit-connection', 'measure-customs', 'look-carrier', 'intact-1', 'damaged-2', 'fit-connection']);
    expect(readings.map(e => e.configurationRevision)).toEqual([1, 2, 2, 2, 2, 2, 3]);
    expect(readings.filter(e => e.roomId === 'spec002:C01').map(e => e.result)).toEqual([
      openReading, 'Replacement copper lead', repairedReading, carrier, 'Matched fiber pair',
    ]);
    expect(readings[0]!.fields).not.toHaveProperty('carrier');
    expect(readings.slice(4, 6).map(e => [e.roomId, e.fields['suppliedFcsHex'], e.fields['computedFcsHex']])).toEqual([
      ['spec002:C02', 'f2 a2 5e 6b', 'f2 a2 5e 6b'], ['spec002:C02', 'f2 a2 5e 6b', '64 92 59 1c'],
    ]);
    expect(readings.slice(0, -1).every(e => e.stale && e.staleReason === 'Bench connection changed')).toBe(true);
    const reopened = createGuestCityVisit(prior);
    expect(reopened.capture()).toEqual(prior);
    expect(reopened.instruments.ticket.bench).toBe('fiber');
    reopened.instruments.ticket.measure();
    expect(campaignChoiceIssue(reopened.capture(), recognized)).toBeNull();
    const replay = visit.reviewReplay()!;
    expect(replay.beginWarning() && replay.confirm()).toBe(true);
    expect(visit.archivedRuns.at(-1)!.journal.evidence).toEqual(prior.episodes.spec002.activeRun.journal.evidence);
    const fresh = visit.capture();
    expect(fresh.episodes.spec002.activeRun.journal.evidence).toEqual([]);
    expect(campaignChoiceIssue(fresh, { ...recognized, archivedRuns: [...recognized.archivedRuns, recognized.activeRun],
      activeRun: { runId: fresh.episodes.spec002.activeRun.runId, choices: { 'IC-B1': null, 'IC-B2': null } } })).toBeNull();
  });

  it('exposes the retained C03 receipt, assessment and hint on return and keeps the live register empty', () => {
    let c = original;
    for (const room of ['C11', 'C09', 'C07', 'C06', 'C04', 'C03']) c = walk(c, 'spec002:' + room);
    const visit = createGuestCityVisit(c);
    expect(visit.walk('spec002:C02')).toBe(true);
    expect(visit.walk('spec002:C03')).toBe(true);
    const { notebook, assistance, exchange } = visit.instruments;
    expect(exchange.current.trace).toBeUndefined();
    const rows = notebook.receipts();
    expect(rows).toHaveLength(1);
    const retained = ledger.activeRun.journal.evidence[0]!;
    expect(rows[0]).toMatchObject({ key: retained.id, saved: retained });
    expect(notebook.hypotheses[0]?.result).toEqual({ interpretation: 'contradicts', receiptKey: retained.id });
    expect(assistance.history).toEqual(ledger.activeRun.journal.assistance);
    expect(visit.capture().episodes.spec002.activeRun.journal).toEqual(ledger.activeRun.journal);
    notebook.pin('A new send needs its own receipt.');
    expect(notebook.assess(1, retained.id, 'supports')).toBe(false);
    expect(exchange.send('A').kind).toBe('link-trace');
    expect(notebook.assess(1, notebook.receipts()[1]!.key, 'contradicts')).toBe(true);
    const continued = visit.capture();
    expect(campaignChoiceIssue(continued, recognized)).toBeNull();
    expect(visit.walk('spec002:C02')).toBe(true);
    expect(visit.walk('spec002:C01')).toBe(true);
    visit.instruments.ticket.measure();
    expect(visit.walk('spec002:C02')).toBe(true);
    expect(visit.walk('spec002:C03')).toBe(true);
    exchange.send('B');
    expect(visit.capture().episodes.spec002.activeRun.journal.evidence.slice(-3).map(e => e.stepId))
      .toEqual(['A-to-B-0', 'measure-customs', 'B-to-A-1']);
    const remount = createGuestCityVisit(continued);
    expect(remount.instruments.notebook.receipts()).toHaveLength(2);
    expect(remount.capture()).toEqual(continued);
  });

  it('rejects unsafe activity, failed walks, stale confirmation and reused identities without retiring anything', () => {
    expect(arriveInCampaign(original, current(original), { ok: false, reason: 'exit-locked', message: '' })).toBeNull();
    expect(() => walk(original, 'spec002:C01')).toThrow();
    expect(() => walk(original, 'spec001:R12')).toThrow();
    for (const kind of ['room-transition', 'active-encounter', 'shutdown', 'pending-effect'] as const) {
      expect(replayIronCity(original, { kind }, decision)).toBeNull();
    }
    for (const change of [{ adventureId: nextId }, { retiredRunId: nextId }, { nextRunId: 'invalid' },
      { nextRunId: ledger.activeRun.runId }, { nextRunId: ledger.archivedRuns[0]!.runId }]) {
      expect(replayIronCity(original, current(original), { ...decision, ...change })).toBeNull();
    }
    expect(original.episodes.spec002.archivedRuns).toHaveLength(1);
  });
});
