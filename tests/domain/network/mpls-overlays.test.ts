// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  evanStart, measureVxlan, perryStart, runOverlayTrial, tenantStart, vexStart,
  type OverlayAction, type OverlayProfile, type OverlayResult, type TenantEdit,
} from '../../../src/domain/network/mpls-overlays.ts';

interface Trial {
  id: string; model: string; version: number; profile: OverlayProfile; initial: object; action: OverlayAction;
  expected: OverlayResult & { alternatives: { caseId?: string; constraint?: string; macHex?: string }[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T021/cases.json');
const stations: Trial[] = JSON.parse(bytes.toString()).cases.filter((c: Trial) => c.model === 'NW18' &&
  ['vex', 'evan', 'tenant', 'perry'].includes(c.profile));
const predict = { type: 'predict', delivered: true, udpDestination: 4789, vniBits: 24 } as const;
const read = { type: 'read-route', mac: '02:00:00:00:50:20', ip: '10.50.0.20', vni: 10050 } as const;
const steps = ['measure', 'edit', 'retest'] as const;
const repair = (edit: TenantEdit) => ({ type: 'repair', steps, edit } as const);
const east = { node: 'E', layer: 2, vlan: 50, vni: 10050 } as const;
const west = { node: 'W', layer: 2, vlan: 50, vni: 10051 } as const;
const red = { node: 'W', layer: 3, vrf: 'RED', vni: 50050 } as const;
const classify = { type: 'classify', roles: ['L2', 'L2', 'bridge', 'BVI50'] } as const;

function refused(profile: OverlayProfile, initial: unknown, action: unknown = { type: 'validate' }) {
  const trial = runOverlayTrial(profile, initial, action as OverlayAction);
  expect(trial.outcome).toBe('authoring-error');
  expect(trial.reason).toBeTruthy();
  expect(trial.events).toStrictEqual([{ type: 'fixture.refused', field: expect.any(String), reason: trial.reason }]);
  expect(trial.residual).toStrictEqual({ learnerFailure: false, recovery: 'correct-fixture',
    stateChanged: false, objectiveProof: null, saveChanged: false, retry: false });
}

describe('NW18 v1 · Vex, Evan, Perry and Bridget', () => {
  it('pins the independent deck and resets all four optional profiles without scoring', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('820e33262c026703b65e157d57ccd9c798cf9ccb14767afd5f99387c35645cdb');
    expect(stations).toHaveLength(20);
    expect(stations.flatMap(c => c.expected.events)).toHaveLength(72);
    for (const [profile, start, count] of [
      ['vex', vexStart(), 6], ['evan', evanStart(), 4], ['tenant', tenantStart(), 7], ['perry', perryStart(), 3],
    ] as const) {
      const rows = stations.filter(c => c.profile === profile);
      expect(rows).toHaveLength(count);
      expect(rows[0]!.initial).toStrictEqual(start);
      expect(runOverlayTrial(profile, start, { type: 'validate' })).toStrictEqual({
        outcome: 'observed', events: [{ type: 'fixture.valid' }],
        residual: { stateChanged: false, objectiveProof: null, saveChanged: false, retry: false },
      });
    }
  });

  it.each(stations)('$id', ({ profile, version, initial, action, expected }) => {
    const { alternatives, ...observations } = expected;
    const inputs = structuredClone({ initial, action });
    const trial = runOverlayTrial(profile, initial, action);
    expect(version).toBe(1);
    expect(trial).toStrictEqual(observations);
    expect(runOverlayTrial(profile, initial, action)).toStrictEqual(trial);
    expect({ initial, action }).toStrictEqual(inputs);
    expect(Object.isFrozen(trial.events[0]) && Object.isFrozen(trial.residual)).toBe(true);
    for (const alternative of alternatives) {
      if (alternative.macHex) {
        expect(runOverlayTrial(profile, initial, { type: 'read-route', ...alternative } as OverlayAction)).toStrictEqual(trial);
      } else if (alternative.caseId) {
        const other = stations.find(c => c.id === alternative.caseId)!;
        expect(runOverlayTrial(profile, initial, other.action).outcome).toBe('accepted');
      } else {
        expect(profile).toBe('perry');
        expect(alternative.constraint).toContain('Either comparison order');
        expect(runOverlayTrial(profile, initial, { type: 'classify', roles: {
          routedDestination: 'BVI50', bridgeDestination: 'bridge', 'AToM/MPLS': 'L2', 'L2TPv3/IP': 'L2',
        } })).toStrictEqual(trial);
      }
    }
  });

  it('separates on-wire additions from the outer IP envelope, then applies DF at the source', () => {
    expect(measureVxlan()).toStrictEqual({ type: 'vxlan.measured', wireAddends: [14, 20, 8, 8], overhead: 50,
      innerFrame: 1514, ipAddends: [1514, 8, 8, 20], minimumIpMtu: 1550, outerFrameNoFcs: 1564 });
    expect(Object.isFrozen(measureVxlan().ipAddends)).toBe(true);
    for (const inner of [128, 576, 1400, 1499, 1500]) {
      const measured = measureVxlan(inner);
      expect(measured).toStrictEqual({ type: 'vxlan.measured', wireAddends: [14, 20, 8, 8], overhead: 50,
        innerFrame: inner + 14, ipAddends: [inner + 14, 8, 8, 20],
        minimumIpMtu: inner + 50, outerFrameNoFcs: inner + 64 });
      for (const difference of [-1, 0, 1]) {
        const egress = inner + 50 + difference;
        const delivered = difference >= 0;
        const initial = vexStart(egress, inner);
        const actual = runOverlayTrial('vex', initial, { ...predict, delivered });
        const wrong = runOverlayTrial('vex', initial, { ...predict, delivered: !delivered });
        expect(actual.outcome).toBe('accepted');
        expect(actual.residual).toMatchObject({ fragments: 0, delivered, innerIpMtu: egress - 50 });
        expect(actual.events.slice(1)).toStrictEqual([measured, delivered
          ? { type: 'vxlan.carried', at: 'E', innerIp: inner }
          : { type: 'vxlan.refused', at: 'W', reason: 'egress-IP-MTU', required: inner + 50, available: egress }]);
        expect(wrong.outcome).toBe('rejected');
        expect(wrong.events).toStrictEqual(actual.events);
      }
    }
    for (const size of [0, 67, 68.5, 1501, NaN]) expect(measureVxlan(size)).toBeNull();
  });

  it('admits a 68-byte inner sample at 118 but refuses underlays outside the bench', () => {
    for (const capacity of [118, 65535]) {
      const trial = runOverlayTrial('vex', vexStart(capacity, 68), predict);
      expect(trial.outcome).toBe('accepted');
      expect(trial.events[1]).toMatchObject({ innerFrame: 82, minimumIpMtu: 118, outerFrameNoFcs: 132 });
      expect(trial.residual.innerIpMtu).toBe(capacity - 50);
    }
    for (const capacity of [117, 65536]) refused('vex', vexStart(capacity, 68), predict);
    expect(runOverlayTrial('vex', vexStart(118, 69), { ...predict, delivered: false }).outcome).toBe('accepted');
  });

  it('learns the actual type 2 binding even when the claimed MAC, IP or VNI is wrong', () => {
    for (const ip of [null, '10.50.0.1', '10.50.0.254']) {
      const start = { ...evanStart(ip), mac: '02:00:00:00:50:ad' };
      const answer = { ...read, ip, mac: '0200.0000.50AD' };
      const actual = runOverlayTrial('evan', start, answer);
      expect(actual.outcome).toBe('accepted');
      expect(actual.residual).toMatchObject({ ip, remoteMac: start.mac, via: 'E' });
      for (const wrong of [{ mac: read.mac }, { ip: ip === null ? read.ip : null }, { vni: 10051 }]) {
        const trial = runOverlayTrial('evan', start, { ...answer, ...wrong });
        expect(trial.outcome).toBe('rejected');
        expect(trial.events).toStrictEqual(actual.events);
        expect(trial.residual).toStrictEqual({ ...actual.residual, retry: true });
      }
    }
  });

  it('uses both VTEPs, retests after each edit and ages readings only on change', () => {
    for (const [w, e] of [[10050, 10051], [10051, 10050], [1, 0xffffff]] as const) {
      const initial = { ...tenantStart(), l2: [w, e], epoch: 3 };
      for (const edit of [red, ...[w, e, 60000].flatMap(vni => [{ ...west, vni }, { ...east, vni }])]) {
        const trial = runOverlayTrial('tenant', initial, repair(edit));
        const l2: number[] = [...initial.l2];
        if (edit.layer === 2) l2[edit.node === 'W' ? 0 : 1] = edit.vni;
        const changed = w !== l2[0] || e !== l2[1];
        const aligned = l2[0] === l2[1];
        expect(trial.outcome).toBe(aligned ? 'accepted' : 'rejected');
        expect(trial.events.filter(e => e.type === 'underlay.ping')).toHaveLength(2);
        expect(trial.events.filter(e => e.type === 'readings.stale')).toStrictEqual(
          changed ? [{ type: 'readings.stale', epoch: 3 }] : []);
        expect(trial.residual).toMatchObject({ epoch: changed ? 4 : 3, l2, l3: [50050, 50050],
          underlay: true, bridged: aligned, routed: null, localEvidence: aligned, combinedTicket: false });
      }
    }
  });

  it('requires the advertised L3 VNI at W, even with a working bridge and underlay', () => {
    const start = tenantStart('bridge-and-route');
    for (const edit of [east, west, { ...red, vni: 50051 }, red]) {
      const trial = runOverlayTrial('tenant', start, repair(edit));
      const routed = edit === red;
      expect(trial.events.slice(0, 3).map(e => e.type)).toEqual(['underlay.ping', 'bridge.delivered', 'route.unusable']);
      expect(trial.outcome).toBe(routed ? 'accepted' : 'rejected');
      expect(trial.residual).toMatchObject({ underlay: true, bridged: edit !== west,
        routed, localEvidence: routed, combinedTicket: false, objectiveProof: null });
      expect(trial.events.filter(e => e.type === 'route.delivered')).toHaveLength(Number(routed));
    }
  });

  it('isolates the two pseudowires and the bridge from the local BVI lookup', () => {
    for (const ttl of [2, 64, 255]) {
      const start = { ...perryStart(), carriers: ['AToM/MPLS', 'L2TPv3/IP'], routedIp: '10.60.0.254', ttl };
      const actual = runOverlayTrial('perry', start, classify);
      expect(actual.outcome).toBe('accepted');
      expect(actual.events).toStrictEqual([
        ...start.carriers.map(via => ({ type: 'frame.carried', via, service: 'L2', customerTtl: ttl })),
        { type: 'frame.bridged', group: 50, port: 'east', ttl },
        { type: 'packet.routed', interface: 'BVI50', destination: start.routedIp, ttl: ttl - 1 },
      ]);
      expect(actual.residual).toMatchObject({ customerIpLookupsInsidePseudowires: 0, localBviLookups: 1 });
      const wrong = runOverlayTrial('perry', start, { type: 'classify', roles: {
        'L2TPv3/IP': 'L2', 'AToM/MPLS': 'IP', bridgeDestination: 'bridge', routedDestination: 'BVI50',
      } });
      expect(wrong.outcome).toBe('rejected');
      expect(wrong.events).toStrictEqual(actual.events);
    }
  });

  it('refuses unsupported content before grading, including forged evidence and incomplete retests', () => {
    const vex = vexStart(), evan = evanStart(), tenant = tenantStart(), perry = perryStart();
    for (const state of [null, [], { objectiveProof: 'spec007:O18', ...tenant }, { ...tenant, epoch: 0 },
      { ...tenant, l2: [10050, 10050] }, { ...tenant, l3: [null, 50050] }, { ...tenant, test: 'route' },
      { ...tenant, l2: [50050, 10051] }, { ...tenant, l3: [50050, 50051] }, { ...tenant, l2: [1, , 2] },
      { ...tenant, l2: [1, -1] }, { ...tenant, l2: [0, 10051] }, { ...tenant, l3: [50050, 0x1000000] }]) {
      refused('tenant', state, repair(east));
    }
    for (const edit of [{ ...east, vlan: 51 }, { ...east, vni: 0x1000000 }, { ...east, vni: 10050.5 },
      { ...red, vrf: 'BLUE' }, { ...red, vlan: 50 }, { ...east, node: 'X' }, { ...red, layer: 2 }]) {
      refused('tenant', tenant, { type: 'repair', steps, edit });
    }
    for (const order of [['measure', 'edit'], ['measure', 'retest', 'edit'], Array(3), new Set(steps)]) {
      refused('tenant', tenant, { type: 'repair', steps: order, edit: east });
    }
    for (const headers of [null, {}, { ...vex.headers, tagCount: 1 }, { ...vex.headers, udpDestination: 4788 },
      { ...vex.headers, crcCounted: true }, { ...vex.headers, outerIPv4: 24 }, { ...vex.headers, extra: 1 }]) {
      refused('vex', { ...vex, headers }, predict);
    }
    for (const patch of [{ outerDf: false }, { egressIpMtu: -1 }, { innerIp: 1501 }, { headers: undefined }]) {
      refused('vex', { ...vex, ...patch }, predict);
    }
    for (const patch of [{ mac: 'ff:ff:ff:ff:ff:ff' }, { mac: '00:00:00:00:00:00' }, { ip: null },
      { ip: '10.50.0.256' }, { macBits: 47 }, { label1: 10051 }, { routeType: 1 }, { via: 'W' }, { ipBits: 128 }]) {
      refused('evan', { ...evan, ...patch }, read);
    }
    for (const patch of [{ ttl: 1 }, { ttl: 256 }, { bridgeDestination: perry.routedDestination },
      { routedDestination: perry.bridgeDestination }, { routedIp: '10.61.0.20' },
      { carriers: ['AToM/MPLS', 'AToM/MPLS'] }, { carriers: Array(2) }]) {
      refused('perry', { ...perry, ...patch }, classify);
    }
    refused('vex', vex, read);
    refused('evan', evan, { ...read, macHex: '020000005020' });
    refused('evan', evan, { ...read, vni: '10050' });
    refused('perry', perry, { ...classify, roles: ['L2', 'L2', 'bridge'] });
    refused('tenant', tenant, { type: 'inspect', localEvidence: true });
    refused('tenant', tenant, null);
    refused('express' as OverlayProfile, tenant);
  });

  it('never freezes, borrows or mutates caller inputs across retries', () => {
    const start = { ...tenantStart(), l2: [10050, 10051] };
    const action = repair({ ...west });
    const trial = runOverlayTrial('tenant', start, action);
    expect(Object.isFrozen(trial.residual.l2)).toBe(true);
    expect(Object.isFrozen(action.edit)).toBe(false);
    expect(Object.isFrozen(start.l2)).toBe(false);
    start.l2[0] = 17;
    Object.assign(action.edit, { vni: 17 });
    expect(trial.residual.l2).toStrictEqual([10051, 10051]);
    expect(trial.events[2]).toMatchObject({ type: 'mapping.changed', ...west });
    expect(runOverlayTrial('tenant', tenantStart(), repair(west))).toStrictEqual(trial);
  });
});
