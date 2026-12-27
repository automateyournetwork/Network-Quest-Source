// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createIntroductionRuntime, startIntroduction } from '../../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import { earlierRuntime, readAdventure } from '../../../src/app/wilderness/bridge.ts';
import { prepareEarlierLevel } from '../../../src/app/wilderness/entry.ts';
import type { CharacterId } from '../../../src/domain/types.ts';
import { SaveValidator } from '../../../src/services/save-validator.ts';
import { createReducerState } from '../../../src/state/reducer.ts';
import { captureSafeSnapshot, captureSlotSnapshot } from '../../../src/state/snapshot.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createWildernessTransitions } from '../../../src/state/wilderness/transition.ts';

const { registry } = loadIntroductionContent();
const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const initial = createIntroductionRuntime();
const validator = new SaveValidator([]);

describe('T163 · one adventure in the combined frame', () => {
  it('keeps both signed histories and the earlier journal while a Wilderness ally is away', () => {
    const fixture = sample('maximum');
    const guide = fixture.episodes.spec007.collection.recruits[0]!.characterId;
    const friend = fixture.player.recruits[0]!.characterId;
    const current = { ...fixture, episodeId:'spec002', player:{ ...fixture.player, activeAllyIds:[guide,friend] } } as const;
    const runtime = earlierRuntime(initial, current)!;
    const city = runtime.cityCampaign!;
    expect(city.player.activeAllyIds).toEqual([friend]);
    expect(city.outcomeHistory.every(row => ['spec001','spec002'].includes(row.episodeId))).toBe(true);
    expect(readAdventure(runtime, city)).toEqual(current);
    const next = readAdventure(runtime,{ ...city, notebook:{ ...city.notebook,personalNotes:'City observation' },
      player:{ ...city.player, activeAllyIds:[] } })!;
    expect(next.outcomeHistory).toEqual(fixture.outcomeHistory);
    expect(next.episodes.spec007).toEqual(fixture.episodes.spec007);
    expect(next.notebook.personalNotes).toBe('City observation');
    expect(next.player.activeAllyIds).toEqual([guide]);
    expect(Object.isFrozen(next.episodes.spec007)).toBe(true);
    expect(readAdventure(runtime, { ...city, player:{ ...city.player,activeAllyIds:['spec007:CHAR-bogus' as CharacterId] } })).toBeNull();
    expect(readAdventure(runtime, { ...city, outcomeHistory:city.outcomeHistory.slice(1) })).toBeNull();
    expect(readAdventure(runtime, { ...city, adventureId:startIntroduction(initial,registry).game!.adventureId })).toBeNull();
    expect(readAdventure(runtime)).toBeNull();
  });

  it('blocks the two earlier writers before validation, including at R01 and C01', () => {
    const image = sample('minimum');
    for (const level of ['spec001','spec002'] as const) {
      const trip = prepareEarlierLevel(image,'stable-exploration',level,registry);
      if (!trip.ok) throw Error(trip.message);
      const runtime = earlierRuntime(initial,trip.snapshot)!;
      const state = createReducerState({ ...runtime,cityArrivalPending:false });
      expect(runtime.persistence.autosaveEnabled).toBe(false);
      expect(readAdventure(runtime,runtime.cityCampaign)).toEqual(trip.snapshot);
      for (const result of [captureSafeSnapshot(state,validator),captureSlotSnapshot(state,validator),
        captureSlotSnapshot(state,validator,true)]) {
        expect(result).toEqual({ok:false,code:'content-version',path:'/wilderness'});
      }
    }
  });

  it('does not offer an unvisited earlier episode as a resume, or stage after cancellation', () => {
    const image = sample('minimum');
    const controller = createWildernessTransitions(() => ({ snapshot:image, activity:'stable-exploration' }), () => true);
    expect(controller.begin({ kind:'resume-earlier' })).toMatchObject({ok:false,reason:'unsafe'});
    const trip = controller.begin({ kind:'earlier',level:'spec002',registry });
    if (!trip.ok) throw Error(trip.message);
    expect(trip.stage(candidate => candidate.episodeId)).toBe('spec002');
    expect(trip.finish('cancelled')).toMatchObject({ok:false,reason:'cancelled'});
    expect(trip.stage(() => 'late')).toBeUndefined();
    expect(trip.finish(trip.destination)).toMatchObject({ok:false,reason:'settled'});
  });
});
