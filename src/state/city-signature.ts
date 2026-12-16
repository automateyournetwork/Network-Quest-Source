// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { campaignChoiceIssue } from '../services/campaign-choice-policy';
import policy from '../services/campaign-policy.generated.json' with { type: 'json' };
import { readCityIncident } from './city-incident';
import { readCourierEscort, readSpanWorks } from './city-outcomes';
import type { CampaignState } from './types';

export type CityOption = 'span-works' | 'courier-escort' | 'IC-E1' | 'IC-E2' | 'IC-E3';
export type AccessRepair = 'port-reassignment' | 'spare-jack';

/** Build the proposed effect for the warning. Installation waits for confirmation. */
export function proposeCitySignature(campaign: CampaignState, option: CityOption, repair: AccessRepair | null,
  operationId: string, receiptId?: string) {
  const city = campaign.episodes.spec002, run = city.activeRun;
  const dispatch = option === 'span-works' || option === 'courier-escort';
  const point: 'IC-B1' | 'IC-B2' = dispatch ? 'IC-B1' : 'IC-B2';
  const rule = dispatch ? policy.dispatchReceipt : policy.verdictReceipts[option];
  if (campaign.episodeId !== 'spec002' || run.roomId !== rule.roomId || run.safeState === 'safe-continue' || run.choices[point]
    || !policy.hearingDocket.prerequisites.every(id => run.completedObjectiveIds.includes(id))
    || (dispatch || option === 'IC-E3' ? repair !== null : repair === null)) return null;
  const saved = [...run.journal.evidence].reverse().find(e => !e.stale && !e.staleReason && e.attempt === run.attempt
    && e.configurationRevision === run.configurationRevision && e.roomId === run.roomId && e.caseId === rule.caseId
    && e.profileId === rule.profileId && e.stepId === rule.stepId && e.result === rule.result
    && e.observerId === rule.observerId && (dispatch || option === 'IC-E3' || e.fields['repair'] === repair)
    && Object.entries(rule.fields).every(([key,value]) => e.fields[key] === value));
  // Keep the compact campaign contract usable by existing save readers.
  // Played hearings carry linked slips. Always recompute their traces.
  const linked = !dispatch && run.journal.evidence.some(e => e.roomId === rule.roomId &&
    (e.id !== saved?.id || Object.keys(e.fields).some(k => k !== 'repair' && !Object.hasOwn(rule.fields,k))));
  let observation = saved, journal = run.journal;
  // The shutdown is the decision itself. Keep this slip off the live desk
  // until the named warning has been confirmed and any account has replied.
  if (linked && option === 'IC-E3') {
    const view = readCityIncident(run);
    if (!view || saved || !receiptId) return null;
    observation = { ...policy.verdictReceipts['IC-E3'], id:receiptId, attempt:view.attempt,
      configurationRevision:view.revision, tick:0, stale:false, staleReason:null,
      fields:{ ...view.link, isolated:true, jack:view.jacks.messenger.port, vid:view.jacks.messenger.vid,
        trialId:view.receipt?.id ?? null } };
    journal = { ...journal, evidence:[...journal.evidence,observation] };
  }
  if (linked && option === 'IC-E2') {
    const view = readCityIncident(run);
    const delivery = view && readCourierEscort(view);
    if (saved || !delivery || !receiptId || delivery.fields.repair !== repair) return null;
    observation = {id:receiptId,...delivery};
    journal = {...journal,evidence:[...journal.evidence,observation]};
  }
  if (!observation) return null;
  if (linked && option === 'IC-E1') {
    const view = readCityIncident(run);
    const works = view && readSpanWorks(run,view);
    if (works?.phase !== 'review' || works.receiptId !== observation.id) return null;
  }
  const signature = { option, warningVersion: '1.0.0', operationId, attempt: run.attempt, evidenceIds: [observation.id] };
  const choices = dispatch ? { ...run.choices, 'IC-B1': signature } : { ...run.choices, 'IC-B2': { ...signature, repair,
    caveatIds: option === 'IC-E2' ? ['spec002:FACT-unavailable-span'] : [] } };
  const activeRun = { ...run, journal, choices, completedObjectiveIds: dispatch ? run.completedObjectiveIds : [...run.completedObjectiveIds, 'spec002:O07'] };
  const candidate: CampaignState = { ...campaign, episodes: { ...campaign.episodes, spec002: { ...city, activeRun } },
    outcomeHistory: dispatch ? campaign.outcomeHistory : [...campaign.outcomeHistory, { episodeId: 'spec002', runId: run.runId, operationId }] };
  return campaignChoiceIssue(candidate, { adventureId: campaign.adventureId, activeRun, archivedRuns: city.archivedRuns }) ? null : { point, candidate } as const;
}
