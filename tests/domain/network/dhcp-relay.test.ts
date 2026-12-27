// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import city from '../../../content/spec002/catalog.json' with { type: 'json' };
import { validateEpisodeCatalog } from '../../../src/content/registry.ts';
import * as switching from '../../../src/domain/ethernet-egress.ts';
import { validateTopologies } from '../../../tools/validate-content.ts';
import {
  dhcpRelayProfile, evaluateDhcpRelay, relayStart, replayRelay, traceDhcp,
  type RelayAction, type RelayInitial, type RelayStep,
} from '../../../src/domain/network/dhcp-relay.ts';
import deck from '../../fixtures/spec007/T011/cases.json' with { type: 'json' };

const { cases, profiles: { rift } } = deck;
const clientPool = '10.40.0.0/24';
const target = '192.0.2.9';
const restore = { atS: 1, repair: ['restore-fiber', 'W.t-G.t'] } as const;
const trunk = { atS: 61, repair: ['allow-vlan', 'G.t', 40] } as const;
const helper = { atS: 121, repair: ['set-helper', 'G.Vlan40', target] } as const;
const repaired = [restore, trunk, helper];
const probe = { atS: 180, probe: 'bottom-up', stopAfter: 'sample' } as const;
const submit = { atS: 180, submit: { finding: 'repaired', sample: 3, layers: [1, 2, 3] } } as const;

// The four negative authoring tests describe patches. Apply only to a fresh
// input, never pass a case ID, expected event or patch to production.
function profileFor(initial: typeof cases[number]['initial']) {
  const profile = dhcpRelayProfile();
  if (initial.replace) {
    const keys = initial.replace.pointer.slice(1).split('/');
    const key = keys.pop()!;
    const parent = keys.reduce<object>((obj, part) => Reflect.get(obj, part), profile);
    Reflect.set(parent, key, initial.replace.value);
  }
  return profile;
}

describe('NW04 v1 · finite relay exercise at the Broken Bridge', () => {
  it('declares the reviewed topology, optics, options and packet independently', () => {
    const { submission, ...profile } = dhcpRelayProfile();
    expect(rift).toMatchObject(profile);
    expect(submission).toEqual(cases.find(c => c.kind === 'authoring-error')!.initial.submission);
    for (const path of ['visits', 'loan'] as const) {
      expect(relayStart(path)).toStrictEqual(cases.find(c => c.initial.path === path)!.initial);
    }
  });

  it.each(cases)('$id · computes each observation and residual in order without changing the input', row => {
    const profile = profileFor(row.initial);
    const snapshot = structuredClone({ row, profile });
    const result = evaluateDhcpRelay(row.action as RelayAction, row.initial as RelayInitial, profile);
    expect(result.outcome).toBe(row.expected.outcome);
    expect(result.events).toStrictEqual(row.expected.events);
    expect(result.residual).toStrictEqual(row.expected.residual);
    expect({ row, profile }).toStrictEqual(snapshot);
    expect(Object.isFrozen(row.initial)).toBe(false);
    expect(Object.isFrozen(result.events)).toBe(true);
    expect(Object.isFrozen(result.residual)).toBe(true);
  });

  it('uses the same exchange on a copy at either location and never infers higher proof from a repair', () => {
    const steps = [...repaired, probe];
    const visit = replayRelay(steps, relayStart('visits'));
    const loan = replayRelay(steps);
    expect(visit.residual).toEqual(loan.residual);
    expect(loan).toMatchObject({ outcome: 'observed', residual: { X1: false, O04: false,
      currentSample: { proofLayers: [1, 2, 3], freshLease: '10.40.0.31' } } });
    expect(loan.events.every(e => !('station' in e) || e.station === 'spec007:W04')).toBe(true);
    expect(replayRelay(repaired)).toMatchObject({ outcome: 'observed', residual: { currentSample: null, O04: false } });
    expect(replayRelay([...steps, submit])).toMatchObject({ outcome: 'accepted', residual: { O04: true } });
  });

  it('passes all four optical and trunk combinations through validated Iron City bridge topologies', () => {
    const catalog = validateEpisodeCatalog([{ manifest: city }]);
    if (!catalog.ok) throw new Error('Broken city catalog');
    const receive = vi.spyOn(switching, 'forwardEthernetFrame');
    try {
      for (const first of [restore, { ...trunk, atS: 1 }]) {
        const second = first === restore ? trunk : { ...restore, atS: 61 };
        replayRelay([{ ...probe, atS: 0 }, first, { ...probe, atS: 60 }, second, { ...probe, atS: 120 }]);
      }
      const topologies = new Set(receive.mock.calls.map(([topology]) => JSON.stringify(topology)));
      expect(topologies.size).toBe(4);
      for (const json of topologies) expect(validateTopologies([JSON.parse(json)], catalog.registry)).toEqual([]);
    } finally { receive.mockRestore(); }
  });

  it('retains identity without allowing a borrowed station, proof or report context', () => {
    const identity = { ticketIssue: 'bridge-B', attempt: 8, run: 4, segment: 2 };
    const start = relayStart('loan', identity);
    const steps = [...repaired, probe, submit];
    expect(replayRelay(steps, start)).toMatchObject({ identity, outcome: 'accepted' });
    for (const edit of [{ attempt: 0 }, { stations: relayStart('visits').stations }, { currentProofs: [1, 2, 3] }]) {
      expect(replayRelay(steps, Object.assign({}, start, edit)).outcome).toBe('authoring-error');
    }
    const mixed = { ...submit, submit: { ...submit.submit, attempt: 7 } };
    expect(replayRelay([...repaired, probe, mixed], start).outcome).toBe('authoring-error');
  });

  it('retires the sample immediately and will not accept a stale report after a fresh probe', () => {
    const steps = [restore, trunk, { ...probe, atS: 120 }, helper];
    expect(replayRelay(steps).residual).toMatchObject({ currentSample: null, history: [2] });
    const stale = { ...submit, submit: { ...submit.submit, sample: 2 } };
    expect(replayRelay([...steps, probe, stale])).toMatchObject({ outcome: 'rejected',
      residual: { retry: true, X1: false, history: [2] } });
    expect(replayRelay([...steps, probe, submit]).outcome).toBe('accepted');
  });

  it('retries from a new probe copy after a paused offer with no old .31 lease or second allocation', () => {
    const pause = { ...probe, stopAfter: 'OFFER' } as const;
    const attempt = replayRelay([...repaired, pause, submit]);
    expect(attempt).toMatchObject({ outcome: 'rejected', residual: { currentSample: {
      pendingOffer: '10.40.0.31', freshLease: null, serverBindings: [rift.tables.oldServer] } } });
    const retry = replayRelay([...repaired, pause, probe, submit]);
    expect(retry.outcome).toBe('accepted');
    expect(retry.events.filter(e => e.type === 'binding.committed')).toHaveLength(1);
    expect(retry.events.filter(e => e.type === 'dhcp.broadcast')).toHaveLength(3);
  });

  it.each([
    { sample: 3, layers: [3] }, { sample: 3, layers: [1, 2, 2] }, { sample: 3, layers: [3, 2, 1] },
    { sample: 3, layers: [1, 2, 3], giaddr: '192.0.2.1', pool: clientPool },
    { sample: 3, layers: [1, 2, 3], giaddr: '10.40.0.1', pool: '192.0.2.0/24' },
  ])('guards each part of a repaired report %j', fields => {
    expect(replayRelay([...repaired, probe, { atS: 180, submit: { ...fields, finding: 'repaired' } }]))
      .toMatchObject({ outcome: 'rejected', residual: { retry: true, O04: false, X1: false, W05Open: false } });
  });

  it('returns one internally consistent binding for an independently timed probe', () => {
    const input = { atS: 240, revision: 3, carrier: true, vlan40: true, helper: target, station: 'spec002:C06' } as const;
    const result = traceDhcp(input);
    expect(result).toMatchObject({ outcome: 'bound', giaddr: '10.40.0.1', pool: clientPool,
      binding: { ip: '10.40.0.31', mac: rift.packet.chaddr, requestedAtS: 240, expiresAtS: 3840 } });
    expect(result.events.map(e => e.type)).toEqual([
      'helper.checked', 'dhcp.broadcast', 'dhcp.relay', 'pool.selected', 'dhcp.to-relay', 'dhcp.to-client',
      'dhcp.broadcast', 'dhcp.relay', 'binding.committed', 'dhcp.to-relay', 'dhcp.to-client',
      'snooping.installed', 'lease.bound',
    ]);
    expect(traceDhcp({ ...input, helper: null })).toMatchObject({ outcome: 'stopped', reason: 'no-helper' });
    expect(traceDhcp({ ...input, vlan40: false })).toMatchObject({ outcome: 'stopped', reason: 'vid-omitted-on-ingress' });
    expect(traceDhcp({ ...input, carrier: false })).toMatchObject({ outcome: 'stopped', reason: 'no-carrier' });
  });

  it('keeps malformed or unsupported data out of scoring', () => {
    for (const bad of [
      [{ ...restore, repair: ['restore-fiber', 'wrong-span'] }], [restore, restore],
      [{ ...helper, atS: 1, repair: ['set-helper', 'G.Vlan40', '192.0.2.1'] }],
      [restore, { ...probe, atS: 2 }], [restore, { ...probe, atS: 0 }], [{ ...probe, atS: 241 }],
      [{ ...probe, atS: 0, probe: 'skip' }], [restore, { ...trunk, atS: 61.1 }],
      [restore, { ...probe, atS: 120 }], [restore, { ...probe, atS: 60, stopAfter: 'invented' }],
    ]) {
      expect(replayRelay(bad as RelayStep[])).toMatchObject({
        outcome: 'authoring-error', residual: { learnerFailures: 0, completions: 0 },
      });
    }
    for (const edit of [{ option82: true }, { initialGiaddr: '192.0.2.1' }, { initialHops: 2 }]) {
      const profile = dhcpRelayProfile();
      Object.assign(profile.packet, edit);
      expect(evaluateDhcpRelay({ type: 'repair-and-test', steps: [...repaired, probe, submit] },
        relayStart(), profile)).toMatchObject({ outcome: 'authoring-error', residual: { learnerFailures: 0 } });
    }
    for (const address of ['10.40.0.0', '10.40.0.1', '10.40.0.30', '10.40.0.90', '10.40.0.255', '192.0.2.7']) {
      const profile = dhcpRelayProfile();
      Reflect.set(profile.tables.available, 0, address);
      expect(evaluateDhcpRelay({ type: 'load' }, relayStart(), profile)).toMatchObject({
        outcome: 'authoring-error', reason: 'invalid-pool-address', residual: { learnerFailures: 0 },
      });
    }
  });
});
