// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { lastStep, readCanopy, shortId, type CanopyReading } from '../../src/state/canopy-reading';
import stable from '../fixtures/spec002/tree-stable.json';
import events from '../fixtures/spec002/tree-events.json';

const triangle = stable.settledTree;
const ends = (reading: CanopyReading) => Object.fromEntries(reading.leaves.map(l => [l.id, [l.end.role, l.end.state]]));
const forwarding = (reading: CanopyReading) => [...new Set(reading.leaves.filter(l => l.transits).map(l => l.spanId))].sort();

describe('T059 · one observation behind the Canopy leaf, notebook and text controls', () => {
  it.each(['span', 'root', 'vlan'] as const)('joins both ends to the right advertisement and distinguishes the local cost · %s', exercise => {
    const initial = readCanopy(exercise, 0);
    expect(initial.vid).toBe(stable.profile.vlan);
    expect(initial.leaves.map(l => l.id)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    for (const leaf of initial.leaves) {
      const expected = triangle.ends[leaf.id];
      expect(leaf.end).toMatchObject({ ...expected, portId: 'spec002:' + leaf.id,
        protocolPortId: expected.portId, receivingCost: 4, processesBpdu: true });
      const report = triangle.reports.find(r => [r.from, r.to].includes(leaf.id))!;
      expect(leaf.report).toEqual({ ...report, from: 'spec002:' + report.from, to: 'spec002:' + report.to });
      expect(leaf.received).toBe(report.to === leaf.id);
      expect(leaf.peerId).toBe(leaf.received ? report.from : report.to);
      expect(leaf).toMatchObject({ up: true, prior: false, priorLocal: false, root: 'Alder', rootBid: triangle.bridges.A.bid });
    }
    expect(forwarding(initial)).toEqual(triangle.forwardingCables);
    expect(initial.leaves.find(l => l.id === 'B2')).toMatchObject({ end: { state: 'forwarding' }, transits: false });
  });

  for (const [exercise, expected] of [['span', events.linkLoss], ['root', events.rootLoss]] as const) {
    it(`preserves the last report separately during ${exercise} loss and updates powered local bridges after settlement`, () => {
      const pause = readCanopy(exercise, 1);
      expect(ends(pause)).toEqual(expected.paused.ends);
      expect(pause.root).toBeNull();
      expect(pause.leaves.filter(l => !l.up).map(l => l.id).sort()).toEqual([...expected.paused.downEnds].sort());
      expect(pause.leaves.every(l => l.prior && l.priorLocal && l.reportRevision === 1)).toBe(true);
      for (const step of [2, 3, 4]) {
        const after = readCanopy(exercise, step);
        expect(ends(after)).toEqual(expected.settled.ends);
        expect(forwarding(after)).toEqual(expected.settled.forwardingCables);
        for (const leaf of after.leaves) {
          expect(leaf.prior).toBe(!leaf.up);
          expect(leaf.reportRevision).toBe(leaf.up ? 2 : 1);
          if (!leaf.up) expect(leaf.report.rootBid).toBe(triangle.bridges.A.bid);
          if (!leaf.online) {
            expect(leaf).toMatchObject({ name: 'Alder', priorLocal: true, up: false });
            continue;
          }
          const code = shortId(leaf.end.bridgeId);
          expect(leaf.priorLocal).toBe(false);
          expect(leaf.rootBid).toBe(expected.advance.reportAtC2.rootBid);
          expect(leaf.bridge.rootCost).toBe(Reflect.get(expected.settled.rootCosts, code));
          expect(leaf.bridge.rootPort && shortId(leaf.bridge.rootPort)).toBe(Reflect.get(expected.settled.rootPorts, code));
        }
      }
    });
    it(`confirms only the fresh echo, even after backward inspection · ${exercise}`, () => {
      const query = readCanopy(exercise, 3);
      const complete = readCanopy(exercise, 4);
      expect(complete.traffic!.probe.hops.map(h => [shortId(h.ingress), shortId(h.egress)])).toEqual(expected.probe.hops);
      expect(complete.traffic!.reply!.hops.map(h => [shortId(h.ingress), shortId(h.egress)])).toEqual(expected.reply.hops);
      expect(complete.traffic!.reply!.receipt).toMatchObject({ attempt: 1, configurationRevision: 2,
        message: '!' + expected.reply.echoOf, receivedAt: 'spec002:' + expected.reply.receivedAt });
      expect(complete.confirmed).toBe(true);
      expect(readCanopy(exercise, 3)).toEqual(query);
      for (const step of [3, 2, 1, 0]) expect(readCanopy(exercise, step).confirmed).toBe(false);
      expect(readCanopy(exercise, 0, 2).traffic).toBeNull();
      expect(readCanopy(exercise, 4, 2).traffic!.reply!.receipt!.attempt).toBe(2);
    });
  }
  it('uses the sending port decision on crossed cables and omits Birch', () => {
    const view = readCanopy('crossed', 1);
    expect(ends(view)).toEqual(events.crossedPorts.settled.ends);
    expect(forwarding(view)).toEqual(events.crossedPorts.settled.forwardingCables);
    expect(view.comparisons).toEqual([{ bridgeId: 'spec002:C', selectedPortId: 'spec002:C2',
      otherPortId: 'spec002:C1', decidingField: events.crossedPorts.compare.decidingField }]);
    expect(view.confirmed).toBe(false);
  });
  it('switches VLAN instances without altering VLAN 10 or manufacturing traffic', () => {
    const ten = readCanopy('vlan', 0);
    const twenty = readCanopy('vlan', 1);
    const expected = events.secondVlan.settledVlan20;
    expect(twenty).toMatchObject({ vid: 20, root: 'Cedar', traffic: null, confirmed: false });
    expect(ends(twenty)).toEqual(expected.ends);
    expect(forwarding(twenty)).toEqual(expected.forwardingCables);
    expect(twenty.leaves.every(l => l.rootBid === expected.bids.C)).toBe(true);
    expect(readCanopy('vlan', 0)).toEqual(ten);
  });
  it('rejects observations outside the recorded steps and attempts', () => {
    for (const exercise of ['span', 'root', 'crossed', 'vlan'] as const) {
      for (const invalid of [-1, .5, lastStep(exercise) + 1]) expect(() => readCanopy(exercise, invalid)).toThrow(RangeError);
      expect(() => readCanopy(exercise, 0, 0)).toThrow(RangeError);
    }
  });
});
