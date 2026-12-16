// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import sources from '../../content/spec001/sources.json';
import letter from '../../content/spec002/quests/two-byte-letter.json';
import customs from '../../content/spec002/rooms/C01.json';
import { episodeNavigationEntries } from '../../src/app/content';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { returnFromCustoms } from '../../src/app/iron-threshold';
import { pressSpecimen } from '../../src/domain/customs-ticket';
import { createCampaignSaveReader } from '../../src/state/migrations/campaign';
import { createNavigation } from '../../src/state/navigation';
import { captureOutcomeContext } from '../../src/state/outcomes';
import reference from '../fixtures/spec002/cross-realm.json';
import { classify, gate } from './iron-threshold-fixture';
import { registry, world } from './outcome-fixture';

const navigation = createNavigation({ registry, world, entries: episodeNavigationEntries(registry, world) });

describe('T088 · R12 sends a strip, never a live city measurement', () => {
  it('matches the approved handover, physical highlight and both complete press specimens', () => {
    const { X1, entry } = reference;
    expect(letter).toMatchObject({ id: X1.id, profile: X1.profile, objective: 'spec002:O01',
      origin: entry.start, bench: X1.physicalStation.room, receiver: X1.cityStation.room, name: customs.ticket });
    expect(Object.keys(letter.routes)).toEqual(entry.routes);
    expect(Object.keys(letter.outcomes)).toEqual(entry.eligibleOutcomes.map(item => item.id));
    expect(customs.strip.origin).toBe(letter.origin);
    expect(customs.id).toBe(entry.arrival);
    const profile = sources.profiles.find(p => p.id === letter.highlightProfile);
    expect(profile?.kind).toBe('known-laboratory-pattern');
    const { label, octets } = customs.strip;
    expect(String.fromCharCode(...octets)).toBe(label);
    expect(profile?.parameters).toMatchObject({
      payloadText: label,
      payloadHex: octets.map(n => n.toString(16).toUpperCase().padStart(2,'0')),
      highlightedBits: octets.map(n => n.toString(2).padStart(8,'0')).join(''),
    });
    const good = pressSpecimen('intact'), nicked = pressSpecimen('damaged');
    for (const sample of [good, nicked]) {
      expect(sample).toHaveLength(64);
      expect(Array.from(sample.subarray(42,44))).toEqual(octets);
    }
    expect(Array.from(good.keys()).filter(i => good[i] !== nicked[i])).toEqual([59]);
  });

  for (const route of ['copper','fiber','radio'] as const) {
    it.each(['temporary','permanent'] as const)(route + ' %s keeps the caveat but cannot combine two visits or configurations', plan => {
      const { f, outcomes } = classify(route,plan);
      const dismissal = outcomes.prepareDismissal(f.state(),captureOutcomeContext(f.state())!);
      if (!dismissal.ok) throw new Error(dismissal.reason);
      expect(outcomes.commit(f.store,dismissal.change).ok).toBe(true);
      const origin = f.state(), { city } = gate(origin);
      if (!city) throw new Error('The R12 Walk should reach Customs');
      const outcome = plan === 'temporary' ? 'E02' : 'E01';
      const event = { route, outcome, caveatIds: reference.entry.eligibleOutcomes.find(e => e.id === outcome)!.carryCaveats };
      const first = createGuestCityVisit(city), t = first.instruments.ticket;
      expect(first.handover).toMatchObject(event);
      expect(first.roomId).toBe(letter.bench);
      expect(t.reading).toBeUndefined();
      expect(t.carrierReading).toBeUndefined();
      expect(t.trace).toBeUndefined();
      t.configure('repaired');
      t.measure(); t.lookCarrier();
      expect(first.walk(letter.receiver)).toBe(true);
      t.loadStrip(); t.send('damaged');
      expect(t.compare()).toContain('both receiver records');
      expect(first.walk(letter.bench)).toBe(true);
      const partial = first.capture();
      const receipts = partial.episodes.spec002.activeRun.journal.evidence;
      expect(receipts.map(e => e.stepId)).toEqual(['fit-connection','measure-customs','look-carrier','damaged-1']);
      expect(receipts.every(e => e.caseId === letter.id && e.profileId === letter.profile && !e.stale)).toBe(true);
      const inCity = { ...origin, runtime: { ...origin.runtime, activity: { kind:'city-exploration' as const } } };
      const back = returnFromCustoms(inCity,partial,navigation);
      if (!back) throw new Error('Expected return to R12');
      const { city: second } = gate(back);
      if (!second) throw new Error('Expected the return corridor to stay open');
      const visit = createGuestCityVisit(second), fresh = visit.instruments.ticket;
      expect(visit.handover).toMatchObject(event);
      expect(visit.ledger.activeRun.journal.evidence).toEqual(receipts);
      expect(fresh.attempt).toBe(t.attempt + 1);
      expect(fresh.bench).toBe(t.bench);
      expect(fresh.revision).toBe(t.revision);
      expect(fresh.reading).toBeUndefined();
      expect(fresh.carrierReading).toBeUndefined();
      expect(fresh.stripLoaded).toBe(false);
      expect(fresh.trace).toBeUndefined();
      expect(visit.walk(letter.receiver)).toBe(true);
      fresh.loadStrip(); fresh.send('intact');
      expect(fresh.compare()).toContain('current passing bench');
      expect(visit.walk(letter.bench)).toBe(true);
      fresh.measure();
      expect(fresh.compare()).toContain('observed up carrier');
      fresh.lookCarrier();
      expect(fresh.compare()).toContain('both receiver records');
      expect(fresh.awarded).toBe(false);
      fresh.configure('fiber');
      expect(fresh.revision).toBe(t.revision + 1);
      expect(fresh.carrierReading).toBeUndefined();
      expect(fresh.trace).toBeUndefined();
      expect(fresh.measure()).toContain('-12 dBm');
      expect(fresh.lookCarrier()).toContain('up');
      expect(visit.walk(letter.receiver)).toBe(true);
      fresh.send('damaged');
      expect(fresh.compare()).toContain('both receiver records');
      visit.stamped();
      expect(visit.walk('spec002:C03')).toBe(false);
      fresh.send('intact');
      expect(fresh.compare()).toContain('Endpoint health remains unmeasured');
      visit.stamped();
      const played = visit.capture(), run = played.episodes.spec002.activeRun;
      expect(run.completedObjectiveIds).toEqual([letter.objective]);
      expect(run.journal.evidence.filter(e => !e.stale).map(e => e.stepId)).toEqual([
        'fit-connection','measure-customs','look-carrier','damaged-1','intact-2',
      ]);
      expect(run.journal.evidence.filter(e => e.stale)).toHaveLength(receipts.length + 3);
      expect(run.journal.evidence.filter(e => e.stale).every(e => e.staleReason)).toBe(true);
      expect(played.player).toEqual(city.player);
      expect(played.notebook).toEqual(city.notebook);
      expect(played.outcomeHistory).toEqual(city.outcomeHistory);
      // Walking back consumes the Continue latch. The durable outcome still admits the same crossing.
      expect(played.episodes.spec001).toEqual({ ...city.episodes.spec001,
        safeState: 'stable-exploration', continueOutcome: null });
      const read = createCampaignSaveReader().read(Buffer.from(JSON.stringify(played)));
      expect(read.status).toBe('ready');
    });
  }
});
