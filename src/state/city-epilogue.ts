// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import endings from '../../content/spec002/endings.json' with { type:'json' };
import policy from '../services/campaign-policy.generated.json' with { type:'json' };
import { signedHallReceipt } from './postern';
import type { CityRun, CityRunHistory, OutcomeEvent } from './types';

/** Read one validated run, never the latest verdict in the campaign.
 * Compact, reconciled receipts certify the signed result. They do not
 * establish a Postern visit, a second measurement or any optional work. */
export function cityEpilogue(run: CityRun | CityRunHistory, number: number, handover?: OutcomeEvent) {
  const signed = signedHallReceipt(run);
  if (!signed) return null;
  const { charter, option, repair, slip } = signed;
  const dispatch = run.choices['IC-B1']!;
  const rule = policy.dispatchReceipt;
  const visited = run.journal.mapRoomIds;
  if (slip.attempt < dispatch.attempt || !visited.includes(policy.hearingDocket.jobsByCharter[charter].roomId)
    || !run.journal.evidence.some(e => dispatch.evidenceIds.some(id => id.toLowerCase() === e.id.toLowerCase())
      && !e.stale && !e.staleReason && e.attempt === dispatch.attempt && e.roomId === rule.roomId
      && e.profileId === rule.profileId && e.caseId === rule.caseId && e.observerId === rule.observerId
      && e.stepId === rule.stepId && e.result === rule.result && e.tick === rule.tick
      && e.configurationRevision === rule.configurationRevision
      && Object.entries(rule.fields).every(([key,value]) => e.fields[key] === value))) return null;
  const jack = repair ? repair === 'spare-jack' ? 'C4' : 'C3' : null;
  if (jack) {
    const expected = { repair, ingress:jack, receivedAt:jack, vid:10, gatewayRequest:true, excluded:true };
    if (Object.entries(expected).some(([key,value]) => Object.hasOwn(slip.fields,key) && slip.fields[key] !== value)) return null;
  }
  const story = endings.charters[charter], verdict = endings.verdicts[option];
  const physical = handover && handover.route && (handover.outcome === 'E01' || handover.outcome === 'E02')
    ? { route:handover.route, outcome:handover.outcome, note:endings.underworld[handover.outcome] } : null;
  return {
    runId:run.runId, number, charter, option, physical,
    attempt:slip.attempt, configuration:slip.configurationRevision, step:slip.tick,
    journey:story.journey, repair:repair ? endings.repairs[repair] : null, jack,
    ruling:verdict.ruling, duty:verdict.duty, replay:option === 'IC-E3' ? endings.replay : null,
    ...(option === 'IC-E3' ? story.shutdown : story.service),
  };
}

export type CityEpilogue = NonNullable<ReturnType<typeof cityEpilogue>>;
