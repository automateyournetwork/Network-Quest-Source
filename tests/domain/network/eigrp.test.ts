// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  eigrpProfiles, hubStart, metricStart, passStart, queryStart, replayPass,
  runEigrpTopology, runEigrpTrial, stepEigrpTrial,
  type EigrpAction, type EigrpProfile, type PassAnswers,
} from '../../../src/domain/network/eigrp.ts';

interface Trial {
  id: string; profile: EigrpProfile; initial: Record<string, unknown>; action: EigrpAction;
  expected: { alternatives: Record<string, unknown>[]; events: unknown[]; outcome: string };
}
const bytes = readFileSync('tests/fixtures/spec007/T016/cases.json');
const deck = JSON.parse(bytes.toString());
const cases: Trial[] = deck.cases;
const refused = { outcome: 'authoring-error', residual: {
  proof: 'unchanged', scored: false, retry: 'correct-content', save: 'unchanged',
} };
const retry = { outcome: 'rejected', residual: { proof: [], retry: 'initial', save: 'unchanged' } };
const accords = ['DUAL','Link-State'] as const;
const detour = {
  type: 'predict-detour', roles: { Z: 'fails-feasibility', X: 'successor', Y: 'feasible-backup' },
  afterXLoss: 'Y', query: false, variance2: ['Y','X'],
} as const satisfies PassAnswers['detour'];
const boundary = {
  type: 'test-boundary', configure: { stubConnected: ['West','East'], hubSummary: '10.20.0.0/16' },
  retest: ['watch-query','inspect-routes','probe'],
} as const satisfies PassAnswers['boundary'];
const query = {
  type: 'step-query', remove: 'Y', thenLose: 'X', prediction: { state: 'active', via: null },
} as const;

// Resolve negative content references in the harness. The game never needs a
// catalogue of deliberately damaged tables or a branch on their fixture names.
function start({ initial, action }: Trial) {
  return action.type === 'validate-pass' && 'variance' in action
    ? { ...initial, topology: deck.profiles.pass.topologies[String(initial['topology'])] } : initial;
}

describe('NW11 v1 · T016', () => {
  it('pins the reviewed clocks, tables, path and peer inputs', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('811f7de98886803b8033d50100dd33f7b6117e67e9b291d22ba96bebf356576f');
    expect(cases).toHaveLength(33);
    expect(cases.flatMap(c => c.expected.events)).toHaveLength(214);
    expect(deck.profiles).toMatchObject(eigrpProfiles);
    for (const initial of [...accords.map(a => passStart(a)), ...accords.map(hubStart), metricStart(),
      queryStart(4, 35), queryStart(150, 35), queryStart(4, 'unreachable'), queryStart(182, null)]) {
      expect(cases.map(c => c.initial)).toContainEqual(initial);
    }
  });

  it.each(cases)('$id · matches the complete ordered trace, outcome, reason and residual', trial => {
    const { profile, action, expected } = trial;
    const initial = start(trial);
    const before = structuredClone({ initial, action });
    const { alternatives, ...recording } = expected;
    const actual = runEigrpTrial(profile, initial, action);
    expect(actual).toStrictEqual(recording);
    expect(runEigrpTrial(profile, initial, action)).toStrictEqual(actual);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial) || Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(actual.residual) && Object.isFrozen(actual.events)).toBe(true);
    expect(actual.events.every(Object.isFrozen)).toBe(true);
    for (const alt of alternatives) {
      let other: EigrpAction;
      if (action.type === 'predict-detour') {
        expect(alt).toEqual({ sameRolesByNeighbor: true, eligibleSet: ['X','Y'], order: 'any' });
        other = { ...action, roles: { Z: action.roles.Z, Y: action.roles.Y, X: action.roles.X },
          variance2: [...action.variance2].reverse() };
      } else if (action.type === 'step-query') other = { ...action, prediction: alt as typeof action.prediction };
      else if (action.type === 'calculate-classic') other = { ...action, submitted: alt as typeof action.submitted };
      else other = cases.find(c => c.id === alt['case'])!.action;
      expect(runEigrpTrial(profile, initial, other)).toStrictEqual(actual);
    }
  });

  it('rejects damaged records and sparse arrays before judging the learner', () => {
    function* omissions(value: object): Generator<Record<string,unknown>> {
      for (const [key, field] of Object.entries(value)) {
        const changed = structuredClone(value) as Record<string,unknown>;
        delete changed[key];
        yield changed;
        if (field && typeof field === 'object') for (const missing of omissions(field)) {
          yield Object.assign(structuredClone(value), { [key]: missing });
        }
      }
    }
    let count = 0;
    for (const { profile, initial, action } of cases.filter(c => c.expected.outcome === 'accepted')) {
      for (const damaged of omissions({ initial, action })) {
        expect(runEigrpTrial(profile, damaged['initial'], damaged['action'] as EigrpAction)).toMatchObject(refused);
        count++;
      }
    }
    expect(count).toBe(182);
  });

  it('steps and rewinds every scored exercise without exposing a later event or granting a proof', () => {
    for (const trial of cases.filter(c => ['accepted','rejected'].includes(c.expected.outcome))) {
      const { profile, initial, action } = trial;
      const trace = trial.expected.events.slice(0,-1);
      for (let n = trace.length; n >= 0; n--) {
        const view = stepEigrpTrial(profile, initial, action, n);
        expect(view).toStrictEqual({ outcome: 'observed', events: trace.slice(0,n),
          residual: { proof: [], scored: false, save: 'unchanged', finished: n === trace.length } });
      }
      expect(stepEigrpTrial(profile, initial, action, trace.length + 1)).toMatchObject(refused);
    }
  });
});

describe('The pass · strict historical distance and separate trials', () => {
  it('validates the three supported pass tables without scoring an inspection', () => {
    for (const topology of ['N','equalRD','outside'] as const) {
      const checked = runEigrpTrial('pass', passStart('Link-State',topology), { type: 'validate-pass', variance: 2 });
      expect(checked).toMatchObject({ outcome: 'observed', residual: { proof: [], scored: false } });
    }
    const invalid = { ...passStart('DUAL'), topology: eigrpProfiles.pass.topologies.N };
    expect(runEigrpTrial('pass', invalid, detour)).toMatchObject(refused);
    expect(runEigrpTrial('pass', passStart('DUAL'), { ...detour, because: 'invented' } as never)).toMatchObject(refused);
    for (const count of [NaN, 0.5, -1]) {
      expect(stepEigrpTrial('pass', passStart('DUAL'), detour, count)).toMatchObject(refused);
    }
  });

  it('keeps the all-links card distinct from the shorter list on either accord', () => {
    for (const accord of accords) for (const suffix of ['', ' all-links'] as const) {
      const card = runEigrpTrial('pass', passStart(accord), {
        type: 'read-topology', commands: [`show ip eigrp topology${suffix}`],
      });
      expect(card).toMatchObject({ outcome: 'observed', residual: { proof: [], scored: false } });
      expect(card.events).toHaveLength(1);
      expect(card.events.filter(e => e.type === 'card.read')[0]!.rows.map(r => r.via))
        .toEqual(suffix ? ['X','Y','Z'] : ['X','Y']);
    }
  });

  it('checks every classification, sharing subset, loss choice and query prediction independently', () => {
    const peers = ['X','Y','Z'] as const, roles = ['successor','feasible-backup','fails-feasibility'] as const;
    const accepted = [];
    for (const X of roles) for (const Y of roles) for (const Z of roles) for (const query of [true,false]) {
      for (let set = 0; set < 8; set++) for (const afterXLoss of peers) {
        const variance2 = peers.filter((_,i) => set & 1 << i);
        const submission = { ...detour, roles: { X,Y,Z }, afterXLoss, variance2, query };
        const answer = runEigrpTrial('pass', passStart('Link-State'), submission);
        if (answer.outcome === 'accepted') accepted.push(submission);
        else expect(answer).toMatchObject(retry);
      }
    }
    expect(accepted).toEqual([{ ...detour, variance2: ['X','Y'] }]);
    expect(runEigrpTrial('pass', passStart('DUAL'), { ...detour, variance2: ['Y','Y','X'] })).toMatchObject(retry);
  });

  it('computes the window from current distance even when the historical minimum was smaller', () => {
    // At present 35 is best. Historical minimum 30. A cost of 69 can share, 71 cannot.
    for (const rd of [29,30,31]) for (const cd of [69,70,71]) {
      const result = runEigrpTopology({ priorFD: 30, unit: 'illustrative',
        rows: { Z: { rd, link: cd - rd }, X: { rd: 15, link: 20 }, Y: { rd: 28, link: 23 } } });
      if (cd === 70) {
        expect(result).toEqual({ outcome: 'authoring-error', reason: 'variance-ceiling-out-of-profile' });
        continue;
      }
      expect(result).toMatchObject({ outcome: 'observed', fd: 30, window: 70,
        installed: rd === 29 && cd === 69 ? ['X','Y','Z'] : ['X','Y'],
        rows: [{ via: 'X', cd: 35 }, { via: 'Y', cd: 51 }, { via: 'Z', cd, passes: rd === 29 }] });
    }
  });

  it('recalculates every assignment of the same costs to the three peer names', () => {
    const { rows } = eigrpProfiles.pass.topologies.N;
    const peers = ['X','Y','Z'] as const;
    for (const winner of peers) for (const alternate of peers.filter(peer => peer !== winner)) {
      const third = peers.find(peer => peer !== winner && peer !== alternate)!;
      const table = { priorFD: 30, unit: 'illustrative', rows: {
        [alternate]: rows.Y, [third]: rows.Z, [winner]: rows.X,
      } };
      expect(runEigrpTopology(table)).toMatchObject({ outcome: 'observed',
        rows: [{ via: winner, role: 'successor' }, { via: alternate, role: 'feasible-backup' },
          { via: third, role: 'fails-feasibility' }], installed: [winner, alternate],
        excluded: [{ via: third, reason: 'rd-not-below-fd' }] });
    }
  });

  it('rejects omitted, mixed, ambiguous and unsafe metrics', () => {
    const { rows } = eigrpProfiles.pass.topologies.N;
    for (const bad of [undefined, null, 1.25, 0, -1, 31, Infinity, 2 ** 55, '30']) {
      expect(runEigrpTopology({ priorFD: bad, unit: 'illustrative', rows })).toMatchObject({ outcome: 'authoring-error' });
    }
    for (const link of [0,-1,'15', { value: 15, unit: 'ticks' }, 5, 20, NaN, Number.MAX_SAFE_INTEGER]) {
      expect(runEigrpTopology({ priorFD: 30, unit: 'illustrative', rows: { ...rows, Y: { rd: 25, link } } }))
        .toMatchObject({ outcome: 'authoring-error' });
    }
  });
});

describe('Query the quokka · authored seconds', () => {
  it('does not advance a clock beyond any pending snapshot, including the deadline', () => {
    for (let t = 2; t <= 182; t++) {
      const result = runEigrpTrial('pass', queryStart(t, null), query);
      expect(result.outcome).toBe(t > 181 ? 'rejected' : 'accepted');
      expect(result.events.map(e => e.type)).toEqual([
        'link.removed','link.lost','candidate.blocked','route.active','query.sent','query.acknowledged',
        ...t >= 91 ? ['sia-query.sent'] : [], ...t >= 92 ? ['sia-query.acknowledged'] : [],
        ...t >= 181 ? ['active.limit'] : [], ...t > 181 ? ['route.sia'] : [], 'prediction.checked',
      ]);
      expect(result.residual).toMatchObject({ route: 'active', priorFD: 30, pending: ['Z'], via: null, proof: [] });
    }
  });

  it('uses the new report only after the outstanding reply, preserving that peer’s link cost', () => {
    for (const stopAt of [3,90,91,92,180]) for (const via of ['Z','192.0.2.10']) {
      const init = queryStart(stopAt, 37);
      const answered = runEigrpTrial('pass', init, { ...query, prediction: { state: 'passive-after-reply', via } });
      expect(answered).toMatchObject({ outcome: 'accepted', residual: { route: 'passive', fd: 47, via: 'Z', pending: [] } });
      expect(answered.events.slice(-3,-1)).toMatchObject([{ type: 'reply.received', t: stopAt },
        { type: 'route.passive', t: stopAt, cd: 47 }]);
      for (const wrong of ['Y','192.0.2.6',null]) {
        expect(runEigrpTrial('pass', init, { ...query, prediction: { state: 'passive-after-reply', via: wrong } }))
          .toMatchObject(retry);
      }
    }
  });

  it('distinguishes no scheduled reply from invalid or unsupported schedules', () => {
    const normal = queryStart(4, 35);
    const validate = { type: 'validate-pass', remove: 'Y', thenLose: 'X' } as const;
    expect(runEigrpTrial('pass',normal,validate)).toMatchObject({
      outcome: 'observed', events: [], residual: { proof: [], scored: false },
    });
    for (const initial of [queryStart(1,null), queryStart(183,null), queryStart(181,35), queryStart(4,-1),
      { ...normal, replies: undefined }, { ...normal, stopAt: 6 }, { ...normal, siaReplies: normal.replies },
      { ...normal, replies: [...normal.replies, ...normal.replies] }, { ...normal, replies: [{ t: 4, from: 'Y', rd: 35 }] },
      { ...normal, topology: 'outside' }, { ...normal, proof: ['O11'] }]) {
      expect(runEigrpTrial('pass', initial, query)).toMatchObject(refused);
      expect(runEigrpTrial('pass', initial, validate)).toMatchObject(refused);
    }
  });
});

describe('Eddie’s boundary · assignment and proof isolation', () => {
  it('opens only on DUAL and leaves the tested configuration untouched on inspection', () => {
    for (const accord of accords) {
      const prior = hubStart(accord);
      expect(runEigrpTrial('hub',prior,{ type: 'inspect-assignment' })).toMatchObject({
        outcome: 'observed', events: [{ type: accord === 'DUAL' ? 'assignment.open' : 'assignment.closed' }],
        residual: { proof: prior.proof, scored: false, proposal: null, configuration: 'unchanged', queries: [] },
      });
    }
  });

  it('forwards to unrecognized spokes in wire order, independently of summary suppression', () => {
    const peers = ['East','West'] as const;
    for (let mask = 0; mask < 4; mask++) for (const summary of [true,false]) {
      const stubConnected = peers.filter((_,i) => mask & 1 << i).reverse();
      const proposal = { ...boundary, configure: { stubConnected, hubSummary: summary ? '10.20.0.0 255.255.0.0' : null } };
      const result = runEigrpTrial('hub', hubStart('DUAL'), proposal);
      expect(result.outcome).toBe(summary && mask === 3 ? 'accepted' : 'rejected');
      expect(result.events.filter(e => e.type === 'hub.query-sent').map(e => e.to))
        .toEqual(peers.filter(p => !stubConnected.includes(p)));
      expect(result.events.filter(e => e.type === 'hub.lookups')[0]!.rows.map(r => r.via))
        .toEqual(summary ? ['C','Null0','Null0','C'] : ['C','C','C','C']);
      if (result.outcome === 'rejected') expect(result.residual.proof).toEqual(['detour']);
    }
  });

  it('requires the detour and live accord before the matching field readings can be derived', () => {
    const policy = JSON.parse(readFileSync('src/services/wilderness-policy.generated.json','utf8')).steps['spec007:O11'];
    for (const accord of accords) {
      const linked = accord === 'Link-State';
      const before = structuredClone({ detour, boundary });
      const primary = replayPass(accord, { detour });
      const both = replayPass(accord, { detour, boundary });
      const field = policy['field-11'].find((p: { accord: string }) => p.accord === accord);
      const completed = linked ? primary : both;
      expect(completed.fields).toStrictEqual(field.fields);
      expect(completed.stub).toStrictEqual(linked ? null : policy['stub-summary'][0].fields);
      expect(field.basis).toEqual(linked ? [] : [{ subjectId: 'spec007:O11', stepId: 'stub-summary' }]);
      if (linked) {
        expect(both.boundary).toMatchObject({ outcome: 'observed', events: [{ type: 'assignment.closed' }],
          residual: { proposal: null, configuration: 'unchanged', queries: [] } });
        expect(both.stub).toBeNull();
        expect(both.fields).toBeNull();
      } else {
        expect(primary.fields).toBeNull();
        expect(replayPass(accord, { detour, boundary: { ...boundary, configure: { ...boundary.configure, hubSummary: null } } }))
          .toMatchObject({ fields: null, stub: null, boundary: { outcome: 'rejected', residual: { proof: ['detour'] } } });
      }
      expect(replayPass(accord, { detour: { ...detour, query: true }, boundary }))
        .toMatchObject({ fields: null, stub: null, boundary: null });
      expect({ detour, boundary }).toStrictEqual(before);
    }
  });

  it('cannot use unrelated, unsigned or forged prior work for O11', () => {
    for (const accord of [null,undefined,'dual','Link','',0]) {
      expect(replayPass(accord as never,{ detour, boundary })).toMatchObject({ fields: null, stub: null });
    }
    for (const answers of [null, {}, { boundary }, { detour, boundary, proof: ['detour'] },
      { detour: { type: 'read-topology', commands: ['show ip eigrp topology'] }, boundary },
      { detour, boundary: { type: 'inspect-assignment' } }, { detour, boundary: null }]) {
      expect(replayPass('DUAL', answers as never)).toMatchObject({ fields: null, stub: null });
    }
    for (const initial of [{ accord: 'DUAL', proof: [] }, { accord: 'DUAL', proof: ['detour','O11'] },
      { accord: 'Link-State', proof: ['detour'] }]) {
      expect(runEigrpTrial('hub', initial, boundary)).toMatchObject(refused);
    }
    for (const malformed of [{ ...boundary, retest: ['probe'] },
      { ...boundary, configure: { ...boundary.configure, stubConnected: ['West','West'] } },
      { ...boundary, configure: { ...boundary.configure, hubSummary: '10.20.0.1/16' } },
      { ...boundary, configure: { ...boundary.configure, hubSummary: '0.0.0.0/0' } }]) {
      expect(runEigrpTrial('hub', hubStart('DUAL'), malformed as never)).toMatchObject(refused);
    }
  });
});

describe('Classic optional calculation · no room proof', () => {
  const check = (submitted: unknown) => runEigrpTrial('metric', metricStart(), {
    type: 'calculate-classic', submitted: submitted as never,
  });
  it('checks both terms even when an incorrect split sums to the right integer', () => {
    for (const delta of [-1,0,1]) {
      const expected = delta === 0 ? 'accepted' : 'rejected';
      for (const submitted of [{ value: 3328 + delta, unit: 'classic' },
        { scaledBandwidth: 2560 + delta, scaledDelay: 768 - delta, unit: 'classic' }]) {
        expect(check(submitted)).toMatchObject({ outcome: expected, residual: { proof: [] } });
      }
    }
    expect(check({ value: 3328, unit: 'classic', ticks10Us: 30 })).toMatchObject(retry);
    expect(check({ value: 3328, unit: 'classic', minKbps: 1000 })).toMatchObject(retry);
  });
  it('refuses broken units, mixed answer formats and unsafe values', () => {
    expect(runEigrpTrial('metric',metricStart(),{ type: 'validate-metric' })).toMatchObject({
      outcome: 'observed', events: [], residual: { proof: [], scored: false },
    });
    for (const submitted of [null, {}, { unit: 'ticks', value: 3328 }, { value: 3328, unit: 'classic', scaledDelay: 768 },
      ...[-1, 2.5, NaN, Infinity, '3328', 2 ** 32].map(value => ({ value, unit: 'classic' }))]) {
      expect(check(submitted)).toMatchObject(refused);
    }
  });
});
