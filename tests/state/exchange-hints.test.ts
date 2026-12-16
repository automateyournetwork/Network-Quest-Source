// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import hints from '../../content/spec002/hints.json';
import room from '../../content/spec002/rooms/C03.json';
import { createAddressExchange } from '../../src/domain/address-exchange';
import { createExchangeAssistance, exchangeHintLevels } from '../../src/state/exchange-hints';
import { createExchangeNotebook } from '../../src/state/notebook';

it('binds three distinct authored hints to the active room, objective and rule', () => {
  expect(hints.roomId).toBe(room.id);
  for (const [id, kind] of [[hints.roomId, 'room'], [hints.objectiveId, 'objective'], [hints.ruleId, 'rule']]) {
    expect(catalog.entries).toContainEqual({ id, kind });
  }
  expect(new Set(exchangeHintLevels.map(({ key }) => hints[key].id)).size).toBe(3);
  expect(exchangeHintLevels.map(({ level }) => level)).toEqual([1, 2, 3]);
});

it.each(exchangeHintLevels)('opens $label directly on an untouched register', ({ key, level }) => {
  const assistance = createExchangeAssistance();
  expect(assistance.reveal(key, 1)).toBe(hints[key].text);
  expect(assistance.reveal(key, 1)).toBe(hints[key].text);
  expect(assistance.history).toEqual([{ roomId: 'spec002:C03', objectiveId: 'spec002:O02', hintId: hints[key].id, level, attempt: 1 }]);
});

it('preserves separate per-attempt assistance without generating predictions or observations', () => {
  const exchange = createAddressExchange(), notes = createExchangeNotebook(exchange), assistance = createExchangeAssistance();
  assistance.reveal('solution', exchange.context.attempt);
  expect(exchange.current.trace).toBeUndefined();
  expect(notes.receipts()).toEqual([]);
  exchange.send('A');
  const before = exchange.current;
  assistance.reveal('workedStep', exchange.context.attempt);
  expect(exchange.current).toEqual(before);
  expect(notes.hypotheses).toEqual([]);
  exchange.retry();
  assistance.reveal('solution', exchange.context.attempt);
  expect(assistance.history.map(row => [row.attempt, row.level])).toEqual([[1, 3], [1, 2], [2, 3]]);
  expect(exchange.current.predictions).toEqual([]);
  expect(createExchangeAssistance().history).toEqual([]);
});
