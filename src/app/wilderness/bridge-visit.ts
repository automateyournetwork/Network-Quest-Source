// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { dhcpRelayProfile, evaluateDhcpRelay, relayStart, replayRelay,
  type RelayAction, type RelayEvent } from '../../domain/network/dhcp-relay.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { freezeMigration } from '../../state/save-migrations.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import type { StationReading } from '../../state/wilderness/crossover.ts';
import { beginTicketFieldwork } from '../../state/wilderness/ticket-fieldwork.ts';
import { bridgeLoan, bridgeSteps, loanReadings, type BridgeLoan, type Repair } from './bridge-ticket.ts';

type Trial = Exclude<ReturnType<typeof replayRelay>, { outcome: 'authoring-error' }>;
type Sample = NonNullable<Trial['residual']['currentSample']>;
type Claim = 'repaired' | 'static' | 'pool';
type Layer = 1 | 2 | 3;
interface Recording {
  readonly events: readonly RelayEvent[];
  readonly attempt: number;
}
export interface BridgeState extends Recording {
  readonly phase: 'open' | 'failed' | 'proven';
  readonly read: 0 | Layer;
  readonly order: readonly Repair[];
  readonly revision: number;
  readonly sample: Sample;
  readonly loan: BridgeLoan;
  readonly stations: readonly StationReading[];
  readonly stale: readonly Recording[];
}

const profile = dhcpRelayProfile();
// This local inspection can be run even with a cut span. No inspection,
// ACL test or lease comparison supplies an observer for the bridge report.
export function inspectStatic(answer: 'binding' | 'arp-acl' | 'outage' | 'after') {
  const copy = replayRelay(bridgeSteps(answer === 'after' ? ['fiber','trunk','helper'] : []));
  if (copy.outcome === 'authoring-error') return copy;
  const { configuration, revision, currentSample } = copy.residual;
  const [ip, mac] = profile.topology.hosts.static;
  return evaluateDhcpRelay({
    type: 'investigate-arp',
    finding: answer === 'outage' ? 'fourth-bridge-fault' : 'static-host-needs-arp-acl-or-approved-binding-unrelated-to-bridge',
    testOnCopy: answer === 'outage' || answer === 'after' ? null : answer === 'binding' ? 'approved-binding' : 'exact-arp-permit',
  }, {
    atS: answer === 'after' ? 181 : 0, revision, configuration,
    sender: { vlan: 40, port: 'static', ip, mac, target: profile.topology.G.svi40.split('/')[0]! },
    assignment: 'static', trust: 'untrusted', inspection: true, serverBindings: currentSample?.serverBindings ?? [],
    snoopingClients: currentSample?.snoopingClients ?? [], policyView: 'open', localArpPermits: profile.tables.arpAcl, observed: 'drop',
  });
}

export function compareLeases(answer: Extract<RelayAction, { type: 'compare-options' }>['answer']) {
  const example = replayRelay(bridgeSteps(['fiber','trunk','helper']));
  if (example.outcome === 'authoring-error') return example;
  return evaluateDhcpRelay({ type: 'compare-options', answer }, {
    atS: 180, observer: 'S', leases: example.residual.currentSample?.serverBindings ?? [],
    orderedOptionSets: [profile.tables.oldOptions, profile.tables.offerOptions],
  });
}

/** Issue a private attempt for one admitted image. Each edit retires all
 * readings. Rebuild the two recordings independently at that configuration.
 * Only a report with three reviewed witnesses can install the pair. */
export function bridgeVisit(host: FieldworkHost) {
  const work = beginTicketFieldwork(host, 'spec007:W04');
  if (!work.ok) return null;
  const { run, snapshot, completed, submit, stations } = work;
  const start = (attempt: number) => relayStart('loan', { attempt,
    run: snapshot.episodes.spec007.archivedRuns.length + 1, segment: run.archivedSegments.length + 1,
    ticketIssue: [run.runId, run.activeSegment.segmentId, attempt, 'X1'].join('/') });
  function record(order: readonly Repair[], attempt: number, stale: readonly Recording[]): BridgeState | null {
    const trial = replayRelay(bridgeSteps(order), start(attempt));
    const loan = bridgeLoan(order);
    if (trial.outcome !== 'observed' || !trial.residual.currentSample || !loan
      || loan.revision !== trial.residual.currentSample.revision) return null;
    return freezeMigration({ order, attempt, stale, loan, stations: [], events: trial.events, revision: loan.revision,
      sample: trial.residual.currentSample, read: completed ? 3 : 0, phase: completed ? 'proven' : 'open' });
  }
  // Kept proofs live in the segment that earned them. A reopened recording is
  // a demonstration only. It never writes a new reading or claims a visit.
  const retained: Repair[] = [];
  if (completed) {
    const id = run.activeSegment.proofs['spec007:O04'];
    const entry = [run.activeSegment, ...run.archivedSegments]
      .map(s => s.journal.evidence.find(e => sameId(e.id, id))).find(Boolean);
    const repairs = entry?.fields['repairs'];
    if (!Array.isArray(repairs)) return null;
    for (const name of repairs) {
      if (name !== 'fiber' && name !== 'trunk' && name !== 'helper') return null;
      retained.push(name);
    }
  }
  const first = record(retained, work.attempt, []);
  if (!first) return null;
  let state: BridgeState = first, disposed = false;
  const next = (value: BridgeState | null) => value && (state = Object.freeze(value));
  const ready = (current: BridgeState) => current === state && state.phase === 'open';
  const eligible = () => {
    if (!disposed && !work.eligible()) disposed = true;
    return !disposed;
  };
  function repair(name: Repair, current: BridgeState) {
    if (!ready(current) || state.order.includes(name)) return state;
    if (!eligible()) return null;
    const updated = record([...state.order, name], state.attempt, state.stale);
    return updated && stations.change(updated.attempt, updated.revision) ? next(updated) : null;
  }
  function observe(layer: Layer, current: BridgeState, route: 'loan' | 'visit' = 'loan') {
    if (!ready(current) || layer !== state.read + 1) return state;
    if (!eligible() || (layer === 3 && route !== 'loan')) return null;
    const readings = state.stations.filter(s => s.layer < layer);
    if (!readings.every(stations.current)) return null;
    if (layer < 3) {
      const observers = layer === 1 ? ['span','meter'] as const : ['trunk'] as const;
      for (const instrument of observers) {
        const sample = stations.read({ instrument, order: state.order },route);
        if (!sample) return null;
        readings.push(sample);
      }
    }
    const passed = state.sample.proofLayers.includes(layer) && readings.every(s => s.fields);
    return next({ ...state, read: passed ? layer : state.read, stations: Object.freeze(readings) });
  }
  function file(claim: Claim, current: BridgeState) {
    if (!ready(current)) return state;
    if (!eligible()) return null;
    const { attempt, sample, read, order, revision } = state;
    const finding = { repaired: 'repaired', static: 'substitute-manual-address-for-dhcp', pool: 'pool-from-server-link' }[claim];
    const result = replayRelay([...bridgeSteps(order), { atS: revision * 60,
      submit: { finding, sample: sample.revision, layers: sample.proofLayers.slice(0, read) } }], start(attempt));
    if (result.outcome === 'authoring-error' || !agrees(state.events, result.events.slice(0, -1))) return null;
    if (result.outcome === 'rejected') return next({ ...state, phase: 'failed', events: result.events });
    const ticket = loanReadings(state.loan);
    const previousLease = sample.serverBindings[0]?.ip;
    if (result.outcome !== 'accepted' || !ticket || !previousLease || read !== 3 || !sample.freshLease
      || ticket[3].fields.binding !== sample.freshLease || !sample.oldReachable || !result.residual.O04) return null;
    const summary = { stepId: 'field-04', kind: 'proof', basis: ['spec007:X1'],
      fields: { repairs: order, freshLease: sample.freshLease, previousLease } } as const;
    const readings = [];
    for (const [index, measurement] of state.stations.entries()) {
      const row = stations.observation(measurement);
      if (!row || !agrees(row.fields,ticket[index]?.fields) || row.stepId !== ticket[index]?.stepId) return null;
      readings.push(row);
    }
    if (readings.length !== 3 || !submit([...readings,ticket[3]], summary, attempt, sample.revision).ok) return null;
    return next({ ...state, phase: 'proven', events: result.events });
  }
  function retry(current: BridgeState) {
    if (state.phase !== 'failed' || state !== current) return state;
    if (!eligible()) return null;
    const { events, attempt, order, stale } = state;
    return stations.change(attempt + 1,state.revision)
      ? next(record(order, attempt + 1, [...stale, { events, attempt }])) : null;
  }
  return Object.freeze({ get state() { return state; }, repair, observe, file, retry, access: stations.access,
    dispose() { disposed = true; stations.dispose(); } });
}
export type BridgeVisit = NonNullable<ReturnType<typeof bridgeVisit>>;
