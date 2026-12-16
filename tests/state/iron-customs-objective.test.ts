// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { captureOutcomeContext } from '../../src/state/outcomes';
import { classify, gate } from './iron-threshold-fixture';

describe('T072 · The two-byte letter across each validated physical route', () => {
  for (const route of ['copper','fiber','radio'] as const) {
    for (const duration of ['permanent','temporary'] as const) {
      it.each(['repaired','fiber'] as const)(route + ' ' + duration + ' hands NQ to the %s bench', lead => {
        const { f, outcomes } = classify(route,duration);
        const dismissal = outcomes.prepareDismissal(f.state(),captureOutcomeContext(f.state())!);
        if (!dismissal.ok) throw new Error(dismissal.reason);
        expect(outcomes.commit(f.store,dismissal.change).ok).toBe(true);
        const { city } = gate(f.state());
        if (!city) throw new Error('Expected the actual Threshold to admit this validated repair');
        const visit = createGuestCityVisit(city);
        const { ticket } = visit.instruments;
        const expected = duration === 'temporary' ? 'E02' : 'E01';
        expect(visit.handover).toMatchObject({ route, outcome:expected,
          caveatIds:expected === 'E02' ? ['spec001:FACT-repair-maintenance'] : [] });
        expect(ticket.awarded).toBe(false);
        expect(ticket.reading).toBeUndefined();
        expect(ticket.carrierReading).toBeUndefined();
        expect(ticket.measure()).toContain('conductor is open');
        expect(ticket.passes).toBe(false);
        expect(ticket.lookCarrier()).toContain('down');
        expect(visit.walk('spec002:C02')).toBe(true);
        ticket.loadStrip();
        expect(ticket.send('intact')).toBeUndefined();
        expect(ticket.trace).toBeUndefined();
        expect(visit.walk('spec002:C03')).toBe(false);
        expect(visit.walk('spec002:C01')).toBe(true);
        ticket.configure(lead);
        expect(ticket.reading).toBeUndefined();
        expect(ticket.passes).toBeUndefined();
        expect(ticket.carrierReading).toBeUndefined();
        expect(ticket.history).toHaveLength(1);
        ticket.measure();
        expect(ticket.reading).toContain(lead === 'fiber' ? '-12 dBm' : 'continuous');
        expect(ticket.passes).toBe(true);
        ticket.lookCarrier();
        expect(ticket.carrierReading).toContain('up');
        expect(visit.walk('spec002:C02')).toBe(true);
        const first = lead === 'fiber' ? 'damaged' : 'intact';
        ticket.send(first);
        expect(ticket.compare()).toContain('both receiver records');
        visit.stamped();
        expect(visit.walk('spec002:C03')).toBe(false);
        ticket.send(first === 'damaged' ? 'intact' : 'damaged');
        expect(ticket.trace?.steps.map(s => s.reception?.outcome)).toEqual(lead === 'fiber' ? ['drop','accept'] : ['accept','drop']);
        for (const step of ticket.trace!.steps) {
          expect([...step.capture!.subarray(42,44)]).toEqual([0x4e,0x51]);
          expect(step.reception?.frame.capturedOctets).toBe(64);
          expect(step.egress.map(copy => copy.portId)).toEqual(step.reception?.outcome === 'accept' ? ['spec002:receipt-desk'] : []);
        }
        expect(visit.walk('spec002:C03')).toBe(false);
        expect(ticket.compare()).toContain('O01 earned');
        visit.stamped();
        expect(ticket.compare()).toContain('already stamped');
        visit.stamped();
        expect(visit.walk('spec002:C03')).toBe(true);
        const after = visit.capture();
        expect(after.episodes.spec002.activeRun.completedObjectiveIds).toEqual(['spec002:O01']);
        expect(after.episodes.spec002.activeRun.journal.evidence.filter(e => e.roomId === 'spec002:C02')).toHaveLength(2);
        expect(after.episodes.spec001).toEqual(city.episodes.spec001);
        expect(after.outcomeHistory).toEqual(city.outcomeHistory);
        expect(after.notebook).toEqual(city.notebook);
        expect(after.player).toEqual(city.player);
      });
    }
  }
});
