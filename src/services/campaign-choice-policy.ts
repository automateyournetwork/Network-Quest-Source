// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import validateCampaignSchema from './campaign-schema.generated.js';
import policy from './campaign-policy.generated.json' with { type: 'json' };
import { matchesAssessmentEvidence, type BellContext } from '../state/notebook';
import { parseMacAddress } from '../domain/mac-address';
import { ethernetFcs } from '../domain/ethernet-integrity';
import { isQuayRemoteDestination, setQuayLetterDestination } from '../domain/neighbor-resolution';
import type { WorldState } from '../state/types';
import type { SaveValidationCode } from './save-validator';
import { validRecruitProgress } from './recruit-policy';

interface Signature {
  readonly option: string;
  readonly operationId: string;
  readonly attempt: number;
  readonly warningVersion: string;
  readonly evidenceIds: readonly string[];
}
interface Verdict extends Signature {
  readonly repair: string | null;
  readonly caveatIds: readonly string[];
}
interface RecognizedRun {
  readonly runId: string;
  readonly choices: { readonly 'IC-B1': Signature | null; readonly 'IC-B2': Verdict | null };
}
/** Supply from the owning adventure's acknowledged records, separately from snapshot bytes.
 * For a guest, the game owns the corresponding in-memory records. Oldest archive first. */
export interface CityChoiceAuthority {
  readonly adventureId: string;
  readonly activeRun: RecognizedRun;
  readonly archivedRuns: readonly RecognizedRun[];
}

interface SavedObservation extends BellContext {
  id: string; stepId: string; tick: number; traceIndex?: number; fields: Record<string, unknown>; result: string; stale: boolean;
}
interface SavedHypothesis extends BellContext {
  id: string;
  nextIndex: number;
  assessment: { evidenceId: string } | null;
}
interface JournalRun extends RecognizedRun {
  journal: {
    mapRoomIds: string[];
    evidence: SavedObservation[];
    hypotheses: SavedHypothesis[];
  };
}
interface ActiveRun extends JournalRun {
  attempt: number;
  safeState: string;
  roomId: string;
  safePositionId: string;
  flags: Record<string, boolean | number | string>;
  achievementIds: string[];
  completedObjectiveIds: string[];
  completedQuestIds: string[];
  issuedInventory: { itemId: string; quantity: number }[];
  recruits: WorldState['recruits'];
  dialogueEffectIds: string[];
}
/** Fields used below, after validation of the entire v2 schema. */
interface Campaign {
  adventureId: string;
  player: Pick<WorldState, 'inventory' | 'recruits' | 'activeAllyIds'>;
  episodes: {
    spec001: { roomId: string; safeState: string; position: { safePositionId: string } };
    spec002: { activeRun: ActiveRun; archivedRuns: JournalRun[] };
  };
  outcomeHistory: ({ episodeId: 'spec001' } | { episodeId: 'spec002'; runId: string; operationId: string })[];
}
type Issue = { code: SaveValidationCode; path: string };
const lookup = <T>(map: Record<string, T>, key: string) => Object.hasOwn(map, key) ? map[key] : undefined;
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((value, i) => value === b[i]);
const uuid = (id: string) => id.toLowerCase();

function sameSignature(a: Signature | null, b: Signature | null): boolean {
  if (!a || !b) return a === b;
  return a.option === b.option && a.warningVersion === b.warningVersion && a.attempt === b.attempt
    && uuid(a.operationId) === uuid(b.operationId) && sameList(a.evidenceIds.map(uuid), b.evidenceIds.map(uuid));
}
function sameVerdict(a: Verdict | null, b: Verdict | null): boolean {
  return sameSignature(a, b) && (!a || !b || (a.repair === b.repair && sameList(a.caveatIds, b.caveatIds)));
}

type ReceiptRule = Pick<SavedObservation, 'roomId' | 'stepId' | 'profileId' | 'caseId' | 'observerId' | 'result' | 'fields'>
  & Partial<Pick<SavedObservation, 'configurationRevision' | 'tick'>>;

function provesChoice(cited: SavedObservation[], rule: ReceiptRule): boolean {
  const receipts = cited.filter(receipt => receipt.roomId === rule.roomId && receipt.stepId === rule.stepId);
  return receipts.length > 0 && receipts.every(receipt =>
    receipt.profileId === rule.profileId && receipt.caseId === rule.caseId && receipt.observerId === rule.observerId
    && (rule.configurationRevision === undefined || receipt.configurationRevision === rule.configurationRevision)
    && (rule.tick === undefined || receipt.tick === rule.tick)
    && receipt.result === rule.result && Object.entries(rule.fields).every(([key, value]) => receipt.fields[key] === value));
}

function validJournalContext({ roomId, profileId, caseId, observerId, configurationRevision }: BellContext): boolean {
  const { tagbridge } = policy;
  const route = lookup(tagbridge.cases, caseId);
  const bridge = tagbridge.observerIds.includes(observerId);
  if (route || bridge || profileId === tagbridge.profileId) {
    if (roomId !== tagbridge.roomId || profileId !== tagbridge.profileId || !bridge) return false;
    if (route && (route.revision !== configurationRevision || !route.hops.some(hop => hop.observerId === observerId))) return false;
  }
  if (profileId === policy.quay.profileId && configurationRevision !== policy.quay.revision) return false;
  if (profileId === policy.discovery.profileId && configurationRevision !== policy.discovery.revision) return false;
  if (profileId === policy.exchangeBells.profileId && configurationRevision !== policy.exchangeBells.revision) return false;
  if (profileId === policy.macLearning.profileId && configurationRevision !== policy.macLearning.revision) return false;
  let usesOpeningStation = false;
  for (const station of policy.openingJournalStations) {
    const knownCase = station.caseIds.includes(caseId);
    const sameRoom = station.roomId === roomId, sameObserver = station.observerId === observerId, sameProfile = station.profileId === profileId;
    if (sameRoom && sameObserver && sameProfile && knownCase) return true;
    if (sameRoom || sameObserver || sameProfile || knownCase) usesOpeningStation = true;
  }
  return !usesOpeningStation;
}

function sameMeasurement(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length && expected.every((item, i) => sameMeasurement(actual[i], item));
  }
  if (expected !== null && typeof expected === 'object') {
    if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) return false;
    const entries = Object.entries(expected);
    return entries.length === Object.keys(actual).length
      && entries.every(([key, value]) => sameMeasurement(lookup(actual as Record<string, unknown>, key), value));
  }
  return actual === expected;
}

function matchesObservedEgress(fields: SavedObservation['fields'], expected: readonly string[]): boolean {
  const ports = fields['observedEgress'];
  if (ports === undefined) return true;
  return Array.isArray(ports) && ports.length === expected.length
    && expected.every(id => ports.includes(id) || ports.includes(id.slice('spec002:'.length)));
}

function matchesPort(value: unknown, expected: string | null): boolean {
  return value === expected || (expected !== null && value === expected.slice('spec002:'.length));
}

interface CaptureChecksums { suppliedFcsHex: string | null; computedFcsHex: string | null }

function matchesCaptureChecksums(fields: SavedObservation['fields'], rule: CaptureChecksums): boolean {
  return (['suppliedFcsHex', 'computedFcsHex'] as const).every(key => {
    const value = fields[key], expected = rule[key];
    if (value === undefined) return true;
    if (expected === null) return value === null;
    return typeof value === 'string' && [expected, expected.replaceAll(' ', '')].includes(value.toLowerCase());
  });
}

interface RegisterRow { vid: number; mac: string; portId: string; kind: string; lastSeenTick: number | null }

function matchesTable(value: unknown, expected: readonly RegisterRow[]): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value) || value.length !== expected.length) return false;
  return expected.every(row => value.some(entry => entry !== null && typeof entry === 'object'
    && parseMacAddress(entry.mac, 'source').canonical === row.mac && entry.lastSeenTick === row.lastSeenTick
    && (entry.kind === undefined || entry.kind === row.kind)
    && (entry.vlan !== undefined || entry.vid !== undefined)
    && (entry.vlan === undefined || entry.vlan === row.vid) && (entry.vid === undefined || entry.vid === row.vid)
    && (entry.port !== undefined || entry.portId !== undefined)
    && (entry.port === undefined || matchesPort(entry.port, row.portId)) && (entry.portId === undefined || matchesPort(entry.portId, row.portId))));
}

function matchesRelativeTable(value: unknown, rows: readonly { vlan: number; mac: string; port: string; age: number }[], tick: number): boolean {
  return value === undefined || matchesTable(value, rows.map(row => ({
    vid: row.vlan, mac: row.mac, portId: row.port, kind: 'dynamic', lastSeenTick: tick - row.age,
  })));
}

interface ForwardingRule extends CaptureChecksums {
  source: string | null; destination: string | null; ingressPortId: string | null; admitVid: number | null;
  results: readonly string[]; observedEgress: readonly string[];
}

function matchesForwarding(receipt: SavedObservation, rule: ForwardingRule): boolean {
  const { fields } = receipt;
  const addressMatches = (key: 'source' | 'destination') => fields[key] === undefined
    || (rule[key] === null ? fields[key] === null : parseMacAddress(fields[key], key).canonical === rule[key]);
  return rule.results.includes(receipt.result) && addressMatches('source') && addressMatches('destination')
    && (fields['ingressPortId'] === undefined || matchesPort(fields['ingressPortId'], rule.ingressPortId))
    && (fields['admitVid'] === undefined || fields['admitVid'] === rule.admitVid)
    && matchesObservedEgress(fields, rule.observedEgress) && matchesCaptureChecksums(fields, rule);
}

interface FixedStep extends ForwardingRule { before: RegisterRow[]; after: RegisterRow[] }

function matchesFixedStep(receipt: SavedObservation, rule: FixedStep): boolean {
  return matchesForwarding(receipt, rule) && matchesTable(receipt.fields['before'], rule.before)
    && matchesTable(receipt.fields['after'], rule.after);
}

function matchesQuayStep(receipt: SavedObservation, step: FixedStep & { stepId: string; frameBodyHex?: string }): boolean {
  if (!step.frameBodyHex) return matchesFixedStep(receipt, step);
  const request = step.stepId === 'arp-request';
  const keys = request ? policy.quay.requestHardwareFields : policy.quay.destinationIpFields;
  let address: string | undefined;
  for (const key of keys) {
    const value = receipt.fields[key];
    if (value === undefined) continue;
    const observed = request ? parseMacAddress(value, 'destination').canonical : value;
    if (typeof observed !== 'string' || (!request && !isQuayRemoteDestination(observed))) return false;
    if (address !== undefined && address !== observed) return false;
    address = observed;
  }
  // Compact receipts can omit the input and retain the seal from an authored wire card.
  if (address === undefined) return matchesFixedStep(receipt, step);
  const body = Uint8Array.from(step.frameBodyHex.match(/../g)!, byte => Number.parseInt(byte, 16));
  if (request) body.set(address.split(':').map(byte => Number.parseInt(byte, 16)), 32);
  else setQuayLetterDestination(body, address);
  const fcs = Array.from(ethernetFcs(body), byte => byte.toString(16).padStart(2, '0')).join(' ');
  return matchesFixedStep(receipt, { ...step, suppliedFcsHex: fcs, computedFcsHex: fcs });
}

function validFoundryTables(receipts: SavedObservation[]): boolean {
  const { lifetime, learnedRow } = policy.customs;
  const intact = new Set<number>();
  const damaged: [number, number][] = [];
  for (const { tick, stepId, fields } of receipts) {
    // A retained row names the last intact send. Later sends up to this reading must be damaged.
    if (stepId === `intact-${tick}`) intact.add(tick);
    else damaged.push([tick, tick]);
    for (const [key, at] of [['before', tick - 1], ['after', tick]] as const) {
      const table = fields[key];
      if (table === undefined) continue;
      if (!Array.isArray(table) || table.length > 1) return false;
      const earliest = Math.max(1, at - lifetime + 1);
      if (!table.length) {
        damaged.push([earliest, at]);
        continue;
      }
      const seen = table[0]?.lastSeenTick;
      if (!Number.isSafeInteger(seen) || seen < earliest || seen > at
        || !matchesTable(table, [{ ...learnedRow, lastSeenTick: seen }])) return false;
      intact.add(seen);
      damaged.push([seen + 1, at]);
    }
  }
  return [...intact].every(tick => !damaged.some(([from, to]) => tick >= from && tick <= to));
}

function validCustomsHistory(byRevision: Map<number, SavedObservation[]>): boolean {
  const { openingRevision, openingBench, carrierByBench, benchesByReading, roomId } = policy.customs;
  const benches = Object.keys(carrierByBench);
  const revisions = [...byRevision.keys()].sort((a, b) => a - b);
  let possible = [openingBench], previousRevision = openingRevision, previousAttempt = 1;
  for (const revision of revisions) {
    if (revision < previousRevision) return false;
    // Each increment changes the lead. With three leads, any is reachable in two or more changes.
    if (revision - previousRevision >= 2) possible = benches;
    else if (revision > previousRevision) possible = benches.filter(next => possible.some(prior => prior !== next));
    const receiptsByAttempt = new Map<number, SavedObservation[]>();
    let latestAttempt = previousAttempt;
    const readings = byRevision.get(revision)!;
    for (const reading of readings) {
      if (reading.attempt < previousAttempt) return false;
      latestAttempt = Math.max(latestAttempt, reading.attempt);
      const received = reading.roomId === roomId;
      const measured = lookup<readonly string[]>(benchesByReading, reading.result);
      const carrier = reading.fields['carrier'];
      // Only the Foundry receiver can observe FCS, even with carrier at the Customs meter.
      if (!received && (reading.fields['suppliedFcsHex'] != null || reading.fields['computedFcsHex'] != null)) return false;
      possible = possible.filter(bench => {
        const up = lookup(carrierByBench, bench);
        return (received ? up : !measured || measured.includes(bench)) && (carrier === undefined || carrier === up);
      });
      if (!possible.length) return false;
      if (received) {
        const receipts = receiptsByAttempt.get(reading.attempt) ?? [];
        receipts.push(reading);
        receiptsByAttempt.set(reading.attempt, receipts);
      }
    }
    // A lead change or Retry retires all prior X1 readings at both stations.
    if (readings.some(reading => !reading.stale && (revision !== revisions.at(-1) || reading.attempt < latestAttempt))) return false;
    // Retry keeps this revision and lead but clears its forwarding history.
    for (const receipts of receiptsByAttempt.values()) if (!validFoundryTables(receipts)) return false;
    previousRevision = revision;
    previousAttempt = latestAttempt;
  }
  return true;
}

function validBellHistory(byTick: Map<number, SavedObservation[]>): boolean {
  const { states, rules, lifetime } = policy.exchangeBells;
  let possible = new Set([0]); // Empty opening register.
  let previous = -1;
  for (const tick of [...byTick.keys()].sort((a, b) => a - b)) {
    // After a lifetime of omitted sends, all older rows have expired or been refreshed.
    const gap = Math.min(tick - previous - 1, lifetime);
    for (let i = 0; i < gap; i++) {
      possible = new Set([...possible].flatMap(state => states[state]!.sends.map(send => send.next)));
    }
    const retained = byTick.get(tick)!;
    const next = new Set<number>();
    for (const state of possible) {
      const before = states[state]!;
      for (const send of before.sends) {
        const rule = rules[send.rule]!;
        if (retained.every(receipt => receipt.stepId === `${rule.direction}-${tick}` && matchesForwarding(receipt, rule)
          && matchesRelativeTable(receipt.fields['before'], before.rows, tick - 1)
          && matchesRelativeTable(receipt.fields['after'], states[send.next]!.rows, tick))) next.add(send.next);
      }
    }
    if (!next.size) return false;
    possible = next;
    previous = tick;
  }
  return true;
}

function discoveryIndex({ caseId, stepId, fields, tick, result }: SavedObservation): number | null {
  const card = lookup(policy.discovery.cases, caseId);
  if (!card || tick !== card.tick || result !== card.result) return null;
  const namesRecord = policy.discovery.recordStepIds.includes(stepId);
  const scalars: string[] = [];
  let hasSummary = false;
  for (const [key, value] of Object.entries(fields)) {
    const recordField = policy.discovery.recordFields.includes(key);
    if (stepId !== 'inspect-register' && recordField && !Array.isArray(value)) {
      scalars.push(key);
    } else if (Object.hasOwn(card.summary, key)) {
      if (!sameMeasurement(value, lookup<unknown>(card.summary, key))) return null;
      hasSummary = true;
    } else if (recordField) {
      return null;
    }
  }
  if (!scalars.length && !hasSummary) return null;
  if (!scalars.length && !namesRecord) return 0;
  // Any retained scalar fields must describe one and the same advertisement.
  let position = null;
  for (const [index, reading] of card.readings.entries()) {
    if (namesRecord && stepId !== reading.stepId) continue;
    if (!scalars.every(key => fields[key] === lookup<unknown>(reading.fields, key))) continue;
    if (position !== null) return null;
    position = index;
  }
  return position;
}

function observationIndex(observation: SavedObservation, retainedIndex: number): number | null {
  const { roomId, profileId, caseId, stepId, tick, traceIndex } = observation;
  let index = traceIndex ?? retainedIndex;
  const quayTraces = lookup(policy.quay.cases, caseId);
  if (profileId === policy.quay.profileId) {
    index = tick - 1;
    if (!quayTraces?.some(steps => {
      const step = steps[index];
      return step?.stepId === stepId && step.ingressPortId === observation.fields['ingressPortId'] && matchesQuayStep(observation, step);
    })) return null;
  } else if (profileId === policy.customs.profileId) {
    const specimens = Object.entries(policy.customs.specimens);
    if (roomId === policy.customs.roomId) {
      const rule = specimens.find(([name]) => stepId === `${name}-${tick}`)?.[1];
      if (tick < 1 || !rule || !matchesForwarding(observation, rule)) return null;
      index = tick - 1;
    } else if (specimens.some(([name]) => stepId.startsWith(name + '-'))) return null;
  } else if (caseId === policy.exchangeBells.caseId) {
    index = tick;
  } else if (roomId === policy.macLearning.roomId && profileId === policy.macLearning.profileId) {
    type MacStep = FixedStep & { tick: number; index: number };
    const steps = lookup<Record<string, MacStep>>(policy.macLearning.cases, caseId);
    const step = steps && lookup(steps, stepId);
    if (!step || step.tick !== tick || !matchesFixedStep(observation, step)) return null;
    index = step.index;
  } else if (profileId === policy.discovery.profileId) {
    const position = discoveryIndex(observation);
    if (position === null) return null;
    index = position;
  } else if (profileId === policy.tagbridge.profileId) {
    const route = lookup(policy.tagbridge.cases, caseId);
    if (route) {
      index = route.hops.findIndex(hop => hop.observerId === observation.observerId);
      const hop = route.hops[index];
      if (!hop || hop.ingressPortId !== observation.fields['ingressPortId'] || !matchesForwarding(observation, hop)
        || !matchesRelativeTable(observation.fields['before'], hop.before, tick)
        || !matchesRelativeTable(observation.fields['after'], hop.after, tick)) return null;
    }
  }
  if (index < 0 || (traceIndex !== undefined && traceIndex !== index)) return null;
  return index;
}

function hasConnectedDiscoveries(roomIds: readonly string[]): boolean {
  if (roomIds.length === 0) return true;
  const remaining = new Set(roomIds);
  if (!remaining.delete(policy.entryRoomId)) return false;
  const pending = [policy.entryRoomId];
  while (pending.length > 0) {
    const room = pending.pop()!;
    for (const neighbor of lookup(policy.walkNeighbors, room) ?? []) {
      if (remaining.delete(neighbor)) pending.push(neighbor);
    }
  }
  return remaining.size === 0;
}

function invalidActiveProgressPath(run: ActiveRun): string | null {
  const { hearingDocket: docket, spanWorks: span } = policy;
  const docketAssembled = run.completedObjectiveIds.includes(docket.objectiveId);
  if (docketAssembled && docket.prerequisites.some(id => !run.completedObjectiveIds.includes(id))) return 'completedObjectiveIds';
  if (run.achievementIds.includes(policy.customs.achievementId) && !run.completedObjectiveIds.includes(policy.customs.objectiveId)) {
    return 'achievementIds';
  }
  const dispatch = run.choices['IC-B1'];
  const verdict = run.choices['IC-B2'];
  if (run.safeState === 'safe-continue' && verdict === null) return 'safeState';
  const restored = run.flags[span.restoredFlagId] ?? false;
  if (verdict?.option === 'IC-E1' && restored !== true) return 'flags';
  if (dispatch?.option !== span.charter && run.dialogueEffectIds.includes(span.dispatchEffectId)) return 'dialogueEffectIds';
  const visited = run.journal.mapRoomIds;
  // Before first entry the ledger holds the C01 arrival anchor without a discovery.
  if (visited.length === 0 ? run.roomId !== policy.entryRoomId : !visited.includes(run.roomId)) return 'journal/mapRoomIds';
  const filing = policy.posternFiling;
  if (verdict && filing.verdicts.includes(verdict.option) && run.completedObjectiveIds.includes(filing.objectiveId)
    && !visited.includes(filing.roomId)) return 'journal/mapRoomIds';
  for (const [charter, job] of Object.entries(docket.jobsByCharter)) {
    const assigned = dispatch?.option === charter;
    const completed = run.completedQuestIds.includes(job.questId);
    if ((completed && !assigned) || (assigned && docketAssembled && !completed)) return 'completedQuestIds';
    if (completed && !visited.includes(job.roomId)) return 'journal/mapRoomIds';
  }
  if (restored !== false && (restored !== true || dispatch?.option !== span.charter
    || !docketAssembled || !visited.includes(span.installationRoomId))) {
    return 'flags';
  }
  let hasDocket = false;
  const atFirstVisit = visited.length === 1 && visited[0] === policy.entryRoomId;
  for (const item of run.issuedInventory) {
    if (visited.length === 0 || (atFirstVisit && item.itemId === policy.portMirrorItemId)) return 'issuedInventory';
    if (item.itemId !== docket.itemId) continue;
    if (!docketAssembled || hasDocket || item.quantity !== 1) return 'issuedInventory';
    hasDocket = true;
  }
  if (docketAssembled && verdict === null && !hasDocket) return 'issuedInventory';
  return null;
}

/** Provisional snapshot policy. Establishing a new signature requires the choice operation. */
export function campaignChoiceIssue(input: unknown, authority: CityChoiceAuthority | null): Issue | null {
  if (!validateCampaignSchema(input)) return { code: 'schema', path: '' };
  const snapshot = input as Campaign;
  if (!authority || uuid(snapshot.adventureId) !== uuid(authority.adventureId)) return { code: 'relationship', path: '/adventureId' };
  const underworld = snapshot.episodes.spec001;
  const anchor = lookup(policy.underworldPositions, underworld.position.safePositionId);
  if (anchor?.roomId !== underworld.roomId || !anchor.eligibleStates.includes(underworld.safeState)) {
    return { code: 'safe-state', path: '/episodes/spec001/position' };
  }

  const { activeRun, archivedRuns } = snapshot.episodes.spec002;
  const base = '/episodes/spec002';
  if (lookup(policy.cityEntries, activeRun.safePositionId) !== activeRun.roomId) return { code: 'safe-state', path: base + '/activeRun/safePositionId' };
  if (uuid(activeRun.runId) !== uuid(authority.activeRun.runId)) return { code: 'relationship', path: base + '/activeRun/runId' };
  if (archivedRuns.length !== authority.archivedRuns.length) return { code: 'relationship', path: base + '/archivedRuns' };

  const runIds = new Set<string>(), operations = new Set<string>(), evidenceIds = new Set<string>(), hypothesisIds = new Set<string>();
  const endings: { runId: string; operationId: string }[] = [];
  for (const [index, run] of [...archivedRuns, activeRun].entries()) {
    const active = index === archivedRuns.length;
    const record = active ? authority.activeRun : authority.archivedRuns[index]!;
    const path = base + (active ? '/activeRun' : '/archivedRuns/' + index);
    const runId = uuid(run.runId);
    if (runIds.has(runId) || runId !== uuid(record.runId)) return { code: 'relationship', path: path + '/runId' };
    runIds.add(runId);

    const dispatch = run.choices['IC-B1'], verdict = run.choices['IC-B2'];
    if (!sameSignature(dispatch, record.choices['IC-B1'])) return { code: 'relationship', path: path + '/choices/IC-B1' };
    if (!sameVerdict(verdict, record.choices['IC-B2'])) return { code: 'relationship', path: path + '/choices/IC-B2' };
    if (verdict && (!dispatch || !lookup(policy.verdictsByCharter, dispatch.option)?.includes(verdict.option) || verdict.attempt < dispatch.attempt)) {
      return { code: 'relationship', path: path + '/choices/IC-B2' };
    }
    const evidence = new Map<string, { observation: SavedObservation; index: number }>();
    const traceLengths = new Map<string, number>();
    const bellTraces = new Map<string, Map<number, SavedObservation[]>>();
    const customsHistory = new Map<number, SavedObservation[]>();
    for (const observation of run.journal.evidence) {
      const id = uuid(observation.id);
      if (evidenceIds.has(id) || (active && observation.attempt > activeRun.attempt) || !validJournalContext(observation)) {
        return { code: 'relationship', path: path + '/journal/evidence' };
      }
      evidenceIds.add(id);
      const { roomId, profileId, caseId, attempt, configurationRevision } = observation;
      const trace = JSON.stringify([roomId, profileId, caseId, attempt, configurationRevision]);
      const ordinal = traceLengths.get(trace) ?? 0;
      traceLengths.set(trace, ordinal + 1);
      const index = observationIndex(observation, ordinal);
      if (index === null) return { code: 'relationship', path: path + '/journal/evidence' };
      if (profileId === policy.customs.profileId) {
        const readings = customsHistory.get(configurationRevision) ?? [];
        readings.push(observation);
        customsHistory.set(configurationRevision, readings);
      }
      if (caseId === policy.exchangeBells.caseId) {
        const byTick = bellTraces.get(trace) ?? new Map<number, SavedObservation[]>();
        const receipts = byTick.get(observation.tick) ?? [];
        receipts.push(observation);
        byTick.set(observation.tick, receipts);
        bellTraces.set(trace, byTick);
      }
      if (roomId.startsWith('spec002:') && !run.journal.mapRoomIds.includes(roomId)) {
        return { code: 'relationship', path: path + '/journal/mapRoomIds' };
      }
      evidence.set(id, { observation, index });
    }
    for (const receipts of bellTraces.values()) {
      if (!validBellHistory(receipts)) return { code: 'relationship', path: path + '/journal/evidence' };
    }
    if (!validCustomsHistory(customsHistory)) return { code: 'relationship', path: path + '/journal/evidence' };
    for (const hypothesis of run.journal.hypotheses) {
      const id = uuid(hypothesis.id);
      if (hypothesisIds.has(id) || (active && hypothesis.attempt > activeRun.attempt) || !validJournalContext(hypothesis)) {
        return { code: 'relationship', path: path + '/journal/hypotheses' };
      }
      if (!run.journal.mapRoomIds.includes(hypothesis.roomId)) {
        return { code: 'relationship', path: path + '/journal/mapRoomIds' };
      }
      if (hypothesis.assessment) {
        const receipt = evidence.get(uuid(hypothesis.assessment.evidenceId));
        if (!receipt || !matchesAssessmentEvidence(hypothesis, hypothesis.nextIndex, receipt.observation, receipt.index)) {
          return { code: 'relationship', path: path + '/journal/hypotheses' };
        }
      }
      hypothesisIds.add(id);
    }
    if (!hasConnectedDiscoveries(run.journal.mapRoomIds)) return { code: 'relationship', path: path + '/journal/mapRoomIds' };
    for (const breakpoint of ['IC-B1', 'IC-B2'] as const) {
      const signature = run.choices[breakpoint];
      if (!signature) {
        if (active && policy.objectivesRequiringSignature[breakpoint].some(id => activeRun.completedObjectiveIds.includes(id))) {
          return { code: 'relationship', path: path + '/completedObjectiveIds' };
        }
        continue;
      }
      if (active && policy.objectivesRequiredBySignature[breakpoint].some(id => !activeRun.completedObjectiveIds.includes(id))) {
        return { code: 'relationship', path: path + '/completedObjectiveIds' };
      }
      const operation = uuid(signature.operationId);
      const refs = signature.evidenceIds.map(uuid);
      if (operations.has(operation) || new Set(refs).size !== refs.length || refs.some(id => evidence.get(id)?.observation.attempt !== signature.attempt)) {
        return { code: 'relationship', path: path + '/choices/' + breakpoint };
      }
      const rule = breakpoint === 'IC-B1' ? policy.dispatchReceipt : lookup<ReceiptRule>(policy.verdictReceipts, signature.option);
      if (!rule || !provesChoice(refs.map(id => evidence.get(id)!.observation), rule)) {
        return { code: 'relationship', path: path + '/choices/' + breakpoint };
      }
      operations.add(operation);
    }
    // Archives drop the objective list. A dispatch proves O05 and a verdict proves the docket prerequisites.
    const lessonObjectives = active ? activeRun.completedObjectiveIds
      : (verdict ? policy.hearingDocket.prerequisites : policy.objectivesRequiredBySignature['IC-B1']);
    for (const [objective, rooms] of Object.entries(policy.lessonRoomsByObjective)) {
      if (lessonObjectives.includes(objective) && rooms.some(room => !run.journal.mapRoomIds.includes(room))) {
        return { code: 'relationship', path: path + '/journal/mapRoomIds' };
      }
    }
    if (verdict && dispatch) {
      const job = lookup(policy.hearingDocket.jobsByCharter, dispatch.option);
      if (!job || !run.journal.mapRoomIds.includes(job.roomId)) return { code: 'relationship', path: path + '/journal/mapRoomIds' };
      endings.push({ runId, operationId: uuid(verdict.operationId) });
    }
  }
  const progressPath = invalidActiveProgressPath(activeRun);
  if (progressPath) return { code: 'relationship', path: base + '/activeRun/' + progressPath };
  if (snapshot.player.inventory.some(item => policy.runIssuedItemIds.includes(item.itemId))) {
    return { code: 'relationship', path: '/player/inventory' };
  }
  const recruitIds = new Set<string>();
  for (const recruit of snapshot.player.recruits) {
    const { characterId } = recruit;
    if (recruitIds.has(characterId) || !validRecruitProgress(recruit, lookup(policy.permanentRecruits, characterId))) {
      return { code: 'relationship', path: '/player/recruits' };
    }
    recruitIds.add(characterId);
  }
  for (const recruit of activeRun.recruits) {
    const rule = lookup(policy.runRecruitRequirements, recruit.characterId);
    if (!rule || recruitIds.has(recruit.characterId) || !activeRun.journal.mapRoomIds.includes(rule.roomId)
      || !recruit.progressFlags.some(flag => flag === rule.progressFlag) || !validRecruitProgress(recruit, rule)) {
      return { code: 'relationship', path: base + '/activeRun/recruits' };
    }
    recruitIds.add(recruit.characterId);
  }
  if (snapshot.player.activeAllyIds.some(id => !recruitIds.has(id))) {
    return { code: 'relationship', path: '/player/activeAllyIds' };
  }
  const history = snapshot.outcomeHistory.filter(event => event.episodeId === 'spec002');
  if (history.length !== endings.length || history.some((event, i) =>
    uuid(event.runId) !== endings[i]!.runId || uuid(event.operationId) !== endings[i]!.operationId)) {
    return { code: 'relationship', path: '/outcomeHistory' };
  }
  return null;
}
