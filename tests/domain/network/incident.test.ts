// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  incidentStart, incidentSteps, inspectIncident, lookupIncidentSummary, runIncidentTrial,
  type IncidentAction, type IncidentPlan, type IncidentResult, type StaticDetour,
} from '../../../src/domain/network/incident.ts';

interface Case {
  id: string; model: string; version: number; profile: string; kind: string;
  initial: Record<string, unknown>; action: IncidentAction;
  expected: IncidentResult & { alternatives: readonly unknown[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T027/cases.json');
const deck = JSON.parse(bytes.toString());
const trials: Case[] = deck.cases.filter((row: Case) => row.action.type === 'incident');
const harbor = deck.profiles.harbor;
const observations = harbor.tables.observations;
const accords = ['Link-State', 'DUAL'] as const;
const repaired = { policy: 'reject', summary: 'restored' } as const;
const detour = { type: 'incident', steps: incidentSteps.static, predict: 'L' } as const;
const dynamic = { type: 'incident', steps: incidentSteps.dynamic, explain: 'longest-match' } as const;

function snapshot(plan: IncidentPlan) {
  const view = inspectIncident(plan);
  if (view.outcome !== 'observed') throw new Error(view.reason);
  expect(Object.isFrozen(view) && Object.isFrozen(view.route) && Object.isFrozen(view.ipv4.forward)).toBe(true);
  return view;
}

describe('NW24 v1 · The Lost at the Last Router', () => {
  it('pins the twelve approved incident and detour cases in deck order', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('46c8b255fdf57a51e7c3964fb13c83e1fda1600ef5b597ecb505ca1c5705db98');
    expect(createHash('sha256').update(JSON.stringify(trials)).digest('hex')).toBe('9d76e309ff89e87ee5c79b33bec5f82eb73793533dd815157c3b370bccf62058');
    expect(trials).toHaveLength(12);
    expect(trials.reduce((n, row) => n + row.expected.events.length, 0)).toBe(120);
  });

  it.each(trials)('$id · all fields, observations in order, fresh retest', ({ initial, action, expected, ...row }) => {
    const { alternatives, ...result } = expected;
    const before = structuredClone({ initial, action });
    expect(row).toMatchObject({ profile: 'harbor', version: 1, model: 'NW24' });
    expect(alternatives).toEqual([]);
    expect(incidentStart(initial['accord'] as IncidentPlan['accord'], initial['static'] as StaticDetour | undefined))
      .toStrictEqual(initial);
    const actual = runIncidentTrial(initial, action);
    expect(actual).toStrictEqual(result);
    expect(runIncidentTrial(initial, action)).toStrictEqual(actual);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial) || Object.isFrozen(action) || Object.isFrozen(action.steps)).toBe(false);
    expect(Object.isFrozen(actual) && Object.isFrozen(actual.events) && actual.events.every(Object.isFrozen)
      && Object.isFrozen(actual.residual)).toBe(true);
  });

  it.each(accords)('%s · separates BFD from both installations and resolves the selected loopback through L', accord => {
    const view = snapshot({ accord, ...repaired });
    expect(view.rehearsal.ipv4).toStrictEqual(observations.rehearsal[accord + '4']);
    expect(view.rehearsal.ipv6).toStrictEqual(observations.rehearsal[accord + '6']);
    expect(view.loss).toMatchObject({ link: 'GX', carrier: 'up', atMs: 1, detectMs: 300 });
    expect(view.leak).toMatchObject({ prefix: '198.51.100.0/25', origin: 64510, state: 'Invalid', reasons: ['length', 'origin'] });
    expect(view.initial).toMatchObject({ source: 'eBGP', via: 'P', immediate: '203.0.113.26' });
    expect(view.route).toMatchObject({ source: 'iBGP', prefix: '198.51.100.0/24', ad: 200, via: 'L',
      nextHop: '10.24.0.1', immediate: '203.0.113.2' });
    expect(view.filtered).toBe(true);
    for (const [family, path] of [[4, view.ipv4], [6, view.ipv6]] as const) {
      const { source, destination, forward, reply } = harbor.tables.verifiedTrips[family];
      expect(path).toMatchObject({ source, destination, forward, reply });
    }
  });

  it.each(accords)('%s · keeps a live leak, an absent return and an unsafe aggregate distinguishable', accord => {
    const original = { accord, policy: 'observe', summary: 'withdrawn' } as const;
    const diverted = snapshot(original);
    expect(diverted.filtered).toBe(false);
    expect(diverted.ipv4).toMatchObject({ forward: ['M','G','P'], reply: [], stop: 'discard-P' });
    expect(diverted.reverse.atL).toBeNull();
    const outward = snapshot({ ...original, policy: 'reject' });
    expect(outward.ipv4).toMatchObject({ forward: ['M','G','L','H'], reply: ['H','L'], stop: 'no-route-L' });
    const unsafe = snapshot({ ...original, policy: 'reject', summary: 'noDiscard' });
    expect(unsafe.reverse).toEqual({ atL: 'R', sender: 'G', unused: null, safe: false });
    const complete = snapshot({ accord, ...repaired });
    expect(complete.reverse).toEqual({ atL: 'R', sender: 'G', unused: 'Null0', safe: true });
    expect(unsafe.ipv4).toEqual(complete.ipv4);
    expect(outward.ipv6).toEqual(complete.ipv6);
    expect(snapshot(original)).toStrictEqual(diverted);
  });

  it('uses the historical FD and chooses only the remaining feasible successor', () => {
    const view = snapshot({ accord: 'DUAL', ...repaired });
    expect(view.backbone).toMatchObject({ method: 'feasible-successor', priorFD: 30, rows: [
      { via: 'X', rd: 27, total: 30, feasible: true }, { via: 'L', rd: 25, total: 40, feasible: true },
      { via: 'R', rd: 35, total: 45, feasible: false },
    ] });
  });

  it.each(accords)('%s · tracks the primary alone and retests the filtered /24 with the backup installed', accord => {
    const staticPlan = { accord, ...repaired, static: 's24' } as const;
    const view = snapshot(staticPlan);
    expect(view.tracking).toMatchObject({ ...observations.static.s24, floating: true, withdrawn: true,
      pinnedProbe: harbor.topology.static.pinnedProbe, events: harbor.topology.static.trackEvents });
    expect(view.route).toMatchObject({ prefix: '198.51.100.0/24', via: 'L', ad: 10, source: 'static' });
    const filtered = incidentStart(accord, 's24', 'reject');
    const success = runIncidentTrial(filtered, detour);
    expect(success).toMatchObject({ outcome: 'accepted', residual: { verifiedTrips: ['4'], residualLeak: false } });
    const wrong = runIncidentTrial(filtered, { ...detour, predict: 'P' });
    expect(wrong).toMatchObject({ outcome: 'rejected', residual: { retryAllowed: true, verifiedTrips: ['4'] } });
    expect(wrong.events).toEqual(success.events);
    expect(runIncidentTrial(incidentStart(accord, 's24'), detour).outcome).toBe('rejected');
    expect(runIncidentTrial(filtered, detour)).toEqual(success);
  });

  it.each(accords)('%s · refuses to certify an untracked, absent or non-floating backup', accord => {
    const plan = { accord, ...repaired };
    const stuck = snapshot({ ...plan, static: 'noTrack' });
    expect(stuck.route).toMatchObject({ source: 'static', via: 'X', ad: 1 });
    expect(stuck.ipv4).toMatchObject({ forward: ['M','G'], stop: 'lost-GX', reply: [] });
    expect(stuck.tracking?.withdrawn).toBe(false);
    expect(snapshot({ ...plan, static: 'noBackup' }).route.source).toBe('iBGP');
    expect(snapshot({ ...plan, static: 'noFloat' }).tracking?.floating).toBe(false);
    for (const option of ['noTrack','noBackup','noFloat'] as const) {
      const result = runIncidentTrial(incidentStart(accord, option, 'reject'), detour);
      expect(result).toMatchObject({ outcome: 'rejected', residual: { retryAllowed: true, earned: [], verdict: null } });
      if (option === 'noBackup') expect(result.events).toContainEqual({
        type: 'route.selected', ms: 360, prefix: '198.51.100.0/24', via: 'L', ad: 200, rule: 'only-match',
      });
    }
  });

  it.each(accords)('%s · the origin of a letter never changes forwarding', accord => {
    for (const origin of ['spare','courier','dead','blank']) {
      for (const [start, action] of [[incidentStart(accord), dynamic], [incidentStart(accord, 's25'), detour]] as const) {
        expect(runIncidentTrial({ ...start, origin }, action)).toEqual(runIncidentTrial(start, action));
      }
    }
  });

  it.each(accords)('%s · withdrawing P also permits a higher-distance /25 on the G–L link', accord => {
    const start = incidentStart(accord, 'lostTie', 'reject');
    const result = runIncidentTrial(start, detour);
    expect(result.outcome).toBe('accepted');
    expect(result.events).toContainEqual({ type: 'route.selected', ms: 360, prefix: '198.51.100.0/25',
      via: 'L', ad: 25, rule: 'longest-match' });
    expect(result.residual).toMatchObject({ verifiedTrips: ['4'], verdict: null, choiceWrites: 0 });
  });

  it('keeps the terminal echo and the two letter observations on their separate T025 clocks', () => {
    const packets = readFileSync('tests/fixtures/spec007/T025/cases.json');
    expect(createHash('sha256').update(packets).digest('hex')).toBe('ba455d9b8fe1031021beee14c507d1c11138aa5d3fd31a0eb3a9d024a100b9a3');
    const { cases } = JSON.parse(packets.toString());
    const { trace, letter, traceAt, sendAt } = observations.trips.v4;
    type Event = { type: string; ms: number; observer: string };
    function last(id: string, event: string) {
      const row = cases.find((r: Case) => r.id === id);
      return row.expected.events.filter((e: Event) => e.type === event).at(-1) as Event;
    }
    const echo = last(trace, 'reply.received'), arrival = last(letter, 'letter.received'), reply = last(letter, 'reply.received');
    const events = runIncidentTrial(incidentStart('DUAL'), dynamic).events;
    expect(events.slice(-4, -1)).toStrictEqual([
      { type: 'trace.replayed', case: trace, ms: traceAt, terminalMs: traceAt + echo.ms },
      { type: 'letter.arrived', at: arrival.observer, ms: sendAt + arrival.ms },
      { type: 'reply.observed', at: reply.observer, via: observations.trips.v4.capture.slice(1,-1), ms: sendAt + reply.ms },
    ]);
  });

  it('keeps the two /26s, the unused half, and the neighboring block separate at R', () => {
    for (const host of [0,31,63,64,127]) expect(lookupIncidentSummary('192.0.2.' + host)).toBe('G');
    for (const host of [128,200,255]) {
      expect(lookupIncidentSummary('192.0.2.' + host)).toBe('Null0');
      expect(lookupIncidentSummary('192.0.2.' + host, false)).toBeNull();
    }
    expect(lookupIncidentSummary('192.0.3.0')).toBeNull();
  });
});

describe('NW24 · authored input boundary', () => {
  const initial = incidentStart('DUAL');
  it('preserves the missing-profile recovery and awards nothing', () => {
    const { alternatives: _alternatives, ...expected } = deck.cases.find((row: Case) => row.id === 'T027.invalid.profile').expected;
    expect(runIncidentTrial({ ...initial, incident: null }, dynamic)).toStrictEqual(expected);
  });
  it('does not accept an ambiguous source, wrong rehearsal or crossed prompts', () => {
    const absent = Array.from(dynamic.steps);
    delete absent[2];
    const bad: [unknown, unknown][] = [
      [null, dynamic], [{ ...initial, instant: 'after-loss' }, dynamic], [{ ...initial, accord: 'Link-State' }, dynamic],
      [{ ...initial, origin: 'oldest' }, dynamic], [{ ...initial, get origin(): never { throw new Error('getter'); } }, dynamic],
      [{ ...initial, configuration: 2 }, dynamic], [{ ...initial, attempt: 1 }, dynamic], [{ ...initial, earned: ['O24'] }, dynamic],
      [initial, detour], [initial, null], [initial, { ...dynamic, steps: absent }],
      [initial, { ...dynamic, steps: [...dynamic.steps].reverse() }], [initial, { ...dynamic, steps: [...dynamic.steps, 'send'] }],
      [initial, { ...dynamic, explain: null }], [initial, { ...dynamic, accepted: true }],
      [incidentStart('DUAL','s24'), { ...detour, predict: 4 }],
    ];
    for (const [input, action] of bad) {
      const result = runIncidentTrial(input, action as IncidentAction);
      expect(result).toMatchObject({ outcome: 'authoring-error', residual: { learnerFailure: false, saveWrites: 0,
        earned: [], newItems: [], preparation: 'unchanged', choiceWrites: 0 } });
    }
  });
  it('refuses unsupported tables or an injected route instead of selecting defaults', () => {
    const valid = { accord: 'Link-State', ...repaired };
    for (const input of [null, undefined, {}, { ...valid, accord: 'OSPF' }, { ...valid, static: 'toString' },
      { ...valid, static: null }, { ...valid, summary: 'loop' }, { ...valid, policy: false }, { ...valid, route: 'L' },
      Object.create(valid)]) {
      expect(inspectIncident(input as IncidentPlan).outcome).toBe('authoring-error');
    }
  });
});
