// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import deck from '../../content/spec002/exhibits/guard-reports.json';
import fixture from '../fixtures/spec002/discovery-guards.json';
import { reports, readWatch } from '../../src/domain/guard-reports';

const cases = fixture.guards.cases;
describe('C10 · Guard files', () => {
  it('keeps the ten T013 observations and approved responses intact, without the fixture answers', () => {
    const { cases: authored, ...other } = fixture.guards;
    expect(deck).toMatchObject({ ...other, sources: fixture.sourceRegister.DL07 });
    expect(deck.cases.map(({ id, port, event }) => ({ id, port, event }))).toEqual(authored.map(({ id, port, event }) => ({ id, port, event })));
    expect(deck.cases.every(card => !Object.hasOwn(card,'expected'))).toBe(true);
    expect(new Set(deck.cases.map(card => card.title)).size).toBe(10);
    expect(Object.keys(deck.actions).sort()).toEqual(Object.keys(other.responses).sort());
  });

  it.each(cases)('reads $id from the records and offers all three answers', ({ id, expected }) => {
    const report = reports.find(row => row.id === id)!;
    const answer = readWatch(report);
    expect(answer).toEqual(expected);
    expect(deck.findings[answer.finding]).toBeTruthy();
    expect(deck.residuals[answer.residual]).toBeTruthy();
    expect(deck.actions[answer.response]).toBeTruthy();
    expect(deck.clues[answer.finding]).toBeTruthy();
    expect(deck.reasons[answer.finding]).toBeTruthy();
    if (report.port.protection) expect(deck.features).toHaveProperty(report.port.protection);
  });

  it('distinguishes identical wire copies by the local setting even with the same report title', () => {
    const original = reports[2]!;
    for (const target of [2,3,4]) {
      expect(readWatch({ ...original, port: reports[target]!.port })).toEqual(cases[target]!.expected);
    }
  });

  it('compares received root priorities numerically and checks actual expiry on the alternate', () => {
    const west = reports[5]!, regular = reports[7]!;
    expect(readWatch({ ...west, event: { ...deck.events.westReport, receivedRootPriorityWithVid: 28682 } })).toEqual(cases[6]!.expected);
    expect(readWatch({ ...regular, event: { ...deck.events.refreshed, receiveInfoExpired: true } })).toEqual(cases[8]!.expected);
    expect(() => readWatch({ ...west, event: regular.event })).toThrow(/Unsupported/);
  });
});
