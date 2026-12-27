// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { hintPage, type HintSource } from '../../../src/app/wilderness/hints.ts';
import { advanceCounter, beginCounter, preparePostern, type Counter } from '../../../src/app/wilderness/postern-trial.ts';
import { evaluateHall, prepareHall, type HallAction } from '../../../src/app/wilderness/hall-trial.ts';
import { evaluateFences, families, farms, type Plan } from '../../../src/domain/network/fences.ts';
import { canReadHint, readHint, type Assistance } from '../../../src/state/wilderness/hints.ts';
import gary from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import valley from '../../fixtures/spec007/T009/cases.json' with { type: 'json' };
import hall from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };

function check(source: HintSource) {
  const before = JSON.stringify(source);
  const page = hintPage(source);
  if (!page) throw Error('No help for ' + source.room);
  expect(new Set([page.method, page.worked, page.answer]).size).toBe(3);
  expect([page.title, page.method, page.worked, page.answer].join(' ')).not.toMatch(/[{}]|undefined|NaN/);
  expect(JSON.stringify(source)).toBe(before);
  return page;
}

function postern(attempt = 1) {
  const trial = preparePostern(attempt);
  if (trial.outcome !== 'prepared') throw Error(trial.reason);
  return beginCounter(trial);
}
const desk = (state: Counter, envelopePage = 0) => check({ room: 'W01', state, envelopePage });
const action = (name: string) => gary.cases.find(row => row.id === 'NW01.' + name)!.action;
const predict = (name: string) => action(name).steps!.find(step => step.type === 'prepare-envelope')!.prediction!;

describe('T050 · optional help', () => {
  it('requires each disclosure and a fresh answer confirmation without adding observations', () => {
    const page = desk(postern()), empty: readonly Assistance[] = Object.freeze([]);
    expect(readHint(empty, page, 'worked')).toBeNull();
    expect(readHint(empty, page, 'answer', true)).toBeNull();
    const first = readHint(empty, page, 'method')!;
    expect(first.text).toBe(page.method);
    expect(readHint(first.history, page, 'method')!.history).toBe(first.history);
    expect(readHint(first.history, page, 'answer', true)).toBeNull();
    const second = readHint(first.history, page, 'worked')!;
    expect(second.text).toBe(page.worked);
    expect(readHint(second.history, page, 'answer')).toBeNull();
    const third = readHint(second.history, page, 'answer', true)!;
    expect(third.text).toBe(page.answer);
    expect(readHint(third.history, page, 'answer')).toBeNull();
    expect(readHint(third.history, page, 'method')!.history).toBe(third.history);
    expect(third.history).toEqual(['method', 'worked', 'answer'].map(level =>
      ({ room: 'W01', stage: 'register', attempt: 1, title: page.title, level })));
    expect(empty).toHaveLength(0);
    expect(first.history).toHaveLength(1);
    expect(Object.isFrozen(third.history)).toBe(true);
    for (const other of [desk(postern(2)), { ...page, stage: 'seal' }, { ...page, room: 'W02' as const }]) {
      expect(canReadHint(third.history, other, 'worked')).toBe(false);
      expect(readHint(third.history, other, 'answer', true)).toBeNull();
    }
    expect(hintPage(undefined)).toBeNull();
  });

  it('keeps the Seal, all four envelope predictions and the first incorrect field distinct', () => {
    const waiting = postern();
    const looking = advanceCounter(waiting, { type: 'look' });
    const hand = advanceCounter(looking, { type: 'hand-over', sender: '192.0.2.31', gateway: '192.0.2.1' });
    const refused = advanceCounter(hand, { type: 'ask-remote' });
    const miss = advanceCounter(refused, { type: 'resolve', nextHop: '198.51.100.7' });
    for (const state of [waiting, looking]) expect(desk(state).answer).toMatch(/192\.0\.2\.31.*192\.0\.2\.1/);
    for (const state of [hand, refused, miss]) {
      expect(desk(state).answer).toMatch(/198\.51\.100\.7.*203\.0\.113\.2.*Gi0\/1/);
      expect(desk(state).method).not.toContain('203.0.113.2');
    }
    expect(miss.phase).toBe('failed');
    const ready = advanceCounter(refused, { type: 'resolve', nextHop: '203.0.113.2' });
    const expected = predict('direct');
    const cards = [0, 1, 2, 3].map(i => desk(ready, i));
    expect(cards[0]!.answer).toContain(expected.arrivingDestinationMac);
    expect(cards[1]!.answer).toContain(expected.departingDestinationMac);
    expect(cards[1]!.answer).toContain(expected.departingSourceMac);
    expect(cards[2]!.answer).toContain(expected.sourceIp);
    expect(cards[2]!.answer).toContain(expected.destinationIp);
    expect(cards[3]!.answer).toContain(String(expected.ttl));
    for (const [name, i] of [['wrong-arrival', 0], ['remote-mac', 1], ['old-source', 1],
      ['source-nat', 2], ['next-hop-ip', 2], ['ttl-kept', 3]] as const) {
      const failed = advanceCounter(ready, { type: 'dispatch', prediction: predict(name) });
      expect(desk(failed)).toEqual(cards[i]);
    }
    expect(hintPage({ room: 'W01', state: ready, envelopePage: 4 })).toBeNull();
    expect(ready.phase).toBe('resolved');
  });

  it.each(valley.cases.filter(c => c.profile === 'fences' && c.expected.outcome === 'accepted'))(
    'adapts to $id, all four families and the first bridge pair', ({ action, expected }) => {
      const fences = action.fences as Plan;
      const result = evaluateFences({ type: 'inspect-plan', fences });
      const layout = result.events.find(event => event.type === 'layout.shown');
      if (!layout || layout.type !== 'layout.shown') throw Error('Missing layout');
      expect(layout).toEqual(expected.events[0]);
      const view = { room: 'W02', attempt: 1, family: 'Badgers', fences, layout } as const;
      const example = check({ ...view, step: 'fences' });
      for (const name of families) expect(example.answer).toContain(name + ' ' + layout.rows[name].prefix);
      const quilt = check({ ...view, step: 'quilt' });
      if (layout.unused.length) expect(quilt.answer.match(/10\.20\.0\.\d+\/\d+/g)).toEqual(layout.unused);
      else expect(quilt.answer).toContain('empty');
      for (const family of farms) {
        const answer = check({ ...view, family, step: 'cottage' }).answer;
        const { usable, directedBroadcast } = layout.rows[family];
        for (const value of [family, ...usable, directedBroadcast]) expect(answer).toContain(value);
      }
      const pair = check({ ...view, step: 'bridge' });
      for (const host of action.bridge31!.endpoints) expect(pair.answer).toContain(host);
      expect(pair.answer).toContain('None');
      expect(result.residual.proof).toBeNull();
    });

  it('suggests a viable alternative to an overlap while leaving the draft alone', () => {
    const fences = valley.cases.find(c => c.id === 'NW02.fence.overlap')!.action.fences as Plan;
    const source = { room: 'W02', attempt: 1, family: 'Badgers', fences, layout: undefined } as const;
    const answer = check({ ...source, step: 'fences' }).answer;
    expect(answer).toContain('Herons 10.20.0.128/26');
    expect(fences.Herons).toBe('10.20.0.64/26');
    expect(hintPage({ ...source, step: 'cottage' })).toBeNull();
  });

  it.each([
    ['wrong-source', 'ada'], ['only-one', 'eels'], ['missing-link', 'adjacency'],
    ['right-route-wrong-reason', 'pair-1'], ['beyond', 'outer-2'], ['no-default', 'away-3'],
    ['flip', 'pair-4'], ['courier-early', 'courier-1'], ['courier-wrong', 'courier-1'],
  ])('takes a failed %s to the relevant explanation', (id, expected) => {
    const trial = prepareHall();
    if (trial.outcome !== 'prepared') throw Error(trial.reason);
    const row = hall.cases.find(c => c.id === 'NW05.' + id)!;
    const courier = row.initial.origin === 'IC-E2';
    const result = evaluateHall(trial, row.action as HallAction, courier ? 'IC-E2' : 'direct');
    const help = check({ room: 'W05', trial, phase: 'report', result, page: 0, courier });
    expect(help.stage).toBe(expected);
    expect(result.outcome).toBe('rejected');
    expect(result.proof).toBeNull();
  });

  it('separates the witnesses, six pair decisions, courier release and unequal-cost practice', () => {
    const trial = prepareHall(), practice = prepareHall(2, 'unequal');
    if (trial.outcome !== 'prepared' || practice.outcome !== 'prepared') throw Error('No table');
    const result = evaluateHall(trial, { type: 'inspect' });
    const source = { room: 'W05', trial, phase: 'board', page: 0, courier: false, result } as const;
    expect(check(source).answer).toContain('AD 1');
    expect(check({ ...source, page: 1 }).answer).toContain('both .10 and .26');
    expect(check({ ...source, page: 2 }).answer).toMatch(/203\.0\.113\.4\/30.*a6/);
    const read = (name: string) => hall.cases.find(c => c.id === 'NW05.' + name)!.action as Extract<HallAction, { type: 'tribunal' }>;
    const pass = read('pass');
    for (const [i, nextHop] of [10, 6, 14, 10, 26, 26].entries()) {
      const progress = evaluateHall(trial, { ...pass, steps: pass.steps.slice(0, i) });
      expect(check({ ...source, phase: 'send', result: progress }).answer).toContain('203.0.113.' + nextHop);
      expect(progress.proof).toBeNull();
    }
    const courier = read('courier');
    const held = evaluateHall(trial, { ...courier, steps: courier.steps.slice(0, 1) }, 'IC-E2');
    expect(check({ ...source, phase: 'send', courier: true }).answer).toContain('a10');
    expect(check({ ...source, phase: 'prepared', result: held, courier: true }).answer).toContain('Release the Last Courier');
    expect(held.dispatch).toBe('held');
    expect(held.sent).toEqual([]);
    const changed = evaluateHall(practice, { type: 'inspect' });
    expect(check({ ...source, trial: practice, phase: 'send', result: changed }).answer).toMatch(/203\.0\.113\.26.*a26/);
  });
});
