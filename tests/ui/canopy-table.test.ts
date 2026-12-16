// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readCanopy, type CanopyCase, type Leaf } from '../../src/state/canopy-reading';
import { describePort } from '../../src/ui/canopy-table';
import { settledTree } from '../fixtures/spec002/tree-stable.json';
import { crossedPorts, secondVlan, linkLoss, rootLoss } from '../fixtures/spec002/tree-events.json';

function record(exercise: CanopyCase, index: number, id: Leaf) {
  return describePort(readCanopy(exercise, index).leaves.find(port => port.id === id)!);
}

describe('IC-A03 · Canopy port table', () => {
  it('keeps physical signal, local state, path and advertisement direction separate for all six ends', () => {
    for (const [id, expected] of Object.entries(settledTree.ends)) {
      const report = settledTree.reports.find(r => r.to === id || r.from === id)!;
      const row = record('span', 0, id as Leaf);
      expect(row).toMatchObject({
        carrier: '● Up', role: expected.role,
        state: (expected.ordinaryDataEligible ? '▶ ' : 'Ⅱ ') + expected.state,
        direction: (report.to === id ? 'Received' : 'Advertised') + ' BPDU',
        route: report.from + ' → ' + report.to + ' · revision 1',
      });
      expect(row.span).toBe(['B2', 'C2'].includes(id) ? '— No' : '↔ Eligible');
    }
  });
  for (const [exercise, trace] of [['span', linkLoss], ['root', rootLoss]] as const) {
    it('keeps earlier readings through ' + exercise + ' loss and distinguishes an offline bridge', () => {
      for (const id of trace.paused.downEnds) {
        expect(record(exercise, 1, id as Leaf)).toMatchObject({
          carrier:'× Down', role:'None', state:'— Out of service', span:'— No',
          bridge:'Earlier bridge record · revision 1',
        });
        const latest = record(exercise, 2, id as Leaf);
        expect(latest.bridge).toBe(exercise === 'root' && id.startsWith('A') ? 'Earlier bridge record · revision 1' : 'Local bridge');
        expect(latest.direction).toMatch(/^Earlier /);
        expect(latest.route).toMatch(/revision 1$/);
      }
      expect(record(exercise, 1, 'C2')).toMatchObject({direction:'Earlier Received BPDU', rootPort:'C1', via:'At C2 · 4 + 4 = 8'});
      expect(record(exercise, 2, 'C2')).toMatchObject({
        direction:'Received BPDU', route:trace.advance.reportAtC2.from + ' → C2 · revision 2', span:'↔ Eligible',
        via:'At C2 · ' + trace.advance.reportAtC2.advertisedCost + ' + 4 = ' + trace.settled.rootCosts.C,
        rootPort:trace.settled.rootPorts.C,
      });
    });
  }
  it('exposes the lower sending port on crossed cables and the second instance’s reversed direction', () => {
    expect(record('crossed', 1, 'C2')).toMatchObject({
      route:'A1 → C2 · revision 1', rootPort:crossedPorts.compare.winner, role:'root',
    });
    expect(record('crossed', 1, 'C1')).toMatchObject({route:'A2 → C1 · revision 1', role:'alternate'});
    expect(record('vlan', 0, 'C2')).toMatchObject({route:'B2 → C2 · revision 1', direction:'Received BPDU'});
    expect(record('vlan', 1, 'C2')).toMatchObject({
      route:'C2 → B2 · revision 1', role:secondVlan.settledVlan20.ends.C2[0], direction:'Advertised BPDU', rootPort:'None',
    });
  });
});
