// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  locatorStart, rolesStart, runTunnelTrial, shortcutStart,
  type TunnelAction, type TunnelProfile, type TunnelResult,
} from '../../../src/domain/network/tunnel.ts';

interface Trial {
  id: string; model: string; version: number; profile: TunnelProfile; initial: object; action: TunnelAction;
  expected: TunnelResult & { alternatives: { caseId?: string; locatorName?: string; constraint?: string }[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T021/cases.json');
const trials: Trial[] = JSON.parse(bytes.toString()).cases.filter((c: Trial) => c.model === 'NW17');
const stations = trials.filter(c => ['roles', 'shortcut', 'locator'].includes(c.profile));
const compare = {
  type: 'compare', gre: 'plain', esp: 'confidentiality-and-integrity-selected', ah: 'integrity-no-confidentiality',
  nat: 'breaks-AH-address-coverage', ike: 'control', initialUdp: 500, afterNatUdp: 4500,
} as const;
const trace = {
  type: 'trace', registrationOrder: ['A', 'B'], expectedResolution: '198.51.100.3', predictDataPath: ['A', 'B'],
} as const;
const map = { type: 'map', outerDestination: '203.0.113.2' } as const;

function refused(profile: TunnelProfile, initial: unknown, action: unknown) {
  const trial = runTunnelTrial(profile, initial, action as TunnelAction);
  expect(trial.outcome).toBe('authoring-error');
  expect(trial.reason).toBe('outside-tunnel-profile');
  expect(trial.events).toStrictEqual([{ type: 'fixture.refused', field: expect.any(String), reason: trial.reason }]);
  expect(trial.residual).toStrictEqual({ learnerFailure: false, recovery: 'correct-fixture',
    stateChanged: false, objectiveProof: null, saveChanged: false, retry: false });
}

describe('NW17 v1 · three optional control stations', () => {
  it('pins the whole deck and covers the remaining 12 trials alongside the 30 sizing exercises', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('820e33262c026703b65e157d57ccd9c798cf9ccb14767afd5f99387c35645cdb');
    expect(trials).toHaveLength(42);
    expect(trials.flatMap(c => c.expected.events)).toHaveLength(229);
    expect(stations).toHaveLength(12);
    expect(stations.flatMap(c => c.expected.events)).toHaveLength(86);
    for (const [profile, start] of [['roles', rolesStart()], ['shortcut', shortcutStart()], ['locator', locatorStart()]] as const) {
      expect(stations.find(c => c.profile === profile)?.initial).toStrictEqual(start);
      expect(runTunnelTrial(profile, start, { type: 'validate' })).toStrictEqual({
        outcome: 'observed', events: [{ type: 'fixture.valid' }],
        residual: { stateChanged: false, objectiveProof: null, saveChanged: false, retry: false },
      });
    }
  });

  it.each(stations)('$id', ({ profile, version, initial, action, expected }) => {
    expect(version).toBe(1);
    const before = structuredClone({ initial, action });
    const { alternatives, ...observations } = expected;
    const trial = runTunnelTrial(profile, initial, action);
    expect(trial).toStrictEqual(observations);
    expect(runTunnelTrial(profile, initial, action)).toStrictEqual(trial);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(trial.events[0]) && Object.isFrozen(trial.residual)).toBe(true);
    for (const alternative of alternatives) {
      if (alternative.caseId) {
        const other = stations.find(c => c.id === alternative.caseId)!;
        const replay = runTunnelTrial(profile, other.initial, other.action);
        expect(replay.residual).toStrictEqual(trial.residual);
        expect(replay.events.slice(6)).toStrictEqual(trial.events.slice(6));
      } else if (alternative.locatorName) {
        expect(alternative.locatorName).toBe('etr');
        expect(runTunnelTrial(profile, initial, { type: 'map', locatorName: 'etr' })).toStrictEqual(trial);
      } else {
        expect(alternative.constraint).toBeTruthy();
        const reordered = Object.fromEntries(Object.entries(action).reverse()) as TunnelAction;
        expect(runTunnelTrial(profile, initial, reordered)).toStrictEqual(trial);
      }
    }
  });

  it('checks each role and each port independently while preserving the measured cards', () => {
    const start = { espServices: ['integrity', 'confidentiality'], translateSource: true };
    const measured = runTunnelTrial('roles', start, compare);
    expect(measured).toStrictEqual(runTunnelTrial('roles', rolesStart(), compare));
    expect(measured.outcome).toBe('accepted');
    for (const mistake of [
      { gre: 'confidentiality' }, { esp: 'integrity-only' }, { ah: 'confidentiality' },
      { nat: 'AH-ignores-addresses' }, { ike: 'data' }, { initialUdp: 4500 }, { afterNatUdp: 500 },
      { initialUdp: 1 }, { afterNatUdp: 65535 },
    ]) {
      const trial = runTunnelTrial('roles', start, { ...compare, ...mistake });
      expect(trial).toStrictEqual({ ...measured, outcome: 'rejected', residual: { ...measured.residual, retry: true } });
    }
  });

  it('resolves each direction from the hub in either order, independently of both predictions', () => {
    const bindings = { '10.17.0.2': '198.51.100.2', '10.17.0.3': '198.51.100.3' };
    for (const registrationOrder of [['A', 'B'], ['B', 'A']] as const) for (const reverse of [false, true]) {
      const [sender, peer] = reverse ? ['B', 'A'] as const : ['A', 'B'] as const;
      const target = reverse ? '10.17.0.2' : '10.17.0.3';
      const nbma = bindings[target], sourceNbma = reverse ? '198.51.100.3' : '198.51.100.2';
      for (const host of [1, 89, 254]) {
        const destination = (reverse ? '10.31.0.' : '10.32.0.') + host;
        const start = shortcutStart((reverse ? '10.32.0.' : '10.31.0.') + (255 - host), destination);
        for (const expectedResolution of [null, sourceNbma, target, nbma]) {
          for (const predictDataPath of [[sender, peer], [sender, 'H', peer], [peer, sender]] as const) {
            const trial = runTunnelTrial('shortcut', start, { type: 'trace', registrationOrder, expectedResolution, predictDataPath });
            const accepted = expectedResolution === nbma && predictDataPath.length === 2 && predictDataPath[0] === sender;
            expect(trial.outcome).toBe(accepted ? 'accepted' : 'rejected');
            expect(trial.events.filter(e => e.type === 'registration.request').map(e => e['sender'])).toStrictEqual(registrationOrder);
            expect(trial.events.slice(6)).toStrictEqual([
              { type: 'registration.checked', hubRows: 2, spokeDirectCache: [] },
              { type: 'route.selected', at: sender, destination, nextHop: target },
              { type: 'resolution.request', sender, to: 'H', target },
              { type: 'resolution.reply', sender: 'H', to: sender, target, nbma, authoritative: true },
              { type: 'shortcut.cached', at: sender, target, nbma },
              { type: 'data.direct', path: [sender, peer], outer: [sourceNbma, nbma] },
            ]);
            expect(trial.residual).toStrictEqual({
              hubCache: bindings, spokeCache: { [sender]: { [target]: nbma }, [peer]: {} }, direct: [sender, peer],
              objectiveProof: null, saveChanged: false, retry: !accepted,
            });
          }
        }
      }
    }
  });

  it('maps all 254 unicast EIDs and keeps the unchanged inner pair distinct from the outer pair', () => {
    for (let host = 1; host <= 254; host++) {
      const destinationEid = '10.18.0.' + host;
      const initial = locatorStart(destinationEid);
      const actual = runTunnelTrial('locator', initial, map);
      expect(actual.outcome).toBe('accepted');
      expect(actual.events).toStrictEqual([
        { type: 'eid.matched', eid: destinationEid, prefix: '10.18.0.0/24', rloc: '203.0.113.2' },
        { type: 'lisp.addresses', inner: ['10.17.0.7', destinationEid], outer: ['203.0.113.1', '203.0.113.2'] },
      ]);
      expect(actual.residual).toStrictEqual({ destinationEid, locator: '203.0.113.2', objectiveProof: null, saveChanged: false, retry: false });
      expect(runTunnelTrial('locator', initial, { type: 'map', locatorName: 'etr' })).toStrictEqual(actual);
      for (const claim of [{ type: 'map', outerDestination: destinationEid }, { type: 'map', locatorName: 'itr' }] as const) {
        expect(runTunnelTrial('locator', initial, claim)).toStrictEqual({
          ...actual, outcome: 'rejected', residual: { ...actual.residual, retry: true },
        });
      }
    }
  });

  it('isolates mutable predictions and initial caches from every frozen trace', () => {
    const start = shortcutStart(), action = structuredClone(trace);
    const first = runTunnelTrial('shortcut', start, action);
    expect(first.outcome).toBe('accepted');
    expect(Object.isFrozen(first.residual['spokeCache'])).toBe(true);
    expect(Object.isFrozen(first.events.at(-1)?.['outer'])).toBe(true);
    expect(Reflect.set(action.predictDataPath, 1, 'H')).toBe(true);
    expect(Reflect.set(start.spokeCache.B, '10.17.0.2', '198.51.100.2')).toBe(true);
    expect(runTunnelTrial('shortcut', shortcutStart(), trace)).toStrictEqual(first);
    refused('shortcut', start, action);
  });

  it('refuses individual missing fields, profile mixing, invented proofs and incomplete actions', () => {
    for (const { profile, initial, action } of stations) {
      for (const field of Object.keys(initial)) {
        const copy = structuredClone(initial);
        Reflect.deleteProperty(copy, field);
        refused(profile, copy, action);
      }
      for (const field of Object.keys(action)) {
        const copy = structuredClone(action);
        Reflect.deleteProperty(copy, field);
        refused(profile, initial, copy);
      }
      refused(profile, { ...initial, objectiveProof: 'spec007:O17' }, action);
      refused(profile, initial, { ...action, expected: true });
      refused(profile, initial, { type: 'inspect' });
      for (const other of ['roles', 'shortcut', 'locator'] as const) if (other !== profile) refused(other, initial, action);
    }
  });

  it('refuses unsupported cards, stale caches, broken arrays and addresses outside the two maps', () => {
    const validate = { type: 'validate' };
    for (const espServices of [[], ['integrity'], ['integrity', 'integrity'], ['integrity', 'unknown'], Array(2)]) {
      refused('roles', { espServices, translateSource: true }, validate);
    }
    refused('roles', { ...rolesStart(), translateSource: false }, validate);
    for (const invalid of [0, -1, NaN, Infinity, 1.2, 65536, '500']) {
      refused('roles', rolesStart(), { ...compare, initialUdp: invalid });
      refused('roles', rolesStart(), { ...compare, afterNatUdp: invalid });
    }
    for (const invalid of ['', ' ', 51, null, {}, 'x'.repeat(1024)]) refused('roles', rolesStart(), { ...compare, ah: invalid });
    for (const registrationOrder of [[], ['A'], ['A', 'A'], ['A', 'H'], ['B', 'A', 'B'], Array(2)]) {
      refused('shortcut', shortcutStart(), { ...trace, registrationOrder });
    }
    for (const predictDataPath of [['A'], ['A', 'C'], ['A', 'H', 'B', 'H'], Array(2)]) {
      refused('shortcut', shortcutStart(), { ...trace, predictDataPath });
    }
    for (const patch of [{ hubCache: { '10.17.0.3': '198.51.100.3' } }, { spokeCache: { A: {} } },
      { source: '10.32.0.254' }, { destination: '10.31.0.7' }, { destination: '10.32.0.255' }, { source: '10.31.0.0' }]) {
      refused('shortcut', { ...shortcutStart(), ...patch }, validate);
    }
    for (const address of ['10.18.0.0', '10.18.0.255', '10.18.1.1', '10.17.255.254']) refused('locator', locatorStart(address), validate);
    for (const address of ['', '10.18.0.01', '10.18.0.256', '10.18.0.2/24', ' 10.18.0.7', '2001:db8::1', null, 1]) {
      refused('locator', { destinationEid: address }, map);
      refused('locator', locatorStart(), { type: 'map', outerDestination: address });
      if (address !== null) refused('shortcut', shortcutStart(), { ...trace, expectedResolution: address });
    }
    refused('locator', locatorStart(), { ...map, locatorName: 'etr' });
    refused('locator', locatorStart(), { type: 'map', locatorName: 'other' });
  });
});
