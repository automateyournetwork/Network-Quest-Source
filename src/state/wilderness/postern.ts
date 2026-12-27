// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import { createCampaignSaveReader } from '../migrations/campaign.ts';
import { wildernessDispatch } from '../migrations/wilderness.ts';
import { createWildernessImageReader } from '../migrations/wilderness-campaign.ts';
import { sameOrigin } from '../migrations/wilderness-origins.ts';
import { posternReading, signedHallReceipt } from '../postern.ts';
import type { ActivityState, CampaignState, CityRun } from '../types.ts';
import type { WildernessOrigin, WildernessRun, WildernessSnapshot } from './campaign-types.ts';
import { moveWilderness } from './run.ts';

const outer = Object.freeze({
  roomId: 'spec007:W01', safePositionId: 'spec007:W01.entry', activity: 'stable-exploration',
} as const);
const desk = { roomId: 'spec002:C12', safePositionId: 'spec002:C12.entry' } as const;
const reasons = {
  invalid: 'The city record could not be verified. Keep the current fieldwork and try another record.',
  away: 'The Postmistress needs you at the C12 handover desk in the current city run.',
  unsigned: 'The Hall has no verified ruling for this run. Finish the hearing at C11 first.',
  shutdown: 'IC-E3 seals the Postern in both directions. Replay Iron City to earn a service ruling. An earlier service ruling can only support a separate Dead Letter investigation from the title.',
  missing: 'The desk has no verified receipt for this letter. Send it to the gateway at C12. An existing O08 stamp counts only once.',
  unfiled: 'The gateway has the letter. File the receipt at the C12 handover desk before crossing.',
  changed: 'This handover belongs to a different trip. Keep your fieldwork and check the current city run.',
  outside: 'Return to the Outer Postern at W01 before taking the road back to C12.',
  unsafe: 'Finish the current action before using the Postern.',
  identity: 'The new expedition needs its own run and journal. Keep the city record and try again.',
  anchor: 'The city cannot resume safely at C12. Stay at W01 or resume the earlier adventure from the title.',
} as const;

function closed(reason: keyof typeof reasons) {
  return { ok: false, reason, message: reasons[reason] } as const;
}

// G1 suspends the entire v2 guest adventure at C12. Revalidate that same
// boundary in either direction. The historical reader checks relationships
// in the image. Account ownership and locked choices require the G2 service.
function readGuest(source: CampaignState) {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(source));
    const read = createCampaignSaveReader().read(bytes);
    return read.status === 'ready' && !read.migrated ? read.snapshot : null;
  } catch {
    return null;
  }
}

export function enterPostern(source: CampaignState, activity?: ActivityState['kind']) {
  const snapshot = readGuest(source);
  if (!snapshot) return closed('invalid');
  const run = snapshot.episodes.spec002.activeRun;
  if (snapshot.episodeId !== 'spec002' || run.roomId !== desk.roomId || run.safePositionId !== desk.safePositionId
    || run.safeState === 'safe-preparation' || (activity !== undefined && activity !== run.safeState)) return closed('away');
  return handover(snapshot.adventureId, run);
}

function handover(adventureId: CampaignState['adventureId'], run: CityRun) {
  if (run.safeState === 'safe-preparation') return closed('unsafe');
  const signed = signedHallReceipt(run);
  if (!signed) return closed('unsigned');
  if (signed.option === 'IC-E3') return closed('shutdown');
  const { slip, repair } = signed;
  if (Object.hasOwn(slip.fields, 'repair') && slip.fields['repair'] !== repair) return closed('invalid');
  const reading = posternReading(run);
  if (reading.kind !== 'service' || !reading.lead) return closed('missing');
  if (!reading.earned) return closed('unfiled');
  const { lead } = reading;
  const trip = Object.freeze({
    adventureId, runId: run.runId, activity: run.safeState, origin: signed.option, repair,
    dispatchId: signed.fields.dispatchId, verdictId: signed.verdictId, hallReceiptId: slip.id,
    leadId: lead.id, attempt: lead.attempt, revision: lead.configurationRevision, frame: lead.fields.frame,
  });
  return { ok: true, destination: outer, trip } as const;
}

export type PosternTrip = Extract<ReturnType<typeof enterPostern>, { ok: true }>['trip'];

/** No arrival, filing, award or state update is performed by either check. */
export function returnPostern(source: CampaignState, trip: PosternTrip, from: string = outer.roomId) {
  if (from !== outer.roomId) return closed('outside');
  const checked = enterPostern(source);
  if (!checked.ok) return checked;
  if (!agrees(trip, checked.trip)) return closed('changed');
  return { ok: true, destination: { ...desk, activity: checked.trip.activity } } as const;
}

export type FirstExpedition = { readonly runId: string; readonly segmentId: string };

// A suspended city is only one part of this image. Admit the whole campaign,
// including every prior origin, before considering either direction.
export function admitWildernessCampaign(snapshot: WildernessSnapshot) {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
    const read = createWildernessImageReader().readNative(bytes);
    return read.status === 'ready' ? read.snapshot : null;
  } catch {
    return null;
  }
}

function refused(snapshot: WildernessSnapshot, reason: keyof typeof reasons) {
  return { ...closed(reason), snapshot } as const;
}

/** Shared W01 proposal. The caller derives the origin and must still admit
 * the whole image to check identities, earlier records and provenance. */
export function firstWildernessRun(origin: WildernessOrigin, ids?: FirstExpedition): WildernessRun | null {
  if (typeof ids?.runId !== 'string' || typeof ids.segmentId !== 'string') return null;
  return {
    runId: ids.runId, replay: null, archivedSegments: [],
    roomId: outer.roomId, safePositionId: outer.safePositionId, safeState: outer.activity,
    origin,
    activeSegment: {
      segmentId: ids.segmentId, return: null, proofs: {}, choices: { 'spec007:EW-B1': null, 'spec007:EW-B2': null },
      journal: { mapRoomIds: [outer.roomId], discoveryIds: [], completedQuestIds: [], personalNotes: '',
        hypotheses: [], assistance: [], evidence: [] },
    },
  };
}

/** Candidate only. Keep the original until authorization and room loading
 * succeed. The current trip opens the door, even when the expedition itself
 * began with a different dispatch. Only a first visit consumes fresh IDs. */
export function preparePostern(snapshot: WildernessSnapshot, activity: ActivityState['kind'], first?: FirstExpedition) {
  const source = admitWildernessCampaign(snapshot);
  if (!source) return refused(snapshot, 'invalid');
  const { spec002, spec007 } = source.episodes;
  const city = spec002.activeRun;
  if (source.episodeId !== 'spec002' || city.roomId !== desk.roomId || city.safePositionId !== desk.safePositionId) {
    return refused(snapshot, 'away');
  }
  if (activity !== city.safeState) return refused(snapshot, 'unsafe');
  const gate = handover(source.adventureId, city);
  if (!gate.ok) return refused(snapshot, gate.reason);
  if (spec007.activeRun) {
    // W01 was visited in this run's first segment. Use the existing travel
    // rules to record the visit once, including after a return to W09.
    const resumed = Object.freeze({ ...source, episodeId: 'spec007' } as const);
    const arrival = moveWilderness(resumed, spec007.activeRun.safeState, 'atlas', outer.roomId);
    return arrival.ok ? { ...gate, snapshot: arrival.snapshot } as const : refused(snapshot, 'invalid');
  }
  const { origin, runId, verdictId, leadId } = gate.trip;
  const activeRun = firstWildernessRun({ kind: origin, sourceRunId: runId, verdictId, leadId }, first);
  if (!activeRun) return refused(snapshot, 'identity');
  const next = admitWildernessCampaign({ ...source, episodeId: 'spec007',
    episodes: { ...source.episodes, spec007: { ...spec007, activeRun } } });
  return next ? { ...gate, snapshot: next } as const : refused(snapshot, 'identity');
}

/** Re-read today's service at W01. A past origin or old trip cannot reopen
 * a closed city. Retain an existing C12 debrief when it is still current. */
export function preparePosternReturn(snapshot: WildernessSnapshot, activity: ActivityState['kind']) {
  const source = admitWildernessCampaign(snapshot);
  if (!source) return refused(snapshot, 'invalid');
  const { spec002, spec007 } = source.episodes;
  const run = spec007.activeRun;
  if (source.episodeId !== 'spec007' || run?.roomId !== outer.roomId) return refused(snapshot, 'outside');
  if (activity !== run.safeState) return refused(snapshot, 'unsafe');
  const city = spec002.activeRun;
  const gate = handover(source.adventureId, city);
  if (!gate.ok) return refused(snapshot, gate.reason);
  const activeRun = city.roomId === desk.roomId ? city : { ...city, ...desk, safeState: 'stable-exploration' as const };
  const next = admitWildernessCampaign({ ...source, episodeId: 'spec002', episodes: { ...source.episodes,
    spec002: { ...spec002, activeRun }, spec007: { ...spec007, earlierEpisodeId: 'spec002' } } });
  if (!next) return refused(snapshot, 'anchor');
  return { ok: true, destination: { ...desk, activity: activeRun.safeState }, trip: gate.trip, snapshot: next } as const;
}

type DeadLetterOffer = {
  readonly adventureId: string;
  readonly origin: Extract<WildernessOrigin, { kind: 'dead-letter' }>;
};

const archiveReasons = {
  invalid: reasons.invalid,
  resume: 'An expedition is already underway. Resume it from the title to keep its original dispatch.',
  'no-shutdown': 'The Dead Letter is available only during a signed IC-E3 shutdown. Check the current city ruling at the Hall.',
  'no-archive': 'The Postern is sealed. This adventure has no earlier signed service ruling for the Dead Letter. Replay Iron City to earn one.',
  'case-changed': 'The archived case has changed. Check the current adventure at the title before setting out.',
} as const;

/** Title inspection only. Recheck the offer at selection time. An old offer
 * can veto a mismatch, never supply history, reopen C12 or replace a run. */
export function inspectDeadLetter(snapshot: WildernessSnapshot, offered?: DeadLetterOffer) {
  const decline = (reason: keyof typeof archiveReasons) =>
    ({ ok: false, reason, message: archiveReasons[reason], snapshot } as const);
  const source = admitWildernessCampaign(snapshot);
  if (!source) return decline('invalid');
  if (source.episodes.spec007.activeRun) return decline('resume');
  const dispatch = wildernessDispatch(source.episodes.spec002);
  if (dispatch.kind !== 'shutdown') return decline('no-shutdown');
  if (!dispatch.deadLetter) return decline('no-archive');
  const origin = Object.freeze(dispatch.deadLetter);
  const { adventureId } = source;
  if (offered !== undefined && (!sameId(offered?.adventureId, adventureId)
    || offered.origin?.kind !== 'dead-letter' || !sameOrigin(offered.origin, origin))) {
    return decline('case-changed');
  }
  const message = origin.letter === 'copy'
    ? 'Archived copy. The receipt records an earlier delivery to the local gateway. The Postern stays sealed.'
    : 'Supplied example. No earlier delivery receipt could be verified. The Postern stays sealed.';
  return Object.freeze({ ok: true, snapshot: source, adventureId, origin, message } as const);
}
