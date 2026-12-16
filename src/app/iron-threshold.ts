// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { ContentRegistry } from '../content/registry';
import type { futureDoor } from '../content/schema-types.generated';
import type { RoomId, SafePositionId } from '../domain/types';
import { conditionSatisfied } from '../state/conditions';
import { campaignForCityEntry } from '../state/migrations/campaign';
import { arriveInCampaign, type Navigation } from '../state/navigation';
import { ironThresholdHandover } from '../state/repair-handover';
import { advanceDirtyGeneration } from '../state/snapshot';
import type { ReducerState } from '../state/reducer';
import type { CampaignState } from '../state/types';
import { playable, unavailable } from '../ui/controller-store';
import type { EpisodeDoor } from '../ui/verbs';

/** The registry reserves the door in both editions. Only a loaded opening can admit a walk. */
export function createIronThresholdDoor(door: futureDoor, registry: ContentRegistry,
  openingLoaded: () => boolean, enter: (campaign: CampaignState, before: ReducerState) => boolean): EpisodeDoor {
  const requirement = 'The clerk needs a validated permanent repair or temporary bypass on the copper, fiber or radio route. A borrowed installation travels with its maintenance obligation.';
  function pending(state: ReducerState) {
    const { game, activity } = state.runtime;
    if (!game || !playable(state) || activity?.kind !== 'stable-exploration' && activity?.kind !== 'safe-continue'
      || game.world.roomId !== door.roomId || String(game.world.position.safePositionId) !== 'spec001:R12.entry') {
      return 'Finish the current activity and return to the Threshold entrance.';
    }
    const opening = { loaded: openingLoaded(), history: game.outcomeHistory };
    if (!conditionSatisfied({ kind: 'future-door-open', futureDoorId: door.id }, game.world, registry, opening)) {
      return opening.loaded ? requirement : 'Threshold Customs is unavailable in this visit.';
    }
    return undefined;
  }
  return {
    id: door.id, hotspotId: 'spec001:HOTSPOT-r12-1', label: 'Walk to Threshold Customs', pending,
    get description() {
      return openingLoaded()
        ? 'The clerk admits a validated repair or working bypass. Walk to Threshold Customs in Iron City. You can return to this balcony from Customs.'
        : 'Threshold Customs is unavailable in this visit. You can revisit the Underworld from this balcony.';
    },
    walk(before) {
      const reason = pending(before);
      if (reason) return unavailable('exit-locked', reason);
      const { game, activity } = before.runtime;
      if (!game || activity?.kind !== 'safe-continue' && activity?.kind !== 'stable-exploration') return unavailable('exit-locked', requirement);
      const campaign = campaignForCityEntry(game, activity.kind);
      const arrived = arriveInCampaign(campaign, activity, { ok: true, kind: 'arrival', message: '', destination: {
        roomId: 'spec002:C01' as RoomId, safePositionId: 'spec002:C01.entry' as SafePositionId, activity: 'stable-exploration',
      } });
      if (!arrived) return unavailable('exit-locked', requirement);
      return { status: 'ready', commit: () => enter(arrived, before)
        ? { status: 'handled', message: 'Arrived at Threshold Customs.' }
        : unavailable('room-unavailable', 'Customs could not admit this visit. You are still at the Threshold.') };
    },
  };
}

/** Install the loaded balcony from the current visit. Walking back uses the existing
 * adventure, account and run, including observations made since leaving R12. */
export function returnFromCustoms(before: ReducerState, campaign: CampaignState, navigation: Navigation): ReducerState | null {
  return installBalcony(before, campaign, navigation, 'walk');
}

/** A revoked city grant may strand a restored player beyond Customs. Resume
 * only a real, previously earned balcony. This is not a walk through the city. */
export function resumeLockedHandover(before: ReducerState, campaign: CampaignState, navigation: Navigation): ReducerState | null {
  const { persistence, auth } = before.runtime;
  const slot = persistence.knownSlot;
  const { spec001: physical, spec002: { activeRun } } = campaign.episodes;
  if (auth.status !== 'authenticated' || !persistence.accountBacked || !slot || slot.adventureId !== campaign.adventureId
    || slot.episodeId !== 'spec002' || slot.roomId !== activeRun.roomId || campaign.entry === 'direct'
    || !/^spec002:C(?:0[4-9]|1[0-2])$/.test(activeRun.roomId)
    || String(physical.roomId) !== 'spec001:R12' || String(physical.position.safePositionId) !== 'spec001:R12.entry'
    || !ironThresholdHandover(physical, campaign.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []))) return null;
  return installBalcony(before, campaign, navigation, 'resume');
}

function installBalcony(before: ReducerState, campaign: CampaignState, navigation: Navigation, source: 'walk' | 'resume'): ReducerState | null {
  const { game, activity, persistence } = before.runtime;
  if (!game || activity?.kind !== 'city-exploration' || before.control.pending || campaign.adventureId !== game.adventureId
    || campaign.episodeId !== 'spec002' || String(game.world.roomId) !== 'spec001:R12') return null;
  const floor = navigation.resolve(game.world, 'spec001:R12.entry' as SafePositionId, 'stable-exploration');
  if (!floor.ok) return null;
  const returned: CampaignState | null = source === 'walk'
    ? arriveInCampaign(campaign, { kind: campaign.episodes.spec002.activeRun.safeState }, { ...floor, kind: 'arrival' })
    : { ...campaign, episodeId: 'spec001', episodes: { ...campaign.episodes,
      spec001: { ...campaign.episodes.spec001, safeState: 'stable-exploration', continueOutcome: null } } };
  const dirtyGeneration = advanceDirtyGeneration(persistence.dirtyGeneration);
  if (!returned || dirtyGeneration === null) return null;
  const { safeState, assistance, ...world } = returned.episodes.spec001;
  return { ...before, runtime: { ...before.runtime, cityCampaign: undefined, cityDecisionPending: false, checkpoint: null, activity: { kind: safeState },
    game: { ...game, world: { ...world, ...returned.player }, assistance, notebook: returned.notebook, ironCity: returned.episodes.spec002,
      outcomeHistory: returned.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []),
      historyAtCityReturn: returned.outcomeHistory },
    persistence: { ...persistence, dirtyGeneration, status: persistence.status === 'saved' ? 'unsaved' : persistence.status } } };
}
