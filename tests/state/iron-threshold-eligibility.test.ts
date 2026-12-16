// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createIntroductionRuntime, restoreIntroduction } from '../../src/app/adventure';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import { captureOutcomeContext } from '../../src/state/outcomes';
import { createReducerState } from '../../src/state/reducer';
import { arrival, historicalBytes } from '../fixtures/migrations/spec001-cases';
import ledge from '../fixtures/migrations/spec002-chain.json';
import { classify, gate } from './iron-threshold-fixture';
import { fixture, q } from './outcome-fixture';

type Journey = ReturnType<typeof fixture>;

function walk(journey: Journey, room: string) {
  expect(journey.move(room).status).toBe('handled');
  expect(journey.game().world.roomId).toBe(q(room));
  expect(journey.game().world.continueOutcome).toBeNull();
}

function resume(source: unknown) {
  const read = createCampaignSaveReader().read(Buffer.from(historicalBytes(source)));
  if (read.status !== 'ready') throw new Error(`Expected a playable save, received ${read.status}`);
  const journey = fixture();
  journey.replace(createReducerState(restoreIntroduction(createIntroductionRuntime(), read)));
  return journey;
}

function enterCustoms(journey: Journey) {
  const game = journey.game();
  expect(journey.state().runtime.activity?.kind).toBe('stable-exploration');
  expect(game.world).toMatchObject({ roomId: q('R12'), position: { safePositionId: q('R12.entry') }, continueOutcome: null });
  const { result, action, city } = gate(journey.state());
  expect(action?.label).toBe('Walk to Threshold Customs');
  expect(action?.unavailableReason).toBeUndefined();
  expect(result.status).toBe('handled');
  if (!city) throw new Error('Expected the R12 Walk action to admit the campaign');

  const { inventory, recruits, activeAllyIds, compendiumIds, ...underworld } = game.world;
  expect(city.adventureId).toBe(game.adventureId);
  expect(city.episodeId).toBe('spec002');
  expect(city.episodes.spec001).toEqual({ ...underworld, safeState: 'stable-exploration', assistance: game.assistance });
  expect(city.player).toEqual({ inventory, recruits, activeAllyIds, compendiumIds });
  expect(city.notebook).toEqual(game.notebook);
  expect(city.outcomeHistory).toEqual(game.outcomeHistory.map(event => ({ episodeId: 'spec001', event })));
  expect(city.episodes.spec002.activeRun).toMatchObject({ roomId: 'spec002:C01', safePositionId: 'spec002:C01.entry',
    safeState: 'stable-exploration', completedObjectiveIds: [], journal: { mapRoomIds: ['spec002:C01'], evidence: [] } });
  const visit = createGuestCityVisit(city);
  expect(visit.roomId).toBe('spec002:C01');
  return visit;
}

describe('T044 · return to the Iron Threshold after exploring the Underworld', () => {
  for (const route of ['copper', 'fiber', 'radio'] as const) {
    it.each(['permanent', 'temporary'] as const)(route + ' %s keeps its handover after leaving the balcony', selection => {
      const { f, outcomes } = classify(route, selection);
      const dismissal = outcomes.prepareDismissal(f.state(), captureOutcomeContext(f.state())!);
      if (!dismissal.ok) throw new Error(dismissal.reason);
      expect(outcomes.commit(f.store, dismissal.change).ok).toBe(true);
      const outcome = selection === 'permanent' ? 'E01' : 'E02';
      const history = f.game().outcomeHistory;
      expect(f.state().runtime.activity?.kind).toBe('safe-continue');
      expect(f.game().world.continueOutcome).toBe(outcome);

      walk(f, 'R11');
      walk(f, { copper: 'R04', fiber: 'R06', radio: 'R08' }[route]);
      walk(f, 'R11');
      walk(f, 'R12');
      expect(f.game().outcomeHistory).toEqual(history);
      const visit = enterCustoms(f);
      expect(visit.handover).toEqual(history[0]);
      expect(visit.handover).toMatchObject({ route, outcome,
        caveatIds: selection === 'temporary' ? [q('FACT-repair-maintenance')] : [] });
    });
  }

  it.each([arrival.prior, arrival.expected])('returns from a $contentVersion Arrival Lift save with the later E02 handover', source => {
    const f = resume(source);
    expect(f.game().world).toMatchObject({ roomId: q('R01'), continueOutcome: null });
    for (const room of ['R02', 'R10', 'R11', 'R12']) walk(f, room);
    const visit = enterCustoms(f);
    const campaign = visit.capture();
    expect(campaign.episodes.spec002.activeRun.runId).toBe(source.adventureId);
    expect(campaign.outcomeHistory).toEqual(arrival.expected.outcomeHistory.map(event => ({ episodeId: 'spec001', event })));
    expect(visit.handover).toEqual(arrival.expected.outcomeHistory[1]);
    expect(campaign.notebook.personalNotes).toBe(arrival.expected.notebook.personalNotes);
    expect(campaign.player.activeAllyIds).toEqual(arrival.expected.world.activeAllyIds);
  });

  it('keeps the gate closed after the same return walk with O11 and unfinished validation', () => {
    const f = resume(ledge.input);
    walk(f, 'R11');
    walk(f, 'R12');
    expect(f.game().world.completedObjectiveIds).toContain(q('O11'));
    expect(f.game().world.completedObjectiveIds).not.toContain(q('O12'));
    const { result, city, action } = gate(f.state());
    expect(action?.unavailableReason).toBeTruthy();
    expect(result).toMatchObject({ status: 'unavailable', reason: 'exit-locked' });
    expect(city).toBeUndefined();
  });
});
