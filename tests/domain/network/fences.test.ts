// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { evaluateFences, families, farms, valleyAllocation, type FenceAction, type Layout, type Plan }
  from '../../../src/domain/network/fences.ts';
import deck from '../../fixtures/spec007/T009/cases.json' with { type: 'json' };

describe('NW02 · The Great Land Dispute', () => {
  const cases = deck.cases.filter(c => c.profile === 'fences' || c.initial.definition?.exercise === 'fences');
  it.each(cases)('$id reproduces every observed event in order', ({ action, initial, expected }) => {
    const { attempt, definition } = initial;
    const before = structuredClone({ action, initial });
    const result = evaluateFences(action, attempt, definition);
    expect(result.outcome).toBe(expected.outcome);
    expect(result.events).toEqual(expected.events);
    expect(result.residual).toEqual(expected.residual);
    if (result.outcome === 'authoring-error') expect(result.recoverable).toBe(true);
    expect({ action, initial }).toEqual(before);
  });

  it('agrees with both independent T009 calculations for every placement, farm and paired trial', () => {
    const source = execFileSync('python3', ['-IB', 'docs/evidence/spec007/T009/verify.py', '--layouts'], { encoding: 'utf8' });
    const records = source.trim().split('\n');
    expect(records).toHaveLength(240);
    for (const record of records) {
      const { fences, ...layout }: { fences: Plan } & Omit<Layout, 'type'> = JSON.parse(record);
      const expected = { type: 'layout.shown', ...layout };
      const inspection = evaluateFences({ type: 'inspect-plan', fences });
      expect(inspection.events).toEqual([expected]);
      expect(inspection.residual.proof).toBeNull();
      const base = Number(fences.Bridge.split('/')[0]!.split('.').at(-1));
      const pair = (n: number) => ({ prefix: '10.20.0.' + n + '/31',
        endpoints: ['10.20.0.' + (n + 1), '10.20.0.' + n], directedBroadcast: null });
      const bridge31 = pair(base);
      const masks = Object.fromEntries(families.map(name =>
        [name, fences[name].split('/')[0] + ' ' + layout.rows[name].mask]).reverse());
      for (const family of farms) {
        const row = layout.rows[family];
        const cottage = { family, address: row.usable[1], directedBroadcast: row.directedBroadcast! };
        const action: FenceAction = { type: 'submit-plan', fences: masks, unused: layout.unused, cottage, bridge31 };
        const checked = evaluateFences(action, 2);
        expect(checked.outcome).toBe('accepted');
        expect(checked.events[0]).toEqual(expected);
        expect(checked.residual).toEqual({ attempt: 2, plan: fences, proof: 'spec007:O02', saveWrites: 0 });
        const wrong = [
          { ...action, bridge31: pair(base ^ 2) },
          { ...action, bridge31: { ...bridge31, endpoints: [bridge31.endpoints[0]!, bridge31.endpoints[0]!] } },
          { ...action, cottage: { ...cottage, address: row.directedBroadcast! } },
          { ...action, unused: [...layout.unused, fences.Bridge] },
        ];
        for (const proposal of wrong) {
          const result = evaluateFences(proposal);
          expect(result.outcome).toBe('rejected');
          expect(result.residual.proof).toBeNull();
        }
      }
    }
  });

  it('withholds credit for incomplete or unrelated answers, even when no land remains', () => {
    const full = cases.find(c => c.id === 'NW02.plan.full28')!.action;
    const { fences, cottage, bridge31 } = full;
    const broken: FenceAction[] = [
      { type: 'submit-plan', fences: fences!, cottage: cottage!, bridge31: bridge31! },
      { ...full, cottage: { ...cottage!, family: 'Bridge' } },
      { ...full, cottage: { ...cottage!, address: '10.20.0.012' } },
      { ...full, unused: ['0.0.0.0/0'] },
      { ...full, bridge31: { ...bridge31!, prefix: '10.20.0.242/31' } },
      { ...full, type: 'unknown' },
    ];
    for (const proposal of broken) expect(evaluateFences(proposal)).toMatchObject({
      outcome: 'rejected', residual: { proof: null, plan: null, saveWrites: 0 },
    });
  });

  it('rejects malformed or out-of-profile authored exercises before examining the answer', () => {
    for (const input of [null, {}, { parents: ['10.20.0.0/23'], links: valleyAllocation.links },
      { parents: valleyAllocation.parents, links: [] }, { parents: valleyAllocation.parents, links: [null] },
      { parents: valleyAllocation.parents, links: [{ name: 'Bridge', need: 2, kind: 'lan' }] }]) {
      expect(evaluateFences({ type: 'submit-plan' }, 7, input)).toMatchObject({
        outcome: 'authoring-error', recoverable: true, residual: { attempt: 7, learnerFailures: 0, proof: null, saveWrites: 0 },
      });
    }
  });
});
