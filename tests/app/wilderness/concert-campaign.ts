// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import { toCanopy } from './observatory-campaign.ts';
import { city } from './road-campaign.ts';

export function concertHost(origin?: 'span' | 'courier' | WildernessSnapshot) {
  const host = toCanopy(typeof origin === 'string' ? city(origin) : origin);
  for (const room of ['W10','W12','W13','W14','W16']) host.move(room);
  const rights = { episode2: !!origin };
  const access = createWildernessAccess(() => ({ snapshot: host.current(), activity: worldLocation(host.current())!.safeState }),
    () => ({ ...rights, episode3: host.state.allowed }));
  return { ...host, access, rights };
}
