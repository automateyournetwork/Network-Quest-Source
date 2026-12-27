// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inspectNetworkFrame } from '../../../src/domain/network/frame.ts';
import {
  expressDestination, expressEgress, expressLfib, labelBlocks, nullLegendStart, runLabelTrial, runMplsTrial,
  shimStart, sidStart, traceExpressLabels, type LabelAction, type LabelProfile, type LabelResult,
} from '../../../src/domain/network/mpls.ts';

interface Trial {
  id: string; model: string; version: number; profile: LabelProfile; initial: object; action: LabelAction;
  expected: LabelResult & { alternatives: { bytesHex?: string; constraint?: string }[] };
}
interface Crossing {
  id: string; action: { order: ('RED' | 'BLUE')[] }; expected: Pick<LabelResult, 'events'>;
}
const bytes = readFileSync('tests/fixtures/spec007/T021/cases.json');
const { profiles, cases } = JSON.parse(bytes.toString());
const stations: Trial[] = cases.filter((c: Trial) => c.model === 'NW18' && ['shim', 'sid'].includes(c.profile));
const crossings: Crossing[] = cases.filter((c: Crossing) => c.id.startsWith('NW18.express.') &&
  c.expected.events.some(e => e.type === 'vpn.lookup'));
const methods = ['LDP', 'RSVP-TE', 'SR-MPLS'] as const;
const valid = { type: 'validate' } as const;

function refuse(profile: LabelProfile, initial: unknown, action: unknown = valid) {
  const trial = runMplsTrial(profile, initial, action as LabelAction);
  expect(trial.outcome).toBe('authoring-error');
  expect(trial.events).toStrictEqual([{ type: 'fixture.refused', field: expect.any(String), reason: trial.reason }]);
  expect(trial.residual).toStrictEqual({ learnerFailure: false, recovery: 'correct-fixture', stateChanged: false,
    objectiveProof: null, saveChanged: false, retry: false });
}

describe('NW18 v1 · transport label, implicit null and SID stations', () => {
  it('pins the independent deck, both blocks and the same per-router labels used by the forwarding cards', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('820e33262c026703b65e157d57ccd9c798cf9ccb14767afd5f99387c35645cdb');
    expect(stations.filter(c => c.profile === 'shim')).toHaveLength(10);
    expect(stations.filter(c => c.profile === 'sid')).toHaveLength(6);
    expect(stations.flatMap(c => c.expected.events)).toHaveLength(32);
    expect(crossings).toHaveLength(6);
    expect(expressLfib).toStrictEqual(profiles.express.tables.lfib);
    expect(expressEgress).toBe(profiles.express.topology.egress);
    expect(expressDestination).toBe(profiles.express.packet.dst);
    expect(labelBlocks).toStrictEqual(profiles.sid.tables);
    expect(Object.isFrozen(expressLfib.E[0]) && Object.isFrozen(labelBlocks.Ridge)).toBe(true);
    for (const [profile, start] of [['shim', shimStart()], ['shim', nullLegendStart()], ['sid', sidStart()]] as const) {
      expect(stations.filter(c => c.profile === profile).map(c => c.initial)).toContainEqual(start);
      expect(runMplsTrial(profile, start, valid)).toStrictEqual({ outcome: 'observed', events: [{ type: 'fixture.valid' }],
        residual: { stateChanged: false, objectiveProof: null, saveChanged: false, retry: false } });
    }
  });

  it.each(stations)('$id', ({ profile, version, initial, action, expected }) => {
    expect(version).toBe(1);
    const before = structuredClone({ initial, action });
    const { alternatives, ...observations } = expected;
    const trial = runLabelTrial(profile, initial, action);
    expect(trial).toStrictEqual(observations);
    expect(runMplsTrial(profile, initial, action)).toStrictEqual(trial);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(trial.events[0]) && Object.isFrozen(trial.residual)).toBe(true);
    for (const alternative of alternatives) {
      if (alternative.bytesHex) {
        expect(runMplsTrial(profile, initial, { type: 'predict', bytesHex: alternative.bytesHex })).toStrictEqual(trial);
      } else {
        expect(alternative.constraint).toContain('decimal or hex');
        const label = expected.residual.outgoing!;
        for (const form of [String(label), label.toString(16), '0x' + label.toString(16)]) {
          expect(runMplsTrial(profile, initial, { type: 'predict', methods, label: form })).toStrictEqual(trial);
        }
      }
    }
  });

  it('keeps the service label, its TC and bottom bit, and propagates the decremented transport TTL', () => {
    for (const service of [401, 402]) for (let outer = 0; outer < 8; outer++) for (let tc = 0; tc < 8; tc++) {
      for (const ttl of [2, 62, 128, 255]) {
        const initial = { stack: [[240, outer, 0, ttl], [service, tc, 1, 63]] };
        const hex = (4096 * service + 512 * tc + 256 + ttl - 1).toString(16).padStart(8, '0');
        const result = runLabelTrial('shim', initial, { type: 'predict', bytesHex: hex.toUpperCase() });
        expect(result.outcome).toBe('accepted');
        expect(result.events[2]).toStrictEqual({ type: 'transport.popped', at: 'Ridge', stack: [[service, tc, 1, ttl - 1]], bytesHex: hex });
        expect(result.residual.onWire).toStrictEqual([[service, tc, 1, ttl - 1]]);
      }
    }
  });

  it('keeps the measured bytes after a miss and detaches both input tables from frozen output', () => {
    const initial = { stack: [[240, 0, 0, 62], [402, 0, 1, 63]] };
    const answer = { type: 'predict', stack: [[402, 0, 1, 61]] } as const;
    const result = runLabelTrial('shim', initial, answer);
    expect(result.outcome).toBe('accepted');
    expect(result).toStrictEqual(runMplsTrial('shim', shimStart(402), answer));
    expect(Object.isFrozen(result.residual.onWire?.[0])).toBe(true);
    for (const bytesHex of ['0019113d', '0000313D', '0019213f', '0019203d', '0019233d']) {
      expect(runMplsTrial('shim', initial, { type: 'predict', bytesHex })).toStrictEqual({
        ...result, outcome: 'rejected', residual: { ...result.residual, retry: true },
      });
    }
    initial.stack[0]![0] = 0;
    expect(Object.isFrozen(answer.stack[0])).toBe(false);
    expect(result.events[0]?.['stack']).toStrictEqual(shimStart(402).stack);
  });

  it('maps all 8,000 inclusive indices at the receiving node including numeric-only hex', () => {
    for (let index = 0; index < 8000; index++) {
      const label = 16000 + index;
      const action = { type: 'predict', methods, label: '0X' + label.toString(16) } as const;
      const result = runLabelTrial('sid', sidStart(index), action);
      expect(result.outcome).toBe('accepted');
      expect(result.residual.outgoing).toBe(label);
    }
  });

  it('checks all control assignments and all three null identifiers without changing the observation', () => {
    for (const first of methods) for (const second of methods) for (const third of methods) {
      const trial = runMplsTrial('sid', sidStart(), { type: 'predict', methods: [first, second, third], label: 16001 });
      const correct = first === 'LDP' && second === 'RSVP-TE' && third === 'SR-MPLS';
      expect(trial.outcome).toBe(correct ? 'accepted' : 'rejected');
      expect(trial.events[2]).toMatchObject({ node: 'Ridge', index: 1, base: 16000, label: 16001 });
    }
    const ids = [0, 2, 3];
    for (const ipv4Explicit of ids) for (const ipv6Explicit of ids) for (const implicit of ids) {
      for (const implicitOnWire of [false, true]) {
        const trial = runMplsTrial('shim', nullLegendStart(), { type: 'identify', ipv4Explicit, ipv6Explicit, implicit, implicitOnWire });
        const correct = ipv4Explicit === 0 && ipv6Explicit === 2 && implicit === 3 && !implicitOnWire;
        expect(trial.outcome).toBe(correct ? 'accepted' : 'rejected');
        expect(trial.residual).toMatchObject({ stateChanged: false, ipv6Proof: false, objectiveProof: null, retry: !correct });
      }
    }
  });

  it('distinguishes malformed input from a well-formed wrong prediction', () => {
    const stack = [[240, 0, 0, 62], [401, 0, 1, 63]];
    for (const row of [0, 1]) {
      for (const [column, values] of [[0, [-1, 0, 2, 3, 1 << 20]], [1, [-1, 8]], [2, [-1, 2]], [3, [0, 256]]] as const) {
        for (const value of [...values, 1.5, NaN, Infinity, null, '0']) {
          const bad: unknown[][] = structuredClone(stack);
          bad[row]![column] = value;
          refuse('shim', { stack: bad });
        }
      }
    }
    for (const input of [[], [stack[1]], [...stack, stack[1]], [[240, 0, 0, 1], stack[1]],
      [stack[0], [403, 0, 1, 63]], [stack[0], Array(4)], Array(2)]) refuse('shim', { stack: input });
    for (const bytesHex of ['1', '0000000', '000000000', 'xyz00000', '0019113d\n', null]) {
      refuse('shim', shimStart(), { type: 'predict', bytesHex });
    }
    for (const index of [-1, 8000, 8001, 1.5, NaN, '1', Infinity]) refuse('sid', { nextHop: 'Ridge', index });
    for (const label of [-1, 1.1, 1 << 20, '', '0x100000', '1e+4', ' 16001', '0X', '16001junk', Infinity]) {
      refuse('sid', sidStart(), { type: 'predict', methods, label });
    }
    refuse('sid', { index: 1, nextHop: 'Pine' });
    refuse('sid', sidStart(), { type: 'predict', methods: ['LDP', 'RSVP-TE'], label: 16001 });
    refuse('sid', sidStart(), { type: 'predict', methods: ['LDP', 'RSVP-TE', 'MPLS'], label: 16001 });
    refuse('shim', nullLegendStart(), { type: 'identify', ipv4Explicit: 0, ipv6Explicit: 2, implicit: 3, implicitOnWire: 0 });
    refuse('shim', shimStart(), { type: 'predict', stack: [[401, 0, 1, 61]], bytesHex: '0019113d' });
    refuse('shim', { ...shimStart(), proof: true });
    refuse('sid', sidStart(), { ...valid, score: 1 });
    refuse('shim', sidStart());
    refuse('sid', null);
    refuse('shim', shimStart(), null);
  });

  it('fails closed for every omitted field or array slot in successful station inputs', () => {
    let count = 0;
    for (const { profile, initial, action, expected } of stations) {
      if (expected.outcome !== 'accepted') continue;
      const trial = structuredClone({ initial, action });
      function visit(value: object) {
        for (const [key, original] of Object.entries(value)) {
          Reflect.deleteProperty(value, key);
          refuse(profile, trial.initial, trial.action);
          count++;
          Reflect.set(value, key, original);
          if (original && typeof original === 'object') visit(original);
        }
      }
      visit(trial.initial);
      visit(trial.action);
    }
    expect(count).toBe(51);
  });
});

describe('NW18 v1 · express transport after service selection', () => {
  it.each(crossings)('replays the two label paths in $id', ({ action, expected }) => {
    const lookups = expected.events.flatMap((e, i) => e.type === 'vpn.lookup' ? [i] : []);
    expect(lookups).toHaveLength(2);
    for (const [probe, village] of action.order.entries()) {
      const i = lookups[probe]!;
      const lookup = expected.events[i]!, arrival = expected.events[i + 5]!;
      const serviceLabel = profiles.express.tables.vpnv4[village].label;
      const path = traceExpressLabels(serviceLabel);
      if (path.outcome !== 'observed') throw Error(path.reason);
      expect(lookup).toMatchObject({ vrf: village, serviceLabel });
      expect(path.events).toStrictEqual(expected.events.slice(i + 1, i + 5));
      expect(path.ingress).toStrictEqual({ destination: lookup['destination'], ipTtl: lookup['ipTtl'], ipChecksum: lookup['ipChecksum'] });
      expect(path.egress).toStrictEqual({ destination: arrival['destination'], ipTtl: arrival['ipTtl'],
        ipChecksum: arrival['ipChecksum'], vrf: arrival['vrf'], port: arrival['port'] });
      expect(Object.isFrozen(path.events[0].stack[0])).toBe(true);
    }
  });

  it('admits all six link images and retains the buried datagram byte-for-byte across both label switches', () => {
    const frames = new Set<string>();
    for (const service of [401, 402]) {
      const path = traceExpressLabels(service);
      if (path.outcome !== 'observed') throw Error(path.reason);
      const [push, swap, php, pop] = path.events;
      expect([push.pushOrder, swap.inLabel, php.inLabel, pop.inLabel]).toStrictEqual([[service, 160], 160, 240, service]);
      expect([push.stack, swap.stack, php.stack, pop.stack]).toStrictEqual([
        [[160, 0, 0, 63], [service, 0, 1, 63]], [[240, 0, 0, 62], [service, 0, 1, 63]], [[service, 0, 1, 61]], [],
      ]);
      for (const [hop, event] of [push, swap, php].entries()) {
        frames.add(event.frame);
        const frame = inspectNetworkFrame(Uint8Array.from(Buffer.from(event.frame, 'hex')), { mac: profiles.express.topology.links[hop].dst });
        if (frame.outcome !== 'accepted') throw Error(frame.reason);
        expect(frame).toMatchObject({ protocol: 'mpls', etherType: '8847', paddingBytes: hop === 2 ? 12 : 8 });
        const ip = frame.payload.subarray(event.stack.length * 4);
        expect(Buffer.from(ip).toString('hex')).toBe('4500001e001240003f111da10a0909090a01010ac350c351000a00004e51');
      }
    }
    expect(frames.size).toBe(6);
  });

  it('refuses service labels outside the egress table without publishing a partial crossing', () => {
    for (const label of [-1, 0, 2, 3, 160, 240, 400, 403, 401.5, NaN, 1 << 20, '401', null]) {
      const path = traceExpressLabels(label as number);
      expect(path.outcome).toBe('authoring-error');
      expect(path).not.toHaveProperty('events');
    }
  });
});
