// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readWildernessScenario } from '../../content/wilderness-scenario.ts';
import { parseMacAddress } from '../../domain/mac-address.ts';
import { posternCapture } from '../../domain/network/ipv4-header.ts';
import { recordTranscript } from '../../domain/network/transcript.ts';
import { posternScene } from './postern-scene.ts';

function invalid(reason: string) {
  return { outcome: 'authoring-error', recoverable: true, reason } as const;
}

/** Preflight the complete one-hop exercise before accepting any learner action.
 * Only the state machine below releases events for viewing. */
export function preparePostern(attempt: number, input: unknown = posternScene,
  frame = posternCapture(), declaredIpBytes = 30) {
  const checked = readWildernessScenario(input);
  if (checked.outcome !== 'accepted') return invalid('invalid-scenario');
  const { scenario, context, snapshot } = checked;
  const ingress = snapshot.forwarding?.ingress;
  if (!context || !ingress || scenario.roomId !== 'spec007:W01' || scenario.scope !== 'core'
    || snapshot.node !== 'Gary' || snapshot.vrf !== 'default'
    || !posternScene.allowedActions.every(action => scenario.allowedActions.includes(action))
    || !posternScene.allowedObservations.every(observation => scenario.allowedObservations.includes(observation))) {
    return invalid('invalid-postern-exercise');
  }
  const record = recordTranscript({ ...context, ingress, frame, declaredIpBytes, requires: 'C12-successful-hop',
    room: scenario.roomId, id: 'postern-' + attempt, attempt, profile: scenario.profileId, configuration: scenario.id });
  if (record.outcome !== 'recorded') return invalid(record.reason);
  const steps = record.steps;
  const firstFrame = steps.find(step => step.event.type === 'ethernet.verified')?.after.frame;
  const letter = steps.find(step => step.event.type === 'ipv4.validated')?.after.packet;
  const slot = steps.find(step => step.slotAfter === 'seal.refused');
  const route = slot?.after.selection;
  const binding = steps.find(step => step.event.type === 'arp.learned' || step.event.type === 'arp.hit');
  const end = steps.at(-1);
  const lastFrame = end?.wire, forwarded = end?.after.packet;
  if (firstFrame?.protocol !== 'ipv4' || letter?.family !== 'ipv4' || !slot || !route || !binding
    || (binding.event.type !== 'arp.learned' && binding.event.type !== 'arp.hit')
    || end?.event.type !== 'ethernet.sent' || lastFrame?.protocol !== 'ipv4' || forwarded?.family !== 'ipv4') {
    return invalid('incomplete-postern-exercise');
  }
  const near = context.router.interfaces[ingress], far = context.router.interfaces[route.entry.interface];
  const packet = snapshot.forwarding!.packets[0];
  if (ingress !== 'Gi0/0' || !near || !far || route.entry.interface !== 'Gi0/1'
    || near.peer !== letter.header.source || near.address !== '192.0.2.1'
    || packet?.source !== letter.header.source || packet.destination !== letter.header.destination
    || route.prefix !== '198.51.100.0/24' || far.prefix !== '203.0.113.0/30' || route.immediate !== '203.0.113.2'
    || far.address !== '203.0.113.1' || binding.event.ip !== route.immediate
    || parseMacAddress(near.peerMac, 'source').canonical !== firstFrame.src
    || lastFrame.dst !== '02:00:00:00:30:02' || lastFrame.src !== '02:00:00:00:30:01') {
    return invalid('conflicting-postern-profile');
  }
  return Object.freeze({ outcome: 'prepared', record, attempt, near, far, firstFrame, letter,
    slot: slot.index, route, binding: binding.event, learned: binding.index, lastFrame, forwarded, sent: end.index } as const);
}

type Trial = Extract<ReturnType<typeof preparePostern>, { outcome: 'prepared' }>;

export interface EnvelopePrediction {
  readonly arrivingDestinationMac: string;
  readonly departingDestinationMac: string;
  readonly departingSourceMac: string;
  readonly sourceIp: string;
  readonly destinationIp: string;
  readonly ttl: number;
}

/** The two actual envelopes and the forwarded header are the only grading source. */
export function comparePostern(trial: Trial, prediction: EnvelopePrediction) {
  const { firstFrame, lastFrame, forwarded: { header } } = trial;
  const differences: (keyof EnvelopePrediction)[] = [];
  const mac = (key: 'arrivingDestinationMac' | 'departingDestinationMac' | 'departingSourceMac', expected: string) => {
    if (parseMacAddress(prediction[key], key === 'departingSourceMac' ? 'source' : 'destination').canonical !== expected) {
      differences.push(key);
    }
  };
  mac('arrivingDestinationMac', firstFrame.dst);
  mac('departingDestinationMac', lastFrame.dst);
  mac('departingSourceMac', lastFrame.src);
  if (prediction.sourceIp !== header.source) differences.push('sourceIp');
  if (prediction.destinationIp !== header.destination) differences.push('destinationIp');
  if (prediction.ttl !== header.ttl) differences.push('ttl');
  return Object.freeze(differences);
}

type Phase = 'waiting' | 'inspected' | 'opened' | 'refused' | 'resolved' | 'failed' | 'proven';
export interface Counter {
  readonly trial: Trial;
  readonly phase: Phase;
  readonly maxIndex: number | null;
  readonly errors: readonly (keyof EnvelopePrediction | 'sender' | 'gateway' | 'nextHop')[];
}

export function beginCounter(trial: Trial): Counter {
  return Object.freeze({ trial, phase: 'waiting', maxIndex: null, errors: Object.freeze([]) });
}

type Action = { type: 'look' } | { type: 'hand-over'; sender: string; gateway: string }
  | { type: 'ask-remote' } | { type: 'resolve'; nextHop: string }
  | { type: 'dispatch'; prediction: EnvelopePrediction };

/** Repeated, stale and out-of-order actions convey no new evidence. */
export function advanceCounter(state: Counter, action: Action): Counter {
  const { phase, trial } = state;
  const update = (next: Phase, maxIndex: number | null, errors: Counter['errors'] = []): Counter =>
    Object.freeze({ trial, phase: next, maxIndex, errors: Object.freeze(errors) });
  switch (action.type) {
    case 'look':
      if (phase === 'waiting') return update('inspected', null);
      break;
    case 'hand-over':
      if (phase !== 'inspected') break;
      if (action.sender !== trial.letter.header.source) return update('failed', null, ['sender']);
      if (action.gateway !== trial.near.address) return update('failed', null, ['gateway']);
      return update('opened', trial.slot);
    case 'ask-remote':
      if (phase === 'opened') return update('refused', trial.slot);
      break;
    case 'resolve':
      if (phase !== 'refused') break;
      if (action.nextHop !== trial.route.immediate) return update('failed', trial.slot, ['nextHop']);
      return update('resolved', trial.learned);
    case 'dispatch':
      if (phase !== 'resolved') break;
      const differences = comparePostern(trial, action.prediction);
      return update(differences.length ? 'failed' : 'proven', trial.sent, differences);
  }
  return state;
}
