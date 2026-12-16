// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../content/spec002/rooms/C11.json' with { type: 'json' };
import policy from '../services/campaign-policy.generated.json' with { type:'json' };
import { readCanopy } from './canopy-reading';
import type { IncidentIdentity, IncidentView } from './city-incident';
import type { CityObservation } from './exchange-journal';
import { testHallGateway } from './hall-gateway';
import type { CityRun } from './types';

const rule = policy.verdictReceipts['IC-E1'];
const { charter, restoredFlagId } = policy.spanWorks;
const installed = 'span-installed', loss = 'rehearse-loss', settled = 'rehearsal-settled';
type Slip = Pick<CityObservation, 'stepId' | 'tick' | 'result' | 'fields'>;

export function agrees(saved: unknown, actual: unknown): boolean {
  if (Array.isArray(actual)) return Array.isArray(saved) && actual.length === saved.length &&
    actual.every((v,i) => agrees(saved[i],v));
  if (actual && typeof actual === 'object') return !!saved && typeof saved === 'object' && !Array.isArray(saved) &&
    Object.keys(actual).length === Object.keys(saved).length &&
    Object.entries(actual).every(([key,value]) => Object.hasOwn(saved,key) && agrees((saved as Record<string,unknown>)[key],value));
  return saved === actual;
}

function onBench(e: CityObservation) {
  return e.roomId === hall.id && e.profileId === rule.profileId && e.caseId === rule.caseId && e.observerId === rule.observerId;
}

export function rehearsalEntry(e: CityObservation) {
  return onBench(e) && [loss,settled,rule.stepId].includes(e.stepId);
}

function matches(entry: CityObservation, expected: Slip) {
  return entry.result === expected.result && entry.tick === expected.tick && agrees(entry.fields,expected.fields);
}

function installation(identity: IncidentIdentity, revision: number): Slip {
  return {stepId:installed,tick:0,result:'span-in-service',fields:{...identity,revision,alder:'A2',cedar:'C1'}};
}

/** The Quay receipt admits the courier to the Hall. The messenger's own
 * current exchange, reconstructed by readCityIncident, proves delivery.
 * Issue a copy for the verdict only. Reviewing it never changes the book. */
export function readCourierEscort(view: IncidentView) {
  const { proof, checked, link, jacks } = view;
  if (view.identity.charter !== 'courier-escort' || link.installationId || !proof || !checked) return null;
  const { fields } = checked;
  if (fields.treeStep !== 2 || fields.vid !== jacks.gateway.vid || !fields.gatewayRequest ||
    !fields.gatewayReply || fields.receivedAt !== jacks.messenger.port || !fields.excluded || fields.vlan20Copies !== 0) return null;
  const receipt = policy.verdictReceipts['IC-E2'];
  return { ...receipt, attempt:view.attempt, configurationRevision:view.revision, tick:checked.steps.length,
    stale:false, staleReason:null, fields:{...link, accessId:proof.receiptId, ...fields, failover:false} };
}

/** The actual installation survives a change of jack. A proof of service never does. */
export function fittedSpan(run: CityRun, identity: IncidentIdentity) {
  if (identity.charter !== charter || run.flags[restoredFlagId] !== true) return null;
  const entries = run.journal.evidence.filter(e => onBench(e) && e.stepId === installed && !e.stale && !e.staleReason);
  const entry = entries[0];
  return entry && entries.length === 1 && entry.attempt <= run.attempt &&
    entry.configurationRevision <= run.configurationRevision && matches(entry,installation(identity,entry.configurationRevision)) ? entry.id : null;
}

/** Project the saved hearing onto the named Canopy exercise. No copy of
 * the rehearsal changes the installed span or supplies a live observation. */
export function readSpanWorks(run: CityRun, view: IncidentView) {
  const { revision, attempt, proof, checked } = view;
  if (view.identity.charter !== charter) return null;
  const { installationId } = view.link;
  if (!installationId) return { phase:'fit' as const };
  // The off-path copy must actually meet the discarding alternate.
  if (!proof || !checked || proof.fields.treeStep !== 0 || !checked.steps.some(step =>
    step.ingressPortId === 'spec002:C2' && step.events.includes('discard-ingress') && !step.egress.length)) {
    return { phase:'test' as const };
  }

  const context = {...view.link, repair:proof.repair, directId:proof.receiptId};
  const slips = run.journal.evidence.filter(e => rehearsalEntry(e) && !e.stale && !e.staleReason &&
    e.configurationRevision === revision && e.attempt === attempt);
  function find(slip: Slip) {
    const rows = slips.filter(e => e.stepId === slip.stepId);
    return rows.length === 1 && matches(rows[0]!,slip) ? rows[0]!.id : null;
  }
  const record = (step: 1 | 2, lossId?: string) => {
    const tree = readCanopy('span',step,attempt);
    const leaf = tree.leaves.find(p => p.id === 'C2')!;
    const slip: Slip = { stepId:step === 1 ? loss : settled, tick:step, result:step === 1 ? 'converging' : 'converged',
      fields:{...context,...(lossId ? { lossId } : {}), treeStep:step, root:tree.root, lost:'A2–C1',
        carrier:leaf.up, role:leaf.end.role, state:leaf.end.state, forwards:leaf.end.ordinaryDataEligible,
        rootCost:leaf.priorLocal ? null : leaf.bridge.rootCost} };
    return { tree, slip, id:find(slip) };
  };
  const fault = record(1);
  if (!fault.id) return { phase:'loss' as const, next:fault.slip };
  const route = record(2,fault.id);
  if (!route.id) return { phase:'step' as const, next:route.slip, tree:fault.tree };
  const trial = () => testHallGateway(route.tree,proof.repair,revision);
  const result = ({fields,steps}: ReturnType<typeof trial>): Slip => {
    const failover = fields.gatewayReply && fields.excluded && fields.receivedAt === proof.fields.ingress &&
      route.tree.leaves.some(leaf => leaf.id === 'C2' && leaf.up && leaf.transits && leaf.end.ordinaryDataEligible);
    return { stepId:rule.stepId, tick:steps.length, result:failover ? rule.result : 'unverified',
      fields:{...context, lossId:fault.id, routeId:route.id, ...fields, failover} };
  };
  if (slips.some(e => e.stepId === rule.stepId)) {
    const test = trial(), report = result(test), receiptId = find(report);
    if (receiptId && report.result === rule.result) return { phase:'review' as const, tree:route.tree, test, receiptId };
  }
  return { phase:'send' as const, tree:route.tree, send:() => result(trial()) };
}

export function createCityOutcomes(current: () => CityRun | null, incident: (run: CityRun) => IncidentView | null,
  record: (entry: CityObservation) => void, retainJack: (view: IncidentView) => void) {
  function load() {
    const run = current();
    const view = run && incident(run);
    return view && { view, works:readSpanWorks(run,view) };
  }
  function write(view: IncidentView, slip: Slip, revision = view.revision) {
    record({ id:crypto.randomUUID(), roomId:hall.id, observerId:rule.observerId, profileId:rule.profileId,
      caseId:rule.caseId, ...slip, attempt:view.attempt, configurationRevision:revision, stale:false, staleReason:null });
  }
  function install() {
    const reading = load();
    if (reading?.works?.phase !== 'fit') return false;
    const { view } = reading;
    if (!Number.isSafeInteger(view.revision+1)) return false;
    write(view,installation(view.identity,view.revision+1),view.revision+1);
    if (view.repair) retainJack(view);
    return true;
  }
  function advance(phase: 'loss' | 'step' | 'send') {
    const reading = load();
    if (!reading || reading.works?.phase !== phase) return false;
    const { view, works } = reading;
    write(view,works.phase === 'send' ? works.send() : works.next);
    return true;
  }
  return { read:() => load()?.works ?? null, install, rehearse:() => advance('loss'),
    converge:() => advance('step'), send:() => advance('send') };
}
