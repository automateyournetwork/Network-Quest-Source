// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { isFreeRoom } from '../../domain/episode-access.ts';
import earlier from '../../services/campaign-policy.generated.json' with { type: 'json' };
import { FREE_CITY_ROOMS } from '../../services/level-save-policy.ts';
import { own, policy, steps } from '../../services/wilderness-rules.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import { admitWildernessCampaign, preparePosternReturn } from './postern.ts';
import { worldLocation } from './run.ts';
import { createWildernessTransitions, type TravelSource } from './transition.ts';

type Level = 'episode1' | 'episode2' | 'episode3';
export type WildernessRights = Readonly<Partial<Record<Level, boolean>>> | null | undefined;
const underworld = new Set(Object.values(earlier.underworldPositions).map(p => p.roomId));
const city = new Set(Object.values(earlier.cityEntries));
const free = new Set(['spec007:W01', 'spec007:W02', 'spec007:W03']);

function owned(rights: WildernessRights, level: Level) {
  try { return !!rights && Object.hasOwn(rights, level) && rights[level] === true; }
  catch { return false; }
}

/** Price boundary only. A room's roads, evidence and story still apply. */
export function campaignRoomAccess(roomId: string, rights: WildernessRights) {
  if (typeof roomId !== 'string') return 'unknown';
  if (own(policy.rooms, roomId)) return free.has(roomId) || owned(rights, 'episode3') ? 'play' : 'scenic';
  if (city.has(roomId)) return FREE_CITY_ROOMS.includes(roomId) || owned(rights, 'episode2') ? 'play' : 'scenic';
  if (underworld.has(roomId)) return isFreeRoom(roomId) || owned(rights, 'episode1') ? 'play' : 'scenic';
  return 'unknown';
}

// Several trials can use the same loan station or earlier observation.
// Keep the T059 evidence vocabulary as the sole list of ticket locations.
const stations = new Map<string, { loans: Set<string>; visits: Set<string> }>();
for (const [subject, trials] of Object.entries(steps)) {
  for (const trial of Object.values(trials)) for (const step of trial) {
    if (step.route === 'field') continue;
    const at = stations.get(step.roomId) ?? { loans: new Set<string>(), visits: new Set<string>() };
    if (step.route === 'loan') at.loans.add(subject);
    else at.visits.add(step.sourceRoomId);
    stations.set(step.roomId, at);
  }
}

// A mutable caller can edit a nested ledger between two access checks.
// Reuse only complete, immutable images after admission. Never cache rights.
function frozen(value: unknown): boolean {
  return !value || typeof value !== 'object' || (Object.isFrozen(value) && Object.values(value).every(frozen));
}

/** One per adventure host. Use travel for every real arrival, including
 * Atlas loads. Only a successful T064 finish may replace the host image.
 * A scenic visit holds a room name alone. Leaving simply drops it. */
export function createWildernessAccess(current: () => TravelSource, readRights: () => WildernessRights) {
  function rights() {
    try { return readRights(); }
    catch { return null; }
  }
  let scenic: string | null = null;
  // W01 is a free arrival for ordinary travel. Retiring an expedition still
  // needs Level 3 and a playable source, including from a suspended realm.
  function canReplay() {
    const { snapshot, activity } = current();
    const here = snapshot && worldLocation(snapshot);
    const grants = rights();
    return scenic === null && !!here && here.safeState === activity && owned(grants, 'episode3')
      && campaignRoomAccess(here.roomId, grants) === 'play';
  }
  const travel = createWildernessTransitions(current, (to, kind) => kind === 'restart'
    ? canReplay() : scenic === null && campaignRoomAccess(to.roomId, rights()) === 'play');

  const admitted = new WeakSet<WildernessSnapshot>();
  function anchor() {
    const { snapshot, activity } = current();
    if (travel.pending || !snapshot || snapshot.episodeId !== 'spec007') return null;
    const known = admitted.has(snapshot);
    const checked = known ? snapshot : admitWildernessCampaign(snapshot);
    if (!checked) return null;
    if (!known && frozen(snapshot)) admitted.add(snapshot);
    const run = checked.episodes.spec007.activeRun;
    return run && activity === run.safeState ? { snapshot, activity, roomId: run.roomId } : null;
  }

  // Local eligibility to start an action. Evidence, confirmation, replay
  // prerequisites and the single account slot each have their own checks.
  function play() {
    if (scenic !== null) return null;
    const here = anchor();
    if (!here) return null;
    const { roomId } = here;
    const paid = owned(rights(), 'episode3');
    if (!paid && !free.has(roomId)) return null;
    const { objectiveId } = own(policy.rooms, roomId)!;
    const { accordProof, accordId, verdictObjective, verdictId } = policy.choices;
    const bindingId = !paid ? null : objectiveId === accordProof ? accordId
      : objectiveId === verdictObjective ? verdictId : null;
    return Object.freeze({ roomId, objectiveId, bindingId, hasReplayAccess: paid,
      loanIds: Object.freeze(Array.from(stations.get(roomId)?.loans ?? [])) });
  }

  // A tour follows the physical roads without opening gates or marking
  // discoveries. Earlier ticket views and the C12 desk are single stops.
  function visit(roomId: string) {
    if (travel.pending) return false;
    const access = rights();
    if (campaignRoomAccess(roomId, access) !== 'scenic') return false;
    if (scenic !== null) {
      if (!own(policy.rooms, scenic)?.neighbors.includes(roomId)) return false;
    } else {
      const here = anchor();
      if (!here) return false;
      if (own(policy.rooms, roomId)) {
        if (roomId !== here.roomId && !own(policy.rooms, here.roomId)!.neighbors.includes(roomId)) return false;
      } else {
        if (campaignRoomAccess(here.roomId, access) !== 'play') return false;
        if (roomId === 'spec002:C12') {
          if (!preparePosternReturn(here.snapshot, here.activity).ok) return false;
        } else if (!stations.get(here.roomId)?.visits.has(roomId)) return false;
      }
    }
    scenic = roomId;
    return true;
  }

  return Object.freeze({
    travel, visit, leave() { scenic = null; },
    // Ticket visits use the paid earlier corridors, even when the
    // destination itself is an opening room. Recheck both the host
    // identity and the grants on measurement and again before filing.
    canVisitStation(expected: WildernessSnapshot, roomId: string) {
      const here = anchor();
      if (scenic !== null || here?.snapshot !== expected || !stations.get(here.roomId)?.visits.has(roomId)) return false;
      const allowed = rights();
      return campaignRoomAccess(here.roomId, allowed) === 'play' && owned(allowed, 'episode2')
        && (city.has(roomId) || underworld.has(roomId) && owned(allowed, 'episode1'));
    },
    get scenic() { return scenic; },
    get canReplay() { return !travel.pending && canReplay(); },
    get play() { return play(); },
    get canRequestSave() { return play() !== null; },
  });
}
