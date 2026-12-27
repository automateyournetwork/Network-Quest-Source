// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { IOS_XE_DISTANCE } from '../../../src/domain/network/rib.ts';
import {
  evaluateTribunal, openTribunal, tribunalPackets, tribunalProfile, tribunalStations,
  type TribunalAction, type TribunalConfiguration, type TribunalInitial, type TribunalPacket,
  type TribunalProfile, type TribunalView,
} from '../../../src/domain/network/tribunal.ts';
import deck from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };

const { profiles: { hall }, cases, evidence } = deck;
type Hearing = Extract<TribunalAction, { type: 'tribunal' }>;
type Practice = Extract<TribunalAction, { type: 'station' }>;
const action = (id: string) => cases.find(c => c.id === 'NW05.' + id)!.action as TribunalAction;
const pass = action('pass') as Hearing, courier = action('courier') as Hearing;
const bytes = (image: readonly number[]) => Buffer.from(image).toString('hex');

// Translate only the malformed input paths. The runtime never reads the fixture or patch format.
function profileFor(initial: typeof cases[number]['initial']): TribunalProfile {
  const input = tribunalProfile();
  const router = input.router;
  for (const patch of initial.profilePatch ?? []) {
    const [, section, field, index, key] = patch.path.split('/');
    const target = section === 'tables' ? field === 'pairs' ? router.pairs : router.candidates : router;
    if (patch.op === 'remove') {
      if (Array.isArray(target)) target.splice(Number(index), 1);
      else Reflect.deleteProperty(target, index ?? (section === 'selection' ? 'maxNextHopLookups' : section!));
    } else if (key && 'value' in patch) {
      Reflect.set(Reflect.get(target, index!), key, patch.value);
    } else throw Error('Unsupported edit ' + patch.path);
  }
  return input;
}

function assertView(view: TribunalView, configuration: TribunalConfiguration) {
  const expected = evidence.views[configuration];
  expect(view.configuration).toBe(configuration);
  expect(Object.keys(view.candidates).sort()).toEqual([...hall.tables.configurations[configuration]].sort());
  expect(view.rib.installed).toHaveLength(expected.rib.length);
  expect(view.fib.entries).toHaveLength(expected.fib.length);
  for (const row of expected.rib) expect(view.rib.installed.find(r => r.route === row.route)).toMatchObject(row);
  for (const row of expected.fib) expect(view.fib.entries.find(r => r.route === row.route)).toMatchObject(row);
  expect(view.rib.excluded).toHaveLength(expected.excluded.length);
  expect(view.rib.excluded).toEqual(expect.arrayContaining(expected.excluded));
  expect(view.reply).toBe(expected.reply);
  expect(view.rack).toHaveLength(Object.keys(evidence.rack).length);
  for (const [id, row] of Object.entries(evidence.rack)) expect(view.rack.find(a => a.id === id)).toMatchObject(row);
  expect(view.activePairs).toEqual(view.pairs.filter(pair => {
    const selected = expected.fib.filter(row => row.prefix === '198.51.100.0/25');
    return selected.length > 1 && !expected.fib.some(row => row.prefix === pair.destination + '/32');
  }));
  expect(Object.isFrozen(view.fib.entries[0]!.resolution)).toBe(true);
  expect(Object.isFrozen(view.rack)).toBe(true);
}

describe('NW05 · W05 settled exhibits and local transit', () => {
  it('declares the exact source inputs independently of the answers', () => {
    const { router, cache } = tribunalProfile();
    expect(router.interfaces).toEqual(hall.topology.interfaces);
    expect(router.candidates).toEqual(hall.tables.candidates);
    expect(router.pairs).toEqual(hall.tables.pairs);
    expect(router.ospfMaximumPaths).toBe(hall.selection.ospfMaximumPaths);
    expect(router.maxNextHopLookups).toBe(hall.selection.recursion.maxNextHopLookups);
    expect(IOS_XE_DISTANCE).toEqual(hall.tables.distance);
    for (const row of cache) expect(hall.tables.cache[row.ip as keyof typeof hall.tables.cache])
      .toEqual({ interface: row.interface, mac: row.mac, state: 'resolved' });
    expect(Object.keys(tribunalPackets)).toEqual(Object.keys(hall.packets));
    for (const [id, row] of Object.entries(tribunalPackets)) expect(hall.packets[id as TribunalPacket])
      .toMatchObject({ id: row.identification, ingress: row.ingress, source: row.source, destination: row.destination });
  });

  it.each(cases)('$id · preserves order, records, live and stale views, result and residue', row => {
    const initial = row.initial as TribunalInitial;
    const input = profileFor(row.initial);
    const before = structuredClone({ input, row });
    const result = evaluateTribunal(row.action as TribunalAction, initial, input);
    expect({ input, row }).toEqual(before);
    const { events, residual, records, views } = result;
    expect(result.outcome).toBe(row.expected.outcome);
    expect(result.reason).toBe(row.expected.reason ?? null);
    expect(events).toStrictEqual(row.expected.events);
    expect(residual).toStrictEqual(row.expected.residual);
    expect(Object.isFrozen(events)).toBe(true);
    expect(Object.isFrozen(residual.sent)).toBe(true);
    const shown = events.filter(event => event.type === 'tables.shown');
    expect(views).toHaveLength(shown.length);
    shown.forEach((event, i) => assertView(views[i]!, event.configuration));
    const departures = events.filter(event => event.type === 'frame.sent');
    expect(records).toHaveLength(departures.length);
    records.forEach(({ steps }, i) => {
      const departure = departures[i]!;
      const view = views[shown.filter(event => event.atMs <= departure.atMs).length - 1]!;
      expect(bytes(steps[0]!.wire!.bytes)).toBe(hall.packets[departure.packet].arrival.frameHex);
      expect(bytes(steps.at(-1)!.wire!.bytes)).toBe(departure.frameHex);
      for (const [index, step] of steps.entries()) {
        expect(step).toMatchObject({ leg: 'forward', observer: hall.router, vrf: hall.vrf, family: hall.family,
          atMs: departure.atMs, configuration: view.configuration, attempt: initial.attempt });
        if (index) expect(step.before).toBe(steps[index - 1]!.after);
        if (step.after.tables && !step.before.tables) {
          const tables = step.after.tables;
          expect(tables.rib).toEqual(view.rib);
          expect(tables.fib.entries).toEqual(view.fib.entries.map(({ adjacency: _id, ...entry }) => entry));
          expect(tables.cache).toEqual(view.cache);
        }
        if (step.after.selection) {
          const { entry, immediate } = step.after.selection;
          const row = view.fib.entries.find(r => r.route === entry.route)!;
          expect(row).toMatchObject(entry);
          expect(view.rack.find(a => a.id === row.adjacency)).toMatchObject({
            nextHop: immediate, interface: departure.interface, src: departure.src, dst: departure.dst,
          });
        }
        expect(step.event.type).not.toBe('arp.request');
      }
    });
    if (row.kind === 'authoring-error') expect(views).toHaveLength(0);
    if (row.scope === 'station') expect(residual.proof).toBeNull();
  });

  it('exposes every optional station as answer-free prompts and recomputes each prefix deterministically', () => {
    const covered = new Set<string>();
    for (const row of cases.filter(c => c.action.type === 'station' && c.expected.outcome === 'accepted')) {
      const submitted = row.action as Practice;
      const prompts = submitted.steps.map(step => {
        if (step.type === 'lookup-prefix') return { type: step.type, destination: step.destination };
        if (step.type === 'predict-send') return { type: step.type, packet: step.packet };
        return step;
      });
      const station = tribunalStations.find(item => item.initial === row.initial.configuration
        && JSON.stringify(item.steps) === JSON.stringify(prompts));
      expect(station, row.id).toBeDefined();
      covered.add(station!.id);
      for (let count = 0; count < prompts.length; count++) {
        const partial = { ...submitted, id: station!.id, steps: submitted.steps.slice(0, count) };
        const first = evaluateTribunal(partial, { configuration: station!.initial });
        expect(first.outcome).toBe('observed');
        expect(first.residual.proof).toBeNull();
        expect(first.records).toHaveLength(partial.steps.filter(s => s.type === 'predict-send').length);
        expect(first).toEqual(evaluateTribunal(partial, { configuration: station!.initial }));
        expect(first.events).toEqual(row.expected.events.slice(0, first.events.length));
      }
    }
    expect([...covered].sort()).toEqual(tribunalStations.map(s => s.id).sort());
  });

  it('rejects wrong origins and withholds every packet through preparation', () => {
    const held = { origin: 'IC-E2' } as const;
    const prepare = { ...courier, steps: courier.steps.slice(0, 1) };
    expect(evaluateTribunal(prepare, held)).toMatchObject({
      outcome: 'prepared', records: [], residual: { dispatch: 'held', proof: null, sent: [] },
    });
    expect(evaluateTribunal(pass, held)).toMatchObject({ outcome: 'rejected', records: [], residual: { dispatch: 'held' } });
    for (const origin of ['direct', 'IC-E1', 'IC-E3'] as const) {
      expect(evaluateTribunal(courier, { origin })).toMatchObject({ outcome: 'rejected', records: [], residual: { proof: null } });
    }
    for (const change of [{ prefix: '198.51.100.0/24' }, { reason: 'lowest-distance' }, { route: 'right' }, { adjacency: '' }]) {
      const steps = courier.steps.map((step, i) => i === 0 ? { ...step, ...change } : step);
      expect(evaluateTribunal({ ...courier, steps }, held)).toMatchObject({ outcome: 'rejected', records: [], residual: { dispatch: 'held' } });
    }
  });

  it('requires the entire hearing in order, all board claims and every reason before awarding O05', () => {
    for (const change of [{ members: ['left', 'left'] }, { stability: 'alternate' }, { adjacency: 'a26' },
      { memberReason: 'mixed' }, { sourceReason: 'compare-metrics' }, { resolve: '198.51.100.7' }]) {
      expect(evaluateTribunal({ ...pass, board: { ...pass.board, ...change } })).toMatchObject({
        outcome: 'rejected', residual: { sent: ['letter'], proof: null },
      });
    }
    for (let n = 0; n < pass.steps.length; n++) {
      const partial = evaluateTribunal({ ...pass, steps: pass.steps.slice(0, n) });
      expect(partial.residual.proof).toBeNull();
      expect(partial.records).toHaveLength(n);
      const steps = pass.steps.map((s, i) => i === n ? { ...s, reason: 'lowest-distance' } : s);
      const wrong = evaluateTribunal({ ...pass, steps });
      expect(wrong.records).toHaveLength(n + 1);
      expect(wrong.residual.proof).toBeNull();
    }
    for (const steps of [[...pass.steps, ...pass.steps], pass.steps.slice(1)]) {
      expect(evaluateTribunal({ ...pass, steps }).residual.proof).toBeNull();
    }
    expect(evaluateTribunal(pass, { configuration: 'unequal' }).residual.proof).toBeNull();
  });

  it('refuses stale edits, remote rewrites, false chains and spurious lookup members', () => {
    const restore = action('restore-inner') as Practice;
    const config = { configuration: 'unresolved' } as const;
    for (const resolution of [[], ['outer', 'inner', 'middle', 'c6'], ['outer', 'middle', 'inner']]) {
      const steps = restore.steps.map(s => s.type === 'predict-send' ? { ...s, resolution } : s);
      expect(evaluateTribunal({ ...restore, steps }, config).reason).toBe('requires-terminal-next-hop');
    }
    const cost = action('cost') as Practice;
    for (const steps of [cost.steps.slice(1), [...cost.steps, ...cost.steps], [...cost.steps].reverse()]) {
      expect(evaluateTribunal({ ...cost, steps })).toMatchObject({ outcome: 'rejected', records: [] });
    }
    const stale = evaluateTribunal({ ...cost, steps: cost.steps.map(s => s.type === 'predict-send' ? { ...s, adjacency: 'a10' } : s) });
    expect(stale.reason).toBe('cost-removes-member');
    const absent = action('withdraw-default') as Practice;
    const steps = absent.steps.map(s => s.type === 'lookup-prefix' ? { ...s, prefix: '0.0.0.0/0' } : s);
    expect(evaluateTribunal({ ...absent, steps })).toMatchObject({ outcome: 'rejected', reason: 'no-installed-match', records: [] });
  });

  it('preserves membership under reversed inputs and refuses conflicting author profiles', () => {
    const input = tribunalProfile();
    const { router, cache } = input;
    const reversed = { router: { ...router, pairs: [...router.pairs].reverse(),
      candidates: Object.fromEntries(Object.entries(router.candidates).reverse()) }, cache: [...cache].reverse() };
    expect(evaluateTribunal(pass, {}, reversed).events).toEqual(evaluateTribunal(pass).events);
    expect(Object.isFrozen(router.pairs[0])).toBe(false);
    expect(openTribunal('base', { router, cache: cache.slice(1) }).outcome).toBe('authoring-error');
    Reflect.set(router.pairs[0]!, 'nextHop', '203.0.113.26');
    expect(openTribunal('base', input).outcome).toBe('authoring-error');
    expect(evaluateTribunal(pass, { attempt: 0 })).toMatchObject({ outcome: 'authoring-error', records: [], views: [] });
  });
});
