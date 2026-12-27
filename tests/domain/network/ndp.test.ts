// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { inspectNetworkFrame } from '../../../src/domain/network/frame.ts';
import { readIpv6Packet } from '../../../src/domain/network/ipv6-header.ts';
import {
  dhcpv6ListenUdp, lanternFrame, lanternRecording, lanternTeaching, runLanternTrial, solicitedNode,
  type LanternAction, type LanternFrameId, type LanternInitial,
} from '../../../src/domain/network/ndp.ts';
import deck from '../../fixtures/spec007/T023/cases.json' with { type: 'json' };

interface Trial {
  id: string;
  initial: LanternInitial;
  action: LanternAction;
  expected: { alternatives?: unknown; outcome: string };
}

const trials = deck.cases as unknown as Trial[];
const frames = Object.keys(deck.evidence.frames) as LanternFrameId[];
const target = '2001:db8:21::abcd:1234';
const timers = { delayMs: 5000, retransMs: 1000, maxUnicast: 3, reachableMs: 30000 };
const cache = { host: 'cache', role: 'NUD', target, timers } as const;
const predict = { type: 'send-and-predict', nextHop: target, willSend: true, state: 'REACHABLE' } as const;

describe('NW21 v1 isolated trials', () => {
  it.each(trials)('$id matches every event, residual field and judgment', ({ initial, action, expected }) => {
    const before = structuredClone({ initial, action });
    const result = runLanternTrial(initial, action);
    // Sibling examples and prose equivalence notes belong only to the independent deck.
    const { alternatives: _notes, ...judgment } = expected;
    expect(result).toStrictEqual(judgment);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(result.events)).toBe(true);
    expect(Object.isFrozen(result.residual.proof)).toBe(true);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(runLanternTrial(initial, action)).toStrictEqual(result);
    const earned = action.type === 'teach-seal' && expected.outcome === 'accepted';
    expect(result.residual.proof).toEqual(earned ? ['spec007:O21'] : []);
    expect(result.residual.saveWrites).toBe(0);
    for (const event of result.events) {
      if ('frame' in event) expect(frames).toContain(event.frame);
    }
  });

  it('rechecks independent descriptors after correction without starting or scoring a trial', () => {
    const check = (standaloneDescriptor: Record<string, unknown>) =>
      runLanternTrial({ inheritDefaults: false, standaloneDescriptor }, { type: 'preflight' });
    const descriptors = [
      { exercise: 'solicitation', target, role: 'ordinary', host: 'configured' },
      { exercise: 'new-advertisement', prefix: '2001:db8:21::/64', validS: 7200, preferredS: 3600,
        A: 1, L: 1, M: 0, O: 1, routerLifetimeS: 1800 },
      { exercise: 'ra-guard', port: 'pD', frame: 'ra.011.1800', direction: 'ingress', trust: { pD: false } },
      { exercise: 'stale-neighbor', host: 'cache', target, timers },
      { exercise: 'membership-and-snooping', vlan: 21, group6: 'ff15::2100', group4: '239.21.0.1',
        mldSnooping: false, igmpSnooping: true },
    ];
    const corruptions = [{ target: '::' }, { validS: 1 }, { frame: 'ns.dad' }, { timers: {} }, { vlan: 22 }];
    descriptors.forEach((descriptor, i) => {
      expect(check(descriptor)).toMatchObject({ outcome: 'observed',
        residual: { trialStarted: false, tablesChanged: false, proof: [] } });
      expect(check({ ...descriptor, ...corruptions[i] })).toMatchObject({ outcome: 'authoring-error',
        residual: { trialStarted: false, tablesChanged: false, learnerFailure: false, proof: [] } });
    });
  });

  it('preserves the unplayed trial for inspection without running it', () => {
    expect(trials).toHaveLength(64);
    expect(frames).toHaveLength(27);
    expect(dhcpv6ListenUdp).toEqual(deck.profiles.lanterns.host.dhcpv6ListenUdp);
    for (const trial of ['periodic', 'solicited'] as const) {
      expect(lanternRecording(trial)).toStrictEqual(deck.evidence.recordings[trial]);
      const initial = lanternTeaching(trial);
      const result = runLanternTrial(initial, { type: 'look', recording: initial.recording });
      expect(result).toMatchObject({ outcome: 'observed', residual: { trialStarted: false, tablesChanged: false } });
      expect(result.events.some(e => e.type === 'frame.observed')).toBe(false);
    }
  });

  it('awards O21 only for the complete local comparison and preserves assists even on retry', () => {
    const initial = { ...lanternTeaching('periodic'), assists: ['map'], attempt: 2 };
    const prediction = { seal: 'IPv4-ARP-broadcast', nadia: 'IPv6-NS', reply: 'unicast-NA',
      group: 'ff02:0:0:0:0:1:ffcd:1234', mac: '33:33:FF:CD:12:34', address: 'autonomous-prefix-after-DAD',
      dhcpv6: 'other', defaultSource: 'RA' };
    const action = { type: 'teach-seal', trial: 'periodic', prediction } as const;
    for (const key of Object.keys(prediction)) {
      const result = runLanternTrial(initial, { ...action, prediction: { ...prediction, [key]: 'incorrect' } });
      expect(result).toMatchObject({ outcome: 'rejected',
        residual: { assists: ['map'], proof: [], join: [], unlock: [], delivery: 'unverified' } });
    }
    expect(runLanternTrial(initial, action)).toMatchObject({ outcome: 'accepted',
      residual: { assists: ['map'], proof: ['spec007:O21'], join: ['Nadia'], unlock: ['Compare Neighbours'] } });
    expect(runLanternTrial(initial, { ...action, trial: 'solicited' })).toMatchObject({
      outcome: 'authoring-error', residual: { learnerFailure: false, proof: [] },
    });
  });
});

describe('NW21 exact LAN captures', () => {
  it.each(frames)('%s reproduces the entire wire image and all decoded fields', id => {
    const frame = lanternFrame(id);
    expect(frame).toStrictEqual(deck.evidence.frames[id]);
    expect(Object.isFrozen(frame.ethernet)).toBe(true);
    const wire = inspectNetworkFrame(Uint8Array.from(Buffer.from(frame.frameHex, 'hex')));
    if (wire.outcome !== 'accepted') throw Error(wire.reason);
    if ('arp' in frame) {
      expect(wire).toMatchObject({ protocol: 'arp', paddingBytes: 18, etherType: '0806' });
      return;
    }
    const packet = readIpv6Packet(wire.payload);
    if (packet.outcome !== 'accepted') throw Error(packet.reason);
    const bytes = Buffer.concat([Buffer.from(frame.pseudoHeaderHex, 'hex'), packet.payload]);
    let sum = 0;
    for (let i = 0; i < bytes.length; i += 2) sum += bytes.readUInt16BE(i);
    expect(sum % 65535).toBe(0);
    expect(packet.payload[0]).toBe(frame.icmpv6.type);
  });

  it('derives the group across the low 24 bits and maps the low 32 group bits', () => {
    for (const [input, group, mac] of [
      ['2001:db8::1:0:0', 'ff02::1:ff00:0', '33:33:ff:00:00:00'],
      ['2001:db8::ffff:ffff', 'ff02::1:ffff:ffff', '33:33:ff:ff:ff:ff'],
      ['FE80::00CD:1234', 'ff02::1:ffcd:1234', '33:33:ff:cd:12:34'],
    ]) expect(solicitedNode(input)).toMatchObject({ group, mac });
    for (const input of ['::', 'ff02::1', '::a::', '10.0.0.1', null]) expect(solicitedNode(input)).toBeNull();
    expect(() => lanternFrame('ra.000.1801' as LanternFrameId)).toThrow(RangeError);
  });
});

describe('NW21 timer boundaries beyond the independent cases', () => {
  it('keeps a candidate tentative until the competing NA, even for expanded equivalent owner text', () => {
    const initial = { host: 'boot', role: 'DAD', advertisement: 'ra.011.1800',
      dOwner: '2001:0DB8:0021:0000:0000:0000:0000:0010' } as const;
    for (const inspectAtMs of [209, 210, 1200]) {
      const state = inspectAtMs < 210 ? 'tentative' : 'duplicate';
      const result = runLanternTrial({ ...initial, inspectAtMs }, { type: 'predict-dad', state });
      expect(result).toMatchObject({ outcome: 'accepted', residual: { state, globalV6: null, usable: false } });
      expect(result.events.some(e => e.type === 'dad.passed')).toBe(false);
    }
  });

  it('lets a confirmation preempt each due timer including final removal', () => {
    for (const confirmationAtMs of [5000, 6000, 7000, 8000]) {
      const initial = { ...cache, confirmationAtMs, confirmation: 'upper', stopAtMs: 8000 } as const;
      const result = runLanternTrial(initial, predict);
      expect(result).toMatchObject({ outcome: 'accepted',
        residual: { probes: (confirmationAtMs - 5000) / 1000, nextTimerMs: confirmationAtMs + 30000 } });
      expect(result.events.some(e => e.type === 'probe.sent' && e.atMs >= confirmationAtMs)).toBe(false);
      expect(result.events.some(e => e.type === 'cache.removed')).toBe(false);
    }
  });

  it('never consumes a future confirmation, an incomplete timer profile or a mismatched action', () => {
    const initial = { ...cache, confirmation: 'NA', confirmationAtMs: 7500, stopAtMs: 7499 } as const;
    expect(runLanternTrial(initial, { ...predict, state: 'PROBE' })).toMatchObject({
      outcome: 'accepted', residual: { probes: 3, nextTimerMs: 8000 } });
    for (const result of [
      runLanternTrial({ ...initial, timers: { ...timers, retransMs: 0 } }, predict),
      runLanternTrial({ ...initial, confirmationAtMs: null }, predict),
      runLanternTrial({ ...initial, stopAtMs: 8001 }, predict),
      runLanternTrial(lanternTeaching('periodic'), predict),
    ]) expect(result).toMatchObject({ outcome: 'authoring-error', residual: {
      tablesChanged: false, trialStarted: false, learnerFailure: false, recoverable: true, proof: [] } });
  });
});
