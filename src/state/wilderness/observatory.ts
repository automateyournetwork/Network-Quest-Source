// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { AccordAccount } from './binding.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import { createAccountReplay, installWildernessReplay, type RestartHost } from './replay.ts';
export type { RestartHost } from './replay.ts';

// A host that offers only the Observatory must never accept a W01 retirement.
export function installObservatoryReturn(host: RestartHost, candidate: WildernessSnapshot, expected: WildernessSnapshot) {
  return installWildernessReplay(host, candidate, expected, 'return');
}

export function createAccountReturn(host: RestartHost, account: AccordAccount) {
  return createAccountReplay(host, account, 'return');
}
