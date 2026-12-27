// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { IncidentPlan } from './incident.ts';
import { keys, list, record } from './nat64-model.ts';
import type { RibFamily } from './rib.ts';

// NW24 v1. One isolated Atlas capture per attempt. Probe ports, time and
// the one-error allowance belong to this authored exercise only.
export type TraceStyle = 'echo' | 'udp';
export type TraceConfiguration = 'clear' | 'filtered' | 'limited' | 'drop';
export type WireSample = 'oversize' | 'fits' | 'one-over' | 'no-route';
export type LetterConfiguration = 'full' | 'source' | 'missing';
export interface TracePlan {
  readonly incident: IncidentPlan;
  readonly family: RibFamily;
  readonly style: TraceStyle;
  readonly configuration?: TraceConfiguration;
  readonly observers?: 'full' | 'source';
}

export type Finding = Readonly<{
  destinationAnswered: boolean;
  hopTwo: 'time-exceeded' | 'insufficient-evidence' | 'confirmed-probe-drop';
  ending: 'echo-reply' | 'port-unreachable' | 'none';
}>;
export type LetterObservation = Readonly<{
  forward: boolean;
  replyAtSource: boolean;
  observedReverseRouters: readonly string[] | null;
}>;
export type TraceAction =
  | { readonly type: 'inspect-trace' | 'inspect-wire' }
  | { readonly type: 'predict-trace'; readonly answer: Omit<Finding, 'hopTwo'> & { readonly hopTwo: Finding['hopTwo'] | 'down' } }
  | { readonly type: 'verify-letter'; readonly answer: LetterObservation };

export const waitMs = 12;
export function endpoint(family: RibFamily) {
  if (family === 'ipv4') return { source: '192.0.2.31', destination: '198.51.100.7', version: 'v4' } as const;
  if (family === 'ipv6') return { source: '2001:db8:1::31', destination: '2001:db8:24::7', version: 'v6' } as const;
  // Keep a malformed start unidentifiable so readStart can refuse it.
  return { source: '', destination: '', version: '' } as const;
}

export function traceStart(family: RibFamily, style: TraceStyle, configuration: TraceConfiguration = 'clear') {
  const { version, source, destination } = endpoint(family);
  const v4 = family === 'ipv4';
  const controls = configuration === 'filtered' ? [{ node: 'R', rule: 'quiet-ridge.time-exceeded', ingress: 'RL',
    action: 'discard', fromIp: '203.0.113.5', toIp: source, typeCode: [11,0] }]
    : configuration === 'limited' ? [{ node: 'L', errorBudget: 0, refillMs: 60, typeCode: [3,0] }]
    : configuration === 'drop' ? [{ node: 'L', ingress: 'LG', rule: 'closed-pass', action: 'discard',
      fromIp: source, toIp: destination, protocol: 17, errorFeedback: false }] : [];
  return { attempt: 1, configuration, observer: 'M', style,
    probes: [1,2,3].map(limit => ({ ms: (limit - 1) * 20, limit, packet: [version, style, limit].join('.') })),
    criterion: { fromIp: destination, typeCode: style === 'echo' ? [v4 ? 0 : 129,0] : v4 ? [3,3] : [1,4],
      correlation: style === 'echo' ? 'identifier, sequence and data' : 'quoted addresses, protocol and ports' },
    deadlinePerProbeMs: waitMs, stopAfter: 3, controls } as const;
}

export function letterStart(family: RibFamily, configuration: LetterConfiguration = 'full') {
  const sent = endpoint(family).version + '.letter';
  const controls = configuration === 'missing' ? [{ node: 'L', direction: 'toMessenger', route: 'withdrawn-summary',
    fallback: null, observationWindow: 'source and destination send only' }] : [];
  return { attempt: 1, configuration, sent, replyRecord: sent + '.reply', deadlineMs: waitMs,
    reverseObservers: configuration === 'full' ? ['L','R','G'] : [], controls } as const;
}

export function wireStart(family: RibFamily, sample: WireSample) {
  return { ingress: 'GM', egress: 'GL', linkMtuBytes: family === 'ipv4' ? 1476 : 1280,
    packet: endpoint(family).version + '.' + sample, routePresent: sample !== 'no-route',
    stopAt: 'first-egress-or-source-error', quote: 'ingress datagram prefix', eligibleError: true, attempt: 1 } as const;
}

export type TraceStart = ReturnType<typeof traceStart>;
export type LetterStart = ReturnType<typeof letterStart>;
export type WireStart = ReturnType<typeof wireStart>;

// Compare only the bounded, plain data in the authored shape. Object field
// order is immaterial. Order of probes and of witnessed hops is material.
export function same(input: unknown, model: unknown): boolean {
  if (Array.isArray(model)) return list(input, model.length) && input.length === model.length &&
    model.every((value, index) => same(input[index], value));
  if (!record(model)) return input === model;
  return keys(input, ...Object.keys(model)) && Object.entries(model).every(([key, value]) => same(input[key], value));
}

const families = ['ipv4','ipv6'] as const;
const styles = ['echo','udp'] as const;
const samples = ['oversize','fits','one-over','no-route'] as const;
const configurations = ['clear','filtered','limited','drop'] as const;

export function supported(family: RibFamily, style: TraceStyle, mode: TraceConfiguration) {
  if (!families.includes(family) || !styles.includes(style)) return false;
  if (mode === 'clear') return true;
  if (mode === 'limited') return family === 'ipv6' && style === 'echo';
  return (mode === 'filtered' || mode === 'drop') && family === 'ipv4' && style === 'udp';
}

export function validPlan(plan: TracePlan) {
  if (!record(plan) || !keys(plan, 'incident', 'family', 'style',
    ...Object.hasOwn(plan, 'configuration') ? ['configuration'] : [],
    ...Object.hasOwn(plan, 'observers') ? ['observers'] : [])) return false;
  return supported(plan.family, plan.style, 'configuration' in plan ? plan.configuration : 'clear') &&
    (!('observers' in plan) || plan.observers === 'full' || plan.observers === 'source');
}

export function readStart(initial: unknown) {
  // Reject conflicting observation identities before considering a learner
  // answer. No external observer log can stand in for a new measurement.
  if (keys(initial, 'observations') && list(initial.observations, 12)) {
    const seen = new Set<string>();
    for (const row of initial.observations) {
      if (!keys(row, 'id','ms','packet','observer') || typeof row.id !== 'string' || seen.has(row.id)) {
        return 'inconsistent-observer';
      }
      seen.add(row.id);
    }
  }
  if (keys(initial, 'probe') && keys(initial.probe, 'family','style','criterion')) {
    const { family, criterion } = initial.probe;
    if (family !== 'ipv4' && family !== 'ipv6') return 'missing-probe-family';
    if (!criterion) return 'missing-endpoint-criterion';
  }
  if (!record(initial)) return 'invalid-diagnostic';
  if ('style' in initial && !('criterion' in initial && initial.criterion)) return 'missing-endpoint-criterion';
  if ('criterion' in initial && keys(initial.criterion, 'fromIp','typeCode','correlation') && !initial.criterion.fromIp) {
    return 'missing-probe-family';
  }
  for (const family of families) {
    if ('probes' in initial) {
      for (const style of styles) for (const mode of configurations) {
        if (!supported(family, style, mode)) continue;
        const start = traceStart(family, style, mode);
        if (same(initial, start)) return { type: 'trace', family, start } as const;
      }
    } else if ('sent' in initial) {
      for (const mode of ['full','source','missing'] as const) {
        if (family === 'ipv6' && mode === 'missing') continue;
        const start = letterStart(family, mode);
        if (same(initial, start)) return { type: 'letter', family, start } as const;
      }
    } else if ('packet' in initial) {
      for (const sample of samples) {
        const start = wireStart(family, sample);
        if (same(initial, start)) return { type: 'wire', family, start, sample } as const;
      }
    }
  }
  return 'invalid-diagnostic';
}

export function validAction(action: unknown): action is TraceAction {
  if (keys(action, 'type')) return action.type === 'inspect-trace' || action.type === 'inspect-wire';
  if (!keys(action, 'type','answer')) return false;
  const a = action.answer;
  if (action.type === 'predict-trace' && keys(a, 'destinationAnswered','hopTwo','ending')) {
    return typeof a.destinationAnswered === 'boolean' && typeof a.hopTwo === 'string' && typeof a.ending === 'string' &&
      ['time-exceeded','insufficient-evidence','confirmed-probe-drop','down'].includes(a.hopTwo) &&
      ['echo-reply','port-unreachable','none'].includes(a.ending);
  }
  if (action.type !== 'verify-letter' || !keys(a, 'forward','replyAtSource','observedReverseRouters')) return false;
  const hops = a.observedReverseRouters;
  return typeof a.forward === 'boolean' && typeof a.replyAtSource === 'boolean' &&
    (hops === null || list(hops, 5) && hops.every(value => typeof value === 'string'));
}
