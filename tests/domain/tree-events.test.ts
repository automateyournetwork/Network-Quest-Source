// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import exercises from '../../content/spec002/canopy-outages.json';
import profile from '../../content/spec002/canopy-tree.json';
import topologies from '../../content/spec002/topologies.json';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import { confirmsCanopyDelivery, readCanopyOutage } from '../../src/domain/tree-events';
import deck from '../fixtures/spec002/tree-events.json';

const topology = topologies.find(t => t.id === profile.topologyId) as scenarioTopology;
const label = (id: string) => id.replace(/^spec002:/, '');
const expected = [deck.linkLoss, deck.rootLoss];
const observe = (exercise: typeof exercises[number], step: number, attempt = 1, settings = profile) => {
  const result = readCanopyOutage(topology, settings, exercise, step, attempt);
  if (result.kind === 'authoring-error') throw Error(result.reason);
  return result;
};
const portStates = (out: ReturnType<typeof observe>) => Object.fromEntries(out.ends.map(p => [label(p.portId), [p.role, p.state]]));

describe.each(expected)('Canopy $id', answer => {
  const exercise = exercises.find(input => input.caseId === answer.id)!;

  it('starts on the independent settled triangle and withdraws both ends of every failed span before any new control exchange', () => {
    const initial = observe(exercise, 0);
    expect(initial.tree?.rootBridgeId).toBe('spec002:A');
    expect(initial.forwardingCables.map(label)).toEqual(['AB', 'AC']);
    expect(initial.configurationRevision).toBe(1);
    expect(initial.downEnds).toEqual([]);
    expect(initial.traffic).toBeNull();
    const paused = observe(exercise, answer.change.step);
    expect(paused).toMatchObject({ phase: answer.paused.phase, configurationRevision: answer.change.configurationRevision,
      currentService: answer.paused.currentService, tree: null, traffic: null });
    expect(paused.downEnds.map(label).sort()).toEqual([...answer.paused.downEnds].sort());
    expect(paused.absentBridges.map(label)).toEqual(answer.paused.absentBridges);
    expect(portStates(paused)).toEqual(answer.paused.ends);
    const last = answer.paused.lastReadingAtC2;
    expect(paused.reading).toMatchObject({ from: 'spec002:' + last.reportFrom, to: 'spec002:C2', rootBridgeId: 'spec002:' + last.root,
      configurationRevision: last.configurationRevision, role: last.role, state: last.state, advertisedCost: last.advertisedCost });
    for (const p of paused.ends) {
      expect([p.processesBpdu, p.learnDataSource, p.ordinaryDataEligible])
        .toEqual([p.state !== null, p.state === 'forwarding', p.state === 'forwarding']);
    }
    expect(paused.forwardingCables.map(label)).toEqual(answer.paused.absentBridges.length ? [] : ['AB']);
    expect(observe(exercise, 0)).toEqual(initial);
  });

  it('computes surviving BIDs, root costs, root ports, complete endpoint states, live spans and the new designated report', () => {
    const observed = observe(exercise, answer.advance.step);
    const { tree, reading } = observed;
    expect(observed).toMatchObject({ phase: 'settled', configurationRevision: 2, currentService: answer.settled.currentService, traffic: null });
    expect(label(tree!.rootBridgeId)).toBe(answer.settled.root);
    expect(Object.fromEntries(tree!.bridges.map(b => [label(b.bridgeId), b.rootCost]))).toEqual(answer.settled.rootCosts);
    expect(Object.fromEntries(tree!.bridges.map(b => [label(b.bridgeId), b.rootPort && label(b.rootPort)]))).toEqual(answer.settled.rootPorts);
    expect(portStates(observed)).toEqual(answer.settled.ends);
    expect(observed.forwardingCables.map(label)).toEqual(answer.settled.forwardingCables);
    expect({ ...reading, from: label(reading.from) }).toMatchObject({ ...answer.advance.reportAtC2, configurationRevision: 2 });
    for (const p of observed.ends) {
      expect([p.processesBpdu, p.learnDataSource, p.ordinaryDataEligible]).toEqual([p.state !== null, p.state === 'forwarding', p.state === 'forwarding']);
    }
    expect(observed.absentBridges.every(id => tree!.segments.every(s => s.ports.every(p => p.bridgeId !== id)))).toBe(true);
  });

  it('learns the requester while flooding the probe, then unicasts the actual matching reply back to the requester', () => {
    const sent = observe(exercise, answer.probe.step);
    expect(sent.currentService).toBe(answer.probe.currentService);
    expect(sent.traffic!.reply).toBeNull();
    const { probe } = sent.traffic!;
    expect(probe.hops.map(h => [label(h.ingress), label(h.egress)])).toEqual(answer.probe.hops);
    expect(probe.hops.every(h => h.decision === 'flood-unknown-unicast')).toBe(true);
    expect(probe.receipt).toMatchObject({ caseId: answer.id, attempt: answer.attempt, configurationRevision: 2, vlanId: profile.vlanId,
      receivedAt: 'spec002:' + answer.probe.receivedAt, source: answer.stations.requester.mac, destination: answer.stations.responder.mac,
      message: '?' + answer.probe.id });
    const returned = observe(exercise, answer.reply.step);
    expect(returned.currentService).toBe(answer.reply.currentService);
    const { reply, databases } = returned.traffic!;
    expect(reply!.hops.map(h => [label(h.ingress), label(h.egress)])).toEqual(answer.reply.hops);
    expect(reply!.hops.every(h => h.decision === 'forward-unicast')).toBe(true);
    expect(reply!.receipt).toMatchObject({ caseId: answer.id, attempt: answer.attempt, configurationRevision: answer.reply.configurationRevision,
      vlanId: profile.vlanId, receivedAt: 'spec002:' + answer.reply.receivedAt, source: answer.stations.responder.mac,
      destination: answer.stations.requester.mac, message: '!' + answer.reply.echoOf });
    for (const who of ['requester', 'responder'] as const) {
      const mac = answer.stations[who].mac;
      expect(Object.fromEntries(databases.map(db => [label(db.bridgeId), db.rows.filter(r => r.vid === answer.vlan && r.mac === mac).map(r => label(r.portId)).join()])))
        .toEqual(answer.finalFdbByStation[who]);
    }
    expect(returned.traffic!.probe).toEqual(probe);
  });

  it('rejects stale, mismatched, one-way and incorrectly located records', () => {
    const current = observe(exercise, 4);
    const probe = current.traffic!.probe.receipt!, reply = current.traffic!.reply!.receipt!;
    for (const changed of [{ configurationRevision: 1 }, { attempt: 2 }, { caseId: 'another-outage' }, { vlanId: 'spec002:VLAN-20' },
      { message: '!wrong' }, { receivedAt: exercise.responder.portId }, { destination: answer.stations.responder.mac }]) {
      expect(confirmsCanopyDelivery(current, exercise, probe, { ...reply, ...changed })).toBe(false);
    }
    expect(confirmsCanopyDelivery(current, exercise, { ...probe, configurationRevision: 1 }, reply)).toBe(false);
    const before = observe(exercise, 0);
    expect(confirmsCanopyDelivery(before, exercise, { ...probe, configurationRevision: 1 }, { ...reply, configurationRevision: 1 })).toBe(false);
    expect(confirmsCanopyDelivery(current, exercise, null, reply)).toBe(false);
    expect(confirmsCanopyDelivery(current, exercise, probe, null)).toBe(false);
    const retry = observe(exercise, 4, 2);
    expect(retry.currentService).toBe('confirmed');
    expect(confirmsCanopyDelivery(retry, exercise, probe, reply)).toBe(false);
  });

  it('counts only an intact, correctly addressed and identified round trip', () => {
    const badFcs = (hex: string) => hex.slice(0, -2) + (hex.endsWith('00') ? 'ff' : '00');
    const dropped = observe({ ...exercise, probeCaptureHex: badFcs(exercise.probeCaptureHex) }, 4);
    expect(dropped.traffic?.probe.hops).toEqual([]);
    expect(dropped.traffic?.reply).toBeNull();
    expect(dropped.currentService).toBe('unconfirmed');
    const failed = observe({ ...exercise, echoCaptureHex: badFcs(exercise.echoCaptureHex) }, 4);
    expect(failed.traffic?.reply?.receipt).toBeNull();
    expect(failed.currentService).toBe('unconfirmed');
    const bytes = Buffer.from(exercise.echoCaptureHex.replaceAll(' ', ''), 'hex');
    bytes[43] = 120; // A different echo token with a *valid* FCS.
    bytes.writeUInt32LE(crc32(bytes.subarray(0, -4)), bytes.length - 4);
    const wrong = observe({ ...exercise, echoCaptureHex: bytes.toString('hex').match(/../g)!.join(' ') }, 4);
    expect(wrong.traffic?.reply?.receipt?.receivedAt).toBe(exercise.requester.portId);
    expect(wrong.currentService).toBe('unconfirmed');
    const otherHost = Buffer.from(exercise.echoCaptureHex.replaceAll(' ', ''), 'hex');
    otherHost[5] = 0xe3;
    otherHost.writeUInt32LE(crc32(otherHost.subarray(0, -4)), otherHost.length - 4);
    const misaddressed = observe({ ...exercise, echoCaptureHex: otherHost.toString('hex').match(/../g)!.join(' ') }, 4);
    expect(misaddressed.traffic?.reply?.receipt?.destination).toBe('02:00:00:00:10:e3');
    expect(misaddressed.currentService).toBe('unconfirmed');
  });
});

it('adds the receiving cost from the supplied live configuration after the outage', () => {
  const changed = structuredClone(profile);
  changed.bridges.find(b => b.bridgeId === 'spec002:C')!.ports.find(p => p.portId === 'spec002:C2')!.receivingCost = 13;
  const out = observe(exercises[0]!, 2, 1, changed);
  expect(out.tree!.bridges.find(b => b.bridgeId === 'spec002:C')!.rootCost).toBe(17);
  expect(out.reading).toMatchObject({ advertisedCost: 4, costViaReceiver: 17 });
});

it('rejects impossible authored changes and non-observation steps', () => {
  const exercise = exercises[0]!;
  for (const step of [-1, 5, 1.5]) expect(readCanopyOutage(topology, profile, exercise, step).kind).toBe('authoring-error');
  for (const change of [{ kind: 'bridge', targetId: 'missing' }, { kind: 'link', targetId: 'missing' }]) {
    expect(readCanopyOutage(topology, profile, { ...exercise, change }, 2).kind).toBe('authoring-error');
  }
  expect(readCanopyOutage(topology, profile, exercise, 4, 0).kind).toBe('authoring-error');
});
