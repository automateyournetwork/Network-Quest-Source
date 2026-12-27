// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { prepareValley, valleyScene } from '../../../src/app/wilderness/valley-scene.ts';
import { checkFenceStep, evaluateFences } from '../../../src/domain/network/fences.ts';
import deck from '../../fixtures/spec007/T009/cases.json' with { type: 'json' };

describe('W02 · guest at the Valley of Four Numbers', () => {
  it('separates the four fixed farm demands and the bridge from any answer', () => {
    const before = structuredClone(valleyScene);
    const prepared = prepareValley();
    expect(prepared.outcome).toBe('prepared');
    if (prepared.outcome !== 'prepared') throw Error('Cannot read the W02 scenario');
    expect(prepared.allocation).toEqual(deck.profiles.fences.topology);
    expect(prepared.scenario.allowedActions).toEqual(expect.arrayContaining(deck.profiles.fences.allowedActions));
    expect(prepared.observer).toBe('Maskwell');
    expect(Object.isFrozen(prepared.allocation.links)).toBe(true);
    expect(valleyScene).toEqual(before);
  });

  it.each(deck.cases.filter(c => c.initial.definition?.exercise === 'fences'))(
    'keeps $id off the desk before the learner can act', ({ initial }) => {
      const { parents, links } = initial.definition!;
      expect(prepareValley({ ...valleyScene, allocation: { parents, links } })).toMatchObject({
        outcome: 'authoring-error', recoverable: true,
      });
    });

  it('refuses another model, a plausible but unrelated exercise and unsupported observations', () => {
    for (const patch of [
      { scope: 'station' }, { roomId: 'spec007:W05' }, { allowedActions: ['inspect-plan'] },
      { allowedObservations: ['layout.shown'] }, { observer: 'Missing' },
      { snapshots: [{ ...valleyScene.snapshots[0], node: 'Elsewhere' }] },
      { allocation: { ...valleyScene.allocation, parents: ['10.20.1.0/24'] } },
    ]) {
      expect(prepareValley({ ...valleyScene, ...patch })).toMatchObject({ outcome: 'authoring-error', recoverable: true });
    }
    for (const attempt of [-1, 0, 2.5, NaN, Infinity]) {
      expect(evaluateFences(deck.cases[0]!.action, attempt)).toMatchObject({
        outcome: 'authoring-error', recoverable: true, residual: { proof: null, learnerFailures: 0 },
      });
    }
  });

  it.each(deck.cases.filter(c => c.profile === 'fences' && c.expected.outcome === 'accepted'))(
    'stops $id at the selected question and rechecks all fields for proof', ({ initial, action, expected }) => {
      const { attempt } = initial;
      for (const step of ['quilt', 'cottage'] as const) {
        const draft = checkFenceStep(step, action, attempt, valleyScene.allocation);
        expect(draft.outcome).toBe('observed');
        expect(draft.events).toEqual(expected.events.slice(0, step === 'quilt' ? 1 : 2));
        expect(draft.residual).toEqual({ attempt, proof: null, plan: null, saveWrites: 0 });
      }
      const changed = { ...action, fences: { ...action.fences, Wrens: '10.20.0.0/32' } };
      expect(evaluateFences(changed, attempt, valleyScene.allocation).outcome).toBe('rejected');
      expect(evaluateFences(action, attempt, valleyScene.allocation).residual).toEqual(expected.residual);
    });
});
