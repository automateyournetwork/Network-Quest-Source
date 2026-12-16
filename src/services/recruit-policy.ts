// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { RecruitProgress } from '../state/types';

export interface RecruitPolicy {
  maxLevel: number;
  abilityIds: readonly string[];
  progressFlagIds: readonly string[];
  abilityIdsByLevel: Readonly<Record<string, readonly string[]>>;
}

/** The v1 and campaign schemas already require unique ability and progress IDs. */
export function validRecruitProgress(recruit: RecruitProgress, rule: RecruitPolicy | undefined): boolean {
  if (!rule || recruit.level > rule.maxLevel) return false;
  const level = String(recruit.level);
  if (!rule.abilityIdsByLevel || !Object.hasOwn(rule.abilityIdsByLevel, level)) return false;
  const abilities = rule.abilityIdsByLevel[level];
  return Array.isArray(abilities) && recruit.abilityIds.length === abilities.length
    && recruit.abilityIds.every(id => abilities.includes(id) && rule.abilityIds.includes(id))
    && recruit.progressFlags.every(id => rule.progressFlagIds.includes(id));
}
