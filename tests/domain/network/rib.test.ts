// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { IOS_XE_DISTANCE, settleRib, type RibCandidate, type RibInput } from '../../../src/domain/network/rib.ts';
import deck from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import { hallInput } from './rib-fixture.ts';

function settled(input: RibInput) {
  const result = settleRib(input);
  if (result.outcome !== 'accepted') throw Error(JSON.stringify(result));
  return result;
}

function replace(input: RibInput, id: string, patch: Partial<RibCandidate>): RibInput {
  return { ...input, candidates: { ...input.candidates, [id]: { ...input.candidates[id]!, ...patch } } };
}

function reversed<T>(rows: Readonly<Record<string, T>>) {
  return Object.fromEntries(Object.entries(rows).reverse());
}

describe('NW05 RIB snapshots', () => {
  it('uses the reviewed IOS XE distance subset and all 15 configurations', () => {
    const { tables } = deck.profiles.hall;
    expect(IOS_XE_DISTANCE).toEqual(tables.distance);
    expect(Object.keys(tables.configurations)).toEqual(Object.keys(deck.evidence.views));
    expect(Object.keys(deck.evidence.views)).toHaveLength(15);
  });

  it.each(Object.entries(deck.evidence.views))('matches every offer, exclusion and dependency in %s', (name, view) => {
    const input = hallInput(name);
    const before = structuredClone(input);
    const result = settled(input);
    expect(input).toEqual(before);
    expect(result.family).toBe(input.family);
    expect(result.vrf).toBe(input.vrf);
    expect(result.installed).toHaveLength(view.rib.length);
    expect(result.excluded).toHaveLength(view.excluded.length);
    for (const { resolution, immediate, ...row } of result.installed) {
      expect(row).toEqual(view.rib.find(entry => entry.route === row.route));
      expect(view.fib.find(entry => entry.route === row.route)).toMatchObject({ resolution, immediate });
    }
    for (const row of result.excluded) expect(row).toEqual(view.excluded.find(entry => entry.route === row.route));
    const ids = [...result.installed, ...result.excluded].map(row => row.route);
    expect(ids.sort()).toEqual(Object.keys(input.candidates).sort());
    expect(settleRib({ ...input, candidates: reversed(input.candidates), interfaces: reversed(input.interfaces) }))
      .toEqual(result);
  });

  it('reproduces the three malformed RIB inputs without returning a partial table', () => {
    const input = hallInput('base');
    const { vrf, maxNextHopLookups, ...rest } = input;
    const malformed = {
      'NW05.invalid-vrf': { ...rest, maxNextHopLookups },
      'NW05.invalid-termination': { ...rest, vrf },
      'NW05.invalid-interface': replace(input, 'c6', { interface: 'Gi9/9' }),
    };
    for (const [id, value] of Object.entries(malformed)) {
      const { expected } = deck.cases.find(card => card.id === id)!;
      const error = settleRib(value as RibInput);
      expect(error).toMatchObject({ outcome: expected.outcome, reason: expected.reason });
      expect(error).not.toHaveProperty('installed');
    }
  });
});

describe('NW05 preference and withdrawal controls', () => {
  it('compares OSPF costs on canonical exact prefixes before AD, with no EIGRP cost comparison', () => {
    const input = replace(hallInput('dual'), 'right', { metric: 19, prefix: '198.51.100.0 255.255.255.128' });
    const { installed, excluded } = settled(input);
    expect(installed).toContainEqual(expect.objectContaining({ route: 'right', prefix: '198.51.100.0/25', metric: 19 }));
    expect(excluded).toEqual([
      { route: 'left', reason: 'higher-ospf-cost', path: ['right'] },
      { route: 'o24', reason: 'higher-ad', path: ['d24'] },
    ]);
    const shifted = settled(replace(input, 'right', { prefix: '198.51.100.128/25' }));
    expect(shifted.installed.filter(row => row.source === 'ospf').map(row => row.route)).toEqual(['left', 'right']);
  });

  it('recalculates the winner when a static distance changes or becomes unusable', () => {
    const input = hallInput('base');
    expect(settled(replace(input, 's24', { distanceOverride: 21 })).excluded).toContainEqual({
      route: 's24', reason: 'higher-ad', path: ['b24'],
    });
    expect(settled(replace(input, 's24', { distanceOverride: 255 })).excluded).toContainEqual({
      route: 's24', reason: 'distance-255', path: [],
    });
    expect(settleRib(replace(input, 's24', { distanceOverride: 20 }))).toMatchObject({
      outcome: 'authoring-error', reason: 'ambiguous-selection',
    });
  });

  it('reports the OSPF winner before comparing it with another source for the same prefix', () => {
    const input = replace(hallInput('base'), 'left', { prefix: '198.51.100.0/24' });
    expect(settled(input).excluded).toEqual([
      { route: 'b24', reason: 'higher-ad', path: ['s24'] },
      { route: 'left', reason: 'higher-ad', path: ['s24'] },
      { route: 'o24', reason: 'higher-ospf-cost', path: ['left'] },
    ]);
  });

  it('refuses an unspecified tiebreaker and invalid model limits', () => {
    const input = hallInput('base');
    expect(settleRib({ ...input, ospfMaximumPaths: 1 })).toMatchObject({
      outcome: 'authoring-error', reason: 'ambiguous-selection',
    });
    for (const value of [0, -1, 1.5, Infinity, NaN]) {
      expect(settleRib({ ...input, ospfMaximumPaths: value })).toEqual({
        outcome: 'authoring-error', reason: 'invalid-path-limit',
      });
      expect(settleRib({ ...input, maxNextHopLookups: value })).toEqual({
        outcome: 'authoring-error', reason: 'missing-termination-rule',
      });
    }
  });

  it('separates an empty scope from an unsupported family or unusable local address', () => {
    const input = hallInput('base');
    expect(settled({ ...input, candidates: {}, interfaces: {} })).toEqual({
      outcome: 'accepted', vrf: input.vrf, family: input.family, installed: [], excluded: [],
    });
    expect(settleRib({ ...input, family: 'other' as RibInput['family'] })).toEqual({
      outcome: 'authoring-error', reason: 'invalid-family',
    });
    for (const address of ['203.0.113.4', '203.0.113.6', '203.0.113.7', '203.0.113.9', 'fe80::1']) {
      const interfaces = { ...input.interfaces, 'Gi0/0': { ...input.interfaces['Gi0/0']!, address } };
      expect(settleRib({ ...input, interfaces })).toEqual({
        outcome: 'authoring-error', reason: 'invalid-interface', id: 'Gi0/0',
      });
    }
  });

  it('requires an up, distinct terminal peer and admits the next eligible source when the link fails', () => {
    const input = hallInput('absent');
    const interfaces = { ...input.interfaces, 'Gi0/0': { ...input.interfaces['Gi0/0']!, link: 'down' as const } };
    const down = settled({ ...input, interfaces });
    expect(down.installed.find(row => row.prefix === '198.51.100.0/24')?.route).toBe('b24');
    expect(down.excluded).toContainEqual({ route: 'c6', reason: 'interface-down', path: ['c6'] });
    expect(down.excluded).toContainEqual({ route: 's24', reason: 'interface-down', path: ['s24', 'c6'] });
    expect(settled(replace(input, 's24', { nextHop: '203.0.113.5' })).excluded).toContainEqual({
      route: 's24', reason: 'not-connected-peer', path: ['s24', 'c6'],
    });
  });

  it('binds a renamed VRF and interface, a new /31 and a new terminal next hop without looking at the cache', () => {
    const input = hallInput('base');
    const vrf = 'UPLAND';
    const prefix = '10.10.0.0/31';
    const nextHop = '10.10.0.1';
    const table = settled({
      ...input, vrf, interfaces: { west: { vrf, prefix, address: '10.10.0.0', peer: nextHop, link: 'up' } },
      candidates: {
        ridge: { ...input.candidates['c6']!, prefix, interface: 'west' },
        fork: { ...input.candidates['s24']!, prefix: '10.40.0.0/16', nextHop },
      },
    });
    expect(table.vrf).toBe(vrf);
    expect(table.installed[0]).toMatchObject({
      route: 'fork', interface: 'west', immediate: nextHop, resolution: ['fork', 'ridge'],
    });
    expect(settleRib({ ...input, vrf })).toMatchObject({ outcome: 'authoring-error', reason: 'invalid-interface' });
  });

  it('retains a valid suffix at a changed lookup ceiling and excludes a withdrawn terminal', () => {
    const input = hallInput('nested');
    const limited = settled({ ...input, maxNextHopLookups: 2 });
    expect(limited.excluded).toContainEqual({ route: 'outer', reason: 'depth-exceeded', path: ['outer', 'middle', 'inner'] });
    expect(limited.installed.find(row => row.route === 'middle')?.resolution).toEqual(['middle', 'inner', 'c6']);
    expect(settled(replace(input, 'inner', { distanceOverride: 255 })).excluded).toContainEqual({
      route: 'outer', reason: 'no-next-hop-route', path: ['outer', 'middle'],
    });
  });

  it('keeps IPv6 link-local neighbors scoped to their exit interface', () => {
    const vrf = 'GLACIER';
    const link = { vrf, prefix: 'fe80::/64', address: 'fe80::1', peer: 'fe80::2', link: 'up' } as const;
    const attached = { prefix: link.prefix, source: 'connected', nextHop: null, metric: null, unit: null } as const;
    const input: RibInput = {
      vrf, family: 'ipv6', maxNextHopLookups: 1, ospfMaximumPaths: 2, interfaces: { east: link, west: link },
      candidates: {
        eastLink: { ...attached, interface: 'east' }, westLink: { ...attached, interface: 'west' },
        default: { prefix: '0::/0', source: 'static', nextHop: 'FE80:0:0:0:0:0:0:2', interface: 'west', metric: null, unit: null },
      },
    };
    expect(settled(input).installed[0]).toMatchObject({
      route: 'default', prefix: '::/0', interface: 'west', immediate: 'fe80::2', resolution: ['default', 'westLink'],
    });
    const { interface: exit, ...missing } = input.candidates['default']!;
    expect(exit).toBe('west');
    expect(settleRib({ ...input, candidates: { ...input.candidates, default: missing } })).toMatchObject({
      outcome: 'authoring-error', reason: 'missing-exit-interface',
    });
    expect(settleRib(replace(input, 'default', { nextHop: '203.0.113.6' }))).toMatchObject({
      outcome: 'authoring-error', reason: 'invalid-next-hop',
    });
  });

  it.each([
    ['o24', { unit: 'classic-composite' }, 'invalid-metric'],
    ['left', { metric: 1.1 }, 'invalid-metric'],
    ['o24', { distanceOverride: 1 }, 'invalid-distance'],
    ['s24', { distanceOverride: 256 }, 'invalid-distance'],
    ['s24', { distanceOverride: 0 }, 'invalid-distance'],
    ['s24', { nextHop: 'fe80::1' }, 'invalid-next-hop'],
    ['s24', { nextHop: '198.51.100.7' }, 'ambiguous-recursion'],
    ['s24', { nextHop: null }, 'invalid-next-hop'],
    ['c6', { nextHop: '203.0.113.6' }, 'invalid-next-hop'],
    ['c6', { prefix: '203.0.113.0/30' }, 'invalid-prefix'],
    ['right', { prefix: '198.51.100.127/25' }, 'invalid-prefix'],
  ] as const)('refuses malformed or ambiguous %s %j', (id, patch, reason) => {
    expect(settleRib(replace(hallInput('base'), id, patch))).toMatchObject({ outcome: 'authoring-error', reason });
  });
});
