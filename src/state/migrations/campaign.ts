// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import validateCampaignSchema from '../../services/campaign-schema.generated.js';
import { decodeUniqueSave, SaveValidator, type SaveContentPolicy } from '../../services/save-validator';
import releasedPolicy from './spec001-1.0.0.json' with { type: 'json' };
import { campaignChoiceIssue } from '../../services/campaign-choice-policy';
import { freezeMigration, type SaveReadResult } from '../save-migrations';
import type { CampaignState, GameState, RuntimeState, SafeState, SaveSnapshotV1 } from '../types';
import { ironThresholdHandover } from '../repair-handover';
import { initialCityRun } from '../navigation';
import { createSpec001SaveReader } from './spec001';
import { cityMigrationIssue, wildernessDispatch } from './wilderness.ts';

/** The initial city run is keyed by the adventure's UUID in the city-run namespace.
 * Restoring another v1 revision of that adventure must produce the same first run.
 * The preview creates no account-side record. */
export function campaignFromUnderworld(source: GameState, safeState: SafeState) {
  const { inventory, recruits, activeAllyIds, compendiumIds, ...underworld } = source.world;
  return {
    saveSchemaVersion: 2, contentVersion: '2.0.0', adventureId: source.adventureId, episodeId: source.episodeId,
    player: { inventory, recruits, activeAllyIds, compendiumIds },
    notebook: source.notebook,
    episodes: {
      spec001: { ...underworld, safeState, assistance: source.assistance },
      spec002: {
        activeRun: initialCityRun(source.adventureId),
        archivedRuns: [],
      },
    },
    outcomeHistory: source.outcomeHistory.map(event => ({ episodeId: source.episodeId, event })),
  } as const satisfies CampaignState;
}

export function campaignForCityEntry(game: NonNullable<RuntimeState['game']>, safeState: SafeState): CampaignState {
  const campaign = campaignFromUnderworld(game, safeState);
  if (!game.ironCity) return campaign;
  const history = game.historyAtCityReturn ?? [];
  // Underworld history is append-only. Its existing events are already in
  // their original positions among the signed city verdict references.
  const physicalCount = history.filter(row => row.episodeId === 'spec001').length;
  return { ...campaign, episodes: { ...campaign.episodes, spec002: game.ironCity },
    outcomeHistory: [...history, ...campaign.outcomeHistory.slice(physicalCount)] };
}

/** The subset of v2 that a v1 read can produce. */
export type MigratedCampaign = ReturnType<typeof campaignFromUnderworld>;
type ReadyV1 = Extract<SaveReadResult, { status: 'ready' }>;
export type CampaignReadResult = Exclude<SaveReadResult, ReadyV1>
  | (Omit<ReadyV1, 'snapshot'> & { readonly snapshot: CampaignState; readonly underworld: SaveSnapshotV1 });
export type UnderworldRestoreSource = SaveSnapshotV1 | Extract<SaveReadResult | CampaignReadResult, { status: 'ready' }>;

export function physicalProjection(campaign: CampaignState): SaveSnapshotV1 {
  const { safeState, assistance, ...world } = campaign.episodes.spec001;
  return { saveSchemaVersion: 1, contentVersion: '1.0.0' as GameState['contentVersion'], episodeId: 'spec001',
    adventureId: campaign.adventureId, safeState, assistance, world: { ...world, ...campaign.player },
    notebook: campaign.notebook, outcomeHistory: campaign.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []) };
}

/** Mirrors server/src/SaveValidator.php pristineUnderworld: nothing earned, nothing owned, no outcome, still at the first room.
 * A direct start therefore never carries Level 1 progress and cannot be mistaken for it. */
export function pristineUnderworld(campaign: CampaignState): boolean {
  const w = campaign.episodes.spec001, n = campaign.notebook, p = campaign.player;
  return String(w.roomId) === 'spec001:R01' && w.safeState === 'stable-exploration' && w.route === null && w.continueOutcome === null
    && w.completedObjectiveIds.length === 0 && w.completedQuestIds.length === 0 && w.achievementIds.length === 0 && w.dialogueEffectIds.length === 0
    && Object.keys(w.flags).length === 0 && w.assistance.length === 0 && p.inventory.length === 0 && p.recruits.length === 0
    && p.activeAllyIds.length === 0 && p.compendiumIds.length === 0 && n.factIds.length === 0 && n.hypotheses.length === 0
    && n.measurements.length === 0 && n.mapRoomIds.every(id => String(id) === 'spec001:R01')
    && !campaign.outcomeHistory.some(row => row.episodeId === 'spec001');
}

/** Check the internal relationships in a local or stored image. The owning
 * account transaction separately compares its signatures against city_runs. */
export function checkCampaign(bytes: Uint8Array, campaign: CampaignState, validator: SaveValidator) {
  const checked = validator.validateAssembledCampaign(bytes, { adventureId: campaign.adventureId, ...campaign.episodes.spec002 });
  if (!checked.ok) return checked;
  const physical = physicalProjection(campaign);
  // Spec 005 T513: `entry: 'direct'` is the additive Level 2 start. It is valid only in the city, with an untouched
  // Level 1 half, and replaces the R12 handover requirement. The marker is meaningless anywhere else.
  const direct = campaign.entry === 'direct';
  if (direct && (campaign.episodeId !== 'spec002' || !pristineUnderworld(campaign))) return { ok: false, code: 'safe-state', path: '/entry' } as const;
  if (campaign.episodeId === 'spec002' && ((!direct && (String(physical.world.roomId) !== 'spec001:R12' || String(physical.world.position.safePositionId) !== 'spec001:R12.entry'
    || !ironThresholdHandover(physical.world, physical.outcomeHistory))) || !campaign.episodes.spec002.activeRun.journal.mapRoomIds.length)) {
    return { ok: false, code: 'safe-state', path: '/episodes/spec001' } as const;
  }
  const cityRecruits = campaign.episodes.spec002.activeRun.recruits;
  const party = physical.world.activeAllyIds.filter(id => !cityRecruits.some(r => r.characterId === id));
  const validPhysical = validator.validateCampaignPhysical({ ...physical, world: { ...physical.world,
    activeAllyIds: party[0] ? (party[1] ? [party[0],party[1]] : [party[0]]) : [] } });
  return validPhysical.ok ? { ...checked, candidate: checked.candidate as CampaignState } : validPhysical;
}

export function slotLocation(snapshot: SaveSnapshotV1 | CampaignState) {
  if (snapshot.saveSchemaVersion === 1) return snapshot.world;
  return snapshot.episodeId === 'spec001' ? snapshot.episodes.spec001 : { roomId: snapshot.episodes.spec002.activeRun.roomId, continueOutcome: null };
}

export function createCampaignSaveReader() {
  const validator = new SaveValidator([releasedPolicy as SaveContentPolicy]);
  const historical = createSpec001SaveReader();
  return {
    read(input: Uint8Array, signal?: AbortSignal): CampaignReadResult {
      let source: unknown;
      try { source = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input)); }
      catch { source = null; }
      if (!signal?.aborted && validateCampaignSchema(source)) {
        const campaign = source as CampaignState;
        const checked = checkCampaign(input, campaign, validator);
        const originalBytes = Object.freeze(Array.from(input));
        if (!checked.ok) return { status: 'invalid', code: checked.code, path: checked.path, originalBytes, canAutosave: false, canReplace: false };
        return Object.freeze({ status: 'ready', originalBytes, migrated: false, explanations: Object.freeze([]),
          snapshot: checked.candidate, underworld: freezeMigration(physicalProjection(checked.candidate)) });
      }
      if (!signal?.aborted && (source as Partial<CampaignState> | null)?.saveSchemaVersion === 2
        && (source as Partial<CampaignState>).contentVersion === '2.0.0') {
        return { status: 'invalid', code: 'schema', path: '', originalBytes: Object.freeze(Array.from(input)), canAutosave: false, canReplace: false };
      }
      const read = historical.read(input, signal);
      if (read.status !== 'ready') return read;
      const campaign = campaignFromUnderworld(read.snapshot, read.snapshot.safeState);
      // Historical v1 can only establish this adventure's original unsigned run.
      const issue = campaignChoiceIssue(campaign, {
        adventureId: read.snapshot.adventureId, archivedRuns: [],
        activeRun: { runId: read.snapshot.adventureId, choices: { 'IC-B1': null, 'IC-B2': null } },
      });
      if (issue) {
        return Object.freeze({ status: 'migration-failed', ...issue,
          originalBytes: read.originalBytes, canReplace: false, canAutosave: false } as const);
      }
      // The Underworld game consumes the frozen v1 view of these same fields.
      return Object.freeze({ ...read, migrated: true, snapshot: freezeMigration(campaign), underworld: read.snapshot });
    },
  };
}

/** Restore the active Underworld through its existing gameplay model. Retain the
 * same city ledger that was validated as part of the complete campaign. */
export function underworldForRestore(source: UnderworldRestoreSource) {
  if ('underworld' in source) return { snapshot: source.underworld, ironCity: source.snapshot.episodes.spec002 };
  return { snapshot: 'snapshot' in source ? source.snapshot : source, ironCity: undefined };
}

/** The only v3 image a v1 or v2 read can establish. No W01 visit, origin,
 * direct Wilderness marker, awards or server-owned choices are implied. */
function unstartedWilderness(source: CampaignState) {
  const spec007 = freezeMigration({
    earlierEpisodeId: source.episodeId, collection: { itemIds: [], recruits: [], compendiumIds: [] },
    activeRun: null, archivedRuns: [],
  } as const);
  // All earlier records are already frozen by the historical reader.
  return Object.freeze({ ...source, saveSchemaVersion: 3, contentVersion: '3.0.0',
    episodes: Object.freeze({ ...source.episodes, spec007 }) } as const);
}

type EarlierCampaign = Extract<CampaignReadResult, { status: 'ready' }>;
type MigrationBlock = 'duplicate-key' | NonNullable<ReturnType<typeof cityMigrationIssue>>['migrationBlock'];
export type UnstartedWildernessCampaign = ReturnType<typeof unstartedWilderness>;
export type WildernessCampaignReadResult =
  | (Exclude<CampaignReadResult, EarlierCampaign> & { readonly migrationBlock?: MigrationBlock })
  | {
    readonly status: 'ready'; readonly migrated: true;
    readonly originalBytes: readonly number[]; readonly explanations: readonly string[];
    readonly earlier: EarlierCampaign; readonly snapshot: UnstartedWildernessCampaign;
    readonly dispatch: ReturnType<typeof wildernessDispatch>;
    readonly canReplace: false; readonly canAutosave: false;
  };

/** Read a complete historical image in memory. Keep the existing v2 client
 * on its own reader. Native v3 requires separate semantic admission before
 * restore, and a snapshot cannot authenticate its own choice records. */
export function createWildernessCampaignReader() {
  const historical = createCampaignSaveReader();
  return {
    read(input: Uint8Array, signal?: AbortSignal): WildernessCampaignReadResult {
      const earlier = historical.read(input, signal);
      if (earlier.status !== 'ready') return Object.freeze(earlier);
      const preserved = { originalBytes: earlier.originalBytes, canReplace: false, canAutosave: false } as const;
      if (signal?.aborted) return Object.freeze({ ...preserved, status: 'interrupted' } as const);
      // Only v1 can pass the earlier decoder with duplicate member names. Use
      // its exact bytes, before JSON projection discards the competing value.
      if (earlier.migrated && !decodeUniqueSave(new Uint8Array(earlier.originalBytes)).ok) {
        return Object.freeze({ ...preserved, status: 'migration-failed', migrationBlock: 'duplicate-key',
          code: 'json', path: '' } as const);
      }
      const ledger = earlier.snapshot.episodes.spec002;
      const issue = cityMigrationIssue(ledger);
      if (issue) return Object.freeze({ ...preserved, ...issue, status: 'migration-failed', code: 'reference' } as const);
      return Object.freeze({ ...preserved, status: 'ready', migrated: true, earlier, explanations: earlier.explanations,
        snapshot: unstartedWilderness(earlier.snapshot), dispatch: freezeMigration(wildernessDispatch(ledger)) } as const);
    },
  };
}
