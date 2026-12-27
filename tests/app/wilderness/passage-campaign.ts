// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Test only. Walk through the actual Bridge and Masquerade gates.
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { toCanopy } from './observatory-campaign.ts';
import { city } from './road-campaign.ts';

export function passageHost(source?:'span'|'courier'|WildernessSnapshot) {
  const h = toCanopy(typeof source === 'string' ? city(source) : source);
  for (const id of ['W10','W12','W13','W15','W17']) h.move(id);
  return h;
}
