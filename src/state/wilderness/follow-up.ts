// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { policy, sameId } from '../../services/wilderness-rules.ts';
import { archivedPosternLead, posternReading } from '../postern.ts';
import { freezeMigration } from '../save-migrations.ts';
import type { WildernessEvidence, WildernessSegment, WildernessSnapshot } from './campaign-types.ts';
import { admitWildernessCampaign } from './postern.ts';
import type { VerdictTrial } from './verdict-hearing.ts';

const { choices, collection } = policy;
const tag = 'layer4-question', layer3Credit = 0;
const unverified = { status:'not verified' } as const;
export const harborDoor = {
  destination:'The Great Crossing', layer:4, status:'future boundary', playable:false,
} as const;

/** The reader already validated each step, field and ordered basis. Resolve
 * only references in this segment. Retired trials can still be in the log. */
function witness(segment: WildernessSegment, subjectId: string, id: string | undefined) {
  return segment.journal.evidence.find(row => row.subjectId === subjectId && !row.staleReason && sameId(row.id,id));
}

function journey(row: WildernessEvidence | undefined) {
  if (!row) return unverified;
  const {source, destination, forward, reply} = row.fields;
  return {
    status:'verified', evidenceId:row.id, remedyId:row.basisIds[0]!,
    source:source as string, destination:destination as string,
    forward:forward as readonly string[], reply:reply as readonly string[],
  } as const;
}

function hearing(segment: WildernessSegment) {
  const signature = segment.choices['spec007:EW-B2'];
  if (!signature) return null;
  const {option,hearing:refs} = signature;
  const rows = segment.journal.evidence;
  // Exactly one bundle per admitted, signed segment. Its basis is the
  // signature's ordered references. Header cards are separate observations.
  const bundles = rows.find(row => row.subjectId === choices.lead)!;
  const {protocol,nextHeader,received,missing} = bundles.fields;
  const read = (key:string) => witness(segment,choices.verdictObjective,refs[key]);
  const report = read('reportId');
  const tracked = option === 'spec007:EW-E1';
  const remedy = read(tracked ? 'trackedId' : 'convergenceId');
  const ipv4 = journey(read('ipv4Id'));
  // Only E3 names the IPv6 witness. On E1 and E2 an optional trip must
  // share the signed remedy, including the exact trial. E4 has no remedy.
  const ipv6 = journey(option === 'spec007:EW-E3' ? read('ipv6Id') : remedy && rows.find(row =>
    row.subjectId === choices.verdictObjective && row.stepId === (tracked ? 'static-letter6' : 'letter6')
    && !row.staleReason && sameId(row.basisIds[0],remedy.id) && row.scope === remedy.scope
    && row.attempt === remedy.attempt && row.configurationRevision === remedy.configurationRevision
    && row.configuration === remedy.configuration && row.profileId === remedy.profileId));
  return {
    report:report ? {id:report.id, evidenceId:report.basisIds[0]!, fields:report.fields} : null,
    unfilteredDetour:remedy?.fields['leak'] === 'unfiltered',
    crossing:{
      id:choices.lead, evidenceId:bundles.id, ipv4, ipv6,
      protocol:protocol as readonly number[], nextHeader:nextHeader as readonly number[],
      received:received as readonly number[], missing:missing as readonly number[],
      question:'Who makes sure everything arrives?', answer:'',
    },
  } as const;
}

/** MSS and MTU repairs have identical path measurements. A saved X6
 * question needs the separate UDP control in the current proof's basis.
 * Older X6 pairs carry no such observation. X7 uses the station's own proof. */
function ticketQuestions(segment: WildernessSegment) {
  const x6 = 'spec007:X6', x7 = 'spec007:X7';
  const proof = (ticket:string) => witness(segment,ticket,segment.proofs[ticket]);
  const tunnel = proof(x6), service = proof(x7);
  const control = tunnel && witness(segment,x6,tunnel.basisIds[0]);
  const questions = [];
  if (tunnel && control && control.fields['lead'] === tag && control.fields['source'] === 'MSS') {
    questions.push({tag,layer3Credit,ticketId:x6,source:'MSS',scope:tunnel.scope,proofId:tunnel.id,
      evidenceId:control.id,udpBytes:control.fields['udpBytes'] as number,mtu:control.fields['mtu'] as number} as const);
  }
  if (service && service.fields['lead'] === tag) {
    questions.push({tag,layer3Credit,ticketId:x7,source:'port',scope:service.scope,proofId:service.id,
      evidenceId:service.id,service:service.fields['service'] as 'denied'|'absent-listener',
      line:service.fields['line'] as number|null} as const);
  }
  return questions;
}

/** An observed UDP probe ending belongs only to the live trace. It says
 * nothing about the service on X7 or the separate delivery datagram. */
export function visitPortQuestions(trial: VerdictTrial | null) {
  if (!trial) return [];
  return [trial.ipv4,trial.ipv6].flatMap(trace => {
    if (trace?.outcome !== 'observed') return [];
    const lead = trace.events.find(event => event.type === 'lead.observed');
    return lead ? [{...lead,family:trace.family}] : [];
  });
}

/** F1–F4 are a read-only projection of admitted records, never a second
 * mutable journal. Only the permanent item survives either replay as current. */
export function wildernessFollowUp(snapshot: WildernessSnapshot) {
  const image = admitWildernessCampaign(snapshot);
  const run = image?.episodes.spec007.activeRun;
  if (!image || !run) return null;
  const {spec002,spec007} = image.episodes;
  const {runId,origin,activeSegment:segment} = run;
  const historical = run.replay?.dispatch === 'historical';
  const current = posternReading(spec002.activeRun);
  const currentCity = current.kind !== 'service' ? current.kind : current.earned && current.lead ? 'filed' : 'unfiled';
  // Admission checked the origin against the exact original verdict and
  // receipt, even if the service run has since gone into the city archive.
  const source = origin.kind !== 'direct' && origin.leadId
    ? [...spec002.archivedRuns,spec002.activeRun].find(city => sameId(city.runId,origin.sourceRunId)) : null;
  const original = source && archivedPosternLead(source);
  const receipt = original ? {id:original.id,status:original.fields.status} : null;
  const signed = segment.choices['spec007:EW-B2'];
  const record = hearing(segment);
  const postern = record ? {
    receipt, fieldOnly:historical || origin.kind === 'direct' || origin.kind === 'dead-letter',
    onward:record.report ? 'open' : 'closed', report:record.report, unfilteredDetour:record.unfilteredDetour,
    delivery:record.crossing.ipv4.status === 'verified' ? record.crossing.ipv4 : null,
  } as const : null;
  return freezeMigration({
    adventureId:image.adventureId, runId, segmentId:segment.segmentId, origin, historical, currentCity,
    accord:segment.choices['spec007:EW-B1']?.option ?? null,
    verdict:signed?.option ?? null, operationId:signed?.operationId ?? null,
    postern, crossing:record?.crossing ?? null, questions:ticketQuestions(segment),
    invitation:spec007.collection.itemIds.includes(collection.invitation) ? collection.invitation : null,
    harbor:harborDoor,
  } as const);
}
export type WildernessFollowUp = NonNullable<ReturnType<typeof wildernessFollowUp>>;
