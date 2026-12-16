// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import tagbridge from '../../content/spec002/topologies.json';
import { validateEpisodeCatalog } from '../../src/content/registry';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import { selectOrdinaryEgress, type VlanPortStates } from '../../src/domain/bridge-forwarding';
import { createForwardingDatabase, stepForwardingDatabase, type FdbEntry } from '../../src/domain/forwarding-database';
import { admitVlanFrame } from '../../src/domain/vlan-port';
import { validateTopologies } from '../../tools/validate-content';
import { admission, bridgeId, id, initial, portStates, topology } from '../fixtures/spec002/exchange';
import deck from '../fixtures/spec002/mac-learning.json';
import wires from '../fixtures/spec002/vlan-trunks.json';

function expectValidTopology(scenario: scenarioTopology) {
  const city = validateEpisodeCatalog([{ manifest: catalog }]);
  if (!city.ok) throw new Error('Expected the Iron City catalog');
  expect(validateTopologies([scenario], city.registry)).toEqual([]);
}

describe('DL03 egress against the frozen Exchange answers', () => {
  it.each(deck.cases)('$id follows the receive and clock history', example => {
    const scenario = topology(example.ports);
    expectValidTopology(scenario);
    const states = portStates(example.ports);
    let database = initial(example);
    for (const { id: stepId, tick, action, expected } of example.steps) {
      if (action.source === undefined) {
        const update = stepForwardingDatabase(scenario, database, tick, states);
        if (update.kind === 'authoring-error') throw new Error(update.reason);
        database = update.database;
        continue;
      }
      const arrival = admission(scenario, action.source, action.destination, action.port, action.tagVid, action.integrity === 'good');
      const update = stepForwardingDatabase(scenario, database, tick, states, arrival);
      if (update.kind === 'authoring-error') throw new Error(update.reason);
      database = update.database;
      const before = structuredClone(database);
      const selection = selectOrdinaryEgress(scenario, database, arrival, states);
      expect(selection, stepId).toEqual({
        kind: 'egress', decision: expected.events.at(-1), copyDestination: expected.copyDestination,
        egress: expected.egress.map(id),
        excluded: Object.fromEntries(Object.entries(expected.excluded).map(([port, reason]) => [id(port), reason])),
      });
      expect(database, stepId).toEqual(before);
    }
  });
});

describe('ordinary egress with an uncabled VLAN 20 spare at Tagbridge', () => {
  const { A, B, staticStation } = deck.profile.addressLabels;
  const broadcast = 'ff:ff:ff:ff:ff:ff';
  const west = id('west-bridge');
  const desk = id('west-desk');
  const span = id('west-span');
  const spare = id('west-spare');
  const vlan = id('VLAN-20');
  const states = { [vlan]: { [desk]: 'forwarding', [span]: 'forwarding', [spare]: 'forwarding' } } as const;

  function topologyWithSpare() {
    const scenario = structuredClone(tagbridge[0]) as scenarioTopology;
    scenario.devices.find(device => device.id === west)!.ports.push({
      id: spare, medium: 'copper', membership: { mode: 'access', dataVlanId: vlan },
    });
    expectValidTopology(scenario);
    return scenario;
  }

  function receive(destination: string, rows: readonly FdbEntry[], tick = 1, observedStates: VlanPortStates = states) {
    const scenario = topologyWithSpare();
    const arrival = admission(scenario, A, destination, 'west-desk', null);
    expect(arrival).toMatchObject({ kind: 'admitted', bridgeId: west, ingressPortId: desk, vid: 20 });
    const database = createForwardingDatabase(west, 0, 10, rows);
    if (database.kind === 'authoring-error') throw new Error(database.reason);
    const before = structuredClone(database);
    const update = stepForwardingDatabase(scenario, database, tick, observedStates, arrival);
    const selection = update.kind === 'authoring-error' ? update : selectOrdinaryEgress(scenario, update.database, arrival, observedStates);
    expect(database).toEqual(before);
    return { update, selection };
  }

  const binding = { kind: 'static', vid: 20, mac: staticStation, portId: spare, lastSeenTick: null } as const;
  it.each([
    { destination: B, decision: 'flood-unknown-unicast' },
    { destination: broadcast, decision: 'flood-broadcast' },
  ])('excludes the spare for $decision', ({ destination, decision }) => {
    const { update, selection } = receive(destination, [binding]);
    expect(update).toMatchObject({ events: ['learn-source'], database: { rows: [
      binding, { kind: 'dynamic', vid: 20, mac: A, portId: desk, lastSeenTick: 1 },
    ] } });
    expect(selection).toEqual({
      kind: 'egress', decision, egress: [span], copyDestination: destination,
      excluded: { [desk]: 'ingress', [spare]: 'no-physical-link' },
    });
  });

  it('filters a known destination bound to the spare', () => {
    expect(receive(staticStation, [binding]).selection).toEqual({
      kind: 'egress', decision: 'filter-ineligible-destination', egress: [], copyDestination: null,
      excluded: { [desk]: 'ingress', [span]: 'not-destination-port', [spare]: 'no-physical-link' },
    });
  });

  it('rejects an uncabled ingress before learning and delivers the next reply to the desk', () => {
    const scenario = topologyWithSpare();
    const learned = { kind: 'dynamic', vid: 20, mac: A, portId: desk, lastSeenTick: 0 } as const;
    const initial = createForwardingDatabase(west, 0, 10, [learned]);
    if (initial.kind === 'authoring-error') throw new Error(initial.reason);

    const fromSpare = admission(scenario, A, B, 'west-spare', null);
    const first = stepForwardingDatabase(scenario, initial, 1, states, fromSpare);
    expect.soft(first).toEqual({ kind: 'authoring-error', reason: `The observed ingress ${spare} has no physical link.` });
    const current = first.kind === 'updated' ? first.database : initial;
    expect.soft(current).toMatchObject({ tick: 0, rows: [learned] });

    const reply = admission(scenario, B, A, 'west-span', 20);
    const second = stepForwardingDatabase(scenario, current, 2, states, reply);
    if (second.kind === 'authoring-error') throw new Error(second.reason);
    expect(selectOrdinaryEgress(scenario, second.database, reply, states)).toEqual({
      kind: 'egress', decision: 'forward-unicast', egress: [desk], copyDestination: A,
      excluded: { [span]: 'ingress', [spare]: 'no-physical-link' },
    });
  });

  it.each([
    { destination: B, port: 'p9', vid: 20 },
    { destination: broadcast, port: 'p9', vid: 10 },
    { destination: B, port: 'east-span', vid: 20 },
  ])('rejects an unrelated VLAN $vid row on $port when receiving for $destination', ({ destination, port, vid }) => {
    const { selection: result } = receive(destination, [{ ...binding, vid, portId: id(port) }]);
    expect(result).toEqual({ kind: 'authoring-error', reason: `The FDB refers to missing port ${id(port)} on ${west}.` });
  });

  const missingPort = id('p9');
  const dynamic = { kind: 'dynamic', vid: 20, portId: missingPort, lastSeenTick: 0 } as const;
  const missingFdbPort = `The FDB refers to missing port ${missingPort} on ${west}.`;
  it.each([
    { name: 'source move', tick: 1, rows: [{ ...dynamic, mac: A }], states, reason: missingFdbPort },
    { name: 'expiry', tick: 10, rows: [{ ...dynamic, mac: staticStation }], states, reason: missingFdbPort },
    { name: 'unknown FDB VLAN', tick: 1, rows: [{ ...binding, vid: 37, portId: span }], states,
      reason: `The FDB on ${west} refers to undeclared VID 37.` },
    { name: 'unknown state port', tick: 1, rows: [], states: { [vlan]: { ...states[vlan], [missingPort]: 'forwarding' } },
      reason: `Port state for ${vlan} refers to missing port ${missingPort} on ${west}.` },
    { name: 'unknown state VLAN', tick: 1, rows: [], states: { ...states, [id('VLAN-37')]: { [span]: 'learning' } },
      reason: `Port state on ${west} refers to undeclared VLAN ${id('VLAN-37')}.` },
  ] as const)('rejects the initial reference before learning or forwarding ($name)', test => {
    const { update, selection } = receive(B, test.rows, test.tick, test.states);
    const error = { kind: 'authoring-error', reason: test.reason };
    expect(selection).toEqual(error);
    expect(update).toEqual(error);
  });
});

describe('ordinary egress boundaries', () => {
  const opening = deck.cases[0]!;
  const empty = initial(opening);
  const { A, B } = deck.profile.addressLabels;

  it('rejects a receive whose ingress cable is absent from the supplied topology', () => {
    const scenario = topology(opening.ports);
    const arrival = admission(scenario, A, B, 'p1', null);
    const update = stepForwardingDatabase(scenario, empty, 1, portStates(opening.ports), arrival);
    if (update.kind === 'authoring-error') throw new Error(update.reason);
    scenario.links = scenario.links.filter(link => !link.ends.includes(id('p1')));
    expect(selectOrdinaryEgress(scenario, update.database, arrival, portStates(opening.ports))).toEqual({
      kind: 'authoring-error', reason: 'The observed ingress spec002:p1 has no physical link.',
    });
  });

  it('uses the receiving bridge and the classified VLAN instance on a shared trunk', () => {
    const scenario = topology(opening.ports);
    scenario.devices.push({ id: id('east'), kind: 'bridge', ports: [{
      id: id('east-desk'), medium: 'copper', membership: { mode: 'access', dataVlanId: id(20) },
    }] });
    const states = portStates(opening.ports);
    states[id(10)]![id('p5')] = 'discarding';
    const send = (port: string) => selectOrdinaryEgress(scenario, empty, admission(scenario, A, B, port, null), states);
    expect(send('p1')).toMatchObject({ egress: [id('p2')], excluded: { [id('p5')]: 'discarding' } });
    expect(send('p3')).toEqual({
      kind: 'egress', decision: 'flood-unknown-unicast', egress: [id('p5')], copyDestination: B,
      excluded: { [id('p1')]: 'outside-vlan', [id('p2')]: 'outside-vlan', [id('p3')]: 'ingress', [id('p4')]: 'outside-vlan' },
    });
    expect(send('east-desk').kind).toBe('authoring-error');
  });

  it('omits a trunk that excludes the VID even on a hit, and includes the phone-facing voice member', () => {
    const scenario = topology(opening.ports);
    const bridge = scenario.devices[0]!;
    bridge.ports.find(port => port.id === id('p2'))!.membership = { mode: 'voice-access', dataVlanId: id(10), voiceVlanId: id(20) };
    bridge.ports.find(port => port.id === id('p5'))!.membership.allowedVlanIds = [id(10), id(99)];
    const states = portStates(opening.ports);
    states[id(20)]![id('p2')] = 'forwarding';
    const arrival = admission(scenario, A, B, 'p3', null);
    const hit = createForwardingDatabase(bridgeId, 0, 10, [{ kind: 'static', vid: 20, mac: B, portId: id('p5'), lastSeenTick: null }]);
    if (hit.kind === 'authoring-error') throw new Error(hit.reason);
    expect(selectOrdinaryEgress(scenario, empty, arrival, states)).toMatchObject({
      egress: [id('p2')], copyDestination: B, excluded: { [id('p5')]: 'outside-vlan' },
    });
    expect(selectOrdinaryEgress(scenario, hit, arrival, states)).toMatchObject({
      decision: 'filter-ineligible-destination', egress: [], copyDestination: null,
      excluded: { [id('p2')]: 'not-destination-port', [id('p5')]: 'outside-vlan' },
    });
  });

  it('retains a rejected VID and an omitted FCS as different stops before lookup', () => {
    const scenario = topology(opening.ports);
    const rejected = admission(scenario, A, B, 'p5', 37);
    const bytes = Buffer.from((wires.addressHex + wires.typePacketPadHex).replaceAll(' ', ''), 'hex');
    const unobserved = admitVlanFrame(scenario, id('p1'), bytes, 'omitted');
    for (const [arrival, decision] of [[rejected, 'vid-omitted-on-ingress'], [unobserved, 'integrity-unobserved']] as const) {
      expect(selectOrdinaryEgress(scenario, empty, arrival, {})).toEqual({
        kind: 'egress', decision, egress: [], excluded: {}, copyDestination: null,
      });
    }
  });

  it.each(deck.scopeCases.filter(card => card.protocol === 'ordinary-data'))('reports $id as an authoring error', card => {
    const scenario = topology(opening.ports);
    const arrival = admission(scenario, A, card.destination, card.port, null);
    expect(selectOrdinaryEgress(scenario, empty, arrival, portStates(opening.ports)).kind).toBe('authoring-error');
  });

  it('identifies a missing member state or dangling destination binding before returning any copies', () => {
    const scenario = topology(opening.ports);
    const arrival = admission(scenario, A, B, 'p1', null);
    const states = portStates(opening.ports);
    const invalid = createForwardingDatabase(bridgeId, 0, 10, [{ kind: 'static', vid: 10, mac: B, portId: id('p9'), lastSeenTick: null }]);
    if (invalid.kind === 'authoring-error') throw new Error(invalid.reason);
    expect(selectOrdinaryEgress(scenario, invalid, arrival, states)).toMatchObject({
      kind: 'authoring-error', reason: expect.stringContaining(id('p9')),
    });
    delete states[id(10)]![id('p5')];
    expect(selectOrdinaryEgress(scenario, empty, arrival, states)).toMatchObject({
      kind: 'authoring-error', reason: expect.stringContaining(id('p5')),
    });
  });

  it('keeps physical members of a bundle out of the unbundled ordinary forwarding profile', () => {
    const scenario = topology(opening.ports);
    scenario.devices[0]!.bundles = [{
      id: id('bundle'), memberPortIds: [id('p1'), id('p2')], membership: { mode: 'access', dataVlanId: id(10) },
    }];
    const arrival = admission(scenario, A, B, 'p4', null);
    expect(selectOrdinaryEgress(scenario, empty, arrival, portStates(opening.ports)).kind).toBe('authoring-error');
  });
});
