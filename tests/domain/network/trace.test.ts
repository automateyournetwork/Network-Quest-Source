// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inspectIncident, type IncidentPlan } from '../../../src/domain/network/incident.ts';
import { posternCapture } from '../../../src/domain/network/ipv4-header.ts';
import { inspectTrace, letterStart, runTraceTrial, traceStart, wireStart,
  type TraceAction, type TracePlan } from '../../../src/domain/network/trace.ts';

type Row = {
  id: string; initial: object; action: TraceAction;
  expected: { outcome: string; reason?: string; events: object[]; residual: object; alternatives: unknown[] };
};
const bytes = readFileSync('tests/fixtures/spec007/T025/cases.json');
const deck: { cases: Row[]; evidence: { packets: Record<string,string> } } = JSON.parse(bytes.toString());
const rows = deck.cases.filter(c => ['predict-trace','inspect-trace','verify-letter','inspect-wire'].includes(c.action.type));
const lookup = (key: string) => rows.find(c => c.id === 'NW24.' + key)!;
const incident = { accord: 'Link-State', policy: 'reject', summary: 'restored' } as const;
const repaired = { incident, family: 'ipv4', style: 'echo' } as const;

function capture(plan: TracePlan) {
  const view = inspectTrace(plan);
  if (view.outcome !== 'observed') throw Error(view.reason);
  return view;
}

describe('NW24 v1 · source trace, wire and letter captures', () => {
  it('pins the reviewed inputs and compares every distinct diagnostic datagram', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('ba455d9b8fe1031021beee14c507d1c11138aa5d3fd31a0eb3a9d024a100b9a3');
    expect(rows).toHaveLength(30);
    expect(rows.flatMap(c => c.expected.events)).toHaveLength(354);
    const expected = Object.fromEntries(Object.entries(deck.evidence.packets).filter(([key]) => !key.startsWith('ping')));
    expect(Object.keys(expected)).toHaveLength(90);
    const actual: Record<string,string> = {};
    for (const { initial, action } of rows) {
      const trial = runTraceTrial(initial, action);
      if (trial.outcome === 'authoring-error') continue;
      for (const [key, image] of Object.entries(trial.packets)) {
        expect(image, key).toBe(expected[key]);
        actual[key] = image;
      }
    }
    expect(actual).toStrictEqual(expected);
    expect(actual['v4.letter']).toBe(Buffer.from(posternCapture().slice(14,44)).toString('hex'));
  });

  it.each(rows)('$id · ordered events, outcome, residual and fresh replay', ({ initial, action, expected }) => {
    const before = structuredClone({ initial, action });
    const result = runTraceTrial(initial, action);
    expect(result.outcome).toBe(expected.outcome);
    expect(result.events).toStrictEqual(expected.events);
    expect(result.residual).toStrictEqual(expected.residual);
    if (result.outcome === 'authoring-error') expect(result.reason).toBe(expected.reason);
    expect(runTraceTrial(initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(result.events) && Object.isFrozen(result.residual)).toBe(true);
  });

  it.each(['ipv4','ipv6'] as const)('constructs the authored %s inputs without expected data', family => {
    const f = family.at(-1);
    for (const style of ['echo','udp'] as const) {
      expect(traceStart(family, style)).toStrictEqual(lookup('trace' + f + '.' + style).initial);
    }
    for (const sample of ['oversize','fits','one-over','no-route'] as const) {
      expect(wireStart(family, sample)).toStrictEqual(lookup('v' + f + '.' + sample).initial);
    }
    expect(letterStart(family)).toStrictEqual(lookup('letter' + f + '.asymmetric').initial);
    expect(traceStart('ipv4', 'udp', 'filtered')).toStrictEqual(lookup('silent.filtered').initial);
    expect(traceStart('ipv4', 'udp', 'drop')).toStrictEqual(lookup('silent.confirmed').initial);
    expect(traceStart('ipv6', 'echo', 'limited')).toStrictEqual(lookup('silent.rate').initial);
    expect(letterStart('ipv4','missing')).toStrictEqual(lookup('letter4.withdrawn').initial);
    expect(letterStart('ipv6','source')).toStrictEqual(lookup('letter6.reply-only').initial);
  });

  it('separates absent evidence, inconsistent content and wrong predictions', () => {
    const start = traceStart('ipv4','udp','filtered');
    const badInputs = [
      { ...start, probes: [] }, { ...start, controls: [] }, { ...start, observer: 'H' },
      { ...start, criterion: { ...start.criterion, typeCode: [0,0] } },
      { ...start, deadlinePerProbeMs: 0 }, { ...start, stopAfter: 255 },
      { ...start, probes: Array(3) }, { ...start, probes: [{}, ...start.probes] },
      { ...start, probes: traceStart('ipv6','udp').probes }, { ...start, signed: true },
    ];
    for (const initial of badInputs) expect(runTraceTrial(initial, { type: 'inspect-trace' })).toMatchObject({
      outcome: 'authoring-error', residual: { learnerFailure: false, saveWrites: 0, award: false },
    });
    const wrong = runTraceTrial(start, { type: 'predict-trace',
      answer: { destinationAnswered: false, hopTwo: 'down', ending: 'none' } });
    expect(wrong).toMatchObject({ outcome: 'rejected', residual: {
      finding: { destinationAnswered: true, hopTwo: 'insufficient-evidence' }, retryAllowed: true,
    } });
    expect(runTraceTrial({ ...letterStart('ipv4'), reverseObservers: ['G','R','L'] },
      lookup('letter4.asymmetric').action).outcome).toBe('authoring-error');
    expect(runTraceTrial({ ...wireStart('ipv6','fits'), linkMtuBytes: 1279 },
      { type: 'inspect-wire' }).outcome).toBe('authoring-error');
    expect(runTraceTrial(start, { type: 'inspect-wire' }).outcome).toBe('authoring-error');
    expect(runTraceTrial(start, { type: 'inspect-trace', answer: true } as TraceAction).outcome).toBe('authoring-error');
  });

  it('does not turn an unknown family into an IPv6 trial at the factory boundary', () => {
    const bad = 'other' as 'ipv6';
    expect(runTraceTrial(traceStart(bad,'echo'), { type: 'inspect-trace' }).outcome).toBe('authoring-error');
    expect(runTraceTrial(letterStart(bad), lookup('letter6.asymmetric').action).outcome).toBe('authoring-error');
    expect(runTraceTrial(wireStart(bad,'fits'), { type: 'inspect-wire' }).outcome).toBe('authoring-error');
  });
});

describe('NW24 · GX at the hearing', () => {
  for (const family of ['ipv4','ipv6'] as const) {
    it.each(['echo','udp'] as const)('steps ' + family + ' %s and witnesses a distinct return at M', style => {
      const result = capture({ incident, family, style });
      expect(result.candles.map(c => [c.ms,c.limit,c.observer,c.before,c.after])).toEqual([
        [401,1,'G',1,0], [421,2,'G',2,1], [422,2,'L',1,0], [441,3,'G',3,2], [442,3,'L',2,1],
      ]);
      expect(result.candles.every(c => c.field === (family === 'ipv4' ? 'TTL' : 'Hop Limit'))).toBe(true);
      expect(result.finding).toEqual({ destinationAnswered: true, hopTwo: 'time-exceeded',
        ending: style === 'echo' ? 'echo-reply' : 'port-unreachable' });
      expect(result.lastNeighbor).toEqual({ method: family === 'ipv4' ? 'ARP' : 'NDP', state: 'resolved',
        ip: family === 'ipv4' ? '198.51.100.7' : '2001:db8:24::7', mac: '02:00:00:00:24:07' });
      expect(result.events.filter(e => e.type === 'reply.received').map(e => e.ms)).toEqual([402,425,447,467]);
      expect(result.events.filter(e => e.type === 'letter.received').map(e => e.ms)).toEqual([463]);
      expect(result.observations).toEqual({ forward: true, replyAtSource: true, observedReverseRouters: ['L','R','G'] });
      expect(result.verifiedFamily).toBe(family);
      expect(result.forward).toEqual(['M','G','L','H']);
      expect(result.reply).toEqual(['H','L','R','G','M']);
      for (const [key, image] of Object.entries(result.packets)) expect(image).toBe(deck.evidence.packets[key]);
      expect(Object.isFrozen(result.candles[0]) && Object.isFrozen(result.observations)).toBe(true);
    });
  }

  it('does not infer the reverse routers from an ICMP trace or a lone source capture', () => {
    const result = capture({ ...repaired, observers: 'source' });
    expect(result.verifiedFamily).toBe('ipv4');
    expect(result.observations.observedReverseRouters).toBeNull();
    expect(result.reply).toBeNull();
    expect(result.events.some(e => e.type === 'reply.forwarded' && e.ms >= 460)).toBe(false);
  });

  it('distinguishes an unresolved hop, a documented deny and a withdrawn summary', () => {
    const filtered = capture({ ...repaired, style: 'udp', configuration: 'filtered' });
    const limited = capture({ ...repaired, family: 'ipv6', configuration: 'limited' });
    for (const trial of [filtered, limited]) {
      expect(trial.sourceTrace[1]).toEqual({ limit: 2, response: '*', waitMs: 12 });
      expect(trial.finding).toMatchObject({ hopTwo: 'insufficient-evidence', destinationAnswered: true });
    }
    const denied = capture({ ...repaired, style: 'udp', configuration: 'drop' });
    expect(denied.finding).toEqual({ hopTwo: 'confirmed-probe-drop', destinationAnswered: false, ending: 'none' });
    expect(denied.verifiedFamily).toBeNull();
    const withdrawn = capture({ ...repaired, incident: { ...incident, summary: 'withdrawn' } });
    expect(withdrawn.sourceTrace.map(row => row.response)).toEqual(['192.0.2.1','*','*']);
    expect(withdrawn.observations).toEqual({ forward: true, replyAtSource: false, observedReverseRouters: null });
    expect(withdrawn.verifiedFamily).toBeNull();
    expect(withdrawn.events.at(-1)).toEqual({ ms: 472, observer: 'M', type: 'letter.timeout', reason: 'no-return-observation' });
    expect(capture(repaired).verifiedFamily).toBe('ipv4');
  });

  it.each(['Link-State','DUAL'] as const)('binds both family captures to all after-loss %s route selections', accord => {
    for (const policy of ['observe','reject'] as const) for (const summary of ['withdrawn','restored','noDiscard'] as const) {
      for (const choice of [undefined,'s24','s25','s32','lostTie','noBackup','noTrack','noFloat'] as const) {
        const plan: IncidentPlan = { accord, policy, summary, ...choice && { static: choice } };
        const routes = inspectIncident(plan);
        if (routes.outcome !== 'observed') throw Error(routes.reason);
        const v4 = inspectTrace({ incident: plan, family: 'ipv4', style: 'echo' });
        if (routes.route.via !== 'L') {
          expect(v4).toMatchObject({ outcome: 'blocked', reason: routes.ipv4.stop, verifiedFamily: null });
        } else {
          if (v4.outcome !== 'observed') throw Error(v4.reason);
          expect(v4.verifiedFamily).toBe(summary === 'withdrawn' ? null : 'ipv4');
          expect(v4.incident.route).toEqual(routes.route);
          expect(v4.incident.reverse.safe).toBe(summary === 'restored');
        }
        const v6 = capture({ incident: plan, family: 'ipv6', style: 'udp' });
        expect(v6.verifiedFamily).toBe('ipv6');
      }
    }
  });

  it('refuses bad profile and forged route or reply inputs without treating the learner as wrong', () => {
    for (const plan of [null, {}, { ...repaired, style: 'tcp' }, { ...repaired, family: 'dual' },
      { ...repaired, observers: 'invent' }, { ...repaired, reply: ['H','G','M'] },
      { ...repaired, incident: { ...incident, route: { via: 'L' } } },
      { ...repaired, configuration: 'bogus' }]) {
      expect(inspectTrace(plan as TracePlan)).toMatchObject({ outcome: 'authoring-error', residual: { learnerFailure: false } });
    }
  });
});
