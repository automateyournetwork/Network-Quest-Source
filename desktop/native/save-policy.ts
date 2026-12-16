// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { SaveValidator, type SaveContentPolicy } from '../../src/services/save-validator';
import { createSpec001SaveReader } from '../../src/state/migrations/spec001';
import { createCampaignSaveReader, physicalProjection } from '../../src/state/migrations/campaign';
import { isFreeCityProgress } from '../../src/services/level-save-policy';
import type { CampaignState, SaveSnapshotV1 } from '../../src/state/types';
import policyData from '../../server/content/save-policy.generated.json';
import arrival from '../../content/spec001/rooms/R01.json';
import workshop from '../../content/spec001/rooms/R02.json';
import copper from '../../content/spec001/rooms/R03.json';
import characters from '../../content/spec001/characters.json';
import objectives from '../../content/spec001/objectives.json';
import tutorial from '../../content/spec001/dialogue/introduction.json';
import interactions from '../../content/spec001/dialogue/interactions.json';
import bench from '../../content/spec001/dialogue/copper-actions.json';

const policy = policyData.policies[0] as SaveContentPolicy;
const validator = new SaveValidator([policy]);
const reader = createSpec001SaveReader();
const campaignReader = createCampaignSaveReader();
const rooms = [arrival, workshop, copper];
const roomIds = new Set(rooms.map(room => room.id));
const facts = new Set(rooms.flatMap(room => room.evidence.map(fact => fact.id)));
facts.add('spec001:FACT-SQ04-instructions'); // The R03 opening clue can be read before delivery.
const compendium = new Set(characters.records.filter(character =>
  character.compendium.discovery.roomIds.some(room => roomIds.has(room))).map(character => character.compendium.id));
const lessons = new Set(['spec001:O01', 'spec001:O02', 'spec001:O03']);
const hintLessons = new Set([...lessons, 'spec001:SQ04']);
const effects = new Set<string>();
const flags = new Map<string, Set<unknown>>();
function indexEffects(value: unknown) {
  if (!value || typeof value !== 'object') return;
  const entry = value as Record<string, unknown>;
  if (typeof entry['effectId'] === 'string') effects.add(entry['effectId']);
  if (entry['kind'] === 'set-flag' && typeof entry['flagId'] === 'string') {
    const values = flags.get(entry['flagId']) ?? new Set();
    values.add(entry['value']);
    flags.set(entry['flagId'], values);
  }
  Object.values(entry).forEach(indexEffects);
}
indexEffects(objectives.records.filter(record => lessons.has(record.id)));
indexEffects(tutorial.records.filter(record => ['spec001:DIALOGUE-photon-intro', 'spec001:DIALOGUE-titan-intro'].includes(record.id)));
indexEffects(interactions.records);
indexEffects(bench.records.find(record => record.id === 'spec001:DIALOGUE-copper-bench'));

function freeProgress({ world, notebook, assistance, outcomeHistory, safeState }: SaveSnapshotV1) {
  return roomIds.has(world.roomId) && notebook.mapRoomIds.every(id => roomIds.has(id))
    && world.completedObjectiveIds.every(id => lessons.has(id)) && notebook.factIds.every(id => facts.has(id))
    && world.dialogueEffectIds.every(id => effects.has(id))
    && Object.entries(world.flags).every(([id, value]) => flags.get(id)?.has(value))
    && world.compendiumIds.every(id => compendium.has(id))
    && world.inventory.every(item => String(item.itemId) === 'spec001:ITEM-inspection-kit')
    && !world.recruits.length && !world.activeAllyIds.length && !world.completedQuestIds.length && !world.achievementIds.length
    && !world.route && !world.continueOutcome && !outcomeHistory.length && safeState !== 'safe-continue'
    && assistance.every(hint => hintLessons.has(hint.objectiveId))
    && notebook.measurements.every(measurement => roomIds.has(measurement.roomId) && String(measurement.ruleId) === 'spec001:PHY04'
      && (/^(length-exceeded|length-within-profile)$/.test(measurement.conclusionCode) || measurement.conclusionCode.startsWith('O03:')));
}

/** Which purchased levels a slot needs, as the web server's `requiredEpisodes` computes it (spec 005 L2-08).
 * Anchored in the city only the city half is judged, so a Level 2 owner who never owned Level 1 keeps a playable city. */
export function requiredEpisodes(campaign: CampaignState): readonly (1 | 2)[] {
  const needs: (1 | 2)[] = [];
  if (campaign.episodeId !== 'spec002' && !freeProgress(physicalProjection(campaign))) needs.push(1);
  if (!isFreeCityProgress(campaign)) needs.push(2);
  return needs;
}

/** `free` stays for older callers: true when nothing needs a purchase. `requires` names the levels a slot needs. */
export function inspectSave(json: string, reading = false) {
  const bytes = new TextEncoder().encode(json);
  let version: unknown;
  try { version = (JSON.parse(json) as { saveSchemaVersion?: unknown } | null)?.saveSchemaVersion; } catch { version = null; }
  if (version === 2) {
    // The campaign reader runs the same full validation the web client applies before any write.
    const read = campaignReader.read(bytes);
    if (read.status !== 'ready' || read.migrated) return null;
    const requires = requiredEpisodes(read.snapshot);
    return { free: requires.length === 0, requires };
  }
  const ready = reading ? (() => { const read = reader.read(bytes); return read.status === 'ready' ? read.snapshot : null; })()
    : (() => { const result = validator.validateNewWrite(bytes); return result.ok ? result.candidate : null; })();
  if (!ready) return null;
  const free = freeProgress(ready);
  return { free, requires: free ? [] as (1 | 2)[] : [1 as const] };
}
