// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  runStaticTrial, replayRoad, roadStart, roadRoutes, biffStart, crossingStart, roadStation,
  type StaticAction, type StaticProfile, type RoadStep,
} from '../../../src/domain/network/static.ts';
import deck from '../../fixtures/spec007/T013/cases.json' with { type: 'json' };

interface Trial {
  id: string;
  profile: StaticProfile;
  initial: unknown;
  action: StaticAction;
  expected: { alternatives: { case?: string }[]; residual: { proof: string | null } };
}

const trials = deck.cases as unknown as Trial[];
const rehearsal = trials[0]!.action as { type: 'rehearse'; steps: RoadStep[] };
const objective = 'spec007:O06';
const refused = { outcome: 'authoring-error', residual: { started: false, learnerFailure: false, proof: null,
  saveWrite: false, retain: 'prior-state', canExit: true } };

describe('NW06 v1 · T013 independent recordings', () => {
  it('keeps the original cases and configured rows', () => {
    const bytes = readFileSync('tests/fixtures/spec007/T013/cases.json');
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('ae1c5f8b02efd1bdee2ade0d3e04669314e0428fc2fb3b49dae4d90f3a5da1df');
    expect(trials).toHaveLength(35);
    expect(roadRoutes).toStrictEqual(deck.profiles.road.tables.statics);
    expect(Object.isFrozen(roadRoutes.T)).toBe(true);
  });

  it.each(trials)('$id all events, times, reasons, final facts and proof', ({ profile, initial, action, expected }) => {
    const original = structuredClone({ initial, action });
    const result = runStaticTrial(profile, initial, action);
    // The links between exercises are test metadata. No case ID enters the simulation.
    const { alternatives, ...reading } = expected;
    expect(result).toStrictEqual(reading);
    expect(runStaticTrial(profile, initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(original);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(result.events)).toBe(true);
    expect(Object.isFrozen(result.residual)).toBe(true);
    for (const { case: id } of alternatives) {
      if (!id) continue;
      const sibling = trials.find(t => t.id === id)!;
      expect(runStaticTrial(sibling.profile, sibling.initial, sibling.action)).toMatchObject({
        outcome: 'accepted', residual: { proof: expected.residual.proof },
      });
    }
  });
});

describe('W06 · untimed steps, same simulation at each stop', () => {
  const start = roadStart('IC-E1');
  it('can pause at each action without a verdict and resume from the same input', () => {
    const complete = replayRoad(rehearsal.steps, start);
    expect(complete.residual.proof).toBe(objective);
    for (let end = 0; end < rehearsal.steps.length; end++) {
      const snapshot = replayRoad(rehearsal.steps.slice(0, end), start);
      expect(snapshot).toMatchObject({ outcome: 'observed', residual: { proof: null, saveWrite: false } });
      expect(snapshot.events).toStrictEqual(complete.events.slice(0, snapshot.events.length));
    }
    expect(replayRoad(rehearsal.steps, start)).toStrictEqual(complete);
  });

  it.each(['direct', 'dead-letter', 'IC-E2'] as const)('supports %s without a Bailiff claim', origin => {
    const changed = rehearsal.steps.filter(s => s.type !== 'choose' && s.type !== 'read')
      .map(s => ({ ...s, at: s.at + 9 }));
    const result = replayRoad(changed, roadStart(origin, 'policy'));
    expect(result).toMatchObject({ outcome: 'accepted', residual: { origin, proof: objective,
      observations: { primaryReply: 3129, coveredReply: 3229, discard: 3309 } } });
    expect(result.residual).not.toHaveProperty('spareRoad');
  });

  it.each([0, 1, 2, 4, 5, 8, 9, 11, 13, 14])('cannot substitute a guessed report for missing action %i', index => {
    const result = replayRoad(rehearsal.steps.filter((_, i) => i !== index), start);
    expect(result).toMatchObject({ outcome: 'rejected', residual: { proof: null, retry: true } });
  });

  it('requires the reported path, a fresh summary and an independent monitor throughout', () => {
    const before = rehearsal.steps.slice(0, -1);
    const report = rehearsal.steps.at(-1)!;
    if (report.type !== 'report') throw new Error('missing independent report');
    const changed: RoadStep[][] = [
      [...before, { ...report, restored: 'Spare' }],
      [...before, { ...report, child: 'discard' }],
      [...before, { at: 3350, type: 'remove', row: 'N' }, { at: 3360, type: 'restore', row: 'N' }, report],
      [...before, { at: 3350, type: 'break' }, { at: 3360, type: 'repair' }, report],
      [...before, { at: 3350, type: 'switchPin', to: 'shared' }, report],
      [...before.slice(0, 6), { at: 1230, type: 'switchPin', to: 'shared' }, ...before.slice(6), report],
      [...before.slice(0, 8), { at: 2295, type: 'send', packet: 'letter' }, ...before.slice(9), report],
    ];
    for (const steps of changed) {
      expect(replayRoad(steps, start)).toMatchObject({ outcome: 'rejected', residual: { retry: true, proof: null } });
    }
  });

  it('samples the timeout and the actual reply at the exact virtual deadline', () => {
    const steps: RoadStep[] = [{ at: 110, type: 'break' }, { at: 1199, type: 'read' }, { at: 1200, type: 'read' },
      { at: 1234, type: 'repair' }, { at: 2019, type: 'read' }, { at: 2020, type: 'read' }];
    const result = replayRoad(steps, roadStation('B2'));
    const cards = result.events.filter(e => e.type === 'card');
    expect(cards.map(e => e['rows'])).toStrictEqual(['T', 'B2', 'B2', 'T'].map(id => [id, 'H', 'C', 'N', 'D']));
    expect(result.residual).toMatchObject({ track1: 'up', lastSla: 2020, proof: null });
    expect(Object.isFrozen(cards[0]!['rows'])).toBe(true);
  });

  it('keeps a dropped echo lost even if repair precedes timeout', () => {
    const steps: RoadStep[] = [{ at: 990, type: 'break' }, { at: 1005, type: 'repair' }, { at: 1200, type: 'advance' }];
    expect(replayRoad(steps, roadStation())).toMatchObject({ outcome: 'observed',
      residual: { bridge: 'up', track1: 'down', installed24: ['B10'] } });
  });

  it('can inspect before the reply without mistaking a packet in flight for a successful delivery', () => {
    const prefix = rehearsal.steps.slice(0, 11);
    const pending = replayRoad([...prefix, { at: 3019, type: 'advance' }], start);
    expect(pending.residual).toMatchObject({ pending: { replyDue: 3020, timeoutAt: 3200, sequence: 3000 },
      proof: null, track1: 'down', installed24: ['B10'] });
    expect(pending.events.some(e => e.at > 3019)).toBe(false);
    expect(replayRoad([...prefix, { at: 3020, type: 'advance' }], start).residual)
      .toMatchObject({ track1: 'up', installed24: ['T'], proof: null });
  });

  it('distinguishes actual tracked recovery in isolation from the complete core proof', () => {
    const steps: RoadStep[] = [{ type: 'break', at: 100 }, { type: 'repair', at: 1250 }];
    const check = (at: number, because: string) => replayRoad([...steps,
      { at, type: 'predict', primary: 'recovered', because }], roadStation());
    expect(check(2019, 'primary-echo').outcome).toBe('rejected');
    expect(check(2020, 'letter-replied').outcome).toBe('rejected');
    expect(check(2020, 'primary-echo')).toMatchObject({ outcome: 'accepted', residual: { proof: null } });
  });

  it('accepts a corrected recovery exercise only once a primary reply can be observed', () => {
    const exercise = { ...roadStation(), at: 2250, bridge: 'down', track1: 'down', lastSla: 2200, installed24: ['B10'],
      required: 'prove-recovery' };
    const validate = (endAt: number) => runStaticTrial('road', { ...exercise, endAt, authoredSteps: [
      { type: 'repair', at: 2300 }, { type: 'report', at: endAt, primary: 'recovered' },
    ] }, { type: 'validate' });
    expect(validate(3019)).toMatchObject({ ...refused, reason: 'recovery-proof-has-no-post-repair-probe' });
    expect(validate(3020)).toMatchObject({ outcome: 'observed', residual: { proof: null, started: false } });
  });

  it('denies proof outside a core rehearsal and keeps inspection read-only', () => {
    expect(runStaticTrial('road', start, { type: 'submit', steps: rehearsal.steps }).residual.proof).toBeNull();
    expect(runStaticTrial('road', start, { type: 'observe', steps: rehearsal.steps })).toMatchObject(refused);
  });
});

describe('NW06 · station comparisons and invalid inputs', () => {
  const answer = (steps: RoadStep[], initial = roadStation()) => runStaticTrial('road', initial, { type: 'submit', steps });
  it('recognizes named next hops and unordered but complete sets', () => {
    expect(answer([{ at: 100, type: 'break' }, { at: 1205, type: 'predict', nextHop: 'Spare' }]).outcome).toBe('accepted');
    expect(answer([{ at: 100, type: 'break' }, { at: 1199, type: 'predict', nextHop: 'Spare' }]).outcome).toBe('rejected');
    const classify = { at: 60, type: 'predict', default: 'D', host: 'H', serviceNetwork: 'T' } as const;
    expect(answer([{ ...classify, fullySpecified: ['C', 'H'] }]).outcome).toBe('accepted');
    expect(answer([{ ...classify, fullySpecified: ['H', 'H'] }]).outcome).toBe('rejected');
    const failure = { at: 100, type: 'break' } as const;
    const claim = { at: 1220, type: 'predict', healthy: ['T', 'B1'], failed: ['B1'] } as const;
    expect(answer([failure, claim], roadStation('B1')).outcome).toBe('accepted');
    expect(answer([failure, { ...claim, failed: ['T'] }], roadStation('B1')).outcome).toBe('rejected');
  });

  it('computes a changed BFD detection period and honors equivalent claims', () => {
    const biff = { ...biffStart('adjacent'), peerDetectMult: 2, localDetectMult: 9, localRequiredMinRx: 90 };
    for (const claim of [{ downAt: 180 }, { downAtSeconds: '0.180' }]) {
      expect(runStaticTrial('biff', biff, { type: 'predict', readAt: [179, 180], claim })).toMatchObject({
        outcome: 'accepted', residual: { session: 'down', deadline: null, proof: null },
      });
    }
    expect(runStaticTrial('biff', biff, { type: 'predict', readAt: [179], claim: { downAt: 180 } }).outcome)
      .toBe('rejected');
    expect(runStaticTrial('biff', biffStart('far'), { type: 'predict', readAt: [300],
      claim: { session: 'up', scope: 'Gary-to-203.0.113.2' } }).outcome).toBe('accepted');
    expect(runStaticTrial('biff', { ...biffStart('far'), validControls: [0] }, { type: 'predict', readAt: [300],
      claim: { session: 'down', scope: 'adjacent' } })).toMatchObject(refused);
  });

  it('uses negotiated overhead for a different excess and accepts the IPCP explanation', () => {
    const native = crossingStart('native');
    expect(runStaticTrial('crossing', native, { type: 'negotiate', checkBytes: null,
      claim: { first: 'lcp', addressSource: 'ipcp', address: '203.0.113.30' } }).outcome).toBe('accepted');
    for (const overByBytes of [1, 7]) {
      const result = runStaticTrial('crossing', crossingStart('pppoe'), { type: 'negotiate', checkBytes: 1499,
        claim: { overByBytes } });
      expect(result.outcome).toBe(overByBytes === 7 ? 'accepted' : 'rejected');
      expect(result.residual).toMatchObject({ ticketCredit: false, proof: null, ipv6Score: false });
    }
  });

  it('requires complete PPP explanations or a distinct size judgment', () => {
    const negotiate = (media: 'native' | 'pppoe', claim: object) => runStaticTrial('crossing', crossingStart(media),
      { type: 'negotiate', checkBytes: media === 'native' ? null : 1492, claim });
    for (const media of ['native', 'pppoe'] as const) {
      for (const claim of [{}, { address: '203.0.113.30' }, { first: 'lcp' }, { addressSource: 'ipcp' },
        { mtuBytes: media === 'pppoe' ? 1492 : 1500 }, { fits: true, address: '203.0.113.30' }]) {
        expect(negotiate(media, claim).outcome).not.toBe('accepted');
      }
    }
    expect(negotiate('pppoe', { fits: true }).outcome).toBe('accepted');
  });

  it('never interprets malformed clocks, actions, states or conflicting answers as progress', () => {
    const start = roadStart();
    for (const altered of [{ lastSla: 20 }, { track1: 'up' }, { installed24: ['T'] }, { primary: 'constructor' },
      { localPeer: 'down' }, { proof: objective }, { origin: 'IC-E3' }, { at: Infinity }, { pin: 'shared' }]) {
      expect(runStaticTrial('road', { ...start, ...altered }, rehearsal)).toMatchObject(refused);
    }
    for (const steps of [[{ type: 'read', at: 4000 }], [{ type: 'send', at: 0, packet: 'probe' }],
      [{ type: 'send', at: 0, packet: 'toString' }], [{ type: 'break', at: 0, proof: objective }],
      [{ type: 'read', at: 3 }, { type: 'read', at: 2 }], [{ type: 'advance', at: 2.5 }], [null],
      [{ type: 'predict', nextHop: 'Primary', installed24: ['T'], at: 30 }]]) {
      expect(runStaticTrial('road', start, { type: 'submit', steps } as StaticAction)).toMatchObject(refused);
    }
    for (const change of [{ peerDetectMult: 0 }, { validControls: [0, 100] }, { peerDesiredMinTx: NaN }]) {
      expect(runStaticTrial('biff', { ...biffStart('adjacent'), ...change },
        { type: 'predict', readAt: [300], claim: { downAt: 300 } })).toMatchObject(refused);
    }
    expect(runStaticTrial('crossing', { ...crossingStart('pppoe'), session: 6 },
      { type: 'negotiate', checkBytes: 1492, claim: { fits: true } })).toMatchObject(refused);
  });

  it('keeps damaged fields out of O06 across the original case inputs', () => {
    let checked = 0;
    const credited: string[] = [];
    for (const { id, profile, initial, action } of structuredClone(trials)) {
      function vary(value: unknown, path: string) {
        if (value === null || typeof value !== 'object') return;
        const fields = value as Record<string, unknown>;
        for (const [key, original] of Object.entries(fields)) {
          if (original === null) continue;
          const name = path + '.' + key;
          vary(original, name);
          for (const replacement of [null, {}, [], false, 0, NaN, undefined]) {
            if (replacement === original) continue;
            if (replacement === undefined) delete fields[key];
            else fields[key] = replacement;
            const result = runStaticTrial(profile, initial, action);
            checked++;
            if (result.residual.proof) credited.push(id + name + '=' + String(replacement));
            fields[key] = original;
          }
        }
      }
      vary(initial, '.initial');
      vary(action, '.action');
    }
    expect(checked).toBe(6572);
    // Sending before the cut at ms 0 instead of ms 40 is still valid on both paths.
    expect(credited).toStrictEqual(['NW06.rehearsal.host.action.steps.0.at=0', 'NW06.rehearsal.policy.action.steps.0.at=0']);
  });
});
