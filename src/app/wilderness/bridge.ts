// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { agrees } from '../../state/city-outcomes.ts';
import { campaignForCityEntry } from '../../state/migrations/campaign.ts';
import { createWildernessImageReader } from '../../state/migrations/wilderness-campaign.ts';
import { earlierView } from '../../state/migrations/wilderness-origins.ts';
import type { ActiveAllies, CampaignState, RuntimeState } from '../../state/types.ts';
import type { WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { admitWildernessCampaign } from '../../state/wilderness/postern.ts';
import { worldLocation } from '../../state/wilderness/run.ts';
import { restoreIntroduction } from '../adventure.ts';

const reader = createWildernessImageReader();
const bytes = (image: unknown) => new TextEncoder().encode(JSON.stringify(image));

/** The earlier engines see the validated two-realm view only. They can
 * change their own journal and append outcomes. They cannot re-order the
 * adventure, rewrite its old events or replace the expedition with a
 * freshly migrated one. Keep guides absent from the earlier roster. */
export function withExpedition(campaign: CampaignState, parked: WildernessSnapshot, restoring = false) {
  const old = earlierView(parked);
  if (!old || (!restoring && parked.episodeId === 'spec007') || parked.adventureId !== campaign.adventureId
    || !agrees(old.outcomeHistory, campaign.outcomeHistory.slice(0, old.outcomeHistory.length))) return null;
  let activeAllyIds: ActiveAllies = parked.player.activeAllyIds;
  if (!agrees(old.player.activeAllyIds, campaign.player.activeAllyIds)) {
    const retained = activeAllyIds.filter(id => !old.player.activeAllyIds.includes(id));
    const [a, b] = [...new Set([...campaign.player.activeAllyIds, ...retained])];
    activeAllyIds = !a ? [] : !b ? [a] : [a, b];
  }
  const spec007 = restoring ? parked.episodes.spec007 : { ...parked.episodes.spec007, earlierEpisodeId: campaign.episodeId };
  const outcomeHistory = [...parked.outcomeHistory, ...campaign.outcomeHistory.slice(old.outcomeHistory.length)];
  return admitWildernessCampaign({ ...campaign, episodeId: restoring ? parked.episodeId : campaign.episodeId,
    saveSchemaVersion: parked.saveSchemaVersion,
    contentVersion: parked.contentVersion, player: { ...campaign.player, activeAllyIds },
    episodes: { ...campaign.episodes, spec007 }, outcomeHistory });
}

export function readAdventure(runtime: RuntimeState, city?: CampaignState): WildernessSnapshot | null {
  const { game, activity, wilderness } = runtime;
  if (!game) return !activity && wilderness ? admitWildernessCampaign(wilderness) : null;
  const kind = activity?.kind;
  const campaign = kind === 'city-exploration' ? city
    : kind === 'stable-exploration' || kind === 'safe-preparation' || kind === 'safe-continue'
      ? campaignForCityEntry(game, kind) : null;
  if (!campaign || campaign.adventureId !== game.adventureId || (kind === 'city-exploration' && campaign.episodeId !== 'spec002')) return null;
  const read = reader.read(bytes(campaign));
  if (read.status !== 'ready' || !read.migrated) return null;
  const snapshot = wilderness ? withExpedition(read.earlier.snapshot, wilderness) : read.snapshot;
  return snapshot && worldLocation(snapshot) ? snapshot : null;
}

/** Retain the identity and the actual account slot. No v1/v2 writer can
 * save this projection while the expedition is parked. */
export function earlierRuntime(runtime: RuntimeState, image: WildernessSnapshot): RuntimeState | null {
  if (image.episodeId === 'spec007') return null;
  const read = reader.readNative(bytes(image));
  if (read.status !== 'ready') return null;
  const restored = restoreIntroduction(runtime, read.earlier);
  return { ...restored, wilderness: read.snapshot.episodes.spec007.activeRun ? read.snapshot : undefined, cityArrivalPending: !!restored.cityCampaign,
    persistence: { ...restored.persistence, knownSlot: runtime.persistence.knownSlot,
      accountBacked: runtime.persistence.accountBacked === true } };
}
