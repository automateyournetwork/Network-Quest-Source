// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CharacterId } from '../domain/types';
import type { ActiveAllies, CityLedger, RecruitProgress } from './types';

export const mothId = 'spec002:CHAR-ledger-moth' as CharacterId;
export const sealId = 'spec002:CHAR-arp-seal' as CharacterId;

export function cityRecruits(ledger?: CityLedger) {
  return ledger?.activeRun.recruits.filter(r => r.characterId === mothId || r.characterId === sealId) ?? [];
}

/** Both realms use these same two places. Retired runs never contribute members. */
export function partyPlaces(ids: readonly CharacterId[], permanent: readonly RecruitProgress[], ledger?: CityLedger): ActiveAllies | null {
  if (!Array.isArray(ids) || ids.length > 2 || new Set(ids).size !== ids.length) return null;
  const roster = [...permanent, ...cityRecruits(ledger)];
  if (!ids.every(id => roster.some(member => member.characterId === id))) return null;
  return ids.length === 0 ? [] : ids.length === 1 ? [ids[0]!] : [ids[0]!, ids[1]!];
}
