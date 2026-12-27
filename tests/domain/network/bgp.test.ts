// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  bazaarStart, bgpCouncil, bgpGates, nextHopStart, phoenixStart, runBgpTrial, stepBgpTrial, treatyStart,
  type BgpAction, type BgpProfile, type BgpResult,
} from '../../../src/domain/network/bgp.ts';

const bytes = readFileSync('tests/fixtures/spec007/T018/cases.json');
interface Trial {
  id: string; profile: BgpProfile; initial: unknown; action: BgpAction;
  expected: BgpResult & { alternatives: { case: string }[] };
}
const deck = JSON.parse(bytes.toString());
const trials: Trial[] = deck.cases;
const inspect = { type: 'inspect' } as const;
const observed = { outcome: 'observed', residual: { retry: false, saveChanged: false, credit: 'none' } };
const retry = { outcome: 'rejected', residual: { retry: true, saveChanged: false, credit: 'none' } };
const refused = { outcome: 'authoring-error', events: [{ type: 'exercise.refused', recover: 'replace-exercise' }],
  residual: { simulated: false, learnerFailure: false, completion: false, retry: false, saveChanged: false, credit: 'none' } };

describe('NW13 and NW14 v1 · T018', () => {
  it('binds the seven profiles, four opening exercises, event counts and alternative submissions', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('f89d3d5d1312a804b36687d119c3c0eb69b5525fd84dc61917ea59f3c55bd283');
    expect(trials).toHaveLength(76);
    expect(new Set(trials.map(c => c.profile)).size).toBe(7);
    expect(trials.flatMap(c => c.expected.events)).toHaveLength(639);
    expect(trials.flatMap(c => c.expected.alternatives)).toHaveLength(8);
    expect(deck.profiles.gates).toMatchObject(bgpGates);
    expect(deck.profiles.council).toMatchObject(bgpCouncil);
    for (const start of [bazaarStart(), nextHopStart(), nextHopStart(true), treatyStart(), treatyStart('Q'), phoenixStart()]) {
      expect(trials.map(c => c.initial)).toContainEqual(start);
    }
  });

  it.each(trials)('$id · ordered trace, exact verdict, reason and remaining state', ({ profile, initial, action, expected }) => {
    const before = structuredClone({ initial, action });
    const { alternatives, ...recording } = expected;
    const result = runBgpTrial(profile, initial, action);
    expect(result).toStrictEqual(recording);
    expect(runBgpTrial(profile, initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(result.residual)).toBe(true);
    expect(result.events.every(Object.isFrozen)).toBe(true);
    for (const link of alternatives) {
      const other = trials.find(c => c.id === link.case)!;
      expect(runBgpTrial(other.profile, other.initial, other.action)).toMatchObject({ outcome: 'accepted',
        residual: { credit: 'core-evidence' } });
    }
  });

  it('rewinds every trace one event at a time without leaking later observations, verdicts or credit', () => {
    for (const { profile, initial, action, expected } of trials) {
      if (expected.outcome === 'authoring-error') {
        expect(stepBgpTrial(profile, initial, 0, action)).toMatchObject(refused);
        continue;
      }
      expect(runBgpTrial(profile, initial, inspect)).toMatchObject(observed);
      const trace = expected.events.filter(e => e.type !== 'submission.checked');
      for (let count = trace.length; count >= 0; count--) {
        const step = stepBgpTrial(profile, initial, count, action);
        expect(step).toStrictEqual({ outcome: 'observed', events: trace.slice(0, count),
          residual: { ...observed.residual, finished: count === trace.length } });
      }
      expect(stepBgpTrial(profile, initial, trace.length + 1, action)).toMatchObject(refused);
    }
    expect(stepBgpTrial('gates', bazaarStart(), 4).events.at(-1)).toMatchObject({ by: 'A', atS: 2 });
    expect(stepBgpTrial('gates', bazaarStart(), 5).events.at(-1)).toMatchObject({ by: 'B', atS: 2 });
    expect(stepBgpTrial('council', treatyStart(), -1)).toMatchObject(refused);
  });
});

describe('The Bazaar · separate transport, OPEN and route usability', () => {
  it('uses the lower offer even when it comes from A and resets the two timers independently', () => {
    const start = bazaarStart();
    start.peers[0].open.holdS = 90;
    const result = runBgpTrial('gates', start, { type: 'repair', fault: 'B-expects-wrong-AS',
      setBRemoteFrom: 'A-OPEN.myAS', final: 'Established' });
    expect(result).toMatchObject({ outcome: 'accepted', residual: { atS: 9, negotiatedHoldS: 90,
      timers: { holdDueS: [99, 98], keepaliveDueS: [37, 39] } } });
    start.peers[0].open.holdS = 0;
    expect(result.events[2]).toMatchObject({ messages: [{ holdS: 90 }, { holdS: 180 }] });
    expect(runBgpTrial('gates', start, inspect)).toMatchObject(refused);
  });

  it('cannot repair a mismatch with another wrong AS even when the predicted ending matches', () => {
    const result = runBgpTrial('gates', bazaarStart(), { type: 'repair', fault: 'B-expects-wrong-AS',
      setBRemoteAs: 64511, final: 'Idle' });
    expect(result).toMatchObject(retry);
    expect(result.events.filter(e => e.type === 'NOTIFICATION.sent')).toMatchObject([
      { expectedAs: 64498, receivedAs: 64496 }, { expectedAs: 64511, receivedAs: 64496 },
    ]);
    expect(result.residual).toMatchObject({ state: ['Idle', 'Idle'], receivedPrefixes: [0, 0], timers: {} });
  });

  it('keeps the transport greeting unscored and requires the distinction between Cisco and RFC timers', () => {
    const start = bazaarStart();
    start.peers[1].remoteAs = 64496;
    start.suppliedTransport.pop();
    const result = runBgpTrial('gates', start, { type: 'compare-timers', negotiatedS: [60, 180],
      ciscoS: [30, 90], rfcSuggestedS: [60, 180] });
    expect(result).toMatchObject(retry);
    expect(result.events[1]).toMatchObject({ port: 179, assessed: false });
    expect(result.events.some(e => e['state'] instanceof Array && e['state'].includes('Active'))).toBe(false);
  });

  it('does not advance a retry before its deadline or invent a retry after success', () => {
    const start = bazaarStart();
    start.peers[1].remoteAs = 64496;
    expect(runBgpTrial('gates', start, inspect)).toMatchObject(refused);
    const suppliedTransport = [{ startS: 0, result: 'lost-before-receive' }, { startS: 121, result: 'up' }];
    expect(runBgpTrial('gates', { ...start, suppliedTransport }, inspect)).toMatchObject(refused);
  });

  it('budgets TTL in both directions and stops before claiming a session', () => {
    const hop = (ttl: number[]) => runBgpTrial('hops',
      { path: ['A', 'R', 'B'], endpoints: ['192.0.2.1', '203.0.113.2'], multihopTTL: ttl }, inspect);
    expect(hop([3, 2]).residual).toMatchObject({ canAttempt: true, sessionStarted: false });
    expect(hop([2, 1]).residual).toMatchObject({ canAttempt: false, sessionStarted: false });
    for (const ttl of [[0, 1], [1, 256], [2], [1, 1.1]]) expect(hop(ttl)).toMatchObject(refused);
  });

  it('excludes the local AS at either end of the received suffix, with or without a rewrite', () => {
    for (const path of [[64497, 64496], [64497, 64499, 64496, 64499, 64498]]) {
      const input = nextHopStart();
      input.update.asPath = path;
      input.nextHopSelf = true;
      const result = runBgpTrial('paths', input, { type: 'predict-use', speaker: 'A', usable: false });
      expect(result).toMatchObject({ outcome: 'accepted', residual: { established: true, aSelected: null, iReceived: [] } });
      expect(result.events[1]).toMatchObject({ reason: 'local-AS-loop' });
    }
    const clear = nextHopStart();
    clear.update.asPath = [64497, 64497, 64498];
    clear.nextHopSelf = true;
    expect(runBgpTrial('paths', clear, { type: 'predict-use', nextHop: '203.0.113.1', usable: true }))
      .toMatchObject({ outcome: 'accepted', residual: { iSelected: '198.51.100.0/24' } });
  });

  it('requires the exact inherited next hop and the effect of either repair', () => {
    const start = nextHopStart();
    expect(runBgpTrial('paths', start, { type: 'predict-use', nextHop: '203.0.113.1', usable: false })).toMatchObject(retry);
    expect(runBgpTrial('paths', start, { type: 'fix-reach', change: 'A-next-hop-self', usable: false })).toMatchObject(retry);
    expect(runBgpTrial('paths', { ...start, iRoutes: [] }, inspect)).toMatchObject(refused);
    expect(runBgpTrial('paths', start, { type: 'fix-reach', change: 'I-add-route', usable: true,
      route: { prefix: '192.0.2.0/30', via: '203.0.113.2', source: 'IGP' } })).toMatchObject(refused);
  });
});

describe('Parliament · one prefix per ballot', () => {
  it('preserves the first deciding fact when reversing, renaming and identifying by address', () => {
    let pairs = 0;
    const attributes = new Set();
    for (const { profile, initial, action, expected } of trials) {
      if (profile !== 'council' || expected.outcome !== 'accepted' || !('decisive' in action)) continue;
      const ballot = structuredClone(initial) as ReturnType<typeof treatyStart>;
      const winner = ballot.paths.find(p => p.id === expected.residual['selected'])!;
      ballot.paths.reverse();
      for (const path of ballot.paths) {
        const name = 'Other' + path.id;
        if (ballot.incumbent === path.id) ballot.incumbent = name;
        path.id = name;
      }
      const choice = winner.neighbor ? { neighbor: winner.neighbor } : { path: winner.id };
      const result = runBgpTrial('council', ballot, { type: action.type, ...choice, decisive: action.decisive });
      expect(result).toMatchObject({ outcome: 'accepted', residual: { selected: winner.id, decision: action.decisive } });
      attributes.add(action.decisive);
      ++pairs;
    }
    expect(pairs).toBe(24);
    expect(attributes).toEqual(new Set(bgpCouncil.decisionOrder));
  });

  it('requires both the route and reason and applies removal to the actual neighbor AS', () => {
    const input = treatyStart('Q');
    expect(runBgpTrial('council', input, { type: 'choose', path: 'Q', decisive: 'asLength' })).toMatchObject(retry);
    expect(runBgpTrial('council', input, { type: 'choose', path: 'P', decisive: 'localPref' })).toMatchObject(retry);
    input.paths[1].id = 'River';
    input.incumbent = 'River';
    const changed = runBgpTrial('council', input, { type: 'remove-treaty', neighbor: '192.0.2.2', decisive: 'asLength' });
    expect(changed).toMatchObject({ outcome: 'accepted', residual: { selected: 'P', localPref: [100, 100] } });
    expect(changed.events[4]).toMatchObject({ type: 'policy.removed', path: 'River' });
    expect(input.paths[1].localPref).toBe(200);
  });

  it('skips unequal MEDs across AS boundaries, then ranks IDs as unsigned addresses', () => {
    const { paths: [a, b] } = treatyStart();
    const paths = [{ ...a, routerId: '203.0.113.9', med: 0xffffffff },
      { ...b, routerId: '203.0.113.10', med: 0, asPath: [65551, 64498], localPref: 100 }];
    const result = runBgpTrial('council', { paths, policy: 'default', incumbent: null },
      { type: 'choose', path: 'P', decisive: 'routerId' });
    expect(result).toMatchObject({ outcome: 'accepted', residual: { credit: 'station-only' } });
    expect(result.events).toContainEqual({ type: 'comparison', attribute: 'med', values: [0xffffffff, 0],
      result: 'skipped', reason: 'different-neighbor-AS' });
  });

  it('checks the supplied cost before ranking a high Weight and never filters by origin status', () => {
    const { paths: [a, b] } = treatyStart();
    const paths = [{ ...a, igpCost: null, weight: 65535 }, { ...b, asPath: [64499, 65536] }];
    const result = runBgpTrial('council', { paths, policy: 'treaty', incumbent: null }, inspect);
    expect(result.events[2]).toMatchObject({ originAs: 65536, state: 'Invalid', policyEffect: 'none' });
    expect(result.residual).toMatchObject({ eligible: ['Q'], selected: 'Q', decision: 'reachable' });
    expect(runBgpTrial('council', { paths: paths.map(p => ({ ...p, igpCost: null })), policy: 'treaty', incumbent: null },
      inspect)).toMatchObject(refused);
  });

  it('refuses ambiguous comparison inputs and inconsistent imported attributes before exposing a ballot', () => {
    const start = treatyStart();
    const [a, b] = start.paths;
    for (const change of [{ id: a.id }, { neighbor: a.neighbor }, { session: 'local' }, { localPref: 100 },
      { weight: 65536 }, { weight: -1 }, { med: 0x100000000 }, { origin: 'X' }, { igpCost: NaN },
      { receivedS: 1001 }, { aigp: 1 }, { asPath: [64499, 64496, 64498] }, { asPath: [64499, 64512] },
      { nextHop: '239.0.0.2' }, { clusterList: ['192.0.2.10'] }, { originatorId: '192.0.2.10' }]) {
      expect(runBgpTrial('council', { ...start, paths: [a, { ...b, ...change }] }, inspect), JSON.stringify(change))
        .toMatchObject(refused);
    }
    for (const change of [{ incumbent: 'lost' }, { policy: 'any' }, { paths: [a, b, a] },
      { exporter: 64499, learned: [64510, 64498], additionalCopies: 1 }]) {
      expect(runBgpTrial('council', { ...start, ...change }, inspect)).toMatchObject(refused);
    }
  });
});

describe('The Phoenix and optional distribution stations', () => {
  it('keeps subnets, siblings and covering authorizations distinct at both length boundaries', () => {
    const records = [
      { id: 'all', prefix: '10.0.0.0/8', maxLength: 24, asn: 65536 },
      { id: 'upper', prefix: '10.1.2.128/25', maxLength: 32, asn: 65551 },
    ];
    const routes = [
      { id: 'equal', prefix: '10.1.2.0/24', originAs: 65536 },
      { id: 'lower', prefix: '10.1.2.0/25', originAs: 65551 },
      { id: 'upper', prefix: '10.1.2.128/25', originAs: 65551 },
      { id: 'last', prefix: '10.1.2.255/32', originAs: 65551 },
      { id: 'next', prefix: '10.1.3.0/32', originAs: 65551 },
      { id: 'other', prefix: '172.16.0.0/12', originAs: 65536 },
    ];
    const result = runBgpTrial('phoenix', { records, routes }, { type: 'label-origins', claims: {
      equal: 'Valid', lower: 'Invalid', upper: 'Valid', last: 'Valid', next: 'Invalid', other: 'NotFound',
    } });
    expect(result).toMatchObject({ outcome: 'accepted', residual: { credit: 'station-only', filtered: [],
      selectionPerformed: false, pathTrustInferred: false } });
    expect(result.events[0]).toMatchObject({ covering: ['all'] });
    expect(result.events[3]).toMatchObject({ covering: ['all', 'upper'], matching: ['upper'] });
    expect(runBgpTrial('phoenix', { records: [], routes }, inspect).events.every(e => e['state'] === 'NotFound')).toBe(true);
  });

  it('rejects invalid or ambiguous worksheets before scoring a learner', () => {
    const { records, routes } = phoenixStart();
    for (const change of [{ maxLength: 23 }, { maxLength: 33 }, { maxLength: 24.5 }, { prefix: '198.51.100.1/24' },
      { prefix: '198.51.100.0/23' }, { asn: 0 }, { asn: 65552 }, { id: '__proto__' }]) {
      expect(runBgpTrial('phoenix', { records: [{ ...records[0], ...change }], routes }, inspect)).toMatchObject(refused);
    }
    for (const change of [{ records: [...records, ...records] }, { routes: [...routes, ...routes] },
      { routes: [] }, { routes: new Array(1) }, { routes: [{ ...routes[0], prefix: '198.51.100.128/24' }] }]) {
      expect(runBgpTrial('phoenix', { records, routes, ...change }, inspect)).toMatchObject(refused);
    }
    expect(runBgpTrial('phoenix', { records, routes }, { type: 'label-origins', claims: { match: 'Valid' } }))
      .toMatchObject(refused);
  });

  it('avoids echoing a route to its originator and preserves the existing cluster list', () => {
    const input = { sender: 'M', reflectionEnabled: true, clusterList: ['192.0.2.55'], originatorId: '192.0.2.41' };
    const result = runBgpTrial('reflector', input, { type: 'predict-recipients', peers: ['T', 'N'] });
    expect(result).toMatchObject({ outcome: 'accepted', residual: { advertisedTo: ['N', 'T'], addedSessions: [] } });
    expect(result.events[1]).toMatchObject({ originatorId: '192.0.2.41', clusterList: ['192.0.2.40', '192.0.2.55'] });
    expect(runBgpTrial('reflector', { ...input, originatorId: '192.0.2.40' }, inspect).residual)
      .toMatchObject({ locRib: [], advertisedTo: [] });
    expect(runBgpTrial('reflector', { ...input, sender: 'RR' }, inspect)).toMatchObject(refused);
  });

  it('keeps the confederation external identity separate from internal member IDs', () => {
    const start = { prefix: '198.51.100.0/24', atWest: { asSequence: [64498], confedSequence: [] } };
    expect(runBgpTrial('crabs', start, { type: 'identify-as', westSeenAtEast: 64503, eastSeenAtA: 64503 })).toMatchObject(retry);
    expect(runBgpTrial('crabs', { ...start, atWest: { asSequence: [64498], confedSequence: [64502] } }, inspect))
      .toMatchObject(refused);
  });

  it('refuses foreign profiles, missing controls, extra fields and sparse arrays', () => {
    for (const { profile, initial, action } of trials.filter(t => t.expected.outcome === 'accepted')) {
      expect(runBgpTrial(profile, { ...initial as object, verdict: 'accepted' }, action)).toMatchObject(refused);
      expect(runBgpTrial(profile, initial, { ...action, credit: 'core-evidence' } as unknown as BgpAction)).toMatchObject(refused);
      expect(runBgpTrial(profile, initial, { type: action.type } as BgpAction)).toMatchObject(refused);
    }
    expect(runBgpTrial('missing' as BgpProfile, {}, inspect)).toMatchObject(refused);
    expect(runBgpTrial('council', { ...treatyStart(), paths: new Array(2) }, inspect)).toMatchObject(refused);
    expect(runBgpTrial('gates', null, inspect)).toMatchObject(refused);
    expect(runBgpTrial('gates', bazaarStart(), { type: 'inspect', card: 'show ip bgp' })).toMatchObject(refused);
  });

  it('refuses damaged controls without treating an out-of-model option as a learner error', () => {
    const start = bazaarStart();
    const damaged = [
      { type: 'diagnose', fault: 'unknown', final: 'Idle' },
      { type: 'diagnose', fault: 'B-expects-wrong-AS', final: 'HalfOpen' },
    ];
    for (const action of damaged) expect(runBgpTrial('gates', start, action as BgpAction)).toMatchObject(refused);
    expect(runBgpTrial('paths', nextHopStart(), { type: 'predict-use', nextHop: 'I', usable: false })).toMatchObject(refused);
    expect(runBgpTrial('council', treatyStart(), { type: 'choose', neighbor: '', decisive: 'asLength' }))
      .toMatchObject(refused);
  });

  it('refuses each individual property and array-slot omission from every successful submission', () => {
    let edits = 0;
    for (const { profile, initial, action, expected } of trials) {
      if (expected.outcome !== 'accepted') continue;
      const copy = structuredClone({ initial, action });
      function omit(input: unknown) {
        if (!input || typeof input !== 'object') return;
        const record = input as Record<string, unknown>;
        for (const [key, value] of Object.entries(record)) {
          delete record[key];
          expect(runBgpTrial(profile, copy.initial, copy.action)).toMatchObject(refused);
          ++edits;
          record[key] = value;
          omit(value);
        }
      }
      omit(copy.initial);
      omit(copy.action);
    }
    expect(edits).toBe(1630);
  });
});
