// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  expressDestination, expressEgressRoutes, expressLfib, expressStart, expressVpnv4, measureVxlan,
  runExpressTrial, runMplsTrial, type ExpressAction, type ExpressPrediction, type MplsAction,
  type MplsProfile, type MplsResult,
} from '../../../src/domain/network/mpls.ts';
import { request, villagePrefix } from '../../../src/domain/network/policy-access.ts';

interface Trial {
  id: string; model: string; version: number; profile: MplsProfile; initial: object; action: MplsAction;
  expected: MplsResult & { alternatives: unknown[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T021/cases.json');
const { cases, profiles } = JSON.parse(bytes.toString());
const stations: Trial[] = cases.filter((c: Trial) => c.model === 'NW18');
const through = stations.find(c => c.id === 'NW18.express.through')!;
const action = through.action as Extract<ExpressAction, { type: 'run' }>;
const [red, blue] = ['64496:1|10.1.1.0/24', '64496:2|10.1.1.0/24'] as const;

describe('NW18 v1 · one entry point for the Express and its stations', () => {
  it('pins the deck, overlapping W15 prefix, VRFs and both independent tables at E', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('820e33262c026703b65e157d57ccd9c798cf9ccb14767afd5f99387c35645cdb');
    expect(stations).toHaveLength(45);
    expect(stations.flatMap(t => t.expected.events)).toHaveLength(207);
    expect(stations.filter(t => t.profile === 'express')).toHaveLength(9);
    expect(stations.filter(t => t.profile === 'express').flatMap(t => t.expected.events)).toHaveLength(103);
    expect(new Set(stations.map(t => t.profile))).toEqual(new Set(['express', 'shim', 'sid', 'vex', 'evan', 'tenant', 'perry']));
    expect(expressStart()).toStrictEqual(through.initial);
    expect({ vpnv4: expressVpnv4, lfib: expressLfib, egressRoutes: expressEgressRoutes }).toStrictEqual(profiles.express.tables);
    expect(expressDestination).toBe(request.src[0]);
    expect(Object.values(expressVpnv4).map(row => row.prefix)).toEqual([villagePrefix, villagePrefix]);
    expect(Object.isFrozen(expressVpnv4.RED.rt) && Object.isFrozen(expressEgressRoutes.BLUE)).toBe(true);
  });

  it.each(stations)('$id', ({ profile, version, initial, action, expected }) => {
    expect(version).toBe(1);
    const before = structuredClone({ initial, action });
    const { alternatives, ...observations } = expected;
    const result = runMplsTrial(profile, initial, action);
    expect(result).toStrictEqual(observations);
    if (profile === 'express') expect(runExpressTrial(initial, action as ExpressAction)).toStrictEqual(observations);
    expect(result.residual.objectiveProof).toBe(profile === 'express' && result.outcome === 'accepted' ? 'spec007:O18' : null);
    expect(result.residual.saveChanged).toBe(false);
    expect({ initial, action }).toStrictEqual(before);
  });
});

// Independent bit masks over the four offered RTs. Match each advertised
// route at most once, even when both of its targets are selected.
const targets = ['64496:101', '64496:102', '64496:111', '64496:112'];
const subset = (mask: number) => targets.filter((_, i) => mask & (1 << i));
const keys = (mask: number) => [...(mask & 5 ? [red] : []), ...(mask & 10 ? [blue] : [])];
const orders = [['RED', 'BLUE'], ['BLUE', 'RED']] as const;

describe('The two villages on the Label Express', () => {
  it('requires exactly one local VPNv4 route per VRF before sending either probe', () => {
    let proved = 0, cross = 0, missing = 0;
    for (let r = 0; r < 16; r++) for (let b = 0; b < 16; b++) for (const order of orders) {
      const imports = { RED: subset(r), BLUE: subset(b) };
      const trial = runMplsTrial('express', expressStart(), { ...action, imports, order });
      const foreign = (r & 10) || (b & 5);
      const valid = !foreign && r > 0 && b > 0;
      expect(trial.events[0]).toStrictEqual({ type: 'vpn.distinguished', vpnv4: [red, blue] });
      expect(trial.events[1]).toStrictEqual({ RED: keys(r), BLUE: keys(b),
        ...(valid ? { type: 'imports.installed', by: 'RT' } : { type: 'imports.preview' }) });
      if (!valid) {
        expect(trial.outcome).toBe('rejected');
        expect(trial.residual).toStrictEqual({ installed: [], arrivals: [], sent: 0, objectiveProof: null,
          saveChanged: false, retry: true });
        expect(trial.events).toHaveLength(3);
        if (foreign) {
          const fromRed = (r & 10) !== 0;
          expect(trial.events[2]).toStrictEqual({ type: 'proposal.refused', reason: 'cross-import',
            vrf: fromRed ? 'RED' : 'BLUE', foreignKey: fromRed ? blue : red });
          cross++;
        } else {
          expect(trial.events[2]).toStrictEqual({ type: 'proposal.refused', reason: 'missing-import', vrf: r ? 'BLUE' : 'RED' });
          missing++;
        }
        continue;
      }
      proved++;
      expect(trial.outcome).toBe('accepted');
      expect(trial.residual).toStrictEqual({ installed: imports, arrivals: order, sent: 2, isolated: true, stacksEmpty: true,
        objectiveProof: 'spec007:O18', saveChanged: false, retry: false });
      for (const [index, village] of order.entries()) {
        const reference = village === 'RED' ? 2 : 8;
        expect(trial.events.slice(2 + index * 6, 8 + index * 6)).toStrictEqual(through.expected.events.slice(reference, reference + 6));
      }
      expect(trial.events.slice(14)).toStrictEqual([measureVxlan(), { type: 'express.proved' }]);
    }
    expect({ proved, cross, missing }).toStrictEqual({ proved: 18, cross: 480, missing: 14 });
  });

  it('preserves both unsorted choices per village and detaches each new attempt', () => {
    const imports = { RED: ['64496:111', '64496:101'], BLUE: ['64496:112', '64496:102'] };
    const before = structuredClone(imports);
    const trial = runExpressTrial(expressStart(), { ...action, imports });
    expect(trial.outcome).toBe('accepted');
    expect(trial.events).toStrictEqual(through.expected.events);
    imports.BLUE.pop();
    imports.RED.push('64496:112');
    expect(trial.residual.installed).toStrictEqual(before);
    expect(Object.isFrozen(trial.residual.installed) && Object.isFrozen(trial.events[0])).toBe(true);
    expect(Reflect.set(trial.events[1]!, 'by', 'RD')).toBe(false);
    expect(runExpressTrial(expressStart(), { ...action, imports }).outcome).toBe('rejected');
    expect(runExpressTrial(expressStart(), { ...action, imports: before })).toStrictEqual(trial);
  });

  it('separates measurement and delivery from every prediction, including a coincidentally correct IP MTU', () => {
    const misses: Partial<ExpressPrediction>[] = [
      { uniqueBy: 'RT' }, { importBy: 'RD' }, { switchBy: 'destination-IP' },
      { steps: ['push', 'PHP', 'swap', 'service-pop'] }, { steps: ['push', 'swap', 'PHP'] },
      { afterPhp: [] }, { afterPhp: ['transport-only'] }, { afterPhp: ['implicit-null'] },
      { wireOverhead: 36 }, { wireOverhead: 51 }, { minimumIpMtu: 1549 }, { minimumIpMtu: 1564 },
      { ipEnvelope: ['inner-IP', 'VXLAN', 'UDP', 'IPv4', 'outer-Ethernet'] },
      { ipEnvelope: ['inner-frame', 'VXLAN', 'IPv4', 'UDP'] },
    ];
    for (const miss of misses) {
      const trial = runExpressTrial(expressStart(), { ...action, prediction: { ...action.prediction, ...miss } });
      expect(trial.outcome).toBe('rejected');
      expect(trial.events.slice(0, -1)).toStrictEqual(through.expected.events.slice(0, -1));
      expect(trial.events.at(-1)).toStrictEqual({ type: 'prediction.missed', reason: expect.any(String) });
      expect(trial.residual).toStrictEqual({ ...through.expected.residual, retry: true, objectiveProof: null });
    }
  });

  it('shows read-only cards from the actual forwarding rows in the requested order', () => {
    const nodes = ['E', 'Ridge', 'Pine', 'W'] as const;
    const trial = runMplsTrial('express', expressStart(), { type: 'inspect', nodes });
    expect(trial.outcome).toBe('observed');
    expect(trial.events).toStrictEqual(nodes.map(observer => ({ type: 'card.shown', command: 'show mpls forwarding-table',
      observer, vrf: 'provider', family: 'MPLS', virtualTimeMs: 0, rows: expressLfib[observer] })));
    expect(trial.residual).toStrictEqual({ objectiveProof: null, stateChanged: false, saveChanged: false, retry: false });
    for (const initial of [expressStart(), { ...expressStart(), imports: action.imports }]) {
      expect(runExpressTrial(initial, { type: 'validate' })).toStrictEqual({
        outcome: 'observed', events: [{ type: 'fixture.valid' }], residual: trial.residual,
      });
    }
  });
});

function refuse(initial: unknown, proposal: unknown, profile: MplsProfile = 'express') {
  const trial = runMplsTrial(profile, initial, proposal as MplsAction);
  expect(trial.outcome).toBe('authoring-error');
  expect(trial.events).toStrictEqual([{ type: 'fixture.refused', field: expect.any(String), reason: expect.any(String) }]);
  expect(trial.reason).toBe(trial.events[0]!['reason']);
  expect(trial.residual).toStrictEqual({ learnerFailure: false, recovery: 'correct-fixture',
    stateChanged: false, objectiveProof: null, saveChanged: false, retry: false });
}

describe('Bad Express content stops the trial without a learner judgment', () => {
  it('refuses every missing field or sparse slot, including both policy arrays and the probe order', () => {
    const input = { initial: expressStart(), action };
    let count = 0;
    function omit(value: object, path: string[]) {
      for (const [key, next] of Object.entries(value)) {
        const copy = structuredClone(input);
        const parent = path.reduce<object>((obj, part) => Reflect.get(obj, part), copy);
        Reflect.deleteProperty(parent, key);
        refuse(copy.initial, copy.action);
        count++;
        if (next && typeof next === 'object') omit(next, [...path, key]);
      }
    }
    omit(input, []);
    expect(count).toBe(32);
  });

  it('distinguishes an explicit empty set from missing or unsupported policies, mixed actions and stale results', () => {
    const start = expressStart();
    for (const initial of [null, [], {}, { ...start, installed: action.imports }, { ...start, observations: [{}] },
      { ...start, objectiveProof: 'spec007:O18' }, { ...start, imports: action.imports }, { ...start, tables: {} }]) {
      refuse(initial, action);
    }
    for (const imports of [null, [], {}, { BLUE: [] }, { ...action.imports, GREEN: [] },
      ...[null, '64496:101', [null], ['64496:101', '64496:101'], ['64496:999'], ['64496:1'], [101]]
        .map(RED => ({ ...action.imports, RED }))]) {
      refuse(start, { ...action, imports });
      refuse({ ...start, imports }, { type: 'validate' });
    }
    for (const proposal of [null, {}, { type: 'validate', nodes: [] }, { type: 'inspect', nodes: [] },
      { type: 'inspect', nodes: ['W', 'W'] }, { type: 'inspect', nodes: ['toString'] },
      { ...action, objectiveProof: 'spec007:O18' }, { ...action, order: ['RED'] }, { ...action, order: ['BLUE', 'BLUE'] },
      { ...action, order: ['RED', 'GREEN'] }, { ...action, prediction: null }]) refuse(start, proposal);
    for (const miss of [{ uniqueBy: null }, { importBy: 0 }, { switchBy: 'unknown' }, { steps: null },
      { afterPhp: [null] }, { ipEnvelope: ['IP'] }, { wireOverhead: NaN }, { minimumIpMtu: -1 },
      { wireOverhead: 50.5 }, { minimumIpMtu: '1550' }, { proof: true }]) {
      refuse(start, { ...action, prediction: { ...action.prediction, ...miss } });
    }
    refuse(start, action, 'unknown' as MplsProfile);
    refuse(start, action, 'shim');
    refuse(start, action, 'tenant');
  });
});
