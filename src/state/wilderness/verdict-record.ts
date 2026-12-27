// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import { own, policy, sameId, steps } from '../../services/wilderness-rules.ts';
import type { WildernessEvidence, WildernessOutcome, WildernessSnapshot, WildernessVerdict } from './campaign-types.ts';
import { admitWildernessCampaign } from './postern.ts';
import type { VerdictOption } from './verdict-docket.ts';
import type { VerdictTrial } from './verdict-hearing.ts';

const { choices, collection: { invitation } } = policy;
const subject = choices.verdictObjective;

// The Quartermaster shows these supplied header cards and bundle log.
// The signature cites only the tested families required by this verdict.
// An optional IPv6 trip keeps its own observed endpoints and path.
function bundles(option: VerdictOption) {
  const families: readonly string[] = choices.verdicts[option].families;
  const received = [1, 3, 4, 3];
  return { protocol: families.includes('ipv4') ? [6, 17] : [], nextHeader: families.includes('ipv6') ? [17, 60] : [],
    received, missing: [1, 2, 3, 4].filter(n => !received.includes(n)) };
}

/** Construct a private proposal. T059 must accept all its fields and references
 * before the guest install or T068 request. No changes to prior proof IDs. */
export function proposeVerdict(image: WildernessSnapshot, trial: VerdictTrial, option: VerdictOption,
  attempt: number, configurationRevision: number) {
  const ledger = image.episodes.spec007, run = ledger.activeRun!, segment = run.activeSegment;
  const { journal, proofs, segmentId } = segment;
  const accord = segment.choices['spec007:EW-B1']!;
  const assignment = choices.accords[accord.option].assignment;
  const assignmentId = journal.evidence.find(e => sameId(e.id, proofs[assignment.subjectId]))?.basisIds[0];
  if (!assignmentId || !trial.eligible.includes(option)) return null;
  const branch = choices.verdicts[option];
  const rows: WildernessEvidence[] = [];
  const rowIds = new Map<string, string>();
  function add(subjectId: string, stepId: string, fields: WildernessFields, basisIds: readonly string[]) {
    const rule = steps[subjectId]?.[stepId]?.find(r => (!r.accord || r.accord === accord.option)
      && (!r.verdict || r.verdict === option));
    if (!rule) return false;
    const { roomId, sourceRoomId, route, modelId, modelVersion, profileId, profileVersion, configuration, scope,
      observer, layer, family, vrf, atMs, kind } = rule;
    const profile = own(policy.profiles, profileId);
    if (!profile) return false;
    const id = crypto.randomUUID(), fixtureHash = profile.fixtureHash;
    rows.push({ id, subjectId, roomId, sourceRoomId, route, modelId, modelVersion, profileId, profileVersion, fixtureHash,
      configuration, configurationRevision, scope, observer, layer, family, vrf, atMs, kind, stepId, attempt,
      fields, basisIds, staleReason: null });
    rowIds.set(stepId, id);
    return true;
  }

  const hearing: Record<string, string> = {};
  const { readings, report } = trial;
  if (option === 'spec007:EW-E4') {
    if (!report) return null;
    const cause = report.condition === 'unsafe-forwarding' ? 'leak' : 'return-gap';
    if (!add(subject, cause, readings[cause]!, []) || !add(subject, 'report', report, [rowIds.get(cause)!])) return null;
    hearing['reportId'] = rowIds.get('report')!;
  } else {
    const tracked = option === 'spec007:EW-E1';
    const remedy = tracked ? 'static' : 'dynamic';
    if (!add(subject, remedy, readings[remedy]!, [])) return null;
    const path = rowIds.get(remedy)!;
    hearing[tracked ? 'trackedId' : 'convergenceId'] = path;
    if (!add(subject, 'letter4', readings['letter4']!, [path])) return null;
    hearing['ipv4Id'] = rowIds.get('letter4')!;
    const six = tracked ? 'static-letter6' : 'letter6';
    if (readings[six] && !add(subject, six, readings[six], [path])) return null;
    if (option === 'spec007:EW-E3') {
      if (!add(subject, 'bound', readings['bound']!, [proofs['spec007:O23']!])) return null;
      hearing['ipv6Id'] = rowIds.get('letter6')!;
      hearing['translationId'] = rowIds.get('bound')!;
    }
  }
  if (!add(choices.lead, 'bundles', bundles(option), branch.hearingOrder.map(key => hearing[key]!))) return null;
  const signature: WildernessVerdict = { operationId: crypto.randomUUID(), warningVersion: 1, option,
    accordOperationId: accord.operationId, assignmentId, proofIds: choices.objectives.map(key => proofs[key]!),
    ticketIds: Object.fromEntries(branch.ticketIds.map(key => [key, proofs[key]!])), hearing };
  const evidence = journal.evidence.map(row => row.subjectId === subject && !row.staleReason
    ? { ...row, staleReason: 'retry' as const } : row);
  evidence.push(...rows);
  const activeSegment = { ...segment, journal: { ...journal, evidence },
    choices: { ...segment.choices, 'spec007:EW-B2': signature } };
  const { itemIds } = ledger.collection;
  const collection = itemIds.includes(invitation) ? ledger.collection : { ...ledger.collection, itemIds: [...itemIds, invitation] };
  const spec007 = { ...ledger, collection, activeRun: { ...run, activeSegment, safeState: 'safe-continue' as const } };
  const outcome: WildernessOutcome = { episodeId: 'spec007', runId: run.runId, segmentId, operationId: signature.operationId };
  return admitWildernessCampaign({ ...image, episodes: { ...image.episodes, spec007 },
    outcomeHistory: [...image.outcomeHistory, outcome] });
}
