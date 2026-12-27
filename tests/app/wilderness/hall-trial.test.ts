// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { evaluateHall, prepareHall, type HallAction } from '../../../src/app/wilderness/hall-trial.ts';
import { hallScene, type HallConfiguration } from '../../../src/app/wilderness/hall-scene.ts';
import type { GuestContext } from '../../../src/app/wilderness/guest-room.ts';
import deck from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };

function trial(configuration: HallConfiguration = 'base', attempt = 1) {
  const prepared = prepareHall(attempt, configuration);
  if (prepared.outcome !== 'prepared') throw Error(prepared.reason);
  return prepared;
}
const core = deck.cases.filter(c => c.scope === 'core' && c.kind !== 'authoring-error');
const station = deck.cases.filter(c => c.expected.residual.configuration === 'unequal');
const pass = core.find(c => c.id === 'NW05.pass')!.action as Extract<HallAction, { type: 'tribunal' }>;
const courier = core.find(c => c.id === 'NW05.courier')!.action as typeof pass;
const hex = (bytes: readonly number[]) => Buffer.from(bytes).toString('hex');

describe('W05 · R5 in the Hall of Living Maps', () => {
  it.each([...core, ...station])('$id · observes only the released packets, through the first failed prediction', row => {
    const { outcome, residual, events, reason } = row.expected;
    const configuration = residual.configuration as HallConfiguration;
    const prepared = trial(configuration, row.initial.attempt);
    const before = structuredClone(row.action);
    const result = evaluateHall(prepared, row.action as HallAction, row.initial.origin as GuestContext['origin']);
    expect(row.action).toEqual(before);
    expect(result).toMatchObject({ outcome, sent: residual.sent, dispatch: residual.dispatch, proof: residual.proof, reason: reason ?? null });
    const frames = events.filter(e => e.type === 'frame.sent');
    const routes = events.filter(e => e.type === 'fib.selected');
    expect(result.records).toHaveLength(frames.length);
    result.records.forEach((record, i) => {
      const packet = result.sent[i]!;
      const first = record.steps[0]!, last = record.steps.at(-1)!;
      expect(first).toMatchObject({ atMs: i + 1, observer: 'R5', family: 'ipv4', vrf: 'HALL',
        attempt: row.initial.attempt, configuration });
      expect(hex(first.wire!.bytes)).toBe(deck.profiles.hall.packets[packet].arrival.frameHex);
      expect(last.event.type).toBe('ethernet.sent');
      const frame = frames[i]!, route = routes[i]!;
      if (!('frameHex' in frame && 'matches' in route && 'prefix' in route && 'memberKey' in route && 'route' in route)) {
        throw Error('Missing expected frame or selection');
      }
      expect(hex(last.wire!.bytes)).toBe(frame.frameHex);
      expect(last.after.selection).toMatchObject({ prefix: route.prefix, matches: route.matches,
        memberKey: route.memberKey, entry: { route: route.route } });
      expect(record.steps.some(s => s.leg === 'reply' || s.event.type === 'arp.request')).toBe(false);
      expect(Object.isFrozen(record.steps)).toBe(true);
    });
  });

  it.each(['base', 'unequal'] as const)('exposes the exact %s RIB, installed FIB paths, exclusions and cached rewrites', configuration => {
    const scene = hallScene(configuration), snapshot = scene.snapshots[0]!;
    snapshot.interfaces.reverse();
    snapshot.forwarding!.cache.reverse();
    snapshot.forwarding!.candidates.reverse();
    snapshot.forwarding!.pairs.reverse();
    const copy = structuredClone(scene);
    const prepared = prepareHall(1, configuration, scene);
    expect(scene).toEqual(copy);
    if (prepared.outcome !== 'prepared') throw Error(prepared.reason);
    const expected = deck.evidence.views[configuration];
    const { rib, fib, rack } = prepared;
    expect(rib.installed).toHaveLength(expected.rib.length);
    expect(fib.entries).toHaveLength(expected.fib.length);
    for (const row of expected.rib) expect(rib.installed.find(r => r.route === row.route)).toMatchObject(row);
    for (const { adjacency, ...row } of expected.fib) {
      expect(fib.entries.find(r => r.route === row.route)).toMatchObject(row);
      expect(rack.find(a => a.nextHop === row.immediate)?.id ?? null).toBe(adjacency);
    }
    expect(rib.excluded).toHaveLength(expected.excluded.length);
    expect(rib.excluded).toEqual(expect.arrayContaining(expected.excluded));
    expect(rack).toHaveLength(4);
    for (const [id, row] of Object.entries(deck.evidence.rack)) expect(rack.find(a => a.id === id)).toMatchObject(row);
  });

  it.each(deck.cases.filter(c => c.kind === 'authoring-error'))('$id · refuses invalid content before the hearing', row => {
    const input = hallScene(), snapshot = input.snapshots[0]!, f = snapshot.forwarding!;
    switch (row.id) {
      case 'NW05.invalid-vrf': Reflect.deleteProperty(snapshot, 'vrf'); break;
      case 'NW05.invalid-mapping': f.pairs.shift(); break;
      case 'NW05.invalid-nonmember': f.pairs[0]!.nextHop = '203.0.113.6'; break;
      case 'NW05.invalid-interface': f.candidates[0]!.interface = 'Gi9/9'; break;
      case 'NW05.invalid-termination': Reflect.deleteProperty(f, 'maxNextHopLookups'); break;
    }
    expect(prepareHall(1, 'base', input)).toEqual({ outcome: 'authoring-error', recoverable: true, reason: row.expected.reason });
  });

  it('refuses an incomplete rack, a changed pair mapping and a configuration mismatch', () => {
    const input = hallScene(), f = input.snapshots[0]!.forwarding!;
    f.pairs[0]!.nextHop = '203.0.113.26';
    expect(prepareHall(1, 'base', input).outcome).toBe('authoring-error');
    f.pairs[0]!.nextHop = '203.0.113.10';
    f.cache.pop();
    expect(prepareHall(1, 'base', input).outcome).toBe('authoring-error');
    expect(prepareHall(1, 'unequal', hallScene()).outcome).toBe('authoring-error');
    expect(prepareHall(0).outcome).toBe('authoring-error');
  });

  it('holds the courier through preparation and refuses to let another briefing release it', () => {
    const prepared = trial();
    expect(evaluateHall(prepared, { ...courier, steps: courier.steps.slice(0, 1) }, 'IC-E2'))
      .toMatchObject({ outcome: 'prepared', dispatch: 'held', proof: null, sent: [], records: [] });
    expect(evaluateHall(prepared, pass, 'IC-E2')).toMatchObject({ dispatch: 'held', proof: null, sent: [] });
    for (const origin of ['direct', 'IC-E1', 'IC-E3'] as const) {
      expect(evaluateHall(prepared, courier, origin)).toMatchObject({ dispatch: null, proof: null, sent: [] });
      expect(evaluateHall(prepared, pass, origin)).toMatchObject({ dispatch: null, proof: 'spec007:O05' });
    }
  });

  it('requires every prediction and board reason and never credits an extra or substituted packet', () => {
    const prepared = trial();
    for (let i = 0; i < pass.steps.length; i++) {
      const partial = evaluateHall(prepared, { ...pass, steps: pass.steps.slice(0, i) });
      expect(partial.proof).toBeNull();
      expect(partial.sent).toHaveLength(i);
      const steps = pass.steps.map((step, index) => i === index ? { ...step, reason: 'lowest-distance' } : step);
      expect(evaluateHall(prepared, { ...pass, steps }).proof).toBeNull();
    }
    for (const patch of [{ members: ['left', 'left'] }, { sourceReason: 'compare-metrics' }, { memberReason: 'mixed' },
      { resolve: '198.51.100.200' }, { adjacency: 'a26' }, { stability: 'alternate' }]) {
      expect(evaluateHall(prepared, { ...pass, board: { ...pass.board, ...patch } }))
        .toMatchObject({ outcome: 'rejected', proof: null, sent: ['letter'] });
    }
    for (const steps of [[...pass.steps, ...pass.steps], [...pass.steps.slice(0, 5), pass.steps[0]!]]) {
      expect(evaluateHall(prepared, { ...pass, steps }).proof).toBeNull();
    }
    expect(evaluateHall(trial('unequal'), pass).proof).toBeNull();
  });
});
