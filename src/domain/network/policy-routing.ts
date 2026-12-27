// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv4Address } from './ipv4.ts';
import {
  bestRoute, packetLeg, prefix, sourceRefusal, type PolicyDesk, type PolicyPacket, type PolicyRoute,
} from './policy-packet.ts';
import { check, keys, list, same, type Fields, type PolicyTrace } from './policy-trial.ts';

const river = { prefix: '10.8.1.0/24', link: 'River', source: 'static', via: '198.51.100.2' };
const reverseFib = {
  same: [river],
  asymmetric: [river, { prefix: '10.8.1.7/32', link: 'Hill', source: 'static', via: '198.51.100.6' }],
  default: [{ ...river, prefix: '0.0.0.0/0' }],
  absent: [],
} satisfies Record<string, PolicyRoute[]>;

type Sample = keyof typeof reverseFib;
type Comparison = readonly [strict: boolean, loose: boolean];
export type ReversePredictions = Partial<Record<Sample, Comparison>>;
export type CompareAction = { type: 'compare'; strictThenLoose: ReversePredictions };

export function checkComparisons<S extends Sample>(samples: readonly S[], predictions: unknown):
  asserts predictions is Record<S, Comparison> {
  check(keys(predictions, ...samples), 'strictThenLoose');
  for (const sample of samples) {
    const pair = predictions[sample];
    check(list(pair, 2, 2) && pair.every(v => typeof v === 'boolean'), 'strictThenLoose');
  }
}

/** Quill and the combined Ministry exercise both use these source-only trials. */
export function compareSources(trace: PolicyTrace, samples: unknown, predictions: unknown) {
  check(list(samples, 4, 1) && samples.every((s): s is Sample => typeof s === 'string' && Object.hasOwn(reverseFib, s))
    && new Set(samples).size === samples.length, 'samples');
  checkComparisons(samples, predictions);
  const results: ReversePredictions = {};
  let reason: string | null = null;
  const vrf = 'RED', ingress = 'River', source = '10.8.1.7';
  for (const sample of samples) {
    const prediction = predictions[sample];
    const best = bestRoute(vrf, reverseFib[sample], source);
    function test(mode: 'strict' | 'loose') {
      const reason = sourceRefusal(best, ingress, mode);
      trace.add('source.checked', { sample, vrf, router: 'Quill', ingress, source, mode, best, passed: reason === null, reason });
      return reason === null;
    }
    const pair: Comparison = [test('strict'), test('loose')];
    results[sample] = pair;
    if (!same(prediction, pair) && !reason) {
      if (!best) reason = prediction[1] ? 'loose-needs-route' : 'strict-needs-route';
      else if (!pair[1]) reason = 'count-default';
      else if (prediction[0] !== pair[0]) reason = pair[0] ? 'same-interface' : 'wrong-interface';
      else reason = 'loose-allows-return-route';
    }
  }
  return { results, reason };
}

const canal = '198.51.100.0/29';
const ordinary = '198.51.100.2';
const alternate = '198.51.100.3';
export type TraceAction = { type: 'trace'; nextHops: readonly (typeof ordinary | typeof alternate | null)[] };

export function checkPolicyPeer(sample: unknown) {
  check(keys(sample, 'connected', 'nextHop') && same(sample.connected, [canal]), 'pbr');
  const peer = parseIpv4Address(sample.nextHop, 'author');
  const subnet = prefix(canal);
  // The first host belongs to Polly. Check adjacency only, without claiming a cache hit.
  check(peer.outcome === 'accepted' && peer.address === sample.nextHop
    && peer.value > subnet.first + 1 && peer.value < subnet.last, 'pbr', 'not-directly-connected');
}

const polly: PolicyDesk = {
  links: {
    Lane: { vrf: 'RED', prefix: '10.1.1.0/24', mtuBytes: 1500, mac: '02:00:00:15:04:01',
      cache: { '10.1.1.10': '02:00:00:15:04:10', '10.1.1.11': '02:00:00:15:04:11' } },
    Canal: { vrf: 'RED', prefix: canal, mtuBytes: 1500, mac: '02:00:00:15:05:01',
      cache: { [ordinary]: '02:00:00:15:05:02', [alternate]: '02:00:00:15:05:03' } },
  },
  fib: { RED: [
    { prefix: '10.1.1.0/24', link: 'Lane', source: 'connected', via: null },
    { prefix: canal, link: 'Canal', source: 'connected', via: null },
    { prefix: '192.0.2.0/24', link: 'Canal', source: 'static', via: ordinary },
  ] },
  pbr: { vrf: 'RED', link: 'Lane', src: '10.1.1.10', nextHop: alternate },
};
const chosen: PolicyPacket = { src: ['10.1.1.10', 51000], dst: ['192.0.2.70', 41015],
  protocol: 'udp', id: 20, payloadHex: '513f', ttl: 64 };
const probes = { chosen, other: { ...chosen, src: ['10.1.1.11', 51000], id: 21 } } satisfies Record<string, PolicyPacket>;

export function tracePolly(trace: PolicyTrace, initial: Fields, action: TraceAction) {
  check(keys(initial, 'vrf', 'probeOrder') && initial.vrf === 'RED', 'vrf');
  const order = initial.probeOrder;
  check(list(order, 2, 1) && order.every(p => p === 'chosen' || p === 'other')
    && new Set(order).size === order.length, 'probeOrder');
  check(keys(action, 'type', 'nextHops') && list(action.nextHops, order.length, order.length)
    && action.nextHops.every(hop => hop === ordinary || hop === alternate || hop === null), 'nextHops');
  const nextHops = order.map(name => {
    const leg = packetLeg(trace, polly, name, 'Lane', probes[name]);
    check(leg, 'pbr');
    return leg.nextHop;
  });
  const miss = nextHops.findIndex((hop, i) => hop !== action.nextHops[i]);
  return trace.submit({ nextHops, changed: [] }, miss < 0 ? null
    : nextHops[miss] === alternate ? 'policy-hit' : 'policy-miss-falls-through');
}
