// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { directJumpCampaign, playLevelOneFromDirect } from '../../src/app/level-two-access';
import { createIntroductionRuntime, startIntroduction } from '../../src/app/adventure';
import { arriveInCampaign } from '../../src/state/navigation';
import type { CampaignState } from '../../src/state/types';
import type { RoomId, SafePositionId } from '../../src/domain/types';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import { balcony } from '../fixtures/migrations/spec001-cases';
import { registry } from '../ui/inventory-fixture';

// Spec 005 T513: Level 2 progress made from a direct start survives playing Level 1 and later crossing the Iron Threshold.
describe('direct start then Level 1 then the Iron Threshold', () => {
  it('arrives at Customs from R12 with the same city run: progress, journal and run id are kept', () => {
    const runtime = startIntroduction(createIntroductionRuntime(), registry);
    const direct = directJumpCampaign(runtime.game!);
    const run = direct.episodes.spec002.activeRun;
    const progressed: CampaignState = { ...direct, episodes: { ...direct.episodes, spec002: { ...direct.episodes.spec002,
      activeRun: { ...run, roomId: 'spec002:C02' as never, safePositionId: 'spec002:C02.entry' as never, completedObjectiveIds: ['spec002:O01'] as never,
        journal: { ...run.journal, personalNotes: 'kept', mapRoomIds: ['spec002:C01', 'spec002:C02'] as never } } } } };
    const level1 = playLevelOneFromDirect(progressed)!;
    expect(level1.episodes.spec002).toEqual(progressed.episodes.spec002);
    // Play Level 1 to the Iron Threshold: the released balcony campaign supplies a valid R12 Underworld and handover.
    const read = createCampaignSaveReader().read(Buffer.from(JSON.stringify(balcony.expected)));
    if (read.status !== 'ready') throw new Error('Expected the released balcony fixture');
    const atBalcony = { ...read.snapshot, adventureId: level1.adventureId, episodes: { ...read.snapshot.episodes, spec002: level1.episodes.spec002 } } as CampaignState;
    const arrived = arriveInCampaign({ ...atBalcony, episodeId: 'spec001' }, { kind: 'safe-continue' }, { ok: true, kind: 'arrival', message: '', destination: {
      roomId: 'spec002:C01' as RoomId, safePositionId: 'spec002:C01.entry' as SafePositionId, activity: 'stable-exploration' } });
    expect(arrived).not.toBeNull();
    const after = arrived!.episodes.spec002.activeRun;
    expect(after.runId).toBe(run.runId);
    expect(after.completedObjectiveIds).toEqual(['spec002:O01']);
    expect(after.journal.personalNotes).toBe('kept');
    expect(after.journal.mapRoomIds).toEqual(['spec002:C01', 'spec002:C02']);
    expect(arrived!.episodes.spec002.archivedRuns).toEqual([]);
    expect(arrived!.entry).toBeUndefined();
  });
});
