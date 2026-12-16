// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { createIntroductionRuntime, restoreIntroduction } from '../../src/app/adventure';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import { arriveInCampaign } from '../../src/state/navigation';
import { captureOutcomeContext } from '../../src/state/outcomes';
import { createReducerState } from '../../src/state/reducer';
import { balcony } from '../fixtures/migrations/spec001-cases';
import { classify, gate } from './iron-threshold-fixture';
import { q } from './outcome-fixture';

const read = createCampaignSaveReader().read(Buffer.from(JSON.stringify(balcony.expected)));
if (read.status !== 'ready') throw new Error('Expected the authored R12 save');
const restored = createReducerState(restoreIntroduction(createIntroductionRuntime(), read));

describe('T043 · the R12 Walk control', () => {
  for (const route of ['copper', 'fiber', 'radio'] as const) {
    it.each(['permanent', 'temporary'] as const)(route + ' %s opens the same working Customs bench', selection => {
      const { f, outcomes } = classify(route, selection);
      expect(gate(f.state()).city).toBeUndefined();
      const dismiss = outcomes.prepareDismissal(f.state(), captureOutcomeContext(f.state())!);
      if (!dismiss.ok) throw new Error(dismiss.reason);
      outcomes.commit(f.store, dismiss.change);
      const game = f.game(), { action, city, result } = gate(f.state());
      expect(action).toMatchObject({ label: 'Walk to Threshold Customs' });
      expect(action?.unavailableReason).toBeUndefined();
      expect(result.status).toBe('handled');
      if (!city) throw new Error('Expected the city visit');
      expect(city.episodeId).toBe('spec002');
      const visit = createGuestCityVisit(city);
      expect(visit.roomId).toBe('spec002:C01');
      expect(visit.handover).toMatchObject({ route, outcome: selection === 'temporary' ? 'E02' : 'E01',
        caveatIds: selection === 'temporary' ? ['spec001:FACT-repair-maintenance'] : [] });
      expect(city.episodes.spec002.activeRun).toMatchObject({ safePositionId: 'spec002:C01.entry', completedObjectiveIds: [],
        choices: { 'IC-B1': null, 'IC-B2': null }, journal: { mapRoomIds: ['spec002:C01'], evidence: [] } });
      expect(city.player.inventory).toEqual(game.world.inventory);
      expect(city.notebook).toEqual(game.notebook);
      expect(city.outcomeHistory).toEqual(game.outcomeHistory.map(event => ({ episodeId: 'spec001', event })));
      expect(visit.instruments.ticket.awarded).toBe(false);
      expect(visit.walk('spec002:C02')).toBe(true);
    });
  }

  it('withholds entry after deliberate isolation, including an E03-only history at a safe balcony', () => {
    const { f } = classify('copper', 'shutdown');
    expect(gate(f.state()).city).toBeUndefined();
    expect(gate({ ...f.state(), runtime: { ...f.state().runtime, activity: { kind: 'stable-exploration' } } }).city).toBeUndefined();
  });

  it('requires an installed opening, a valid origin and a matching O12 handover even on direct Walk', () => {
    const game = restored.runtime.game!;
    expect(gate(restored, false).result.status).toBe('unavailable');
    const usable = gate(restored);
    expect(usable.city?.episodes.spec002.activeRun.runId).toBe(game.ironCity!.activeRun.runId);
    expect(usable.city?.outcomeHistory).toHaveLength(2);
    const event = game.outcomeHistory.at(-1)!;
    for (const changed of [
      { ...game, world: { ...game.world, completedObjectiveIds: game.world.completedObjectiveIds.filter(id => id !== q('O12')) } },
      { ...game, world: { ...game.world, completedObjectiveIds: game.world.completedObjectiveIds.filter(id => id !== q('O04')) } },
      { ...game, world: { ...game.world, roomId: q<'room'>('R11') } },
      { ...game, world: { ...game.world, position: { safePositionId: q<'safe-position'>('R01.entry') } } },
      { ...game, outcomeHistory: [] },
      { ...game, outcomeHistory: [{ ...event, caveatIds: [] }] },
      { ...game, outcomeHistory: [{ ...event, route: 'fiber' as const }] },
      { ...game, outcomeHistory: [{ ...event, attemptId: game.outcomeHistory[0]!.attemptId }] },
      { ...game, outcomeHistory: [...game.outcomeHistory, { ...event, outcome: 'E03' as const }] },
    ]) {
      const { city, result } = gate({ ...restored, runtime: { ...restored.runtime, game: changed } });
      expect(result.status).not.toBe('handled'); expect(city).toBeUndefined();
    }
    const campaign = usable.city!;
    expect(arriveInCampaign({ ...campaign, episodeId: 'spec001', outcomeHistory: [] }, { kind: 'safe-continue' }, {
      ok: true, kind: 'arrival', message: '', destination: { roomId: 'spec002:C01' as typeof game.world.roomId,
        safePositionId: 'spec002:C01.entry' as typeof game.world.position.safePositionId, activity: 'stable-exploration' },
    })).toBeNull();
  });
});
