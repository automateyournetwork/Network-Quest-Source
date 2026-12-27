// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { WildernessFields, WildernessStep } from '../../services/wilderness-policy.ts';
import type { CampaignState, RecruitProgress, SafeState } from '../types.ts';
import type { HintLevel } from './hints.ts';

/** Read-only projections of contracts/campaign.schema.json. They describe claims,
 * never an account, authorization, slot revision or independently accepted choice. */
export type WildernessOrigin =
  | { readonly kind: 'direct' }
  | { readonly kind: 'IC-E1' | 'IC-E2'; readonly sourceRunId: string; readonly verdictId: string; readonly leadId: string }
  | { readonly kind: 'dead-letter'; readonly sourceRunId: string; readonly verdictId: string;
      readonly shutdownRunId: string; readonly shutdownVerdictId: string;
      readonly letter: 'copy' | 'example'; readonly leadId: string | null };

export interface WildernessEvidence extends Readonly<Pick<WildernessStep,
  'roomId' | 'sourceRoomId' | 'route' | 'modelId' | 'modelVersion' | 'profileId' | 'profileVersion'
  | 'configuration' | 'scope' | 'observer' | 'layer' | 'family' | 'vrf' | 'atMs' | 'kind'>> {
  readonly id: string;
  readonly subjectId: string;
  readonly fixtureHash: string;
  readonly stepId: string;
  readonly attempt: number;
  readonly configurationRevision: number;
  readonly basisIds: readonly string[];
  readonly fields: Readonly<WildernessFields>;
  readonly staleReason: null | 'retry' | 'configuration' | 'superseded' | 'relocation';
}

export interface WildernessJournal {
  readonly mapRoomIds: readonly string[];
  readonly discoveryIds: readonly string[];
  readonly completedQuestIds: readonly string[];
  readonly personalNotes: string;
  readonly hypotheses: readonly {
    readonly id: string;
    readonly roomId: string;
    readonly text: string;
    readonly attempt: number;
    readonly configurationRevision: number;
    readonly assessment: { readonly evidenceId: string; readonly interpretation: 'supports' | 'contradicts' } | null;
  }[];
  readonly assistance: readonly {
    readonly roomId: string;
    readonly objectiveId: string;
    readonly stage: string;
    readonly attempt: number;
    readonly level: HintLevel;
  }[];
  readonly evidence: readonly WildernessEvidence[];
}

interface Operation {
  readonly operationId: string;
  readonly warningVersion: 1;
}

export interface WildernessAccord extends Operation {
  readonly option: 'Link-State' | 'DUAL';
  readonly proofId: string;
}

export interface WildernessVerdict extends Operation {
  readonly option: 'spec007:EW-E1' | 'spec007:EW-E2' | 'spec007:EW-E3' | 'spec007:EW-E4';
  readonly accordOperationId: string;
  readonly assignmentId: string;
  readonly proofIds: readonly string[];
  readonly ticketIds: Readonly<Record<string, string>>;
  readonly hearing: Readonly<Record<string, string>>;
}

export interface WildernessSegment {
  readonly segmentId: string;
  readonly return: (Operation & { readonly fromSegmentId: string }) | null;
  readonly journal: WildernessJournal;
  readonly proofs: Readonly<Record<string, string>>;
  readonly choices: {
    readonly 'spec007:EW-B1': WildernessAccord | null;
    readonly 'spec007:EW-B2': WildernessVerdict | null;
  };
}

export interface WildernessRun {
  readonly runId: string;
  readonly origin: WildernessOrigin;
  readonly replay: (Operation & { readonly fromRunId: string; readonly fromSegmentId: string;
    readonly dispatch: 'eligible' | 'historical' }) | null;
  readonly safeState: SafeState;
  readonly roomId: string;
  readonly safePositionId: string;
  readonly activeSegment: WildernessSegment;
  readonly archivedSegments: readonly WildernessSegment[];
}

export interface WildernessLedger {
  readonly earlierEpisodeId: CampaignState['episodeId'];
  readonly entry?: 'direct';
  readonly activeRun: WildernessRun | null;
  readonly archivedRuns: readonly WildernessRun[];
  readonly collection: {
    readonly itemIds: readonly string[];
    readonly recruits: readonly RecruitProgress[];
    readonly compendiumIds: readonly string[];
  };
}

export interface WildernessOutcome {
  readonly episodeId: 'spec007';
  readonly runId: string;
  readonly segmentId: string;
  readonly operationId: string;
}

export interface WildernessSnapshot extends Omit<CampaignState,
  'saveSchemaVersion' | 'contentVersion' | 'episodeId' | 'episodes' | 'outcomeHistory'> {
  readonly saveSchemaVersion: 3;
  readonly contentVersion: '3.0.0';
  readonly episodeId: CampaignState['episodeId'] | 'spec007';
  readonly episodes: CampaignState['episodes'] & { readonly spec007: WildernessLedger };
  readonly outcomeHistory: readonly (CampaignState['outcomeHistory'][number] | WildernessOutcome)[];
}
