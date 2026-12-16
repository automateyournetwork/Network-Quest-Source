// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { replayLinkTrace, type LinkTraceAction, type LinkTraceScenario } from '../../src/domain/link-trace';
import { bridgeId, exchangeTrace, id, row } from '../fixtures/spec002/exchange';
import { capture, tagScenario, vlanId } from '../fixtures/spec002/tagbridge';
import exchange from '../fixtures/spec002/mac-learning.json';
import tagbridge from '../fixtures/spec002/vlan-trunks.json';
import octets from '../fixtures/spec002/ethernet-octets.json';

function trace(scenario: LinkTraceScenario, actions: readonly LinkTraceAction[]) {
  const result = replayLinkTrace(scenario, actions);
  if (result.kind === 'authoring-error') throw new Error(result.reason);
  return result;
}

describe('Iron City ordinary frame transcript', () => {
  it.each(exchange.cases)('$id replays every reviewed Exchange event and resulting FDB', example => {
    const { scenario, actions } = exchangeTrace(example);
    const original = structuredClone(scenario.bridges);
    const result = trace(scenario, actions);
    expect(result).toMatchObject({ roomId: id('C03'), profileId: exchange.profileId, caseId: example.id, attempt: 1, configurationRevision: 1 });
    expect(result.steps).toHaveLength(example.steps.length);
    for (const [i, expectedStep] of example.steps.entries()) {
      const actual = result.steps[i]!;
      const { expected, action } = expectedStep;
      expect(actual).toMatchObject({
        traceIndex: i, stepId: expectedStep.id, tick: expectedStep.tick, observerId: bridgeId, events: expected.events,
        ingressPortId: action.port ? id(action.port) : null,
        excluded: Object.fromEntries(Object.entries(expected.excluded).map(([p, reason]) => [id(p), reason])),
      });
      expect(actual.egress.map(copy => copy.portId).sort()).toEqual(expected.egress.map(id).sort());
      expect(actual.databaseAfter.rows).toEqual(expect.arrayContaining(expected.fdbAfter.map(row)));
      expect(actual.databaseAfter.rows).toHaveLength(expected.fdbAfter.length);
      expect(actual.databaseBefore).toEqual(i ? result.steps[i - 1]!.databaseAfter : scenario.bridges[0]!.database);
      if (action.source === undefined) {
        expect(actual).toMatchObject({ reception: null, capture: null, payload: null, classifiedVlan: null });
      } else {
        const { classifiedVlan } = actual;
        expect(classifiedVlan?.vid ?? null).toBe(action.integrity === 'bad' ? null : Number(expected.events[0]!.split('-').at(-1)));
        expect(actual.reception?.frame.fields.find(f => f.id === 'destination')?.value).toBe(action.destination);
        expect(actual.payload).toHaveLength(40);
        expect(actual.payload?.slice(28, 30)).toEqual(new Uint8Array([0x4e, 0x51]));
      }
      expect(actual.reason.length).toBeGreaterThan(10);
    }
    expect(trace(scenario, actions)).toEqual(result);
    expect(scenario.bridges).toEqual(original);
  });

  it.each(tagbridge.cases)('$id preserves each emitted capture at the actual next observing bridge', example => {
    const scenario = tagScenario(example.config, example.id);
    const [first, second] = example.hops;
    const actions: LinkTraceAction[] = [{
      kind: 'receive', stepId: 'first', tick: 1, ingressPortId: id(example.send.port), capture: capture(example.send.wire), captureFcs: 'included',
    }];
    if (second) {
      const span = Object.keys(first!.tx).find(p => p.endsWith('-span'))!;
      actions.push({ kind: 'receive-copy', stepId: 'next', tick: 1, fromStepId: 'first', egressPortId: id(span) });
    }
    const result = trace(scenario, actions);
    for (const [i, hop] of example.hops.entries()) {
      const actual = result.steps[i]!;
      expect(actual.traceIndex).toBe(i);
      expect(actual.ingressPortId).toBe(id(hop.rx));
      expect(actual.observerId).toBe(id(hop.rx.split('-')[0] + '-bridge'));
      expect(actual.capture).toEqual(Uint8Array.from(capture(hop.wire)));
      expect(actual.fromCopy).toEqual(i ? { stepId: 'first', portId: id(Object.keys(first!.tx).find(p => p.endsWith('-span'))!) } : null);
      expect(actual.classifiedVlan).toEqual(hop.admitVid === null ? null : { id: vlanId(hop.admitVid), vid: hop.admitVid });
      expect(Object.fromEntries(actual.egress.map(copy => [copy.portId, Buffer.from(copy.capture)]))).toEqual(
        Object.fromEntries(Object.entries(hop.tx).map(([port, wire]) => [id(port), capture(wire!)])),
      );
    }
  });

  it.each(octets.cases)('$id retains the inspected fields, NQ and both FCS observations', card => {
    const scenario = tagScenario('both-allow', card.id);
    if (card.captureFcs !== 'included' && card.captureFcs !== 'omitted') throw new Error('Invalid capture profile');
    const bytes = Buffer.from(card.captureHex.join(' ').replaceAll(' ', ''), 'hex');
    const result = trace(scenario, [{
      kind: 'receive', stepId: card.id, ingressPortId: id('west-span'), tick: 1, capture: bytes, captureFcs: card.captureFcs,
    }]);
    const step = result.steps[0]!;
    expect(step.reception).toMatchObject({
      outcome: card.expected.outcome, frame: { frameOctets: card.expected.frameOctets, highlight: { offset: card.expected.nqOffset } },
    });
    const hex = (value: Uint8Array) => [...value].map(octet => octet.toString(16).padStart(2, '0')).join(' ');
    expect(hex(step.reception!.computedFcs)).toBe(card.expected.computedFcsHex);
    expect(step.reception!.suppliedFcs && hex(step.reception!.suppliedFcs)).toBe(card.expected.suppliedFcsHex);
    expect(step.payload?.length).toBe(card.expected.ipv4Octets);
    expect(step.capture?.slice(card.expected.nqOffset, card.expected.nqOffset + 2)).toEqual(new Uint8Array([0x4e,0x51]));
    if (card.expected.outcome !== 'accept') expect(step.egress).toEqual([]);
  });

  it('separates input bytes, captured steps, emitted copies and residual FDBs across replays', () => {
    const { scenario, actions } = exchangeTrace(exchange.cases[0]!);
    const original = trace(scenario, actions);
    const other = trace(scenario, actions);
    const first = original.steps[0]!;
    first.capture!.fill(0);
    first.egress[0]!.capture.fill(0);
    expect(first.payload).toEqual(other.steps[0]!.payload);
    const learned = first.databaseAfter.rows[0]! as { portId: string };
    learned.portId = 'changed';
    expect(original.steps[1]!.databaseBefore).toEqual(other.steps[1]!.databaseBefore);
    expect(trace(scenario, actions)).toEqual(other);
  });

  it('marks omitted FCS as unobserved, retaining payload and the independent calculated FCS', () => {
    const { scenario, actions } = exchangeTrace(exchange.cases[0]!);
    const first = actions[0]!;
    if (first.kind !== 'receive') throw new Error('Expected receive');
    const result = trace(scenario, [{ ...first, captureFcs: 'omitted', capture: first.capture.subarray(0, -4) }]);
    expect(result.steps[0]).toMatchObject({
      events: ['integrity-unobserved'], classifiedVlan: null, egress: [],
      reception: { outcome: 'unobserved', suppliedFcs: null }, databaseAfter: { rows: [] },
    });
  });

  it('takes ownership of the observed octet span before decoding a shared input buffer', () => {
    const { scenario, actions } = exchangeTrace(exchange.cases[0]!);
    const first = actions[0]!;
    if (first.kind !== 'receive') throw new Error('Expected receive');
    const input = new Uint8Array(new SharedArrayBuffer(first.capture.byteLength + 8), 4, first.capture.byteLength);
    input.set(first.capture);
    const result = trace(scenario, [{ ...first, capture: input }]);
    input.fill(0);
    expect(result.steps[0]!.capture).toEqual(Uint8Array.from(first.capture));
    expect(result.steps[0]!.capture?.buffer).toBeInstanceOf(ArrayBuffer);
  });

  it('rejects reused step IDs, invalid ports, reversed time and absent or reused transmissions atomically', () => {
    const scenario = tagScenario('both-allow', 'copy-reference');
    const first: LinkTraceAction = { kind: 'receive', stepId: 'west', tick: 1, ingressPortId: id('west-desk'), capture: capture('plain'), captureFcs: 'included' };
    const second: LinkTraceAction = { kind: 'receive-copy', stepId: 'east', tick: 1, fromStepId: 'west', egressPortId: id('west-span') };
    const invalid: LinkTraceAction[][] = [
      [first,first], [first,{...second,tick:0}], [first,{...first,stepId:'missing',ingressPortId:id('missing')}],
      [second], [first,{ ...second, egressPortId:id('west-registry') }], [first,second,{...second,stepId:'again'}],
    ];
    for (const actions of invalid) {
      const result = replayLinkTrace(scenario, actions);
      expect(result.kind).toBe('authoring-error');
      expect(result).not.toHaveProperty('steps');
      expect(result).not.toHaveProperty('databases');
    }
    expect(scenario.bridges.every(b => b.database.rows.length === 0)).toBe(true);
  });

  it('checks metadata and all initial bridge tables before observing the first frame', () => {
    const scenario = tagScenario('both-allow', 'seed-check');
    const [west, east] = scenario.bridges;
    const action: LinkTraceAction = { kind: 'advance-clock', stepId: 'tick', tick: 1, bridgeId: west!.database.bridgeId };
    expect(replayLinkTrace({ ...scenario, attempt: -1 }, [action]).kind).toBe('authoring-error');
    expect(replayLinkTrace({ ...scenario, bridges: [west!,west!] }, [action]).kind).toBe('authoring-error');
    const later = { ...east!, database: { ...east!.database, tick: 2 } };
    expect(replayLinkTrace({ ...scenario, bridges: [west!,later] }, [action]).kind).toBe('authoring-error');
    const wrong = { ...east!, states: { [vlanId(20)]: { 'spec002:absent': 'forwarding' as const } } };
    expect(replayLinkTrace({ ...scenario, bridges: [west!,wrong] }, [action])).toMatchObject({ kind: 'authoring-error', reason: expect.stringContaining('spec002:absent') });
  });
});
