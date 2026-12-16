// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sources from '../../content/spec002/sources.json';
import deck from '../fixtures/spec002/lacp-wlan.json';

const { lacp, wlan } = deck;

// Resolve authored references strictly. A missing table is a fixture error.
function lookup<T>(table: Record<string, T>, key: string): T {
  if (!Object.hasOwn(table, key)) throw new Error('Unknown fixture key ' + key);
  return table[key]!;
}

it('binds both profiles to their accepted T004 sections', () => {
  const sourceBytes = readFileSync(new URL('../../content/spec002/sources.json', import.meta.url));
  expect(createHash('sha256').update(sourceBytes).digest('hex')).toBe(deck.sourceRegister.sha256);
  for (const id of ['DL08', 'DL09'] as const) {
    expect(deck.sourceRegister[id]).toEqual(sources.rules.find(rule => rule.id === id)?.primarySections.map(s => s.source));
  }
  expect([lacp.profile, wlan.profile]).toEqual(['spec002:C10-lacp-v1', 'spec002:C08-local-wlan-v1']);
});

describe('DL08 Chain Ferry answer sheet', () => {
  it('includes the negotiation pairs, both thresholds, four member mismatches and a failed destination', () => {
    // Pin the coverage independently of the case IDs. Keep one-factor comparisons possible.
    const rows = lacp.cases.map(c =>
      [c.modes.join('/'), c.members.join('/'), c.configuredMinimum, c.deskLinkUp]);
    expect(rows).toHaveLength(13);
    for (const modes of ['active/active', 'active/passive', 'passive/active', 'passive/passive']) {
      expect(rows).toContainEqual([modes, 'normal/normal', null, true]);
    }
    for (const members of ['normal/lost', 'lost/normal', 'normal/slow', 'normal/half', 'normal/otherPeer']) {
      expect(rows).toContainEqual(['active/passive', members, null, true]);
    }
    for (const members of ['normal/normal', 'normal/lost', 'normal/district']) {
      expect(rows).toContainEqual(['active/passive', members, 2, true]);
    }
    expect(rows).toContainEqual(['active/passive', 'normal/normal', null, false]);
    expect(new Set(lacp.cases.map(c => c.id)).size).toBe(rows.length);
    expect(lacp.members.map(m => [m.id, m.local, m.peerPort])).toEqual([
      ['m1', 'Dock:d1', 'q1'], ['m2', 'Dock:d2', 'q2'],
    ]);
    expect(lacp.requirements).toEqual({ peer: 'Quay', speedMbps: 100, duplex: 'full', accessVid: 20 });
    expect(lacp.frames.map(f => [f.id, f.src, f.dst])).toEqual([
      ['F1', '02:00:00:00:20:10', '02:00:00:00:20:aa'],
      ['F2', '02:00:00:00:20:11', '02:00:00:00:20:aa'],
      ['F3', '02:00:00:00:20:10', '02:00:00:00:20:aa'],
    ]);
  });

  it.each(lacp.cases)('$id compares each candidate to Po7 and traces three marked frames', c => {
    const readings = c.members.map(key => lookup(lacp.readings, key));
    const reasons = readings.map(port => {
      if (!port.carrier) return 'no-carrier';
      if (!c.modes.includes('active')) return 'no-initiator';
      if (port.peer !== lacp.requirements.peer) return 'wrong-peer';
      if (port.speedMbps !== lacp.requirements.speedMbps) return 'wrong-speed';
      if (port.duplex !== lacp.requirements.duplex) return 'wrong-duplex';
      if (port.accessVid !== lacp.requirements.accessVid) return 'wrong-access-vid';
      return 'eligible';
    });
    expect(c.expected.memberReasons).toEqual(reasons);
    const eligible = lacp.members.filter((_, i) => reasons[i] === 'eligible');
    const operational = eligible.length >= (c.configuredMinimum ?? 1);
    const carrying = operational ? eligible : [];
    expect(lookup(lacp.bundleTables, c.expected.bundle)).toEqual({
      eligible: eligible.map(m => m.id), operational, dataMembers: carrying.map(m => m.id),
      stpPorts: operational ? ['Po7'] : [], nominalMbps: carrying.length * lacp.requirements.speedMbps,
    });
    const trace = lacp.frames.map(frame => {
      if (!operational) return [null, null, null];
      const lastOctet = parseInt(frame.src.slice(-2), 16);
      const member = carrying[lastOctet % carrying.length]!;
      return [member.id, lacp.requirements.peer + ':' + member.peerPort, c.deskLinkUp ? 'desk/' + frame.id : null];
    });
    expect(lookup(lacp.probeTraces, c.expected.trace)).toEqual(trace);
  });
});

describe('DL09 Rooftop Aviary answer sheet', () => {
  it('compares the same local letter across five outcomes and a second BSSID', () => {
    expect(wlan.cases.map(c => [c.id, c.expected.finding])).toEqual([
      ['west-delivery', 'local-delivery'], ['east-delivery', 'local-delivery'],
      ['no-association', 'station-unassociated'], ['awaiting-authorization', 'ordinary-data-not-admitted'],
      ['wrong-district', 'wrong-wlan-mapping'], ['trunk-omits-district', 'vid-excluded-at-switch'],
    ]);
    expect(wlan.beacons.map(b => [b.radio, b.ssid, b.bssid])).toEqual([
      ['west', 'Iron Post', '02:00:00:00:08:a1'], ['east', 'Iron Post', '02:00:00:00:08:a2'],
    ]);
    expect(wlan.station).toBe('02:00:00:00:08:11');
    expect(wlan.desk).toEqual({ mac: '02:00:00:00:20:aa', accessVid: 20, port: 'Perch:desk' });
    for (const registration of Object.values(wlan.registrations)) {
      expect(wlan.beacons.map(b => b.bssid)).toContain(registration.bssid);
    }
  });

  it.each(wlan.cases)('$id follows the matching station/BSSID through the AP and receiving trunk', c => {
    const { expected } = c;
    expect(Object.keys(c.admissions).sort()).toEqual(c.associated.slice().sort());
    for (const admission of Object.values(c.admissions)) expect(['granted', 'pending']).toContain(admission);
    const sessions = c.associated.filter(key => lookup(wlan.registrations, key).station === wlan.station);
    expect(sessions.length).toBeLessThanOrEqual(1);
    const session = sessions[0];
    const admission = session ? lookup(c.admissions, session) : 'no-session';
    expect(expected.association).toBe(session ?? null);
    expect(expected.authorization).toBe(admission);

    if (admission !== 'granted') {
      expect([expected.air, expected.ack, expected.uplink, expected.admittedVid, expected.egress, expected.receipt])
        .toEqual([null, false, null, null, [], null]);
      expect(expected.finding).toBe(session ? 'ordinary-data-not-admitted' : 'station-unassociated');
      return;
    }
    const registration = lookup(wlan.registrations, session!);
    const beacon = wlan.beacons.find(b => b.bssid === registration.bssid)!;
    expect(expected.air).toBe(beacon.radio);
    expect(lookup(wlan.airFrames, expected.air!)).toEqual({
      toDS: true, fromDS: false, addr1: beacon.bssid, addr2: wlan.station, addr3: wlan.desk.mac, payload: 'W1',
    });
    expect(expected.ack).toBe(true);
    expect(lookup(wlan.uplinkFrames, expected.uplink!)).toEqual({
      src: wlan.station, dst: wlan.desk.mac, dot1qVid: c.policyVid, payload: 'W1',
    });
    const admitted = c.switchAllowed.includes(c.policyVid);
    expect(expected.admittedVid).toBe(admitted ? c.policyVid : null);
    const delivered = admitted && c.policyVid === wlan.desk.accessVid;
    expect(expected.egress).toEqual(delivered ? [wlan.desk.port] : []);
    expect(expected.receipt).toBe(delivered ? 'desk/W1' : null);
    if (!admitted) expect(expected.finding).toBe('vid-excluded-at-switch');
    else expect(expected.finding).toBe(delivered ? 'local-delivery' : 'wrong-wlan-mapping');
  });
});
