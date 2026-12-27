// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  isisCourt, isisTablet, isisTemples, runIsisTrial, tabletStart, templeStart,
  type IsisAction, type IsisProfile, type TempleAnswer,
} from '../../../src/domain/network/isis.ts';

const bytes = readFileSync('tests/fixtures/spec007/T017/cases.json');
interface Trial {
  id: string; profile: IsisProfile; initial: unknown; action: IsisAction;
  expected: { alternatives: unknown[]; outcome: string; events: unknown[]; residual: { proof: unknown } };
}
const deck = JSON.parse(bytes.toString());
const trials: Trial[] = deck.cases;
const refused = { outcome: 'authoring-error', residual: { started: false, recoverable: true, proof: null,
  saveChanged: false, learnerFailure: false, retry: false, inspect: false } };
const observed = { outcome: 'observed', residual: { proof: null, retry: false, saveChanged: false } };
const retry = { outcome: 'rejected', residual: { proof: null, retry: true, saveChanged: false } };
const earned = { outcome: 'accepted', residual: { proof: 'spec007:O12', stationRequired: false, saveChanged: false } };
const inspect = { type: 'inspect' } as const;

describe('NW12 v1 · original T017 trials', () => {
  it('binds the reviewed inputs including the separate first Hello', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('fe38bab67ff49c656161c0ddce3d9a42ca8527dbcf4ac7d9965a9c5e060843d6');
    expect(trials).toHaveLength(53);
    expect(trials.flatMap(row => row.expected.events)).toHaveLength(323);
    expect(trials.filter(row => row.expected.residual.proof)).toHaveLength(3);
    expect(deck.profiles.temples).toMatchObject(isisTemples);
    expect(deck.profiles.lan).toMatchObject(isisCourt);
    expect(deck.profiles.tablet).toMatchObject(isisTablet);
    expect(deck.profiles.temples.frameExhibit).toMatchObject({ ...isisTablet, ...tabletStart() });
    for (const accord of ['DUAL', 'Link-State'] as const) expect(trials.map(t => t.initial)).toContainEqual(templeStart(accord));
  });

  it.each(trials)('$id · exact ordered events, reason, outcome and residual', ({ profile, initial, action, expected }) => {
    const before = structuredClone({ initial, action });
    const { alternatives, ...recording } = expected;
    const result = runIsisTrial(profile, initial, action);
    expect(result).toStrictEqual(recording);
    expect(runIsisTrial(profile, initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(result.residual)).toBe(true);
    expect(Object.isFrozen(result.events)).toBe(true);
    expect(result.events.every(Object.isFrozen)).toBe(true);
  });

  it('does not grant a verdict when a required property or array slot is absent', () => {
    function* omissions(input: object): Generator<object> {
      for (const [k, value] of Object.entries(input)) {
        const shorter = structuredClone(input) as Record<string, unknown>;
        delete shorter[k];
        yield shorter;
        if (value && typeof value === 'object') {
          for (const child of omissions(value)) {
            const changed = structuredClone(input) as Record<string, unknown>;
            changed[k] = child;
            yield changed;
          }
        }
      }
    }
    for (const row of trials.filter(r => r.expected.residual.proof)) {
      for (const input of omissions({ initial: row.initial, action: row.action })) {
        const { initial, action } = input as Pick<Trial, 'initial' | 'action'>;
        expect(runIsisTrial('temples', initial, action)).toMatchObject(refused);
      }
    }
  });
});

describe('The Sphinx · replay and proof isolation', () => {
  const start = templeStart('DUAL');
  const answer: TempleAnswer = {
    net: { afi: '49', use: 'private', area: '0001', areaAddress: '49.0001', systemId: '19:21:68:00:10:01', nsel: '00' },
    neighbors: { L1: ['Gate', 'Reed'], L2: ['East', 'Gate', 'West'] },
    attachment: { sphinxATT: [true, true, false], reedDefault: ['Sphinx', '1921.6800.1001', '1921.6800.1003'] },
    frame: { stack: ['802.3-length', '802.2-LLC', 'IS-IS'] },
  };
  const submit = (changes: Partial<TempleAnswer>) =>
    runIsisTrial('temples', start, { type: 'decode-temples', answer: { ...answer, ...changes } });

  it('accepts combined alternatives and denies each false claim on its own', () => {
    const result = submit({});
    expect(result).toMatchObject(earned);
    for (const wrong of [
      { net: { ...answer.net, use: 'public' } },
      { net: { ...answer.net, systemId: '1921:6800:1001' } },
      { net: { ...answer.net, area: '49.0001' } },
      { neighbors: { ...answer.neighbors, L1: ['Gate', 'Gate'] } },
      { neighbors: { ...answer.neighbors, L2: ['East', 'West'] } },
      { attachment: { ...answer.attachment, sphinxATT: [true, false, false] } },
      { attachment: { ...answer.attachment, reedDefault: ['Gate', 'Sphinx', 'Gate'] } },
      { frame: { stack: ['802.3-length', 'IS-IS', '802.2-LLC'] } },
    ]) {
      const failed = submit(wrong);
      expect(failed).toMatchObject(retry);
      expect(failed.events.slice(0, -1)).toStrictEqual(result.events.slice(0, -1));
    }
  });

  it('observes through every inclusive second and rewinds without a verdict', () => {
    const full = submit({}).events.slice(0, -1);
    for (let through = 20; through >= 0; through--) {
      const run = runIsisTrial('temples', start, { type: 'inspect', through });
      expect(run).toMatchObject(observed);
      const cut = through < 10 ? 0 : through < 20 ? 1 : 2;
      expect(run.events).toStrictEqual(full.slice(0, [5, 9, full.length][cut]));
      expect(run.residual).toMatchObject({ timeS: through, down: ['SE', 'SW'].slice(0, cut),
        att: { Sphinx: cut < 2, Gate: true }, reedDefault: { via: cut < 2 ? 'Sphinx' : 'Gate' } });
    }
  });

  it('admits every ordering independently at the two levels', () => {
    for (const L1 of [['Reed', 'Gate'], ['Gate', 'Reed']]) {
      for (const first of ['Gate', 'East', 'West']) {
        const rest = ['Gate', 'East', 'West'].filter(n => n !== first);
        for (const L2 of [[first, ...rest], [first, ...rest.reverse()]]) {
          expect(submit({ neighbors: { L1, L2 } })).toMatchObject(earned);
        }
      }
    }
  });

  it('recomputes L1 distances and next hops after a local link loss', () => {
    const controls = [
      ['RG', ['L1'], 5, 15, 'Sphinx'], ['SR', ['L1'], 22, 12, 'Gate'], ['SG', ['L1', 'L2'], 5, 12, 'Gate'],
    ] as const;
    for (const [down, lost, Sphinx, Gate, via] of controls) {
      const r = runIsisTrial('temples', { extraFailures: [{ timeS: 27, down }] }, inspect);
      expect(r).toMatchObject(observed);
      expect(r.events).toContainEqual({ type: 'link.down', timeS: 27, link: down, lost });
      expect(r.events.at(-1)).toMatchObject({ type: 'default.shown', reachableL1: { Sphinx, Gate },
        selected: { via, cost: Gate } });
      expect(r.residual).toMatchObject({ att: { Sphinx: false, Gate: true }, reedDefault: { via, cost: Gate } });
    }
  });

  it('refuses broken trials before a partial trace or a learner verdict', () => {
    for (const bad of [{ proof: null, accord: 'other' }, { ...start, proof: 'spec007:O12' }, { ...start, topology: {} },
      { extraFailures: [{ timeS: 20, down: 'GE' }] }, { extraFailures: [{ timeS: 30, down: 'SW' }] },
      { extraFailures: [{ timeS: 31, down: 'GE' }] }, { extraFailures: [{ timeS: 21, down: 'none' }] },
      { extraFailures: [{ timeS: 21, down: 'RG' }, { timeS: 22, down: 'SR' }] }]) {
      expect(runIsisTrial('temples', bad, inspect)).toMatchObject(refused);
    }
    for (const through of [NaN, -1, .5, 31]) expect(runIsisTrial('temples', start, { type: 'inspect', through })).toMatchObject(refused);
    for (const action of [{ type: 'decode-temples', answer, through: 0 }, { type: 'inspect', answer },
      { type: 'decode-temples', answer: { ...answer, frame: { ...answer.frame, ipHeader: true } } }]) {
      expect(runIsisTrial('temples', start, action as IsisAction)).toMatchObject(refused);
    }
  });

  it('keeps every inspection and station outside the combined proof', () => {
    for (const trial of trials.filter(t => t.expected.residual.proof)) {
      for (const other of ['marker', 'matrix', 'tablet', 'lan', 'cost'] as const) {
        expect(runIsisTrial(other, trial.initial, trial.action)).toMatchObject(refused);
      }
      expect(runIsisTrial('temples', { extraFailures: [] }, trial.action)).toMatchObject(refused);
      expect(runIsisTrial('temples', trial.initial, inspect)).toMatchObject(observed);
    }
    for (const t of trials.filter(t => t.expected.outcome !== 'authoring-error')) {
      const ungraded = runIsisTrial(t.profile, t.initial, inspect);
      expect(ungraded).toMatchObject(observed);
      expect(ungraded.events.some(e => e.type.startsWith('submission.'))).toBe(false);
      if (!t.action.type.startsWith('inspect')) {
        const bare = { type: t.action.type } as IsisAction;
        expect(runIsisTrial(t.profile, t.initial, bare)).toMatchObject(refused);
      }
    }
  });
});

describe('NET, adjacency and the tablet LAN', () => {
  it('compares six actual octets including zeroes and reads new area addresses', () => {
    const marker = { net: '49.00ab.0000.00fe.004f.00' };
    const answer = { afi: '49', use: 'private', area: '00ab', areaAddress: '49.00ab', nsel: '00', systemId: '00:00:00:FE:00:4F' };
    expect(runIsisTrial('marker', marker, { type: 'read-net', answer })).toMatchObject({ outcome: 'accepted', residual: { proof: null } });
    expect(runIsisTrial('marker', marker, inspect).events[0]).toMatchObject({ systemId: '0000.00fe.004f', bytes: '4900ab000000fe004f00' });
    for (const net of ['49.00ab.0000.00fe.004f.01', '39.00ab.0000.00fe.004f.00', '49.00ab.0000.00fe.004z.00']) {
      expect(runIsisTrial('marker', { net }, inspect)).toMatchObject(refused);
    }
  });

  it('intersects level and area independently on the two sides of each LAN', () => {
    const fields = ['leftLevel', 'rightLevel', 'leftArea', 'rightArea'];
    const pairs = [['L1-L2', 'L1', '49.0010', '49.0010'], ['L2', 'L1-L2', '49.00aa', '49.0001'],
      ['L1-L2', 'L1-L2', '49.00aa', '49.00AA']];
    const input = { fields, pairs };
    expect(runIsisTrial('matrix', input, inspect).residual).toMatchObject({ settled: [['L1'], ['L2'], ['L1', 'L2']] });
    expect(runIsisTrial('matrix', input, { type: 'compare-levels', answers: [['L1'], ['L2'], ['L1', 'L1']] })).toMatchObject(retry);
    for (const bad of [{ fields: fields.slice().reverse(), pairs }, { fields, pairs: [] },
      { fields, pairs: [['L3', 'L1', '49.0001', '49.0001']] }, { fields, pairs: [['L1', 'L1', '0001', '49.0001']] }]) {
      expect(runIsisTrial('matrix', bad, inspect)).toMatchObject(refused);
    }
  });

  it('refuses every altered octet of the short exhibit even if the FCS is recomputed', () => {
    const actual = Buffer.from(tabletStart().frameHex, 'hex');
    const read = (frameHex: string) => runIsisTrial('tablet', { frameHex }, { type: 'inspect-frame' });
    for (let i = 0; i < actual.length; ++i) {
      const copy = Buffer.from(actual);
      copy[i] = copy[i]! ^ 1;
      if (i < 60) copy.writeUInt32LE(crc32(copy.subarray(0, 60)), 60);
      const result = read(copy.toString('hex'));
      expect(result, 'octet ' + i).toMatchObject(refused);
      expect(result.events).toHaveLength(1);
    }
    for (const bad of [actual.toString('hex') + 'a', 'xy'.repeat(64), '']) expect(read(bad)).toMatchObject(refused);
  });

  it('cannot fill a missing TLV by repeating another correct answer', () => {
    const area = { code: 1, value: '49.0001', field: 'area-address' };
    const capability = { code: 129, value: 'IPv4', field: 'supported-protocol' };
    expect(runIsisTrial('tablet', tabletStart(), { type: 'read-tlvs', answer: [area, capability, area] })).toMatchObject(retry);
  });
});

describe('Court · independent level elections and link costs', () => {
  const changes = [{ timeS: 1, join: 'Dune' }, { timeS: 2, join: 'Cinder' }, { timeS: 6, leave: 'Dune' }];
  it('handles the opposite arrival order and losing the winning L2 router', () => {
    const answer = { L1: ['Brine', 'Brine', 'Cinder', 'Cinder'], L2: ['Ash', 'Dune', 'Dune', '1921.6800.3001.01'],
      backup: null, pseudonode: 'virtual-lan', originator: 'per-level-DIS' };
    const full = runIsisTrial('lan', { changes }, { type: 'predict-dis', answer });
    expect(full).toMatchObject({ outcome: 'accepted', residual: { proof: null, dis: { L1: 'Cinder', L2: 'Ash' } } });
    expect(full.events.at(-2)).toMatchObject({ reason: 'reelect-highest-priority', level: 'L2', dis: 'Ash' });
    for (const through of [0, 1, 2, 5, 6]) {
      const r = runIsisTrial('lan', { changes }, { type: 'inspect', through });
      expect(r).toMatchObject(observed);
      expect(r.events).toStrictEqual(full.events.filter(e => e.timeS !== undefined && e.timeS <= through));
    }
  });
  it('requires an unambiguous roster and ordered changes within the clock', () => {
    for (const bad of [[{ timeS: 1, join: 'Ash' }], [{ timeS: 2, leave: 'Dune' }], [{ timeS: 3, join: 'Ghost' }],
      [{ timeS: 3, join: 'Dune', leave: 'Ash' }], [{ timeS: 31, join: 'Dune' }],
      [changes[1], changes[0]], [changes[0], { timeS: 1, join: 'Cinder' }]]) {
      expect(runIsisTrial('lan', { changes: bad }, inspect)).toMatchObject(refused);
    }
  });
  it('compares new costs, keeps the wide exclusion distinct and requires six hex digits', () => {
    const proposals = [{ style: 'narrow', cost: -1 }, { style: 'wide', cost: 0 }, { style: 'wide', cost: 65537 },
      { style: 'wide', cost: 0xffffff }];
    const score = (answer: (string | number)[]) => runIsisTrial('cost', { proposals }, { type: 'compare-metrics', answer });
    expect(score(['refused', '0x000000', '0x010001', 'excluded'])).toMatchObject({ outcome: 'accepted', residual: { proof: null } });
    expect(score(['refused', 0, '0x10001', 'excluded'])).toMatchObject(retry);
    expect(score(['refused', 0, 65537, '0xffffff'])).toMatchObject(retry);
    for (const bad of [{ style: 'narrow', cost: .5 }, { style: 'wide', cost: -1 },
      { style: 'wide', cost: 'default' }, { style: 'other', cost: 10 }]) {
      expect(runIsisTrial('cost', { proposals: [...proposals, bad] }, inspect)).toMatchObject(refused);
    }
  });
});
