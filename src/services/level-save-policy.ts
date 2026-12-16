// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CampaignState } from '../state/types';

/**
 * Store-agnostic Level 2 save boundary. This mirrors the city half of
 * `EpisodeOneSavePolicy::isFreeCityProgress` in server/src (spec 005 L2-08) so the Steam edition
 * judges a slot by the same rule as the web server: a city run that stays inside C01-C03 with
 * objectives O01-O02, the Ledger Moth recruit and no choices, archive or verdict is free. Anything
 * else needs Level 2 (episode 2), whichever store supplied it. Keep this list in step with PHP.
 */
export const FREE_CITY_ROOMS: readonly string[] = ['spec002:C01', 'spec002:C02', 'spec002:C03'];
const CITY_OBJECTIVES = ['spec002:O01', 'spec002:O02'];
const CITY_QUESTS = ['spec002:X1', 'spec002:QUEST-neighbor-delivery'];
const CITY_ACHIEVEMENTS = ['spec002:ACH-two-byte-letter'];
const CITY_FLAGS = ['spec002:FLAG-moved-entry', 'spec002:FLAG-moth-bookmark'];
const CITY_RECRUITS = ['spec002:CHAR-ledger-moth'];
const PAID_CITY_RECORDS = ['spec002:FACT-unavailable-span', 'spec002:EFFECT-dispatch-span'];
const within = (values: readonly unknown[], allowed: readonly string[]) => values.every(value => allowed.includes(String(value)));

export function isFreeCityProgress(campaign: CampaignState): boolean {
  const city = campaign.episodes?.spec002;
  if (!city || city.archivedRuns.length) return false;
  const run = city.activeRun, journal = run.journal;
  if (!journal || !FREE_CITY_ROOMS.includes(String(run.roomId)) || !/^spec002:C0[123]\./.test(String(run.safePositionId ?? ''))
    || run.choices?.['IC-B1'] != null || run.choices?.['IC-B2'] != null || run.safeState === 'safe-continue'
    || !within(run.completedObjectiveIds, CITY_OBJECTIVES) || !within(run.completedQuestIds, CITY_QUESTS)
    || !within(run.achievementIds, CITY_ACHIEVEMENTS) || !within(Object.keys(run.flags ?? {}), CITY_FLAGS)
    || !within(run.recruits.map(recruit => recruit.characterId), CITY_RECRUITS) || run.issuedInventory.length
    || run.dialogueEffectIds.some(id => PAID_CITY_RECORDS.includes(String(id)))
    || journal.factIds.some(id => PAID_CITY_RECORDS.includes(String(id)))
    || !within(journal.mapRoomIds, FREE_CITY_ROOMS)) return false;
  for (const rows of [journal.hypotheses, journal.evidence, journal.assistance] as readonly (readonly { readonly roomId?: unknown }[])[]) {
    for (const row of rows) {
      const room = String(row.roomId ?? '');
      // Evidence may carry an earlier Level 1 room. Only a city room outside C01-C03 is paid.
      if (room.startsWith('spec002:') && !FREE_CITY_ROOMS.includes(room)) return false;
    }
  }
  return !campaign.outcomeHistory.some(row => row.episodeId === 'spec002');
}
