// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import deck from '../fixtures/spec002/mac-learning.json';

type Case = (typeof deck.cases)[number];
type Step = Case['steps'][number];
type Frame = Extract<Step['action'], { source: string }>;
type Row = Step['expected']['fdbAfter'][number];
const ports: Record<string, typeof deck.profile.ports.p1> = deck.profile.ports;
const individualMac = /^[\da-f][02468ace](?::[\da-f]{2}){5}$/;
const broadcast = 'ff:ff:ff:ff:ff:ff';

function port(id: string) {
  const profile = ports[id];
  if (!profile) throw new Error('Unknown fixture port ' + id);
  return profile;
}

function isFrame(action: Step['action']): action is Frame {
  return action.type === 'receive';
}

// Reconstruct a snapshot from source sightings in the input history. No expected
// snapshot or game transition supplies an observation to this calculation.
function observedRows(example: Case, history: Step[], tick: number) {
  const latest = new Map<string, Row>();
  function observe(row: Row) {
    const key = row.vlan + '/' + row.mac;
    if (latest.get(key)?.kind === 'static') return;
    latest.set(key, row);
  }
  example.initial.fdb.forEach(observe);
  for (const { action, tick: seen } of history) {
    if (!isFrame(action) || action.integrity !== 'good') continue;
    const ingress = port(action.port);
    const vlan = action.tagVid ?? ingress.untaggedVid;
    if (ingress.state === 'discarding' || !ingress.memberVids.includes(vlan)) continue;
    observe({ vlan, mac: action.source, port: action.port, kind: 'dynamic', lastSeenTick: seen });
  }
  return [...latest.values()].filter(row =>
    row.lastSeenTick === null || tick - row.lastSeenTick < deck.profile.dynamicLifetimeTicks);
}

function orderedRows(rows: Row[]) {
  return rows.slice().sort((a, b) => a.vlan - b.vlan || a.mac.localeCompare(b.mac));
}

// Check each configured port against the paper lookup, including the reason
// that port receives no copy. A learning ingress stops before this selection.
function reviewFrame(portIds: string[], frame: Frame, before: Row[], after: Row[]) {
  const events: string[] = [];
  const egress: string[] = [];
  const excluded: Record<string, string> = {};
  const observations = { events, egress, excluded };
  expect(portIds).toContain(frame.port);
  expect(frame.source).toMatch(individualMac);
  if (frame.destination !== broadcast) expect(frame.destination).toMatch(individualMac);
  if (frame.integrity === 'bad') {
    events.push('drop-bad-fcs');
    return observations;
  }
  expect(frame.integrity).toBe('good');
  const ingress = port(frame.port);
  const vid = frame.tagVid ?? ingress.untaggedVid;
  expect(ingress.memberVids).toContain(vid);
  if (frame.tagVid !== null) expect(ingress.mode).toBe('trunk');
  events.push('admit-vlan-' + vid);
  if (ingress.state === 'discarding') {
    events.push('discard-ingress');
    return observations;
  }
  const source = before.find(row => row.vlan === vid && row.mac === frame.source);
  if (!source) events.push('learn-source');
  else if (source.kind === 'static') events.push('retain-static-source');
  else events.push(source.port === frame.port ? 'refresh-source' : 'move-source');
  if (ingress.state === 'learning') {
    events.push('withhold-learning-ingress');
    return observations;
  }
  expect(ingress.state).toBe('forwarding');
  const destination = after.find(row => row.vlan === vid && row.mac === frame.destination);
  for (const id of portIds) {
    const candidate = port(id);
    if (id === frame.port) excluded[id] = 'ingress';
    else if (!candidate.memberVids.includes(vid)) excluded[id] = 'outside-vlan';
    else if (candidate.state !== 'forwarding') excluded[id] = candidate.state;
    else if (destination && id !== destination.port) excluded[id] = 'not-destination-port';
    else egress.push(id);
  }
  if (frame.destination === broadcast) events.push('broadcast-destination', 'flood-broadcast');
  else if (!destination) events.push('destination-miss', 'flood-unknown-unicast');
  else if (destination.port === frame.port) events.push('destination-hit', 'filter-same-ingress');
  else if (egress.length === 0) events.push('destination-hit', 'filter-ineligible-destination');
  else events.push('destination-hit', 'forward-unicast');
  return observations;
}

describe('T007 MAC and FDB paper answers', () => {
  it('pins the reviewed register and the prescribed five-port opening', () => {
    const bytes = readFileSync(new URL('../../content/spec002/sources.json', import.meta.url));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(deck.sourceRegister.sha256);
    const opening = deck.cases.find(example => example.id === 'opening');
    expect(opening?.ports).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(opening?.initial).toEqual({ tick: 0, fdb: [] });
    expect(opening?.steps.map(step => step.expected.egress.slice().sort())).toEqual([
      ['p2', 'p5'], ['p1'], ['p2'], [], ['p2', 'p5'],
    ]);
  });

  it.each(deck.macCases)('$id gives the declared 48-bit reading and field verdict', sample => {
    const notation = /^(?:[\da-f]{2}(:|-)(?:[\da-f]{2}\1){4}[\da-f]{2}|[\da-f]{4}(?:\.[\da-f]{4}){2})$/i;
    const hex = sample.input.replace(/[:.-]/g, '').toLowerCase();
    const canonical = notation.test(sample.input) ? hex.match(/../g)!.join(':') : null;
    expect(sample.canonical).toBe(canonical);
    if (canonical === null) {
      expect([sample.addressClass, sample.ulBit, sample.verdict]).toEqual([null, null, 'authoring-error']);
      return;
    }
    const first = parseInt(hex.slice(0, 2), 16);
    const group = (first & 1) !== 0;
    const addressClass = canonical === broadcast ? 'broadcast' : group ? 'multicast' : 'individual';
    expect(sample.addressClass).toBe(addressClass);
    expect(sample.ulBit).toBe((first >> 1) & 1);
    expect(sample.verdict).toBe(group && sample.field === 'source' ? 'authoring-error' : 'valid');
  });

  describe.each(deck.cases)('$id', example => {
    it('starts with a unique, live row per VLAN and individual MAC', () => {
      const keys = example.initial.fdb.map(row => row.vlan + '/' + row.mac);
      expect(new Set(keys).size).toBe(keys.length);
      expect(new Set(example.ports).size).toBe(example.ports.length);
      for (const row of example.initial.fdb) {
        expect(example.ports).toContain(row.port);
        expect(port(row.port).memberVids).toContain(row.vlan);
        expect(row.mac).toMatch(individualMac);
        if (row.lastSeenTick === null) expect(row.kind).toBe('static');
        else {
          expect(row.kind).toBe('dynamic');
          const age = example.initial.tick - row.lastSeenTick;
          expect(age).toBeGreaterThanOrEqual(0);
          expect(age).toBeLessThan(deck.profile.dynamicLifetimeTicks);
        }
      }
    });

    for (const [index, step] of example.steps.entries()) {
      it(step.id, () => {
        const { action, tick, expected } = step;
        const previousTick = example.steps[index - 1]?.tick ?? example.initial.tick;
        expect(tick).toBeGreaterThanOrEqual(previousTick);
        const history = example.steps.slice(0, index);
        const before = observedRows(example, history, tick);
        const after = observedRows(example, [...history, step], tick);
        const { fdbAfter, ...outputs } = expected;
        expect(orderedRows(fdbAfter)).toEqual(orderedRows(after));

        if (!isFrame(action)) {
          expect(action.type).toBe('advance-clock');
          const events = ['advance-clock'];
          if (before.length < observedRows(example, history, previousTick).length) events.push('expire-dynamic');
          expect(outputs).toEqual({ events, egress: [], excluded: {}, copyDestination: null });
          return;
        }
        const { events, egress, excluded } = reviewFrame(example.ports, action, before, after);
        expect(expected.events).toEqual(events);
        expect(expected.egress.slice().sort()).toEqual(egress.slice().sort());
        expect(expected.excluded).toEqual(excluded);
        expect(expected.copyDestination).toBe(egress.length ? action.destination : null);
      });
    }
  });

  it.each(deck.incorrectPredictions)('rejects the wrong port prediction for $step', prediction => {
    const matches = deck.cases.flatMap<Step>(example => example.steps).filter(step => step.id === prediction.step);
    expect(matches).toHaveLength(1);
    expect(matches[0]!.expected.egress.slice().sort()).not.toEqual(prediction.egress.slice().sort());
  });

  it('keeps group control, unprofiled multicast and missing ports outside ordinary forwarding', () => {
    expect(deck.scopeCases.map(({ port, destination, protocol, expected, ordinaryEgress }) =>
      [port, destination, protocol, expected, ordinaryEgress])).toEqual([
      ['p4', '01:80:c2:00:00:00', 'RSTP BPDU', 'dispatch-to-control-handler', []],
      ['p1', '01:00:5e:90:10:01', 'ordinary-data', 'authoring-error', []],
      ['p9', '00:00:5e:00:53:0b', 'ordinary-data', 'authoring-error', []],
    ]);
    expect(ports).not.toHaveProperty('p9');
  });
});
