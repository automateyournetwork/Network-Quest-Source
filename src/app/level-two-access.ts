// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import world from '../../content/spec002/world.json' with { type: 'json' };
import { initialCityRun } from '../state/navigation';
import { campaignFromUnderworld } from '../state/migrations/campaign';
import type { CampaignState, RuntimeState } from '../state/types';

/** Owner decision 2026-12-14: Level 2 (Iron City) offers C01-C03 to everyone. C04-C12 are paid. */
export const freeCityRoomIds: readonly string[] = Object.freeze(['spec002:C01', 'spec002:C02', 'spec002:C03']);
export const isFreeCityRoom = (roomId: string) => freeCityRoomIds.includes(roomId);

export interface Entitlements { readonly episode1: boolean; readonly episode2: boolean }
export type CityRoomAccess = 'play' | 'scenic';
const known = new Set(world.rooms.map(room => room.id));

/** Unknown rooms and unknown entitlement fail closed to the scenic boundary. */
export function cityRoomAccess(roomId: string, entitlements: Pick<Entitlements, 'episode2'> | null | undefined): CityRoomAccess {
  if (!known.has(roomId)) return 'scenic';
  return isFreeCityRoom(roomId) || entitlements?.episode2 === true ? 'play' : 'scenic';
}

/** Sightseeing may follow any street, in both directions, without the lesson stamps that gate story travel. */
export function scenicNeighbors(roomId: string): readonly { readonly id: string; readonly name: string }[] {
  const names = new Map(world.rooms.map(room => [room.id, room.name]));
  return world.walkEdges.flatMap(edge => edge.from === roomId ? [edge.to] : edge.to === roomId ? [edge.from] : [])
    .map(id => ({ id, name: names.get(id)! }));
}
export const cityRoomName = (roomId: string) => world.rooms.find(room => room.id === roomId)?.name ?? roomId;
export const cityRoomScene = (roomId: string) => world.rooms.find(room => room.id === roomId)?.scene ?? '';

export const levelTwoRecap: readonly string[] = Object.freeze([
  'Level 1 took the apprentice through the Underworld to find where a physical link had failed and repair it, permanently or with a borrowed bypass. You do not need to have played it.',
  'The repair earned a strip of old tape stamped NQ. It is the letter that opens the Iron Threshold.',
  'You now stand at Threshold Customs, the gate to Iron City. Inspect the receiving instrument and feed the strip into a whole frame to begin Level 2.',
]);
export const directJumpNote = 'You can start Level 2 directly, with no Level 1 purchase or completion. Rooms C01 to C03 are free to play and your progress saves like any adventure. The rest of the city is open for sightseeing until you own Level 2.';
export const laterLevelOneNote = 'If you play Level 1 later, your Level 2 progress is kept, Level 1 begins fresh, and when you cross the Iron Threshold you continue the same Level 2 run. Nothing is lost.';
export const playLevelOneNote = 'Your Level 2 progress is kept. Level 1 begins fresh. When you later cross the Iron Threshold you continue your same Level 2 run. Nothing is lost.';

/** Spec 005 T513. A real campaign: a pristine Level 1 half, a city run at C01 and no Level 1 handover.
 * `entry: 'direct'` is the additive marker the save contract accepts only with an untouched Level 1 half.
 * Level 1's starting compendium record is held back (the validator requires an empty one) and is restored
 * by playLevelOneFromDirect when Level 1 begins. */
export function directJumpCampaign(game: NonNullable<RuntimeState['game']>): CampaignState {
  const base = campaignFromUnderworld(game, 'stable-exploration');
  const run = initialCityRun(game.adventureId);
  return { ...base, episodeId: 'spec002', entry: 'direct', player: { ...base.player, compendiumIds: [] },
    notebook: { ...base.notebook, mapRoomIds: [game.world.roomId] },
    episodes: { ...base.episodes, spec002: { activeRun: { ...run, journal: { ...run.journal, mapRoomIds: [run.roomId] } }, archivedRuns: [] } } } as CampaignState;
}

export const isDirectStart = (campaign: CampaignState | undefined | null) => campaign?.entry === 'direct' && campaign.episodeId === 'spec002';

/** Pure switch from a direct Level 2 start to Level 1. Level 1 begins fresh at its first room, the city run and every
 * record in it are carried over untouched, and the direct marker is dropped. Crossing the Iron Threshold later uses the
 * ordinary handover and continues this same run. */
export function playLevelOneFromDirect(campaign: CampaignState, startingCompendium: readonly CampaignState['player']['compendiumIds'][number][] = []): CampaignState | null {
  if (!isDirectStart(campaign)) return null;
  const { entry: _entry, ...rest } = campaign;
  return { ...rest, episodeId: 'spec001', player: { ...campaign.player, compendiumIds: [...startingCompendium] } } as CampaignState;
}

export function formatUsd(cents: number) { return 'US$' + (cents / 100).toFixed(2); }
