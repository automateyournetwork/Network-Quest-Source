// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { ContentRegistry } from '../../content/registry.ts';
import { posternCapture } from '../../domain/network/ipv4-header.ts';
import { campaignFromUnderworld } from '../../state/migrations/campaign.ts';
import { createWildernessImageReader } from '../../state/migrations/wilderness-campaign.ts';
import { apprenticeDiscovery } from '../../state/party.ts';
import type { ActivityState, CampaignState, RuntimeState } from '../../state/types.ts';
import type { WildernessOrigin, WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { admitWildernessCampaign, firstWildernessRun, inspectDeadLetter, type FirstExpedition } from '../../state/wilderness/postern.ts';
import { worldLocation } from '../../state/wilderness/run.ts';
import { startIntroduction } from '../adventure.ts';

export { prepareWildernessResume } from './resume.ts';

type Activity = ActivityState['kind'];
type Offer = Extract<ReturnType<typeof inspectDeadLetter>, { ok: true }>;
type TitleOrigin = Extract<WildernessOrigin, { kind: 'direct' | 'dead-letter' }>;
const reader = createWildernessImageReader();
const encode = (source: unknown) => new TextEncoder().encode(JSON.stringify(source));

export const wildernessStart = Object.freeze({
  label: 'Start Level 3 · The Endless Wilderness',
  recap: 'A signal from the Underworld reached the Iron Threshold. The city couriers can carry a frame to the gateway. Beyond it, Atlas needs a route for the letter and a way for the reply to come home. You can begin here without playing or buying either earlier level.',
  message: 'The Blank Atlas. Atlas lends you an unstamped NQ letter as an example. Find Gary the Gateway at the Outer Postern. Your earlier levels stay fresh.',
});

const reasons = {
  busy: 'Finish the current account or room operation before starting Level 3.',
  occupied: 'Review your current adventure first. Load the existing save or review replacement separately.',
  invalid: 'The campaign could not be verified. Keep the current adventure and check the record.',
  unsafe: 'Finish the current action before changing levels.',
  identity: 'The expedition needs its own run and journal. Keep your progress and try again.',
  unavailable: 'The starting room is unavailable. Keep the current adventure and retry from the title.',
  'case-changed': 'Check the archived case again at the title before taking the letter.',
  earlier: 'This level has no fresh start here. Continue your existing adventure.',
} as const;

function refused<T extends WildernessSnapshot | null>(snapshot: T, reason: keyof typeof reasons) {
  return { ok: false, snapshot, reason, message: reasons[reason] } as const;
}

function arrival(snapshot: WildernessSnapshot, message: string) {
  const { roomId, safePositionId, safeState } = worldLocation(snapshot)!;
  const destination = Object.freeze({ roomId, safePositionId, activity: safeState });
  return { ok: true, snapshot, destination, origin: snapshot.episodes.spec007.activeRun!.origin, message } as const;
}

// The exercise frame is separate from the journal. Only a verified copy
// can name a prior transmission. A supplied example has no lead ID.
function firstVisit<T extends WildernessSnapshot | null>(before: T, source: WildernessSnapshot,
  origin: TitleOrigin, first: FirstExpedition, message: string) {
  const activeRun = firstWildernessRun(origin, first);
  if (!activeRun) return refused(before, 'identity');
  const spec007 = { ...source.episodes.spec007, activeRun, ...(origin.kind === 'direct' && { entry: 'direct' as const }) };
  const next = admitWildernessCampaign({ ...source, episodeId: 'spec007', episodes: { ...source.episodes, spec007 } });
  if (!next) return refused(before, 'identity');
  const copy = origin.kind === 'dead-letter' && origin.letter === 'copy';
  const frame = copy ? source.episodes.spec002.archivedRuns.find(run => run.runId === origin.sourceRunId)
    ?.journal.evidence.find(row => row.id === origin.leadId)?.fields['frame']
    : Array.from(posternCapture(), octet => octet.toString(16).padStart(2, '0')).join(' ');
  if (typeof frame !== 'string') return refused(before, 'invalid');
  const letter = Object.freeze({ kind: copy ? 'copy' : 'example', frame } as const);
  return Object.freeze({ ...arrival(next, message), letter });
}

/** New adventure at the title only. The slot controls own occupied-slot
 * review. This proposal never installs a runtime or enables any write. */
export function prepareWildernessStart(runtime: RuntimeState, registry: ContentRegistry, first: FirstExpedition) {
  const { auth, persistence } = runtime;
  if (persistence.pendingRequest || persistence.status === 'saving' || runtime.cityDecisionPending || runtime.cityArrivalPending
    || !['guest', 'authenticated'].includes(auth.status)) return refused(null, 'busy');
  if (runtime.game || runtime.cityCampaign || persistence.knownSlot
    || (auth.status === 'authenticated' && persistence.knownSlot === undefined)) return refused(null, 'occupied');
  try {
    const fresh = startIntroduction(runtime, registry);
    // Defer the apprentice page until the player actually begins Level 1.
    const campaign = campaignFromUnderworld(fresh.game!, 'stable-exploration');
    const source = reader.read(encode({ ...campaign, player: { ...campaign.player, compendiumIds: [] } }));
    if (source.status !== 'ready' || !source.migrated) return refused(null, 'invalid');
    return firstVisit(null, source.snapshot, { kind: 'direct' }, first, wildernessStart.message);
  } catch {
    return refused(null, 'unavailable');
  }
}

/** Only the current, rechecked case supplies an origin. Keep IC-E3 sealed. */
export function prepareDeadLetter(snapshot: WildernessSnapshot, activity: Activity, offered: Offer, first: FirstExpedition) {
  if (!offered?.ok) return refused(snapshot, 'case-changed');
  let checked: ReturnType<typeof inspectDeadLetter>;
  try {
    checked = inspectDeadLetter(snapshot, offered);
  } catch (error) {
    // A malformed selection can contain non-string IDs. Never fall back
    // to the current case when the original offer cannot be compared.
    if (!(error instanceof TypeError)) throw error;
    return refused(snapshot, 'case-changed');
  }
  if (!checked.ok) return checked;
  if (worldLocation(checked.snapshot)?.safeState !== activity) return refused(snapshot, 'unsafe');
  return firstVisit(snapshot, checked.snapshot, checked.origin, first,
    'The Dead Letter. ' + checked.message + ' Test a fresh transmission on the Wilderness field link.');
}

/** Start an untouched earlier level once. Never project the v2 validation
 * copy over the campaign. It omits Wilderness allies and outcome history. */
export function prepareEarlierLevel(snapshot: WildernessSnapshot, activity: Activity,
  level: CampaignState['episodeId'], registry: ContentRegistry) {
  const source = admitWildernessCampaign(snapshot);
  if (!source) return refused(snapshot, 'invalid');
  if (worldLocation(source)?.safeState !== activity) return refused(snapshot, 'unsafe');
  const { entry: cityEntry, ...rest } = source;
  const { entry, ...ledger } = source.episodes.spec007;
  if (!ledger.activeRun || !(entry || (level === 'spec001' && cityEntry))) return refused(snapshot, 'earlier');
  const { spec001, spec002 } = source.episodes;
  const spec007 = { ...ledger, earlierEpisodeId: level };
  if (level === 'spec002') {
    const run = spec002.activeRun;
    const activeRun = { ...run, journal: { ...run.journal, mapRoomIds: [run.roomId] } };
    const next = admitWildernessCampaign({ ...rest, episodeId: level, entry: 'direct',
      episodes: { spec001, spec002: { ...spec002, activeRun }, spec007 } });
    return next ? Object.freeze(arrival(next, 'Begin Level 2 at Threshold Customs. Your expedition is kept.'))
      : refused(snapshot, 'invalid');
  }
  if (level !== 'spec001') return refused(snapshot, 'earlier');
  try {
    const room = registry.record(spec001.roomId);
    const anchor = spec001.position.safePositionId;
    if (room?.kind !== 'room' || !room.safePositions.some(position => position.id === anchor)
      || !registry.safePosition(anchor)?.eligibleStates.includes(spec001.safeState)) return refused(snapshot, 'unavailable');
    const player = { ...source.player, compendiumIds: apprenticeDiscovery(registry, room) };
    const next = admitWildernessCampaign({ ...rest, episodeId: level, player, episodes: { spec001, spec002, spec007 } });
    return next ? Object.freeze(arrival(next, 'Begin Level 1 at the Arrival Lift. Your Iron City and Wilderness progress is kept.'))
      : refused(snapshot, 'invalid');
  } catch {
    return refused(snapshot, 'unavailable');
  }
}
