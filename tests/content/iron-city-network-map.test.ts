// Copyright 2026 John Capobianco and Network Quest contributors. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import stable from '../fixtures/spec002/tree-stable.json';
import events from '../fixtures/spec002/tree-events.json';
import trunks from '../fixtures/spec002/vlan-trunks.json';
import { canopyObservation, tagbridgeObservation, type CanopyChart } from '../../src/manual/iron-city/network-observation';

const { profile, settledTree: baseline } = stable;
const { crossedPorts, secondVlan } = events;
const station = (key: string) => profile.bridges.find(b => b.id === key)!.name;
const roles = (chart: CanopyChart) => Object.fromEntries(chart.ends.map(p => [p.id, [p.end.role, p.end.state]]));
const through = (chart: CanopyChart) => chart.cables.filter(p => p.transits).map(p => p.spanId);

function intact(chart: CanopyChart) {
  expect(chart.cables.map(p => ({ id: p.spanId, ends: p.ends }))).toEqual(profile.cables);
  expect(through(chart)).toEqual(baseline.forwardingCables);
  expect(chart.ends).toHaveLength(6);
  for (const p of chart.ends) {
    const bridge = baseline.bridges[p.id[0] as keyof typeof baseline.bridges];
    const { portId, ...expected } = baseline.ends[p.id];
    const report = baseline.reports.find(r => r.from === p.id || r.to === p.id)!;
    expect(p).toMatchObject({
      name: station(p.id[0]!), root: station(bridge.root), rootPort: bridge.rootPort ?? 'None',
      bridge: { bid: bridge.bid, rootCost: bridge.rootCost },
      medium: profile.spanDefaults.medium, up: true, treatment: 'untagged', native: 10,
      end: { ...expected, protocolPortId: portId, receivingCost: profile.spanDefaults.receivingCost },
      received: p.id === report.to, route: report.from + ' → ' + report.to,
      report: { ...report, from: 'spec002:' + report.from, to: 'spec002:' + report.to },
      prior: false, priorLocal: false, gate: expected.ordinaryDataEligible ? '▶' : 'Ⅱ',
    });
  }
}

function settled(chart: CanopyChart, expected: {
  ends: Record<string, (string | null)[]>; forwardingCables: string[]; root: string;
  rootCosts: Record<string, number>; rootPorts: Record<string, string | null>;
}) {
  expect(roles(chart)).toEqual(expected.ends);
  expect(through(chart)).toEqual(expected.forwardingCables);
  for (const p of chart.ends) {
    const key = p.id[0]!;
    if (!p.online) continue;
    expect(p.root).toBe(station(expected.root));
    expect(p.bridge.rootCost).toBe(expected.rootCosts[key]);
    expect(p.rootPort).toBe(expected.rootPorts[key] ?? 'None');
  }
}

describe('Canopy map against the reviewed paper readings', () => {
  for (const [exercise, change] of [['span', events.linkLoss], ['root', events.rootLoss]] as const) {
    it(exercise + ' preserves the earlier report separately from the local election', () => {
      const start = canopyObservation(exercise, 0);
      intact(start);
      expect(start.ends.every(p => p.allowed.join() === '10')).toBe(true);
      const paused = canopyObservation(exercise, 1);
      expect(roles(paused)).toEqual(change.paused.ends);
      expect(paused.view.root).toBeNull();
      for (const p of paused.ends) {
        expect(p.up).toBe(!change.paused.downEnds.includes(p.id));
        expect(p.gate).toBe(p.up ? p.end.state === 'forwarding' ? '▶' : 'Ⅱ' : '—');
        expect(p.priorLocal && p.prior).toBe(true);
        expect(p.report).toEqual(start.ends.find(x => x.id === p.id)!.report);
      }
      for (const step of [2, 3, 4]) {
        const chart = canopyObservation(exercise, step);
        settled(chart, change.settled);
        for (const p of chart.ends) {
          expect(p.priorLocal).toBe((change.paused.absentBridges as string[]).includes(p.id[0]!));
          expect(p.reportRevision).toBe(change.paused.downEnds.includes(p.id) ? 1 : 2);
          if (p.id === 'C2') {
            const { from, ...report } = change.advance.reportAtC2;
            expect(p.report).toMatchObject({ ...report, from: 'spec002:' + from });
          }
        }
      }
    });

    it(exercise + ' requires a fresh return at the requesting station', () => {
      const { requester, responder } = change.stations;
      for (const step of [0, 1, 2, 3, 4, 3, 1]) {
        const chart = canopyObservation(exercise, step);
        expect(chart.service).toBe(step === 4 ? '✓ Reply confirmed at ' + requester.port : '◇ No confirmed reply');
        expect(chart.trips).toHaveLength(Math.max(0, step - 2));
        for (const [index, trip] of chart.trips.entries()) {
          const leg = index ? change.reply : change.probe;
          expect(trip.path).toBe(leg.hops.map(h => h.join(' → ')).join(' · '));
          expect(trip.stations).toBe(leg.hops.map(h => station(h[0]![0]!)).join(' → '));
          expect(trip.receipt).toMatchObject({
            receivedAt: 'spec002:' + leg.receivedAt, source: (index ? responder : requester).mac,
            destination: (index ? requester : responder).mac, attempt: change.attempt,
            message: index ? '!' + change.reply.echoOf : '?' + change.probe.id,
            configurationRevision: change.reply.configurationRevision,
          });
        }
      }
    });
  }

  it('keeps the two crossed cables and each actual sending port', () => {
    for (const step of [0, 1]) {
      const chart = canopyObservation('crossed', step);
      settled(chart, crossedPorts.settled);
      expect(chart.cables.map(p => ({ id: p.spanId, ends: p.ends }))).toEqual(crossedPorts.initial.cables);
      for (const { receiver, sender, receiverPortId, ...report } of crossedPorts.initial.reportsAtCedar) {
        expect(chart.ends.find(p => p.id === receiver)).toMatchObject({
          received: true, peerId: sender, end: { protocolPortId: receiverPortId }, report,
        });
      }
      expect(chart.view.comparisons[0]?.decidingField).toBe(crossedPorts.compare.decidingField);
    }
  });

  it('keeps both VLANs on each trunk when the reader changes the instance', () => {
    for (const step of [0, 1]) {
      const chart = canopyObservation('vlan', step);
      if (step) settled(chart, secondVlan.settledVlan20);
      else intact(chart);
      for (const p of chart.ends) {
        expect(p.allowed).toEqual(secondVlan.initial.vlansOnEveryCable);
        expect(p.treatment).toBe(step ? 'tagged' : 'untagged');
        if (step) {
          const bids = secondVlan.settledVlan20.bids;
          expect(p.bridge.bid).toBe(bids[p.id[0] as keyof typeof bids]);
        }
      }
    }
  });
});

describe('Tagbridge map against the trunk deck', () => {
  for (const [trial, id] of [['swatch', 'allowed-20'], ['spare', 'spare-access-20'], ['omit', 'omitted-20'],
    ['control', 'still-allowed-10'], ['receiver', 'omitted-at-receiver'], ['native', 'native-99']] as const) {
    it(id + ' shows the actual wire and all six access counters', () => {
      const example = trunks.cases.find(c => c.id === id)!;
      const chart = tagbridgeObservation(trial);
      const jacks = chart.ends.flatMap(p => p.access);
      expect(jacks.map(j => j.id)).toEqual(trunks.initialState.edgesInCounterOrder);
      expect(jacks.map(j => j.copies)).toEqual(example.edgeCopies);
      expect(jacks.find(j => j.input)?.id).toBe(example.send.port);
      expect(chart.vid).toBe(example.hops[0]!.admitVid);
      const sent = example.hops[0]!.tx;
      const wire = 'west-span' in sent ? sent['west-span'] : undefined;
      expect(chart.wire).toBe(!wire ? 'No span copy' : wire === 'plain' ? 'Untagged span copy'
        : 'Tag ' + trunks.wires[wire as 'tag10' | 'tag20'].tagHex);
      const config = trunks.configurations[example.config as keyof typeof trunks.configurations];
      expect(chart.loom.configurationRevision).toBe(config.revision);
      for (const port of chart.ends) {
        const key = (config.replace as Record<string, string>)[port.id] ?? 'allNative99';
        const profile = trunks.portProfiles[key as 'allNative99' | 'omit20'];
        expect(port.allowed).toEqual(profile.allowedVids);
        expect(port.native).toBe(profile.nativeVid);
        expect(port.member).toBe(profile.allowedVids.includes(chart.vid!));
      }
    });
  }
  it('reads both ends of a mismatched trunk without sending', () => {
    const chart = tagbridgeObservation('inspect');
    expect(chart.draw).toBeNull();
    expect(chart.ends.map(p => p.native)).toEqual([99, 10]);
    expect(chart.ends.flatMap(p => p.access).every(p => p.copies === null)).toBe(true);
  });
});
