// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import city from '../../../content/spec002/catalog.json' with { type: 'json' };
import { validateEpisodeCatalog } from '../../../src/content/registry.ts';
import * as switching from '../../../src/domain/ethernet-egress.ts';
import { validateTopologies } from '../../../tools/validate-content.ts';
import {
  gateArp, gateStart, gateSteps, glbpStart, runFhrpTrial, vrrpStart,
  type FhrpAction, type FhrpProfile, type GateAnswer,
} from '../../../src/domain/network/fhrp.ts';
import deck from '../../fixtures/spec007/T010/cases.json' with { type: 'json' };

interface Trial {
  id: string;
  profile: FhrpProfile;
  initial: unknown;
  action: FhrpAction;
  expected: { outcome: string; alternatives: { caseId: string }[] };
}
const trials = deck.cases as unknown as Trial[];

describe('NW03 v1 · independent gate and comparison stations', () => {
  it('retains the reviewed exercise set and group 30 broadcast', () => {
    const data = readFileSync('tests/fixtures/spec007/T010/cases.json');
    expect(createHash('sha256').update(data).digest('hex')).toBe('378e35622350c8d6855312bb728dbe17657df920187d7a91eea3f9a1b5d47445');
    expect(trials).toHaveLength(65);
    const { encoding: _note, ...arp } = deck.profiles.gate.arp;
    expect(gateArp).toStrictEqual(arp);
  });

  it.each(trials)('$id matches all ordered events, cards, residual fields and decision', ({ profile, initial, action, expected }) => {
    const original = structuredClone({ initial, action });
    const result = runFhrpTrial(profile, initial, action);
    // Equivalence links are between independent examples and never enter the model.
    const { alternatives, ...reading } = expected;
    expect(result).toStrictEqual(reading);
    expect({ initial, action }).toStrictEqual(original);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(result.events)).toBe(true);
    expect(Object.isFrozen(result.residual.earned)).toBe(true);
    expect(runFhrpTrial(profile, initial, action)).toStrictEqual(result);
    for (const { caseId } of alternatives) {
      const sibling = trials.find(t => t.id === caseId)!;
      const other = runFhrpTrial(sibling.profile, sibling.initial, sibling.action);
      expect(other.outcome).toBe('accepted');
      expect(other.residual.earned).toStrictEqual(result.residual.earned);
    }
  });
});

const correct: GateAnswer = { takeover: 'Harriet', afterReturn: 'Henry', virtualMac: '00-00-0C-07-AC-1E',
  hostMapping: 'unchanged', hostArpRequired: false, switch: 'p1-to-p2', cause: 'gratuitous-frame-source' };
const explain = (answer: GateAnswer) => ({ type: 'run-and-explain', steps: gateSteps, answer } as const);
const loan = gateStart();
const refused = { outcome: 'authoring-error', residual: { atMs: 0, observations: [], earned: [],
  learnerFailure: false, retry: false, inputUnchanged: true } };

describe('NW03 · independent controls beyond the authored traces', () => {
  it('receives ordinary frames on validated Brass and Dyers topologies and sends the virtual source', () => {
    const catalog = validateEpisodeCatalog([{ manifest: city }]);
    if (!catalog.ok) throw new Error('Invalid Iron City catalog');
    const ingress = vi.spyOn(switching, 'forwardEthernetFrame');
    try {
      runFhrpTrial('gate', loan, explain(correct));
      const [, , , { capture }] = ingress.mock.calls[0]!;
      const bytes = Buffer.from(capture);
      expect(bytes.subarray(0, 14).toString('hex')).toBe('ffffffffffff00000c07ac1e0806');
      expect(bytes.subarray(14, 42).toString('hex')).toBe('000108000604000200000c07ac1e0a1e0001ffffffffffff0a1e0001');
      for (const { profile, initial, action } of trials) {
        if (profile === 'island') runFhrpTrial(profile, initial, action);
      }
      const scenes = new Set(ingress.mock.calls.map(([topology]) => JSON.stringify(topology)));
      expect(scenes.size).toBe(3);
      for (const scene of scenes) expect(validateTopologies([JSON.parse(scene)], catalog.registry)).toEqual([]);
    } finally { ingress.mockRestore(); }
  });

  it('uses a fresh local station and checks every part of the explanation', () => {
    expect(loan.station).toBe('spec007:W03');
    const run = (change: Partial<GateAnswer>) => runFhrpTrial('gate', loan, explain({ ...correct, ...change }));
    expect(run({}).residual.earned).toStrictEqual(['spec007:X2', 'spec007:O03']);
    for (const wrong of [{ takeover: 'Henry' }, { afterReturn: 'Harriet' }, { virtualMac: '00000c07ac1e' },
      { hostMapping: 'changed' }, { hostArpRequired: true }, { switch: 'unchanged' }, { cause: 'active.hello' }]) {
      expect(run(wrong)).toMatchObject({ outcome: 'rejected', residual: { retry: true, earned: [] } });
    }
    const disabled = gateStart({ henryPreempt: false, attempt: 3, revision: 4 });
    expect(runFhrpTrial('gate', disabled, explain({ ...correct, afterReturn: 'Harriet' })).outcome).toBe('accepted');
  });

  it('never substitutes a component, forged start, skipped inspection or invalid profile for the full proof', () => {
    const action = explain(correct);
    for (const start of [null, {}, { ...loan, station: 'spec002:C05' }, { ...loan, revision: 0 },
      { ...loan, hostRows: [] }, { ...loan, family: 'ipv6' }, { ...loan, ageMs: 10000 },
      gateStart({ ageMs: 10000 }), gateStart({ pinLantern: true }), gateStart({ takeoverHello: 'admitted-p2' }),
      gateStart({ takeoverArpFcs: 'invalid' }), { ...loan, lastValidActiveHelloMs: -1 },
      { ...loan, virtualRows: [{ ...loan.virtualRows[0], expiresMs: 10000 }] }]) {
      expect(runFhrpTrial('gate', start, action)).toMatchObject(refused);
    }
    expect(runFhrpTrial('gate', loan, { ...action, steps: gateSteps.slice(1) })).toMatchObject(refused);
    expect(runFhrpTrial('vulture', vrrpStart(), action)).toMatchObject(refused);
    expect(runFhrpTrial('gate', loan, { type: 'inspect', atMs: 0 }).residual.earned).toStrictEqual([]);
  });

  it('shows the whole failover for inspection before an explanation, without grading', () => {
    for (const henryPreempt of [true, false]) {
      const start = gateStart({ henryPreempt });
      const reading = runFhrpTrial('gate', start, { type: 'inspect', atMs: 33000 });
      expect(reading).toMatchObject({ outcome: 'observed', residual: { atMs: 33000, learnerFailure: false,
        active: henryPreempt ? 'Henry' : 'Harriet', earned: [] } });
      const grading = runFhrpTrial('gate', start, explain({ ...correct, afterReturn: henryPreempt ? 'Henry' : 'Harriet' }));
      expect(reading.events).toStrictEqual(grading.events.slice(0, -1));
    }
    expect(runFhrpTrial('gate', gateStart({ pinLantern: true }), { type: 'inspect', atMs: 33000 })).toMatchObject(refused);
  });

  it('stops unsupported actions and conflicting timing or attempt fields before observations', () => {
    for (const action of [{ ...explain(correct), attempt: 99 }, { type: 'inspect', atMs: 0, step: 'award' },
      { type: 'predict-hold', throughMs: 10000, tookOver: true, returnMs: 9999 }]) {
      expect(runFhrpTrial('gate', loan, action as FhrpAction)).toMatchObject(refused);
    }
  });

  it('resets the hold on reception and expires it at the new deadline', () => {
    const start = gateStart({ receiveMs: 3000 });
    for (const throughMs of [12999, 13000]) {
      const tookOver = throughMs === 13000;
      const result = runFhrpTrial('gate', start, { type: 'predict-hold', throughMs, tookOver });
      expect(result).toMatchObject({ outcome: 'accepted', residual: { atMs: throughMs,
        active: tookOver ? 'Harriet' : null, earned: [] } });
      expect(result.events.filter(e => e.type === 'hold.expired')).toHaveLength(Number(tookOver));
    }
  });

  it('separates a lost hello and discarded reply from a host rewrite', () => {
    const result = runFhrpTrial('gate', gateStart({ takeoverArpFcs: 'invalid' }),
      { type: 'classify-switch', throughMs: 10000, firstMove: null, gratuitousEffect: 'discard' });
    expect(result).toMatchObject({ outcome: 'accepted', residual: { active: 'Harriet',
      virtualRows: loan.virtualRows, hostRows: loan.hostRows, earned: [] } });
    expect(result.events.some(e => e.type === 'broadcast.flood')).toBe(false);
  });

  it('samples the returning Backup just before timeout and refuses unbounded virtual clocks', () => {
    const start = vrrpStart();
    const action = { type: 'predict-vrrp', active: 'South', mac: '00:00:5E:00:01:1E',
      returnMs: 4000, shutdown: 'silence', throughMs: 7249 } as const;
    expect(runFhrpTrial('vulture', start, action)).toMatchObject({
      outcome: 'accepted', residual: { active: 'South', backup: 'North', dueMs: 7250 } });
    for (const throughMs of [-1, 1.5, Infinity, Number.MAX_SAFE_INTEGER]) {
      expect(runFhrpTrial('vulture', start, { ...action, throughMs })).toMatchObject(refused);
    }
  });

  it('keeps the incumbent and both forwarders until their distinct eligibility delays expire', () => {
    const avf = { 1: 'A', 2: 'B' };
    const gateway = glbpStart('priority', true);
    const forwarding = glbpStart('weight');
    expect(runFhrpTrial('llamas', gateway, { type: 'predict-avg', throughMs: 59999, avg: 'B', avf }))
      .toMatchObject({ outcome: 'accepted', residual: { avg: 'B', avf } });
    expect(runFhrpTrial('llamas', forwarding, { type: 'predict-avf', throughMs: 29999, avg: 'A', avf }))
      .toMatchObject({ outcome: 'accepted', residual: { avg: 'A', avf } });
    expect(runFhrpTrial('llamas', { ...forwarding, belowLowSinceMs: null },
      { type: 'predict-avf', throughMs: 30000, avg: 'A', avf })).toMatchObject(refused);
  });
});
