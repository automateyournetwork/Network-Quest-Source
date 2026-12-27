// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  costStart, ospfProfiles, pairStart, routerIdStart, runOspfSpf, runOspfTrial, webStart,
  type OspfAction, type OspfGraph, type OspfProfile,
} from '../../../src/domain/network/ospf.ts';

const bytes = readFileSync('tests/fixtures/spec007/T015/cases.json');
interface Trial {
  id: string; model: string; profile: OspfProfile; initial: unknown; action: OspfAction;
  expected: { alternatives: { case: string }[]; events: unknown[]; residual: { freshO09?: boolean } };
}
const deck = JSON.parse(bytes.toString()) as { profiles: Record<OspfProfile, object>; cases: Trial[] };
const trials = deck.cases.filter(c => c.model === 'NW09');
const refused = { outcome: 'authoring-error', residual: { recoverable: true, exerciseStarted: false,
  completionChanged: false, learnerFailure: false, saveChanged: false } };
const retry = { outcome: 'rejected', residual: { freshO09: false, saveChanged: false } };
const success = { type: 'repair-and-predict', edit: { 'C.area': 0 },
  before: { costs: { B: 8, C: 5, D: 9, E: 7 }, pathsToD: ['ACBD'] },
  after: { costs: { B: 10, C: 5, D: 11, E: 7 }, pathsToD: ['ABD', 'ACED'] } } as const;

describe('NW09 v1 · T015 frozen exercises', () => {
  it('pins the complete deck and matches the four input profiles and cold starts', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('d75084567acdc998f190caeb1d025d3f3b9b493f9aaf63e949023123ce7e6cfa');
    expect(trials).toHaveLength(36);
    expect(trials.flatMap(c => c.expected.events)).toHaveLength(238);
    expect(trials.filter(c => c.expected.residual.freshO09)).toHaveLength(2);
    expect(deck.profiles).toMatchObject(ospfProfiles);
    for (const initial of [webStart(), pairStart(), routerIdStart(), costStart()]) {
      expect(trials.map(c => c.initial)).toContainEqual(initial);
    }
  });

  it.each(trials)('$id · entire ordered trace, residual and reason', ({ profile, initial, action, expected }) => {
    const inputs = structuredClone({ initial, action });
    const actual = runOspfTrial(profile, initial, action);
    const { alternatives, ...recording } = expected;
    expect(actual).toStrictEqual(recording);
    expect(runOspfTrial(profile, initial, action)).toStrictEqual(actual);
    expect({ initial, action }).toStrictEqual(inputs);
    expect(Object.isFrozen(initial)).toBe(false);
    expect(Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(actual.events)).toBe(true);
    expect(Object.isFrozen(actual.residual)).toBe(true);
    for (const { case: id } of alternatives) {
      const other = trials.find(c => c.id === id)!;
      expect(runOspfTrial(other.profile, other.initial, other.action)).toMatchObject({
        outcome: 'accepted', residual: { freshO09: expected.residual.freshO09 },
      });
    }
  });
});

describe('O09 · inspection, repair and prediction', () => {
  it('can rewind across every same-second event without a score or future evidence', () => {
    const start = webStart(2);
    const complete = runOspfTrial('web', start, success);
    expect(complete.residual).toMatchObject({ freshO09: true, offerEW_B1: true, accord: null, saveChanged: false });
    const visible = complete.events.slice(0, -1);
    for (let count = visible.length; count >= 0; count--) {
      const step = runOspfTrial('web', start, { type: 'step', edit: success.edit, count });
      expect(step).toMatchObject({ outcome: 'observed', residual: { freshO09: false, offerEW_B1: false, saveChanged: false } });
      expect(step.events).toStrictEqual(visible.slice(0, count));
      expect(step.residual.ac).toBe(visible.slice(0, count).filter(e => e.type === 'neighbor.checkpoint').at(-1)?.state ?? 'Down');
      expect(step.residual.cArea).toBe(count < 2 ? 1 : 0);
      expect(step.residual.lsdbRevision).toBe(count < 10 ? null : count < 19 ? 1 : 2);
      expect(step.residual.activeLinks?.includes('AC')).toBe(count >= 9);
      expect(step.residual.activeLinks?.includes('CB')).toBe(count < 17);
      expect(step.residual.finished).toBe(count === visible.length);
    }
    expect(start).toStrictEqual(webStart(2));
    for (const count of [-1, 0.5, visible.length + 1]) {
      expect(runOspfTrial('web', start, { type: 'step', edit: success.edit, count })).toMatchObject(refused);
    }
  });

  it('blocks SPF until AC is Full, including on practice attempts', () => {
    for (const area of [1, 2, 256, 0xffffffff]) {
      const edit = { 'C.area': area };
      const actual = runOspfTrial('web', webStart(), { ...success, edit });
      expect(actual).toMatchObject({ ...retry, reason: 'area-mismatch' });
      expect(actual.events.map(e => e.type)).toEqual(['hello.rejected', 'setting.changed', 'hello.rejected', 'spf.blocked']);
      expect(runOspfTrial('web', webStart(), { type: 'step', edit, count: 4 }))
        .toMatchObject({ outcome: 'observed', events: actual.events, residual: { ac: 'Down', offerEW_B1: false } });
    }
  });

  it('requires every cost in both maps, every equal route once, and the correct direction', () => {
    for (const phase of ['before', 'after'] as const) {
      for (const [router, cost] of Object.entries(success[phase].costs)) {
        const prediction = { ...success[phase], costs: { ...success[phase].costs, [router]: cost + 1 } };
        expect(runOspfTrial('web', webStart(), { ...success, [phase]: prediction })).toMatchObject(retry);
      }
    }
    for (const pathsToD of [[], ['ACED'], ['ABD', 'ABD'], ['ACED', 'ABD', 'ABD'], ['ACED', 'DBA'], ['ABCD'], ['ACD']]) {
      const actual = runOspfTrial('web', webStart(), { ...success, after: { ...success.after, pathsToD } });
      expect(actual).toMatchObject(retry);
      expect(actual.residual).toMatchObject({ offerEW_B1: false, retry: 'restore-lab' });
    }
  });

  it('refuses malformed profile, input, action or graph without grading', () => {
    const start = webStart();
    for (const input of [null, {}, { ...start, activeLinks: ['AC'] }, { ...start, freshO09: true },
      { ...start, segment: 0 }, { ...start, accord: 'DUAL' }, { ...start, unknown: true }]) {
      expect(runOspfTrial('web', input, success)).toMatchObject(refused);
    }
    for (const action of [null, {}, { ...success, before: undefined }, { ...success, edit: { 'C.area': -1 } },
      { ...success, after: { ...success.after, costs: { D: 11 } } }, { ...success, edit: { 'C.area': 0, 'B.area': 0 } },
      { ...success, after: { ...success.after, pathsToD: ['AZD'] } }, { ...success, freshO09: true }]) {
      expect(runOspfTrial('web', start, action as OspfAction)).toMatchObject(refused);
    }
    for (const replacement of [{ target: 'DZ' }, { extraLink: { BA: 1 } }, { extraLink: { DD: 5 } },
      { phase: 1, lsdbVersions: { A: 1, B: 1, C: 1, D: 1 } }, { phase: 2, lsdbVersions: { A: 1, B: 1, C: 1, D: 1, E: 1 } }]) {
      expect(runOspfTrial('web', { scenario: 'replace-input', ...replacement }, { type: 'validate' })).toMatchObject(refused);
    }
    expect(runOspfTrial('council' as OspfProfile, start, success)).toMatchObject(refused);
  });

  it('treats every missing required field or sparse array member as an authoring error', () => {
    function* omitted(input: object): Generator<object> {
      for (const [name, field] of Object.entries(input)) {
        const copy = structuredClone(input) as Record<string, unknown>;
        delete copy[name];
        yield copy;
        if (field && typeof field === 'object') {
          for (const changed of omitted(field)) {
            const nested = structuredClone(input) as Record<string, unknown>;
            nested[name] = changed;
            yield nested;
          }
        }
      }
    }
    for (const input of omitted({ initial: webStart(), action: success })) {
      const { initial, action } = input as Pick<Trial, 'initial' | 'action'>;
      expect(runOspfTrial('web', initial, action)).toMatchObject(refused);
    }
  });

  it('allows unscored validation of the unchanged web and refuses malformed replacement keys', () => {
    const validate = { type: 'validate' } as const;
    expect(runOspfTrial('web', webStart(), validate)).toMatchObject({
      outcome: 'observed', events: [], residual: { ac: 'Down', freshO09: false, offerEW_B1: false },
    });
    const extraLink = JSON.parse('{"__proto__": 1}');
    expect(runOspfTrial('web', { scenario: 'replace-input', extraLink }, validate)).toMatchObject(refused);
  });
});

describe('Separate stations', () => {
  const full = { type: 'test-pair', predictLocal: 'Full', reason: null } as const;
  it('uses role, reception and Hello gates before DD, and checks both prediction fields', () => {
    const start = pairStart();
    expect(runOspfTrial('pair', { ...start, dr: 'N' }, full)).toMatchObject({ outcome: 'accepted', residual: { freshO09: false } });
    for (const [replace, reason] of [
      [{ 'N.area': 0, 'N.ip': '10.9.2.2/24' }, 'area-mismatch'],
      [{ 'N.ip': '10.9.2.2/25', 'N.authProfile': 'enabled' }, 'source-off-subnet'],
      [{ 'N.ip': '10.9.1.2/25', 'N.authProfile': 'enabled' }, 'authentication-mismatch'],
      [{ 'N.deadS': 41, 'N.helloS': 11, 'N.mtuB': 9000 }, 'hello-interval-mismatch'],
    ] as const) {
      const fault = { ...start, replace };
      expect(runOspfTrial('pair', fault, { type: 'test-pair', predictLocal: 'Down', reason }))
        .toMatchObject({ outcome: 'accepted', residual: { localView: 'Down', freshO09: false } });
      expect(runOspfTrial('pair', fault, { type: 'test-pair', predictLocal: 'Down', reason: null })).toMatchObject(retry);
    }
    for (const mtuB of [1499, 1500, 1501]) {
      const actual = runOspfTrial('pair', { ...start, replace: { 'N.mtuB': mtuB } }, full);
      expect(actual.residual).toMatchObject({ localView: mtuB === 1500 ? 'Full' : 'ExStart',
        peerView: mtuB === 1500 ? 'Full' : mtuB > 1500 ? 'Exchange' : 'ExStart', pairSynchronized: mtuB === 1500 });
    }
  });

  it('only restarts a genuine directional MTU stall and rechecks the actual repair', () => {
    const stalled = { ...pairStart(), replace: { 'N.mtuB': 1600 }, start: 'ExStart', peer: 'Exchange', lastDrop: 'dd-mtu-too-large' };
    const repair = { type: 'repair-pair', edit: { 'N.mtuB': 1500 }, restartPair: true } as const;
    expect(runOspfTrial('pair', stalled, repair)).toMatchObject({ outcome: 'accepted', residual: { freshO09: false } });
    expect(runOspfTrial('pair', stalled, { ...repair, edit: { 'N.mtuB': 1599 } })).toMatchObject(retry);
    expect(runOspfTrial('pair', { ...stalled, replace: {} }, repair)).toMatchObject(refused);
    for (const replace of [{ 'N.ip': '10.0.0.1/33' }, { 'N.ip': '10.9.1.0/24' }, { 'N.ip': '10.9.1.255/24' },
      { 'N.ip': '10.9.1.7/24' }, { 'N.mtuB': 0 }, { 'N.deadS': -1 }, { 'N.helloS': 1.5 },
      { 'N.externalCapability': 1 }, { 'N.authProfile': 'secret' }, { 'N.mtuOverride': true }, { 'X.area': 1 }]) {
      expect(runOspfTrial('pair', { ...pairStart(), replace }, full)).toMatchObject(refused);
    }
  });

  it('selects numerically across octets, excludes inactive addresses and honors process initialization', () => {
    const start = { manual: null, activeLoopbacks: [], activeInterfaces: ['99.255.255.255', '200.0.0.1', '199.9.9.9'],
      inactiveInterfaces: ['203.0.113.99'] };
    const select = (initial: unknown, rid: string) => runOspfTrial('router-id', initial, { type: 'select-id', rid });
    expect(select(start, '200.0.0.1').outcome).toBe('accepted');
    expect(select({ ...start, activeLoopbacks: ['10.1.255.1', '10.2.9.1'] }, '10.2.9.1').outcome).toBe('accepted');
    expect(select({ ...start, manual: '1.0.0.1' }, '1.0.0.1').outcome).toBe('accepted');
    for (const edit of [{ manual: '0.0.0.0' }, { activeInterfaces: [] }, { activeLoopbacks: ['10.1.1.256'] },
      { activeLoopbacks: ['2001:db8::1'] }, { inactiveInterfaces: null }]) {
      expect(select({ ...start, ...edit }, '200.0.0.1')).toMatchObject(refused);
    }
  });

  it('keeps the two supplied bandwidths apart from configured graph costs', () => {
    const answer = { type: 'compare-costs', keys: 'Mbps', before: { 1000: 1, 10000: 1 }, after: { 1000: 100, 10000: 10 } } as const;
    expect(runOspfTrial('cost', costStart(), answer)).toMatchObject({ outcome: 'accepted', residual: { freshO09: false } });
    expect(runOspfTrial('cost', costStart(), { ...answer, after: { 1000: 10, 10000: 100 } })).toMatchObject(retry);
    for (const setReferenceMbps of [0, -1, 1.5, 12345, Infinity]) {
      expect(runOspfTrial('cost', { ...costStart(), setReferenceMbps }, answer)).toMatchObject(refused);
    }
  });
});

// An independent route census. Walk every simple path, including routes
// through an already reached router whose prefix was more expensive.
function census({ routers, links, root }: OspfGraph) {
  const results = new Map<string, { cost: number; paths: string[] }>();
  function visit(path: string, cost: number) {
    const current = path.at(-1)!;
    const best = results.get(current);
    if (!best || best.cost > cost) results.set(current, { cost, paths: [path] });
    else if (cost === best.cost) best.paths.push(path);
    for (const next of routers) {
      const weight = links[current + next] ?? links[next + current];
      if (weight !== undefined && !path.includes(next)) visit(path + next, cost + weight);
    }
  }
  visit(root, 0);
  return results;
}

describe('Dijkstra · independent graphs without a core claim', () => {
  it('propagates a three-way tie beyond a merge and deduplicates shared first hops', () => {
    const graph = { root: 'S', routers: ['T', 'J', 'M', 'F', 'K', 'S', 'H', 'L'],
      links: { SM: 2, ST: 20, SF: 1, FK: 1, FL: 1, KH: 2, LH: 2, MH: 2, HT: 1 } };
    const actual = runOspfSpf(graph);
    expect(actual).toMatchObject({ outcome: 'observed', costs: { H: 4, T: 5 },
      paths: { T: ['SFKHT', 'SFLHT', 'SMHT'] }, predecessors: { H: ['K', 'L', 'M'], T: ['H'] },
      firstHops: { H: ['F', 'M'], T: ['F', 'M'] }, unreachable: ['J'] });
    if (actual.outcome !== 'observed') return;
    expect(actual.steps.map(step => step.router)).toEqual(['S', 'F', 'K', 'L', 'M', 'H', 'T']);
    expect(actual.steps.slice(2, 5).map(step => step.changed['H'])).toEqual([[4, 'K'], [4, 'K', 'L'], [4, 'K', 'L', 'M']]);
    expect(Object.isFrozen(actual.steps[2]!.changed['H'])).toBe(true);
    expect(Object.isFrozen(graph.links)).toBe(false);
    const links = Object.fromEntries(Object.entries(graph.links).reverse().map(([edge, cost]) => [edge[1]! + edge[0]!, cost]));
    expect(runOspfSpf({ ...graph, routers: [...graph.routers].reverse(), links })).toStrictEqual(actual);
  });

  it('matches a route census on all absent, unit or cost-two links among four routers', () => {
    const routers = ['Z', 'B', 'X', 'Q'];
    const edges = ['ZB', 'ZX', 'ZQ', 'BX', 'BQ', 'XQ'];
    for (let combination = 0; combination < 3 ** edges.length; combination++) {
      const links: Record<string, number> = {};
      edges.forEach((edge, index) => {
        const weight = Math.floor(combination / 3 ** index) % 3;
        if (weight) links[edge] = weight;
      });
      const graph = { root: 'Q', routers, links };
      const independent = census(graph);
      const actual = runOspfSpf(graph);
      if (actual.outcome !== 'observed') throw new Error(JSON.stringify(graph));
      expect(actual.unreachable).toEqual(routers.filter(r => !independent.has(r)).sort());
      expect(Object.keys(actual.costs)).toHaveLength(independent.size);
      for (const [router, { cost, paths }] of independent) {
        expect(actual.costs[router]).toBe(cost);
        expect([...actual.paths[router]!].sort()).toEqual(paths.sort());
        const members = (i: number) => [...new Set(paths.flatMap(path => path.at(i) ?? []))].sort();
        expect([...actual.predecessors[router]!].sort()).toEqual(members(-2));
        expect([...actual.firstHops[router]!].sort()).toEqual(members(1));
      }
    }
  });

  it('refuses unknown, ambiguous or nonpositive graph data before any settlement', () => {
    const graph = { root: 'A', routers: ['A', 'B'], links: { AB: 1 } };
    for (const bad of [{ root: 'C' }, { routers: ['A', 'A'] }, { routers: ['A', 'BC'] },
      { links: { AC: 1 } }, { links: { AA: 1 } }, { links: { AB: 1, BA: 2 } },
      ...[0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER].map(cost => ({ links: { AB: cost } }))]) {
      expect(runOspfSpf({ ...graph, ...bad }).outcome).toBe('authoring-error');
    }
  });
});
