// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createGuestCityVisit } from '../../../../src/app/iron-city-visit';
import { mountIronCityOpening } from '../../../../src/app/iron-city-exchange';
import { createCampaignSaveReader } from '../../../../src/state/migrations/campaign';
import { arriveInCampaign } from '../../../../src/state/navigation';
import type { RoomId, SafePositionId } from '../../../../src/domain/types';
import maximum from '../../../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import type { CampaignState } from '../../../../src/state/types';
import { balcony } from '../../migrations/spec001-cases';

// The G1 fixture starts after an admitted crossing with the actual migrated balcony state.
const read = createCampaignSaveReader().read(new TextEncoder().encode(JSON.stringify(balcony.expected)));
if (read.status !== 'ready') throw new Error('Expected the authored balcony fixture to migrate.');
const campaign = arriveInCampaign(read.snapshot, { kind: read.underworld.safeState }, {
  ok: true, kind: 'arrival', message: '', destination: { roomId: 'spec002:C01' as RoomId,
    safePositionId: 'spec002:C01.entry' as SafePositionId, activity: 'stable-exploration' },
});
if (!campaign) throw new Error('Expected arrival at Threshold Customs.');
let visit = campaign;
if (new URLSearchParams(location.search).get('visit') === 'signed') {
  // A completed guest revisiting the opening. This branch exists only in the isolated story fixture.
  visit = structuredClone(maximum) as unknown as CampaignState;
  for (const room of ['C11', 'C09', 'C07', 'C06', 'C04', 'C03']) {
    const next = arriveInCampaign(visit, { kind: visit.episodes.spec002.activeRun.safeState }, {
      ok: true, kind: 'arrival', message: '', destination: { roomId: ('spec002:' + room) as RoomId,
        safePositionId: ('spec002:' + room + '.entry') as SafePositionId, activity: 'stable-exploration' },
    });
    if (!next) throw new Error('Expected the signed guest to return through the city.');
    visit = next;
  }
}
mountIronCityOpening(document.querySelector<HTMLElement>('#adventure')!, createGuestCityVisit(visit));
