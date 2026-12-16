// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import foundry from '../../content/spec002/rooms/C02.json';
import { createCustomsTicket } from '../../src/domain/customs-ticket';

describe('X1 authored content failures', () => {
  // Edit the isolated suite's decoded content. Every send, comparison and retry is a real ticket action.
  const original = structuredClone(foundry);
  beforeEach(() => Object.assign(foundry, structuredClone(original)));
  afterEach(() => Object.assign(foundry, structuredClone(original)));

  function enter(bench: 'repaired' | 'fiber' = 'repaired') {
    const ticket = createCustomsTicket();
    ticket.configure(bench);
    ticket.measure();
    ticket.lookCarrier();
    ticket.loadStrip();
    return ticket;
  }

  it('reports an absent authored bridge port without recording a first step or stamping X1', () => {
    const ticket = enter();
    foundry.topology.devices[0]!.ports[0]!.id = 'spec002:absent';
    expect(ticket.send('intact')).toMatchObject({ kind: 'authoring-error', reason: expect.stringContaining('missing port spec002:bench-in') });
    expect(ticket.trace).toBeUndefined();
    expect(ticket.compare()).toContain('needs both receiver records');
    expect(ticket.certified).toBe(false);
    expect(ticket.awarded).toBe(false);
    expect(ticket.history).toEqual([]);
  });

  it('retains the previous FDB, receipt and virtual tick when an undersized authored specimen follows a valid one', () => {
    const ticket = enter();
    ticket.send('intact');
    const originalTrace = structuredClone(ticket.trace);
    foundry.frame.padding.damaged = '00 01';
    expect(ticket.send('damaged')).toMatchObject({ kind: 'authoring-error', stepId: 'damaged-2', reason: expect.stringContaining('60 octets') });
    expect(ticket.trace).toEqual(originalTrace);
    expect(ticket.compare()).toContain('needs both receiver records');
    expect(ticket.awarded).toBe(false);
    ticket.send('intact');
    expect(ticket.trace!.steps.map(s => s.stepId)).toEqual(['intact-1', 'intact-2']);
  });

  it('recovers from a missing fiber span on a fresh attempt using the valid copper connection in the same authored room', () => {
    const ticket = enter('fiber');
    foundry.topology.links[0]!.id = 'spec002:spare-span';
    expect(ticket.send('intact')).toMatchObject({ kind: 'authoring-error', reason: expect.stringContaining('spec002:customs-bench') });
    expect(ticket.awarded).toBe(false);
    ticket.retry();
    ticket.configure('repaired');
    ticket.measure(); ticket.lookCarrier();
    ticket.send('intact'); ticket.send('damaged');
    expect(ticket.trace).toMatchObject({ attempt: 2, steps: [{ tick: 1 }, { tick: 2 }] });
    expect(ticket.awarded).toBe(false);
    expect(ticket.compare()).toContain('O01 earned');
    expect(ticket.certified).toBe(true);
  });

  it('keeps an earned O01 across invalid sends, replayed comparisons and a fresh attempt', () => {
    const ticket = enter();
    ticket.send('intact'); ticket.send('damaged');
    expect(ticket.compare()).toContain('O01 earned');
    const proof = structuredClone(ticket.trace);
    foundry.frame.padding.damaged = '00 01';
    expect(ticket.send('damaged')?.kind).toBe('authoring-error');
    expect(ticket.trace).toEqual(proof);
    expect(ticket.certified).toBe(true);
    expect(ticket.compare()).toContain('already stamped');
    ticket.retry();
    expect(ticket.history.join(' ')).toContain('Attempt 1');
    expect(ticket.trace).toBeUndefined();
    expect(ticket.certified).toBe(false);
    expect(ticket.awarded).toBe(true);
    foundry.frame.padding.damaged = original.frame.padding.damaged;
    ticket.send('intact'); ticket.send('damaged');
    expect(ticket.compare()).toContain('current passing bench reading');
    ticket.measure(); ticket.lookCarrier();
    expect(ticket.compare()).toContain('O01 was earned earlier');
  });
});
