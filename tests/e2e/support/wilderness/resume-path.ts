// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T076 synthetic history. Keep old signatures and earlier evidence exactly as
// recorded. The first hearing supplies observations only, never a new choice.
import sample from '../../../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json' with { type: 'json' };
import type { RoomId, SafePositionId } from '../../../../src/domain/types';
import { campaignRoomAccess } from '../../../../src/state/wilderness/access';
import { worldLocation } from '../../../../src/state/wilderness/run';
import type { WildernessAccord, WildernessSnapshot } from '../../../../src/state/wilderness/campaign-types';
import { createWildernessImageReader } from '../../../../src/state/migrations/wilderness-campaign';
import { earlierView } from '../../../../src/state/migrations/wilderness-origins';
import { arriveInCampaign } from '../../../../src/state/navigation';

const reader = createWildernessImageReader();
const history = sample as unknown as WildernessSnapshot;
const initial = history.episodes.spec007.archivedRuns[0]!;
export const first = { runId:initial.runId, segmentId:initial.activeSegment.segmentId };
export const grants = { episode1:true, episode2:true, episode3:true } as const;
export const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

// Both earlier debriefs have been dismissed. A walk back to R12 or C12
// must therefore preserve the earlier projection, including the two endings.
export function legacy() {
  const v2 = earlierView(history)!;
  const { spec001, spec002 } = v2.episodes;
  return { ...v2, episodes:{
    spec001:{ ...spec001, safeState:'stable-exploration', continueOutcome:null },
    spec002:{ ...spec002, activeRun:{ ...spec002.activeRun, safeState:'stable-exploration' } },
  } } as const;
}

export function readCampaign(input: unknown, migrate = false): WildernessSnapshot {
  const raw = bytes(input);
  const result = migrate ? reader.read(raw) : reader.readNative(raw);
  if (result.status !== 'ready') throw new Error('Admission failed ' + JSON.stringify([result.status,
    'code' in result && result.code, 'path' in result && result.path]));
  if (result.migrated !== migrate || result.canAutosave || result.canReplace) throw new Error('Unexpected migration.');
  return result.snapshot;
}

// The shipped navigation layer checks adjacent streets, work stamps, both
// entrances and the repair handover. Lift only the two earlier halves back.
export function earlierStep(image: WildernessSnapshot, target: string) {
  const source = reader.readNative(bytes(image));
  const roomId = ((target === 'R12' ? 'spec001:' : 'spec002:') + target) as RoomId;
  if (source.status !== 'ready' || image.episodeId === 'spec007' || campaignRoomAccess(roomId, grants) !== 'play') {
    throw new Error('Earlier visit unavailable.');
  }
  const visit = arriveInCampaign(source.earlier.snapshot, { kind:worldLocation(image)!.safeState }, {
    ok:true, kind:'arrival', message:'', destination:{ roomId, safePositionId:(roomId + '.entry') as SafePositionId,
      activity:'stable-exploration' },
  });
  if (!visit) throw new Error('Earlier road unavailable at ' + target);
  return readCampaign({ ...image, episodeId:visit.episodeId, episodes:{ ...visit.episodes,
    spec007:{ ...image.episodes.spec007, earlierEpisodeId:visit.episodeId } } });
}

// Only inject T056 readings at a room reached by actual travel. A revisit
// must not duplicate the observations. Full room play belongs to later gates.
export function recordFieldwork(image: WildernessSnapshot) {
  const ledger = image.episodes.spec007;
  const run = ledger.activeRun!;
  const segment = run.activeSegment;
  const recorded = segment.journal.evidence;
  const here = initial.activeSegment.journal.evidence.filter(row => row.roomId === run.roomId);
  if (recorded.some(row => row.roomId === run.roomId)) return image;
  const evidence = [...recorded, ...here];
  const proofs = Object.fromEntries(evidence.filter(row => row.kind === 'proof').map(row => [row.subjectId, row.id]));
  return readCampaign({ ...image, episodes:{ ...image.episodes, spec007:{ ...ledger, activeRun:{ ...run,
    activeSegment:{ ...segment, proofs, journal:{ ...segment.journal, evidence } } } } } });
}

export function withAccord(image: WildernessSnapshot, accord: WildernessAccord) {
  const ledger = image.episodes.spec007;
  const run = ledger.activeRun!;
  const segment = run.activeSegment;
  return readCampaign({ ...image, episodes:{ ...image.episodes, spec007:{ ...ledger, activeRun:{ ...run,
    activeSegment:{ ...segment, choices:{ ...segment.choices, 'spec007:EW-B1':accord } } } } } });
}
