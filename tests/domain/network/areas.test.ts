// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  areaProfiles, areaStart, councilInspection, councilRestart, councilStart, externalStart, rangeStart,
  replayCouncil, runAreaTrial, type AreaAction, type AreaProfile, type CouncilAnswers,
} from '../../../src/domain/network/areas.ts';

const bytes = readFileSync('tests/fixtures/spec007/T015/cases.json');
interface Trial {
  id: string; model: string; profile: AreaProfile; initial: unknown; action: AreaAction;
  expected: { alternatives: { case: string }[]; events: unknown[]; residual: { completeO10?: boolean } };
  evidence?: { cards: unknown[] };
}
const deck = JSON.parse(bytes.toString()) as { profiles: Record<AreaProfile, object>; cases: Trial[] };
const cases = deck.cases.filter(c => c.model === 'NW10');
const refused = { outcome: 'authoring-error', residual: { recoverable: true, exerciseStarted: false,
  completionChanged: false, learnerFailure: false, saveChanged: false } };
const retry = { outcome: 'rejected', residual: { completeO10: false, retry: true, saveChanged: false } };

describe('NW10 v1 · T015', () => {
  it('pins the independent inputs, clocks and roster', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('d75084567acdc998f190caeb1d025d3f3b9b493f9aaf63e949023123ce7e6cfa');
    expect(deck.profiles).toMatchObject(areaProfiles);
    expect(cases).toHaveLength(37);
    expect(cases.flatMap(c => c.expected.events)).toHaveLength(201);
    for (const start of [councilStart('Link-State'), councilRestart(), councilInspection(), areaStart('DUAL', 'normal'),
      areaStart('DUAL', 'stub', true), areaStart('DUAL', 'NSSA', true), externalStart('E1'), externalStart('E2'),
      rangeStart('Link-State', 'totally-stubby'), rangeStart('DUAL', 'stub')]) {
      expect(cases.map(c => c.initial)).toContainEqual(start);
    }
  });

  it.each(cases)('$id · exact order, reason and residual', ({ profile, initial, action, expected, evidence }) => {
    const original = structuredClone({ initial, action });
    const actual = runAreaTrial(profile, initial, action);
    const { alternatives, ...recording } = expected;
    expect(actual).toStrictEqual(recording);
    expect(runAreaTrial(profile, initial, action)).toStrictEqual(actual);
    expect({ initial, action }).toStrictEqual(original);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(actual.events)).toBe(true);
    expect(Object.isFrozen(actual.residual)).toBe(true);
    if (evidence?.cards) {
      expect(actual.events.filter(e => e.type === 'card.read')).toStrictEqual(
        evidence.cards.map(card => ({ type: 'card.read', ...card as object })));
    }
    for (const { case: id } of alternatives) {
      const other = cases.find(c => c.id === id)!;
      expect(runAreaTrial(other.profile, other.initial, other.action)).toMatchObject({
        outcome: 'accepted', residual: actual.residual,
      });
    }
  });
});

const election = { type: 'predict-roles', by: 'name', atS: [42, 62, 112, 162],
  drThenBdr: [['R3','R2'], ['R3','R2'], ['R2','Bruno'], ['Bruno','R1']] } as const;
const filter = { type: 'place-routes', keep: ['stub-exit','local-router','remote-network','local-lan'],
  default: 'stub-exit' } as const;
const summary = { type: 'summarize', area: 1, range: '10.20.0.0/16', internalDiscard: true, probes: [
  { destination: '10.20.2.7', prediction: 'Null0' }, { destination: '10.21.0.7', prediction: 'Backbone' },
  { destination: '10.20.240.7', prediction: 'Tower' }, { destination: '10.20.1.7', prediction: 'Orchard' },
] } as const;

function permutations<T>(values: readonly T[]): T[][] {
  return values.length === 0 ? [[]] : values.flatMap((v, i) =>
    permutations(values.filter((_, j) => i !== j)).map(tail => [v, ...tail]));
}

describe('Area Zero · shared bidirectional view', () => {
  it('keeps the same outcome through every launch order and both compacts', () => {
    for (const accord of ['DUAL', 'Link-State'] as const) {
      const start = councilStart(accord);
      for (const launch of permutations(start.launch)) {
        const result = runAreaTrial('council', { ...start, launch }, election);
        expect(result).toMatchObject({ outcome: 'accepted', residual: { electionProven: true, completeO10: false } });
        expect(result.events.filter(e => e.type === 'inactivity.expired').map(e => e.atS)).toEqual([110, 160]);
      }
    }
  });

  it('cannot skip a declaration, reverse either seat, or appoint Dora at any checkpoint', () => {
    const start = councilStart('DUAL');
    for (let row = 0; row < 4; row++) for (const col of [0, 1]) {
      for (const name of ['R1', 'R2', 'R3', 'Dora', 'Bruno']) {
        if (name === election.drThenBdr[row]![col]) continue;
        const drThenBdr = election.drThenBdr.map(pair => [...pair] as [string, string]);
        drThenBdr[row]![col] = name;
        const actual = runAreaTrial('council', start, { ...election, drThenBdr });
        expect(actual).toMatchObject(retry);
        expect(actual.residual.electionProven).toBe(false);
        if (name === 'Dora') expect(actual.reason).toBe('priority-zero');
      }
    }
  });

  it('steps or rewinds before and after each deadline, without scoring or showing later results', () => {
    const start = councilStart('Link-State');
    const trace = runAreaTrial('council', start, election).events.slice(0, -1);
    for (let count = trace.length; count >= 0; count--) {
      const result = runAreaTrial('council', start, { type: 'step', count });
      expect(result.events).toStrictEqual(trace.slice(0, count));
      expect(result).toMatchObject({ outcome: 'observed', residual: { electionProven: false,
        completeO10: false, finished: count === trace.length, saveChanged: false } });
      const latest = trace.slice(0, count).filter(e => e.type === 'election.settled').at(-1);
      // The expired incumbent is gone. The next settled view is two seconds later.
      expect(result.residual.dr).toBe(count === 10 || count === 14 ? null : latest?.dr ?? null);
      expect(result.residual.bdr).toBe(latest?.bdr ?? null);
    }
    for (const count of [-1, 4.5, trace.length + 1]) {
      expect(runAreaTrial('council', start, { type: 'step', count })).toMatchObject(refused);
    }
  });

  it('allows single command cards and reversed presentation of the same snapshot', () => {
    const commands = ['show ip ospf interface','show ip ospf neighbor'] as const;
    for (const selected of [commands, [commands[0]], [commands[1]]]) {
      const look = runAreaTrial('council', councilInspection(), { type: 'inspect', commands: selected });
      expect(look.residual.electionProven).toBe(false);
      expect(look.events.filter(e => e.type === 'card.read').map(e => e.command)).toEqual(selected);
    }
  });
});

describe('Abraham · local LSAs and crossing the boundary', () => {
  it('checks all 256 subsets per area independently, then all orders of each correct map', () => {
    const cards = ['local-router','local-lan','remote-network','remote-asbr','outside-route','stub-exit','nssa-route','nssa-exit'];
    const maps = [
      ['normal', [0,1,2,3,4], null], ['stub', [0,1,2,5], 'stub-exit'],
      ['totally-stubby', [0,1,5], 'stub-exit'], ['NSSA', [0,1,2,6,7], 'nssa-exit'],
    ] as const;
    for (const [kind, indices, exit] of maps) {
      const start = areaStart('DUAL', kind);
      const target = indices.reduce<number>((n, i) => n | (1 << i), 0);
      const answer = { type: 'place-routes', default: exit, ...(kind === 'NSSA' && { exportAs: 5 as const }) } as const;
      for (let mask = 0; mask < 256; mask++) {
        const keep = cards.filter((_, i) => mask & (1 << i));
        const actual = runAreaTrial('area', start, { ...answer, keep });
        expect(actual.outcome).toBe(mask === target ? 'accepted' : 'rejected');
        expect(actual.residual.completeO10).toBe(false);
      }
      for (const keep of permutations(indices.map(i => cards[i]!))) {
        expect(runAreaTrial('area', start, { ...answer, keep }).outcome).toBe('accepted');
        expect(runAreaTrial('area', start, { ...answer, keep: [...keep, keep[0]!] })).toMatchObject(retry);
      }
    }
  });

  it('treats a local route, a type 7 default and the translated external as separate evidence', () => {
    const start = areaStart('Link-State', 'NSSA', true);
    const action = { type: 'place-routes', keep: ['local-router','local-lan','remote-network','nssa-route','nssa-exit'],
      default: 'nssa-exit' } as const;
    for (const pBit of [true,false]) for (const blocked of [true,false]) {
      const eligibility = { ...start.eligibility, pBit, ...(blocked && { rangePolicy: 'DoNotAdvertise', range: '203.0.113.0/24' }) };
      const eligible = pBit && !blocked;
      for (const exportAs of [5,7,null] as const) {
        const result = runAreaTrial('area', { ...start, eligibility }, { ...action, exportAs });
        expect(result.outcome).toBe(exportAs === (eligible ? 5 : null) ? 'accepted' : 'rejected');
        expect(result.residual.local).toEqual(action.keep);
        expect(result.residual.completeO10).toBe(false);
        const [route, exit] = result.events.filter(e => e.type === 'nssa.translation');
        expect(exit?.result).toBeNull();
        expect(route?.result?.advertiser).toBe(eligible ? '10.0.0.1' : undefined);
      }
    }
  });

  it('uses the internal distance for E2 ties and rejects ambiguous or invalid comparisons', () => {
    const start = externalStart('E2');
    for (const seed of [19,20,21]) for (const via of ['East', 'West'] as const) {
      const candidates = [{ ...start.candidates[0], configuredSeed: seed }, { ...start.candidates[1], configuredSeed: null }];
      const result = runAreaTrial('external', { ...start, candidates },
        { type: 'compare-exits', metric: Math.min(seed, 20), via });
      expect(result.outcome).toBe(via === (seed < 20 ? 'East' : 'West') ? 'accepted' : 'rejected');
      expect(result.residual.completeO10).toBe(false);
    }
    for (const replacement of [{ internal: -1 }, { internal: 2, configuredSeed: 23 }, { configuredSeed: 1.1 },
      { via: 'West' }, { source: 'unknown' }]) {
      const candidates = [{ ...start.candidates[0], ...replacement }, start.candidates[1]];
      expect(runAreaTrial('external', { ...start, candidates }, { type: 'compare-exits', via: 'East', metric: 20 }))
        .toMatchObject(refused);
    }
  });

  it('checks both metric types against a two-exit hand calculation, refusing unresolved ties', () => {
    for (const metricType of ['E1', 'E2'] as const) for (const west of [0, 1, 19, 20, 21, 26, 27]) {
      const candidates = [{ via: 'East', internal: 8, source: 'RIP', configuredSeed: null },
        { via: 'West', internal: 2, source: 'static', configuredSeed: west }];
      const eastWins = metricType === 'E1' ? west > 26 : west > 20;
      const tie = metricType === 'E1' && west === 26;
      const metric = metricType === 'E1' ? Math.min(28, west + 2) : Math.min(20, west);
      for (const via of ['East', 'West'] as const) {
        const result = runAreaTrial('external', { metricType, candidates }, { type: 'compare-exits', via, metric });
        if (tie) expect(result).toMatchObject(refused);
        else expect(result.outcome).toBe((via === 'East') === eastWins ? 'accepted' : 'rejected');
      }
    }
  });
});

describe('EW-B1 and O10 · a single campaign trial', () => {
  it('uses longest match in all probe orders, including the return to Abraham without a discard', () => {
    const start = rangeStart('Link-State');
    for (const probes of permutations(summary.probes)) {
      const result = runAreaTrial('range', start, { ...summary, probes, range: '10.20.0.0 255.255.0.0' });
      expect(result.residual.completeO10).toBe(true);
      expect(result.events.filter(e => e.type === 'lookup').map(e => e.via)).toEqual(probes.map(p => p.prediction));
      const loop = runAreaTrial('range', start, { ...summary, probes, internalDiscard: false });
      expect(loop).toMatchObject({ ...retry, reason: 'gap-loops' });
      const i = loop.events.findIndex(e => e.type === 'lookup.loop');
      expect(loop.events[i-1]).toMatchObject({ type: 'lookup', destination: '10.20.2.7', via: 'Backbone' });
      expect(loop.events[i]).toMatchObject({ path: ['Abraham', 'Backbone', 'Abraham'], atS: loop.events[i-1]?.atS });
    }
    for (const probe of summary.probes) {
      const probes = summary.probes.map(p => p === probe ? { ...p, prediction: p.prediction === 'Null0' ? 'Tower' : 'Null0' } : p);
      expect(runAreaTrial('range', start, { ...summary, probes })).toMatchObject(retry);
    }
  });

  it('derives exactly the declared journal fields and basis from verified actions on each accord', () => {
    const steps = JSON.parse(readFileSync('src/services/wilderness-policy.generated.json', 'utf8')).steps['spec007:O10'];
    for (const accord of ['Link-State', 'DUAL'] as const) {
      expect(replayCouncil(accord, { election }).fields).toBeNull();
      const filtered = replayCouncil(accord, { election, filter });
      const link = accord === 'Link-State';
      expect(filtered.fields === null).toBe(link);
      const completed = replayCouncil(accord, { election, filter, summary });
      const row = steps['field-10'].find((r: { accord: string }) => r.accord === accord);
      expect(completed.fields).toStrictEqual(row.fields);
      expect(completed.abr).toStrictEqual(link ? steps['abr-summary'][0].fields : null);
      expect(row.basis.length).toBe(link ? 1 : 0);
      if (!link) {
        expect(completed.summary).toMatchObject({ outcome: 'observed', residual: { configurationChanged: false } });
        expect(completed.fields).toStrictEqual(filtered.fields);
      }
    }
  });

  it('refuses stale or unproven shortcuts even when a later answer would pass', () => {
    const good = { election, filter, summary };
    for (const input of [{ ...good, election: { ...election, drThenBdr: [['R3','R2']] } },
      { ...good, filter: { ...filter, keep: [...filter.keep, 'local-lan'] } }, { ...good, filter: undefined },
      { ...good, summary: { ...summary, internalDiscard: false } }, { ...good, electionProven: true },
      { ...good, election: { type: 'step', count: 15 } }, { ...good, filter: { type: 'validate' } }]) {
      expect(replayCouncil('Link-State', input as CouncilAnswers)).toMatchObject({ fields: null, abr: null });
    }
    for (const probes of [summary.probes.slice(1), [...summary.probes.slice(1), summary.probes[2]]]) {
      expect(runAreaTrial('range', rangeStart('Link-State'), { ...summary, probes }).outcome).not.toBe('accepted');
    }
  });
});

describe('Damaged or unsupported lessons are recoverable', () => {
  it('rejects every single missing field of each valid core input and the external comparison', () => {
    function omissions(value: unknown): unknown[] {
      if (typeof value !== 'object' || !value) return [];
      if (Array.isArray(value)) return value.flatMap((v, i) => omissions(v).map(bad => value.map((v, j) => j === i ? bad : v)));
      const input = value as Record<string, unknown>;
      return Object.keys(input).flatMap(key => {
        const copy = { ...input };
        delete copy[key];
        return [copy, ...omissions(input[key]).map(bad => ({ ...input, [key]: bad }))];
      });
    }
    for (const [key, initial, action] of [
      ['council', councilStart('Link-State'), election], ['area', areaStart('DUAL', 'stub', true), filter],
      ['area', areaStart('DUAL', 'NSSA', true), { type: 'place-routes', keep: ['local-router','local-lan',
        'remote-network','nssa-route','nssa-exit'], default: 'nssa-exit', exportAs: 5 }],
      ['range', rangeStart('Link-State'), summary],
      ['external', externalStart('E2'), { type: 'compare-exits', via: 'East', metric: 20 }],
    ] as const) {
      expect(runAreaTrial(key, initial, action).outcome).toBe('accepted');
      for (const bad of omissions(initial)) expect(runAreaTrial(key, bad, action)).toMatchObject(refused);
      for (const bad of omissions(action)) expect(runAreaTrial(key, initial, bad as AreaAction)).toMatchObject(refused);
      expect(runAreaTrial(key, { ...initial, segment: -1 }, action)).toMatchObject(refused);
      const extra = { ...action, expected: true };
      expect(runAreaTrial(key, initial, extra)).toMatchObject(refused);
    }
  });

  it('rejects unsupported clocks, areas, translator inputs, malformed collections and profile switches', () => {
    const start = areaStart('DUAL', 'NSSA', true);
    for (const change of [{ pBit: 1 }, { translator: 'Nessa' }, { translatorState: 'always' },
      { rangePolicy: 'DoNotAdvertise', range: '203.0.113.0/25' }, { forwardingAddress: '10.20.1.255' },
      { installed: 'yes' }, { intraAreaReachable: null }, { reachableFromNssaAndBackbone: 0 }]) {
      const eligibility = { ...start.eligibility, ...change };
      expect(runAreaTrial('area', { ...start, eligibility }, { type: 'validate' })).toMatchObject(refused);
    }
    for (const initial of [null, 5, [], {}, { ...councilStart('DUAL'), launch: Array(4) },
      { ...councilStart('DUAL'), joinedS: 0 }, { ...councilInspection(), stopS: 61 },
      { ...councilStart('DUAL'), proofs: ['spec007:O10'] }]) {
      expect(runAreaTrial('council', initial, election)).toMatchObject(refused);
    }
    expect(runAreaTrial('area', start, election)).toMatchObject(refused);
    expect(runAreaTrial('council', councilInspection(), election)).toMatchObject(refused);
    expect(runAreaTrial('other' as AreaProfile, councilStart('DUAL'), election)).toMatchObject(refused);
    expect(runAreaTrial('range', { ...rangeStart('Link-State'), filterProven: false }, summary)).toMatchObject(refused);
  });
});
