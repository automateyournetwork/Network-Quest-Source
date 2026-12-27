// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eigrpProfiles } from '../../../src/domain/network/eigrp.ts';
import {
  dual6Profile, dual6Start, isis6Start, runDual6Trial,
  type Dual6Action, type Dual6Profile, type Dual6Result,
} from '../../../src/domain/network/ipv6-routing-dual.ts';

interface Trial {
  id: string; model: string; version: number; profile: Dual6Profile;
  initial: Record<string, unknown>; action: Dual6Action;
  expected: Dual6Result & {
    alternatives: { backup: 'Y'; interface: 'Gi0/2'; reason: 'reported-below-fd' }[];
  };
}
const bytes = readFileSync('tests/fixtures/spec007/T024/cases.json');
const deck = JSON.parse(bytes.toString());
const cases: Trial[] = deck.cases.filter((c: Trial) => c.model === 'NW22' &&
  (c.profile === 'dual' || (c.profile === 'protocols' && c.initial['protocol'] === 'IS-IS')));
const repair = { type: 'repair', backup: 'Y', reason: 'reported-below-fd' } as const;
const inspect = { type: 'inspect' } as const;
const start = dual6Start('DUAL');
const equality = dual6Start('DUAL', 'Z.rd=30');

function refused(profile: string, initial: unknown, action: unknown) {
  const result = runDual6Trial(profile as Dual6Profile, initial, action as Dual6Action);
  expect(result.outcome).toBe('authoring-error');
  expect(result.reason).toBeTruthy();
  expect(result.events).toStrictEqual([{ type: 'scenario.refused', field: expect.any(String), reason: result.reason }]);
  expect(result.residual).toStrictEqual({ unchanged: true, learnerFailure: false, recovery: 'correct-input-and-reload',
    credit: 'none', retry: true, saveWrites: 0 });
}

describe('NW22 v1 · the IPv6 pass and the IS-IS mirror', () => {
  it('pins the reviewed inputs, including the W11 table and the separate crystal links', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('24e81617dbdf8da0c37f5e391b009892aee0bfa00844f5478beaed29cb77a96f');
    expect(cases.filter(c => c.profile === 'dual')).toHaveLength(7);
    expect(cases.filter(c => c.profile === 'protocols')).toHaveLength(2);
    expect(cases.flatMap(c => c.expected.events)).toHaveLength(36);
    expect(deck.profiles.dual).toMatchObject(dual6Profile);
    expect(dual6Profile.tables.N).toBe(eigrpProfiles.pass.topologies.N);
    expect(Object.isFrozen(dual6Profile.topology.links.Y)).toBe(true);
    for (const initial of [start, equality, dual6Start('Link-State'), isis6Start(), isis6Start(true)]) {
      expect(cases.map(c => c.initial)).toContainEqual(initial);
      const trial = runDual6Trial('protocol' in initial ? 'protocols' : 'dual', initial, { type: 'validate' });
      expect(trial).toStrictEqual({ outcome: 'observed', events: [{ type: 'scenario.valid' }],
        residual: { unchanged: true, credit: 'none', retry: false, saveWrites: 0 } });
    }
  });

  it.each(cases)('$id · replays the complete ordered events and residual without changing the inputs', trial => {
    const { profile, version, action, initial, expected } = trial;
    const original = structuredClone({ action, initial });
    const { alternatives, ...trace } = expected;
    const result = runDual6Trial(profile, initial, action);
    expect(version).toBe(1);
    expect(result).toStrictEqual(trace);
    expect(runDual6Trial(profile, initial, action)).toStrictEqual(result);
    expect({ action, initial }).toStrictEqual(original);
    expect(Object.isFrozen(action) || Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(result.events[0]) && Object.isFrozen(result.residual)).toBe(true);
    for (const choice of alternatives) {
      const type = action.type === 'compare' ? 'compare' : 'repair';
      const { backup, reason } = choice;
      const byPeer = runDual6Trial(profile, initial, { type, backup, reason });
      const byPort = runDual6Trial(profile, initial, { type, backup: choice.interface, reason });
      expect(byPeer.outcome).toBe('accepted');
      expect(byPort).toStrictEqual(byPeer);
      expect(byPort.events).toStrictEqual(trace.events.filter(e => e.type !== 'prediction.rejected'));
    }
  });

  it('keeps the original link cost when Z reports the historical minimum and ties the surviving total', () => {
    const trial = runDual6Trial('dual', equality, repair);
    expect(trial.events[0]).toStrictEqual({ type: 'feasibility', historicalFD: 30, rows: {
      X: { rd: 20, metric: 30, passes: true }, Y: { rd: 25, metric: 40, passes: true },
      Z: { rd: 30, metric: 40, passes: false },
    } });
    expect(trial.events[3]).toStrictEqual({ type: 'feasible.available', neighbors: ['Y'] });
    expect(trial.residual).toMatchObject({ historicalFD: 30, state: 'Passive', queries: [], route: {
      successor: 'Y', metric: 40, interface: 'Gi0/2', via: 'fe80::2', prefix: '2001:db8:22:11::/64',
    } });
    if (trial.outcome !== 'accepted') throw new Error('Expected a successful repair');
    expect(Object.isFrozen(trial.residual.route)).toBe(true);
    expect(eigrpProfiles.pass.topologies.N.rows.Z).toStrictEqual({ rd: 35, link: 10 });
  });

  it('checks the reason as well as the proposed neighbor and never installs a mistaken prediction', () => {
    for (const initial of [start, equality]) {
      const correct = runDual6Trial('dual', initial, repair);
      for (const backup of ['X', 'Y', 'Z', 'Gi0/1', 'Gi0/2', 'Gi0/3'] as const) {
        for (const reason of ['reported-below-fd', 'near-total', 'equal-is-safe', 'must-query-first'] as const) {
          const result = runDual6Trial('dual', initial, { type: 'repair', backup, reason });
          const pass = (backup === 'Y' || backup === 'Gi0/2') && reason === 'reported-below-fd';
          expect(result.outcome).toBe(pass ? 'accepted' : 'rejected');
          expect(result.residual).toStrictEqual({ ...correct.residual, retry: !pass, credit: pass ? 'component-only' : 'none' });
          expect(result.events.slice(0, 5)).toStrictEqual(correct.events);
          if (!pass) expect(result.events.at(-1)).toMatchObject({ type: 'prediction.rejected', reason: expect.any(String) });
        }
      }
    }
  });

  it('refuses an attempted backbone switch even with a correct prediction and never credits comparisons', () => {
    const other = dual6Start('Link-State');
    const wrong = runDual6Trial('dual', other, repair);
    expect(wrong).toStrictEqual(runDual6Trial('dual', other, { type: 'repair', selectAccord: 'DUAL' }));
    expect(wrong.events).toStrictEqual([{ type: 'assignment.refused', signed: 'Link-State',
      selected: 'DUAL', reason: 'comparison-only' }]);
    for (const initial of [start, other]) {
      const comparison = runDual6Trial('dual', initial, { ...repair, type: 'compare' });
      expect(comparison).toMatchObject({ outcome: 'accepted', residual: {
        accord: initial.accord, credit: 'none', assignmentChanged: false, retry: false,
      } });
      expect(comparison.events).toStrictEqual(runDual6Trial('dual', start, repair).events);
    }
  });

  it('refuses unsigned, incomplete or modified challenges before exposing any recalculation', () => {
    for (const initial of [
      null, [], Object.create(start), { ...start, accord: null }, { ...start, adjacency: 'Loading' },
      { accord: 'DUAL', scenario: 'N' }, { accord: 'DUAL', adjacency: 'Full' }, { ...start, scenario: 'equalRD' },
      { ...start, priorFD: 40 }, { ...start, [Symbol('x')]: 1 }, { ...start, scenario: { ...dual6Profile.tables.N } },
    ]) refused('dual', initial, repair);
    for (const action of [
      null, [], Object.create(repair), inspect, { ...repair, backup: 'Gi0/4' }, { ...repair, reason: 'close' },
      { ...repair, selectAccord: 'DUAL' }, { type: 'repair', selectAccord: 'DUAL' }, { type: 'repair', backup: 'Y' },
      { ...repair, credit: 'component-only' }, { type: 'validate', backup: 'Y' },
    ]) refused('dual', start, action);
    refused('spf', start, repair);
  });

  it('detects each omitted input and rejects accessors without evaluating them', () => {
    for (const { profile, initial, action } of cases) {
      for (const key of Object.keys(initial)) {
        const incomplete = { ...initial };
        delete incomplete[key];
        refused(profile, incomplete, action);
      }
      for (const key of Object.keys(action)) {
        const incomplete: Record<string, unknown> = { ...action };
        delete incomplete[key];
        refused(profile, initial, incomplete);
      }
    }
    const accessor = { get() { throw new Error('Unexpected accessor call'); } };
    refused('dual', Object.defineProperty({ ...start }, 'accord', accessor), repair);
    refused('dual', start, Object.defineProperty({ ...repair }, 'backup', accessor));
  });

  it('isolates the level 2 reachability display from other protocol cards, route installation and scoring', () => {
    const single = isis6Start();
    for (const initial of [
      start, { ...single, level: 1 }, { ...single, protocol: 'RIPng' }, { ...single, dualTopology: 1 },
      { ...single, ipv6Metric: -1 }, { ...single, ipv6Metric: 2 ** 32 }, { ...single, prefix: '192.0.2.0/24' },
    ]) refused('protocols', initial, inspect);
    for (const action of [repair, { ...inspect, tlv: 237 }, { type: 'install' }]) refused('protocols', single, action);
  });
});
