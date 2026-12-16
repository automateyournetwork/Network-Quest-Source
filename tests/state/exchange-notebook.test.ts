// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { createAddressExchange } from '../../src/domain/address-exchange';
import { canAssessBellHypothesis, createExchangeNotebook } from '../../src/state/notebook';

it('retains the named observer, configuration, attempt and before/after snapshots when a step ID recurs on retry', () => {
  const exchange = createAddressExchange(), notes = createExchangeNotebook(exchange);
  exchange.send('A', ['spec002:p2']);
  exchange.send('B');
  exchange.retry();
  exchange.send('A', ['spec002:p2', 'spec002:p5']);
  const [cold, reply, retest] = notes.receipts();
  expect(cold!.context).toEqual({ roomId: 'spec002:C03', observerId: 'spec002:C03-exchange', profileId: 'spec002:DL03-opening',
    caseId: 'spec002:exchange-bells', attempt: 1, configurationRevision: 1 });
  expect(retest!.step.stepId).toBe(cold!.step.stepId);
  expect(retest!.key).not.toBe(cold!.key);
  expect(retest!.context).toEqual({ ...cold!.context, attempt: 2 });
  expect(cold!.prediction).toEqual(['spec002:p2']);
  expect(reply!.prediction).toBeNull();
  expect(retest!.prediction).toEqual(['spec002:p2', 'spec002:p5']);
  expect(cold!.step.databaseBefore.rows).toEqual([]);
  expect(reply!.step.databaseBefore.rows).toEqual(cold!.step.databaseAfter.rows);
  expect(reply!.step.databaseAfter.rows.map(r => r.portId)).toEqual(['spec002:p1', 'spec002:p2']);
  expect(retest!.step.databaseBefore.rows).toEqual([]);
});

it('ties a player’s assessment to a fresh subsequent observation and keeps its meaning after another attempt', () => {
  const exchange = createAddressExchange(), notes = createExchangeNotebook(exchange);
  exchange.send('A');
  expect(notes.pin('A reply should only leave p1.')).toBe(true);
  const cold = notes.receipts()[0]!;
  expect(notes.assess(0, cold.key, 'supports')).toBe(false);
  exchange.send('B');
  const reply = notes.receipts()[1]!;
  for (const [field, value] of Object.entries(reply.context)) {
    const changed = { ...reply.context, [field]: typeof value === 'string' ? value + '-other' : value + 1 };
    expect(canAssessBellHypothesis(notes.hypotheses[0]!, { ...reply, context: changed }, exchange.context), field).toBe(false);
  }
  expect(notes.assess(0, reply.key, 'supports')).toBe(true);
  expect(notes.assess(0, reply.key, 'contradicts')).toBe(false);
  expect(notes.pin('Pin an unresolved idea on attempt one.')).toBe(true);
  exchange.retry(); exchange.send('A'); exchange.send('B');
  expect(notes.assess(1, notes.receipts()[3]!.key, 'supports')).toBe(false);
  expect(notes.hypotheses[0]!.result).toEqual({ receiptKey: reply.key, interpretation: 'supports' });
  expect(notes.hypotheses[1]!.result).toBeUndefined();
  expect(notes.pin('This new result belongs to attempt two.')).toBe(true);
  expect(notes.assess(2, reply.key, 'supports')).toBe(false);
});

it('accepts hypotheses before a send, enforces the existing text limits and isolates guest sessions', () => {
  const exchange = createAddressExchange(), notes = createExchangeNotebook(exchange);
  for (const invalid of ['', '  ', '🌳'.repeat(513), '\ud800']) expect(notes.pin(invalid)).toBe(false);
  expect(notes.pin('🌳'.repeat(512))).toBe(true);
  exchange.send('A');
  expect(notes.assess(0, 'missing-receipt', 'contradicts')).toBe(false);
  expect(notes.assess(0, notes.receipts()[0]!.key, 'contradicts')).toBe(true);
  for (let i = 1; i < 64; ++i) expect(notes.pin('My idea ' + i)).toBe(true);
  expect(notes.pin('Over the shared limit')).toBe(false);
  expect(createExchangeNotebook(createAddressExchange()).hypotheses).toEqual([]);
});
