// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ministryStart, runPolicyTrial, stepPolicyTrial,
  type LibraryPlan, type PolicyAction, type PolicyProfile, type PolicyResult,
} from '../../../src/domain/network/policy.ts';

const bytes = readFileSync('tests/fixtures/spec007/T019/cases.json');
interface Trial {
  id: string; profile: PolicyProfile; initial: Record<string, unknown>; action: PolicyAction;
  expected: PolicyResult & { alternatives: { caseId: string }[] };
}
const { cases }: { cases: Trial[] } = JSON.parse(bytes.toString());
const probes = [...cases.slice(12, 17), ...cases.slice(53, 57)];
const combined = cases.slice(0, 12);
const refused = { outcome: 'authoring-error',
  events: [{ type: 'content.refused', recoverable: true, atMs: 1 }],
  residual: { applied: false, changed: [], retry: false, inspectionAvailable: false,
    learnerFailure: false, newProof: null, saveChanged: false } };
const observation = { outcome: 'observed',
  residual: { learnerFailure: false, retry: false, newProof: null, saveChanged: false, inspectionAvailable: true } };
const plan: LibraryPlan = {
  type: 'trace-library', keepTablesSeparate: true, importLibrary: ['RED', 'BLUE'],
  aclOrder: 'permit-first', testOrder: ['RED', 'BLUE'],
  identifyReturnBy: ['protocol', 'insideGlobal', 'outsideGlobal'],
};
const launch = ministryStart('Link-State');
const run = (options: Partial<LibraryPlan>) => runPolicyTrial('Ministry', launch, { ...plan, ...options });

describe('NW15 v1 · T019 translation, live cards and declaration checks', () => {
  it('uses the immutable 60-case deck and compares the packet part of each combined exercise', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('498765d4e3727c56edf081fba14f380452b10f5a43c1a165ee54bba3dc39d4c7');
    expect(cases).toHaveLength(60);
    expect(probes.flatMap(x => x.expected.events)).toHaveLength(32);
    expect(probes).toHaveLength(9);
    expect(combined.map(x => x.initial)).toContainEqual(launch);
    expect(combined.map(x => x.initial)).toContainEqual(ministryStart('DUAL', 'numbered'));
  });

  it.each(probes)('$id · entire result', ({ profile, initial, action, expected }) => {
    const { alternatives, ...result } = expected;
    expect(alternatives).toEqual([]);
    expect(runPolicyTrial(profile, initial, action)).toStrictEqual(result);
  });

  it.each(combined)('$id · exact observations and tables through the packet exercise', ({ initial, action, expected }) => {
    const { keepTablesSeparate, importLibrary, aclOrder, testOrder, identifyReturnBy } = action as LibraryPlan;
    const result = runPolicyTrial('Ministry', initial,
      { type: 'trace-library', keepTablesSeparate, importLibrary, aclOrder, testOrder, identifyReturnBy });
    const stop = expected.events.findIndex(e => e.type === 'source.checked' || e.type === 'submission.checked');
    expect(stop).toBeGreaterThan(0);
    expect(result).toMatchObject(observation);
    expect(result.events).toStrictEqual(expected.events.slice(0, stop));
    const { fib, separate, ingress, ingressNames, ingressHits, otherHits, implicitMisses, live, delivered, accord } =
      expected.residual as Record<string, unknown>;
    expect(result.residual).toStrictEqual({ fib, separate, ingress, ingressNames, ingressHits, otherHits,
      implicitMisses, live, delivered, accord, observedAtMs: stop, ...observation.residual });
    expect(Object.isFrozen(result.residual['fib'])).toBe(true);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(testOrder)).toBe(false);
  });

  it('rewinds every packet step, keeping future cards, hits, delivery and assessment hidden', () => {
    const actions = [...probes, { profile: 'Ministry' as const, initial: launch, action: plan }];
    for (const { profile, initial, action } of actions) {
      const result = runPolicyTrial(profile, initial, action);
      if (result.outcome === 'authoring-error') {
        expect(stepPolicyTrial(profile, initial, 0, action)).toStrictEqual(result);
        continue;
      }
      const trace = result.events.filter(e => e.type !== 'submission.checked');
      for (let count = trace.length; count >= 0; count--) {
        const step = stepPolicyTrial(profile, initial, count, action);
        expect(step).toStrictEqual({ outcome: 'observed', events: trace.slice(0, count),
          residual: { ...observation.residual, observedAtMs: count, finished: count === trace.length } });
      }
      for (const bad of [-1, 1.1, NaN, trace.length + 1]) {
        expect(stepPolicyTrial(profile, initial, bad, action)).toMatchObject(refused);
      }
    }
  });
});

describe('Ministry · one shared route, two different tables', () => {
  it('isolates state across both accords, both ACL forms and every subset of leaked host routes', () => {
    const orders = [['RED', 'BLUE'], ['BLUE', 'RED']] as const;
    const subsets = [[], ['RED'], ['BLUE'], ...orders] as const;
    let trials = 0;
    for (const accord of ['Link-State', 'DUAL'] as const) for (const form of ['named', 'numbered'] as const) {
      for (const testOrder of orders) for (const importLibrary of subsets) {
        for (const aclOrder of ['permit-first', 'deny-first'] as const) for (const keepTablesSeparate of [true, false]) {
          const trace = runPolicyTrial('Ministry', ministryStart(accord, form),
            { ...plan, testOrder, importLibrary, aclOrder, keepTablesSeparate });
          const reached = keepTablesSeparate && aclOrder === 'permit-first'
            ? testOrder.filter(v => (importLibrary as readonly string[]).includes(v)) : [];
          expect(trace).toMatchObject(observation);
          expect(trace.residual['live']).toMatchObject(reached.map(vrf => ({ vrf })));
          expect(trace.residual['delivered']).toMatchObject(reached.map(vrf => ({
            vrf, link: vrf === 'RED' ? 'Rose' : 'Bell',
          })));
          expect(trace.events.filter(e => e.type === 'frame.sent')).toHaveLength(2 * reached.length);
          expect(trace.events.filter(e => e.type === 'card.shown')).toHaveLength(keepTablesSeparate ? 2 + reached.length : 0);
          trials++;
        }
      }
    }
    expect(trials).toBe(160);
  });

  it('can leak only into BLUE and send its reply while RED still lacks a route', () => {
    const result = run({ importLibrary: ['BLUE'], testOrder: ['BLUE', 'RED'] });
    expect(result.residual).toMatchObject({ delivered: [{ vrf: 'BLUE', link: 'Bell' }],
      live: [{ vrf: 'BLUE', insideGlobal: ['203.0.113.21', 1024] }],
      otherHits: { StacksOut: [0, 1], RoseOut: [0], BellOut: [1] } });
    expect(result.events.filter(e => e.type === 'route.drop')).toMatchObject([
      { step: 7, vrf: 'RED', reason: 'missing-library-route' },
    ]);
    expect(run({ importLibrary: [] }).residual).toMatchObject({ delivered: [], live: [] });
    expect(run({}).residual['delivered']).toHaveLength(2);
  });

  it('keeps the two replies distinct when the table order changes, and reads only the requested VRF', () => {
    const result = run({ testOrder: ['BLUE', 'RED'] });
    const liveSnapshot = result.residual['live'];
    const initial = { snapshot: 'post-request', liveSnapshot, priorProof: false };
    const inspect = { type: 'inspect', command: 'show ip nat translations', vrf: 'RED' } as const;
    expect(runPolicyTrial('Ministry', initial, inspect).events).toMatchObject([
      { vrf: 'RED', rows: [{ vrf: 'RED', insideGlobal: ['203.0.113.20', 1024] }] },
    ]);
    const probe = probes[2]!;
    const read = runPolicyTrial('Ministry', { ...probe.initial, liveSnapshot }, probe.action);
    expect(read.events).toStrictEqual(probe.expected.events);
    expect(read.residual['liveSnapshot']).toStrictEqual(liveSnapshot);
  });

  it('grades each one-port error independently of the predicted outcome', () => {
    const global = probes[2]!, service = probes[3]!;
    for (const [trial, reason] of [[global, 'global-port-mismatch'], [service, 'service-port-mismatch']] as const) {
      const miss = runPolicyTrial('Ministry', trial.initial, { type: 'reply', predict: 'deliver' });
      const hit = runPolicyTrial('Ministry', trial.initial, { type: 'reply', predict: 'drop' });
      expect(miss.events.slice(0, -1)).toStrictEqual(hit.events.slice(0, -1));
      expect(miss.events.at(-1)).toMatchObject({ verdict: 'rejected', reason });
      expect(hit).toMatchObject({ outcome: 'accepted', residual: { newProof: null, delivered: [] } });
    }
  });

  it('restores both ports and replays each positive reply from the reversed live table', () => {
    const snapshot = { ...probes[2]!.initial, liveSnapshot: run({ testOrder: ['BLUE', 'RED'] }).residual['live'] };
    for (const vrf of ['RED', 'BLUE']) {
      const events = combined[0]!.expected.events.filter(e => e['leg'] === vrf + '-reply');
      const initial = { ...snapshot, arriving: events[3]!['packet'] };
      const result = runPolicyTrial('Ministry', initial, { type: 'reply', predict: 'deliver' });
      expect(result.events.slice(0, -1)).toStrictEqual(events.map((e, i) => ({ ...e, atMs: i + 1 })));
      expect(result).toMatchObject({ outcome: 'accepted', residual: { delivered: [
        { vrf, link: vrf === 'RED' ? 'Rose' : 'Bell', dst: ['10.1.1.10', 51000] },
      ], newProof: null, stacksInHits: 1 } });
      expect(runPolicyTrial('Ministry', initial, { type: 'reply', predict: 'drop' }).outcome).toBe('rejected');
    }
  });

  it('accepts adjacent half-blocks, refuses overlap in either order and keeps the exercise in its paper ranges', () => {
    const connected = (prefix: string, link: string) => ({ prefix, link, source: 'connected', via: null });
    const validate = (a: string, b: string) => runPolicyTrial('Check', {
      field: 'connected', vrf: 'BLUE', sample: [connected(a, 'Rose'), connected(b, 'Bell')],
    }, { type: 'validate' });
    expect(validate('10.1.1.0/25', '10.1.1.128/25')).toMatchObject(observation);
    expect(validate('10.1.1.128/25', '10.1.1.0/24')).toMatchObject({ ...refused, reason: 'overlap-within-BLUE' });
    expect(validate('10.1.1.0/25', '224.0.0.0/24')).toMatchObject(refused);
    expect(validate('10.1.1.0/25', '10.1.1.129/25')).toMatchObject(refused);
  });

  it('evaluates the output filter on the new tuple and retains the row even when the packet is denied', () => {
    const check = (global: boolean) => runPolicyTrial('Exit', probes[4]!.initial, {
      type: 'predict-egress', predicted: 'deny', basedOn: global ? ['203.0.113.20', 1024] : ['10.1.1.10', 51000],
    });
    expect(check(true)).toMatchObject({ outcome: 'accepted',
      residual: { sent: [], live: [{ vrf: 'RED' }], newProof: null } });
    expect(check(false).outcome).toBe('rejected');
    expect(check(true).events.slice(0, -1)).toStrictEqual(probes[4]!.expected.events.slice(0, -1));
  });

  it('rejects unsupported bindings, snapshots, declarations and actions without a learner verdict', () => {
    const sample = probes[2]!;
    const rows = sample.initial['liveSnapshot'] as Record<string, unknown>[];
    const arriving = sample.initial['arriving'] as Record<string, unknown>;
    for (const edit of [
      { liveSnapshot: [] }, { liveSnapshot: rows.slice(1) }, { liveSnapshot: rows.concat(rows) },
      { liveSnapshot: [rows[0], rows[0]] }, { liveSnapshot: [rows[0], { ...rows[1], protocol: 'tcp' }] },
      { liveSnapshot: [rows[0], { ...rows[1], outsideLocal: ['192.0.2.51', 41015] }] },
      { liveSnapshot: [rows[0], { ...rows[1], vrf: 'RED' }] }, { liveSnapshot: Array(2) },
      { arriving: { ...arriving, ttl: 0 } }, { arriving: { ...arriving, dst: ['203.0.113.20', 65536] } },
      { arriving: { ...arriving, protocol: 'tcp' } }, { arriving: { ...arriving, src: ['192.0.2.49', 41015] } },
      { snapshot: 'launch' }, { stacksInHits: 1 }, { priorProof: true }, { invented: 1 },
    ]) expect(runPolicyTrial('Ministry', { ...sample.initial, ...edit }, sample.action)).toMatchObject(refused);
    for (const action of [null, { type: 'reply' }, { ...plan, testOrder: ['RED', 'RED'] },
      { ...plan, importLibrary: ['RED', 'RED'] }, { ...plan, importLibrary: ['SHARED'] },
      { ...plan, vrf: 'RED' }, { ...plan, identifyReturnBy: [] }, { ...plan, testOrder: Array(2) },
    ]) expect(runPolicyTrial('Ministry', launch, action as PolicyAction)).toMatchObject(refused);
    for (const initial of [undefined, { ...launch, separate: false }, { ...launch, accord: null },
      { ...launch, form: 'toString' }]) expect(runPolicyTrial('Ministry', initial, plan)).toMatchObject(refused);
    expect(runPolicyTrial('Check', { field: 'connected', vrf: 'RED', sample: [null, null] },
      { type: 'validate' })).toMatchObject(refused);
    expect(runPolicyTrial('Check', { field: 'lookup', sample: { family: 'ipv4', vrf: 'SHARED', destination: '192.0.2.50' } },
      { type: 'validate' })).toMatchObject(observation);
  });
});
