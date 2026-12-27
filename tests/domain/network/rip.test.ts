// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  creekStart, forkStart, linksStart, maskStation, ripTransport, runRipTrial, silenceStart, villagesStart,
  type RipAction, type RipProfile,
} from '../../../src/domain/network/rip.ts';

const bytes = readFileSync('tests/fixtures/spec007/T014/cases.json');
interface Trial {
  id: string; profile: RipProfile; initial: unknown; action: RipAction;
  expected: { alternatives: { case: string }[]; events: unknown[]; residual: { proof: unknown } };
}
const trials = JSON.parse(bytes.toString()).cases as Trial[];
const refused = { outcome: 'authoring-error', residual: { started: false, changedTables: [], proof: null,
  retry: false, saveWrites: 0, learnerFailure: false, repairContent: true } };
const observe = { outcome: 'observed', residual: { proof: null, retry: false, saveWrites: 0 } };
const retry = { outcome: 'rejected', residual: { proof: null, retry: true, saveWrites: 0 } };

describe('NW07–08 v1 · original T014 recordings', () => {
  it('pins the complete reviewed deck and exercise inputs', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('a05333703ef2b240b49dbd26714cea10297496f6b7b48c2280511d4ecde28704');
    expect(trials).toHaveLength(44);
    expect(trials.flatMap(c => c.expected.events)).toHaveLength(670);
    expect(trials.filter(c => c.expected.residual.proof)).toHaveLength(10);
    const { creek, villages } = JSON.parse(bytes.toString()).profiles;
    expect(creek).toMatchObject(ripTransport.creek);
    expect(villages).toMatchObject(ripTransport.villages);
    for (const initial of [creekStart(), creekStart('omit'), creekStart('poison-reverse'), creekStart('off', 0),
      silenceStart(), linksStart(), villagesStart(60), villagesStart(90), maskStation(), maskStation('manual-R'),
      forkStart('L', 'L'), forkStart('R', 'R')]) {
      expect(trials.map(c => c.initial)).toContainEqual(initial);
    }
  });

  it('denies proof after loss of any required member of a successful trial', () => {
    function* omitted(row: object): Generator<object> {
      for (const [key, value] of Object.entries(row)) {
        const shorter = structuredClone(row) as Record<string, unknown>;
        delete shorter[key];
        yield shorter;
        if (value && typeof value === 'object') {
          for (const changed of omitted(value)) {
            const copy = structuredClone(row) as Record<string, unknown>;
            copy[key] = changed;
            yield copy;
          }
        }
      }
    }
    for (const c of trials.filter(t => t.expected.residual.proof)) {
      for (const input of omitted({ initial: c.initial, action: c.action })) {
        const { initial, action } = input as Pick<Trial, 'initial' | 'action'>;
        expect(runRipTrial(c.profile, initial, action)).toMatchObject(refused);
      }
    }
  });

  it.each(trials)('$id · events, residual, retry, proof and alternatives', ({ profile, initial, action, expected }) => {
    const snapshot = structuredClone({ initial, action });
    const result = runRipTrial(profile, initial, action);
    const { alternatives, ...recording } = expected;
    expect(result).toStrictEqual(recording);
    expect(runRipTrial(profile, initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(snapshot);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(result.events)).toBe(true);
    expect(Object.isFrozen(result.residual)).toBe(true);
    for (const alt of alternatives) {
      const sibling = trials.find(c => c.id === alt.case)!;
      expect(runRipTrial(sibling.profile, sibling.initial, sibling.action)).toMatchObject({
        outcome: 'accepted', residual: { proof: expected.residual.proof },
      });
    }
  });
});

describe('Crooked Creek · pausing the same virtual clock', () => {
  it.each(['off', 'omit', 'poison-reverse'] as const)('replays each second under %s', horizon => {
    const start = creekStart(horizon);
    const complete = runRipTrial('creek', start, { type: 'inspect' });
    for (let through = 0; through <= 31; through++) {
      const paused = runRipTrial('creek', start, { type: 'inspect', through });
      expect(paused).toMatchObject(observe);
      const history = complete.events.filter(e => e.t <= through && e.type !== 'card.read');
      expect(paused.events.slice(0, -3)).toStrictEqual(history);
      expect(paused.residual).toMatchObject({ t: through, table: history.at(-1)!['table'] });
      expect(paused.events.slice(-3).map(e => e.t)).toEqual([through, through, through]);
    }
  });

  it('distinguishes a finite loop, capped cost, poisoning and rediscovery before deletion', () => {
    const at = (through: number) => runRipTrial('creek', creekStart(), { type: 'inspect', through }).residual;
    expect(at(0)).toMatchObject({ table: { C: [16, 'connected', null, null, 120] } });
    expect(at(1)).toMatchObject({ table: { C: [3, 'B', '203.0.113.1', 181, null] },
      networkReachable: false, pendingTriggers: [{ router: 'B', at: 3 }] });
    expect(at(23)).toMatchObject({ table: { C: [15, 'B', '203.0.113.1', 203, null] } });
    expect(at(25)).toMatchObject({ table: { B: [16, 'C', '203.0.113.2', null, 145] } });
    expect(at(31)['table']).toEqual(at(27)['table']);
    expect(Object.isFrozen(at(1)['table'])).toBe(true);
  });

  const boundary = { lastFinite: 15, infinity: 16, usableAtInfinity: false };
  it('grades a valid count prediction without awarding the remedy', () => {
    const step = { type: 'step', firstInvalidAfterCount: 'r13.CB', ...boundary } as const;
    expect(runRipTrial('creek', creekStart(), step)).toMatchObject({ outcome: 'accepted', residual: { proof: null } });
    for (const edit of [{ lastFinite: 16 }, { infinity: 17 }, { usableAtInfinity: true }, { firstInvalidAfterCount: 'r13.AB' }]) {
      expect(runRipTrial('creek', creekStart(), { ...step, ...edit })).toMatchObject(retry);
    }
  });

  it('requires both matching witnesses and the boundary, even for mixed representations', () => {
    const start = creekStart('omit');
    const reverse = { round: 1, direction: 'BC', metric: null };
    const claim = { type: 'stop-loop', handling: 'omit', reverse, breaking: 'r1.CB', ...boundary } as const;
    expect(runRipTrial('creek', start, claim).residual.proof).toMatchObject({ objective: 'spec007:O07' });
    for (const edit of [{ reverse: { ...reverse, metric: 16 } }, { reverse: 'r2.BC' }, { breaking: 'r2.BA' },
      { breaking: { round: 1, direction: 'CB', metric: 15 } }, { lastFinite: 14 }, { infinity: 15 }, { usableAtInfinity: true }]) {
      expect(runRipTrial('creek', start, { ...claim, ...edit })).toMatchObject(retry);
    }
    expect(runRipTrial('creek', creekStart(), claim).residual.proof).toBeNull();
  });

  it('samples immediately before, at and after expiry and deletion without requiring an answer', () => {
    for (const through of [0, 179, 180, 181, 299, 300, 301, 330]) {
      const paused = runRipTrial('silence', silenceStart(), { type: 'inspect', through });
      expect(paused).toMatchObject(observe);
      expect(paused.residual).toMatchObject({ t: through, row:
        through < 180 ? { metric: 3, timeoutAt: 180 } : through < 300 ? { metric: 16, deleteAt: 300 } : null });
      expect(paused.events.every(e => e.t <= through)).toBe(true);
    }
  });

  it('uses hops even for reversed offers, changed speeds and an unusable candidate', () => {
    for (const newer of [4, 14, 15, 16]) {
      const offers = [{ direction: 'CB', metric: newer, Mbps: 10000 }, { direction: 'AB', metric: 1, Mbps: 1 }];
      for (const order of [offers, [...offers].reverse()]) {
        expect(runRipTrial('links', { ...linksStart(), offers: order }, { type: 'choose-path', via: 'A', basis: 'hops' }))
          .toMatchObject({ outcome: 'accepted', residual: { proof: null, metric: 2, via: '198.51.100.1' } });
      }
    }
  });
});

describe('Missing Masks · cold boards and directional repair', () => {
  const repair = { type: 'repair-and-retest', identify: 't60.LR', diagnosis: 'authentication-mismatch',
    edits: ['v2', 'no-auto', 'match-LR'], check: ['L-to-R', 'R-to-L'] } as const;
  it('only samples boards already reached, and stages without sending', () => {
    const start = villagesStart(90);
    const complete = runRipTrial('villages', start, repair);
    expect(runRipTrial('villages', start, { type: 'inspect', through: 60 }))
      .toEqual(runRipTrial('villages', villagesStart(), { type: 'inspect' }));
    for (const through of [0, 29, 30, 59, 60, 89, 90]) {
      const paused = runRipTrial('villages', start, { type: 'inspect', through, edits: repair.edits });
      expect(paused).toMatchObject(observe);
      expect(paused.events.slice(0, -2)).toStrictEqual(complete.events.filter(e => e.t <= through && e.type !== 'answer.checked'));
      expect(paused.residual).toMatchObject({ t: through, delivered: [through >= 60, through >= 90] });
    }
  });

  it('requires the diagnosis, the two learned /24s and both return checks', () => {
    const start = villagesStart(90);
    for (let mask = 0; mask < 8; mask++) {
      const edits = repair.edits.filter((_, i) => mask & (1 << i));
      const result = runRipTrial('villages', start, { ...repair, edits });
      if (mask === 7) expect(result.residual.proof).toMatchObject({ objective: 'spec007:O08' });
      else expect(result).toMatchObject(retry);
    }
    for (const check of [[], ['L-to-R'], ['R-to-L'], ['R-to-L', 'R-to-L']]) {
      expect(runRipTrial('villages', start, { ...repair, check })).toMatchObject(retry);
    }
    expect(runRipTrial('villages', start, { ...repair, check: ['R-to-L', 'L-to-R'] }).outcome).toBe('accepted');
    expect(runRipTrial('fallback', start, repair)).toMatchObject(refused);
    expect(runRipTrial('villages', maskStation(), repair)).toMatchObject(refused);
  });

  it('computes each direction independently, with a fresh receiver on every run', () => {
    for (const LR of [true, false]) for (const RL of [true, false]) for (const passiveHost of [true, false]) {
      const start = maskStation();
      start.config.match = { LR, RL };
      start.config.passiveHost = passiveHost;
      const result = runRipTrial('villages', start, { type: 'predict', field: 'bidirectional', value: LR && RL });
      expect(result).toMatchObject({ outcome: 'accepted', residual: { proof: null, delivered: [RL, LR] } });
      expect(Object.isFrozen(start.config.match)).toBe(false);
    }
  });

  it('derives the middle-router decision separately for each destination', () => {
    for (const [selected, value, delivered] of [
      [forkStart('L', 'R'), 'none', [true, true]], [forkStart('R', 'L'), 'both', [false, false]],
    ] as const) {
      const result = runRipTrial('fork', selected, { type: 'predict', field: 'unreachable-village', value });
      expect(result).toMatchObject({ outcome: 'accepted', residual: { proof: null, delivered } });
    }
  });

  it('compares prefix sets independent of input order without accepting duplicates', () => {
    const claim = { type: 'predict', field: 'R-export', value: ['172.16.3.0/24', '172.16.2.0/24'] } as const;
    expect(runRipTrial('summy', maskStation(), claim).outcome).toBe('accepted');
    expect(runRipTrial('summy', maskStation(), { ...claim, value: [claim.value[0], claim.value[0]] })).toMatchObject(retry);
  });
});

describe('Unsupported authored inputs · fail before the exercise', () => {
  const creek = creekStart('omit'), masks = maskStation(), villages = villagesStart(90);
  const inputs: [string, unknown, unknown][] = [
    ['__proto__', creek, { type: 'inspect' }], ['creek', null, { type: 'inspect' }], ['creek', creek, null],
    ['creek', creek, { type: 'inspect', proof: true }], ['creek', creek, { type: 'inspect', through: 32 }],
    ['creek', { ...creek, stopAt: Infinity }, { type: 'inspect' }],
    ['creek', { ...creek, order: ['BC', 'BC', 'AB', 'CB'] }, { type: 'inspect' }],
    ['creek', { ...creek, horizon: 'auto' }, { type: 'inspect' }],
    ['creek', { ...creek, firstTriggerAt: 1 }, { type: 'inspect' }],
    ['creek', { ...creek, initialTable: { ...creek.initialTable, B: [16, 'C', '203.0.113.2', 151, null] } }, { type: 'inspect' }],
    ['creek', { ...creek, lastRefreshAt: { A: 0, B: -29 } }, { type: 'inspect' }],
    ['creek', creek, { type: 'stop-loop', handling: 'omit', reverse: 'r1.BC' }],
    ['silence', { ...silenceStart(), stopAt: -1 }, { type: 'predict-expiry', unusableAt: 180, absentAt: 300 }],
    ['links', { ...linksStart(), offers: [null, null] }, { type: 'choose-path', basis: 'hops', via: 'A' }],
    ['villages', { ...villages, trials: [] }, { type: 'inspect' }],
    ['villages', { ...villages, stagedV2Comparison: { LR: true, RL: true } }, { type: 'inspect' }],
    ['villages', { ...villages, coldAt: [0, 60, 30] }, { type: 'inspect' }],
    ['villages', villages, { type: 'inspect', edits: ['legacy'] }],
    ['villages', masks, { type: 'predict', field: 'toString', value: 1 }],
    ['villages', masks, { type: 'inspect', edits: ['match-LR'] }],
    ['villages', maskStation('manual-R'), { type: 'predict', field: 'R-export', value: [] }],
    ...[{ version: 3 }, { compatibility: 1 }, { match: null }, { receiveOnly: {} }, { summary: 'invalid' },
      { match: { LR: true, RL: true, extra: false } }, { passiveHost: 'true' }, { unrelated: 1 }].map(
      bad => ['villages', { ...masks, config: { ...masks.config, ...bad } },
        { type: 'predict', field: 'bidirectional', value: true }] as [string, unknown, unknown]),
    ['fork', { ...forkStart(), selected: {} }, { type: 'predict', field: 'unreachable-village', value: 'L' }],
  ];
  it.each(inputs)('refuses %s variation %# without retry or a partial trace', (profile, initial, action) => {
    const result = runRipTrial(profile as RipProfile, initial, action as RipAction);
    expect(result).toMatchObject(refused);
    expect(result.events).toStrictEqual([{ type: 'content.refused', t: 0, reason: result.reason }]);
  });
});
