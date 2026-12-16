// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { benchTopology, createCustomsTicket, pressSpecimen } from '../../src/domain/customs-ticket';
import { validateTopologies } from '../../tools/validate-content';
import vectors from '../fixtures/spec002/ethernet-octets.json';

it('sends both independent 64-octet golden captures over validated copper or fiber bench interfaces', () => {
  for (const [key, id] of [['intact', 'c02-good'], ['damaged', 'c02-corrupt-pad']] as const) {
    expect(Buffer.from(pressSpecimen(key)).toString('hex')).toBe(vectors.cases.find(c => c.id === id)!.captureHex.join(' ').replaceAll(' ', ''));
  }
  const registry = validateEpisodeCatalog([{ manifest: catalog }]);
  if (!registry.ok) throw new Error('Expected city catalog');
  for (const bench of ['repaired', 'fiber'] as const) expect(validateTopologies([benchTopology(bench)], registry.registry)).toEqual([]);
});

it('requires the separate physical reading, observed carrier and both fresh receiver outcomes', () => {
  const ticket = createCustomsTicket();
  ticket.loadStrip();
  expect(ticket.measure()).toContain('open');
  expect(ticket.lookCarrier()).toContain('down');
  expect(ticket.send('intact')).toBeUndefined();
  expect(ticket.trace).toBeUndefined();
  ticket.configure('repaired');
  ticket.send('damaged');
  expect(ticket.compare()).toContain('passing bench');
  ticket.measure();
  expect(ticket.compare()).toContain('observed up carrier');
  ticket.lookCarrier();
  expect(ticket.compare()).toContain('both receiver records');
  ticket.send('intact');
  expect(ticket.awarded).toBe(false);
  expect(ticket.compare()).toContain('X1 complete');
  ticket.configure('fiber');
  expect(ticket.history).toHaveLength(2);
  expect(ticket.certified).toBe(false);
  expect(ticket.trace).toBeUndefined();
  expect(ticket.measure()).toContain('Reserve 2 dB');
  ticket.lookCarrier();
  ticket.send('intact');
  expect(ticket.compare()).toContain('both receiver records');
  ticket.send('damaged');
  expect(ticket.compare()).toContain('X1 complete');
});
