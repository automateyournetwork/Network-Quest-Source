// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ministryStart, ritaStart, runPolicyTrial, stepPolicyTrial,
  type PolicyAction, type PolicyProfile, type PolicyResult, type SeparationPlan,
} from '../../../src/domain/network/policy.ts';

interface Trial {
  id: string; profile: PolicyProfile; initial: Record<string, unknown>; action: PolicyAction;
  expected: PolicyResult & { alternatives: { caseId: string }[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T019/cases.json');
const { cases }: { cases: Trial[] } = JSON.parse(bytes.toString());
const remaining = [...cases.slice(0, 12), ...cases.slice(23, 33)];
const accords = [
  { accord: 'Link-State', source: 'OSPF', other: 'EIGRP', tag: 77 },
  { accord: 'DUAL', source: 'EIGRP', other: 'OSPF', tag: 88 },
] as const;
const plan: SeparationPlan = {
  type: 'separate', keepTablesSeparate: true, importLibrary: ['BLUE', 'RED'], aclOrder: 'permit-first',
  testOrder: ['BLUE', 'RED'], identifyReturnBy: ['protocol', 'insideGlobal', 'outsideGlobal'],
  compareReverse: { same: [true, true], asymmetric: [false, true] },
  redistribute: 'OSPF', setTag: 77, denyTag: 77, predictReplies: ['BLUE', 'RED'],
};
const launch = ministryStart('Link-State');
const run = (options: Partial<SeparationPlan>) => runPolicyTrial('Ministry', launch, { ...plan, ...options });

function expectRefusal(profile: PolicyProfile, initial: unknown, action: unknown) {
  const result = runPolicyTrial(profile, initial, action as PolicyAction);
  expect(result).toMatchObject({ outcome: 'authoring-error',
    events: [{ type: 'content.refused', recoverable: true, atMs: 1 }],
    residual: { applied: false, changed: [], retry: false, inspectionAvailable: false,
      newProof: null, learnerFailure: false, saveChanged: false } });
  expect(stepPolicyTrial(profile, initial, 0, action as PolicyAction)).toStrictEqual(result);
}

describe('NW15 v1 · Rita and the complete Ministry proof', () => {
  it.each(remaining)('$id · exact observations, decision and residuals', ({ profile, initial, action, expected }) => {
    const { alternatives, ...result } = expected;
    const before = structuredClone({ initial, action });
    const trial = runPolicyTrial(profile, initial, action);
    expect(trial).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(trial.residual)).toBe(true);
    expect(Object.isFrozen(trial.events.at(-2))).toBe(true);
    for (const { caseId } of alternatives) {
      const other = remaining.find(t => t.id === caseId)!;
      expect(other.initial['accord']).toBe(initial['accord']);
      expect(other.expected.residual.newProof).toBe('spec007:O15');
    }
  });

  it('matches the full frozen deck and awards only the eight village proofs', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('498765d4e3727c56edf081fba14f380452b10f5a43c1a165ee54bba3dc39d4c7');
    expect(cases).toHaveLength(60);
    expect(remaining).toHaveLength(22);
    const outcomes = { accepted: 0, rejected: 0, observed: 0, 'authoring-error': 0 };
    let proofs = 0, events = 0, links = 0;
    for (const { id, profile, initial, action, expected } of cases) {
      const { alternatives, ...result } = expected;
      const actual = runPolicyTrial(profile, initial, action);
      expect(actual, id).toStrictEqual(result);
      outcomes[actual.outcome]++;
      events += actual.events.length;
      if (actual.residual.newProof) {
        expect([profile, action.type, actual.outcome]).toEqual(['Ministry', 'separate', 'accepted']);
        proofs++;
      }
      for (const { caseId } of alternatives) {
        const other = cases.find(t => t.id === caseId)!;
        expect(other.expected.alternatives).toContainEqual({ caseId: id });
        expect(other.expected.outcome).toBe('accepted');
        links++;
      }
    }
    expect({ outcomes, proofs, events, links }).toEqual({
      outcomes: { accepted: 28, rejected: 23, observed: 2, 'authoring-error': 7 }, proofs: 8, events: 1053, links: 50,
    });
  });

  it('rewinds all 724 prefixes without revealing submission, residual tables or future observations', () => {
    let views = 0;
    for (const { profile, initial, action, expected } of remaining) {
      const visible = expected.events.slice(0, -1);
      for (let count = visible.length; count >= 0; count--) {
        const step = stepPolicyTrial(profile, initial, count, action);
        expect(step).toStrictEqual({ outcome: 'observed', events: visible.slice(0, count),
          residual: { finished: count === visible.length, observedAtMs: count, retry: false,
            newProof: null, inspectionAvailable: true, learnerFailure: false, saveChanged: false } });
        views++;
      }
      expect(stepPolicyTrial(profile, initial, expected.events.length, action).outcome).toBe('authoring-error');
    }
    expect(views).toBe(724);
  });
});

describe.each(accords)('$accord · West exports $source', ({ accord, source, other, tag }) => {
  it('stops at the East offer or denial regardless of either prediction', () => {
    expect(ritaStart(accord)).toStrictEqual({ accord, selected: source, setTag: tag, denyTag: tag });
    for (const setTag of [tag, null]) for (const denyTag of [77, 88, null] as const) {
      const snapshot = ritaStart(accord, setTag, denyTag);
      const offered = setTag === null || denyTag !== tag;
      for (const claimed of [source, other]) for (const offeredToOrigin of [false, true]) {
        const result = runPolicyTrial('Rita', snapshot, { type: 'predict-feedback', source: claimed, offeredToOrigin });
        const correct = claimed === source && offeredToOrigin === offered;
        expect(result.events).toMatchObject([
          { type: 'route.exported', source, target: other, tag: setTag },
          { type: 'route.selected-at-east', source: other, tag: setTag },
          { type: offered ? 'feedback.offered' : 'feedback.suppressed', stop: true, source: other,
            target: source, tag: setTag, denyTag, reason: setTag === null ? 'tag-missing' : offered ? 'no-tag-match' : 'tag-match' },
          { verdict: correct ? 'accepted' : 'rejected', reason: claimed !== source ? 'wrong-accord-source'
            : correct ? null : offered ? 'return-not-blocked' : 'return-blocked' },
        ]);
        expect(result.residual).toMatchObject({ accord, eastSelected: other, retainedTag: setTag,
          offerToOrigin: offered, furtherCrossings: 0, retry: !correct, newProof: null, saveChanged: false });
      }
    }
  });

  it('requires the accord and a matching return policy even with both replies and both comparisons', () => {
    const initial = ministryStart(accord, 'numbered');
    for (const setTag of [tag, null]) for (const denyTag of [77, 88, null] as const) {
      for (const redistribute of [source, other]) {
        const result = runPolicyTrial('Ministry', initial, { ...plan, redistribute, setTag, denyTag });
        const blocked = setTag === tag && denyTag === tag;
        const correct = blocked && redistribute === source;
        expect(result.events.slice(-4)).toMatchObject([
          { type: 'route.exported', source, tag: setTag }, { type: 'route.selected-at-east', source: other },
          { type: blocked ? 'feedback.suppressed' : 'feedback.offered', target: source },
          { verdict: correct ? 'accepted' : 'rejected', reason: redistribute !== source ? 'wrong-accord-source'
            : blocked ? null : 'return-not-blocked' },
        ]);
        expect(result.residual).toMatchObject({ relayRan: true, returnOffer: !blocked, accord,
          newProof: correct ? 'spec007:O15' : null, retry: !correct, learnerFailure: !correct, saveChanged: false });
      }
    }
  });
});

describe('O15 · both deliveries, explanations and predictions matter', () => {
  it('permits either import order, grades the predicted replies in test order and identifies the missing table', () => {
    for (const testOrder of [['RED', 'BLUE'], ['BLUE', 'RED']] as const) {
      for (const importLibrary of [['RED', 'BLUE'], ['BLUE', 'RED']] as const) {
        const success = run({ testOrder, importLibrary, predictReplies: testOrder });
        expect(success.residual.newProof).toBe('spec007:O15');
        const wrong = run({ testOrder, importLibrary, predictReplies: [...testOrder].reverse() });
        expect(wrong.events.slice(0, -1)).toStrictEqual(success.events.slice(0, -1));
        expect(wrong).toMatchObject({ outcome: 'rejected', residual: { newProof: null } });
      }
      const [first, second] = testOrder;
      const partial = run({ testOrder, importLibrary: [first], predictReplies: [first] });
      expect(partial.events.at(-1)).toMatchObject({ reason: second + '-missing-route', retry: true });
      expect(partial.residual).toMatchObject({ newProof: null, delivered: [{ vrf: first }] });
      expect(run({ testOrder, importLibrary: [], predictReplies: [] }).outcome).toBe('rejected');
      expect(run({ testOrder, aclOrder: 'deny-first', predictReplies: [] }).outcome).toBe('rejected');
    }
  });

  it('requires all four source predictions without letting them change the trace', () => {
    const correct = run({});
    for (let n = 0; n < 16; n++) {
      const result = run({ compareReverse: { asymmetric: [!!(n & 4), !!(n & 8)], same: [!!(n & 1), !!(n & 2)] } });
      expect(result.events.slice(0, -1)).toStrictEqual(correct.events.slice(0, -1));
      expect(result.residual['sourceChecks']).toEqual(plan.compareReverse);
      expect(result.residual.newProof).toBe(n === 11 ? 'spec007:O15' : null);
      expect(result.residual.retry).toBe(n !== 11);
    }
  });

  it('refuses malformed snapshots and actions even if a merge would stop the exercise early', () => {
    const predict = { type: 'predict-feedback', offeredToOrigin: false };
    const rita = ritaStart('Link-State');
    for (const edit of [{ selected: 'EIGRP' }, { accord: 'other' }, { setTag: 88 }, { setTag: 0 },
      { setTag: '77' }, { denyTag: 89 }, { denyTag: undefined }, { offerToOrigin: true }]) {
      expectRefusal('Rita', { ...rita, ...edit }, predict);
    }
    for (const edit of [{ offeredToOrigin: null }, { source: undefined }, { source: 'IS-IS' }, { result: true }]) {
      expectRefusal('Rita', rita, { ...predict, ...edit });
    }
    for (const keepTablesSeparate of [true, false]) for (const edit of [
      { compareReverse: null }, { compareReverse: { same: [true, true] } },
      { compareReverse: { ...plan.compareReverse, same: [1, false] } },
      { compareReverse: { ...plan.compareReverse, asymmetric: Array(2) } },
      { redistribute: 'BGP' }, { setTag: 88 }, { denyTag: -1 }, { predictReplies: ['RED', 'RED'] },
      { predictReplies: ['SHARED'] }, { predictReplies: Array(2) }, { newProof: 'spec007:O15' },
    ]) expectRefusal('Ministry', launch, { ...plan, keepTablesSeparate, ...edit });
    expectRefusal('Ministry', { ...launch, priorProof: true }, plan);
    expectRefusal('Ministry', { ...launch, accord: undefined }, plan);
    expectRefusal('Rita', rita, plan);
    expectRefusal('Ministry', launch, predict);
  });
});
