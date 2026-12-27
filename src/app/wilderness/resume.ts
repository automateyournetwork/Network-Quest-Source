// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { agrees } from '../../state/city-outcomes.ts';
import { wildernessDispatch } from '../../state/migrations/wilderness.ts';
import { ironThresholdHandover } from '../../state/repair-handover.ts';
import type { ActivityState } from '../../state/types.ts';
import type { WildernessOrigin, WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { admitWildernessCampaign } from '../../state/wilderness/postern.ts';
import { worldLocation } from '../../state/wilderness/run.ts';

const reasons = {
  invalid: 'The adventure could not be verified. Keep your current progress and check the saved record.',
  unstarted: 'There is no expedition to resume. Choose a Level 3 starting route from the title.',
  unsafe: 'Finish the current action before resuming Level 3.',
  changed: 'The adventure has changed. Check the current expedition at the title before resuming.',
} as const;

function originalRoute(origin: WildernessOrigin) {
  switch (origin.kind) {
    case 'direct': return 'The Blank Atlas';
    case 'IC-E1': return 'The Spare Road';
    case 'IC-E2': return 'The Last Courier';
    case 'dead-letter': return origin.letter === 'copy'
      ? 'The Dead Letter (archived copy)' : 'The Dead Letter (supplied example)';
  }
}

// The receipt can outlive the direct city start. Give directions for the
// parked repair without granting travel or replacing either adventure.
function throughCustoms(source: WildernessSnapshot) {
  const { spec001: world, spec007 } = source.episodes;
  if (spec007.entry || spec007.earlierEpisodeId !== 'spec001') return null;
  if (String(world.roomId) === 'spec001:R12' && String(world.position.safePositionId) === 'spec001:R12.entry'
    && ironThresholdHandover(world, source.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []))) return null;
  return `Choose Game → Resume earlier adventure for ${world.roomId.slice(-3)}. Finish the repair or bypass, then Walk from R12 to C01.`;
}

// The crossing and the player's access are still checked separately at W01.
export function cityStatus(source: WildernessSnapshot) {
  const current = wildernessDispatch(source.episodes.spec002);
  if (current.kind === 'waiting') return { kind: 'waiting', verdict: null,
    message: 'The Postern is closed. Iron City needs a signed ruling from the Hall.' } as const;
  const { verdict } = current;
  if (current.kind === 'shutdown') return { kind: 'shutdown', verdict,
    message: 'IC-E3 seals the Postern in both directions. You can still resume this expedition.' } as const;
  if (!current.leadId) return { kind: 'missing', verdict,
    message: `${verdict} needs a verified transmission at C12 before the Postern can open.` } as const;
  if (!current.filed) return { kind: 'unfiled', verdict,
    message: `File the ${verdict} receipt at C12 before crossing the Postern.` } as const;
  const detour = throughCustoms(source);
  return { kind: 'filed', verdict, detour,
    message: `The ${verdict} handover is filed. ${detour ?? 'Check the road back to C12 at W01.'}` } as const;
}

/** Describe the choices the player has before they leave this expedition. */
export function wildernessWayBack(source: WildernessSnapshot) {
  if (source.episodes.spec007.entry) {
    return 'Play Level 1 starts at the lift (R01). Play Level 2 starts at Customs (C01). Both keep your expedition.';
  }
  const city = cityStatus(source);
  if (source.entry) {
    const door = city.kind === 'filed' ? 'Check W01 for C12. ' : city.kind === 'shutdown' ? 'IC-E3 seals the Postern. ' : '';
    return door + 'Play Level 1 keeps your city work. To return afterwards, finish the repair or bypass and Walk from R12 to C01.';
  }
  if (city.kind === 'filed') return city.detour;
  return city.kind === 'waiting' ? throughCustoms(source) ?? city.message : city.message;
}

// A title selection refers to the exact, immutable image inspected earlier.
// Keep the comparison private and local to the lifetime of the offer.
type ResumeOffer = Readonly<{ adventureId: string; runId: string; segmentId: string }>;
const offers = new WeakMap<ResumeOffer, WildernessSnapshot>();

/** Pass the original offer back with the current campaign on selection.
 * This only proposes a destination. Keep the current realm active until
 * access has been checked and the room (including any debrief) has loaded. */
export function prepareWildernessResume(snapshot: WildernessSnapshot, activity: ActivityState['kind'], offered?: ResumeOffer) {
  const refuse = (reason: keyof typeof reasons) => ({ ok: false, reason, message: reasons[reason], snapshot } as const);
  const source = admitWildernessCampaign(snapshot);
  if (!source) return refuse('invalid');
  const run = source.episodes.spec007.activeRun;
  if (!run) return refuse('unstarted');
  if (worldLocation(source)?.safeState !== activity) return refuse('unsafe');
  if (offered !== undefined && !agrees(offers.get(offered), source)) return refuse('changed');

  // Native admission checks the saved anchor even when another realm is
  // selected. Reuse the entire run without visiting W01 or recording travel.
  const { roomId, safePositionId, safeState, origin } = run;
  const destination = Object.freeze({ roomId, safePositionId, activity: safeState });
  const next = source.episodeId === 'spec007' ? source : Object.freeze({ ...source, episodeId: 'spec007' } as const);
  const offer = Object.freeze({ adventureId: source.adventureId, runId: run.runId, segmentId: run.activeSegment.segmentId });
  offers.set(offer, source);
  const action = safeState === 'safe-continue' ? 'Continue the debrief' :
    safeState === 'safe-preparation' ? 'Resume preparation' : 'Resume exploration';
  return Object.freeze({ ok: true, snapshot: next, destination, origin, city: Object.freeze(cityStatus(source)), offer,
    message: `${action} at ${roomId.slice('spec007:'.length)} in ${originalRoute(origin)}.` } as const);
}
