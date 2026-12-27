// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  concertStart, echoProbe, echoStart, echoValley, multicastMac, runMulticastTrial,
  type ConcertAnswer, type EchoClaim, type MulticastAction, type MulticastProfile, type MulticastResult,
} from '../../../src/domain/network/multicast.ts';

interface Trial {
  id: string; profile: MulticastProfile; initial: object; action: MulticastAction;
  expected: MulticastResult & { alternatives: unknown[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T020/cases.json');
const deck = JSON.parse(bytes.toString());
const cases: Trial[] = deck.cases;
const heard = { outcome: 'accepted', residual: { proof: null, networkSubproof: true, finalReceipt: true } };
const refused = { outcome: 'authoring-error', residual: { learnerResult: null, started: false, proof: null,
  saveWritten: false, retry: false, recover: 'correct-input' } };
const observed = { outcome: 'observed', residual: { proof: null, saveWritten: false, retry: false } };
const rejected = { outcome: 'rejected', residual: { proof: null, saveWritten: false, retry: true } };

function* omissions(o: object, path = ''): Generator<object> {
  for (const [key, value] of Object.entries(o)) {
    // Removing an entire group is a valid empty-listener variant on
    // the bridge. Deleting a slot inside an array still damages it.
    if (path !== '.initial.members') {
      const copy = structuredClone(o);
      Reflect.deleteProperty(copy, key);
      yield copy;
    }
    if (value && typeof value === 'object') for (const child of omissions(value, path + '.' + key)) {
      const changed = structuredClone(o);
      Reflect.set(changed, key, child);
      yield changed;
    }
  }
}

describe('NW16 v1 · T020', () => {
  it('pins all seven authored profiles and keeps the two proofs separate', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('30b94a39ede8b1ac912f972dd681405ee8bf51fb7680b1451ad863734c49c02a');
    expect(cases).toHaveLength(59);
    expect(cases.flatMap(c => c.expected.events)).toHaveLength(428);
    expect(Object.keys(deck.profiles)).toHaveLength(7);
    for (const profile of ['concert', 'X5']) expect(deck.profiles[profile].topology).toMatchObject(echoValley);
    expect(cases.find(c => c.id === 'NW16.concert.whole')!.initial).toStrictEqual(concertStart());
    expect(cases.find(c => c.id === 'NW16.X5.renew')!.initial).toStrictEqual(echoStart());
    expect(cases.filter(c => c.expected.residual.proof).map(c => c.id)).toStrictEqual(['NW16.concert.whole', 'NW16.concert.port-order']);
    expect(cases.filter(c => c.expected.residual.networkSubproof).map(c => c.id)).toStrictEqual(['NW16.X5.renew', 'NW16.X5.static']);
  });

  it.each(cases)('$id · complete ordered observations, reason, outcome and residual', ({ profile, initial, action, expected }) => {
    const before = structuredClone({ initial, action });
    const { alternatives, ...record } = expected;
    const result = runMulticastTrial(profile, initial, action);
    expect(result).toStrictEqual(record);
    expect(runMulticastTrial(profile, initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial) || Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(result.events) && result.events.every(Object.isFrozen) && Object.isFrozen(result.residual)).toBe(true);
  });

  it('never scores damaged scenario, repair or answer fields', () => {
    let count = 0;
    for (const row of cases.filter(c => c.expected.outcome === 'accepted')) {
      for (const damaged of omissions({ initial: row.initial, action: row.action })) {
        const { initial, action } = damaged as Pick<Trial, 'initial' | 'action'>;
        expect(runMulticastTrial(row.profile, initial, action), row.id).toMatchObject(refused);
        count++;
      }
    }
    expect(count).toBe(458);
  });
});

const group = '239.1.1.1', alias = '239.129.1.1';
const answer: ConcertAnswer = { macs: { [group]: '01:00:5E:01:01:01', [alias]: '01:00:5e:01:01:01' },
  groupsPerMac: 32, egress: ['router', 'audience', 'router'], sharedToward: '192.0.2.16', sourceToward: '198.51.100.16',
  decisions: ['forward', 'drop', 'forward', 'drop'] };
const submit = (changes: Partial<ConcertAnswer> = {}) =>
  runMulticastTrial('concert', concertStart(), { type: 'submit-concert', answer: { ...answer, ...changes } });

describe('Lyre · decisions follow the selected tree', () => {
  it('keeps the observations intact on a bad prediction and grades arrivals in order', () => {
    const success = submit();
    expect(success).toMatchObject({ outcome: 'accepted', residual: { proof: 'spec007:O16' } });
    for (const wrong of [
      { egress: ['router', 'other'] }, { groupsPerMac: 16 }, { decisions: ['drop', 'forward', 'forward', 'drop'] },
      { macs: { [group]: '01:00:5e:01:01:01', [alias]: '01:00:5e:00:01:01' } },
    ]) {
      const failure = submit(wrong);
      expect(failure).toMatchObject(rejected);
      expect(failure.events.slice(0, -1)).toStrictEqual(success.events.slice(0, -1));
    }
  });

  it('steps and rewinds the two mroute rows with no premature source cutover or proof', () => {
    const trace = submit().events;
    for (let ms = 14; ms >= 10; ms--) {
      const replay = runMulticastTrial('concert', concertStart(), { type: 'inspect', throughMs: ms });
      expect(replay).toMatchObject(observed);
      expect(replay.events).toStrictEqual(trace.filter(e => e.ms <= ms));
      expect(replay.residual).toMatchObject({ clockMs: ms, sptBit: ms >= 13, tree: ms < 13 ? '*,G' : 'S,G',
        forwardedAtMs: [11, 13].filter(x => x <= ms), droppedAtMs: [12, 14].filter(x => x <= ms) });
    }
    for (const throughMs of [9, 11.5, 15, NaN, Infinity]) {
      expect(runMulticastTrial('concert', concertStart(), { type: 'inspect', throughMs })).toMatchObject(refused);
    }
  });

  it('refuses to award a proof on a substituted or internally inconsistent schedule', () => {
    const a = { type: 'submit-concert', answer } as const;
    const start = concertStart();
    for (const patch of [{ tree: 'S,G' }, { sptBit: true }, { clockMs: 12 }, { schedule: start.schedule.slice(0, 1) },
      { schedule: start.schedule.map(s => s.ms === 13 ? { ...s, arrival: 'west' } : s) }]) {
      expect(runMulticastTrial('concert', { ...start, ...patch }, a)).toMatchObject(refused);
    }
  });
});

describe('VLAN 30 · IP-aware forwarding', () => {
  it('projects every lost-bit combination, including the low-field limits', () => {
    for (const [octet, tail, suffix] of [[0, '0.0', '00:00:00'], [127, '255.255', '7f:ff:ff'], [24, '90.15', '18:5a:0f']] as const) {
      for (let i = 0; i < 32; i++) {
        expect(multicastMac([224 + (i >> 1), octet + 128 * (i % 2), tail].join('.'))).toBe('01:00:5e:' + suffix);
      }
    }
    for (const ip of ['223.255.255.255', '240.0.0.0', '239.001.1.1', '239.1.1.256', 'ff02::1', ' 239.1.1.1']) {
      expect(multicastMac(ip)).toBeNull();
      expect(runMulticastTrial('bits', { clockMs: 60, groups: [ip] }, { type: 'inspect' })).toMatchObject(refused);
    }
  });

  it('checks all listener masks and ingress ports, including an empty group and router listeners', () => {
    const names = ['audience', 'monitor', 'other', 'router', 'uplink'];
    for (let mask = 0; mask < 32; mask++) for (const ingress of names) {
      const listeners = names.filter((_, i) => mask & (1 << i));
      const ports = names.filter(p => ingress !== p && (listeners.includes(p) || p === 'router' || p === 'uplink'));
      const trial = runMulticastTrial('bridge', { clockMs: 20, group, ingress, members: { [group]: listeners, [alias]: names } },
        { type: 'predict-ports', ports: [...ports].reverse() });
      expect(trial).toMatchObject({ outcome: 'accepted', residual: { proof: null, ports } });
      expect(trial.events[0]).toMatchObject({ branch: mask ? 'known' : 'unregistered' });
    }
  });

  it('excludes the balcony and preserves the local data exception at both edges of 224.0.0.0/24', () => {
    const bridge = { clockMs: 20, ingress: 'router', group, members: {} };
    for (const ip of ['224.0.0.0', '224.0.0.255', '224.0.1.0']) {
      const ports = ip === '224.0.1.0' ? ['uplink'] : ['audience', 'monitor', 'other', 'uplink'];
      expect(runMulticastTrial('bridge', { ...bridge, group: ip }, { type: 'inspect' }).residual).toMatchObject({ ports });
    }
    for (const patch of [{ ingress: 'balcony' }, { members: { [group]: ['balcony'] } }, { group: '0.0.0.0' },
      { members: { [group]: [,] } }, { members: { [group]: 'router' } }, { vlan: 31 }]) {
      expect(runMulticastTrial('bridge', { ...bridge, ...patch }, { type: 'inspect' })).toMatchObject(refused);
    }
  });
});

const claim: EchoClaim = { restored: true, groupsPerMac: 32,
  unregisteredFlood: ['other', 'monitor', 'audience', 'router', 'router'], localFlood: ['router', 'audience', 'monitor', 'other'] };
const restore = (probe: ReturnType<typeof echoProbe>, changes: Partial<EchoClaim> = {}) =>
  runMulticastTrial('X5', echoStart(), { type: 'restore-and-test', ...probe, claim: { ...claim, ...changes } });

describe('X5 · dated listener evidence', () => {
  it('requires a working remedy, correct arrival, fresh observation and matching claim together', () => {
    for (const change of ['renew', 'static', 'querier', 'none', 'wrong-group', 'wrong-static', 'wrong-rpf'] as const) {
      for (const arrival of ['west', 'east', 'north']) for (const observeListener of [false, true]) {
        const probe = { ...echoProbe(change, observeListener), arrival };
        // Replacing the failed RPF arrival with north leaves a good
        // renewed membership. The intervention name cannot score it.
        const subscribed = ['renew', 'static', 'wrong-rpf'].includes(change);
        const forwarded = arrival === 'north';
        const finalPorts = forwarded ? subscribed ? ['audience', 'router'] : ['router'] : null;
        const finalReceipt = observeListener ? subscribed && forwarded : null;
        for (const restored of [true, false]) {
          const accepted = finalReceipt === true && restored;
          const trial = restore(probe, { restored });
          expect(trial).toMatchObject({ outcome: accepted ? 'accepted' : 'rejected',
            residual: { proof: null, finalPorts, finalReceipt, networkSubproof: accepted, retry: !accepted } });
        }
      }
    }
  });

  it('stops before intervention by default and exposes approval before installation', () => {
    const survey = runMulticastTrial('X5', echoStart(), { type: 'inspect' });
    expect(survey).toMatchObject(observed);
    expect(survey.residual).toMatchObject({ clockMs: 260003, revision: 0, dynamic: [], finalPorts: null,
      finalProbeMs: null, finalReceipt: null, networkSubproof: false });
    const probe = echoProbe('static');
    const sample = (throughMs: number) => runMulticastTrial('X5', echoStart(), { type: 'inspect', probe, throughMs });
    expect(sample(260004).residual['static']).toStrictEqual({ [alias]: ['other'] });
    expect(sample(260005).residual['static']).toStrictEqual({ [alias]: ['other'], [group]: ['audience'] });
    expect(sample(260006).residual).toMatchObject({ finalProbeMs: 260006, finalPorts: null, receiptMs: null });
    expect(sample(260007).residual).toMatchObject({ finalPorts: ['audience', 'router'], receiptMs: null });
    expect(sample(260008).residual).toMatchObject({ finalReceipt: true, receiptMs: 260008, networkSubproof: false });
    for (const ms of [-1, 0.25, 260009, Infinity]) expect(sample(ms)).toMatchObject(refused);
  });

  it('reconciles the independent T026 switch readings for all seven interventions without issuing a ticket', () => {
    const cross: Trial[] = JSON.parse(readFileSync('tests/fixtures/spec007/T026/cases.json', 'utf8')).cases;
    const variants = { renew: 'renew', static: 'static', none: 'expiry', querier: 'query-only', 'wrong-group': 'wrong-group',
      'wrong-static': 'wrong-static', 'wrong-rpf': 'wrong-rpf' } as const;
    for (const intervention of Object.keys(variants) as (keyof typeof variants)[]) {
      const trial = restore(echoProbe(intervention));
      const station = cross.find(c => c.id === 'T026.X5.' + variants[intervention])!;
      // The station names just the refused port, and represents an
      // unseen input as no ports. T020 also preserves group and cause.
      const switchRows = (events: MulticastResult['events']) => events.filter(e => e.observer === 'snoop')
        .map(e => [e.ms, e.type, e.type === 'static.refused' ? null : e['group'], e['port'], e['mac'],
          e.type === 'stream.unseen' ? null : e['ports']]);
      expect(switchRows(trial.events)).toStrictEqual(switchRows(station.expected.events));
      expect(trial.residual.proof).toBeNull();
      expect(trial).toMatchObject(intervention === 'renew' || intervention === 'static' ? heard : rejected);
    }
  });

  it('replays every X5 trial through every input and observer, with no future receipt, verdict or credit', () => {
    for (const row of cases) {
      if (row.action.type !== 'restore-and-test') continue;
      const { steps, probeMs, arrival, observeListener } = row.action;
      const probe = { steps, probeMs, arrival, observeListener };
      const trace = row.expected.events.slice(0, -1);
      for (const throughMs of [0, 259998, ...new Set(trace.map(e => e.ms))]) {
        const partial = runMulticastTrial('X5', echoStart(), { type: 'inspect', throughMs, probe });
        expect(partial).toMatchObject(observed);
        expect(partial.events).toStrictEqual(trace.filter(e => e.ms <= throughMs));
        const ready = observeListener && throughMs >= probeMs + 2;
        expect(partial.residual).toMatchObject({ clockMs: throughMs, networkSubproof: false,
          receiptMs: ready ? probeMs + 2 : null, finalReceipt: ready ? row.expected.residual['finalReceipt'] : null });
        if (throughMs < 260000) expect(partial.residual['dynamic']).toHaveLength(1);
        if (throughMs === 260000) expect(partial.residual['dynamic']).toHaveLength(0);
      }
    }
  });

  it('keeps no copy, no receipt and a wrong explanation distinct even after a valid join', () => {
    const probe = echoProbe('static');
    expect(restore({ ...probe, arrival: 'east' })).toMatchObject({ ...rejected, residual: { finalPorts: null, finalReceipt: false } });
    expect(restore({ ...probe, observeListener: false }).residual).toMatchObject({ finalPorts: ['audience', 'router'], finalReceipt: null });
    expect(restore(probe, { groupsPerMac: 31 }).residual).toMatchObject({ finalReceipt: true, networkSubproof: false });
    expect(restore(probe)).toMatchObject(heard);
  });

  it('rejects backdated, out-of-order, unsupported and forged inputs before scoring', () => {
    const probe = echoProbe('renew');
    for (const patch of [{ steps: probe.steps.slice(1) }, { steps: probe.steps.slice(2) }, { steps: [...probe.steps].reverse() },
      { probeMs: probe.probeMs - 1 }, { arrival: 'grove' }, { steps: [{ ms: 260004, operation: 'join-all' }] },
      { networkSubproof: true }, { observeListener: 1 }]) {
      expect(restore({ ...probe, ...patch } as typeof probe)).toMatchObject(refused);
    }
    for (const omit of ['__proto__.polluted', 'topology.__proto__', 'initial.constructor', 'tables.sourceReverse.more',
      'tables', 'initial', 'topology', 'topology.graph', 'topology.graph.nodes', 'topology.graph.edges']) {
      expect(runMulticastTrial('concert', { clockMs: 0, candidate: concertStart(), omit }, { type: 'validate-content' })).toMatchObject(refused);
    }
  });
});

describe('Optional stations', () => {
  it('keeps input defects separate from learner errors on each observer', () => {
    const inputs = cases.filter(c => c.expected.outcome === 'accepted');
    for (const { profile, initial, action } of inputs) {
      const extraClaim = { ...action, proof: 'spec007:O16' };
      expect(runMulticastTrial(profile, { ...initial, extra: true }, action)).toMatchObject(refused);
      expect(runMulticastTrial(profile, initial, extraClaim)).toMatchObject(refused);
      expect(runMulticastTrial(profile, initial, { type: 'inspect', command: 'show ip mroute' })).toMatchObject(refused);
    }
  });

  it('can inspect all practice inputs without certification', () => {
    for (const c of cases.filter(c => !['concert', 'X5'].includes(c.profile) && c.action.type !== 'validate-content')) {
      const reading = runMulticastTrial(c.profile, c.initial, { type: 'inspect' });
      expect(reading).toMatchObject(observed);
      expect(reading.events).toStrictEqual(c.expected.events.slice(0, -1));
    }
  });

  it('uses the full (S,G) pair after reversing sender and report group', () => {
    const input = { clockMs: 30, classificationProbes: ['232.0.1.0', '233.1.1.16'], reportGroup: '232.129.1.16',
      include: ['198.51.100.17'], arrivals: [
        { ms: 31, source: '198.51.100.16', group: '232.129.1.16' },
        { ms: 32, source: '198.51.100.17', group: '232.1.1.16' },
        { ms: 33, source: '198.51.100.17', group: '232.129.1.16' },
      ] };
    const action = { type: 'predict-channels', prefix: '232.0.0.0/8', deliveredAtMs: [33] } as const;
    const result = runMulticastTrial('channel', input, action);
    expect(result).toMatchObject({ outcome: 'accepted', residual: { proof: null, deliveredAtMs: [33], sharedTree: false } });
    expect(result.events[0]).toMatchObject({ results: { '232.0.1.0': true, '233.1.1.16': false } });
    for (const patch of [{ reportGroup: '232.0.0.0' }, { include: ['*'] }, { arrivals: [...input.arrivals].reverse() }]) {
      expect(runMulticastTrial('channel', { ...input, ...patch }, action)).toMatchObject(refused);
    }
  });

  it('prunes just the empty fork and never infers a listener from an MSDP announcement', () => {
    const result = runMulticastTrial('ravine', { clockMs: 40, arrival: 'north', localInterestAt: ['stone'], pruned: [] },
      { type: 'predict-branches', first: ['stone', 'pines'], second: ['stone'] });
    expect(result).toMatchObject({ outcome: 'accepted', residual: { pruned: ['pines'], forwarding: ['stone'], proof: null } });
    for (const localInterest of [false, true]) {
      const trial = runMulticastTrial('peers', { clockMs: 50, localInterest, peerCache: [] },
        { type: 'predict-sharing', transport: 6, port: 639, advertised: 'active-source', joinSent: localInterest });
      expect(trial).toMatchObject({ outcome: 'accepted', residual: { proof: null, listenerReceipt: null, joinSent: localInterest } });
    }
  });
});
