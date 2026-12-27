// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  adj6Start, dual6Start, isis6Start, mpBgp6Start, mtu6Start, ripng6Start, runIpv6RoutingTrial, spf6Start,
  static6Start, traceMtu6Trial, type Ipv6RoutingAction, type Ipv6RoutingProfile, type Ipv6RoutingResult, type Mtu6Action,
} from '../../../src/domain/network/ipv6-routing.ts';

interface Trial {
  id: string; model: string; version: number; profile: Ipv6RoutingProfile;
  initial: unknown; action: Ipv6RoutingAction;
  expected: Ipv6RoutingResult & { alternatives: unknown[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T024/cases.json');
const deck = JSON.parse(bytes.toString());
const trials: Trial[] = deck.cases.filter((row: Trial) => row.model === 'NW22');
const inspect = { type: 'inspect' } as const;
const validate = { type: 'validate' } as const;
const resize = { type: 'send', predict: 'drop-and-ptb', sourceAction: 'smaller-datagrams', retest: ['fit', 'tail'] } as const;
const large = mtu6Start();

function refused(profile: string, initial: unknown, action: unknown) {
  const trial = runIpv6RoutingTrial(profile as Ipv6RoutingProfile, initial, action as Ipv6RoutingAction);
  expect(trial.outcome).toBe('authoring-error');
  expect(trial.events).toStrictEqual([{ type: 'scenario.refused', field: expect.any(String), reason: trial.reason }]);
  expect(trial.residual).toStrictEqual({ learnerFailure: false, unchanged: true, recovery: 'correct-input-and-reload',
    credit: 'none', retry: true, saveWrites: 0 });
}

describe('NW22 v1 · the Citadel', () => {
  it('pins the independent six-profile deck and ordered observations', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('24e81617dbdf8da0c37f5e391b009892aee0bfa00844f5478beaed29cb77a96f');
    expect(createHash('sha256').update(JSON.stringify(trials)).digest('hex')).toBe('74f1fd5c0ba8505069c2d3575d50d4bf4f8c060169e49799505f8e22edeb617c');
    expect(trials).toHaveLength(46);
    expect(new Set(trials.map(t => t.profile))).toEqual(new Set(['static', 'adj', 'spf', 'dual', 'protocols', 'mtu']));
    expect(trials.reduce((count, t) => count + t.expected.events.length, 0)).toBe(306);
  });
  it.each(trials)('$id · replays every ordered event and the complete residual', row => {
    const { profile, initial, action, expected } = row;
    const { alternatives: _alternatives, ...trace } = expected;
    const original = structuredClone({ initial, action });
    const result = runIpv6RoutingTrial(profile, initial, action);
    expect(row.version).toBe(1);
    expect(result).toStrictEqual(trace);
    expect(runIpv6RoutingTrial(profile, initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(original);
    expect(Object.isFrozen(initial) || Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(result) && Object.isFrozen(result.events) &&
      result.events.every(Object.isFrozen) && Object.isFrozen(result.residual)).toBe(true);
    expect(result.residual.saveWrites).toBe(0);
  });
  it('validates the room starts without granting a component', () => {
    const starts = {
      static: [static6Start()], adj: [adj6Start('DUAL'), adj6Start('Link-State')],
      spf: [spf6Start('Link-State')], dual: [dual6Start('DUAL')],
      protocols: [isis6Start(), isis6Start(true), ripng6Start(), mpBgp6Start(), mpBgp6Start(false)],
      mtu: [large, mtu6Start('fit'), mtu6Start('expired'), mtu6Start('low'), mtu6Start('chain'), mtu6Start('source')],
    };
    for (const [profile, group] of Object.entries(starts)) {
      for (const initial of group) {
        expect(trials.filter(t => t.profile === profile).map(t => t.initial)).toContainEqual(initial);
        expect(runIpv6RoutingTrial(profile as Ipv6RoutingProfile, initial, validate)).toStrictEqual({
          outcome: 'observed', events: [{ type: 'scenario.valid' }],
          residual: { unchanged: true, saveWrites: 0, credit: 'none', retry: false },
        });
      }
    }
  });
  it.each(['DUAL', 'Link-State'] as const)('requires Full before the %s backbone and keeps inspection separate', accord => {
    const backbone = accord === 'DUAL' ? 'dual' : 'spf';
    const start = accord === 'DUAL' ? dual6Start(accord) : spf6Start(accord);
    const prediction = accord === 'DUAL' ? { backup: 'Gi0/2', reason: 'reported-below-fd' } as const
      : { predictD: ['ACED', 'ABD'] };
    refused(backbone, { ...start, adjacency: 'Loading' }, { type: 'repair', ...prediction });
    const full = runIpv6RoutingTrial('adj', adj6Start(accord), { type: 'form', routerID: '0.0.0.5', source: 'FE80::A' });
    expect(full.residual).toMatchObject({ state: 'Full', credit: 'component-only', accord });
    const inspectPath = runIpv6RoutingTrial(backbone, start, { type: 'compare', ...prediction });
    expect(inspectPath.residual.credit).toBe('none');
    const repair = runIpv6RoutingTrial(backbone, start, { type: 'repair', ...prediction });
    expect(repair.residual.credit).toBe('component-only');
    expect(inspectPath.events).toStrictEqual(repair.events);
  });
});

describe('Mirror · isolated protocol displays', () => {
  it('normalizes equivalent IPv6 next hops only within the declared peer relationship', () => {
    for (const share of [true, false]) {
      const peer = mpBgp6Start(share);
      const reply = runIpv6RoutingTrial('protocols', peer, inspect);
      expect(runIpv6RoutingTrial('protocols', {
        ...peer, nextHopGlobal: '2001:0DB8:0022:0007:0000:0:0:000B', peerLinkLocal: 'FE80:0000::B',
      }, inspect)).toStrictEqual(reply);
      expect(reply.events[0]).toMatchObject({ nextHopBytes: share ? 32 : 16 });
      expect(reply.residual).toMatchObject({ peerIPv6Routes: [], withdrawn: ['2001:db8:22:9::/64'] });
      expect(Object.isFrozen(peer.negotiated)).toBe(false);
    }
  });
  it('refuses unsupported address families, policy, next hops and RIPng snapshots', () => {
    for (const change of [{ negotiated: [1, 1] }, { negotiated: [2, 2] }, { negotiated: [2, 1, 0] },
      { nextHopReachable: false }, { peerLinkLocal: 'fe80::a' }, { nextHopGlobal: '192.0.2.22' },
      { nextHopGlobal: 'fe80::b' }, { shareSubnetWithPeerAndNextHop: 'yes' }, { scope: 'best-path' }]) {
      refused('protocols', { ...mpBgp6Start(), ...change }, inspect);
    }
    for (const change of [{ inboundCost: 0 }, { metric: 16 }, { metric: '1' }, { periodicResponse: false },
      { protocol: 'RIPv2' }, { srcPort: 520 }]) refused('protocols', { ...ripng6Start(), ...change }, inspect);
  });
});

describe('Packet Too Big and optional source exhibits', () => {
  it('compares all complete IP images from the real frames, including quotes, UDP checksums and fragments', () => {
    const observed: Record<string, string> = {};
    for (const { profile, initial, action } of trials) {
      if (profile !== 'mtu') continue;
      const trace = traceMtu6Trial(initial, action as Mtu6Action);
      expect(trace.result).toStrictEqual(runIpv6RoutingTrial(profile, initial, action));
      expect(Object.isFrozen(trace.packets)).toBe(true);
      for (const [name, image] of Object.entries(trace.packets)) {
        if (name in observed) expect(image).toBe(observed[name]);
        observed[name] = image;
      }
    }
    expect(Object.keys(observed)).toHaveLength(19);
    expect(observed).toStrictEqual({ ...deck.profiles.mtu.inputsHex, ...deck.profiles.mtu.resultsHex });
  });
  it('accepts both source descriptions only when every application octet reaches D once in order', () => {
    for (const sourceAction of ['smaller-datagrams', 'application-split'] as const) {
      for (const first of ['fit', 'tail', 'half1', 'half2'] as const) {
        for (const second of ['fit', 'tail', 'half1', 'half2'] as const) {
          const trial = runIpv6RoutingTrial('mtu', large, { ...resize, sourceAction, retest: [first, second] });
          const complete = first === 'fit' && second === 'tail' || first === 'half1' && second === 'half2';
          expect(trial.outcome).toBe(complete ? 'accepted' : 'rejected');
          expect(trial.residual.credit).toBe(complete ? 'component-only' : 'none');
          expect(trial.events.some(e => e.type === 'application.joined')).toBe(complete);
          expect(trial.residual).toMatchObject({ pmtu: 1280, routerFragments: 0, retry: !complete });
        }
      }
    }
  });
  it('keeps a missing retest pending, and an incorrect prediction cannot earn credit', () => {
    for (const predict of ['drop-and-ptb', 'router-fragments', 'time-exceeded', 'forward'] as const) {
      const trial = runIpv6RoutingTrial('mtu', large, { type: 'send', predict });
      expect(trial.outcome).toBe('rejected');
      expect(trial.residual).toMatchObject({ sourceRetestPending: true, credit: 'none', delivered: [], pmtu: 1280 });
      expect(trial.events.some(e => e.type === 'neighbor.cached')).toBe(false);
      expect(trial.events.at(-1)?.type).toBe('prediction.rejected');
    }
    for (const input of ['fit', 'expired'] as const) {
      const trial = runIpv6RoutingTrial('mtu', mtu6Start(input), resize);
      expect(trial.outcome).toBe('rejected');
      expect(trial.residual).toMatchObject({ pmtu: 1500, credit: 'none' });
      expect(trial.events.some(e => e.type === 'mtu.checked')).toBe(input === 'fit');
    }
  });
  it('validates authored replacements without admitting a new topology or a different packet', () => {
    for (const input of ['first', 'chain'] as const) {
      const hex = deck.profiles.mtu.inputsHex[input];
      const args = { input, replacePath: 'inputsHex.' + input };
      expect(runIpv6RoutingTrial('mtu', { ...args, withValue: hex.toUpperCase() }, validate).outcome).toBe('observed');
      for (const withValue of ['gg', hex.slice(1), hex.slice(0, -2) + 'ff', null]) {
        refused('mtu', { ...args, withValue }, validate);
      }
    }
    const path = { input: 'large', replacePath: 'topology.links.east-D' };
    expect(runIpv6RoutingTrial('mtu', { ...path, withValue: 1280 }, validate).outcome).toBe('observed');
    for (const withValue of [1279, '1280', NaN, 1280.01]) refused('mtu', { ...path, withValue }, validate);
    expect(runIpv6RoutingTrial('mtu', { ...path, withValue: 1281 }, validate)).toMatchObject({
      outcome: 'authoring-error', reason: 'unreviewed-link-mtu',
    });
  });
  it('rejects unsupported actions and malformed data without reading accessors or granting credit', () => {
    const trap = () => { throw Error('accessor ran'); };
    const accessor = Object.defineProperty({}, 'protocol', { get: trap });
    const hiddenValue = Object.defineProperty({}, 'type', { get: trap });
    const retest = Object.defineProperty(['fit', 'tail'], '1', { get: trap });
    const negotiated = Object.defineProperty([2, 1], '1', { get: trap });
    refused('protocols', accessor, inspect);
    refused('protocols', mpBgp6Start(), hiddenValue);
    refused('protocols', { ...mpBgp6Start(), negotiated }, inspect);
    refused('protocols', ripng6Start(), resize);
    refused('protocols', isis6Start(), { ...inspect, command: 'show ipv6 route' });
    refused('mtu', large, { ...resize, retest });
    refused('mtu', large, { ...resize, retest: [, 'tail'] });
    refused('mtu', large, { ...resize, retest: ['first', 'last'] });
    refused('mtu', large, { ...resize, sourceAction: 'router-fragments' });
    refused('mtu', { ...mtu6Start('source'), pmtu: 1279 }, inspect);
    refused('mtu', { ...large, replacePath: '__proto__.x', withValue: 1280 }, validate);
    refused('mtu', large, { ...resize, credit: 'component-only' });
    refused('mtu', large, inspect);
    refused('mtu', mtu6Start('chain'), resize);
    refused('bridge', large, resize);
    refused('mtu', null, null);
  });
});
