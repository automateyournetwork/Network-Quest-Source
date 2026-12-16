// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { scenarioTopology } from '../content/schema-types.generated.ts';
import { forwardEthernetFrame } from './ethernet-egress.ts';
import type { CaptureFcs, FrameProfile } from './ethernet-frame.ts';
import type { receiveEthernetFrame } from './ethernet-integrity.ts';
import { createForwardingDatabase, resolveForwardingBridge, stepForwardingDatabase, type ForwardingDatabase, type VlanPortStates } from './forwarding-database.ts';

interface TraceBridge {
  readonly database: ForwardingDatabase;
  readonly states: VlanPortStates;
}

export interface LinkTraceScenario {
  readonly profileId: string;
  readonly frameProfile?: FrameProfile;
  readonly caseId: string;
  readonly configurationRevision: number;
  readonly attempt: number;
  /** Ordinary unbundled data on a T017-validated topology. */
  readonly topology: scenarioTopology;
  readonly bridges: readonly TraceBridge[];
}

export type LinkTraceAction = { readonly stepId: string; readonly tick: number } & (
  | { readonly kind: 'receive'; readonly ingressPortId: string; readonly capture: Uint8Array; readonly captureFcs: CaptureFcs }
  | { readonly kind: 'receive-copy'; readonly fromStepId: string; readonly egressPortId: string }
  | { readonly kind: 'advance-clock'; readonly bridgeId: string }
);

type Forwarded = Extract<ReturnType<typeof forwardEthernetFrame>, { kind: 'bridge-receive' }>;
type Receive = Parameters<typeof forwardEthernetFrame>[3];
type WireCopy = Forwarded['copies'][number];
export interface LinkTraceStep {
  /** Position in the played trace, retained when an observation is saved on its own. */
  readonly traceIndex: number;
  readonly stepId: string;
  readonly tick: number;
  readonly action: LinkTraceAction['kind'];
  readonly fromCopy: { readonly stepId: string; readonly portId: string } | null;
  readonly observerId: string;
  readonly ingressPortId: string | null;
  readonly classifiedVlan: { readonly id: string; readonly vid: number } | null;
  readonly classificationReason: string | null;
  readonly reason: string;
  readonly events: readonly string[];
  readonly reception: Extract<ReturnType<typeof receiveEthernetFrame>, { kind: 'reception' }> | null;
  readonly capture: Uint8Array | null;
  /** Ethernet payload (the IPv4 datagram or Quay ARP message) through its declared length, excluding Ethernet padding. */
  readonly payload: Uint8Array | null;
  readonly egress: readonly WireCopy[];
  readonly excluded: Readonly<Forwarded['selection']['excluded']>;
  readonly databaseBefore: ForwardingDatabase;
  readonly databaseAfter: ForwardingDatabase;
}

function error(stepId: string | null, reason: string) {
  return { kind: 'authoring-error', stepId, reason } as const;
}

const decisions = {
  'flood-unknown-unicast': ['destination-miss', 'The destination has no row in this VLAN. Send a copy on each eligible egress.'],
  'flood-broadcast': ['broadcast-destination', 'The destination is broadcast. Send a copy on each eligible egress.'],
  'forward-unicast': ['destination-hit', 'The destination has a row in this VLAN. Send one copy to its forwarding port.'],
  'filter-ineligible-destination': ['destination-hit', 'The known destination port cannot transmit this frame.'],
  'filter-same-ingress': ['destination-hit', 'The known destination is on the ingress segment. Forward zero copies.'],
  'withhold-learning-ingress': [null, 'The receiving port can learn a source in this VLAN and withholds ordinary forwarding.'],
  'discard-ingress': [null, 'The receiving port discards ordinary data in this VLAN.'],
} as const;

function receiveStep(action: LinkTraceAction, receive: Receive, before: ForwardingDatabase, result: Forwarded): Omit<LinkTraceStep, 'traceIndex'> {
  const { admission, learning, selection } = result;
  const reception = admission.kind === 'reception' ? admission : admission.reception;
  const body = reception.frame.fields.find(field => field.id === 'ipv4' || field.id === 'arp')!;
  const events: string[] = [];
  if (learning.events.includes('expire-dynamic')) events.push('expire-dynamic');
  if (admission.kind === 'admitted') events.push('admit-vlan-' + admission.vid);
  events.push(...learning.events.filter(event => event !== 'expire-dynamic'));
  let reason = admission.reason;
  if (Object.hasOwn(decisions, selection.decision)) {
    const [lookup, explanation] = decisions[selection.decision as keyof typeof decisions];
    if (lookup) events.push(lookup);
    reason = explanation;
  }
  events.push(selection.decision);
  return {
    stepId: action.stepId, tick: action.tick, action: action.kind, observerId: before.bridgeId,
    fromCopy: action.kind === 'receive-copy' ? { stepId: action.fromStepId, portId: action.egressPortId } : null,
    ingressPortId: receive.ingressPortId, capture: receive.capture, reception,
    classifiedVlan: admission.kind === 'admitted' ? { id: admission.vlanId, vid: admission.vid } : null,
    classificationReason: admission.kind === 'reception' ? null : admission.reason,
    reason, events, payload: Uint8Array.from(receive.capture.subarray(body.offset, body.offset + body.frameOctets)),
    egress: result.copies, excluded: selection.excluded, databaseBefore: before, databaseAfter: learning.database,
  };
}

/** Replay a finite sequence from its original seeds. A receive-copy explicitly observes one
 * previously emitted copy at the opposite end of its physical link. A transmission by itself
 * does not prove reception there. Failed authoring returns no partial transcript or next state.
 */
export function replayLinkTrace(scenario: LinkTraceScenario, actions: readonly LinkTraceAction[]) {
  const { topology, profileId, caseId, attempt, configurationRevision } = scenario;
  if (typeof profileId !== 'string' || !profileId.trim() || typeof caseId !== 'string' || !caseId.trim()
    || !Number.isSafeInteger(attempt) || attempt < 0
    || !Number.isSafeInteger(configurationRevision) || configurationRevision < 0) {
    return error(null, 'Declare the profile, case, attempt and configuration revision for this trace.');
  }
  const bridges = new Map<string, TraceBridge>();
  let previousTick = 0;
  for (const { database, states } of scenario.bridges) {
    const { bridgeId, tick, dynamicLifetimeTicks, rows } = database;
    if (bridges.has(bridgeId)) return error(null, 'The trace repeats bridge ' + bridgeId + '.');
    const seed = createForwardingDatabase(bridgeId, tick, dynamicLifetimeTicks, rows);
    if (seed.kind === 'authoring-error') return error(null, seed.reason);
    const owner = resolveForwardingBridge(topology, seed, states);
    if (owner.kind === 'authoring-error') return error(null, owner.reason);
    bridges.set(bridgeId, { database: seed, states });
    previousTick = Math.max(previousTick, tick);
  }

  const records = new Map<string, LinkTraceStep>();
  const usedCopies = new Set<WireCopy>();
  for (const action of actions) {
    const { stepId, tick } = action;
    if (typeof stepId !== 'string' || !stepId.trim() || records.has(stepId)) return error(stepId, 'Each trace action needs a distinct step ID.');
    if (!Number.isSafeInteger(tick) || tick < previousTick) return error(stepId, 'Virtual ticks must be nonnegative and ordered.');
    previousTick = tick;
    let step: Omit<LinkTraceStep, 'traceIndex'>;
    if (action.kind === 'advance-clock') {
      const bridge = bridges.get(action.bridgeId);
      if (!bridge) return error(stepId, 'No initial database for ' + action.bridgeId + '.');
      const update = stepForwardingDatabase(topology, bridge.database, tick, bridge.states);
      if (update.kind === 'authoring-error') return error(stepId, update.reason);
      step = {
        stepId, tick, action: action.kind, fromCopy: null, observerId: action.bridgeId, ingressPortId: null,
        classifiedVlan: null, classificationReason: null, events: update.events,
        reason: update.events.includes('expire-dynamic') ? 'The clock advanced and dynamic rows reached their lifetime.' : 'The clock advanced.',
        capture: null, reception: null, payload: null, egress: [], excluded: {},
        databaseBefore: bridge.database, databaseAfter: update.database,
      };
    } else {
      let receive: Receive;
      if (action.kind === 'receive') {
        if (!(action.capture instanceof Uint8Array)) return error(stepId, 'Supply the captured octets as a byte array.');
        receive = { ...action, capture: Uint8Array.from(action.capture) };
      }
      else if (action.kind === 'receive-copy') {
        const copy = records.get(action.fromStepId)?.egress.find(out => out.portId === action.egressPortId);
        if (!copy || usedCopies.has(copy)) return error(stepId, 'No unconsumed copy from ' + action.fromStepId + ' on ' + action.egressPortId + '.');
        const link = topology.links.find(candidate => candidate.ends.includes(copy.portId));
        const peer = link?.ends.find(port => port !== copy.portId);
        if (!peer) return error(stepId, 'No physical peer for ' + copy.portId + '.');
        usedCopies.add(copy);
        receive = { tick, ingressPortId: peer, capture: Uint8Array.from(copy.capture), captureFcs: 'included' };
      } else return error(stepId, 'Unknown link trace action.');
      const owner = topology.devices.find(device => device.ports.some(port => port.id === receive.ingressPortId));
      if (owner?.kind !== 'bridge') return error(stepId, 'A bridge must own the observed ingress ' + receive.ingressPortId + '.');
      const bridge = bridges.get(owner.id);
      if (!bridge) return error(stepId, 'No initial database for ' + owner.id + '.');
      const result = forwardEthernetFrame(topology, bridge.database, bridge.states, receive, scenario.frameProfile);
      if (result.kind === 'authoring-error') return error(stepId, result.reason);
      step = receiveStep(action, receive, bridge.database, result);
    }
    const bridge = bridges.get(step.observerId)!;
    bridges.set(step.observerId, { database: step.databaseAfter, states: bridge.states });
    // The domain can share unchanged FDB rows between transitions. Snapshot both sides
    // independently for inspection, including when a receive leaves the table untouched.
    records.set(stepId, { ...step, traceIndex: records.size,
      databaseBefore: structuredClone(step.databaseBefore), databaseAfter: structuredClone(step.databaseAfter) });
  }
  return {
    kind: 'link-trace', roomId: topology.roomId, topologyId: topology.id, profileId, caseId, attempt, configurationRevision,
    steps: [...records.values()], databases: structuredClone([...bridges.values()].map(bridge => bridge.database)),
  } as const;
}

export type LinkTrace = Extract<ReturnType<typeof replayLinkTrace>, { kind: 'link-trace' }>;
