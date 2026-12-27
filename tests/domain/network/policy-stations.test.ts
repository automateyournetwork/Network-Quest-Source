// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareSources } from '../../../src/domain/network/policy-routing.ts';
import { PolicyTrace } from '../../../src/domain/network/policy-trial.ts';
import {
  runPolicyTrial, stepPolicyTrial, villageEntries, type LibraryPlan, type PolicyAction, type PolicyProfile, type PolicyResult,
} from '../../../src/domain/network/policy.ts';

interface Trial {
  id: string; profile: PolicyProfile; initial: Record<string, unknown>; action: PolicyAction;
  expected: PolicyResult & { alternatives: { caseId: string }[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T019/cases.json');
const { cases }: { cases: Trial[] } = JSON.parse(bytes.toString());
const stations = [...cases.slice(17, 23), ...cases.slice(33, 53), ...cases.slice(57)];
const refused = { outcome: 'authoring-error',
  events: [{ type: 'content.refused', atMs: 1, recoverable: true }],
  residual: { applied: false, changed: [], recoverable: true, inspectionAvailable: false,
    learnerFailure: false, retry: false, newProof: null, saveChanged: false } };
const fresh = { priorProof: false };
const validate = (field: string, sample: unknown) => runPolicyTrial('Check', { field, sample }, { type: 'validate' });
function expectBadAction(profile: PolicyProfile, initial: unknown, action: unknown) {
  expect(runPolicyTrial(profile, initial, action as PolicyAction)).toMatchObject(refused);
}

describe('NW15 v1 · policy stations and declaration checks', () => {
  it('uses the reviewed deck and covers the 29 cases independently of the combined proof', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('498765d4e3727c56edf081fba14f380452b10f5a43c1a165ee54bba3dc39d4c7');
    expect(cases).toHaveLength(60);
    expect(stations).toHaveLength(29);
    expect(stations.flatMap(row => row.expected.events)).toHaveLength(297);
  });

  it.each(stations)('$id · all events, counters, residual state and reciprocal alternatives', row => {
    const { profile, initial, action, expected, id } = row;
    const { alternatives, ...result } = expected;
    const before = structuredClone({ initial, action });
    const trial = runPolicyTrial(profile, initial, action);
    expect(trial).toStrictEqual(result);
    expect(trial.residual.newProof).toBeNull();
    expect(Object.isFrozen(trial.events[0])).toBe(true);
    expect(Object.isFrozen(trial.residual)).toBe(true);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(action)).toBe(false);
    for (const { caseId } of alternatives) {
      const other = stations.find(x => x.id === caseId)!;
      expect(other.expected.alternatives).toContainEqual({ caseId: id });
      expect(other.profile).toBe(profile);
      expect(runPolicyTrial(profile, other.initial, other.action).outcome).toBe('accepted');
    }
  });

  it('steps backward through each station without showing a future result or awarding O15', () => {
    for (const { profile, initial, action, expected } of stations) {
      if (expected.outcome === 'authoring-error') {
        expect(stepPolicyTrial(profile, initial, 0, action)).toMatchObject(refused);
        continue;
      }
      const observations = expected.events.slice(0, -1);
      expect(stepPolicyTrial(profile, initial, observations.length + 1, action)).toMatchObject(refused);
      for (let count = observations.length; count >= 0; count--) {
        expect(stepPolicyTrial(profile, initial, count, action)).toStrictEqual({
          outcome: 'observed', events: observations.slice(0, count),
          residual: { observedAtMs: count, finished: count === observations.length, retry: false,
            inspectionAvailable: true, newProof: null, learnerFailure: false, saveChanged: false },
        });
      }
    }
  });

  it('refuses the wrong action, extra answers and unsupported snapshots for every station', () => {
    for (const { profile, initial, action } of stations) {
      expect(runPolicyTrial(profile, { ...initial, newProof: 'spec007:O15' }, action)).toMatchObject(refused);
      expectBadAction(profile, initial, { ...action, verdict: true });
      expect(runPolicyTrial(profile, initial, { type: 'reply', predict: 'drop' })).toMatchObject(refused);
    }
  });
});

describe('Quill and Polly · asymmetric traffic and alternate paths', () => {
  it('continues the clock after each combined library trace that reaches Quill', () => {
    let checked = 0;
    for (const { initial, action, expected } of cases.slice(0, 12)) {
      const { keepTablesSeparate, importLibrary, aclOrder, testOrder, identifyReturnBy, compareReverse } =
        action as LibraryPlan & { compareReverse: unknown };
      if (!keepTablesSeparate) continue;
      const packets = runPolicyTrial('Ministry', initial,
        { type: 'trace-library', keepTablesSeparate, importLibrary, aclOrder, testOrder, identifyReturnBy });
      const trace = new PolicyTrace();
      trace.events.push(...packets.events);
      const { results, reason } = compareSources(trace, ['same', 'asymmetric'], compareReverse);
      expect(reason).toBeNull();
      expect(results).toStrictEqual(expected.residual['sourceChecks']);
      expect(trace.events.slice(packets.events.length)).toStrictEqual(expected.events.filter(e => e.type === 'source.checked'));
      checked += trace.events.length - packets.events.length;
    }
    expect(checked).toBe(44);
  });

  it('checks the longest return route under both modes in sample order, independently of answers', () => {
    const samples = ['default', 'same', 'absent', 'asymmetric'];
    const initial = { samples, ...fresh };
    const compare = (strict: boolean, loose: boolean) => runPolicyTrial('Quill', initial, {
      type: 'compare', strictThenLoose: { same: [true, true], asymmetric: [strict, loose],
        default: [false, false], absent: [false, false] },
    });
    const correct = compare(false, true);
    expect(correct.outcome).toBe('accepted');
    const evidence = correct.events.slice(0, -1);
    expect(evidence.map(e => e['sample'])).toEqual(samples.flatMap(name => [name, name]));
    expect(evidence.slice(-2)).toMatchObject([
      { best: { link: 'Hill', prefix: '10.8.1.7/32' }, mode: 'strict', passed: false },
      { best: { link: 'Hill', prefix: '10.8.1.7/32' }, mode: 'loose', passed: true },
    ]);
    for (const trial of [compare(true, true), compare(true, false), compare(false, false)]) {
      expect(trial.outcome).toBe('rejected');
      expect(trial.events.slice(0, -1)).toStrictEqual(evidence);
    }
  });

  it('traces both peers through fresh frames for every next-hop prediction pair', () => {
    const alternate = '198.51.100.3', ordinary = '198.51.100.2';
    const options = [alternate, ordinary, null] as const;
    const initial = { probeOrder: ['other', 'chosen'], vrf: 'RED' };
    for (const first of options) for (const second of options) {
      const trial = runPolicyTrial('Polly', initial, { type: 'trace', nextHops: [first, second] });
      expect(trial.events.slice(0, -1)).toStrictEqual(cases[34]!.expected.events.slice(0, -1));
      expect(trial.residual['nextHops']).toEqual([ordinary, alternate]);
      expect(trial.events.at(-1)!['reason']).toBe(first !== ordinary ? 'policy-miss-falls-through'
        : second !== alternate ? 'policy-hit' : null);
    }
  });

  it('refuses malformed sample sets, probes, answers and foreign tables', () => {
    for (const samples of [[], ['same', 'same'], ['toString'], Array(2), ['same', 'absent']]) {
      expect(runPolicyTrial('Quill', { ...fresh, samples }, {
        type: 'compare', strictThenLoose: { same: [true, true] },
      })).toMatchObject(refused);
    }
    for (const strictThenLoose of [{ same: [true] }, { same: [true, 1] }, { same: [true, true], spare: [] }, null]) {
      expectBadAction('Quill', { ...fresh, samples: ['same'] }, { type: 'compare', strictThenLoose });
    }
    for (const probeOrder of [[], ['other', 'other'], ['toString'], ['chosen', 'other'], Array(1)]) {
      expect(runPolicyTrial('Polly', { probeOrder, vrf: 'RED' }, { type: 'trace', nextHops: [null] })).toMatchObject(refused);
    }
    expect(runPolicyTrial('Polly', { probeOrder: ['chosen'], vrf: 'BLUE' },
      { type: 'trace', nextHops: [null] })).toMatchObject(refused);
    expectBadAction('Polly', { probeOrder: ['chosen'], vrf: 'RED' }, { type: 'trace', nextHops: ['198.51.100.10'] });
  });
});

describe('Passport · declared numbers, ordered entries and separate paths', () => {
  it('honors the 96-tick limit including the submission and discards oversized declarations', () => {
    const classify = (length: number) => runPolicyTrial('Passport', { identifiers: Array.from({ length }, (_, i) => i + 1) },
      { type: 'classify', ipv4AclTypes: Array.from({ length }, () => 'standard') });
    expect(classify(95)).toMatchObject({ outcome: 'accepted', residual: { observedAtMs: 96 } });
    expect(classify(96)).toMatchObject(refused);
  });

  it('keeps observed ACL hits independent of predictions and identifies the mistaken fields', () => {
    const trial = runPolicyTrial('Passport', { form: 'named' }, { type: 'compare-lists',
      permit: { standard: ['base', 'src', 'dst', 'protocol', 'sport', 'dport'], extended: ['base'] } });
    expect(trial.events.slice(0, -1)).toStrictEqual(cases[38]!.expected.events.slice(0, -1));
    expect(trial.events.at(-1)).toMatchObject({ verdict: 'rejected', reason: 'standard-source-only' });
  });

  it('classifies interiors and both gaps in display order, then validates a declaration separately', () => {
    const identifiers = [2500, 1500, 201, 150, 55, 999, 2701, 200];
    const ipv4AclTypes = ['extended', 'standard', 'outside', 'extended', 'standard', 'outside', 'outside', 'outside'] as const;
    const result = runPolicyTrial('Passport', { identifiers }, { type: 'classify', ipv4AclTypes });
    expect(result.outcome).toBe('accepted');
    expect(result.events.slice(0, -1).map(e => e['style'])).toEqual(ipv4AclTypes);
    for (const number of [100, 199, 2000, 2500, 2699]) expect(validate('extendedNumber', number).outcome).toBe('observed');
    for (const number of [0, 1, 99, 200, 1299, 1300, 1999, 2700, 100.5, '100', Infinity]) {
      expect(validate('extendedNumber', number)).toMatchObject(refused);
    }
  });

  it('accepts edits by sequence regardless of array order and leaves earlier snapshots intact', () => {
    const edit = (deleteSeq: number | null, reinsertAt: number | null, predict: 'deny' | 'permit') =>
      runPolicyTrial('Revise', fresh, { type: 'edit', start: 100, increment: 10, deleteSeq, reinsertAt, predict });
    for (const [remove, insert] of [[100, 111], [110, 99]] as const) {
      const trial = edit(remove, insert, 'permit');
      expect(trial.outcome).toBe('accepted');
      expect(trial.events.filter(e => e.type === 'acl.checked').map(e => e['verdict'])).toEqual(['deny', 'deny', 'permit']);
      expect(trial.events[0]!['rows']).toStrictEqual(villageEntries(false));
      expect(edit(remove, insert, 'deny').outcome).toBe('rejected');
    }
    expect(edit(null, null, 'deny').outcome).toBe('accepted');
    expect(edit(110, 105, 'deny').outcome).toBe('accepted');
    for (const [remove, insert] of [[110, 100], [null, 90], [110, null], [90, 110], [100, 0], [110, 1.5]] as const) {
      expect(edit(remove, insert, 'permit')).toMatchObject(refused);
    }
    expect(validate('entries', villageEntries(false).reverse()).outcome).toBe('observed');
    expect(validate('entries', villageEntries(true)).outcome).toBe('observed');
  });

  it('retains the separate consequences when both placements are wrong', () => {
    const result = runPolicyTrial('Place', { options: ['Gate', 'Library'] },
      { type: 'place', standard: 'Gate', extended: 'Library' });
    expect(result).toMatchObject({ outcome: 'rejected', residual: { archiveReachable: [false, true], retry: true } });
    expect(result.events.slice(0, 2)).toStrictEqual(cases[51]!.expected.events.slice(0, 2));
    expect(result.events.slice(2, 4)).toStrictEqual(cases[52]!.expected.events.slice(2, 4));
  });

  it('rejects damaged lists and stations without showing a partial result', () => {
    const [deny, permit] = villageEntries(false);
    for (const entries of [[], [deny], [null, permit], [deny, { ...permit, seq: -1 }],
      [deny, { ...permit, match: {} }], [deny, { ...permit, verdict: 'drop' }], Array(2)]) {
      expect(validate('entries', entries)).toMatchObject(refused);
    }
    const permitBoth = { standard: ['base'], extended: ['base'] };
    for (const permit of [null, { standard: ['base'] }, { ...permitBoth, standard: ['src', 'src'] },
      { ...permitBoth, extended: ['invented'] }, { ...permitBoth, extended: Array(1) }]) {
      expectBadAction('Passport', { form: 'low' }, { type: 'compare-lists', permit });
    }
    for (const form of ['toString', 'numbered', 100, null]) {
      expect(runPolicyTrial('Passport', { form }, cases[38]!.action)).toMatchObject(refused);
    }
    for (const identifiers of [[], [100, 101], [-1], [100.1], ['100'], Array(1), [NaN], [Infinity]]) {
      expect(runPolicyTrial('Passport', { identifiers }, { type: 'classify', ipv4AclTypes: ['extended'] })).toMatchObject(refused);
    }
    expect(runPolicyTrial('Place', { options: ['Gate', 'Archive'] }, cases[50]!.action)).toMatchObject(refused);
  });

  it('checks the Canal peer against the declared link, including the /29 boundary', () => {
    const peer = (nextHop: unknown, connected = ['198.51.100.0/29']) => validate('pbr', { connected, nextHop });
    for (const octet of [2, 3, 6]) expect(peer('198.51.100.' + octet).outcome).toBe('observed');
    for (const octet of [0, 1, 7, 8, 10]) expect(peer('198.51.100.' + octet)).toMatchObject(refused);
    for (const connected of [[], ['0.0.0.0/0'], ['198.51.100.1/29'], ['198.51.100.0/29', '0.0.0.0/0']]) {
      expect(peer('198.51.100.3', connected)).toMatchObject(refused);
    }
    expect(peer(null)).toMatchObject(refused);
  });
});
