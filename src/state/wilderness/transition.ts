// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { prepareDeadLetter, prepareEarlierLevel, prepareWildernessResume, prepareWildernessStart } from '../../app/wilderness/entry.ts';
import type { ContentRegistry } from '../../content/registry.ts';
import { own } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import type { ActivityState, RuntimeState, SafeState } from '../types.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import { admitWildernessCampaign, preparePostern, preparePosternReturn, type FirstExpedition } from './postern.ts';
import { confirmedWildernessReplay, moveWilderness, worldLocation } from './run.ts';

export type TravelSource =
  | { readonly snapshot: WildernessSnapshot; readonly activity: ActivityState['kind'] }
  | { readonly snapshot: null; readonly activity: null; readonly runtime: RuntimeState };

export type TravelRequest =
  | { readonly kind: 'walk' | 'atlas'; readonly roomId: string }
  | { readonly kind: 'return' }
  | { readonly kind: 'resume-earlier' }
  | { readonly kind: 'restart'; readonly candidate: WildernessSnapshot }
  | { readonly kind: 'postern'; readonly first?: FirstExpedition }
  | { readonly kind: 'start'; readonly registry: ContentRegistry; readonly first: FirstExpedition }
  | { readonly kind: 'earlier'; readonly registry: ContentRegistry; readonly level: 'spec001' | 'spec002' }
  | { readonly kind: 'dead-letter'; readonly offered: Parameters<typeof prepareDeadLetter>[2]; readonly first: FirstExpedition }
  | { readonly kind: 'resume'; readonly offered?: Parameters<typeof prepareWildernessResume>[2] };

export interface TravelDestination {
  readonly roomId: string;
  readonly safePositionId: string;
  readonly activity: SafeState;
}

const messages = {
  busy: 'Finish the current journey or cancel it before setting out again.',
  changed: 'Your adventure changed. Check the current room before trying again.',
  invalid: 'The starting record could not be verified. Check the adventure before travelling.',
  access: 'Play is unavailable at that destination. Check your access or continue where you are.',
  failed: 'The room did not load. Try again or continue where you are.',
  cancelled: 'Journey cancelled. Your previous location is still available.',
  settled: 'That journey has ended. Choose a destination again.',
  unsafe: 'Finish the current action before travelling.',
  outside: 'Resume the expedition before choosing a Wilderness road.',
  'no-road': 'There is no road to that room from here. Check the local exits.',
  undiscovered: 'Visit the room on foot before using the Atlas.',
} as const;

function blocked(source: TravelSource, reason: string, message: string) {
  const recovery = source.snapshot === null
    ? { kind: 'title', label: 'Back to the title' } as const
    : { kind: 'continue', label: 'Continue playing' } as const;
  return { ok: false, snapshot: source.snapshot, reason, message, recovery } as const;
}

function propose(source: TravelSource, request: TravelRequest) {
  const { snapshot, activity } = source;
  if (!snapshot) {
    if (request.kind !== 'start' || activity !== null || source.runtime.activity !== null) {
      return blocked(source, 'changed', messages.changed);
    }
    return prepareWildernessStart(source.runtime, request.registry, request.first);
  }
  switch (request.kind) {
    case 'postern': return preparePostern(snapshot, activity, request.first);
    case 'return': return preparePosternReturn(snapshot, activity);
    // The title resumes exactly the parked earlier adventure. This does
    // not walk through C12 or start a level nobody has played.
    case 'resume-earlier': {
      const ledger = snapshot.episodes.spec007;
      if (ledger.entry || worldLocation(snapshot)?.safeState !== activity) return blocked(source, 'unsafe', messages.unsafe);
      return { ok: true, snapshot: Object.freeze({ ...snapshot, episodeId: ledger.earlierEpisodeId }) } as const;
    }
    case 'restart': {
      const review = confirmedWildernessReplay(snapshot, activity, request.candidate);
      if (!review) return blocked(source, 'changed', messages.changed);
      return { ok: true, snapshot: request.candidate } as const;
    }
    case 'resume': return prepareWildernessResume(snapshot, activity, request.offered);
    case 'earlier': return prepareEarlierLevel(snapshot, activity, request.level, request.registry);
    case 'dead-letter': return prepareDeadLetter(snapshot, activity, request.offered, request.first);
    case 'walk':
    case 'atlas': {
      const move = moveWilderness(snapshot, activity, request.kind, request.roomId);
      if (move.ok) return move;
      return blocked(source, move.reason, 'gate' in move ? move.gate.message : own(messages, move.reason) ?? messages.changed);
    }
    default: return blocked(source, 'changed', messages.changed);
  }
}

// A fresh title has no image to compare. Remember just the start conditions,
// including the distinction between an unknown and a confirmed empty slot.
function titleCheck(runtime: RuntimeState) {
  const { auth, persistence } = runtime;
  const { status, clientGeneration } = auth;
  const { knownSlot, status: saveStatus } = persistence;
  return (now: TravelSource) => now.snapshot === null && now.runtime === runtime
    && !runtime.activity && !runtime.game && !runtime.cityCampaign && !runtime.cityArrivalPending && !runtime.cityDecisionPending
    && runtime.auth === auth && auth.status === status && auth.clientGeneration === clientGeneration
    && runtime.persistence === persistence && persistence.status === saveStatus && !persistence.pendingRequest
    && persistence.knownSlot === knownSlot;
}

/** One controller per adventure host. Keep the current image, activity and scene
 * intact during loading. Treat pending as an unsafe room-transition for saves.
 * Stage the destination off screen. Install only the successful finish result
 * together with that scene, synchronously. Discard every other staged scene. */
export function createWildernessTransitions(current: () => TravelSource,
  canPlay: (destination: TravelDestination, kind: TravelRequest['kind']) => boolean) {
  let pending = false;
  // Reuse only immutable results issued here. Successive walks should not
  // require two more full history reads on every road.
  const arrivals = new WeakSet<WildernessSnapshot>();
  function permitted(destination: TravelDestination, kind: TravelRequest['kind']) {
    try { return canPlay(destination, kind) === true; }
    catch { return false; }
  }

  function begin(request: TravelRequest) {
    const source = current();
    if (pending) return blocked(source, 'busy', messages.busy);
    const { snapshot, activity } = source;
    const { kind } = request;
    // Validate and keep an immutable baseline even if the caller loaded a
    // mutable image. Never repair a failed arrival by merging two ledgers.
    const before = snapshot && (arrivals.has(snapshot) ? snapshot : admitWildernessCampaign(snapshot));
    if (snapshot && !before) return blocked(source, 'invalid', messages.invalid);
    const title = source.snapshot === null ? titleCheck(source.runtime) : null;
    // A confirmed replay is also bound to the exact host object reviewed.
    const proposal = propose(source.snapshot && before && request.kind !== 'restart'
      ? { snapshot: before, activity: source.activity } : source, request);
    if (!proposal.ok) return blocked(source, proposal.reason, proposal.message);
    const location = worldLocation(proposal.snapshot);
    if (!location) return blocked(source, 'invalid', messages.invalid);
    const { roomId, safePositionId, safeState } = location;
    const destination = Object.freeze({ roomId, safePositionId, activity: safeState });
    const arrival = Object.freeze({ ...proposal, destination });
    pending = true;
    if (!permitted(destination, kind)) {
      pending = false;
      return blocked(current(), 'access', messages.access);
    }
    let done = false;
    function finish(loaded: TravelDestination | 'failed' | 'cancelled') {
      if (done) return blocked(current(), 'settled', messages.settled);
      done = true;
      try {
        const arrived = agrees(loaded, destination);
        const allowed = arrived && permitted(destination, kind);
        const now = current();
        if (snapshot !== now.snapshot || activity !== now.activity || (title && !title(now)) ||
          (snapshot !== before && !agrees(now.snapshot, before))) return blocked(now, 'changed', messages.changed);
        if (loaded === 'cancelled') return blocked(now, loaded, messages.cancelled);
        if (!arrived) return blocked(now, 'failed', messages.failed);
        if (!allowed) return blocked(now, 'access', messages.access);
        arrivals.add(arrival.snapshot);
        return arrival;
      } finally {
        pending = false;
      }
    }
    // A renderer may need the candidate to construct its detached controls.
    // It cannot publish through this callback. Only finish checks the final
    // location, the unchanged source and the current rights together.
    function stage<T>(prepare: (candidate: WildernessSnapshot, to: TravelDestination) => T) {
      return done ? undefined : prepare(arrival.snapshot, destination);
    }
    return Object.freeze({ ok: true, destination, stage, finish } as const);
  }

  return Object.freeze({ begin, get pending() { return pending; } });
}
