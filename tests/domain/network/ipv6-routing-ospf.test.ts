// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  adj6CardStart, adj6Start, ospf6Profiles, runOspf6Trial, spf6Start, static6CardStart, static6Start,
  type Ospf6Action, type Ospf6Profile, type Ospf6Result,
} from '../../../src/domain/network/ipv6-routing-ospf.ts';

interface Trial {
  id: string; model: string; version: number; profile: Ospf6Profile; initial: object;
  action: Ospf6Action; expected: Ospf6Result & { alternatives: object[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T024/cases.json');
const deck = JSON.parse(bytes.toString()) as { profiles: Record<string, unknown>; cases: Trial[] };
const trials = deck.cases.filter(c => c.model === 'NW22' && ['static', 'adj', 'spf'].includes(c.profile));
const accords = ['Link-State', 'DUAL'] as const;
const validate = { type: 'validate' } as const;
const routes = [
  { prefix: '::/0', via: 'fe80::2', interface: 'Gi0/1' },
  { prefix: '2001:db8:22:f::/64', via: 'fe80::2', interface: 'Gi0/2' },
] as const;
const configure = { type: 'configure-static', routes } as const;
const form = { type: 'form', routerID: '192.0.2.21', source: 'fe80::a' } as const;
const repair = { type: 'repair', predictD: ['ABD', 'ACED'] } as const;
const component = { outcome: 'accepted', residual: { credit: 'component-only', saveWrites: 0, retry: false } };
const retry = { outcome: 'rejected', residual: { credit: 'none', saveWrites: 0, retry: true } };
const observed = { outcome: 'observed', residual: { credit: 'none', saveWrites: 0, retry: false, unchanged: true } };

function refuse(profile: Ospf6Profile, initial: unknown, action: unknown = validate) {
  const result = runOspf6Trial(profile, initial, action as Ospf6Action);
  expect(result.outcome).toBe('authoring-error');
  expect(result.events).toStrictEqual([{ type: 'scenario.refused', reason: result.reason, field: expect.any(String) }]);
  expect(result.residual).toStrictEqual({ learnerFailure: false, unchanged: true, recovery: 'correct-input-and-reload',
    saveWrites: 0, credit: 'none', retry: true });
}

describe('NW22 v1 · The Great Recalculation', () => {
  it('pins the independent inputs, station counts and cold starts', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('24e81617dbdf8da0c37f5e391b009892aee0bfa00844f5478beaed29cb77a96f');
    expect(deck.profiles).toMatchObject(ospf6Profiles);
    for (const [key, cases, events] of [['static', 6, 16], ['adj', 9, 33], ['spf', 8, 30]] as const) {
      const rows = trials.filter(c => c.profile === key);
      expect(rows).toHaveLength(cases);
      expect(rows.flatMap(c => c.expected.events)).toHaveLength(events);
    }
    for (const [profile, start] of [
      ['static', static6Start()], ['static', static6CardStart(routes)],
      ['adj', adj6Start('Link-State')], ['adj', adj6Start('DUAL')], ['adj', adj6CardStart('DUAL', form.routerID)],
      ['spf', spf6Start('Link-State')], ['spf', spf6Start('DUAL')],
    ] as const) {
      expect(trials.filter(c => c.profile === profile).map(c => c.initial)).toContainEqual(start);
      expect(runOspf6Trial(profile, start, validate)).toMatchObject(observed);
    }
  });

  it.each(trials)('$id · ordered events, outcome, residual and reason', ({ version, profile, initial, action, expected }) => {
    expect(version).toBe(1);
    const before = structuredClone({ initial, action });
    const { alternatives, ...recording } = expected;
    const result = runOspf6Trial(profile, initial, action);
    expect(result).toStrictEqual(recording);
    expect(runOspf6Trial(profile, initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial) || Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(result.events[0]) && Object.isFrozen(result.residual)).toBe(true);
    if (profile === 'spf' && alternatives.length) {
      expect(alternatives).toStrictEqual([{ unorderedCompletePaths: ['ABD', 'ACED'] }]);
    }
  });

  it('requires the interface for both link-local hops, preserves the first installation and follows longest match', () => {
    const zones = [null, 'Gi0/1', 'Gi0/2'] as const;
    for (const wide of zones) for (const narrow of zones) for (const reverse of [false, true]) {
      const supplied = [{ ...routes[0], interface: wide }, { ...routes[1], interface: narrow }];
      if (reverse) supplied.reverse();
      const actual = runOspf6Trial('static', static6Start(), { ...configure, routes: supplied });
      expect(actual).toMatchObject(wide === 'Gi0/1' && narrow === 'Gi0/2' ? component : retry);
      const stop = supplied.findIndex(row => row.interface === null);
      if (stop >= 0) {
        expect(actual.residual).toMatchObject({ routes: supplied.slice(0, stop), stoppedAt: stop });
        expect(actual.events).toHaveLength(stop + 1);
        expect(actual.events.at(-1)).toMatchObject({ type: 'configuration.refused', reason: 'link-local-interface-required' });
      } else {
        expect(actual.residual).toMatchObject({ routes: supplied,
          peers: [wide, narrow].map(port => port === 'Gi0/1' ? 'Spire' : 'Ferry') });
        expect(actual.events[2]).toMatchObject({ type: 'lookup', match: { prefix: '::/0', interface: wide } });
        expect(actual.events[3]).toMatchObject({ type: 'lookup', match: { prefix: '2001:db8:22:f::/64', interface: narrow } });
      }
    }
  });

  it('normalizes equivalent prefixes and next hops and detaches the live readings from the caller', () => {
    const supplied = [{ ...routes[0], prefix: '0:0:0:0:0:0:0:0/0', via: 'FE80::0002' },
      { ...routes[1], prefix: '2001:0DB8:0022:000F::/64', via: 'fe80:0:0:0:0:0:0:2' }];
    const actual = runOspf6Trial('static', static6Start(), { ...configure, routes: supplied });
    const card = runOspf6Trial('static', static6CardStart(supplied), { type: 'inspect', command: 'show ipv6 route' });
    supplied[0]!.via = '::1';
    expect(actual).toStrictEqual(runOspf6Trial('static', static6Start(), configure));
    expect(card).toMatchObject({ ...observed, events: [{ type: 'card', rows: routes }] });
    expect(Object.isFrozen(ospf6Profiles.static.topology.links)).toBe(true);
  });

  it.each(accords)('checks numeric identity, the actual local source and the skip control on %s', accord => {
    const start = adj6Start(accord);
    for (const id of ['0.0.0.1', '1.2.3.4', '192.0.2.23', '255.255.255.255']) {
      const result = runOspf6Trial('adj', start, { ...form, routerID: id, source: 'FE80:0:0:0:0:0:0:000A' });
      expect(result).toMatchObject(component);
      expect(result.residual).toMatchObject({ accord, state: 'Full', localID: id, neighbor: 'fe80::b' });
      expect(runOspf6Trial('adj', adj6CardStart(accord, id), { type: 'inspect', command: 'show ospfv3 neighbor' }))
        .toMatchObject(observed);
    }
    for (const change of [{ routerID: null }, { routerID: '0.0.0.0' }, { routerID: ' 192.0.2.22 ' },
      { routerID: '10.0.0.256' }, { routerID: '2001:db8::1' }, { source: null }, { source: 'fe80::b' },
      { source: 'fe80::d' }, { source: '2001:db8:22:3::a' }, { skip: true }]) {
      const actual = runOspf6Trial('adj', start, { ...form, ...change });
      expect(actual).toMatchObject(retry);
      expect(actual.events).toMatchObject([{ type: 'configuration.refused', phase: 'preflight' }]);
      expect(actual.residual).toMatchObject({ state: 'Down', localID: null, hellos: 0 });
    }
  });

  it('keeps both synchronized tables on prediction misses and gives no assignment for comparison', () => {
    const start = spf6Start('Link-State');
    const complete = runOspf6Trial('spf', start, repair);
    for (const predictD of [[], ['ACED'], ['ABD', 'ABD'], ['ABD', 'ACED', 'ABD'], ['ABD', 'DECA'],
      ['ACD'], ['ABCD'], ['ACBD'], ['ABD', 'ACED', 'ACD']]) {
      const trial = runOspf6Trial('spf', start, { ...repair, predictD });
      expect(trial).toMatchObject(retry);
      expect(trial.events.slice(0, -1)).toStrictEqual(complete.events);
      expect(trial.residual).toStrictEqual({ ...complete.residual, retry: true, credit: 'none' });
      if (predictD.includes('ACBD') || predictD.includes('ABCD')) {
        expect(trial.events.at(-1)).toMatchObject({ reason: 'failed-edge' });
      }
    }
    for (const accord of accords) {
      const seen = runOspf6Trial('spf', spf6Start(accord), { type: 'compare', predictD: repair.predictD });
      expect(seen).toMatchObject({ outcome: 'accepted', residual: { accord, credit: 'none', assignmentChanged: false } });
    }
    expect(runOspf6Trial('spf', spf6Start('DUAL'), repair)).toMatchObject({
      ...retry, events: [{ type: 'assignment.refused', reason: 'comparison-only', signed: 'DUAL', selected: 'Link-State' }],
    });
  });

  it('refuses unsupported inputs before a trial begins and checks replacements against actual fields', () => {
    const prior = static6CardStart(routes);
    const spf = spf6Start('Link-State');
    refuse('static', { ...static6Start(), requiredPeers: ['Ferry', 'Spire'] }, configure);
    refuse('static', { ...static6Start(), probes: ['2001:db8:22:e::7', '2001:db8:22:e::7'] }, configure);
    for (const change of [{ via: '192.0.2.2' }, { via: 'fe80::3' }, { prefix: '2001:db8::1/64' },
      { prefix: '::/129' }, { interface: 'Gi0/3' }, { prefix: routes[1].prefix }]) {
      const bad = [{ ...routes[0], ...change }, routes[1]];
      refuse('static', { routes: bad });
      refuse('static', static6Start(), { ...configure, routes: bad });
    }
    refuse('static', { ...prior, replacePath: '__proto__', withValue: routes });
    refuse('static', { ...prior, replacePath: 'initial.routes[1].via', withValue: '192.0.2.4' }, configure);
    refuse('static', { routes: [{ ...routes[0], interface: null }, routes[1]] });
    refuse('adj', { ...adj6CardStart('DUAL', form.routerID), synchronized: false });
    refuse('adj', adj6CardStart('DUAL', '192.0.2.22'));
    refuse('adj', { accord: null }, form);
    refuse('adj', { accord: 'DUAL' }, { ...form, skip: 1 });
    refuse('adj', { accord: 'DUAL' }, { ...form, routerID: 7 });
    refuse('adj', { accord: 'DUAL' }, { ...form, source: ['fe80::a'] });
    for (const bad of [{ accord: null }, { accord: 'Other' }, { adjacency: 'Loading' },
      { allLinksUp: false }, { links: { CB: 6 } }, { replacePath: 'topology.links.CB', withValue: null }]) {
      refuse('spf', { ...spf, ...bad }, repair);
    }
    refuse('spf', spf, { ...repair, predictD: ['AZD'] });
    refuse('spf', spf, { ...repair, selectAccord: 'DUAL' });
    refuse('spf', spf, { ...validate, reason: 'pass' });
    refuse('unknown' as Ospf6Profile, spf, repair);
    for (const [path, value] of Object.entries(ospf6Profiles.spf.topology.links)) {
      const changed = { ...spf, replacePath: 'topology.links.' + path, withValue: value + 1 };
      expect(runOspf6Trial('spf', changed, validate)).toMatchObject({ outcome: 'authoring-error', reason: 'unreviewed-prior-topology' });
      expect(runOspf6Trial('spf', { ...changed, withValue: value }, validate)).toMatchObject(observed);
    }
  });

  it('does not grade missing fields, sparse rows or surprise keys', () => {
    function* omitted(input: object): Generator<object> {
      for (const [key, field] of Object.entries(input)) {
        const copy = structuredClone(input) as Record<string, unknown>;
        delete copy[key];
        yield copy;
        if (field && typeof field === 'object') {
          for (const nested of omitted(field)) yield Object.assign(structuredClone(input), { [key]: nested });
        }
      }
    }
    for (const { profile, initial, action } of trials.filter(c => ['accepted', 'observed'].includes(c.expected.outcome))) {
      for (const input of omitted({ initial, action })) {
        const pair = input as Pick<Trial, 'initial' | 'action'>;
        refuse(profile, pair.initial, pair.action === undefined ? null : pair.action);
      }
      refuse(profile, { ...initial, credit: 'component-only' }, action);
      refuse(profile, initial, { ...action, saveWrites: 1 });
    }
  });

  it('requires plain data throughout the exercise and never evaluates accessors', () => {
    function read(): never { throw new Error('unexpected accessor invocation'); }
    const supplied = [...routes];
    Object.defineProperty(supplied, 0, { get: read });
    refuse('static', static6Start(), { ...configure, routes: supplied });
    refuse('static', static6Start(), { ...configure, routes: [{ ...routes[0], get via() { return read(); } }, routes[1]] });
    refuse('adj', { get accord() { return read(); } }, form);
    refuse('adj', adj6Start('DUAL'), { ...form, get type() { return read(); } });
    refuse('spf', spf6Start('DUAL'), Object.create(repair));
  });
});
