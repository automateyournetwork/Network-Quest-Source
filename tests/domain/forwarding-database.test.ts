// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import {
  createForwardingDatabase, stepForwardingDatabase, type FdbEntry, type ForwardingDatabase, type VlanPortStates,
} from '../../src/domain/forwarding-database';
import { admission, bridgeId, id, initial, portStates, row, topology, type Receive, type Step } from '../fixtures/spec002/exchange';
import deck from '../fixtures/spec002/mac-learning.json';

function replayStep(db: ForwardingDatabase, scenario: scenarioTopology, states: VlanPortStates, step: Step) {
  if (step.action.type === 'advance-clock') return stepForwardingDatabase(scenario, db, step.tick, states);
  const action = step.action as Receive;
  const received = admission(scenario, action.source, action.destination, action.port, action.tagVid, action.integrity === 'good');
  return stepForwardingDatabase(scenario, db, step.tick, states, received);
}

const fdbEvents = new Set(['advance-clock', 'expire-dynamic', 'learn-source', 'move-source', 'refresh-source', 'retain-static-source']);
const order = (a: FdbEntry, b: FdbEntry) => a.vid - b.vid || a.mac.localeCompare(b.mac);

describe.each(deck.cases)('DL03 $id', example => {
  const scenario = topology(example.ports);
  const states = portStates(example.ports);
  for (const [index, step] of example.steps.entries()) {
    it(step.id, () => {
      let db = initial(example);
      for (const current of example.steps.slice(0, index + 1)) {
        const before = structuredClone(db);
        const update = replayStep(db, scenario, states, current);
        expect(db).toEqual(before);
        if (update.kind === 'authoring-error') throw new Error(update.reason);
        expect(update.events).toEqual(current.expected.events.filter(event => fdbEvents.has(event)));
        expect([...update.database.rows].sort(order)).toEqual(current.expected.fdbAfter.map(row).sort(order));
        expect(update.database.tick).toBe(current.tick);
        db = update.database;
      }
    });
  }
});

describe('DL03 table boundaries', () => {
  const labels = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const scenario = topology(labels);
  const states = portStates(labels);
  const { A, B } = deck.profile.addressLabels;
  const seeded = { vid: 10, mac: A, portId: id('p1'), kind: 'dynamic', lastSeenTick: 0 } as const;
  function table(rows: FdbEntry[] = [seeded], lifetime = 10) {
    const db = createForwardingDatabase(bridgeId, 0, lifetime, rows);
    if (db.kind === 'authoring-error') throw new Error(db.reason);
    return db;
  }

  it('expires before receiving at the boundary, including with a different profile lifetime', () => {
    const update = stepForwardingDatabase(scenario, table([seeded], 3), 3, states, admission(scenario, A, B, 'p2', null));
    expect(update).toMatchObject({ events: ['expire-dynamic', 'learn-source'], database: { rows: [
      { ...seeded, portId: id('p2'), lastSeenTick: 3 },
    ] } });
  });

  it('preserves a configured binding even if its station appears at another port', () => {
    const configured = { ...seeded, kind: 'static', lastSeenTick: null } as const;
    const result = stepForwardingDatabase(scenario, table([configured]), 10, states, admission(scenario, A, B, 'p2', null));
    expect(result).toMatchObject({ events: ['retain-static-source'], database: { rows: [configured] } });
  });

  it('distinguishes an excluded tagged VLAN from a learnable source arriving on the same port', () => {
    const update = stepForwardingDatabase(scenario, table(), 2, states, admission(scenario, B, A, 'p5', 37));
    expect(update).toMatchObject({ events: [], database: { rows: [seeded] } });
  });

  it('rejects observations from another bridge, without changing the receiving table', () => {
    const other = structuredClone(scenario);
    other.devices[0]!.id = id('other-bridge');
    const db = table();
    const result = stepForwardingDatabase(scenario, db, 11, states, admission(other, B, A, 'p1', null));
    expect(result.kind).toBe('authoring-error');
    expect(db.rows).toEqual([seeded]);
  });

  it('canonicalizes configured addresses before matching keys and rejecting duplicates', () => {
    const dotted = { ...seeded, mac: '0000.5E00.530A' };
    expect(table([dotted]).rows).toEqual([seeded]);
    expect(createForwardingDatabase(bridgeId, 0, 10, [dotted, seeded]).kind).toBe('authoring-error');
    expect(createForwardingDatabase(bridgeId, 0, 10, [{ ...seeded, mac: 'ff:ff:ff:ff:ff:ff' }]).kind).toBe('authoring-error');
  });

  it('rejects invalid profile time, initial row age and clock rewinds', () => {
    expect(createForwardingDatabase(bridgeId, 0, 0, []).kind).toBe('authoring-error');
    expect(createForwardingDatabase(bridgeId, 10, 10, [seeded]).kind).toBe('authoring-error');
    expect(createForwardingDatabase(bridgeId, 0, 10, [{ ...seeded, lastSeenTick: 1 }]).kind).toBe('authoring-error');
    for (const tick of [-1, 1.5, Infinity, NaN]) expect(stepForwardingDatabase(scenario, table(), tick).kind).toBe('authoring-error');
  });

  it('reports a dangling initial port before a clock-only step could expire its row', () => {
    const dangling = { ...seeded, portId: id('p9') };
    const db = table([dangling]);
    expect(stepForwardingDatabase(scenario, db, 10)).toEqual({
      kind: 'authoring-error', reason: `The FDB refers to missing port ${dangling.portId} on ${bridgeId}.`,
    });
    expect(db.rows).toEqual([dangling]);
  });

  // The reserved-control card carries an actual RSTP BPDU. That protocol dispatch precedes ordinary IPv4 admission.
  it.each(deck.scopeCases.filter(card => card.protocol === 'ordinary-data'))('keeps $id outside ordinary source learning', card => {
    const db = table();
    const result = stepForwardingDatabase(scenario, db, 1, states, admission(scenario, A, card.destination, card.port, null));
    expect(result.kind).toBe('authoring-error');
    expect(db.rows).toEqual([seeded]);
  });
});
