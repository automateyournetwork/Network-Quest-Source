// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Isolated W06 harness. Take the same R12 handover and C12 filing as T108,
// then play the real W04 bridge before the turn onto the Stone Road.
import postern from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-postern.json' with { type:'json' };
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import { balcony } from '../../fixtures/migrations/spec001-cases.ts';
import { game } from './road-campaign.ts';

function earlierJourney() {
  const reader = createWildernessImageReader();
  const encode = (s:unknown) => new TextEncoder().encode(JSON.stringify(s));
  const physical = reader.read(encode(balcony.expected));
  if (physical.status !== 'ready') throw Error('Missing R12 handover');
  const { player, notebook, outcomeHistory, episodes } = physical.snapshot;
  const both = { ...postern, player, notebook, outcomeHistory:[...outcomeHistory,...postern.outcomeHistory],
    episodes:{ ...postern.episodes, spec001:episodes.spec001 } };
  Reflect.deleteProperty(both,'entry');
  const campaign = reader.readNative(encode(both));
  if (campaign.status !== 'ready') throw Error('Missing filed C12');
  return campaign.snapshot;
}

export function wanCampaign(visit = false) {
  const host = game(visit ? earlierJourney() : undefined);
  host.arrive();
  const rights = { episode1:visit, episode2:visit, episode3:true };
  const access = createWildernessAccess(() => ({ snapshot:host.current(), activity:worldLocation(host.current())!.safeState }),
    () => rights);
  return { ...host, rights, access };
}
