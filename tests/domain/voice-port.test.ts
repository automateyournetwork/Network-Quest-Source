// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import exhibit from '../../content/spec002/exhibits/voice-port.json';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { fitPhone, sendPhoneLetter, type PhoneLetter } from '../../src/domain/voice-port';
import { validateTopologies } from '../../tools/validate-content';
import { capture, configured, entry, portId } from '../fixtures/spec002/tagbridge';
import deck from '../fixtures/spec002/vlan-trunks.json';

const catalogCheck = validateEpisodeCatalog([{ manifest:catalog }]);
if (!catalogCheck.ok) throw new Error('Expected city catalog');
const registry = catalogCheck.registry;
const cases = deck.cases.filter(row => row.config === 'phone' || row.id === 'plain-port-voice-tag');
describe('IC-T079 · one office lead and the plain access control', () => {
  it('offers precisely the six independent phone tests plus plain rejection', () => {
    expect(Object.keys(exhibit.letters).sort()).toEqual(cases.map(c => c.id).sort());
    expect(cases).toHaveLength(7);
    expect(exhibit.roomId).toBe('spec002:C05');
    expect(exhibit.ruleId).toBe(portId(deck.rule));
    expect(exhibit.profileId).toBe(deck.profileId);
  });
  for (const test of cases) it(test.id + ' · classify, learn and reproduce every wire', () => {
    const key = test.id as PhoneLetter;
    const { topology, card, setup } = fitPhone(key);
    expect(validateTopologies([topology],registry)).toEqual([]);
    expect(card.port).toBe(test.send.port);
    expect(setup.revision).toBe(entry(deck.configurations,test.config).revision);
    const reference = configured(test.config);
    for (const bridge of topology.devices.filter(d => d.kind === 'bridge')) {
      const expected = reference.devices.find(d => d.id === bridge.id)!;
      expect(bridge.ports).toHaveLength(expected.ports.length);
      expect(bridge.ports).toEqual(expect.arrayContaining(expected.ports));
    }
    const result = sendPhoneLetter(key,3);
    const { trace, taps } = result;
    expect(trace).toMatchObject({ roomId:exhibit.roomId, profileId:deck.profileId,
      caseId:portId(test.id), configurationRevision:setup.revision, attempt:3 });
    expect(trace.steps).toHaveLength(test.hops.length);
    expect(result.copies).toEqual(test.edgeCopies);
    expect(result.office.direction).toBe(test.send.port === 'west-office' ? 'in' : 'out');
    expect(result.span === null).toBe(test.hops.length === 1);
    let cursor = 0;
    for (const [i,hop] of test.hops.entries()) {
      const step = trace.steps[i]!;
      expect(step.ingressPortId).toBe(portId(hop.rx));
      expect(step.classifiedVlan?.vid ?? null).toBe(hop.admitVid);
      expect(step.databaseBefore.rows).toEqual([]);
      expect(step.databaseAfter.rows.map(row => [step.observerId.split(':')[1]!.split('-')[0],
        row.vid,row.portId.slice(8)])).toEqual(test.fdbAfter.filter(row => row[0] === hop.rx.split('-')[0]));
      for (const row of step.databaseAfter.rows) expect(row.mac).toBe(deck.initialState.source);
      if ('drop' in hop && hop.drop) expect(step.events).toContain(hop.drop);
      for (const port of hop.outsideVlan ?? []) expect(step.excluded[portId(port)]).toBe('outside-vlan');
      if (i) expect(step.fromCopy?.portId).toBe(portId(Object.keys(test.hops[0]!.tx).find(s => s.endsWith('-span'))!));
      expect(step.egress.map(e => e.portId).sort()).toEqual(Object.keys(hop.tx).map(portId).sort());
      for (const edge of [{ portId:step.ingressPortId!, capture:step.capture! },...step.egress]) {
        const here = edge.portId.slice(8);
        const direction = here === hop.rx ? 'in' : 'out';
        const wire = direction === 'in' ? hop.wire : entry(hop.tx,here)!;
        expect(Buffer.from(edge.capture)).toEqual(capture(wire));
        const reading = entry(deck.wires,wire);
        expect(taps[cursor++]).toMatchObject({ port:here,direction,frame:{
          vid:reading.vid, tag:reading.tagHex || null, length:reading.length, fcs:reading.fcsHex,
          pcp:reading.pcp, dei:reading.dei, source:deck.initialState.source,
        } });
      }
    }
    expect(cursor).toBe(taps.length);
  });
  it('isolates each test and recalculates the marked check without changing membership', () => {
    const voice = sendPhoneLetter('phone-voice',1);
    const other = sendPhoneLetter('plain-port-voice-tag',2);
    const marked = sendPhoneLetter('phone-voice-dei',3);
    expect(other.trace.steps).toHaveLength(1);
    expect(other.span).toBeNull();
    expect(voice.copies).toEqual(marked.copies);
    expect(voice.office.frame.fcs).not.toBe(marked.office.frame.fcs);
    expect(voice.office.frame.packet).toBe(marked.office.frame.packet);
    expect(sendPhoneLetter('phone-voice',1)).toEqual(voice);
  });
  it('rejects an unknown plate as an authoring error', () => {
    expect(() => sendPhoneLetter('missing' as PhoneLetter,1)).toThrow('Unknown phone letter');
  });
});
